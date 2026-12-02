// The teddy: either the real scanned toy (data/models/teddy.glb) or a procedural
// stand-in. Both get the same soft-body shader: head tilt, arm wave, finger dents,
// tickle wiggle and eye squint — all in the vertex shader, so it's one cheap draw call.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const U = {
  uTime: { value: 0 },
  uNeck: { value: new THREE.Vector3(0, 0.95, 0) },
  uHead: { value: new THREE.Vector3() }, // pitch (nod), yaw (turn), roll (tilt)
  uPivL: { value: new THREE.Vector3(0.4, 0.9, 0.05) },
  uPivR: { value: new THREE.Vector3(-0.4, 0.9, 0.05) },
  uArmL: { value: new THREE.Vector2() }, // (raise, forward)
  uArmR: { value: new THREE.Vector2() },
  uDent: { value: new THREE.Vector4(0, 0, 0, 0) },
  uDentR: { value: 0.22 },
  uWiggle: { value: 0 },
  uEye: { value: 1 }, // 1 open, ~0.12 happy-closed, >1 wide
  uEyeY: { value: 1.37 },
  uRim: { value: new THREE.Color('#ffd9e6') },
  uRimK: { value: 0.35 },
  uGlow: { value: 0 }, // pink warmth while hugged
};

const PARS_V = /* glsl */ `
uniform float uTime, uWiggle, uEye, uEyeY, uDentR;
uniform vec3 uNeck, uHead, uPivL, uPivR;
uniform vec2 uArmL, uArmR;
uniform vec4 uDent;
attribute vec4 aW; // head, armL, armR, eye
mat3 fgRX(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
mat3 fgRY(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
mat3 fgRZ(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
`;

const DEFORM = /* glsl */ `
vec3 objectNormal = vec3( normal );
vec3 fgP = vec3( position );
// eyes: squash vertically around the eye line
fgP.y = mix(fgP.y, uEyeY + (fgP.y - uEyeY) * uEye, aW.w);
// arms
if (aW.y > 0.001) {
  mat3 R = fgRZ(uArmL.x) * fgRX(-uArmL.y);
  fgP = mix(fgP, uPivL + R * (fgP - uPivL), aW.y);
  objectNormal = mix(objectNormal, R * objectNormal, aW.y);
}
if (aW.z > 0.001) {
  mat3 R = fgRZ(-uArmR.x) * fgRX(-uArmR.y);
  fgP = mix(fgP, uPivR + R * (fgP - uPivR), aW.z);
  objectNormal = mix(objectNormal, R * objectNormal, aW.z);
}
// head
if (aW.x > 0.001) {
  mat3 R = fgRY(uHead.y) * fgRX(uHead.x) * fgRZ(uHead.z);
  fgP = mix(fgP, uNeck + R * (fgP - uNeck), aW.x);
  objectNormal = mix(objectNormal, R * objectNormal, aW.x);
}
// finger dent (soft plush squish)
float fgD = distance(fgP, uDent.xyz);
fgP -= normalize(objectNormal) * uDent.w * (1.0 - smoothstep(0.0, uDentR, fgD)) * 0.07;
// tickle wiggle
fgP.x += sin(fgP.y * 14.0 + uTime * 38.0) * 0.014 * uWiggle;
fgP.z += cos(fgP.y * 11.0 + uTime * 31.0) * 0.009 * uWiggle;
`;

const PARS_F = /* glsl */ `
uniform vec3 uRim;
uniform float uRimK, uGlow;
`;
const RIM = /* glsl */ `
vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
{
  float fgR = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.2);
  outgoingLight += uRim * fgR * (uRimK + uGlow * 0.6);
  outgoingLight += vec3(1.0, 0.45, 0.62) * uGlow * 0.08;
}
`;

export function plushMaterial(params) {
  const m = new THREE.MeshLambertMaterial(params);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + PARS_V)
      .replace('#include <beginnormal_vertex>', DEFORM)
      .replace('#include <begin_vertex>', 'vec3 transformed = fgP;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + PARS_F)
      .replace(/vec3 outgoingLight = [^;]+;/, RIM);
  };
  m.customProgramCacheKey = () => 'plush1';
  return m;
}

// ---------------- procedural stand-in teddy ----------------
const C = {
  fur: '#c98d5b', furDark: '#b87a4a', light: '#f3d8b8', nose: '#3d2420', eye: '#1d1414', shine: '#ffffff',
  pad: '#f7c1b5', blush: '#ff9fb8', bow: '#ff6fa8', bowDark: '#f0558f', inner: '#f2b9a8',
};
const tmpC = new THREE.Color();

function part(geo, { pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0], color = C.fur, w = [0, 0, 0, 0], colorFn = null }) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    new THREE.Vector3(...scale),
  );
  geo.applyMatrix4(m);
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3), ws = new Float32Array(n * 4);
  const p = new THREE.Vector3(), nn = new THREE.Vector3();
  const base = new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(geo.attributes.position, i);
    nn.fromBufferAttribute(geo.attributes.normal, i);
    const c = colorFn ? colorFn(p, nn, tmpC.copy(base)) : base;
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    ws.set(typeof w === 'function' ? w(p) : w, i * 4);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aW', new THREE.BufferAttribute(ws, 4));
  return geo;
}
const sph = (d = 1) => new THREE.SphereGeometry(1, Math.round(32 * d), Math.round(22 * d));
// GLSL-style smoothstep(edge0, edge1, x); edge0 > edge1 gives the falling version
const ss = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

