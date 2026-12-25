// Web Push without any npm package: message encryption (RFC 8291, aes128gcm) + VAPID (RFC 8292),
// all from node:crypto. Works with Chrome/Android, Firefox, Edge and iOS 16.4+ home-screen apps.
import crypto from 'node:crypto';
import net from 'node:net';

const b64 = (b) => Buffer.from(b).toString('base64url');
const hkdf = (ikm, salt, info, len) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, len));

export function newVapidKeys() {
  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { x, y, d } = privateKey.export({ format: 'jwk' });
  return { x, y, d };
}
export function vapidPublic({ x, y }) {
  return b64(Buffer.concat([Buffer.from([4]), Buffer.from(x, 'base64url'), Buffer.from(y, 'base64url')]));
}

// `fixed` is only for the RFC test vector
export function encrypt(payload, { p256dh, auth }, fixed = {}) {
  const uaPub = Buffer.from(p256dh, 'base64url');
  const ecdh = crypto.createECDH('prime256v1');
  if (fixed.privateKey) ecdh.setPrivateKey(fixed.privateKey); else ecdh.generateKeys();
  const asPub = ecdh.getPublicKey();
  const ikm = hkdf(ecdh.computeSecret(uaPub), Buffer.from(auth, 'base64url'), Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub]), 32);
  const salt = fixed.salt || crypto.randomBytes(16);
  const key = hkdf(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12);
  const c = crypto.createCipheriv('aes-128-gcm', key, nonce);
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(21);
  salt.copy(head, 0); head.writeUInt32BE(4096, 16); head[20] = asPub.length;
  return Buffer.concat([head, asPub, body]);
}

export function vapidHeader(endpoint, vapid, subject, now = Date.now()) {
  const part = (o) => b64(JSON.stringify(o));
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })}`;
  const key = crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', ...vapid }, format: 'jwk' });
  const sig = crypto.sign('sha256', Buffer.from(unsigned), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${unsigned}.${b64(sig)}, k=${vapidPublic(vapid)}`;
}

// A subscription comes from a browser, so check its shape and never let it point inside the network.
export function validSub(s) {
  try {
    const u = new URL(s.endpoint);
    if (u.protocol !== 'https:' || u.port || s.endpoint.length > 1000) return false;
    if (net.isIP(u.hostname.replace(/^\[|\]$/g, '')) || !u.hostname.includes('.') || /\.(local|internal|localhost)$/.test(u.hostname)) return false;
    return Buffer.from(s.keys.p256dh, 'base64url').length === 65 && Buffer.from(s.keys.auth, 'base64url').length === 16;
  } catch { return false; }
}

export function createPush({ db, vapid, subject, fetchFn = fetch }) {
  async function one(row, body, { ttl, urgency, topic }) {
    try {
      const r = await fetchFn(row.endpoint, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: {
          Authorization: vapidHeader(row.endpoint, vapid, subject), 'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream', TTL: String(ttl), Urgency: urgency, ...(topic ? { Topic: topic } : {}),
        },
        body: encrypt(body, row),
      });
      if (r.ok) { db.subOk(row.endpoint); return 'sent'; }
      if (r.status === 404 || r.status === 410) { db.subDelete(row.endpoint); return 'gone'; }
      console.error('push', r.status, new URL(row.endpoint).host, (await r.text().catch(() => '')).slice(0, 200));
    } catch (e) { console.error('push', new URL(row.endpoint).host, e.message); }
    db.subFail(row.endpoint);
    return 'failed';
  }
  return {
    publicKey: vapidPublic(vapid),
    // msg: { title, body, tag, url, actions, silent }
    async to(role, msg, { ttl = 3 * 86400, urgency = 'high' } = {}) {
      const body = JSON.stringify(msg);
      const topic = msg.tag ? b64(crypto.createHash('sha256').update(msg.tag).digest()).slice(0, 24) : null;
      const out = await Promise.all(db.subs(role).map((s) => one(s, body, { ttl, urgency, topic })));
      return { sent: out.filter((x) => x === 'sent').length, total: out.length };
    },
  };
}
