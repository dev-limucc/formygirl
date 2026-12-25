// Teddy's wardrobe. Every item is built from simple shapes, coloured per vertex and merged (= one or
// two draw calls), and fitted to the real surface of whatever teddy is loaded by shooting rays at it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const PI = Math.PI;
const col = new THREE.Color();

// ---------- small modelling helpers ----------
function paint(geo, color) {
  const p = geo.attributes.position, out = new Float32Array(p.count * 3);
  const base = typeof color === 'function' ? null : new THREE.Color(color);
  for (let i = 0; i < p.count; i++) {
    const c = base || col.set(color(p.getX(i), p.getY(i), p.getZ(i), i));
    out.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
  geo.deleteAttribute('uv');
  return geo.index ? geo.toNonIndexed() : geo;
}
function put(geo, { pos = [0, 0, 0], rot = [0, 0, 0], scale = 1, quat } = {}) {
  const q = quat || new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
  const s = typeof scale === 'number' ? V(scale, scale, scale) : V(...scale);
  return geo.applyMatrix4(new THREE.Matrix4().compose(Array.isArray(pos) ? V(...pos) : pos, q, s));
}
function bend(geo, fn) {
  const p = geo.attributes.position, v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { fn(v.fromBufferAttribute(p, i)); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals();
  return geo;
}
const ball = (r, color, o = {}, n = 14) => paint(put(new THREE.SphereGeometry(1, n, Math.ceil(n * 0.7)), { ...o, scale: Array.isArray(r) ? r : [r, r, r] }), color);
const mesh = (parts, mat = {}) => new THREE.Mesh(mergeGeometries(parts, false), mat.shine
  ? new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: mat.shine, side: THREE.DoubleSide })
  : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...(mat.glow ? { emissive: mat.glow } : {}) }));

// ---------- measuring the teddy ----------
export class Fit {
  constructor(geometry) {
    this.m = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    this.ray = new THREE.Raycaster();
  }
  shoot(from, dir) { this.ray.set(from, dir.normalize()); return this.ray.intersectObject(this.m, false)[0] || null; }
  top(x, z, d = 1.75) { return this.shoot(V(x, 3, z), V(0, -1, 0))?.point.y ?? d; }
  front(x, y, d = 0.4) { return this.shoot(V(x, y, 3), V(0, 0, -1))?.point.z ?? d; }
  // where a line from outside towards `c` first touches the fur
  skin(c, dir) {
    const d = dir.clone().normalize(), hit = this.shoot(c.clone().addScaledVector(d, 3), d.clone().negate());
    return hit ? { p: hit.point, n: hit.face.normal.clone() } : { p: c.clone().addScaledVector(d, 0.5), n: d };
  }
  // a hat brim of radius r rests on the head at this height
  brim(r) { let y = 0; for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + 0.3; y += this.top(Math.cos(a) * r, Math.sin(a) * r + 0.02); } return y / 6; }
}
const HEAD = V(0, 1.3, 0.03);

