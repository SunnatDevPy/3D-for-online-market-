/**
 * Everything under /api: people in the shop (online.mjs) and products made from pictures in admin.html.
 *
 *   GET    /api/products             list for the shop
 *   GET    /api/products/<id>.webp   picture
 *   POST   /api/admin/products       add one (JSON, see readProduct)
 *   DELETE /api/admin/products/<id>
 *
 * Hardened for public deployment:
 *   - Strict ADMIN_KEY authentication with constant-time SHA-256 comparison
 *   - Per-IP brute-force lockout (5 failed admin auth attempts -> 15 min block)
 *   - Strict same-origin & Sec-Fetch-Site CSRF defense
 *   - Per-IP API rate limiting & upfront Content-Length cap
 *   - Safe atomic writes & zero stack-trace/path leakage
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { clientIp, createOnline } from './online.mjs';

const DIR = path.resolve(process.env.SHOP_DATA ?? 'data/products');
const LIST = path.join(DIR, 'products.json');
const PHOTO_MAP = path.join(DIR, 'catalog-photos.json');
const PHOTO_DIR = path.join(DIR, 'catalog');
const MAX_BODY = 3 * 1024 * 1024;
/** Places on the stand "Yangi mahsulotlar", see src/custom/stand.ts */
const MAX_PRODUCTS = 18;
const SAFE_PROD_ID = /^[a-zA-Z0-9_-]{2,48}$/;
const SHAPES = ['box', 'round', 'free'];
const CATEGORIES = ['kolbasa', 'sirlar', 'xolodilnik', 'morozilnik', 'polka', 'non', 'gosht'];

// Brute-force protection on /api/admin/*
const ADMIN_MAX_FAILS = 5;
const ADMIN_LOCK_MS = 15 * 60 * 1000;
// Soft per-IP rate limit on non-SSE API calls
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQ = 180;

const json = (res, status, data, extraHeaders = {}) => {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders
  });
  res.end(JSON.stringify(data));
};

