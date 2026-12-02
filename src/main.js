import * as THREE from 'three';
import { U, buildProceduralBear, loadModelBear, applyCfg, buildCushion, buildShadow } from './bear.js';
import { FX, S } from './fx.js';
import { sfx, unlock } from './sfx.js';
import { setLang, pick, GIFT_EMOJI } from './i18n.js';
import { get, post } from './api.js';
import { initUI } from './ui.js';

const $ = (s) => document.querySelector(s);
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
const rnd = (a, b) => a + Math.random() * (b - a);
const now = () => performance.now();

// ---------------- device tier ----------------
const cores = navigator.hardwareConcurrency || 4;
const mem = navigator.deviceMemory || 4;
const LOW = cores <= 4 || mem <= 3;
let dpr = Math.min(window.devicePixelRatio || 1, LOW ? 1.25 : 1.75);

// ---------------- renderer / scene ----------------
const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW, alpha: true, powerPreference: 'high-performance', stencil: false });
renderer.setPixelRatio(dpr);
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);

scene.add(new THREE.HemisphereLight('#fff6fa', '#f2a7c3', 2.3));
const key = new THREE.DirectionalLight('#fff0e4', 2.1);
key.position.set(1.6, 3.2, 4);
scene.add(key);
const fillL = new THREE.DirectionalLight('#ffd3ea', 0.7);
fillL.position.set(-3, 1, 1.5);
scene.add(fillL);

const turntable = new THREE.Group(); // she spins this (cushion + teddy + gifts)
scene.add(turntable);
turntable.add(buildShadow());
const cushion = buildCushion();
turntable.add(cushion);
const bearYaw = new THREE.Group(); // teddy's own turning (e.g. turning his back when mad)
turntable.add(bearYaw);
const bearBody = new THREE.Group(); // squash, stretch & hops
bearBody.position.y = 0.05;
bearYaw.add(bearBody);
const giftShelf = new THREE.Group();
turntable.add(giftShelf);

const fx = new FX(scene, { max: LOW ? 220 : 340, atlasSize: LOW ? 256 : 512 });

let bear = null; // { mesh, cfg }
function setBear(b) {
  if (bear) { bearBody.remove(bear.mesh); bear.mesh.geometry.dispose(); }
  bear = b;
  applyCfg(b.cfg);
  bearBody.add(b.mesh);
}

// ---------------- camera fit ----------------
let baseDist = 6, W = 1, Hh = 1;
function fit() {
  W = window.innerWidth; Hh = window.innerHeight;
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, Hh, false);
  camera.aspect = W / Hh;
  const tf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  baseDist = Math.max(1.25 / tf, 1.0 / (tf * camera.aspect)) * 1.04;
  camera.updateProjectionMatrix();
  fx.setViewport(Hh * renderer.getPixelRatio(), camera.fov);
}
window.addEventListener('resize', fit);

// ---------------- world helpers ----------------
const v = new THREE.Vector3();
function bearPoint(arr, out = new THREE.Vector3()) {
  out.set(arr[0], arr[1], arr[2]);
  return bear.mesh.localToWorld(out);
}
function toScreen(p) {
  v.copy(p).project(camera);
  return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * Hh };
}
const headTop = () => bearPoint([bear.cfg.headTop[0], bear.cfg.headTop[1] + 0.05, bear.cfg.headTop[2]]);
const chest = () => bearPoint(bear.cfg.chest);

// ---------------- speech bubble ----------------
const bubble = $('#bubble');
let bubbleUntil = 0;
function say(text, ms = 2600) {
  if (!text) return;
  bubble.textContent = text;
  bubble.classList.remove('show');
  void bubble.offsetWidth;
  bubble.classList.add('show');
  bubbleUntil = now() + ms;
}
function placeBubble() {
  if (!bear) return;
  if (bubbleUntil && now() > bubbleUntil) { bubble.classList.remove('show'); bubbleUntil = 0; }
  const s = toScreen(headTop());
  bubble.style.transform = `translate(${Math.round(s.x)}px, ${Math.round(Math.max(70, s.y - 12))}px) translate(-50%, -100%)`;
}

