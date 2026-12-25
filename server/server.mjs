// formygirl — tiny zero-dependency server (Node >= 22.5: node:http + node:sqlite)
// Her page:   /?k=<HER_TOKEN>    -> sets a cookie, then just /
// His page:   /admin?k=<ADMIN_TOKEN>
// Print both links:  node server/server.mjs --links
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openDb, publicSettings } from './db.mjs';
import { createMood } from './mood.mjs';
import { createNotifier } from './notify.mjs';
import { createPush, newVapidKeys, validSub } from './push.mjs';
import { createLive } from './live.mjs';
import { createSchedule } from './schedule.mjs';
import { dayCounts } from './time.mjs';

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
  if (!s.vapid) { s.vapid = newVapidKeys(); changed = true; } // signs the push notifications
  if (changed) {
    // write aside, then swap: a crash halfway must never lose the magic links
    fs.writeFileSync(`${file}.new`, JSON.stringify(s, null, 2), { mode: 0o600 });
    fs.renameSync(`${file}.new`, file);
  }
  return { her: process.env.HER_TOKEN || s.her, admin: process.env.ADMIN_TOKEN || s.admin, vapid: s.vapid };
}
const SECRETS = loadSecrets();

if (process.argv.includes('--links')) {
  console.log(`her page : ${PUBLIC_URL}/?k=${SECRETS.her}`);
  console.log(`your page: ${PUBLIC_URL}/admin?k=${SECRETS.admin}`);
  process.exit(0);
}

const db = openDb(path.join(DATA_DIR, 'formygirl.db'));
const live = createLive({ onTogether: () => db.event('together') });
// push services want a contact URL in the signature: the site itself, no personal address
const push = createPush({ db, vapid: SECRETS.vapid, subject: SECURE ? PUBLIC_URL : 'https://example.com' });
const notify = createNotifier({ db, push, live, tg: { token: process.env.TG_BOT_TOKEN, chatId: process.env.TG_CHAT_ID }, publicUrl: PUBLIC_URL });
const mood = createMood(db, notify);
const deliver = (n) => { live.send('her', 'note', { kind: n.kind }); notify.arrived(n); };
const schedule = createSchedule({ db, notify, live, deliver });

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
function saveUpload(buf, ext) {
  const file = `${Date.now().toString(36)}-${crypto.randomBytes(5).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS, file), buf);
  return file;
}
const dropUpload = (file) => { if (file) fs.rm(path.join(UPLOADS, path.basename(file)), { force: true }, () => {}); };

// ---------- static files ----------
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2',
  '.webm': 'audio/webm', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg',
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
  const size = fs.statSync(f).size;
  // iPhones refuse to play audio from a server without byte ranges
  const range = f === file && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range && (range[1] || range[2])) {
    const from = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const to = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
    if (from > to) return send(res, 416, '', { 'Content-Range': `bytes */${size}` });
    res.writeHead(206, { ...SEC_HEADERS, ...headers, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${from}-${to}/${size}`, 'Content-Length': to - from + 1 });
    if (req.method === 'HEAD') return res.end();
    return void fs.createReadStream(f, { start: from, end: to }).pipe(res);
  }
  headers['Content-Length'] = size;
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
const FREE_WEAR = ['bow', 'glasses', 'scarf', 'santa'];
const GIFT_WEAR = ['flowers', 'crown', 'party', 'bunny', 'halo', 'nightcap']; // she gets these from him
for (const w of GIFT_WEAR) GIFTS.add(`wear-${w}`);
const SLOTS = { head: ['bow', 'santa', ...GIFT_WEAR], eyes: ['glasses'], neck: ['scarf'] };
const EFFECTS = new Set(['hearts', 'petals', 'stars', 'confetti']);
const MOODS = new Set(['love', 'happy', 'meh', 'tired', 'sad', 'angry']);
const TOUCHES = new Set(['hug', 'kiss', 'think']);