export function buildProceduralBear(detail = 1) {
  const HEAD = [1, 0, 0, 0], EYE = [1, 0, 0, 1], ARM_L = [0, 1, 0, 0], ARM_R = [0, 0, 1, 0];
  const light = new THREE.Color(C.light), inner = new THREE.Color(C.inner), pad = new THREE.Color(C.pad);
  const g = [];
  // body with a lighter tummy
  g.push(part(sph(1.3 * detail), {
    pos: [0, 0.55, -0.02], scale: [0.5, 0.56, 0.44],
    colorFn: (p, n, c) => {
      const d = (p.x / 0.31) ** 2 + ((p.y - 0.5) / 0.34) ** 2;
      return c.lerp(light, ss(1.0, 0.75, d) * ss(0.1, 0.25, p.z));
    },
  }));
  // head
  g.push(part(sph(1.3 * detail), { pos: [0, 1.32, 0.02], scale: [0.47, 0.43, 0.44], w: HEAD }));
  // muzzle, nose, mouth
  g.push(part(sph(detail), { pos: [0, 1.21, 0.36], scale: [0.19, 0.14, 0.15], color: C.light, w: HEAD }));
  g.push(part(sph(0.6 * detail), { pos: [0, 1.255, 0.5], scale: [0.072, 0.05, 0.045], color: C.nose, w: HEAD }));
  for (const sx of [-1, 1]) {
    g.push(part(new THREE.TorusGeometry(0.036, 0.01, 6, 12, Math.PI), { pos: [sx * 0.036, 1.172, 0.497], rot: [-0.25, 0, Math.PI], color: C.nose, w: HEAD }));
  }
  g.push(part(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 6), { pos: [0, 1.205, 0.508], rot: [-0.3, 0, 0], color: C.nose, w: HEAD }));
  // eyes + shines + blush
  for (const sx of [-1, 1]) {
    g.push(part(sph(0.6 * detail), { pos: [sx * 0.155, 1.37, 0.415], scale: [0.056, 0.062, 0.04], rot: [0, sx * 0.35, 0], color: C.eye, w: EYE }));
    g.push(part(sph(0.4), { pos: [sx * 0.155 + 0.018, 1.392, 0.449], scale: [0.017, 0.017, 0.012], color: C.shine, w: EYE }));
    g.push(part(sph(0.6 * detail), { pos: [sx * 0.265, 1.245, 0.36], scale: [0.068, 0.04, 0.02], rot: [0, sx * 0.62, 0], color: C.blush, w: HEAD }));
  }
  // ears
  for (const sx of [-1, 1]) {
    g.push(part(sph(0.8 * detail), {
      pos: [sx * 0.33, 1.67, -0.02], scale: [0.155, 0.15, 0.075], rot: [0, 0, -sx * 0.35], w: HEAD,
      colorFn: (p, n, c) => {
        const dx = p.x - sx * 0.33, dy = p.y - 1.66;
        return c.lerp(inner, ss(0.12, 0.08, Math.hypot(dx, dy)) * ss(0.3, 0.6, n.z));
      },
    }));
  }
  // arms (hang down & forward)
  for (const sx of [-1, 1]) {
    g.push(part(sph(0.9 * detail), {
      pos: [sx * 0.5, 0.66, 0.13], scale: [0.145, 0.3, 0.145], rot: [-0.45, 0, sx * 0.38], w: sx > 0 ? ARM_L : ARM_R,
      colorFn: (p, n, c) => c.lerp(pad, ss(0.5, 0.42, p.y) * ss(0.2, 0.6, n.z) * 0.85),
    }));
  }
  // legs + foot pads + toe beans
  for (const sx of [-1, 1]) {
    g.push(part(sph(0.9 * detail), { pos: [sx * 0.27, 0.2, 0.27], scale: [0.18, 0.165, 0.3], rot: [0, sx * 0.12, 0] }));
    g.push(part(sph(0.6 * detail), { pos: [sx * 0.285, 0.18, 0.558], scale: [0.1, 0.1, 0.03], rot: [0, sx * 0.12, 0], color: C.pad }));
    for (const dx of [-0.065, 0, 0.065]) {
      g.push(part(sph(0.4), { pos: [sx * 0.285 + dx, 0.3 - Math.abs(dx) * 0.4, 0.54], scale: [0.032, 0.03, 0.02], rot: [0, sx * 0.12, 0], color: C.pad }));
    }
  }
  // little pink bow
  g.push(part(sph(0.6 * detail), { pos: [0, 0.965, 0.335], scale: [0.05, 0.045, 0.04], color: C.bowDark }));
  for (const sx of [-1, 1]) {
    g.push(part(sph(0.7 * detail), { pos: [sx * 0.1, 0.965, 0.315], scale: [0.095, 0.065, 0.04], rot: [0, -sx * 0.25, sx * 0.22], color: C.bow }));
  }

  for (const x of g) x.deleteAttribute('uv');
  const geo = mergeGeometries(g, false);
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, plushMaterial({ vertexColors: true }));
  mesh.name = 'teddy';
  return {
    mesh,
    cfg: {
      neck: [0, 0.95, 0], eyeY: 1.37, pivL: [0.4, 0.9, 0.05], pivR: [-0.4, 0.9, 0.05], hasArms: true, hasEyes: true,
      headTop: [0, 1.78, 0], chest: [0, 0.7, 0.42], eyes: [[0.155, 1.37, 0.45], [-0.155, 1.37, 0.45]], height: 1.8,
    },
  };
}