// ---------------- mood & affection ----------------
const M = {
  kind: 'happy', need: 0, role: 'her',
  pending: { pets: 0, hugs: 0, longHugs: 0, tickles: 0, pokes: 0 },
  lastFlush: 0,
};
function givePoints(pts) {
  if (M.kind === 'happy' || pts <= 0) return;
  M.need -= pts;
  if (M.need <= 0) { forgive(); flush(); }
  else if (M.kind === 'mad' && M.need <= 3) say(pick('soften'));
}
function count(k, n = 1) { M.pending[k] += n; lastTouch = now(); }
async function flush() {
  const p = M.pending;
  if (!(p.pets || p.hugs || p.tickles || p.pokes)) return;
  M.pending = { pets: 0, hugs: 0, longHugs: 0, tickles: 0, pokes: 0 };
  M.lastFlush = now();
  try {
    const r = await post('/api/interact', p);
    if (r.mood && !r.preview) {
      if (r.mood.forgiven && M.kind !== 'happy') forgive();
      else if (r.mood.kind !== 'happy' && M.kind !== 'happy') M.need = r.mood.need;
    }
  } catch {}
}
setInterval(() => { if (now() - M.lastFlush > 4000) flush(); }, 1500);
addEventListener('pagehide', () => {
  const p = M.pending;
  if (p.pets || p.hugs || p.tickles || p.pokes) navigator.sendBeacon?.('/api/interact', new Blob([JSON.stringify(p)], { type: 'application/json' }));
});

function setMood(kind, need = 0) {
  M.kind = kind; M.need = need;
  document.body.dataset.mood = kind;
}
function forgive() {
  setMood('happy');
  sfx.forgive();
  hop(0.9);
  armsUp(1.6);
  burst(chest(), 26, [S.heart, S.heartHot, S.flower, S.sparkle]);
  setTimeout(() => say(pick('forgive'), 3200), 250);
  vibrate([20, 40, 20]);
}

// ---------------- animation state ----------------
const A = {
  rotY: 0, rotVel: 0, tilt: 0, // turntable
  yaw: 0, // bear's own yaw
  head: new THREE.Vector3(), headT: new THREE.Vector3(),
  armL: new THREE.Vector2(), armLT: new THREE.Vector2(), armR: new THREE.Vector2(), armRT: new THREE.Vector2(),
  armsUntil: 0, waveUntil: 0,
  eye: 1, eyeT: 1, blinkAt: now() + 3000, wideUntil: 0,
  dentW: 0, dentP: new THREE.Vector3(),
  wiggle: 0, wiggleUntil: 0,
  hopV: 0, hopY: 0, squash: 0, squashV: 0,
  hug: 0, hugging: false, hugStart: 0, hugBeat: 0, hugHeart: 0,
  petting: false, petStart: 0, petAcc: 0, petCounted: false, petSaid: false, purrAt: 0,
  look: new THREE.Vector2(), lookUntil: 0,
  nextIdle: now() + 6000, moodFxAt: 0, madSayAt: 0, faceAt: 0,
};
let lastTouch = now();

function hop(power = 1) { A.hopV = Math.max(A.hopV, 1.6 * power); A.squashV -= 3 * power; }
function squish(power = 1) { A.squashV += 5 * power; }
function armsUp(sec = 1.2) { A.armsUntil = now() + sec * 1000; }
function wave(sec = 1.6) { A.waveUntil = now() + sec * 1000; }
function vibrate(p) { try { navigator.vibrate?.(p); } catch {} }
function burst(pos, n = 14, idx = [S.heart, S.heartHot], extra = {}) {
  fx.emit({ pos, count: n, idx, speed: 1.3, spread: 1, up: 0.7, gravity: -0.6, life: 1.4, size: 0.16, drag: 1.8, ...extra });
}