function noteForHer(n) {
  return {
    id: n.id, ts: n.deliver_ts || n.ts, kind: n.kind, text: n.text, gift: n.gift, effect: n.effect, opened: n.opened_ts,
    label: n.label, dur: n.dur, photo: !!n.file && n.kind !== 'voice',
  };
}
// a sealed letter shows only its envelope
const sealedForHer = (n) => ({ id: n.id, ts: n.deliver_ts || n.ts, kind: n.kind, label: n.label });
const inboxForHer = () => ({ inbox: db.inbox().map(noteForHer), sealed: db.sealed().map(sealedForHer) });

// ---------- API ----------
async function api(req, res, url, role) {
  const p = url.pathname;
  const isHer = role === 'her';

  if (p === '/api/state' && req.method === 'GET') {
    if (isHer) db.setTz(url.searchParams.get('tz'));
    const m = isHer ? mood.visit() : mood.peek();
    const settings = db.getSettings();
    return json(res, 200, {
      role, mood: m, settings: publicSettings(settings), model: modelInfo(),
      ...inboxForHer(), letters: db.letters().map(noteForHer),
      days: dayCounts(settings, db.today()), checkin: db.checkedIn(),
      outfit: db.kv.get('outfit', {}), wear: [...FREE_WEAR, ...db.wardrobe()], locked: GIFT_WEAR,
      touches: isHer ? db.kv.get('touches', []) : [],
    });
  }
  if (p === '/api/inbox' && req.method === 'GET') {
    return json(res, 200, { ...inboxForHer(), mood: mood.peek() });
  }

  // ----- live: presence, instant letters, hugs held by both -----
  if (p === '/api/live' && req.method === 'GET') {
    res.writeHead(200, { ...SEC_HEADERS, 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
    res.write('retry: 3000\n\n');
    return live.attach(req, res, role, url.searchParams.get('view') === 'her' ? 'her' : role);
  }
  if (p === '/api/hugging' && req.method === 'POST') {
    const b = await readJson(req);
    if (b.on && !live.isLive(role)) return json(res, 200, { ok: false });
    live.hugging(role, !!b.on);
    return json(res, 200, { ok: true });
  }
  // a hug / kiss / "thinking of you" to the other one; also what the notification button sends
  if (p === '/api/touch' && req.method === 'POST') {
    const kind = (await readJson(req)).kind;
    if (!TOUCHES.has(kind)) return json(res, 400, { error: 'bad kind' });
    if (isHer) {
      live.send('admin', 'touch', { kind });
      db.event('touch');
      if (!live.isLive('admin')) notify.touchToHim(kind);
      return json(res, 200, { ok: true, live: live.isLive('admin') });
    }
    const here = live.isLive('her');
    if (here) live.send('her', 'touch', { kind });
    else {
      // she'll feel it when she opens the page
      db.kv.set('touches', [...db.kv.get('touches', []), { kind, ts: Date.now() }].slice(-12));
      notify.touchToHer(kind);
    }
    return json(res, 200, { ok: true, live: here });
  }
  if (p === '/api/touches/seen' && req.method === 'POST') {
    if (isHer) db.kv.set('touches', []);
    return json(res, 200, { ok: true });
  }

  // ----- push notifications (both sides) -----
  if (p === '/api/push/key' && req.method === 'GET') return json(res, 200, { key: push.publicKey });
  if (p === '/api/push/subscribe' && req.method === 'POST') {
    const b = await readJson(req);
    if (!validSub(b.sub)) return json(res, 400, { error: 'bad subscription' });
    db.subSave(role, b.sub, req.headers['user-agent']);
    if (isHer) db.setTz(b.tz);
    if (b.hello) await notify.test(role);
    return json(res, 200, { ok: true });
  }
  if (p === '/api/push/unsubscribe' && req.method === 'POST') {
    return json(res, 200, { ok: db.subDelete(String((await readJson(req)).endpoint || '')) });
  }

  // ----- pictures and voices, both directions -----
  const media = p.match(/^\/api\/media\/(\d+)$/);
  if (media && req.method === 'GET') {
    const n = db.getNote(Number(media[1]));
    const hidden = isHer && n && n.dir === 'him' && ((n.deliver_ts && n.deliver_ts > Date.now()) || (n.kind === 'openwhen' && !n.opened_ts));
    if (!n || !n.file || hidden) return send(res, 404, 'not found');
    // a one-time picture must not survive in the browser cache
    return serveFile(req, res, path.join(UPLOADS, path.basename(n.file)), n.kind === 'secret' ? 'no-store' : 'private, max-age=86400');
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
    notify.message(text);
    live.send('admin', 'refresh');
    return json(res, 200, { ok: true, id });
  }
  if (p === '/api/photo' && req.method === 'POST') {
    const buf = await readBody(req, 8 * 1024 * 1024);
    const type = sniffImage(buf);
    if (!type) return json(res, 400, { error: 'not an image' });
    let caption = '';
    try { caption = clean(decodeURIComponent(req.headers['x-caption'] || ''), 500); } catch {}
    if (!isHer) return json(res, 200, { ok: true, preview: true });
    const file = saveUpload(buf, type);
    const id = db.addNote({ dir: 'her', kind: 'photo', text: caption, file });
    notify.photo(path.join(UPLOADS, file), caption);
    live.send('admin', 'refresh');
    return json(res, 200, { ok: true, id });
  }
  if (p === '/api/voice' && req.method === 'POST') {
    const buf = await readBody(req, 6 * 1024 * 1024);
    const type = sniffAudio(buf);
    if (!type) return json(res, 400, { error: 'not a voice note' });
    if (!isHer) return json(res, 200, { ok: true, preview: true });
    const dur = seconds(req.headers['x-duration']);
    const file = saveUpload(buf, type);
    const id = db.addNote({ dir: 'her', kind: 'voice', file, dur });
    notify.voice(path.join(UPLOADS, file), dur);
    live.send('admin', 'refresh');
    return json(res, 200, { ok: true, id });
  }
  if (p === '/api/checkin' && req.method === 'POST') {
    const m = (await readJson(req)).mood;
    if (!MOODS.has(m)) return json(res, 400, { error: 'bad mood' });
    if (!isHer) return json(res, 200, { ok: true, preview: true });
    db.checkin(m);
    notify.checkin(m);
    live.send('admin', 'refresh');
    return json(res, 200, { ok: true });
  }
  if (p === '/api/outfit' && req.method === 'POST') {
    const b = await readJson(req);
    const have = new Set([...FREE_WEAR, ...db.wardrobe()]);
    const outfit = {};
    for (const [slot, items] of Object.entries(SLOTS)) if (items.includes(b[slot]) && have.has(b[slot])) outfit[slot] = b[slot];
    if (isHer) db.kv.set('outfit', outfit);
    return json(res, 200, { ok: true, outfit });
  }
  if (p === '/api/open' && req.method === 'POST') {
    const b = await readJson(req);
    if (!isHer) return json(res, 200, { ok: true, preview: true });
    const n = db.open(Number(b.id));
    if (n) {
      if (n.kind === 'secret') dropUpload(n.file);
      notify.opened(n);
      live.send('admin', 'refresh');
    }
    return json(res, 200, { ok: !!n, note: n ? noteForHer(n) : null });
  }

  // ----- his side -----
  if (!p.startsWith('/api/admin/')) return json(res, 404, { error: 'no such api' });
  if (role !== 'admin') return json(res, 403, { error: 'forbidden' });

  if (p === '/api/admin/overview' && req.method === 'GET') {
    return json(res, 200, {
      settings: db.getSettings(), mood: mood.peek(), stats: db.stats(), days: dayCounts(db.getSettings(), db.today()),
      fromHer: db.fromHer(), sent: db.sent(), model: modelInfo(), telegram: notify.telegram,
      herPush: db.subs('her').length, myPush: db.subs('admin').length, here: live.isLive('her'), tz: db.tz(),
      wear: GIFT_WEAR,
    });
  }
  if (p === '/api/admin/send' && req.method === 'POST') {
    const b = await readJson(req);
    const kind = ['letter', 'gift', 'secret', 'voice', 'openwhen'].includes(b.kind) ? b.kind : null;
    if (!kind) return json(res, 400, { error: 'bad kind' });
    const text = clean(b.text, 2000);
    const gift = kind === 'gift' ? (GIFTS.has(b.gift) ? b.gift : 'tulip') : null;
    const effect = EFFECTS.has(b.effect) ? b.effect : 'hearts';
    // a picture or voice uploaded a moment ago through /api/admin/media
    const file = /^[a-z0-9]+-[a-f0-9]{10}\.(jpg|png|webp|m4a|webm|ogg)$/.test(b.file || '') && fs.existsSync(path.join(UPLOADS, b.file)) ? b.file : null;
    const isAudio = !!file && /\.(m4a|webm|ogg)$/.test(file);
    if (kind === 'voice' ? !isAudio : isAudio) return json(res, 400, { error: 'bad file' });
    if (['letter', 'secret', 'openwhen'].includes(kind) && !text && !file) return json(res, 400, { error: 'empty' });
    const label = kind === 'openwhen' ? clean(b.label, 60) : null;
    if (kind === 'openwhen' && !label) return json(res, 400, { error: 'open when what?' });
    const at = Number(b.deliverTs) || 0;
    if (at > Date.now() + 2 * 365 * 86400e3) return json(res, 400, { error: 'too far away' });
    const deliverTs = at > Date.now() + 30e3 ? at : null;
    const id = db.addNote({ dir: 'him', kind, text, gift, effect, file, label, deliverTs, dur: kind === 'voice' ? seconds(b.dur) : null });
    if (!deliverTs) deliver(db.getNote(id));
    return json(res, 200, { ok: true, id, scheduled: deliverTs });
  }
  if (p === '/api/admin/media' && req.method === 'POST') {
    const buf = await readBody(req, 8 * 1024 * 1024);
    const type = sniffImage(buf) || sniffAudio(buf);
    if (!type) return json(res, 400, { error: 'send a picture or a voice note' });
    return json(res, 200, { file: saveUpload(buf, type) });
  }
  if (p === '/api/admin/unsend' && req.method === 'POST') {
    const n = db.unsend(Number((await readJson(req)).id));
    if (n) { dropUpload(n.file); live.send('her', 'unsent', { id: n.id }); }
    return json(res, 200, { ok: !!n });
  }
  if (p === '/api/admin/settings' && req.method === 'POST') {
    const b = await readJson(req);
    return json(res, 200, { settings: db.setSettings(b) });
  }
  if (p === '/api/admin/mood' && req.method === 'POST') {
    const b = await readJson(req);
    const m = mood.force(b.kind);
    live.send('her', 'mood', { kind: m.kind, need: m.need });
    return json(res, 200, { mood: m });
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

function sniffAudio(b) {
  if (b.length < 200) return null;
  if (b.readUInt32BE(0) === 0x1a45dfa3) return 'webm';
  if (b.slice(4, 8).toString() === 'ftyp') return 'm4a';
  if (b.slice(0, 4).toString() === 'OggS') return 'ogg';
  return null;
}
const seconds = (v) => Math.min(600, Math.max(0, Math.round((Number(v) || 0) * 10) / 10));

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

// "Add to Home Screen": iPhones give the installed app an empty cookie jar, so for someone who is
// already in, the app starts with their own magic link. Strangers get the plain one.
function manifest(res, p, role) {
  const m = JSON.parse(fs.readFileSync(path.join(DIST, 'manifest.webmanifest'), 'utf8'));
  if (p === '/admin.webmanifest') Object.assign(m, { id: '/admin', name: '🧸 your side', short_name: 'your side', scope: '/admin', start_url: role === 'admin' ? `/admin?k=${SECRETS.admin}` : '/admin' });
  else if (role === 'her') m.start_url = `/?k=${SECRETS.her}`;
  send(res, 200, JSON.stringify(m), { 'Content-Type': TYPES['.webmanifest'], 'Cache-Control': 'private, no-store' });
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
    if (p === '/manifest.webmanifest' || p === '/admin.webmanifest') return manifest(res, p, role);
    if (p === '/sw.js' || p === '/offline.html') return serveFile(req, res, path.join(DIST, p.slice(1)), 'no-cache');
    if (['/icon.svg', '/icon-192.png', '/icon-512.png', '/badge.png', '/favicon.ico', '/robots.txt'].includes(p)) {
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
  console.log(`formygirl on http://${HOST}:${PORT} (public ${PUBLIC_URL}) data=${DATA_DIR} push=on tg=${notify.telegram ? 'on' : 'off'}`);
});
schedule.start();
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { live.close(); server.close(); db.close(); process.exit(0); });
