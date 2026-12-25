// The clock: delivers scheduled letters and sends teddy's little nudges. Runs every 20 s.
import { daysBetween, inQuiet, isTime, localDay, localTime } from './time.mjs';

const H = 3600e3;
const MISS_STEPS = [0, 24, 72]; // extra hours after missAfterH; three soft nudges, then he waits quietly

export function createSchedule({ db, notify, live, deliver }) {
  function tick(now = Date.now()) {
    for (const n of db.takeDue(now)) deliver(n);

    const st = db.getSettings(), tz = db.tz();
    const day = localDay(now, tz), time = localTime(now, tz);
    const quiet = inQuiet(time, st.quietFrom, st.quietTo);
    const done = db.kv.get('nudges', {});
    const once = (key, fn) => { if (done[key] === day) return; done[key] = day; db.kv.set('nudges', done); fn(); };
    // "at 09:00", but if the server was asleep then, up to an hour late is still fine
    const at = (hhmm) => { if (!isTime(hhmm)) return false; const m = (s) => +s.slice(0, 2) * 60 + +s.slice(3); const d = m(time) - m(hhmm); return d >= 0 && d < 60; };

    if (at(st.morningAt)) once('morning', () => notify.nudge('morning'));
    if (at(st.nightAt)) once('night', () => { if (!live.isLive('her')) notify.nudge('night'); });

    if (at('10:00')) {
      if (st.sinceDate && st.sinceDate < day) {
        const n = daysBetween(st.sinceDate, day) + 1, years = +day.slice(0, 4) - +st.sinceDate.slice(0, 4);
        if (day.slice(5) === st.sinceDate.slice(5) && years > 0) once('milestone', () => notify.milestone('years', years));
        else if (n % 100 === 0) once('milestone', () => notify.milestone('days', n));
      }
      const left = st.meetDate ? daysBetween(day, st.meetDate) : null;
      if (left === 1 || left === 0) once('meet', () => notify.milestone(left ? 'meet1' : 'meet0'));
    }

    // she's been away: at most three soft nudges per absence, never at night
    const last = db.kv.get('state', {}).lastVisit;
    if (st.missOn && last && !quiet && !live.isLive('her')) {
      const m = db.kv.get('miss', {});
      const step = m.since === last ? m.step : 0;
      if (step < MISS_STEPS.length && now - last >= (st.missAfterH + MISS_STEPS[step]) * H) {
        // skip steps that are long past, so one nudge goes out instead of three in a row
        let next = step + 1;
        while (next < MISS_STEPS.length && now - last >= (st.missAfterH + MISS_STEPS[next]) * H) next++;
        db.kv.set('miss', { since: last, step: next });
        notify.nudge('miss', { i: next - 1 });
      }
    }
  }
  return {
    tick,
    start() { const h = setInterval(() => { try { tick(); } catch (e) { console.error('schedule', e); } }, 20000); h.unref(); return h; },
  };
}
