// Teddy's hidden mood. Nothing here is shown to her as numbers — she only sees how he acts.
//   happy  : default
//   pouty  : she visits, but hasn't petted/hugged him for a while
//   sad    : she didn't open the site for a while
//   mad    : she was away for a long time (or no cuddles for days)
// A grievance stays until she makes up with enough affection points
// (petting session = 1, tickle = 1, hug = 2, long hug = +1).
const H = 3600e3;
const RANK = { happy: 0, pouty: 1, sad: 2, mad: 3 };
const NEED = { pouty: 3, sad: 4, mad: 8 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const int = (v, max) => clamp(Math.floor(Number(v) || 0), 0, max);

export function createMood(db, notify) {
  const load = () => ({
    love: 70, lastVisit: null, lastAffection: null, firstVisit: null, grievance: null, updated: Date.now(), lastVisitEvent: 0,
    ...db.kv.get('state', {}),
  });
  const save = (s) => db.kv.set('state', s);
  const decay = (s, now) => {
    const h = Math.max(0, (now - (s.updated || now)) / H);
    s.love = clamp(s.love - h * 0.8, 0, 100);
    s.updated = now;
  };
  const view = (s, extra = {}) => ({
    kind: s.grievance?.kind || 'happy',
    need: s.grievance?.need || 0,
    reason: s.grievance?.reason || null,
    love: Math.round(s.love),
    lastVisit: s.lastVisit,
    lastAffection: s.lastAffection,
    ...extra,
  });

  return {
    peek() {
      const s = load();
      decay(s, Date.now());
      return view(s);
    },

    // called when she opens the page
    visit() {
      const now = Date.now();
      const s = load();
      const st = db.getSettings();
      decay(s, now);
      const first = !s.lastVisit;
      if (!s.firstVisit) s.firstVisit = now;
      const awayH = s.lastVisit ? (now - s.lastVisit) / H : 0;
      const noPetH = (now - (s.lastAffection || s.firstVisit)) / H;

      let g = null;
      if (awayH >= st.madAfterH) g = { kind: 'mad', reason: 'away' };
      else if (noPetH >= st.madNoPetH) g = { kind: 'mad', reason: 'nopet' };
      else if (awayH >= st.sadAfterH) g = { kind: 'sad', reason: 'away' };
      else if (noPetH >= st.poutyNoPetH) g = { kind: 'pouty', reason: 'nopet' };
      if (g && RANK[g.kind] > RANK[s.grievance?.kind || 'happy']) {
        s.grievance = { ...g, need: NEED[g.kind], since: now };
      }

      s.lastVisit = now;
      if (now - (s.lastVisitEvent || 0) > 15 * 60e3) {
        db.event('visit');
        s.lastVisitEvent = now;
        if (awayH >= st.sadAfterH && notify) notify.back(st, awayH, s.grievance?.kind || 'happy').catch(() => {});
      }
      save(s);
      return view(s, { first, awayH: Math.round(awayH * 10) / 10 });
    },

    // batched cuddles from her page
    interact(b = {}) {
      const now = Date.now();
      const s = load();
      decay(s, now);
      const pets = int(b.pets, 10), hugs = int(b.hugs, 5), longHugs = int(b.longHugs, 5), tickles = int(b.tickles, 10), pokes = int(b.pokes, 60);
      if (pets) db.event('pet', pets);
      if (hugs) db.event('hug', hugs);
      if (tickles) db.event('tickle', tickles);
      if (pokes) db.event('poke', pokes);
      const pts = Math.min(8, pets + hugs * 2 + Math.min(longHugs, hugs) + tickles);
      let forgiven = null;
      if (pts > 0) {
        s.lastAffection = now;
        s.love = clamp(s.love + pts * 2.5, 0, 100);
        if (s.grievance) {
          s.grievance.need -= pts;
          if (s.grievance.need <= 0) {
            forgiven = s.grievance.kind;
            s.grievance = null;
            db.event('forgiven');
            if (notify) notify.forgiven(db.getSettings(), forgiven).catch(() => {});
          }
        }
      }
      save(s);
      return view(s, { forgiven });
    },

    // his remote: make teddy sad/mad/pouty/happy on purpose
    force(kind) {
      const s = load();
      decay(s, Date.now());
      if (kind in NEED) s.grievance = { kind, need: NEED[kind], reason: 'him', since: Date.now() };
      else s.grievance = null;
      save(s);
      return view(s);
    },
  };
}