// a floppy cap (santa, nightcap): a cone that falls over to one side
function softCap(fit, { r, h, trim, color, pom, side = 1, dots }) {
  const y = fit.brim(r) - 0.03;
  const tip = V(0, 0, 0);
  const fall = (p) => {
    const t = Math.max(0, p.y / h);
    p.x += side * (0.5 * t ** 2.2); p.y -= 0.5 * h * t ** 2.4; p.z += 0.06 * Math.sin(t * PI);
    const puff = 1 + 0.16 * Math.sin(Math.min(1, t * 1.3) * PI);
    p.x = p.x * puff; p.z *= puff;
  };
  const cone = new THREE.ConeGeometry(r, h, 32, 16, true).translate(0, h / 2, 0);
  const g = bend(cone, fall);
  fall(tip.set(0, h, 0));
  const parts = [paint(put(g, { pos: [0, y, 0.02] }), color)];
  // fluffy trim: a ring of overlapping puffs
  const n = 26;
  for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2; parts.push(ball([0.075, 0.062, 0.075], trim, { pos: [Math.cos(a) * r, y + 0.012 * (i % 2), Math.sin(a) * r + 0.02] }, 9)); }
  // sewn-on dots follow the same fold as the cloth
  if (dots) for (let i = 0; i < 26; i++) {
    const t = 0.12 + 0.74 * (i / 26), a = i * 2.4, k = r * (1 - t) * 1.02, s = 0.026 - 0.01 * t;
    const p = V(Math.cos(a) * k, t * h, Math.sin(a) * k);
    fall(p);
    parts.push(ball(s, dots, { pos: [p.x, p.y + y, p.z + 0.02] }, 7));
  }
  parts.push(ball(0.085, pom, { pos: [tip.x, tip.y + y - 0.01, tip.z + 0.02] }, 14));
  return mesh(parts);
}
function heartShape(s) {
  const h = new THREE.Shape();
  h.moveTo(0, -0.95 * s);
  h.bezierCurveTo(-1.5 * s, 0.05 * s, -1.05 * s, 1.15 * s, 0, 0.45 * s);
  h.bezierCurveTo(1.05 * s, 1.15 * s, 1.5 * s, 0.05 * s, 0, -0.95 * s);
  return h;
}