// ---------------- input ----------------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function hitBear(x, y) {
  if (!bear) return null;
  ndc.set((x / W) * 2 - 1, -(y / Hh) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const h = ray.intersectObject(bear.mesh, false)[0];
  if (!h) return null;
  const local = bear.mesh.worldToLocal(h.point.clone());
  const c = bear.cfg;
  let region = 'body';
  if (local.y > c.neck[1] - 0.02) region = 'head';
  else if (Math.abs(local.x) < 0.32 && local.z > 0.12 && local.y > 0.3 && local.y < c.neck[1] - 0.05) region = 'belly';
  return { point: h.point, local, region };
}

const pointers = new Map();
let hugTimer = 0;
const taps = [];

canvas.addEventListener('pointerdown', (e) => {
  unlock();
  canvas.setPointerCapture?.(e.pointerId);
  const hit = hitBear(e.clientX, e.clientY);
  const p = { id: e.pointerId, x: e.clientX, y: e.clientY, t0: now(), hit, mode: hit ? 'press' : 'rotate', moved: 0, lastRay: 0 };
  pointers.set(e.pointerId, p);
  lastTouch = now();
  A.look.set((e.clientX / W) * 2 - 1, -(e.clientY / Hh) * 2 + 1);
  A.lookUntil = now() + 2500;

  const onBear = [...pointers.values()].filter((q) => q.hit && q.mode !== 'rotate');
  if (onBear.length >= 2) {
    clearTimeout(hugTimer);
    if (A.hugging) endHug(false);
    for (const q of onBear) q.mode = 'tickle';
    tickle(hit ? hit.point : chest(), true);
    return;
  }
  if (hit) {
    dent(hit.local, 0.55);
    clearTimeout(hugTimer);
    hugTimer = setTimeout(() => {
      if (p.mode === 'press' && p.moved < 14 && pointers.has(p.id)) startHug(p);
    }, 420);
  }
});

canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) {
    if (e.pointerType === 'mouse') { A.look.set((e.clientX / W) * 2 - 1, -(e.clientY / Hh) * 2 + 1); A.lookUntil = now() + 1500; }
    return;
  }
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  p.moved += Math.hypot(dx, dy);
  lastTouch = now();

  if (p.mode === 'press' && p.moved > 12) {
    p.mode = p.hit.region === 'head' ? 'pet' : 'rotate';
    if (p.mode === 'pet') startPet();
  }
  if (p.mode === 'rotate') {
    const k = 0.0105;
    A.rotY += dx * k;
    A.rotVel = dx * k * 60;
    A.tilt = clamp(A.tilt + dy * 0.003, -0.25, 0.35);
  } else if (p.mode === 'pet') {
    petMove(p, dx, dy, e);
  } else if (p.mode === 'tickle') {
    A.wiggle = Math.min(1.4, A.wiggle + Math.hypot(dx, dy) * 0.01);
    A.wiggleUntil = now() + 400;
    if (Math.random() < 0.08) fx.emit({ pos: chest(), idx: [S.hehe, S.note, S.sparkle], count: 1, speed: 1.2, size: 0.2, life: 1.0, gravity: 0.2 });
  } else if (p.mode === 'hug') {
    // a little wiggle while hugging is fine
  }
});

function release(e, cancelled) {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  pointers.delete(e.pointerId);
  clearTimeout(hugTimer);
  const dt = now() - p.t0;
  if (p.mode === 'press' && !cancelled && dt < 400 && p.moved < 14) tap(p.hit);
  if (p.mode === 'hug') endHug(true);
  if (p.mode === 'pet') endPet();
  if (p.mode === 'tickle' && ![...pointers.values()].some((q) => q.mode === 'tickle')) A.wiggleUntil = now() + 300;
}
canvas.addEventListener('pointerup', (e) => release(e, false));
canvas.addEventListener('pointercancel', (e) => release(e, true));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function dent(local, w) { A.dentP.copy(local); A.dentW = Math.max(A.dentW, w); }

