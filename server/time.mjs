// Dates in her time zone (the browser tells us which one).
export function validTz(tz) {
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return typeof tz === 'string' && tz.length < 60; } catch { return false; }
}
const fmts = new Map();
function parts(ts, tz) {
  if (!fmts.has(tz)) fmts.set(tz, new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
  return Object.fromEntries(fmts.get(tz).formatToParts(ts).map((p) => [p.type, p.value]));
}
export const localDay = (ts, tz) => { const p = parts(ts, tz); return `${p.year}-${p.month}-${p.day}`; };
export const localTime = (ts, tz) => { const p = parts(ts, tz); return `${p.hour}:${p.minute}`; };
export const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
export const isTime = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400e3);
export function inQuiet(time, from, to) {
  if (!from || !to || from === to) return false;
  return from < to ? time >= from && time < to : time >= from || time < to;
}
// together = day number (the first day is day 1), meetIn = days until they see each other
export function dayCounts(settings, today) {
  return {
    together: settings.sinceDate && settings.sinceDate <= today ? daysBetween(settings.sinceDate, today) + 1 : null,
    meetIn: settings.meetDate && settings.meetDate >= today ? daysBetween(today, settings.meetDate) : null,
  };
}
