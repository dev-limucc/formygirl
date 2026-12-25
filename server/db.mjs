import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { isDay, isTime, localDay, validTz } from './time.mjs';

export const DEFAULT_SETTINGS = {
  herName: '',
  hisName: '',
  teddyName: 'Teddy',
  lang: 'en', // en | uz | ru
  sinceDate: '', // YYYY-MM-DD: "day 412 together"
  meetDate: '', // YYYY-MM-DD: "12 days until we meet"
  // hidden timers (hours)
  sadAfterH: 20, // no visit for this long -> sad when she comes back
  madAfterH: 48, // no visit for this long -> mad
  poutyNoPetH: 30, // visits, but no pets/hugs for this long -> pouty
  madNoPetH: 72, // no pets/hugs for this long -> mad
  // notifications to her
  missOn: true, // a soft "i saved you a hug" when she's away
  missAfterH: 16,
  morningAt: '', // HH:MM in her time zone, '' = off
  nightAt: '',
  quietFrom: '23:00', // no nudges in these hours; letters arrive without a sound
  quietTo: '08:00',
  // notifications to him
  hisHugs: true, // long hugs, hugging back, cheering him up
  hisOpened: true, // she opened a letter / gift
  hisCheckin: true, // how she feels today
  hisVisits: true, // she's back after a long time
};
// what her page gets to know (the timers stay hidden)
const PUBLIC = ['herName', 'hisName', 'teddyName', 'lang', 'sinceDate', 'meetDate'];
export const publicSettings = (s) => Object.fromEntries(PUBLIC.map((k) => [k, s[k]]));

const NOW_DELIVERED = '(deliver_ts IS NULL OR deliver_ts <= ?)';