function tap(hit) {
  dent(hit.local, 1);
  squish(0.5);
  const t = now();
  taps.push(t);
  while (taps.length && t - taps[0] > 1100) taps.shift();
  if (taps.length >= 3) { taps.length = 0; tickle(hit.point, false); return; }
  sfx.squeak();
  count('pokes');
  fx.emit({ pos: hit.point, count: 4, idx: [S.heart, S.sparkle], speed: 0.8, size: 0.1, life: 0.9 });
  if (hit.region === 'head' && Math.random() < 0.5) say(pick('poke'), 1400);
  A.headT.y += (hit.local.x > 0 ? 1 : -1) * 0.1;
}

let lastTickle = 0;
function tickle(pos, multi) {
  const t = now();
  A.wiggle = 1.3; A.wiggleUntil = t + 1300;
  A.eyeT = 0.15;
  sfx.giggle();
  hop(0.5);
  fx.emit({ pos, count: 8, idx: [S.hehe, S.note, S.sparkle, S.heart], speed: 1.4, size: 0.22, life: 1.2, gravity: 0.15, drag: 2 });
  vibrate([10, 30, 10, 30, 10]);
  if (t - lastTickle > 1500) {
    lastTickle = t;
    count('tickles');
    givePoints(1);
    if (M.kind === 'happy' || M.need <= 3) say(pick('tickle'), 1800);
  }
  if (multi) setTimeout(() => { if ([...pointers.values()].some((q) => q.mode === 'tickle')) tickle(chest(), true); }, 1300);
}

function startPet() {
  A.petting = true; A.petStart = now(); A.petAcc = 0; A.petCounted = false; A.petSaid = false; A.purrAt = now() + 900;
  A.eyeT = 0.12;
}
function petMove(p, dx, dy) {
  A.headT.z = clamp(A.headT.z - dx * 0.0035, -0.3, 0.3);
  A.headT.x = 0.14;
  A.petAcc += Math.hypot(dx, dy);
  const t = now();
  if (A.petAcc > 40) {
    A.petAcc = 0;
    let hit = null;
    if (t - p.lastRay > 60) { p.lastRay = t; hit = hitBear(p.x, p.y); }
    const pos = hit ? hit.point : headTop();
    fx.emit({ pos, count: 2, idx: [S.sparkle, S.heart, S.twinkle], speed: 0.6, size: 0.12, life: 1.0, gravity: 0.25, up: 1 });
    sfx.pat();
    if (hit && hit.region === 'head') dent(hit.local, 0.6);
  }
  if (t > A.purrAt) { sfx.purr(); A.purrAt = t + 1100; }
  if (!A.petCounted && t - A.petStart > 900) {
    A.petCounted = true;
    count('pets');
    givePoints(1);
  }
  if (!A.petSaid && t - A.petStart > 1600) {
    A.petSaid = true;
    if (M.kind === 'happy') say(pick('pet'));
    fx.emit({ pos: headTop(), count: 3, idx: [S.heart], speed: 0.4, size: 0.16, life: 1.6, gravity: 0.3 });
  }
}
function endPet() {
  A.petting = false;
  A.eyeT = 1;
  A.headT.set(0, 0, 0);
}

function startHug(p) {
  p.mode = 'hug';
  A.hugging = true; A.hugStart = now(); A.hugBeat = now() + 600; A.hugHeart = 0;
  sfx.hugStart();
  vibrate(25);
  bubble.classList.remove('show');
  if (navigator.vibrate) {} // keep
}
function endHug(completed) {
  if (!A.hugging) return;
  A.hugging = false;
  const dur = now() - A.hugStart;
  if (completed && dur > 700) {
    count('hugs');
    let pts = 2;
    if (dur > 4000) { count('longHugs'); pts += 1; }
    sfx.love();
    hop(0.7);
    burst(chest(), dur > 4000 ? 30 : 18, [S.heart, S.heartHot, S.sparkle], { speed: 1.6 });
    givePoints(pts);
    if (M.kind === 'happy') setTimeout(() => say(pick('hug')), 200);
    flush();
  }
}

