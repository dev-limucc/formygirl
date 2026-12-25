// Teddy's messenger: shows notifications while the page is closed, and a cosy page when there is no internet.
const OFFLINE = 'fg-offline-1';
const SAFARI = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(OFFLINE).then((c) => c.add(new Request('/offline.html', { cache: 'reload' }))).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== OFFLINE) await caches.delete(k);
  await self.clients.claim();
})()));
// only page loads: everything else is cached by its hashed name already
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(async () => (await caches.match('/offline.html')) || Response.error()));
});

self.addEventListener('push', (e) => e.waitUntil((async () => {
  let d = {};
  try { d = e.data.json(); } catch {}
  const url = d.url || '/';
  // she's looking at teddy on this very device: the letter drops on screen, no need to buzz too
  // (Safari takes push away from sites that skip a notification, so there it always shows)
  const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (!SAFARI && pages.some((c) => c.focused && new URL(c.url).pathname === url)) return;
  const o = { body: d.body || '', icon: '/icon-192.png', badge: '/badge.png', tag: d.tag || 'teddy', renotify: true, silent: !!d.silent, data: { url } };
  if (!d.silent) o.vibrate = [60, 50, 60]; // like a heartbeat
  if (d.hug) o.actions = [{ action: 'hug', title: d.hugLabel || '🤗 send a hug' }];
  await self.registration.showNotification(d.title || '🧸💗', o);
  try { await self.navigator.setAppBadge?.((await self.registration.getNotifications()).length); } catch {}
})()));

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || '/';
  e.waitUntil((async () => {
    if (e.action === 'hug') {
      const r = await fetch('/api/touch', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{"kind":"hug"}' }).catch(() => null);
      if (r?.ok) return; // hugged back without even opening the page
    }
    const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = pages.find((c) => new URL(c.url).pathname === url);
    if (open) return open.focus();
    return self.clients.openWindow(url);
  })());
});

// the browser sometimes swaps the subscription by itself: tell the server the new one
self.addEventListener('pushsubscriptionchange', (e) => e.waitUntil((async () => {
  const { key } = await (await fetch('/api/push/key', { credentials: 'same-origin' })).json();
  const sub = e.newSubscription || await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await fetch('/api/push/subscribe', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sub: sub.toJSON() }) });
})().catch(() => {})));