export function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts INTEGER NOT NULL,
      dir TEXT NOT NULL,          -- 'her' (to him) | 'him' (to her)
      kind TEXT NOT NULL,         -- her: message|photo|voice ; him: letter|gift|secret|voice|openwhen
      text TEXT, gift TEXT, effect TEXT, file TEXT,
      opened_ts INTEGER,
      wiped INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS events (ts INTEGER NOT NULL, kind TEXT NOT NULL, n REAL NOT NULL DEFAULT 1);
    CREATE INDEX IF NOT EXISTS events_ts ON events(ts);
  `);
  migrate(db, file);

  const getKv = db.prepare('SELECT value FROM kv WHERE key = ?');
  const putKv = db.prepare('INSERT INTO kv(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  const kv = {
    get(key, fallback) { const r = getKv.get(key); if (!r) return fallback; try { return JSON.parse(r.value); } catch { return fallback; } },
    set(key, v) { putKv.run(key, JSON.stringify(v)); return v; },
  };

  const insNote = db.prepare('INSERT INTO notes(ts, dir, kind, text, gift, effect, file, deliver_ts, announced, label, dur) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const insEvent = db.prepare('INSERT INTO events(ts, kind, n) VALUES(?, ?, ?)');
  const tz = () => kv.get('tz', 'Asia/Tashkent');

  return {
    kv,
    close() { db.close(); },
    tz,
    setTz(v) { if (v && v !== tz() && validTz(v)) kv.set('tz', v); },
    today(now = Date.now()) { return localDay(now, tz()); },

    getSettings() { return { ...DEFAULT_SETTINGS, ...kv.get('settings', {}) }; },
    setSettings(patch) {
      const next = { ...this.getSettings() };
      for (const k of ['herName', 'hisName', 'teddyName']) if (k in patch) next[k] = String(patch[k] ?? '').trim().slice(0, 40);
      if (['en', 'uz', 'ru'].includes(patch.lang)) next.lang = patch.lang;
      for (const k of ['sadAfterH', 'madAfterH', 'poutyNoPetH', 'madNoPetH', 'missAfterH']) {
        const v = Number(patch[k]);
        if (k in patch && Number.isFinite(v) && v >= 1 && v <= 24 * 30) next[k] = Math.round(v);
      }
      for (const k of ['sinceDate', 'meetDate']) if (k in patch && (patch[k] === '' || isDay(patch[k]))) next[k] = patch[k];
      for (const k of ['morningAt', 'nightAt', 'quietFrom', 'quietTo']) if (k in patch && (patch[k] === '' || isTime(patch[k]))) next[k] = patch[k];
      for (const k of ['missOn', 'hisHugs', 'hisOpened', 'hisCheckin', 'hisVisits']) if (typeof patch[k] === 'boolean') next[k] = patch[k];
      kv.set('settings', next);
      return next;
    },

    // ---------- notes ----------
    addNote({ dir, kind, text = null, gift = null, effect = null, file = null, deliverTs = null, label = null, dur = null }) {
      return Number(insNote.run(Date.now(), dir, kind, text, gift, effect, file, deliverTs, deliverTs ? 0 : 1, label, dur).lastInsertRowid);
    },
    getNote(id) { return db.prepare('SELECT * FROM notes WHERE id = ?').get(id); },
    inbox(now = Date.now()) {
      return db.prepare(`SELECT * FROM notes WHERE dir = 'him' AND opened_ts IS NULL AND kind != 'openwhen' AND ${NOW_DELIVERED} ORDER BY COALESCE(deliver_ts, ts), id`).all(now);
    },
    sealed(now = Date.now()) {
      return db.prepare(`SELECT * FROM notes WHERE dir = 'him' AND opened_ts IS NULL AND kind = 'openwhen' AND ${NOW_DELIVERED} ORDER BY id`).all(now);
    },
    letters() {
      return db.prepare("SELECT * FROM notes WHERE dir = 'him' AND opened_ts IS NOT NULL AND kind IN ('letter','gift','voice','openwhen') ORDER BY COALESCE(deliver_ts, ts) DESC LIMIT 200").all();
    },
    open(id, now = Date.now()) {
      const n = db.prepare(`SELECT * FROM notes WHERE id = ? AND dir = 'him' AND ${NOW_DELIVERED}`).get(id, now);
      if (!n || n.opened_ts) return null;
      if (n.kind === 'secret') {
        // one-time: the words (and the picture) are gone once she has seen them
        db.prepare('UPDATE notes SET opened_ts = ?, text = NULL, file = NULL, wiped = 1 WHERE id = ?').run(now, id);
      } else {
        db.prepare('UPDATE notes SET opened_ts = ? WHERE id = ?').run(now, id);
      }
      return n;
    },
    unsend(id) {
      const n = db.prepare("SELECT * FROM notes WHERE id = ? AND dir = 'him' AND opened_ts IS NULL").get(id);
      if (n) db.prepare('DELETE FROM notes WHERE id = ?').run(id);
      return n || null;
    },
    // scheduled notes whose time has come; each is returned once
    takeDue(now = Date.now()) {
      const due = db.prepare('SELECT * FROM notes WHERE announced = 0 AND deliver_ts <= ? ORDER BY deliver_ts').all(now);
      for (const n of due) db.prepare('UPDATE notes SET announced = 1 WHERE id = ?').run(n.id);
      return due;
    },
    fromHer() { return db.prepare("SELECT id, ts, kind, text, dur FROM notes WHERE dir = 'her' ORDER BY id DESC LIMIT 300").all(); },
    sent() {
      return db.prepare("SELECT id, ts, kind, text, gift, effect, opened_ts, wiped, deliver_ts, label, dur, file IS NOT NULL AS hasFile FROM notes WHERE dir = 'him' ORDER BY id DESC LIMIT 300").all();
    },
    // outfits he has given her
    wardrobe() {
      return db.prepare("SELECT DISTINCT gift FROM notes WHERE dir = 'him' AND kind = 'gift' AND opened_ts IS NOT NULL AND gift LIKE 'wear-%'").all().map((r) => r.gift.slice(5));
    },

    // ---------- push subscriptions ----------
    subs(role) { return db.prepare('SELECT * FROM push_subs WHERE role = ?').all(role); },
    subSave(role, s, ua) {
      db.prepare(`INSERT INTO push_subs(endpoint, role, p256dh, auth, ua, ts) VALUES(?, ?, ?, ?, ?, ?)
        ON CONFLICT(endpoint) DO UPDATE SET role = excluded.role, p256dh = excluded.p256dh, auth = excluded.auth, ua = excluded.ua, fails = 0`)
        .run(s.endpoint, role, s.keys.p256dh, s.keys.auth, String(ua || '').slice(0, 200), Date.now());
      // keep the ten newest devices per person
      db.prepare('DELETE FROM push_subs WHERE role = ? AND endpoint NOT IN (SELECT endpoint FROM push_subs WHERE role = ? ORDER BY ts DESC LIMIT 10)').run(role, role);
    },
    subDelete(endpoint) { return db.prepare('DELETE FROM push_subs WHERE endpoint = ?').run(endpoint).changes > 0; },
    subOk(endpoint) { db.prepare('UPDATE push_subs SET fails = 0 WHERE endpoint = ?').run(endpoint); },
    subFail(endpoint) {
      db.prepare('UPDATE push_subs SET fails = fails + 1 WHERE endpoint = ?').run(endpoint);
      db.prepare('DELETE FROM push_subs WHERE endpoint = ? AND fails >= 20').run(endpoint);
    },

    // ---------- how she feels today ----------
    checkin(mood, now = Date.now()) {
      db.prepare('INSERT INTO checkins(day, mood, ts) VALUES(?, ?, ?) ON CONFLICT(day) DO UPDATE SET mood = excluded.mood, ts = excluded.ts').run(this.today(now), mood, now);
    },
    checkedIn(now = Date.now()) { return db.prepare('SELECT mood FROM checkins WHERE day = ?').get(this.today(now))?.mood || null; },

    // ---------- events ----------
    event(kind, n = 1) { insEvent.run(Date.now(), kind, n); },
    stats(now = Date.now()) {
      const zone = tz();
      const days = Array.from({ length: 7 }, (_, i) => ({ day: localDay(now - (6 - i) * 86400e3, zone), visit: 0, pet: 0, hug: 0, tickle: 0, mood: null }));
      const by = Object.fromEntries(days.map((d) => [d.day, d]));
      for (const e of db.prepare('SELECT ts, kind, n FROM events WHERE ts >= ?').all(now - 8 * 86400e3)) {
        const d = by[localDay(e.ts, zone)];
        if (d && e.kind in d) d[e.kind] += e.n;
      }
      for (const c of db.prepare('SELECT day, mood FROM checkins WHERE day >= ?').all(days[0].day)) if (by[c.day]) by[c.day].mood = c.mood;
      return { days, today: days[6], hugs: days.reduce((a, d) => a + d.hug, 0), daysVisited: days.filter((d) => d.visit > 0).length };
    },
  };
}

// v1 -> v2. Only adds things, so the previous release still runs on a migrated file (deploy rollback).
function migrate(db, file) {
  const cols = new Set(db.prepare('PRAGMA table_info(notes)').all().map((c) => c.name));
  if (!cols.has('deliver_ts')) {
    const backup = `${file}.before-v2`;
    if (db.prepare('SELECT COUNT(*) AS n FROM notes').get().n && !fs.existsSync(backup)) db.prepare('VACUUM INTO ?').run(backup);
    db.exec(`
      BEGIN;
      ALTER TABLE notes ADD COLUMN deliver_ts INTEGER;                  -- NULL = right away
      ALTER TABLE notes ADD COLUMN announced INTEGER NOT NULL DEFAULT 1; -- 0 = scheduled, not told yet
      ALTER TABLE notes ADD COLUMN label TEXT;                          -- open when...
      ALTER TABLE notes ADD COLUMN dur REAL;                            -- voice seconds
      COMMIT;
    `);
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS push_subs (
      endpoint TEXT PRIMARY KEY, role TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
      ua TEXT, ts INTEGER NOT NULL, fails INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS checkins (day TEXT PRIMARY KEY, mood TEXT NOT NULL, ts INTEGER NOT NULL);
  `);
}
