import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createPush, encrypt, newVapidKeys, validSub, vapidHeader, vapidPublic } from '../server/push.mjs';

const buf = (s) => Buffer.from(s, 'base64url');
// RFC 8291, section 5
const RFC = {
  text: 'When I grow up, I want to be a watermelon',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  out: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};
// what a browser does with the message
function decrypt(body, uaPrivate, auth) {
  const ecdh = crypto.createECDH('prime256v1'); ecdh.setPrivateKey(uaPrivate);
  const salt = body.subarray(0, 16), len = body[20], asPub = body.subarray(21, 21 + len), data = body.subarray(21 + len);
  const h = (ikm, s, info, n) => Buffer.from(crypto.hkdfSync('sha256', ikm, s, info, n));
  const ikm = h(ecdh.computeSecret(asPub), auth, Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), asPub]), 32);
  const d = crypto.createDecipheriv('aes-128-gcm', h(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), h(ikm, salt, 'Content-Encoding: nonce\0', 12));
  d.setAuthTag(data.subarray(-16));
  const plain = Buffer.concat([d.update(data.subarray(0, -16)), d.final()]);
  assert.equal(plain.at(-1), 2);
  return plain.subarray(0, -1).toString();
}

test('encryption matches the RFC 8291 example byte for byte', () => {
  const out = encrypt(RFC.text, RFC, { privateKey: buf(RFC.asPrivate), salt: buf(RFC.salt) });
  assert.equal(out.toString('base64url'), RFC.out);
});

test('a random message decrypts, emoji included', () => {
  assert.equal(decrypt(encrypt('hi 🧸💗', RFC), buf(RFC.uaPrivate), buf(RFC.auth)), 'hi 🧸💗');
});

test('VAPID header is a valid ES256 token for the push service', () => {
  const keys = newVapidKeys();
  const h = vapidHeader('https://fcm.googleapis.com/fcm/send/abc', keys, 'https://example.com', 1_700_000_000_000);
  const [, t, k] = /^vapid t=([^,]+), k=(.+)$/.exec(h);
  assert.equal(k, vapidPublic(keys));
  const [a, b, sig] = t.split('.');
  assert.deepEqual(JSON.parse(buf(b)), { aud: 'https://fcm.googleapis.com', exp: 1_700_000_000 + 43200, sub: 'https://example.com' });
  const pub = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: keys.x, y: keys.y }, format: 'jwk' });
  assert.ok(crypto.verify('sha256', Buffer.from(`${a}.${b}`), { key: pub, dsaEncoding: 'ieee-p1363' }, buf(sig)));
});

test('subscriptions may not point inside the network', () => {
  const s = (endpoint) => ({ endpoint, keys: { p256dh: RFC.p256dh, auth: RFC.auth } });
  assert.ok(validSub(s('https://fcm.googleapis.com/fcm/send/x')));
  for (const bad of ['http://fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://[::1]/x', 'https://localhost/x', 'https://box.local/x', 'https://a.com:8443/x', 'nope']) assert.ok(!validSub(s(bad)), bad);
  assert.ok(!validSub({ endpoint: 'https://a.com/x', keys: { p256dh: 'abc', auth: 'abc' } }));
});

test('dead subscriptions are forgotten, broken ones are counted', async () => {
  const log = [];
  const rows = ['https://ok.com/1', 'https://gone.com/2', 'https://bad.com/3'].map((endpoint) => ({ endpoint, p256dh: RFC.p256dh, auth: RFC.auth }));
  const db = { subs: () => rows, subOk: (e) => log.push(['ok', e]), subDelete: (e) => log.push(['del', e]), subFail: (e) => log.push(['fail', e]) };
  const status = { 'ok.com': 201, 'gone.com': 410, 'bad.com': 500 };
  const seen = [];
  const push = createPush({ db, vapid: newVapidKeys(), subject: 'https://example.com', fetchFn: async (u, o) => { seen.push(o); return new Response(null, { status: status[new URL(u).host] }); } });
  const err = console.error; console.error = () => {};
  const r = await push.to('her', { title: 'x', tag: 'note-1' });
  console.error = err;
  assert.deepEqual(r, { sent: 1, total: 3 });
  assert.deepEqual(log.sort(), [['del', 'https://gone.com/2'], ['fail', 'https://bad.com/3'], ['ok', 'https://ok.com/1']]);
  assert.equal(seen[0].headers['Content-Encoding'], 'aes128gcm');
  assert.match(seen[0].headers.Topic, /^[\w-]{1,32}$/);
});
