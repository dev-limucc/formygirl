import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { spawn } from 'node:child_process';
import { openDb } from '../server/db.mjs';
import { createSchedule } from '../server/schedule.mjs';
import { herText } from '../server/texts.mjs';
import { dayCounts, inQuiet, localDay, localTime } from '../server/time.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'fg-'));
const H = 3600e3;

test('a v1 database keeps everything, gets a backup, and v1 can still write to it', () => {
  const file = path.join(tmp(), 'a.db');
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE notes (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, dir TEXT NOT NULL, kind TEXT NOT NULL,
    text TEXT, gift TEXT, effect TEXT, file TEXT, opened_ts INTEGER, wiped INTEGER NOT NULL DEFAULT 0);
    INSERT INTO notes(ts, dir, kind, text) VALUES (1, 'him', 'letter', 'hello'), (2, 'her', 'message', 'hi');`);
  old.close();
  const db = openDb(file);
  assert.equal(db.inbox()[0].text, 'hello');
  assert.equal(db.takeDue().length, 0, 'old letters are not announced again');
  db.close();
  assert.ok(fs.existsSync(`${file}.before-v2`));
  const back = new DatabaseSync(file);
  back.prepare('INSERT INTO notes(ts, dir, kind, text, gift, effect, file) VALUES(?, ?, ?, ?, ?, ?, ?)').run(3, 'him', 'letter', 'from v1', null, null, null);
  back.close();
  const again = openDb(file);
  assert.equal(again.inbox().length, 2);
  again.close();
});

test('scheduled letters stay hidden until their time and are announced once', () => {
  const db = openDb(path.join(tmp(), 'a.db'));
  const t = Date.now();
  const id = db.addNote({ dir: 'him', kind: 'letter', text: 'later', deliverTs: t + H });
  assert.equal(db.inbox(t).length, 0);
  assert.equal(db.open(id, t), null, 'cannot be opened early');
  assert.equal(db.takeDue(t).length, 0);
  assert.equal(db.takeDue(t + H).length, 1);
  assert.equal(db.takeDue(t + H).length, 0);
  assert.equal(db.inbox(t + H).length, 1);
  db.close();
});

function world() {
  const db = openDb(path.join(tmp(), 'a.db'));
  const sent = [];
  let here = false;
  const s = createSchedule({
    db, deliver: (n) => sent.push(`deliver:${n.id}`), live: { isLive: () => here },
    notify: { nudge: (k, v) => sent.push(v ? `${k}${v.i}` : k), milestone: (k, n) => sent.push(n ? `${k}:${n}` : k) },
  });
  return { db, sent, s, setHere: (v) => { here = v; } };
}
const at = (iso) => Date.parse(`${iso}+05:00`); // Tashkent, the default zone

test('three soft nudges per absence, never at night, none while she is here', () => {
  const { db, sent, s, setHere } = world();
  const last = at('2026-01-10T12:00:00');
  db.kv.set('state', { lastVisit: last });
  s.tick(last + 15 * H); assert.deepEqual(sent, []);
  s.tick(last + 16 * H); assert.deepEqual(sent, [], '04:00 is quiet');
  setHere(true); s.tick(at('2026-01-11T09:00:00')); assert.deepEqual(sent, []);
  setHere(false); s.tick(at('2026-01-11T09:00:00')); s.tick(at('2026-01-11T09:05:00'));
  assert.deepEqual(sent, ['miss0']);
  s.tick(last + 41 * H); s.tick(last + 45 * H); s.tick(at('2026-01-14T12:00:00')); s.tick(at('2026-01-20T12:00:00'));
  assert.deepEqual(sent, ['miss0', 'miss1', 'miss2']);
  db.kv.set('state', { lastVisit: at('2026-01-20T13:00:00') });
  s.tick(at('2026-01-25T13:00:00'));
  assert.deepEqual(sent.slice(3), ['miss2'], 'a new absence starts over, and one late nudge replaces three');
  db.close();
});

test('good morning and milestones go out once a day', () => {
  const { db, sent, s } = world();
  db.setSettings({ morningAt: '09:00', sinceDate: '2025-01-10', meetDate: '2026-01-11', missOn: false });
  for (const t of ['08:59', '09:00', '09:01', '10:00', '10:01', '12:00']) s.tick(at(`2026-01-10T${t}:00`));
  assert.deepEqual(sent, ['morning', 'years:1', 'meet1']);
  for (const t of ['09:30', '10:30']) s.tick(at(`2026-01-11T${t}:00`));
  assert.deepEqual(sent.slice(3), ['morning', 'meet0']);
  db.close();
});

test('time helpers', () => {
  assert.equal(localDay(at('2026-01-10T01:00:00'), 'Asia/Tashkent'), '2026-01-10');
  assert.equal(localTime(at('2026-01-10T00:05:00'), 'Asia/Tashkent'), '00:05');
  assert.ok(inQuiet('23:30', '23:00', '08:00') && inQuiet('07:59', '23:00', '08:00') && !inQuiet('08:00', '23:00', '08:00'));
  assert.ok(inQuiet('14:00', '13:00', '15:00') && !inQuiet('12:00', '', '08:00'));
  assert.deepEqual(dayCounts({ sinceDate: '2026-01-01', meetDate: '2026-01-05' }, '2026-01-03'), { together: 3, meetIn: 2 });
  assert.deepEqual(dayCounts({ sinceDate: '', meetDate: '2026-01-01' }, '2026-01-03'), { together: null, meetIn: null });
});

test('every notification has words in every language, with no holes', () => {
  for (const lang of ['en', 'uz', 'ru']) for (const k of ['letter', 'gift', 'secret', 'voice', 'openwhen', 'hug', 'kiss', 'think', 'miss', 'morning', 'night', 'days', 'years', 'meet1', 'meet0', 'test']) {
    for (let i = 0; i < 3; i++) {
      const m = herText({ lang, herName: 'A', hisName: 'B', teddyName: 'C' }, k, { i, n: 100 });
      assert.ok(m.title && m.body && !/[{}]/.test(m.title + m.body), `${lang}.${k}`);
    }
  }
});

test('the whole server', async (t) => {
  const dir = tmp(), port = 5900 + Math.floor(Math.random() * 90), base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['server/server.mjs'], { env: { ...process.env, PORT: port, DATA_DIR: dir, HER_TOKEN: 'her-token', ADMIN_TOKEN: 'his-token', PUBLIC_URL: '', TG_BOT_TOKEN: '', TG_CHAT_ID: '' }, stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => child.kill());
  await new Promise((r) => child.stdout.once('data', r));
  const call = async (who, p, body, headers = {}) => {
    const raw = Buffer.isBuffer(body);
    const r = await fetch(base + p, { method: body === undefined ? 'GET' : 'POST', headers: { cookie: who ? `fg_${who}=${who === 'her' ? 'her-token' : 'his-token'}` : '', ...headers }, body: body === undefined ? undefined : raw ? body : JSON.stringify(body) });
    const type = r.headers.get('content-type') || '';
    return { status: r.status, headers: r.headers, body: type.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) };
  };
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(500, 7)]);
  const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(996, 3)]);

  await t.test('strangers get nothing', async () => {
    for (const p of ['/api/state', '/api/live', '/api/push/key', '/api/media/1']) assert.equal((await call(null, p)).status, 401, p);
    assert.equal((await call('her', '/api/admin/overview')).status, 403);
    assert.equal((await call('her', '/api/admin/send', { kind: 'letter', text: 'x' })).status, 403);
  });

  await t.test('her page never learns about the hidden timers', async () => {
    const { body } = await call('her', '/api/state?tz=Europe/Berlin');
    assert.deepEqual(Object.keys(body.settings).sort(), ['herName', 'hisName', 'lang', 'meetDate', 'sinceDate', 'teddyName']);
    assert.equal((await call('admin', '/api/admin/overview')).body.tz, 'Europe/Berlin');
  });

  await t.test('open-when letters stay sealed, words and picture', async () => {
    const { file } = (await call('admin', '/api/admin/media', jpg)).body;
    const { id } = (await call('admin', '/api/admin/send', { kind: 'openwhen', label: 'sad', text: 'psst', file })).body;
    const s = (await call('her', '/api/state')).body;
    assert.equal(s.inbox.length, 0);
    assert.deepEqual(Object.keys(s.sealed[0]).sort(), ['id', 'kind', 'label', 'ts']);
    assert.equal((await call('her', `/api/media/${id}`)).status, 404);
    const o = (await call('her', '/api/open', { id })).body;
    assert.equal(o.note.text, 'psst');
    assert.ok(o.note.photo);
    assert.equal((await call('her', `/api/media/${id}`)).status, 200);
  });

  await t.test('one-time picture is really deleted', async () => {
    const { file } = (await call('admin', '/api/admin/media', jpg)).body;
    const { id } = (await call('admin', '/api/admin/send', { kind: 'secret', text: 'boo', file })).body;
    const pic = await call('her', `/api/media/${id}`);
    assert.equal(pic.headers.get('cache-control'), 'no-store');
    await call('her', '/api/open', { id });
    await new Promise((r) => setTimeout(r, 100));
    assert.ok(!fs.existsSync(path.join(dir, 'uploads', file)));
    assert.equal((await call('admin', `/api/media/${id}`)).status, 404);
  });

  await t.test('a scheduled picture cannot be peeked at', async () => {
    const { file } = (await call('admin', '/api/admin/media', jpg)).body;
    const r = (await call('admin', '/api/admin/send', { kind: 'letter', text: 'later', file, deliverTs: Date.now() + H })).body;
    assert.ok(r.scheduled);
    assert.equal((await call('her', `/api/media/${r.id}`)).status, 404);
    assert.ok(!JSON.stringify((await call('her', '/api/state')).body).includes('later'));
  });

  await t.test('voice notes, with the byte ranges iPhones need', async () => {
    const { id } = (await call('her', '/api/voice', webm, { 'x-duration': '3.4' })).body;
    const part = await call('admin', `/api/media/${id}`, undefined, { range: 'bytes=0-1' });
    assert.equal(part.status, 206);
    assert.equal(part.headers.get('content-range'), 'bytes 0-1/1000');
    assert.equal(part.body.length, 2);
    assert.equal((await call('her', '/api/voice', Buffer.alloc(900, 1))).status, 400);
    assert.equal((await call('admin', '/api/admin/send', { kind: 'voice', file: '../../secrets.json' })).status, 400);
  });

  await t.test('outfits: only what she owns', async () => {
    assert.deepEqual((await call('her', '/api/outfit', { head: 'crown', eyes: 'glasses', neck: 'nope' })).body.outfit, { eyes: 'glasses' });
    const { id } = (await call('admin', '/api/admin/send', { kind: 'gift', gift: 'wear-crown' })).body;
    await call('her', '/api/open', { id });
    assert.deepEqual((await call('her', '/api/outfit', { head: 'crown' })).body.outfit, { head: 'crown' });
    assert.deepEqual((await call('her', '/api/state')).body.outfit, { head: 'crown' });
  });

  await t.test('a hug sent while she is away waits for her', async () => {
    assert.equal((await call('admin', '/api/touch', { kind: 'hug' })).body.live, false);
    assert.equal((await call('her', '/api/state')).body.touches[0].kind, 'hug');
    await call('her', '/api/touches/seen', {});
    assert.equal((await call('her', '/api/state')).body.touches.length, 0);
  });

  await t.test('live: presence, instant delivery and a hug held by both', async () => {
    const listen = async (who) => {
      const ctl = new AbortController(), seen = [];
      const r = await fetch(`${base}/api/live`, { headers: { cookie: `fg_${who}=${who === 'her' ? 'her-token' : 'his-token'}` }, signal: ctl.signal });
      (async () => { let b = ''; try { for await (const c of r.body) { b += Buffer.from(c); let i; while ((i = b.indexOf('\n\n')) >= 0) { const m = /event: (\w+)\ndata: (.*)/.exec(b.slice(0, i)); b = b.slice(i + 2); if (m) seen.push([m[1], JSON.parse(m[2])]); } } } catch {} })();
      return { seen, stop: () => ctl.abort() };
    };
    const wait = () => new Promise((r) => setTimeout(r, 120));
    const her = await listen('her'); await wait();
    const him = await listen('admin'); await wait();
    assert.deepEqual(him.seen[0], ['hello', { here: true, hug: false }]);
    assert.deepEqual(her.seen.at(-1), ['presence', { on: true }]);
    await call('admin', '/api/admin/send', { kind: 'letter', text: 'now' }); await wait();
    assert.deepEqual(her.seen.at(-1), ['note', { kind: 'letter' }]);
    await call('her', '/api/hugging', { on: true });
    await call('admin', '/api/hugging', { on: true }); await wait();
    assert.deepEqual(her.seen.at(-1), ['together', { on: true }]);
    assert.deepEqual(him.seen.at(-1), ['together', { on: true }]);
    him.stop(); await wait();
    assert.ok(her.seen.some(([e, d]) => e === 'together' && d.on === false), 'closing the page lets go');
    her.stop();
  });

  await t.test('the installed app opens for her, but strangers learn no token', async () => {
    if (!fs.existsSync('dist/manifest.webmanifest')) return; // needs a build
    const get = async (who, p) => JSON.stringify((await call(who, p)).body);
    assert.match(await get('her', '/manifest.webmanifest'), /k=her-token/);
    assert.ok(!/token/.test(await get(null, '/manifest.webmanifest') + await get(null, '/admin.webmanifest') + await get('her', '/admin.webmanifest')));
  });
});