const MAKE = {
  bow(fit) {
    const loop = (s) => paint(put(bend(new THREE.SphereGeometry(1, 20, 14).scale(0.17, 0.135, 0.07), (p) => {
      const t = Math.min(1, Math.max(0, (s * p.x + 0.17) / 0.34)); // pinched at the knot, full at the end
      p.y *= 0.35 + 0.8 * t; p.z *= 0.6 + 0.5 * t;
    }), { pos: [s * 0.16, 0, 0], rot: [0, -s * 0.25, s * 0.16] }), (x) => (Math.abs(x) < 0.09 ? '#e8468a' : '#ff74ac'));
    const tail = (s) => paint(put(new THREE.SphereGeometry(1, 10, 10), { pos: [s * 0.075, -0.13, -0.005], rot: [0, 0, s * 0.42], scale: [0.045, 0.12, 0.022] }), '#f2559a');
    const m = mesh([loop(1), loop(-1), tail(1), tail(-1), ball([0.052, 0.062, 0.062], '#ff5a9d', { pos: [0, 0, 0.02] })]);
    const s = fit.skin(HEAD, V(0.5, 0.95, 0.42));
    m.position.copy(s.p).addScaledVector(s.n, 0.055);
    m.rotation.set(-0.2, 0.25, -0.42);
    return m;
  },
  santa: (fit) => softCap(fit, { r: 0.37, h: 0.78, trim: '#fffaf6', color: (x, y) => (y > 1.9 ? '#e23246' : '#d3283d'), pom: '#fffaf6' }),
  nightcap: (fit) => softCap(fit, {
    r: 0.36, h: 0.92, side: -1, trim: '#fff3c9', pom: '#ffe27a', color: '#7f8fe8', dots: '#fff0b0',
  }),
  crown(fit) {
    const r = 0.25, y = fit.brim(r) + 0.02, parts = [], n = 8;
    parts.push(paint(new THREE.CylinderGeometry(r * 1.04, r, 0.09, 40, 1, true).translate(0, 0.02, 0), '#ffc93c'));
    for (const [dy, k] of [[-0.03, 1], [0.065, 1.045]]) parts.push(paint(put(new THREE.TorusGeometry(r * k, 0.016, 8, 44), { pos: [0, dy, 0], rot: [PI / 2, 0, 0] }), '#ffe08a'));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2 + PI / 2, c = Math.cos(a), s = Math.sin(a), big = i % 2 === 0;
      parts.push(paint(put(new THREE.ConeGeometry(0.062, big ? 0.19 : 0.13, 4), { pos: [c * r * 1.06, big ? 0.15 : 0.12, s * r * 1.06], rot: [0, -a, 0] }), '#ffc93c'));
      parts.push(ball(big ? 0.03 : 0.022, big ? '#ff5f9e' : '#fff6da', { pos: [c * r * 1.06, big ? 0.255 : 0.195, s * r * 1.06] }, 10));
      parts.push(ball([0.024, 0.024, 0.024], big ? '#7fd6ff' : '#ff8fbe', { pos: [c * r * 1.05, 0.018, s * r * 1.05] }, 8));
    }
    const m = mesh(parts, { shine: 0x8a6a2a });
    m.position.set(0, y, 0.02); m.rotation.set(0.05, 0, -0.07);
    return m;
  },
  party(fit) {
    const r = 0.2, h = 0.46, y = fit.brim(r), parts = [];
    const stripes = ['#ff6fa8', '#ffd25e', '#7fd6ff', '#b58cff'];
    const cone = new THREE.ConeGeometry(r, h, 40, 24, true).toNonIndexed();
    const p = cone.attributes.position;
    parts.push(paint(cone, (x, yy, z, i) => { // whole triangles get one colour, so the stripes stay crisp
      const k = i - (i % 3), ax = (p.getX(k) + p.getX(k + 1) + p.getX(k + 2)) / 3, ay = (p.getY(k) + p.getY(k + 1) + p.getY(k + 2)) / 3, az = (p.getZ(k) + p.getZ(k + 1) + p.getZ(k + 2)) / 3;
      return stripes[(((Math.atan2(az, ax) / (PI * 2)) * 8 + ay * 7) % 4 + 8) % 4 | 0];
    }).translate(0, h / 2, 0));
    for (let i = 0; i < 20; i++) { const a = (i / 20) * PI * 2; parts.push(ball(0.036, i % 2 ? '#fff3c2' : '#ffd25e', { pos: [Math.cos(a) * r, 0.005, Math.sin(a) * r] }, 8)); }
    for (let i = 0; i < 12; i++) { const a = i * 2.4, b = Math.acos(1 - (2 * (i + 0.5)) / 12); parts.push(ball(0.036, i % 2 ? '#ff8fbe' : '#ffd25e', { pos: [Math.sin(b) * Math.cos(a) * 0.04, h + Math.cos(b) * 0.04, Math.sin(b) * Math.sin(a) * 0.04] }, 7)); }
    const m = mesh(parts);
    m.position.set(0.05, y - 0.01, 0.03); m.rotation.set(0.05, 0, -0.16);
    return m;
  },
  bunny(fit) {
    const parts = [], y = fit.top(0, 0.02);
    for (const s of [-1, 1]) {
      const ear = (w, h, d, c, z) => paint(put(bend(new THREE.SphereGeometry(1, 16, 18).scale(w, h, d), (p) => { const t = (p.y + h) / (2 * h); p.x *= 0.72 + 0.45 * Math.sin(t * PI * 0.85); if (s > 0 && t > 0.62) { const k = t - 0.62; p.z += k * k * 1.5; p.y -= k * k * 1.1; } }), { pos: [s * 0.17, y + 0.3, z], rot: [-0.08, 0, -s * 0.17] }), c);
      parts.push(ear(0.1, 0.34, 0.05, '#fffafc', 0), ear(0.058, 0.265, 0.03, '#ffb0cc', 0.032));
    }
    // the band follows the head from ear to ear
    const pts = [];
    for (let i = 0; i <= 10; i++) { const a = PI / 2 + (i / 10 - 0.5) * 1.75, s = fit.skin(HEAD, V(Math.cos(a), Math.sin(a), 0)); pts.push(s.p.addScaledVector(s.n, 0.008)); }
    parts.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, 0.022, 8), '#ff8fbe'));
    return mesh(parts);
  },
  halo(fit) {
    const m = mesh([paint(put(new THREE.TorusGeometry(0.25, 0.03, 12, 48), { rot: [PI / 2, 0, 0] }), '#ffe07a')], { glow: 0x8a6410 });
    m.position.set(0, fit.top(0, 0.02) + 0.17, 0); m.rotation.set(0.22, 0, 0.06);
    m.userData.float = m.position.y;
    return m;
  },
  flowers(fit) {
    const parts = [], n = 15, colors = ['#ff9cc4', '#fff4f8', '#ffc59a', '#c9b3ff', '#ff7fb0'], up = V(0, 0, 1);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2 + PI / 2, s = fit.skin(HEAD, V(Math.cos(a) * 0.78, 0.86, Math.sin(a) * 0.78 + 0.04));
      const q = new THREE.Quaternion().setFromUnitVectors(up, s.n), k = i % 3 === 0 ? 1.25 : 0.95, base = s.p.clone().addScaledVector(s.n, 0.018);
      const at = (x, y, z) => V(x, y, z).multiplyScalar(k).applyQuaternion(q).add(base);
      for (let j = 0; j < 5; j++) { const b = (j / 5) * PI * 2 + i; parts.push(ball([0.046 * k, 0.046 * k, 0.02 * k], colors[i % colors.length], { pos: at(Math.cos(b) * 0.05, Math.sin(b) * 0.05, 0.008), quat: q }, 8)); }
      parts.push(ball([0.03 * k, 0.03 * k, 0.024 * k], '#ffd65c', { pos: at(0, 0, 0.022), quat: q }, 8));
      const m = (a + PI / n), l = fit.skin(HEAD, V(Math.cos(m) * 0.82, 0.8, Math.sin(m) * 0.82 + 0.04));
      const lq = new THREE.Quaternion().setFromUnitVectors(up, l.n).multiply(new THREE.Quaternion().setFromAxisAngle(up, i * 1.3));
      parts.push(ball([0.075, 0.032, 0.012], i % 2 ? '#8fcf8a' : '#74bd78', { pos: l.p.addScaledVector(l.n, 0.012), quat: lq }, 8));
    }
    return mesh(parts);
  },
  glasses(fit, { eyes }) {
    const g = new THREE.Group(), frame = [], lens = [], s = 0.112;
    for (const e of eyes) {
      const side = Math.sign(e.c[0]), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.03, side * 0.17, 0));
      const pos = V(e.c[0] * 1.03, e.c[1] + 0.022, e.c[2] + e.r * 1.35);
      const outer = heartShape(s * 1.2);
      outer.holes.push(heartShape(s * 0.92));
      frame.push(paint(put(new THREE.ExtrudeGeometry(outer, { depth: 0.018, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 14 }), { pos, quat: q }), '#ff4d8f'));
      lens.push(paint(put(new THREE.ShapeGeometry(heartShape(s), 14), { pos: pos.clone().add(V(0, 0, 0.008)), quat: q }), '#ff7db1'));
      // the arm hugs the head on its way to the ear
      const pts = [V(s * 1.22 * side, 0.03, 0).applyQuaternion(q).add(pos)];
      for (const a of [0.82, 0.55, 0.25, 0]) { const k = fit.skin(V(0, e.c[1] + 0.04, 0.03), V(side * Math.cos(a), 0, Math.sin(a))); pts.push(k.p.addScaledVector(k.n, 0.012)); }
      frame.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.013, 6), '#ff4d8f'));
    }
    const y = eyes[0].c[1] + 0.05, x = Math.abs(eyes[0].c[0]) - s * 0.95, z = eyes[0].c[2] + eyes[0].r * 1.6;
    const mid = Math.max(z + 0.02, fit.front(0, y) + 0.015);
    frame.push(paint(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(-x, y, z), V(0, y + 0.03, mid * 2 - z), V(x, y, z)), 12, 0.013, 6), '#ff4d8f'));
    g.add(mesh(frame, { shine: 0x999999 }));
    g.add(new THREE.Mesh(mergeGeometries(lens, false), new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.42, shininess: 90, specular: 0xffffff, side: THREE.DoubleSide, depthWrite: false })));
    g.children[1].renderOrder = 3;
    return g;
  },
  scarf(fit, { neckY }) {
    const c = V(0, neckY + 0.03, 0.02), pts = [];
    for (let i = 0; i < 18; i++) { const a = (i / 18) * PI * 2, k = fit.skin(c, V(Math.cos(a), 0, Math.sin(a))); const r = Math.min(0.46, k.p.clone().sub(c).length()); pts.push(c.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r))); }
    const seg = 96, ring = 12, stripe = (i) => (Math.floor(i / 6) % 2 ? '#fff1f6' : '#ff6f9f');
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), seg, 0.07, ring, true).scale(1, 1, 1);
    const parts = [paint(tube.toNonIndexed(), (x, y, z, i) => stripe(Math.floor(i / (ring * 6))))]; // crisp stripes: one colour per face
    const rows = 15, len = 0.27, x0 = 0.37;
    const tail = new THREE.BoxGeometry(0.13, len, 0.035, 3, rows, 1);
    const p = tail.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = c.y - 0.03 - (len / 2 - p.getY(i)), x = x0 + p.getX(i) + (len / 2 - p.getY(i)) * 0.16; p.setXYZ(i, x, y, fit.front(x0, y) + 0.03 + p.getZ(i)); }
    tail.computeVertexNormals();
    const cloth = tail.toNonIndexed(), q = cloth.attributes.position;
    parts.push(paint(cloth, (x, y, z, i) => {
      const k = i - (i % 3), my = (q.getY(k) + q.getY(k + 1) + q.getY(k + 2)) / 3;
      return Math.floor(((c.y - 0.03 - my) / len) * 5) % 2 ? '#fff1f6' : '#ff6f9f';
    }));
    parts.push(ball([0.085, 0.075, 0.07], '#ff6f9f', { pos: [x0 - 0.01, c.y - 0.01, fit.front(x0, c.y - 0.02) + 0.06] }));
    return mesh(parts);
  },
};

