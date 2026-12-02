// formygirl — tiny zero-dependency server (Node >= 22.5: node:http + node:sqlite)
// Her page:   /?k=<HER_TOKEN>    -> sets a cookie, then just /
// His page:   /admin?k=<ADMIN_TOKEN>
// Print both links:  node server/server.mjs --links
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.mjs';
import { createMood } from './mood.mjs';
import { createNotifier } from './notify.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const MODELS_DIR = path.resolve(process.env.MODELS_DIR || path.join(DATA_DIR, 'models'));
const UPLOADS = path.join(DATA_DIR, 'uploads');
const PORT = Number(process.env.PORT || 5680);
const HOST = process.env.HOST || '127.0.0.1';
const PUBLIC_URL = (process.env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const SECURE = PUBLIC_URL.startsWith('https://');

fs.mkdirSync(UPLOADS, { recursive: true });
fs.mkdirSync(MODELS_DIR, { recursive: true });

// ---------- secrets (env wins, otherwise generated once into data/secrets.json) ----------
function loadSecrets() {
  const file = path.join(DATA_DIR, 'secrets.json');
  let s = {};
  try { s = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  let changed = false;
  for (const k of ['her', 'admin']) {
    if (!s[k]) { s[k] = crypto.randomBytes(18).toString('base64url'); changed = true; }
  }
  if (changed) fs.writeFileSync(file, JSON.stringify(s, null, 2), { mode: 0o600 });
  return { her: process.env.HER_TOKEN || s.her, admin: process.env.ADMIN_TOKEN || s.admin };
}
const SECRETS = loadSecrets();

if (process.argv.includes('--links')) {
  console.log(`her page : ${PUBLIC_URL}/?k=${SECRETS.her}`);
  console.log(`your page: ${PUBLIC_URL}/admin?k=${SECRETS.admin}`);
  process.exit(0);
}

const db = openDb(path.join(DATA_DIR, 'formygirl.db'));
const notify = createNotifier({ token: process.env.TG_BOT_TOKEN, chatId: process.env.TG_CHAT_ID, publicUrl: PUBLIC_URL });
const mood = createMood(db, notify);

// ---------- helpers ----------
const safeEq = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function who(req) {
  const c = cookies(req);
  if (safeEq(c.fg_admin, SECRETS.admin)) return 'admin';
  if (safeEq(c.fg_her, SECRETS.her)) return 'her';
  return null;
}
function setCookie(res, name, value) {
  const attrs = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${60 * 60 * 24 * 400}`];
  if (SECURE) attrs.push('Secure');
  const prev = res.getHeader('Set-Cookie') || [];
  res.setHeader('Set-Cookie', [...prev, attrs.join('; ')]);
}
const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Frame-Options': 'DENY',
};
function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...SEC_HEADERS, ...headers });
  res.end(body);
}
function json(res, status, obj) {
  send(res, status, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
}
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('too big'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req) {
  const buf = await readBody(req, 64 * 1024);
  try { return JSON.parse(buf.toString('utf8') || '{}'); } catch { throw Object.assign(new Error('bad json'), { status: 400 }); }
}
const clean = (s, max) => String(s ?? '').replace(/\r/g, '').trim().slice(0, max);

// ---------- static files ----------
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2',
};
function serveFile(req, res, file, cache) {
  let stat;
  try { stat = fs.statSync(file); if (!stat.isFile()) throw 0; } catch { return send(res, 404, 'not found'); }
  const ext = path.extname(file).toLowerCase();
  const headers = { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': cache, Vary: 'Accept-Encoding' };
  const ae = req.headers['accept-encoding'] || '';
  let f = file;
  if (/\bbr\b/.test(ae) && fs.existsSync(file + '.br')) { f = file + '.br'; headers['Content-Encoding'] = 'br'; }
  else if (/\bgzip\b/.test(ae) && fs.existsSync(file + '.gz')) { f = file + '.gz'; headers['Content-Encoding'] = 'gzip'; }
  headers['Content-Length'] = fs.statSync(f).size;
  res.writeHead(200, { ...SEC_HEADERS, ...headers });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(f).pipe(res);
}
function inside(base, rel) {
  const p = path.resolve(base, '.' + path.posix.normalize('/' + rel));
  return p.startsWith(base + path.sep) ? p : null;
}

// ---------- notes (things sent between them) ----------
const GIFTS = new Set(['tulip', 'bouquet', 'chocolate', 'strawberry', 'cupcake', 'balloon', 'star', 'ring', 'teddy', 'kiss', 'letter', 'cake']);
const EFFECTS = new Set(['hearts', 'petals', 'stars', 'confetti']);
function noteForHer(n) {
  return { id: n.id, ts: n.ts, kind: n.kind, text: n.text, gift: n.gift, effect: n.effect, opened: n.opened_ts };
}

// ---------- API ----------
async function api(req, res, url, role) {
  const p = url.pathname;
  const isHer = role === 'her';

  if (p === '/api/state' && req.method === 'GET') {
    const m = isHer ? mood.visit() : mood.peek();
    return json(res, 200, {
      role, mood: m, settings: db.getSettings(), model: modelInfo(),
      inbox: db.inbox().map(noteForHer), letters: db.letters().map(noteForHer),
    });
  }
  if (p === '/api/inbox' && req.method === 'GET') {
    return json(res, 200, { inbox: db.inbox().map(noteForHer), mood: mood.peek() });
  }
  if (p === '/api/interact' && req.method === 'POST') {
    const b = await readJson(req);
    if (!isHer) return json(res, 200, { mood: mood.peek(), preview: true });
    return json(res, 200, { mood: mood.interact(b) });
  }
  if (p === '/api/message' && req.method === 'POST') {
    const b = await readJson(req);
    const text = clean(b.text, 2000);
    if (!text) return json(res, 400, { error: 'empty' });
    if (!isHer) return json(res, 200, { ok: true, preview: true });
    const id = db.addNote({ dir: 'her', kind: 'message', text });
    notify.message(db.getSettings(), text).catch(() => {});
    return json(res, 200, { ok: true, id });
  }
  if (p === '/api/photo' && req.method === 'POST') {
    const buf = await readBody(req, 8 * 1024 * 1024);
    const type = sniffImage(buf);
    if (!type) return json(res, 400, { error: 'not an image' });
    let caption = '';
    try { caption = clean(decodeURIComponent(req.headers['x-caption'] || ''), 500); } catch {}
    if (!isHer) return json(res, 200, { ok: true, preview: true });
    const file = `${Date.now().toString(36)}-${crypto.randomBytes(5).toString('hex')}.${type}`;
    fs.writeFileSync(path.join(UPLOADS, file), buf);
    const id = db.addNote({ dir: 'her', kind: 'photo', text: caption, file });
    notify.photo(db.getSettings(), path.join(UPLOADS, file), caption).catch(() => {});
    return json(res, 200, { ok: true, id });
  }
  if (p === '/api/open' && req.method === 'POST') {
    const b = await readJson(req);
    if (!isHer) return json(res, 200, { ok: true, preview: true });
    const n = db.open(Number(b.id));
    if (n) notify.opened(db.getSettings(), n).catch(() => {});
    return json(res, 200, { ok: !!n });
  }

  // ----- his side -----
  if (!p.startsWith('/api/admin/')) return json(res, 404, { error: 'no such api' });
  if (role !== 'admin') return json(res, 403, { error: 'forbidden' });

  if (p === '/api/admin/overview' && req.method === 'GET') {
    return json(res, 200, {
      settings: db.getSettings(), mood: mood.peek(), stats: db.stats(),
      fromHer: db.fromHer(), sent: db.sent(), model: modelInfo(), notify: notify.enabled,
    });
  }
  if (p === '/api/admin/send' && req.method === 'POST') {
    const b = await readJson(req);
    const kind = ['letter', 'gift', 'secret'].includes(b.kind) ? b.kind : null;
    if (!kind) return json(res, 400, { error: 'bad kind' });
    const text = clean(b.text, 2000);
    const gift = kind === 'gift' ? (GIFTS.has(b.gift) ? b.gift : 'tulip') : null;
    const effect = EFFECTS.has(b.effect) ? b.effect : 'hearts';
    if (kind !== 'gift' && !text) return json(res, 400, { error: 'empty' });
    const id = db.addNote({ dir: 'him', kind, text, gift, effect });
    return json(res, 200, { ok: true, id });
  }
  if (p === '/api/admin/unsend' && req.method === 'POST') {
    const b = await readJson(req);
    return json(res, 200, { ok: db.unsend(Number(b.id)) });
  }
  if (p === '/api/admin/settings' && req.method === 'POST') {
    const b = await readJson(req);
    return json(res, 200, { settings: db.setSettings(b) });
  }
  if (p === '/api/admin/mood' && req.method === 'POST') {
    const b = await readJson(req);
    return json(res, 200, { mood: mood.force(b.kind) });
  }
  const m = p.match(/^\/api\/admin\/photo\/(\d+)$/);
  if (m && req.method === 'GET') {
    const n = db.getNote(Number(m[1]));
    if (!n || !n.file) return send(res, 404, 'not found');
    return serveFile(req, res, path.join(UPLOADS, path.basename(n.file)), 'private, max-age=86400');
  }
  return json(res, 404, { error: 'no such api' });
}

function sniffImage(b) {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') return 'webp';
  return null;
}

// The real teddy model lives outside the repo (data/models/teddy.glb + teddy.json).
function modelInfo() {
  const glb = path.join(MODELS_DIR, 'teddy.glb');
  if (!fs.existsSync(glb)) return null;
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(path.join(MODELS_DIR, 'teddy.json'), 'utf8')); } catch {}
  const ver = (f) => Math.floor(fs.statSync(f).mtimeMs).toString(36);
  const low = path.join(MODELS_DIR, 'teddy-low.glb');
  return {
    url: `/models/teddy.glb?v=${ver(glb)}`,
    ...(fs.existsSync(low) ? { urlLow: `/models/teddy-low.glb?v=${ver(low)}` } : {}),
    ...cfg,
  };
}

// ---------- routing ----------
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;

    if (p === '/healthz') return send(res, 200, 'ok', { 'Content-Type': 'text/plain' });

    // magic links
    const k = url.searchParams.get('k');
    if (k && (p === '/' || p === '/admin')) {
      if (p === '/admin' && safeEq(k, SECRETS.admin)) { setCookie(res, 'fg_admin', k); return send(res, 302, '', { Location: '/admin' }); }
      if (p === '/' && safeEq(k, SECRETS.her)) { setCookie(res, 'fg_her', k); return send(res, 302, '', { Location: '/' }); }
      if (p === '/' && safeEq(k, SECRETS.admin)) { setCookie(res, 'fg_admin', k); return send(res, 302, '', { Location: '/' }); }
      return send(res, 302, '', { Location: '/' });
    }

    const role = who(req);

    if (p.startsWith('/api/')) {
      if (!role) return json(res, 401, { error: 'locked' });
      return await api(req, res, url, role);
    }
    if (p.startsWith('/assets/')) {
      const f = inside(path.join(DIST, 'assets'), p.slice('/assets/'.length));
      return f ? serveFile(req, res, f, 'public, max-age=31536000, immutable') : send(res, 404, 'not found');
    }
    if (p.startsWith('/models/')) {
      if (!role) return send(res, 401, 'locked');
      const rel = p.slice('/models/'.length);
      const f = inside(MODELS_DIR, rel) || null;
      if (f && fs.existsSync(f)) return serveFile(req, res, f, 'private, max-age=604800');
      const d = inside(path.join(DIST, 'models'), rel);
      return d ? serveFile(req, res, d, 'private, max-age=604800') : send(res, 404, 'not found');
    }
    if (['/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', '/favicon.ico', '/robots.txt'].includes(p)) {
      return serveFile(req, res, path.join(DIST, p.slice(1)), 'public, max-age=86400');
    }
    if (p === '/admin') {
      return serveFile(req, res, path.join(DIST, role === 'admin' ? 'admin.html' : 'locked.html'), 'no-store');
    }
    if (p === '/') {
      return serveFile(req, res, path.join(DIST, role ? 'index.html' : 'locked.html'), 'no-store');
    }
    return send(res, 404, 'not found');
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    if (!res.headersSent) json(res, status, { error: status === 500 ? 'oops' : e.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`formygirl on http://${HOST}:${PORT} (public ${PUBLIC_URL}) data=${DATA_DIR} tg=${notify.enabled ? 'on' : 'off'}`);
});
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { server.close(); db.close(); process.exit(0); });
