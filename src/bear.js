// The teddy: the real toy (data/models/teddy.glb, rigged in Blender) or a procedural stand-in.
// One plush shader for both: finger dents, tickle wiggle, fine fur grain and a soft velvet sheen.
// The procedural bear also bends head/arms/eyes in the shader; the real one uses bones (rig.js).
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
  uDentR: { value: 0.15 },
  uWiggle: { value: 0 },
  uEye: { value: 1 }, // 1 open, ~0.12 happy-closed, >1 wide
  uEyeY: { value: 1.37 },
  uRimK: { value: 0.32 },
  uGlow: { value: 0 }, // pink warmth while hugged
  uFurScale: { value: 260 }, // fibre grain frequency (per metre of a 1.8 m teddy)
  uFurK: { value: 1 },
};

const PARS_V = /* glsl */ `
uniform float uTime, uWiggle, uEye, uEyeY, uDentR;
uniform vec3 uNeck, uHead, uPivL, uPivR;
uniform vec2 uArmL, uArmR;
uniform vec4 uDent;
#ifndef RIG_BONES
attribute vec4 aW; // head, armL, armR, eye
#endif
varying vec3 vFgRest;
mat3 fgRX(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
mat3 fgRY(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
mat3 fgRZ(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
`;

const DEFORM = /* glsl */ `
vec3 objectNormal = vec3( normal );
vec3 fgP = vec3( position );
vFgRest = position;
#ifndef RIG_BONES
fgP.y = mix(fgP.y, uEyeY + (fgP.y - uEyeY) * uEye, aW.w);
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
if (aW.x > 0.001) {
  mat3 R = fgRY(uHead.y) * fgRX(uHead.x) * fgRZ(uHead.z);
  fgP = mix(fgP, uNeck + R * (fgP - uNeck), aW.x);
  objectNormal = mix(objectNormal, R * objectNormal, aW.x);
}
#endif
// soft plush squish under the finger (kept small and off the face so nothing smears)
float fgD = distance(fgP, uDent.xyz);
fgP -= normalize(objectNormal) * uDent.w * (1.0 - smoothstep(0.0, uDentR, fgD)) * 0.035;
// tickle wiggle: the body only, the head stays put (eyes and mouth ride on it)
float fgBody = 1.0 - smoothstep(uNeck.y - 0.1, uNeck.y + 0.02, fgP.y);
fgP.x += sin(fgP.y * 14.0 + uTime * 38.0) * 0.012 * uWiggle * fgBody;
fgP.z += cos(fgP.y * 11.0 + uTime * 31.0) * 0.008 * uWiggle * fgBody;
`;