export const SLOT = { bow: 'head', santa: 'head', flowers: 'head', crown: 'head', party: 'head', bunny: 'head', halo: 'head', nightcap: 'head', glasses: 'eyes', scarf: 'neck' };
// how far each hat rises above his head (speech bubbles sit on top of it)
const TALL = { bow: 0.1, santa: 0.3, flowers: 0.04, crown: 0.3, party: 0.5, bunny: 0.6, halo: 0.24, nightcap: 0.36 };
export const WEAR_EMOJI = { bow: '🎀', glasses: '😎', scarf: '🧣', santa: '🎅', flowers: '🌸', crown: '👑', party: '🥳', bunny: '🐰', halo: '😇', nightcap: '🌙' };

export class Wardrobe {
  // anchors: { head: {node, inv}, body: {node, inv} } where inv turns model space into that bone's space at rest
  constructor(model) {
    this.model = model;
    this.fit = new Fit(model.mesh.geometry);
    this.made = {};
    this.on = {};
    this.night = false;
  }
  _get(name) {
    if (this.made[name]) return this.made[name];
    const { cfg, info } = this.model;
    const eyes = info?.eyes?.length ? info.eyes : cfg.eyes.map((c) => ({ c, r: 0.06 }));
    const item = MAKE[name](this.fit, { eyes, neckY: cfg.neck[1] });
    const a = this.model.anchors[SLOT[name] === 'neck' ? 'body' : 'head'];
    const holder = new THREE.Group();
    holder.matrixAutoUpdate = false;
    holder.matrix.copy(a.inv);
    holder.add(item);
    a.node.add(holder);
    return (this.made[name] = holder);
  }
  // outfit: { head, eyes, neck }
  set(outfit) { this.on = { ...outfit }; this._show(); }
  // asleep and bare-headed: he puts his nightcap on by himself
  sleep(v) { if (this.night !== v) { this.night = v; this._show(); } }
  _show() {
    const want = { ...this.on };
    if (this.night && !want.head) want.head = 'nightcap';
    this.tall = TALL[want.head] || 0;
    const names = new Set(Object.values(want).filter((n) => MAKE[n]));
    for (const n of names) this._get(n).visible = true;
    for (const [n, h] of Object.entries(this.made)) if (!names.has(n)) h.visible = false;
  }
  update(t) { const h = this.made.halo; if (h?.visible) { const o = h.children[0]; o.position.y = o.userData.float + Math.sin(t / 700) * 0.018; } }
}