// ---------------- idle & mood behaviours ----------------
function idle(t) {
  if (t < A.nextIdle || A.hugging || A.petting || pointers.size) return;
  A.nextIdle = t + rnd(6000, 11000);
  if (M.kind !== 'happy') return;
  const r = Math.random();
  if (t - lastTouch > 25000) { say(pick('idle')); wave(); return; }
  if (r < 0.3) { hop(0.5); fx.emit({ pos: headTop(), count: 1, idx: S.heart, speed: 0.3, size: 0.18, life: 1.8, gravity: 0.35 }); }
  else if (r < 0.6) { A.look.set(rnd(-0.8, 0.8), rnd(-0.2, 0.4)); A.lookUntil = t + 1600; }
  else if (r < 0.8) wave(1.4);
  else { A.headT.z = rnd(-0.18, 0.18); setTimeout(() => { if (!A.petting) A.headT.z = 0; }, 1400); }
}

function moodFx(t, dt) {
  const k = M.kind;
  if (k === 'happy') return;
  if (t < A.moodFxAt) return;
  if (k === 'sad') {
    A.moodFxAt = t + rnd(900, 1500);
    if (bear.cfg.eyes) {
      const e = bear.cfg.eyes[(Math.random() * 2) | 0];
      fx.emit({ pos: bearPoint([e[0], e[1] - 0.04, e[2] + 0.02]), count: 1, idx: S.tear, speed: 0.15, up: 0, gravity: -1.3, size: 0.075, life: 1.1, spin: 0, rot0: 0, drag: 0.5 });
    }
    const top = headTop();
    fx.emit({ pos: v.copy(top).add(new THREE.Vector3(0, 0.32, 0)), count: 1, idx: S.cloud, speed: 0.02, up: 0, gravity: 0, size: 0.42, life: 1.6, spin: 0, rot0: 0, jitter: 0.05, grow: 0 });
    fx.emit({ pos: v.copy(top).add(new THREE.Vector3(0, 0.26, 0)), count: 2, idx: S.tear, speed: 0.05, up: 0, gravity: -1.6, size: 0.04, life: 0.8, spin: 0, rot0: 0, jitter: 0.12 });
  } else if (k === 'mad' || k === 'pouty') {
    A.moodFxAt = t + (k === 'mad' ? rnd(1200, 2000) : rnd(2600, 4200));
    const top = headTop();
    fx.emit({ pos: v.copy(top).add(new THREE.Vector3(rnd(-0.2, 0.2), 0.06, 0)), count: 1, idx: S.anger, speed: 0.1, up: 1, gravity: 0.1, size: k === 'mad' ? 0.2 : 0.14, life: 1.1, spin: 0.4, grow: 0.3 });
    if (k === 'mad' && Math.random() < 0.35) { sfx.hmph(); fx.emit({ pos: top, count: 4, idx: S.glow, speed: 0.5, up: 1, gravity: 0.4, size: 0.14, life: 0.8, colors: ['#ffffff', '#ffe6ee'] }); }
  }
}