const PARS_F = /* glsl */ `
uniform float uRimK, uGlow, uFurScale, uFurK;
varying vec3 vFgRest;
float fgHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fgNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fgHash(i), fgHash(i + vec3(1,0,0)), f.x), mix(fgHash(i + vec3(0,1,0)), fgHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(fgHash(i + vec3(0,0,1)), fgHash(i + vec3(1,0,1)), f.x), mix(fgHash(i + vec3(0,1,1)), fgHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;
// fibre grain on the albedo: fine pile + slightly combed streaks; skips near-black bits (the nose)
const GRAIN = /* glsl */ `
#include <color_fragment>
{
  float fgLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  float fgMask = smoothstep(0.015, 0.07, fgLum) * uFurK;
  vec3 q = vFgRest * uFurScale;
  float g = fgNoise(q);
  #ifndef FUR_LITE
  g = g * 0.55 + fgNoise(q * vec3(0.4, 1.7, 0.4) + 11.0) * 0.45;
  #endif
  diffuseColor.rgb *= mix(1.0, 0.84 + 0.26 * g, fgMask);
}
`;
// velvet: a soft bright fuzz at grazing angles, tinted by the fur colour
const SHEEN = /* glsl */ `
vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
{
  float fgV = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  float fgR = pow(1.0 - fgV, 2.0);
  vec3 fgSheen = mix(diffuseColor.rgb, vec3(1.0, 0.93, 0.96), 0.5);
  outgoingLight = outgoingLight * mix(0.93, 1.0, fgR) + fgSheen * fgR * (uRimK + uGlow * 0.5);
  outgoingLight += vec3(1.0, 0.45, 0.62) * uGlow * 0.07;
}
`;

export function plushMaterial(params, { bones = false, lite = false } = {}) {
  const m = new THREE.MeshLambertMaterial(params);
  m.defines = { ...(bones ? { RIG_BONES: '' } : {}), ...(lite ? { FUR_LITE: '' } : {}) };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + PARS_V)
      .replace('#include <beginnormal_vertex>', DEFORM)
      .replace('#include <begin_vertex>', 'vec3 transformed = fgP;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + PARS_F)
      .replace('#include <color_fragment>', GRAIN)
      .replace(/vec3 outgoingLight = [^;]+;/, SHEEN);
  };
  m.customProgramCacheKey = () => `plush2${bones ? 'b' : ''}${lite ? 'l' : ''}`;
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

export function buildProceduralBear(detail = 1, lite = false) {
  const HEAD = [1, 0, 0, 0], EYE = [1, 0, 0, 1], ARM_L = [0, 1, 0, 0], ARM_R = [0, 0, 1, 0];
  const light = new THREE.Color(C.light), inner = new THREE.Color(C.inner), pad = new THREE.Color(C.pad);
  const g = [];
  g.push(part(sph(1.3 * detail), {
    pos: [0, 0.55, -0.02], scale: [0.5, 0.56, 0.44],
    colorFn: (p, n, c) => {
      const d = (p.x / 0.31) ** 2 + ((p.y - 0.5) / 0.34) ** 2;
      return c.lerp(light, ss(1.0, 0.75, d) * ss(0.1, 0.25, p.z));
    },
  }));
  g.push(part(sph(1.3 * detail), { pos: [0, 1.32, 0.02], scale: [0.47, 0.43, 0.44], w: HEAD }));
  g.push(part(sph(detail), { pos: [0, 1.21, 0.36], scale: [0.19, 0.14, 0.15], color: C.light, w: HEAD }));
  g.push(part(sph(0.6 * detail), { pos: [0, 1.255, 0.5], scale: [0.072, 0.05, 0.045], color: C.nose, w: HEAD }));
  for (const sx of [-1, 1]) {
    g.push(part(new THREE.TorusGeometry(0.036, 0.01, 6, 12, Math.PI), { pos: [sx * 0.036, 1.172, 0.497], rot: [-0.25, 0, Math.PI], color: C.nose, w: HEAD }));
  }
  g.push(part(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 6), { pos: [0, 1.205, 0.508], rot: [-0.3, 0, 0], color: C.nose, w: HEAD }));
  for (const sx of [-1, 1]) {
    g.push(part(sph(0.6 * detail), { pos: [sx * 0.155, 1.37, 0.415], scale: [0.056, 0.062, 0.04], rot: [0, sx * 0.35, 0], color: C.eye, w: EYE }));
    g.push(part(sph(0.4), { pos: [sx * 0.155 + 0.018, 1.392, 0.449], scale: [0.017, 0.017, 0.012], color: C.shine, w: EYE }));
    g.push(part(sph(0.6 * detail), { pos: [sx * 0.265, 1.245, 0.36], scale: [0.068, 0.04, 0.02], rot: [0, sx * 0.62, 0], color: C.blush, w: HEAD }));
  }
  for (const sx of [-1, 1]) {
    g.push(part(sph(0.8 * detail), {
      pos: [sx * 0.33, 1.67, -0.02], scale: [0.155, 0.15, 0.075], rot: [0, 0, -sx * 0.35], w: HEAD,
      colorFn: (p, n, c) => {
        const dx = p.x - sx * 0.33, dy = p.y - 1.66;
        return c.lerp(inner, ss(0.12, 0.08, Math.hypot(dx, dy)) * ss(0.3, 0.6, n.z));
      },
    }));
  }
  for (const sx of [-1, 1]) {
    g.push(part(sph(0.9 * detail), {
      pos: [sx * 0.5, 0.66, 0.13], scale: [0.145, 0.3, 0.145], rot: [-0.45, 0, sx * 0.38], w: sx > 0 ? ARM_L : ARM_R,
      colorFn: (p, n, c) => c.lerp(pad, ss(0.5, 0.42, p.y) * ss(0.2, 0.6, n.z) * 0.85),
    }));
  }
  for (const sx of [-1, 1]) {
    g.push(part(sph(0.9 * detail), { pos: [sx * 0.27, 0.2, 0.27], scale: [0.18, 0.165, 0.3], rot: [0, sx * 0.12, 0] }));
    g.push(part(sph(0.6 * detail), { pos: [sx * 0.285, 0.18, 0.558], scale: [0.1, 0.1, 0.03], rot: [0, sx * 0.12, 0], color: C.pad }));
    for (const dx of [-0.065, 0, 0.065]) {
      g.push(part(sph(0.4), { pos: [sx * 0.285 + dx, 0.3 - Math.abs(dx) * 0.4, 0.54], scale: [0.032, 0.03, 0.02], rot: [0, sx * 0.12, 0], color: C.pad }));
    }
  }
  g.push(part(sph(0.6 * detail), { pos: [0, 0.965, 0.335], scale: [0.05, 0.045, 0.04], color: C.bowDark }));
  for (const sx of [-1, 1]) {
    g.push(part(sph(0.7 * detail), { pos: [sx * 0.1, 0.965, 0.315], scale: [0.095, 0.065, 0.04], rot: [0, -sx * 0.25, sx * 0.22], color: C.bow }));
  }
  for (const x of g) x.deleteAttribute('uv');
  const geo = mergeGeometries(g, false);
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, plushMaterial({ vertexColors: true }, { lite }));
  mesh.name = 'teddy';
  // his head bends in the shader; this pivot makes the same move for things he wears
  const pivot = new THREE.Group();
  pivot.rotation.order = 'YXZ';
  pivot.position.set(0, 0.95, 0);
  mesh.add(pivot);
  return {
    mesh, root: mesh, rig: null, face: null, colliders: null, pivot,
    anchors: { head: { node: pivot, inv: new THREE.Matrix4().makeTranslation(0, -0.95, 0) }, body: { node: mesh, inv: new THREE.Matrix4() } },
    cfg: {
      neck: [0, 0.95, 0], eyeY: 1.37, pivL: [0.4, 0.9, 0.05], pivR: [-0.4, 0.9, 0.05], hasArms: true, hasEyes: true, shaderRig: true,
      headTop: [0, 1.78, 0], chest: [0, 0.7, 0.42], eyes: [[0.155, 1.37, 0.45], [-0.155, 1.37, 0.45]], height: 1.8,
    },
  };
}

// ---------------- the real toy: rigged GLB ----------------
// Blender exports it 1.8 tall, feet at y=0, facing +z, bones: root spine head arm_L/R leg_L/R ear_L/R.
// teddy.json holds where the eyes/mouth go (they are live parts, see face.js).
export async function loadModelBear(info, { low = false } = {}) {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(low && info.urlLow ? info.urlLow : info.url);
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  let skinned = null;
  root.traverse((o) => { if (o.isSkinnedMesh && !skinned) skinned = o; });
  if (!skinned) throw new Error('model has no rig');

  dequantizeSkinned(skinned);
  const map = skinned.material.map;
  if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = low ? 1 : 4; map.needsUpdate = true; }
  skinned.material = plushMaterial({ map }, { bones: true, lite: low });
  skinned.frustumCulled = false;
  skinned.name = 'teddy';

  const bones = {};
  skinned.skeleton.bones.forEach((b) => { bones[b.name] = b; });
  const box = new THREE.Box3().setFromBufferAttribute(skinned.geometry.attributes.position);
  const cfg = {
    neck: [0, bones.head ? bones.head.getWorldPosition(new THREE.Vector3()).y : 0.8, 0],
    eyeY: 1.2, hasArms: true, hasEyes: true, shaderRig: false,
    headTop: [0, box.max.y, 0], chest: info.chest || [0, 0.6, 0.38],
    eyes: (info.eyes || []).map((e) => e.c), height: box.max.y,
    pivL: [0, 0, 0], pivR: [0, 0, 0],
  };
  // rest pose: model space -> bone space, so hats can be modelled around the whole teddy and hung on a bone
  root.updateMatrixWorld(true);
  const anchor = (b) => ({ node: b || root, inv: (b || root).matrixWorld.clone().invert().multiply(root.matrixWorld) });
  return { mesh: skinned, root, bones, info, cfg, box, anchors: { head: anchor(bones.head), body: anchor(bones.spine) } };
}

// gltf-transform stores skinned positions in a packed integer space and folds the unpacking into the
// inverse bind matrices. Unpack to real model-space floats (the shader's grain/dents need real units),
// then rebind so skinning is unchanged.
function dequantizeSkinned(mesh) {
  const sk = mesh.skeleton;
  sk.bones.forEach((b) => b.updateMatrixWorld(true));
  const T = new THREE.Matrix4().multiplyMatrices(sk.bones[0].matrixWorld, sk.boneInverses[0]).multiply(mesh.bindMatrix);
  T.premultiply(new THREE.Matrix4().copy(mesh.bindMatrixInverse));
  const g = mesh.geometry;
  const out = new THREE.BufferGeometry();
  for (const k of Object.keys(g.attributes)) {
    const a = g.attributes[k];
    out.setAttribute(k, k === 'skinIndex' ? a : toFloat(a));
  }
  if (g.index) out.setIndex(g.index);
  out.attributes.position.applyMatrix4(T);
  if (out.attributes.normal) { out.attributes.normal.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(T)); out.attributes.normal.normalize?.(); }
  out.computeBoundingSphere();
  mesh.geometry = out;
  sk.calculateInverses();
  mesh.bindMatrix.copy(mesh.matrixWorld);
  mesh.bindMatrixInverse.copy(mesh.matrixWorld).invert();
}

function toFloat(a) {
  const n = a.count, s = a.itemSize, out = new Float32Array(n * s);
  const get = [a.getX, a.getY, a.getZ, a.getW];
  for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) out[i * s + c] = get[c].call(a, i);
  return new THREE.BufferAttribute(out, s);
}

// invisible low-poly shapes for touch: a raycast against them costs nothing, unlike 29k triangles
export function buildColliders(model) {
  const { bones } = model;
  const geo = new THREE.SphereGeometry(1, 10, 8);
  const mat = new THREE.MeshBasicMaterial({ visible: false });
  const list = [];
  const add = (region, center, radii, bone) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...center); m.scale.set(...radii);
    m.userData.region = region;
    model.root.add(m);
    m.updateMatrixWorld(true);
    if (bone) bone.attach(m);
    list.push(m);
  };
  add('head', [0, 1.27, 0.03], [0.58, 0.5, 0.52], bones.head);
  add('body', [0, 0.56, 0.02], [0.47, 0.38, 0.42], bones.spine);
  for (const s of [1, -1]) {
    const n = s > 0 ? 'L' : 'R';
    const arm = bones['arm_' + n];
    if (arm) {
      const a = arm.getWorldPosition(new THREE.Vector3());
      const tip = arm.children.length ? arm.children[0].getWorldPosition(new THREE.Vector3()) : a.clone().add(new THREE.Vector3(s * 0.15, -0.28, 0.08));
      add('arm', [a.x * 0.45 + tip.x * 0.55, a.y * 0.45 + tip.y * 0.55, a.z * 0.45 + tip.z * 0.55 + 0.04], [0.16, 0.2, 0.16], arm);
    }
    add('foot', [s * 0.29, 0.2, 0.32], [0.2, 0.19, 0.3], bones['leg_' + n]);
    if (bones['ear_' + n]) add('ear', [s * 0.56, 1.6, 0.02], [0.14, 0.15, 0.1], bones['ear_' + n]);
  }
  return list;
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