async function readList() {
  try {
    return JSON.parse(await fs.readFile(LIST, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

async function writeList(list) {
  await fs.mkdir(DIR, { recursive: true });
  const part = `${LIST}.${randomBytes(4).toString('hex')}`;
  await fs.writeFile(part, JSON.stringify(list, null, 1));
  await fs.rename(part, LIST); // never half a file
}

async function readPhotoMap() {
  try {
    const raw = JSON.parse(await fs.readFile(PHOTO_MAP, 'utf8'));
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch (err) {
    if (err.code === 'ENOENT') return {};
    throw err;
  }
}

async function writePhotoMap(map) {
  await fs.mkdir(DIR, { recursive: true });
  const part = `${PHOTO_MAP}.${randomBytes(4).toString('hex')}`;
  await fs.writeFile(part, JSON.stringify(map, null, 1));
  await fs.rename(part, PHOTO_MAP);
}

function readCatalogPhoto(text) {
  let m;
  try {
    m = JSON.parse(text);
  } catch {
    throw bad("Noto'g'ri so'rov");
  }
  if (!m || typeof m !== 'object' || Array.isArray(m)) throw bad("Noto'g'ri so'rov");
  const productId = typeof m.productId === 'string' ? m.productId.trim() : '';
  if (!SAFE_PROD_ID.test(productId)) throw bad("Mahsulot ID noto'g'ri");
  const note = typeof m.note === 'string'
    ? m.note.replace(/[\r\n\t\0<>`]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)
    : '';
  let image = null;
  if (typeof m.image === 'string' && m.image.length > 0) {
    const picture = /^data:image\/webp;base64,([A-Za-z0-9+/=]+)$/.exec(m.image);
    image = picture && Buffer.from(picture[1], 'base64');
    if (!image || image.length < 16 || image.toString('latin1', 0, 4) !== 'RIFF' || image.toString('latin1', 8, 12) !== 'WEBP') {
      throw bad('Rasm yaroqsiz (WEBP kerak)');
    }
  }
  return { productId, note, image };
}

function readBody(req) {
  const declared = Number(req.headers['content-length'] ?? 0);
  if (Number.isFinite(declared) && declared > MAX_BODY) {
    return Promise.reject(Object.assign(new Error('Rasm juda katta'), { status: 413 }));
  }
  return new Promise((resolve, reject) => {
    const parts = [];
    let size = 0;
    req.on('data', (p) => {
      size += p.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('Rasm juda katta'), { status: 413 }));
        req.destroy();
      } else parts.push(p);
    });
    req.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
    req.on('error', reject);
  });
}

const bad = (message) => Object.assign(new Error(message), { status: 400 });

function readProduct(text) {
  let m;
  try {
    m = JSON.parse(text);
  } catch {
    throw bad("Noto'g'ri so'rov");
  }
  if (!m || typeof m !== 'object' || Array.isArray(m)) throw bad("Noto'g'ri so'rov");
  const name = typeof m.name === 'string' ? m.name.replace(/[\r\n\t\0]+/g, ' ').replace(/\s+/g, ' ').trim() : '';
  if (name.length < 2 || name.length > 60) throw bad("Nomi 2 tadan 60 tagacha belgi bo'lsin");
  if (!Number.isInteger(m.price) || m.price < 100 || m.price > 100_000_000) throw bad("Narxni so'mda yozing");
  if (!['dona', 'kg'].includes(m.unit)) throw bad("O'lchov birligi noto'g'ri");
  if (!CATEGORIES.includes(m.category)) throw bad("Bo'lim noto'g'ri");
  if (!SHAPES.includes(m.shape)) throw bad("Shakl noto'g'ri");
  if (![m.height, m.depth].every((v) => Number.isFinite(v) && v >= 1 && v <= 60)) throw bad("O'lcham 1 dan 60 sm gacha bo'lsin");
  const picture = /^data:image\/webp;base64,([A-Za-z0-9+/=]+)$/.exec(typeof m.image === 'string' ? m.image : '');
  const image = picture && Buffer.from(picture[1], 'base64');
  if (!image || image.length < 16 || image.toString('latin1', 0, 4) !== 'RIFF' || image.toString('latin1', 8, 12) !== 'WEBP') {
    throw bad('Rasm yaroqsiz');
  }
  return {
    product: { name, price: m.price, unit: m.unit, category: m.category, shape: m.shape, height: m.height, depth: m.depth },
    image
  };
}

const sha = (s) => createHash('sha256').update(s).digest();

function mayEdit(req) {
  // Cross-site request forgery protection
  const fetchSite = req.headers['sec-fetch-site'];
  if (typeof fetchSite === 'string' && fetchSite !== 'same-origin' && fetchSite !== 'none') return false;
  const { origin, host = '' } = req.headers;
  if (origin) {
    try {
      if (new URL(origin).host !== host) return false;
    } catch {
      return false;
    }
  }

  const key = process.env.ADMIN_KEY;
  const given = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
  if (key) {
    if (key.length < 12) return false; // Refuse trivially weak admin key
    return Boolean(given) && timingSafeEqual(sha(given), sha(key));
  }
  const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '');
  const localName = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  return local && localName && !req.headers['x-forwarded-for'] && !req.headers.forwarded;
}

export function createApi() {
  const online = createOnline();
  let queue = Promise.resolve(); // one change of the list at a time

  /** @type {Map<string, {fails: number, until: number}>} */
  const adminFails = new Map();
  /** @type {Map<string, {count: number, reset: number}>} */
  const ipRates = new Map();

  // Periodic cleanup of rate-limit & lockout maps to guarantee bounded RAM
  const gc = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of adminFails) if (v.until <= now && v.fails < ADMIN_MAX_FAILS) adminFails.delete(k);
    for (const [k, v] of ipRates) if (v.reset <= now) ipRates.delete(k);
  }, 60_000);
  gc.unref();

  function checkRateLimit(ip) {
    const now = Date.now();
    const cur = ipRates.get(ip);
    if (!cur || cur.reset <= now) {
      ipRates.set(ip, { count: 1, reset: now + RATE_WINDOW_MS });
      return true;
    }
    cur.count++;
    return cur.count <= RATE_MAX_REQ;
  }

  async function products(req, res, url) {
    const ip = clientIp(req);
    if (!checkRateLimit(ip)) {
      return json(res, 429, { error: "Juda ko'p so'rov, biroz kuting" }, { 'Retry-After': '30' });
    }

    const picture = /^\/api\/products\/([a-f0-9]{12})\.webp$/.exec(url);
    if (req.method === 'GET' && url === '/api/products') return json(res, 200, await readList());
    if (req.method === 'GET' && picture) {
      const file = await fs.readFile(path.join(DIR, `${picture[1]}.webp`)).catch(() => null);
      if (!file) return json(res, 404, { error: "Rasm yo'q" });
      res.writeHead(200, {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff'
      });
      return res.end(file);
    }

    // Public catalog real-photo metadata & WebP image serving
    const catPhotoFile = /^\/api\/catalog-photos\/([a-zA-Z0-9_-]{2,48})\.webp$/.exec(url);
    if (req.method === 'GET' && url === '/api/catalog-photos') return json(res, 200, await readPhotoMap());
    if (req.method === 'GET' && catPhotoFile) {
      const file = await fs.readFile(path.join(PHOTO_DIR, `${catPhotoFile[1]}.webp`)).catch(() => null);
      if (!file) return json(res, 404, { error: "Rasm yo'q" });
      res.writeHead(200, {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=86400',
        'X-Content-Type-Options': 'nosniff'
      });
      return res.end(file);
    }

    const remove = /^\/api\/admin\/products\/([a-f0-9]{12})$/.exec(url);
    const add = req.method === 'POST' && url === '/api/admin/products';
    const saveCatPhoto = req.method === 'POST' && url === '/api/admin/catalog-photos';
    const delCatPhoto = /^\/api\/admin\/catalog-photos\/([a-zA-Z0-9_-]{2,48})$/.exec(url);
    const isDelCatPhoto = req.method === 'DELETE' && Boolean(delCatPhoto);
    if (!add && !(req.method === 'DELETE' && remove) && !saveCatPhoto && !isDelCatPhoto) {
      return json(res, 404, { error: 'Topilmadi' });
    }

    // Check brute-force lockout before validating ADMIN_KEY
    const now = Date.now();
    const lock = adminFails.get(ip);
    if (lock && lock.until > now) {
      const waitSec = Math.ceil((lock.until - now) / 1000);
      return json(res, 429, { error: "Ko'p noto'g'ri urinish. Keyinroq urinib ko'ring" }, { 'Retry-After': String(waitSec) });
    }

    if (!mayEdit(req)) {
      const nextFails = (lock && lock.until <= now ? 0 : lock?.fails ?? 0) + 1;
      adminFails.set(ip, {
        fails: nextFails,
        until: nextFails >= ADMIN_MAX_FAILS ? now + ADMIN_LOCK_MS : 0
      });
      return json(res, process.env.ADMIN_KEY ? 401 : 403, {
        error: process.env.ADMIN_KEY ? "Admin kaliti noto'g'ri" : 'Faqat server turgan kompyuterdan mumkin'
      });
    }

    // Clear failure record on successful admin auth
    adminFails.delete(ip);

    if (saveCatPhoto) {
      const input = readCatalogPhoto(await readBody(req));
      const work = queue.then(async () => {
        const map = await readPhotoMap();
        const prev = map[input.productId] || {};
        let imageUrl = prev.image || '';
        if (input.image) {
          await fs.mkdir(PHOTO_DIR, { recursive: true });
          await fs.writeFile(path.join(PHOTO_DIR, `${input.productId}.webp`), input.image);
          imageUrl = `./api/catalog-photos/${input.productId}.webp?v=${Date.now()}`;
        }
        if (!imageUrl && !input.note) {
          delete map[input.productId];
        } else {
          map[input.productId] = { image: imageUrl, note: input.note };
        }
        await writePhotoMap(map);
        return { productId: input.productId, entry: map[input.productId] ?? null };
      });
      queue = work.catch(() => {});
      return json(res, 200, await work);
    }

    if (isDelCatPhoto) {
      const pid = delCatPhoto[1];
      const work = queue.then(async () => {
        const map = await readPhotoMap();
        delete map[pid];
        await writePhotoMap(map);
        await fs.rm(path.join(PHOTO_DIR, `${pid}.webp`), { force: true });
        return { ok: true };
      });
      queue = work.catch(() => {});
      return json(res, 200, await work);
    }

    const input = add ? readProduct(await readBody(req)) : null;
    const work = queue.then(async () => {
      const list = await readList();
      if (input) {
        if (list.length >= MAX_PRODUCTS) throw bad(`Stendda ${MAX_PRODUCTS} ta joy bor. Avval eskisini o'chiring`);
        const item = { id: randomBytes(6).toString('hex'), ...input.product };
        await fs.mkdir(DIR, { recursive: true });
        await fs.writeFile(path.join(DIR, `${item.id}.webp`), input.image);
        await writeList([...list, item]);
        return item;
      }
      await writeList(list.filter((p) => p.id !== remove[1]));
      await fs.rm(path.join(DIR, `${remove[1]}.webp`), { force: true });
      return { ok: true };
    });
    queue = work.catch(() => {});
    return json(res, add ? 201 : 200, await work);
  }

  /** Returns false when the request is not for /api. */
  return function handle(req, res) {
    const url = (req.url ?? '').split('?')[0];
    if (!url.startsWith('/api/')) return false;
    if (online(req, res)) return true;
    products(req, res, url).catch((err) => {
      if (!err.status) console.error(err);
      if (!res.headersSent) json(res, err.status ?? 500, { error: err.status ? err.message : 'Serverda xato' });
    });
    return true;
  };
}
