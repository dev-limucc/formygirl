async function handle(r) {
  if (r.status === 401) { location.reload(); throw new Error('locked'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `http ${r.status}`);
  return j;
}
export const get = (p) => fetch(p, { credentials: 'same-origin', cache: 'no-store' }).then(handle);
export const post = (p, body) => fetch(p, {
  method: 'POST', credentials: 'same-origin',
  headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}),
}).then(handle);
export const postBlob = (p, blob, headers = {}) => fetch(p, {
  method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': blob.type || 'application/octet-stream', ...headers }, body: blob,
}).then(handle);
