// One pooled GPU point cloud for every heart, sparkle, tear and petal (= one draw call).
import * as THREE from 'three';

export const S = {
  heart: 0, heartHot: 1, sparkle: 2, twinkle: 3, flower: 4, tear: 5, anger: 6, glow: 7,
  star: 8, hehe: 9, note: 10, bang: 11, cloud: 12, zzz: 13, confetti: 14, petal: 15,
};

function drawAtlas(size) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  const c = size / 4;
  const cell = (i, fn) => { g.save(); g.translate((i % 4) * c + c / 2, Math.floor(i / 4) * c + c / 2); g.scale(c / 128, c / 128); fn(); g.restore(); };
  const heart = (fill, hi) => {
    g.beginPath();
    g.moveTo(0, 40);
    g.bezierCurveTo(-70, -5, -48, -62, 0, -28);
    g.bezierCurveTo(48, -62, 70, -5, 0, 40);
    g.fillStyle = fill; g.fill();
    g.beginPath(); g.ellipse(-22, -22, 10, 6, -0.6, 0, Math.PI * 2); g.fillStyle = hi; g.fill();
  };
  const spark = (fill, r1, r2) => {
    g.beginPath();
    for (let i = 0; i < 8; i++) { const r = i % 2 ? r2 : r1, a = (i / 8) * Math.PI * 2 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.fillStyle = fill; g.fill();
  };
  const text = (t, fill, sz) => {
    g.font = `900 ${sz}px Nunito, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = '#fff'; g.strokeText(t, 0, 4); g.fillStyle = fill; g.fillText(t, 0, 4);
  };
  cell(S.heart, () => heart('#ff7eb0', 'rgba(255,255,255,0.75)'));
  cell(S.heartHot, () => heart('#ff3d7f', 'rgba(255,255,255,0.7)'));
  cell(S.sparkle, () => { spark('#ffd76a', 56, 12); spark('#fff6cc', 26, 6); });
  cell(S.twinkle, () => { spark('#ffffff', 50, 9); });
  cell(S.flower, () => {
    for (let i = 0; i < 5; i++) { g.save(); g.rotate((i / 5) * Math.PI * 2); g.beginPath(); g.ellipse(0, -26, 20, 28, 0, 0, Math.PI * 2); g.fillStyle = '#ffb7d0'; g.fill(); g.restore(); }
    g.beginPath(); g.arc(0, 0, 13, 0, Math.PI * 2); g.fillStyle = '#ffe27a'; g.fill();
  });
  cell(S.tear, () => {
    g.beginPath(); g.moveTo(0, -46); g.bezierCurveTo(30, -6, 34, 40, 0, 42); g.bezierCurveTo(-34, 40, -30, -6, 0, -46);
    g.fillStyle = '#8fd3ff'; g.fill(); g.beginPath(); g.ellipse(-10, 10, 6, 11, 0.3, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,.8)'; g.fill();
  });
  cell(S.anger, () => {
    g.strokeStyle = '#ff3b55'; g.lineWidth = 16; g.lineCap = 'round';
    for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * Math.PI / 2); g.beginPath(); g.arc(34, -34, 26, Math.PI * 0.55, Math.PI * 0.95); g.stroke(); g.restore(); }
  });
  cell(S.glow, () => {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 60); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,220,235,0.7)'); gr.addColorStop(1, 'rgba(255,200,225,0)');
    g.fillStyle = gr; g.fillRect(-64, -64, 128, 128);
  });
  cell(S.star, () => {
    g.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 22 : 52, a = (i / 10) * Math.PI * 2 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.fillStyle = '#ffcf4d'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#fff3c2'; g.stroke();
  });
  cell(S.hehe, () => text('hehe', '#ff5c9a', 44));
  cell(S.note, () => text('♪', '#c46bff', 96));
  cell(S.bang, () => text('!', '#ff8a2a', 110));
  cell(S.cloud, () => {
    g.fillStyle = '#a9b4cc';
    for (const [x, y, r] of [[-28, 6, 26], [0, -8, 32], [28, 6, 26], [0, 14, 26]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  });
  cell(S.zzz, () => text('z', '#8a9bd6', 80));
  cell(S.confetti, () => { g.fillStyle = '#ffffff'; g.fillRect(-18, -34, 36, 68); });
  cell(S.petal, () => {
    g.beginPath(); g.moveTo(0, -48); g.bezierCurveTo(40, -30, 34, 30, 0, 46); g.bezierCurveTo(-34, 30, -40, -30, 0, -48);
    g.fillStyle = '#ffc4da'; g.fill(); g.beginPath(); g.moveTo(0, -36); g.lineTo(0, 30); g.strokeStyle = 'rgba(255,140,180,.5)'; g.lineWidth = 4; g.stroke();
  });
  return cv;
}

const VERT = /* glsl */ `
attribute float aSize, aIdx, aAlpha, aRot;
attribute vec3 aCol;
uniform float uScale;
varying float vIdx, vAlpha, vRot;
varying vec3 vCol;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(0.1, -mv.z);
  gl_Position = projectionMatrix * mv;
  vIdx = aIdx; vAlpha = aAlpha; vRot = aRot; vCol = aCol;
}`;
const FRAG = /* glsl */ `
uniform sampler2D uAtlas;
varying float vIdx, vAlpha, vRot;
varying vec3 vCol;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float c = cos(vRot), s = sin(vRot);
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) * 1.2 + 0.5;
  if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) discard;
  float col = mod(vIdx, 4.0), row = floor(vIdx / 4.0 + 0.01);
  vec4 t = texture2D(uAtlas, vec2((col + p.x) / 4.0, 1.0 - (row + p.y) / 4.0));
  float a = t.a * vAlpha;
  if (a < 0.02) discard;
  gl_FragColor = vec4(t.rgb * vCol, a);
}`;

export class FX {
  constructor(scene, { max = 320, atlasSize = 512 } = {}) {
    this.max = max;
    const tex = new THREE.CanvasTexture(drawAtlas(atlasSize));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
    this.tex = tex;
    const geo = new THREE.BufferGeometry();
    const f = (n) => new Float32Array(max * n);
    this.a = { position: f(3), aSize: f(1), aIdx: f(1), aAlpha: f(1), aRot: f(1), aCol: f(3) };
    for (const [k, arr] of Object.entries(this.a)) {
      const at = new THREE.BufferAttribute(arr, k === 'position' || k === 'aCol' ? 3 : 1);
      at.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(k, at);
    }
    geo.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uAtlas: { value: tex }, uScale: { value: 400 } },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: true,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    scene.add(this.points);
    this.geo = geo;
    // simulation state
    this.p = []; // particle objects
    this.v3 = new THREE.Vector3();
  }

  setViewport(heightPx, fovDeg) {
    this.mat.uniforms.uScale.value = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
  }

  emit(o) {
    const n = o.count || 1;
    for (let i = 0; i < n; i++) {
      if (this.p.length >= this.max) return; // full: drop extras instead of shuffling the pool
      const idx = Array.isArray(o.idx) ? o.idx[(Math.random() * o.idx.length) | 0] : o.idx ?? S.heart;
      const sp = (o.speed ?? 0.6) * (0.6 + Math.random() * 0.8);
      const dir = this.v3.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      const sprd = o.spread ?? 1;
      const up = o.up ?? 0.6;
      const pos = o.pos;
      const jit = o.jitter ?? 0.05;
      const colors = o.colors;
      const col = colors ? (this.tc || (this.tc = new THREE.Color())).set(colors[(Math.random() * colors.length) | 0]) : null;
      this.p.push({
        x: pos.x + (Math.random() - 0.5) * jit * 2, y: pos.y + (Math.random() - 0.5) * jit * 2, z: pos.z + (Math.random() - 0.5) * jit * 2,
        vx: dir.x * sp * sprd + (o.vx || 0), vy: dir.y * sp * sprd + up * sp + (o.vy || 0), vz: dir.z * sp * sprd + (o.vz || 0),
        g: o.gravity ?? -0.4, drag: o.drag ?? 1.2, life: 0, max: (o.life ?? 1.4) * (0.75 + Math.random() * 0.5),
        s0: (o.size ?? 0.12) * (0.7 + Math.random() * 0.6), grow: o.grow ?? 0.4, idx,
        rot: o.rot0 ?? (Math.random() - 0.5) * 0.8, vr: (o.spin ?? 1.5) * (Math.random() - 0.5) * 2,
        r: col ? col.r : 1, gg: col ? col.g : 1, b: col ? col.b : 1, sway: o.sway || 0, ph: Math.random() * 6.28,
      });
    }
  }

  update(dt) {
    const a = this.a;
    let k = 0;
    const list = this.p;
    if (!list.length && !this.drawn) return;
    for (let r = 0; r < list.length; r++) {
      const q = list[r];
      q.life += dt;
      if (q.life >= q.max) continue;
      const damp = Math.exp(-q.drag * dt);
      q.vx *= damp; q.vy = q.vy * damp + q.g * dt; q.vz *= damp;
      q.x += (q.vx + (q.sway ? Math.sin(q.life * 3 + q.ph) * q.sway : 0)) * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      q.rot += q.vr * dt;
      const t = q.life / q.max;
      const pop = Math.min(1, q.life / 0.12);
      a.position[k * 3] = q.x; a.position[k * 3 + 1] = q.y; a.position[k * 3 + 2] = q.z;
      a.aSize[k] = q.s0 * (0.4 + 0.6 * pop) * (1 + q.grow * t);
      a.aIdx[k] = q.idx;
      a.aAlpha[k] = Math.min(1, (1 - t) * 3);
      a.aRot[k] = q.rot;
      a.aCol[k * 3] = q.r; a.aCol[k * 3 + 1] = q.gg; a.aCol[k * 3 + 2] = q.b;
      list[k] = q; // compact in place
      k++;
    }
    list.length = k;
    this.geo.setDrawRange(0, k);
    this.drawn = k;
    if (k) {
      for (const at of Object.values(this.geo.attributes)) {
        at.clearUpdateRanges();
        at.addUpdateRange(0, k * at.itemSize);
        at.needsUpdate = true;
      }
    }
  }

  get busy() { return this.p.length > 0; }
}
