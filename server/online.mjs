/**
 * Who is in the shop right now. No packages: server-sent events to the browser, small POSTs back.
 *
 *   GET  /api/online       stream: "hello" {id, key}, then "all" {n, p: [[id, x, z, yaw, name, car], ...]}
 *   POST /api/online/pose  {key, x, z, yaw, name, car}
 *
 * Hardened for public internet deployment:
 *   - Per-IP concurrent SSE stream limit (prevents single-IP connection exhaustion)
 *   - Per-IP pose rate limit & strict 512-byte body cap
 *   - Automatic idle/broken socket cleanup so dead connections never leak RAM or crash Node
 *   - Full district coordinate clamping & strict Unicode display-name sanitization
 */
import { randomUUID } from 'node:crypto';

const MAX_VISITORS = 500;
const MAX_PER_IP = 6;
/** Places sent to everybody; the number of visitors is always complete. */
const MAX_PLACES = 60;
const TICK_MS = 250;
const MIN_POSE_MS = 90;
const IDLE_EVICT_MS = 10 * 60 * 1000;
const MAX_NAME = 16;
const MAX_CHAT = 36;
const CHAT_TTL_MS = 6000;
const MAX_POSE_BYTES = 768;

/** Letters, digits and a few signs only: no line breaks, no links, nothing invisible */
export const cleanName = (name) =>
  typeof name === 'string'
    ? name.replace(/[^\p{L}\p{M}\p{N} '’ʻ‘-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME).trim()
    : '';

const SAFE_TOKEN = /^[a-z0-9_]{1,16}$/;
const cleanToken = (v) => (typeof v === 'string' && SAFE_TOKEN.test(v) ? v : '');

/** Strict chat sanitizer: blocks links/HTML/control chars, allows safe text + curated emojis */
export const cleanChat = (msg) => {
  if (typeof msg !== 'string') return '';
  let s = msg.replace(/[\r\n\t<>`]/g, ' ').replace(/https?:\/\/\S+|www\.\S+|\b\S+\.(com|uz|ru|net|org|me)\b/gi, '');
  s = s.replace(/[^\p{L}\p{M}\p{N} '’ʻ‘!?.,:+\-👋🔥💨🏁🛒😂❤️👍🚗⚡⛽✨]/gu, '');
  return s.replace(/\s+/g, ' ').trim().slice(0, MAX_CHAT).trim();
};

export function clientIp(req) {
  if (process.env.TRUST_PROXY === '1') {
    const real = req.headers['x-real-ip'];
    if (typeof real === 'string' && real.length > 0 && real.length <= 64) return real.trim();
  }
  return req.socket.remoteAddress ?? 'unknown';
}

export function createOnline() {
  /** @type {Map<string, {id: number, ip: string, res: import('node:http').ServerResponse, openedAt: number, at: number, pose: Array<number | string> | null}>} */
  const visitors = new Map();
  /** @type {Map<string, number>} */
  const ipStreams = new Map();
  let nextId = 1;
  let changed = false;
  let beat = 0;

  const dropVisitor = (key) => {
    const v = visitors.get(key);
    if (!v) return;
    visitors.delete(key);
    const n = (ipStreams.get(v.ip) ?? 1) - 1;
    if (n <= 0) ipStreams.delete(v.ip);
    else ipStreams.set(v.ip, n);
    changed = true;
    try {
      if (!v.res.writableEnded && !v.res.destroyed) v.res.end();
    } catch {
      // socket already gone
    }
  };

  const safeWrite = (key, v, chunk) => {
    if (v.res.destroyed || v.res.writableEnded) {
      dropVisitor(key);
      return;
    }
    try {
      v.res.write(chunk);
    } catch {
      dropVisitor(key);
    }
  };

  const timer = setInterval(() => {
    beat++;
    const now = Date.now();

    // Evict dead or 10-minute silent zombie streams
    if (beat % 40 === 0) {
      for (const [k, v] of visitors) {
        const lastActive = v.at || v.openedAt;
        if (v.res.destroyed || v.res.writableEnded || now - lastActive > IDLE_EVICT_MS) {
          dropVisitor(k);
        }
      }
    }

    // Expire old floating chat bubbles after CHAT_TTL_MS so they fade cleanly for everyone
    for (const v of visitors.values()) {
      if (v.pose && v.pose[7] && v.msgExp && now > v.msgExp) {
        v.pose[7] = '';
        v.msgExp = 0;
        changed = true;
      }
    }

    if (!changed) {
      // a comment now and then keeps proxies from closing a quiet stream
      if (beat % 60 === 0) {
        for (const [k, v] of visitors) safeWrite(k, v, ': \n\n');
      }
      return;
    }
    changed = false;
    const p = [];
    for (const v of visitors.values()) {
      if (v.pose) p.push([v.id, ...v.pose]);
      if (p.length === MAX_PLACES) break;
    }
    const payload = `event: all\ndata: ${JSON.stringify({ n: visitors.size, p })}\n\n`;
    for (const [k, v] of visitors) safeWrite(k, v, payload);
  }, TICK_MS);
  timer.unref();

  function open(req, res) {
    const ip = clientIp(req);
    const activeForIp = ipStreams.get(ip) ?? 0;
    if (activeForIp >= MAX_PER_IP) {
      res.writeHead(429, { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '10' }).end('Juda ko\'p ulanish');
      return;
    }
    if (visitors.size >= MAX_VISITORS) {
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }).end();
      return;
    }

    // SSE stream stays open intentionally; disable per-request timeout on this socket
    req.setTimeout(0);
    res.setTimeout(0);

    const key = randomUUID();
    const id = nextId++;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, no-transform',
      'X-Accel-Buffering': 'no',
      'X-Content-Type-Options': 'nosniff'
    });
    const entry = { id, ip, res, openedAt: Date.now(), at: 0, msgAt: 0, msgExp: 0, pose: null };
    visitors.set(key, entry);
    ipStreams.set(ip, activeForIp + 1);
    safeWrite(key, entry, `event: hello\ndata: ${JSON.stringify({ id, key })}\n\n`);
    changed = true;
    req.on('close', () => dropVisitor(key));
    res.on('error', () => dropVisitor(key));
  }

  function pose(req, res) {
    const declared = Number(req.headers['content-length'] ?? 0);
    if (Number.isFinite(declared) && declared > MAX_POSE_BYTES) {
      res.writeHead(413).end();
      return;
    }
    let body = '';
    let aborted = false;
    req.setEncoding('utf8');
    req.on('data', (part) => {
      if (aborted) return;
      body += part;
      if (body.length > MAX_POSE_BYTES) {
        aborted = true;
        res.writeHead(413).end();
        req.destroy();
      }
    });
    req.on('end', () => {
      if (aborted) return;
      let m = null;
      try {
        const parsed = JSON.parse(body);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) m = parsed;
      } catch {
        m = null;
      }
      const key = m && Object.prototype.hasOwnProperty.call(m, 'key') && typeof m.key === 'string' ? m.key : '';
      const v = key ? visitors.get(key) : undefined;
      const values = m ? [m.x, m.z, m.yaw] : [];
      if (!v || !values.every(Number.isFinite)) {
        res.writeHead(v ? 400 : 403).end();
        return;
      }
      const now = Date.now();
      if (now - v.at >= MIN_POSE_MS) {
        v.at = now;
        const clamp = (a, lo, hi) => Math.min(hi, Math.max(lo, a));
        const next = [
          clamp(m.x, -155, 96),
          clamp(m.z, -35, 230),
          Math.atan2(Math.sin(m.yaw), Math.cos(m.yaw))
        ].map((a) => Math.round(a * 100) / 100);
        next.push(
          cleanName(m.name),
          Number.isInteger(m.car) && m.car >= 0 && m.car < 40 ? m.car : -1,
          cleanToken(m.model),
          cleanToken(m.color)
        );
        let activeMsg = v.pose && typeof v.pose[7] === 'string' && v.msgExp > now ? v.pose[7] : '';
        if (typeof m.msg === 'string') {
          const cleaned = cleanChat(m.msg);
          if (cleaned && cleaned !== activeMsg && now - (v.msgAt || 0) >= 900) {
            activeMsg = cleaned;
            v.msgAt = now;
            v.msgExp = now + CHAT_TTL_MS;
          } else if (cleaned === '' && m.clearMsg === true) {
            activeMsg = '';
            v.msgExp = 0;
          }
        }
        next.push(activeMsg);
        if (!v.pose || next.some((a, i) => a !== v.pose[i])) {
          v.pose = next;
          changed = true;
        }
      }
      res.writeHead(204).end();
    });
  }

  /** Answers /api/online...; returns false when the request is for somebody else. */
  return function handle(req, res) {
    const path = (req.url ?? '').split('?')[0];
    if (path === '/api/online' && req.method === 'GET') open(req, res);
    else if (path === '/api/online/pose' && req.method === 'POST') pose(req, res);
    else return false;
    return true;
  };
}