// ---------------- the real toy (Tripo GLB) ----------------
// cfg (data/models/teddy.json) can describe where the neck/arms are; otherwise we guess
// from the bounding box: the model is scaled to 1.8 tall, feet at y=0, facing +z.
export async function loadModelBear(info, lowTier) {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(info.url);
  const root = gltf.scene;
  root.updateMatrixWorld(true);

  // bake every mesh into one geometry in model space
  const geos = []; let map = null, normalMap = null;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!map && m.map) map = m.map;
    if (!normalMap && m.normalMap) normalMap = m.normalMap;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    geos.push(g.index ? g : g);
  });
  let geo = geos.length === 1 ? geos[0] : mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)), false);

  // normalise: rotate (cfg.rotY), scale to 1.8 tall, centre x/z, feet at 0
  if (info.rotY) geo.rotateY(info.rotY);
  geo.computeBoundingBox();
  let bb = geo.boundingBox;
  const s = (info.height || 1.8) / (bb.max.y - bb.min.y);
  geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  geo.scale(s, s, s);
  geo.computeBoundingBox(); bb = geo.boundingBox;
  const Hh = bb.max.y, W = bb.max.x;

  const neckY = info.neckY ?? Hh * 0.56;
  const arm = info.arms; // { y0, y1, x0 } — vertices with |x| > x0 and y0<y<y1 are arms
  const pos = geo.attributes.position, n = pos.count, ws = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const head = ss(neckY - 0.05, neckY + 0.07, y);
    let aL = 0, aR = 0;
    if (arm) {
      const inArm = ss(arm.x0, arm.x0 + 0.06, Math.abs(x)) * ss(arm.y0 - 0.02, arm.y0 + 0.04, y) * (1 - ss(arm.y1 - 0.04, arm.y1 + 0.02, y));
      if (x > 0) aL = inArm; else aR = inArm;
    }
    ws.set([head * (1 - Math.max(aL, aR)), aL, aR, 0], i * 4);
  }
  geo.setAttribute('aW', new THREE.BufferAttribute(ws, 4));
  geo.computeBoundingSphere();

  if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 1; }
  const mat = plushMaterial({ map, normalMap: lowTier ? null : normalMap });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'teddy';
  const headTopY = Hh;
  return {
    mesh,
    cfg: {
      neck: [0, neckY, info.neckZ ?? 0], eyeY: neckY + 0.3, hasArms: !!arm, hasEyes: false,
      pivL: arm ? [arm.x0, arm.y1, 0.02] : [W * 0.7, neckY, 0], pivR: arm ? [-arm.x0, arm.y1, 0.02] : [-W * 0.7, neckY, 0],
      headTop: [0, headTopY, 0], chest: info.chest || [0, Hh * 0.38, bb.max.z * 0.8],
      eyes: info.eyes || [[0.15, neckY + 0.35, bb.max.z * 0.85], [-0.15, neckY + 0.35, bb.max.z * 0.85]], height: Hh,
    },
  };
}

export function applyCfg(cfg) {
  U.uNeck.value.set(...cfg.neck);
  U.uEyeY.value = cfg.eyeY;
  U.uPivL.value.set(...cfg.pivL);
  U.uPivR.value.set(...cfg.pivR);
}

// soft round cushion he sits on
export function buildCushion() {
  const geo = new THREE.SphereGeometry(1, 40, 16);
  geo.scale(0.95, 0.17, 0.86);
  geo.translate(0, -0.02, 0.05);
  const n = geo.attributes.position.count, col = new Float32Array(n * 3);
  const a = new THREE.Color('#ffb3cb'), b = new THREE.Color('#ffd6e4'), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const y = geo.attributes.position.getY(i);
    c.copy(a).lerp(b, ss(-0.05, 0.12, y));
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  // piping
  const t = new THREE.Mesh(new THREE.TorusGeometry(1, 0.04, 8, 64), new THREE.MeshLambertMaterial({ color: '#ff8fb4' }));
  t.rotation.x = Math.PI / 2; t.scale.set(0.955, 0.865, 1); t.position.set(0, -0.02, 0.05);
  mesh.add(t);
  return mesh;
}

export function buildShadow() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(160,60,100,0.35)'); gr.addColorStop(1, 'rgba(160,60,100,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = -0.19;
  return m;
}
