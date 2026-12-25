// Turning notifications on for this device (both pages use it).
import { get, post } from './api.js';

const ua = navigator.userAgent;
const IOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
export const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return ''; } };

let reg = null;
export async function initPush() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('/sw.js');
    reg = await navigator.serviceWorker.ready;
    navigator.clearAppBadge?.();
    // already on: keep the server's copy fresh (phones change it now and then)
    if ((await pushState()) === 'on') await subscribe(false);
  } catch (e) { console.warn('push', e); }
}

// on | off | denied | install (iPhone: add to home screen first) | none (this browser can't)
export async function pushState() {
  if (!('serviceWorker' in navigator)) return 'none';
  if (!('PushManager' in window) || !('Notification' in window)) return IOS && !installed() ? 'install' : 'none';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission !== 'granted') return 'off';
  const r = reg || (await navigator.serviceWorker.getRegistration());
  return r && (await r.pushManager.getSubscription()) ? 'on' : 'off';
}

const same = (buf, key) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') === key;
async function subscribe(hello) {
  const { key } = await get('/api/push/key');
  let sub = await reg.pushManager.getSubscription();
  if (sub && sub.options.applicationServerKey && !same(sub.options.applicationServerKey, key)) { await sub.unsubscribe(); sub = null; }
  if (!sub) {
    // older browsers want bytes instead of the base64url text
    const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
  }
  await post('/api/push/subscribe', { sub: sub.toJSON(), tz: tz(), hello });
}

// call it straight from a tap, or the browser won't show its question
export async function enablePush() {
  if ((await Notification.requestPermission()) !== 'granted') return pushState();
  reg ||= await navigator.serviceWorker.ready;
  await subscribe(true);
  return 'on';
}
export async function disablePush() {
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await post('/api/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
}