// ---------------- frame loop ----------------
let last = now(), frames = 0, slow = 0, firstFrame = true;
function frame() {
  requestAnimationFrame(frame);
  const t = now();
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  if (!bear) return;
  U.uTime.value = t / 1000;

  // adaptive resolution: if the phone struggles, render fewer pixels
  if (frames < 240) {
    frames++;
    if (frames > 30 && dt > 0.026) slow++;
    if (frames === 240 && slow > 90 && dpr > 0.8) { dpr = Math.max(0.8, dpr - 0.35); fit(); }
  }

  // turntable spin with inertia
  const dragging = [...pointers.values()].some((q) => q.mode === 'rotate');
  if (!dragging) {
    A.rotY += A.rotVel * dt;
    A.rotVel *= Math.exp(-3 * dt);
    if (t - lastTouch > 5000) A.rotY = lerp(A.rotY, Math.round(A.rotY / (Math.PI * 2)) * Math.PI * 2, 1 - Math.exp(-1.2 * dt));
    A.tilt = lerp(A.tilt, 0, 1 - Math.exp(-2 * dt));
  }
  turntable.rotation.y = A.rotY;
  turntable.rotation.x = A.tilt * 0.4;

  // mood: when mad, he keeps his back to her
  if (M.kind === 'mad' && M.need > 3) {
    const worldYaw = A.rotY + A.yaw;
    const facing = Math.cos(worldYaw) > 0.5; // roughly facing her
    if (facing) {
      if (!A.faceAt) A.faceAt = t;
      if (t - A.faceAt > 700 && t > A.madSayAt) { A.madSayAt = t + 4000; say(pick('madTurn'), 1500); sfx.hmph(); }
    } else A.faceAt = 0;
    // target: world yaw = PI  (back to the camera)
    const yawT = Math.PI - A.rotY;
    const turnSpeed = facing && t - A.faceAt < 700 ? 0 : 2.2;
    A.yaw = lerpAngle(A.yaw, yawT, 1 - Math.exp(-turnSpeed * dt));
  } else {
    A.yaw = lerpAngle(A.yaw, 0, 1 - Math.exp(-3 * dt));
  }
  bearYaw.rotation.y = A.yaw;

  // head target from mood / look / pet
  const H = A.headT;
  if (!A.petting && !A.hugging) {
    let px = 0, py = 0, pz = 0;
    if (t < A.lookUntil) { py = A.look.x * 0.35; px = -A.look.y * 0.15; }
    if (M.kind === 'sad') { px = 0.32; pz = Math.sin(t / 1400) * 0.06; }
    else if (M.kind === 'pouty') { py = 0.35; pz = 0.12; px = 0.05; }
    else if (M.kind === 'mad') { px = -0.12; pz = Math.sin(t / 220) * 0.03; }
    H.x = lerp(H.x, px, 1 - Math.exp(-4 * dt));
    H.y = lerp(H.y, py, 1 - Math.exp(-4 * dt));
    H.z = lerp(H.z, pz, 1 - Math.exp(-3 * dt));
  }
  if (A.hugging) { H.set(0.1, 0, 0.18); }
  A.head.lerp(H, 1 - Math.exp(-8 * dt));
  U.uHead.value.copy(A.head);

  // arms
  const armsUpNow = t < A.armsUntil;
  const waving = t < A.waveUntil;
  if (A.hugging) { A.armLT.set(0.25, 1.15); A.armRT.set(0.25, 1.15); }
  else if (armsUpNow) { const w = Math.sin(t / 90) * 0.15; A.armLT.set(2.0 + w, 0.4); A.armRT.set(2.0 - w, 0.4); }
  else if (M.kind === 'mad' || M.kind === 'pouty') { A.armLT.set(-0.38, 0.8); A.armRT.set(-0.38, 0.8); } // arms folded-ish
  else if (M.kind === 'sad') { A.armLT.set(-0.1, 0.1); A.armRT.set(-0.1, 0.1); }
  else if (waving) { A.armLT.set(2.2 + Math.sin(t / 110) * 0.35, 0.3); A.armRT.set(0.1, 0.15); }
  else { const b = Math.sin(t / 900) * 0.05; A.armLT.set(0.08 + b, 0.15); A.armRT.set(0.08 - b, 0.15); }
  A.armL.lerp(A.armLT, 1 - Math.exp(-9 * dt));
  A.armR.lerp(A.armRT, 1 - Math.exp(-9 * dt));
  U.uArmL.value.copy(A.armL);
  U.uArmR.value.copy(A.armR);

  // eyes: blink, squint, wide
  if (bear.cfg.hasEyes) {
    let eT = A.eyeT;
    if (!A.petting && !A.hugging && t > A.wiggleUntil) eT = M.kind === 'sad' ? 0.55 : M.kind === 'mad' ? 0.6 : 1;
    if (A.hugging) eT = 0.12;
    if (t < A.wideUntil) eT = 1.35;
    if (t > A.blinkAt) { if (t > A.blinkAt + 130) A.blinkAt = t + rnd(2500, 5500); else eT = 0.08; }
    A.eye = lerp(A.eye, eT, 1 - Math.exp(-22 * dt));
    U.uEye.value = A.eye;
  }

  // dent recovers like soft stuffing
  A.dentW *= Math.exp(-6 * dt);
  U.uDent.value.set(A.dentP.x, A.dentP.y, A.dentP.z, A.dentW);

  // wiggle
  if (t > A.wiggleUntil) A.wiggle *= Math.exp(-5 * dt);
  U.uWiggle.value = A.wiggle;

  // hug: squeeze, glow, hearts, heartbeat, camera comes closer
  A.hug = lerp(A.hug, A.hugging ? 1 : 0, 1 - Math.exp(-(A.hugging ? 4 : 6) * dt));
  U.uGlow.value = A.hug;
  if (A.hugging) {
    if (t > A.hugBeat) { A.hugBeat = t + 900; sfx.heartbeat(); vibrate(15); squish(0.35); }
    A.hugHeart -= dt;
    if (A.hugHeart <= 0) {
      A.hugHeart = LOW ? 0.22 : 0.14;
      fx.emit({ pos: chest(), count: 1, idx: [S.heart, S.heartHot, S.heart], speed: 0.6, up: 1.2, gravity: 0.35, size: 0.15, life: 1.6, sway: 0.3, vz: 0.3 });
    }
  }

  // body: breathing + spring squash + hop
  A.squashV += (-A.squash * 90 - A.squashV * 9) * dt;
  A.squash += A.squashV * dt;
  A.hopV -= 9.8 * dt;
  A.hopY = Math.max(0, A.hopY + A.hopV * dt);
  if (A.hopY === 0 && A.hopV < 0) { if (A.hopV < -1) squish(-A.hopV * 0.12); A.hopV = 0; }
  const br = Math.sin(t / (M.kind === 'sad' ? 900 : 520)) * (M.kind === 'mad' ? 0.02 : 0.012);
  const sq = A.squash * 0.06 + A.hug * 0.05;
  bearBody.scale.set(1 + sq - br * 0.5, 1 - sq + br, 1 + sq - br * 0.5);
  bearBody.position.y = 0.05 + A.hopY;
  if (M.kind === 'mad') bearBody.position.x = Math.sin(t / 60) * 0.004; else bearBody.position.x = 0;

  // camera
  const dist = baseDist * (1 - 0.3 * A.hug);
  camera.position.set(0, 1.25 + 0.1 * A.hug, dist);
  camera.lookAt(0, 0.84 + 0.08 * A.hug, 0);

  idle(t);
  moodFx(t, dt);
  fx.update(dt);
  renderer.render(scene, camera);
  placeBubble();
  if (firstFrame) { firstFrame = false; document.body.classList.add('ready'); }
}
function lerpAngle(a, b, k) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

