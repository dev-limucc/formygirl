import { DatabaseSync } from 'node:sqlite';

export const DEFAULT_SETTINGS = {
  herName: '',
  hisName: '',
  teddyName: 'Teddy',
  lang: 'en', // en | uz | ru
  // hidden timers (hours)
  sadAfterH: 20, // no visit for this long -> sad when she comes back
  madAfterH: 48, // no visit for this long -> mad
  poutyNoPetH: 30, // visits, but no pets/hugs for this long -> pouty
  madNoPetH: 72, // no pets/hugs for this long -> mad
};

export function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts INTEGER NOT NULL,
      dir TEXT NOT NULL,          -- 'her' (to him) | 'him' (to her)
      kind TEXT NOT NULL,         -- her: message|photo ; him: letter|gift|secret
      text TEXT, gift TEXT, effect TEXT, file TEXT,
      opened_ts INTEGER,
      wiped INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS events (ts INTEGER NOT NULL, kind TEXT NOT NULL, n REAL NOT NULL DEFAULT 1);
    CREATE INDEX IF NOT EXISTS events_ts ON events(ts);
  `);

  const getKv = db.prepare('SELECT value FROM kv WHERE key = ?');
  const putKv = db.prepare('INSERT INTO kv(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  const kv = {
    get(key, fallback) { const r = getKv.get(key); if (!r) return fallback; try { return JSON.parse(r.value); } catch { return fallback; } },
    set(key, v) { putKv.run(key, JSON.stringify(v)); return v; },
  };

  const insNote = db.prepare('INSERT INTO notes(ts, dir, kind, text, gift, effect, file) VALUES(?, ?, ?, ?, ?, ?, ?)');
  const insEvent = db.prepare('INSERT INTO events(ts, kind, n) VALUES(?, ?, ?)');

  return {
    kv,
    close() { db.close(); },
    getSettings() { return { ...DEFAULT_SETTINGS, ...kv.get('settings', {}) }; },
    setSettings(patch) {
      const cur = this.getSettings();
      const s = String;
      const next = { ...cur };
      for (const k of ['herName', 'hisName', 'teddyName']) if (k in patch) next[k] = s(patch[k] ?? '').trim().slice(0, 40);
      if (['en', 'uz', 'ru'].includes(patch.lang)) next.lang = patch.lang;
      for (const k of ['sadAfterH', 'madAfterH', 'poutyNoPetH', 'madNoPetH']) {
        const v = Number(patch[k]);
        if (k in patch && Number.isFinite(v) && v >= 1 && v <= 24 * 30) next[k] = Math.round(v);
      }
      kv.set('settings', next);
      return next;
    },
    addNote({ dir, kind, text = null, gift = null, effect = null, file = null }) {
      return Number(insNote.run(Date.now(), dir, kind, text, gift, effect, file).lastInsertRowid);
    },
    getNote(id) { return db.prepare('SELECT * FROM notes WHERE id = ?').get(id); },
    inbox() { return db.prepare("SELECT * FROM notes WHERE dir = 'him' AND opened_ts IS NULL ORDER BY id").all(); },
    letters() {
      return db.prepare("SELECT * FROM notes WHERE dir = 'him' AND opened_ts IS NOT NULL AND kind IN ('letter','gift') ORDER BY id DESC LIMIT 200").all();
    },
    open(id) {
      const n = db.prepare("SELECT * FROM notes WHERE id = ? AND dir = 'him'").get(id);
      if (!n || n.opened_ts) return null;
      if (n.kind === 'secret') {
        // one-time: the words are gone once she has read them
        db.prepare('UPDATE notes SET opened_ts = ?, text = NULL, wiped = 1 WHERE id = ?').run(Date.now(), id);
      } else {
        db.prepare('UPDATE notes SET opened_ts = ? WHERE id = ?').run(Date.now(), id);
      }
      return n;
    },
    unsend(id) {
      return db.prepare("DELETE FROM notes WHERE id = ? AND dir = 'him' AND opened_ts IS NULL").run(id).changes > 0;
    },
    fromHer() { return db.prepare("SELECT id, ts, kind, text, file FROM notes WHERE dir = 'her' ORDER BY id DESC LIMIT 300").all(); },
    sent() { return db.prepare("SELECT id, ts, kind, text, gift, effect, opened_ts, wiped FROM notes WHERE dir = 'him' ORDER BY id DESC LIMIT 300").all(); },
    event(kind, n = 1) { insEvent.run(Date.now(), kind, n); },
    stats() {
      const day = Date.now() - 24 * 3600e3, week = Date.now() - 7 * 24 * 3600e3;
      const q = db.prepare('SELECT kind, SUM(n) AS n FROM events WHERE ts >= ? GROUP BY kind');
      const pack = (rows) => Object.fromEntries(rows.map((r) => [r.kind, Math.round(r.n)]));
      const days = db.prepare("SELECT COUNT(DISTINCT date(ts / 1000, 'unixepoch', '+5 hours')) AS d FROM events WHERE kind = 'visit' AND ts >= ?").get(week).d;
      return { today: pack(q.all(day)), week: pack(q.all(week)), daysVisitedThisWeek: days };
    },
  };
}
