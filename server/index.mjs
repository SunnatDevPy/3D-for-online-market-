/**
 * The finished shop on one port: the built site (dist) and /api.
 * Start: npm run build && npm start
 *
 * Security hardening:
 *   - Strict path traversal, null-byte, dotfile, symlink & extension allowlist checks
 *   - Bounded in-memory static file cache (never caches 404s or arbitrary paths)
 *   - Slowloris protection (headersTimeout, requestTimeout, keepAliveTimeout, maxHeadersCount)
 *   - Full security headers including strict Content-Security-Policy
 *   - /healthz liveness probe & graceful SIGTERM shutdown
 */
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { createApi } from './api.mjs';

const ROOT = path.resolve('dist');
const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '127.0.0.1';
const MAX_CACHE_ENTRIES = 240;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm'
};
const PACK = new Set(['.html', '.js', '.css', '.json', '.svg', '.glb', '.wasm']);

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "connect-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "media-src 'self' data: blob:",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'"
].join('; ');

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Content-Security-Policy': CSP
};

const api = createApi();
/** path -> file content, read once (bounded) */
const files = new Map();

async function readFile(file) {
  const known = files.get(file);
  if (known) return known;

  const real = await fs.realpath(file);
  if (!real.startsWith(ROOT + path.sep)) throw new Error('outside');
  const st = await fs.stat(real);
  if (!st.isFile()) throw new Error('not-file');

  const body = await fs.readFile(real);
  const entry = { body, packed: PACK.has(path.extname(real)) ? gzipSync(body) : null };
  if (files.size < MAX_CACHE_ENTRIES) files.set(file, entry);
  return entry;
}

const server = http.createServer(async (req, res) => {
  const rawUrl = req.url ?? '/';
  if (rawUrl.length > 2048 || rawUrl.includes('\0')) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end();
    return;
  }

  const pathname = rawUrl.split('?')[0];
  if (pathname === '/healthz' && (req.method === 'GET' || req.method === 'HEAD')) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : 'ok');
    return;
  }

  if (api(req, res)) return;

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  try {
    const decoded = decodeURIComponent(pathname);
    // Reject traversal attempts, backslashes, or dotfiles (e.g. /.env, /.git)
    if (decoded.includes('\0') || decoded.includes('\\') || decoded.includes('..') || /\/\./.test(decoded)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' }).end('Topilmadi');
      return;
    }

    const rel = decoded.endsWith('/') ? `${decoded}index.html` : decoded;
    const ext = path.extname(rel).toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(TYPES, ext)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' }).end('Topilmadi');
      return;
    }

    const file = path.resolve(ROOT, `.${rel}`);
    if (!file.startsWith(ROOT + path.sep)) throw new Error('outside');

    const { body, packed } = await readFile(file);
    const zip = packed && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const isHtml = ext === '.html';
    res.writeHead(200, {
      'Content-Type': TYPES[ext],
      'Content-Length': (zip ? packed : body).length,
      ...(zip ? { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : {}),
      // Hashed Vite bundles cached 1 year; static models/images 10 min; HTML never stale
      'Cache-Control': isHtml
        ? 'no-cache'
        : /[\\/]assets[\\/][\w-]+-[\w-]{8}\.(js|css)$/.test(file)
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=600',
      ...(isHtml ? SECURITY_HEADERS : { 'X-Content-Type-Options': 'nosniff' })
    });
    res.end(req.method === 'HEAD' ? undefined : zip ? packed : body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' }).end('Topilmadi');
  }
});

// Slowloris & abusive socket mitigation
server.headersTimeout = 10_000;
server.requestTimeout = 20_000;
server.keepAliveTimeout = 15_000;
server.maxHeadersCount = 40;

server.listen(PORT, HOST, () => console.log(`Do'kon tayyor: http://${HOST}:${PORT}`));

const shutdown = () => {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