// ---------------- public API for the UI ----------------
const teddy = {
  say,
  burst: (n = 16) => burst(chest(), n),
  chestScreen: () => toScreen(chest()),
  surprised() {
    A.wideUntil = now() + 1600; hop(1); armsUp(1.2); sfx.wow();
    fx.emit({ pos: headTop(), count: 1, idx: S.bang, speed: 0.2, up: 1, gravity: 0.2, size: 0.32, life: 1.2, spin: 0 });
    burst(chest(), 14, [S.heart, S.sparkle, S.twinkle]);
    U.uGlow.value = 0.6;
    vibrate([15, 30, 15]);
  },
  happy() { hop(0.6); burst(chest(), 10); },
  rain(effect = 'hearts', seconds = 3.5) {
    const idx = { hearts: [S.heart, S.heartHot], petals: [S.petal, S.flower], stars: [S.star, S.sparkle, S.twinkle], confetti: [S.confetti] }[effect] || [S.heart];
    const colors = effect === 'confetti' ? ['#ff6fa8', '#ffd25e', '#7fd6ff', '#b58cff', '#7ee0b0', '#ff9a6b'] : null;
    const end = now() + seconds * 1000;
    const tick = () => {
      const d = 2.2; // a plane between camera and teddy
      const tf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      const hh = (camera.position.z - d) * tf, hw = hh * camera.aspect;
      for (let i = 0; i < (LOW ? 3 : 5); i++) {
        fx.emit({
          pos: new THREE.Vector3(rnd(-hw, hw), camera.position.y + hh + 0.1, d), count: 1, idx, colors,
          speed: 0.15, up: 0, vy: -rnd(0.5, 0.9), gravity: -0.25, drag: 0.2, size: rnd(0.09, 0.16), life: 4.5, sway: 0.4, spin: 3, jitter: 0,
        });
      }
      if (now() < end) setTimeout(tick, 90);
    };
    tick();
  },
  boom() {
    sfx.boom();
    vibrate([40, 30, 60]);
    hop(1.2); armsUp(2);
    burst(chest(), LOW ? 30 : 50, [S.heart, S.heartHot, S.sparkle, S.star, S.flower], { speed: 2.4, size: 0.2, life: 1.8 });
  },
  addGift(g) { addGiftSprite(g, true); },
  isLow: LOW,
};

// gifts sit around the cushion
const giftSlots = [[-0.72, 0.62], [0.72, 0.62], [-0.88, 0.1], [0.88, 0.1], [-0.5, 0.86], [0.5, 0.86], [-0.7, -0.45], [0.7, -0.45]];
function addGiftSprite(g, fresh) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  c.font = '96px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(GIFT_EMOJI[g] || '🎁', 64, 70);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  const i = giftShelf.children.length % giftSlots.length;
  if (giftShelf.children.length >= giftSlots.length) giftShelf.remove(giftShelf.children[0]);
  const [x, z] = giftSlots[i];
  sp.position.set(x, 0.22, z);
  sp.scale.setScalar(fresh ? 0.01 : 0.3);
  sp.userData.grow = fresh;
  giftShelf.add(sp);
  if (fresh) {
    const t0 = now();
    const grow = () => { const k = Math.min(1, (now() - t0) / 500); sp.scale.setScalar(0.3 * (1 + Math.sin(k * Math.PI) * 0.4) * k); if (k < 1) requestAnimationFrame(grow); };
    grow();
  }
}

// ---------------- boot ----------------
async function boot() {
  fit();
  const fontReady = document.fonts?.load ? Promise.race([document.fonts.load('900 40px Nunito'), new Promise((r) => setTimeout(r, 1200))]) : null;
  let state = null;
  try { state = await get('/api/state'); } catch (e) { console.error(e); }
  const settings = state?.settings || { lang: 'en' };
  setLang(settings);
  M.role = state?.role || 'her';
  await fontReady;

  setBear(buildProceduralBear(LOW ? 0.75 : 1));
  if (state?.model?.url) {
    loadModelBear(state.model, LOW).then(setBear).catch((e) => console.warn('model', e));
  }
  requestAnimationFrame(frame);

  const m = state?.mood || { kind: 'happy', need: 0 };
  setMood(m.kind, m.need);
  for (const l of state?.letters || []) if (l.kind === 'gift') addGiftSprite(l.gift, false);

  setTimeout(() => {
    if (m.first) { say(pick('first'), 3200); setTimeout(() => say(pick('first'), 3200), 3400); }
    else if (m.kind === 'sad') { say(pick('sad'), 3500); sfx.sad(); }
    else if (m.kind === 'mad') { say(pick('mad'), 3500); }
    else if (m.kind === 'pouty') { say(pick('pouty'), 3200); }
    else { say(pick('greet')); hop(0.6); }
  }, 900);

  initUI(teddy, state || {});
}
if (location.hash === "#debug") window.__fg = { A, M, U, pointers };
boot();
