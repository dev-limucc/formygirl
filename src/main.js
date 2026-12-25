import * as THREE from 'three';
import { U, buildProceduralBear, loadModelBear, buildColliders, applyCfg, buildCushion, buildShadow } from './bear.js';
import { Face } from './face.js';
import { Rig } from './rig.js';
import { FX, S } from './fx.js';
import { sfx, unlock, playLullaby, stopLullaby, lullabyOn } from './sfx.js';
import { setLang, pick, GIFT_EMOJI } from './i18n.js';
import { get, post } from './api.js';
import { initUI } from './ui.js';
import { Wardrobe } from './wear.js';
import { tz } from './push.js';

const $ = (s) => document.querySelector(s);
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
const rnd = (a, b) => a + Math.random() * (b - a);
const now = () => performance.now();

// ---------------- device tier + pixel budget ----------------
const cores = navigator.hardwareConcurrency || 4;
const mem = navigator.deviceMemory || 4;
const MOBILE = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1;
const LOW = cores <= 4 || mem <= 3;
// Pixels drawn per frame matter more than anything else: a big laptop window at 2x DPR is
// 10+ megapixels. Cap the canvas, then let the governor below trim further if frames run slow.
const PIXEL_BUDGET = LOW ? 0.75e6 : MOBILE ? 1.2e6 : 1.6e6;
let quality = 1; // 0.5 .. 1, set by the governor

// ---------------- renderer / scene ----------------
const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW, alpha: true, powerPreference: 'high-performance', stencil: false });
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);

const hemi = new THREE.HemisphereLight('#fff6fa', '#f2a7c3', 2.3);
scene.add(hemi);
const key = new THREE.DirectionalLight('#fff0e4', 2.1);
key.position.set(1.6, 3.2, 4);
scene.add(key);
const fillL = new THREE.DirectionalLight('#ffd3ea', 0.7);
fillL.position.set(-3, 1, 1.5);
scene.add(fillL);

const turntable = new THREE.Group(); // she spins this (cushion + teddy + gifts)
scene.add(turntable);
turntable.add(buildShadow());
turntable.add(buildCushion());
const bearYaw = new THREE.Group(); // teddy's own turning (turning his back when mad)
turntable.add(bearYaw);
const bearBody = new THREE.Group(); // squash, stretch & hops
bearBody.position.y = 0.05;
bearYaw.add(bearBody);
const giftShelf = new THREE.Group();
turntable.add(giftShelf);

const fx = new FX(scene, { max: LOW ? 200 : 320, atlasSize: LOW ? 256 : 512 });

let bear = null; // { mesh, root, cfg, anchors, rig?, face?, colliders?, wear }
let outfit = {};
function setBear(b) {
  if (bear) bearBody.remove(bear.root);
  bear = b;
  applyCfg(b.cfg);
  bearBody.add(b.root);
  b.wear = new Wardrobe(b);
  b.wear.set(outfit);
}

// ---------------- time of day (her clock) ----------------
const LIGHT = { //      sky        ground     power  key        power  side       power
  morning: ['#fff3ea', '#f5b3b9', 2.25, '#ffe3bf', 2.1, '#ffd3ea', 0.7],
  day: ['#fff6fa', '#f2a7c3', 2.3, '#fff0e4', 2.1, '#ffd3ea', 0.7],
  evening: ['#ffe9dc', '#e99ab8', 2.1, '#ffc79a', 2.2, '#e9a6ff', 0.9],
  night: ['#d9ccff', '#7d5a9c', 1.75, '#ffdcc0', 1.55, '#8ea2ff', 1.1],
};
const partOf = (h) => (h >= 5 && h < 9 ? 'morning' : h >= 9 && h < 17 ? 'day' : h >= 17 && h < 21 ? 'evening' : 'night');
let part = '', forcedPart = null;
function daylight() {
  const p = forcedPart || partOf(new Date().getHours());
  if (p === part) return;
  part = p;
  document.body.dataset.time = p;
  const [a, b, i, k, ki, f, fi] = LIGHT[p];
  hemi.color.set(a); hemi.groundColor.set(b); hemi.intensity = i;
  key.color.set(k); key.intensity = ki; fillL.color.set(f); fillL.intensity = fi;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', { morning: '#ffe6d9', day: '#ffd3e3', evening: '#ffc9b8', night: '#2b2350' }[p]);
}
daylight();
setInterval(daylight, 60000);

// ---------------- camera fit ----------------
let baseDist = 6, W = 1, Hh = 1;
function fit() {
  W = window.innerWidth; Hh = window.innerHeight;
  const devDpr = window.devicePixelRatio || 1;
  const dpr = clamp(Math.min(devDpr, Math.sqrt(PIXEL_BUDGET / (W * Hh))) * quality, 0.5, 2);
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
  return bear.root.localToWorld(out);
}
function toScreen(p) {
  v.copy(p).project(camera);
  return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * Hh };
}
const headTop = () => bearPoint([bear.cfg.headTop[0], bear.cfg.headTop[1] + 0.05, bear.cfg.headTop[2]]);
const chest = () => bearPoint(bear.cfg.chest);

// ---------------- speech bubble ----------------
const bubble = $('#bubble');
let bubbleUntil = 0, bubbleX = -1, bubbleY = -1, bubbleTop = 0;
function say(text, ms = 2600) {
  if (!text) return;
  bubble.textContent = text;
  bubble.classList.remove('show');
  const pills = $('#pills');
  bubbleTop = Math.max(64, pills.offsetTop + pills.offsetHeight + 6) + bubble.offsetHeight; // never over the title and the pills
  bubble.classList.add('show');
  bubbleUntil = now() + ms;
}
function placeBubble() {
  if (!bubbleUntil) return;
  if (now() > bubbleUntil) { bubble.classList.remove('show'); bubbleUntil = 0; return; }
  const top = headTop();
  top.y += bear.wear.tall;
  const s = toScreen(top);
  const x = Math.round(s.x), y = Math.round(Math.max(bubbleTop, s.y - 12));
  if (x !== bubbleX || y !== bubbleY) { bubbleX = x; bubbleY = y; bubble.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`; }
}

// ---------------- mood & affection ----------------
const M = { kind: 'happy', need: 0, role: 'her', pending: { pets: 0, hugs: 0, longHugs: 0, tickles: 0, pokes: 0 }, lastFlush: 0 };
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
function setMood(kind, need = 0) { M.kind = kind; M.need = need; document.body.dataset.mood = kind; if (kind !== 'happy') A.sleeping = false; }
function forgive() {
  setMood('happy');
  sfx.forgive();
  hop(0.9); armsUp(1.6); laugh(2200);
  burst(chest(), 26, [S.heart, S.heartHot, S.flower, S.sparkle]);
  setTimeout(() => say(pick('forgive'), 3200), 250);
  vibrate([20, 40, 20]);
}

// ---------------- animation state ----------------
const A = {
  rotY: 0, rotVel: 0, tilt: 0, yaw: 0,
  head: new THREE.Vector3(), headT: new THREE.Vector3(),
  armL: new THREE.Vector2(), armLT: new THREE.Vector2(), armR: new THREE.Vector2(), armRT: new THREE.Vector2(),
  armsUntil: 0, waveUntil: 0, laughUntil: 0, ohUntil: 0, kickUntil: 0, earWiggle: 0, earPerk: 0,
  eye: 1, eyeT: 1, blinkAt: now() + 3000, wideUntil: 0,
  dentW: 0, dentP: new THREE.Vector3(),
  wiggle: 0, wiggleUntil: 0, tickleNext: 0,
  hopV: 0, hopY: 0, squash: 0, squashV: 0,
  hug: 0, hugging: false, hugStart: 0, hugBeat: 0, hugHeart: 0,
  petting: false, petStart: 0, petAcc: 0, petCounted: false, petSaid: false, purrAt: 0,
  look: new THREE.Vector2(), lookUntil: 0,
  nextIdle: now() + 6000, moodFxAt: 0, madSayAt: 0, faceAt: 0,
  sleeping: false, sleep: 0, zzzAt: 0, yawnUntil: 0, sleepCheck: 0, // he dozes off at night
  hisHug: false, hisHugUntil: 0, together: false, // hugs that come from far away
  talk: -1, talkShown: 0, talkAt: 0, // loudness of a voice note he is "saying"
  lift: 0, liftT: 0, sheet: 0, // a low sheet is open: he moves into the space above it
};
let lastTouch = now();
const live = { here: false, hugSent: 0 }; // is he looking at his page right now?

function wake(quiet) {
  lastTouch = now();
  if (!A.sleeping) return;
  A.sleeping = false;
  if (lullabyOn()) stopLullaby();
  if (quiet) return;
  A.yawnUntil = now() + 900; A.earWiggle = 0.6;
  sfx.yawn();
  setTimeout(() => say(pick('wake'), 2200), 500);
}
function fallAsleep() {
  if (A.sleeping || M.kind !== 'happy') return;
  A.yawnUntil = now() + 1100; sfx.yawn();
  A.zzzAt = now() + 2600;
  setTimeout(() => { if (M.kind === 'happy') A.sleeping = true; }, 1000);
}
// both sides feel it: his page beats while she hugs, and the other way round
function tellHug(on) {
  if (on && (!live.here || now() - live.hugSent < 3000)) return;
  if (!on && !live.hugSent) return;
  live.hugSent = on ? now() : 0;
  post('/api/hugging', { on }).catch(() => {});
}

function hop(power = 1) { A.hopV = Math.max(A.hopV, 1.6 * power); A.squashV -= 3 * power; A.kickUntil = now() + 500 * power; }
function squish(power = 1) { A.squashV += 5 * power; }
function armsUp(sec = 1.2) { A.armsUntil = now() + sec * 1000; }
function wave(sec = 1.8) { A.waveStart = now(); A.waveUntil = now() + sec * 1000; }
function laugh(ms = 1500) { A.laughUntil = now() + ms; }
function vibrate(p) { try { navigator.vibrate?.(p); } catch {} }
function burst(pos, n = 14, idx = [S.heart, S.heartHot], extra = {}) {
  fx.emit({ pos, count: n, idx, speed: 1.3, spread: 1, up: 0.7, gravity: -0.6, life: 1.4, size: 0.16, drag: 1.8, ...extra });
}

// ---------------- input ----------------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const hits = [];
function hitBear(x, y) {
  if (!bear) return null;
  ndc.set((x / W) * 2 - 1, -(y / Hh) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  hits.length = 0;
  const h = bear.colliders ? ray.intersectObjects(bear.colliders, false, hits)[0] : ray.intersectObject(bear.mesh, false, hits)[0];
  if (!h) return null;
  const local = bear.root.worldToLocal(h.point.clone());
  let region = h.object.userData.region;
  if (!region) region = local.y > bear.cfg.neck[1] - 0.02 ? 'head' : 'body';
  if (region === 'body' && Math.abs(local.x) < 0.32 && local.z > 0.12) region = 'belly';
  return { point: h.point, local, region };
}

const pointers = new Map();
let hugTimer = 0;
const taps = [];

canvas.addEventListener('pointerdown', (e) => {
  unlock();
  if (A.sleeping) wake();
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  const hit = hitBear(e.clientX, e.clientY);
  const p = { id: e.pointerId, x: e.clientX, y: e.clientY, t0: now(), hit, mode: hit ? 'press' : 'rotate', moved: 0, lastRay: 0 };
  pointers.set(e.pointerId, p);
  lastTouch = now();
  A.look.set((e.clientX / W) * 2 - 1, -(e.clientY / Hh) * 2 + 1);
  A.lookUntil = now() + 2500;

  let onBear = 0;
  for (const q of pointers.values()) if (q.hit && q.mode !== 'rotate') onBear++;
  if (onBear >= 2) {
    clearTimeout(hugTimer);
    if (A.hugging) endHug(false);
    for (const q of pointers.values()) if (q.hit && q.mode !== 'rotate') q.mode = 'tickle';
    tickle(hit ? hit.point : chest());
    return;
  }
  if (hit) {
    if (hit.region !== 'head' && hit.region !== 'ear') dent(hit.local, 0.55);
    clearTimeout(hugTimer);
    hugTimer = setTimeout(() => {
      if (p.mode === 'press' && p.moved < 14 && pointers.has(p.id)) startHug(p);
    }, 420);
  }
});

// move/up are on window: a finger lifted over a button or outside the canvas still ends the touch
window.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) {
    if (e.pointerType === 'mouse' && e.target === canvas) { A.look.set((e.clientX / W) * 2 - 1, -(e.clientY / Hh) * 2 + 1); A.lookUntil = now() + 1500; }
    return;
  }
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  p.moved += Math.abs(dx) + Math.abs(dy);
  lastTouch = now();
  if (p.mode === 'press' && p.moved > 12) {
    p.mode = p.hit.region === 'head' || p.hit.region === 'ear' ? 'pet' : 'rotate';
    if (p.mode === 'pet') startPet();
  }
  if (p.mode === 'rotate') {
    const k = 0.0105;
    A.rotY += dx * k;
    A.rotVel = dx * k * 60;
    A.tilt = clamp(A.tilt + dy * 0.003, -0.25, 0.35);
  } else if (p.mode === 'pet') {
    petMove(p, dx, dy);
  } else if (p.mode === 'tickle') {
    A.wiggle = Math.min(1.4, A.wiggle + (Math.abs(dx) + Math.abs(dy)) * 0.01);
    A.wiggleUntil = now() + 400;
  }
}, { passive: true });

function release(e, cancelled) {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  pointers.delete(e.pointerId);
  clearTimeout(hugTimer);
  const dt = now() - p.t0;
  if (p.mode === 'press' && !cancelled && dt < 400 && p.moved < 14) tap(p.hit);
  if (p.mode === 'hug') endHug(true);
  if (p.mode === 'pet') endPet();
}
window.addEventListener('pointerup', (e) => release(e, false));
window.addEventListener('pointercancel', (e) => release(e, true));
function releaseAll() { for (const id of [...pointers.keys()]) release({ pointerId: id }, true); }
window.addEventListener('blur', releaseAll);
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function dent(local, w) { A.dentP.copy(local); A.dentW = Math.max(A.dentW, w); }

function tap(hit) {
  if (hit.region !== 'head' && hit.region !== 'ear') dent(hit.local, 1);
  squish(0.5);
  const t = now();
  taps.push(t);
  while (taps.length && t - taps[0] > 1100) taps.shift();
  if (taps.length >= 3) { taps.length = 0; tickle(hit.point); return; }
  sfx.squeak();
  count('pokes');
  fx.emit({ pos: hit.point, count: 4, idx: [S.heart, S.sparkle], speed: 0.8, size: 0.1, life: 0.9 });
  A.ohUntil = t + 450;
  if (hit.region === 'ear') { A.earWiggle = 1; say(pick('poke'), 1200); }
  else if (hit.region === 'head' && Math.random() < 0.5) say(pick('poke'), 1400);
  A.headT.y += (hit.local.x > 0 ? 1 : -1) * 0.1;
}

let lastTickle = 0;
function tickle(pos) {
  const t = now();
  A.wiggle = 1.3; A.wiggleUntil = t + 1300; A.tickleNext = t + 1300;
  laugh(1300);
  sfx.giggle();
  hop(0.5);
  fx.emit({ pos, count: LOW ? 5 : 8, idx: [S.hehe, S.note, S.sparkle, S.heart], speed: 1.4, size: 0.22, life: 1.2, gravity: 0.15, drag: 2 });
  vibrate([10, 30, 10, 30, 10]);
  if (t - lastTickle > 1500) {
    lastTickle = t;
    count('tickles');
    givePoints(1);
    if (M.kind === 'happy' || M.need <= 3) say(pick('tickle'), 1800);
  }
}

function startPet() {
  A.petting = true; A.petStart = now(); A.petAcc = 0; A.petCounted = false; A.petSaid = false; A.purrAt = now() + 900;
  A.eyeT = 0.12;
}
function petMove(p, dx, dy) {
  A.headT.z = clamp(A.headT.z - dx * 0.0035, -0.3, 0.3);
  A.headT.x = 0.14;
  A.earWiggle = Math.max(A.earWiggle, 0.35);
  A.petAcc += Math.abs(dx) + Math.abs(dy);
  const t = now();
  if (A.petAcc > 40) {
    A.petAcc = 0;
    let hit = null;
    if (t - p.lastRay > 80) { p.lastRay = t; hit = hitBear(p.x, p.y); }
    fx.emit({ pos: hit ? hit.point : headTop(), count: 2, idx: [S.sparkle, S.heart, S.twinkle], speed: 0.6, size: 0.12, life: 1.0, gravity: 0.25, up: 1 });
    sfx.pat();
  }
  if (t > A.purrAt) { sfx.purr(); A.purrAt = t + 1100; }
  if (!A.petCounted && t - A.petStart > 900) { A.petCounted = true; count('pets'); givePoints(1); }
  if (!A.petSaid && t - A.petStart > 1600) {
    A.petSaid = true;
    if (M.kind === 'happy') say(pick('pet'));
    fx.emit({ pos: headTop(), count: 3, idx: [S.heart], speed: 0.4, size: 0.16, life: 1.6, gravity: 0.3 });
  }
}
function endPet() { A.petting = false; A.eyeT = 1; A.headT.set(0, 0, 0); }

function startHug(p) {
  p.mode = 'hug';
  A.hugging = true; A.hugStart = now(); A.hugBeat = now() + 600; A.hugHeart = 0;
  sfx.hugStart();
  vibrate(25);
  bubble.classList.remove('show');
  tellHug(true);
}
function endHug(completed) {
  if (!A.hugging) return;
  A.hugging = false;
  tellHug(false);
  const dur = now() - A.hugStart;
  if (completed && dur > 700) {
    count('hugs');
    let pts = 2;
    if (dur > 4000) { count('longHugs'); pts += 1; }
    sfx.love();
    hop(0.7); laugh(900);
    burst(chest(), dur > 4000 ? (LOW ? 18 : 30) : (LOW ? 12 : 18), [S.heart, S.heartHot, S.sparkle], { speed: 1.6 });
    givePoints(pts);
    if (M.kind === 'happy' && !A.together) setTimeout(() => say(pick('hug')), 200);
    flush();
    dispatchEvent(new Event('fg:hugged'));
  }
}

// ---------------- idle & mood behaviours ----------------
function idle(t) {
  // late at night and nobody is playing: he falls asleep
  if (t > A.sleepCheck) {
    A.sleepCheck = t + 1000;
    const h = new Date().getHours();
    if (part === 'night' && (forcedPart || h >= 23 || h < 5) && t - lastTouch > 28000 && !A.hisHug && A.talk < 0 && !document.querySelector('.sheet.on, #card.on')) fallAsleep();
  }
  if (A.sleeping && t > A.zzzAt) {
    A.zzzAt = t + rnd(1300, 1900);
    fx.emit({ pos: tmpV.copy(headTop()).add(SIDE), count: 1, idx: S.zzz, speed: 0.05, up: 1, gravity: 0.16, vx: 0.1, size: 0.16, life: 2.6, spin: 0.3, rot0: 0.2, grow: 1.2, jitter: 0.02 });
  }
  if (t < A.nextIdle || A.sleeping || A.hugging || A.hisHug || A.talk >= 0 || A.petting || pointers.size) return;
  A.nextIdle = t + rnd(6000, 11000);
  if (M.kind !== 'happy') return;
  const r = Math.random();
  if (t - lastTouch > 25000) { say(pick('idle')); wave(); return; }
  if (r < 0.3) { hop(0.5); fx.emit({ pos: headTop(), count: 1, idx: S.heart, speed: 0.3, size: 0.18, life: 1.8, gravity: 0.35 }); }
  else if (r < 0.55) { A.look.set(rnd(-0.8, 0.8), rnd(-0.2, 0.4)); A.lookUntil = t + 1600; }
  else if (r < 0.75) wave(1.4);
  else if (r < 0.88) A.earWiggle = 0.8;
  else { A.headT.z = rnd(-0.18, 0.18); setTimeout(() => { if (!A.petting) A.headT.z = 0; }, 1400); }
}

const SIDE = new THREE.Vector3(0.34, -0.12, 0.25), UP32 = new THREE.Vector3(0, 0.32, 0), UP26 = new THREE.Vector3(0, 0.26, 0), tmpV = new THREE.Vector3();
function moodFx(t) {
  const k = M.kind;
  if (k === 'happy' || t < A.moodFxAt) return;
  const top = headTop();
  if (k === 'sad') {
    A.moodFxAt = t + rnd(900, 1500);
    const eyes = bear.cfg.eyes;
    if (eyes && eyes.length) {
      const e = eyes[(Math.random() * eyes.length) | 0];
      fx.emit({ pos: bearPoint([e[0], e[1] - 0.05, e[2] + 0.04]), count: 1, idx: S.tear, speed: 0.15, up: 0, gravity: -1.3, size: 0.075, life: 1.1, spin: 0, rot0: 0, drag: 0.5 });
    }
    fx.emit({ pos: tmpV.copy(top).add(UP32), count: 1, idx: S.cloud, speed: 0.02, up: 0, gravity: 0, size: 0.42, life: 1.6, spin: 0, rot0: 0, jitter: 0.05, grow: 0 });
    fx.emit({ pos: tmpV.copy(top).add(UP26), count: 2, idx: S.tear, speed: 0.05, up: 0, gravity: -1.6, size: 0.04, life: 0.8, spin: 0, rot0: 0, jitter: 0.12 });
  } else {
    A.moodFxAt = t + (k === 'mad' ? rnd(1200, 2000) : rnd(2600, 4200));
    fx.emit({ pos: tmpV.copy(top).set(top.x + rnd(-0.2, 0.2), top.y + 0.06, top.z), count: 1, idx: S.anger, speed: 0.1, up: 1, gravity: 0.1, size: k === 'mad' ? 0.2 : 0.14, life: 1.1, spin: 0.4, grow: 0.3 });
    if (k === 'mad' && Math.random() < 0.35) { sfx.hmph(); fx.emit({ pos: top, count: 4, idx: S.glow, speed: 0.5, up: 1, gravity: 0.4, size: 0.14, life: 0.8, colors: ['#ffffff', '#ffe6ee'] }); }
  }
}

// face: which mouth / eyes right now
const faceS = { squint: 0, wide: 0, brows: '', droop: false, sleep: false };
function faceState(t) {
  let mouth = 'smile';
  faceS.squint = 0; faceS.wide = 0; faceS.brows = ''; faceS.droop = false; faceS.sleep = false;
  const sulky = M.kind !== 'happy' && !(M.kind === 'mad' && M.need <= 3);
  if (M.kind === 'sad') { mouth = 'frown'; faceS.brows = 'sad'; faceS.droop = true; }
  else if (M.kind === 'mad') { mouth = M.need <= 3 ? 'pout' : 'hmph'; faceS.brows = 'mad'; }
  else if (M.kind === 'pouty') { mouth = 'pout'; faceS.brows = 'sad'; }
  if (A.petting) { mouth = sulky ? 'pout' : 'cat'; faceS.squint = 1; faceS.brows = sulky ? faceS.brows : ''; }
  if (A.hugging || A.hisHug) { mouth = 'happy'; faceS.squint = 1; faceS.brows = ''; }
  if (t < A.laughUntil) { mouth = 'laugh'; faceS.squint = 1; faceS.brows = ''; }
  if (t < A.waveUntil && mouth === 'smile') mouth = 'happy';
  if (t < A.ohUntil && mouth === 'smile') mouth = 'o';
  if (t < A.wideUntil) { mouth = 'o'; faceS.wide = 1; faceS.squint = 0; }
  if (A.sleeping) { mouth = 'sleep'; faceS.squint = 1; faceS.sleep = true; faceS.brows = ''; }
  if (t < A.yawnUntil) { mouth = 'yawn'; faceS.squint = 1; faceS.sleep = true; }
  if (A.talk >= 0) {
    // his voice comes out of teddy: louder = wider. Redrawn at most 16 times a second.
    if (t - A.talkAt > 60) { A.talkAt = t; A.talkShown = A.talk < 0.07 ? 0 : A.talk < 0.22 ? 1 : A.talk < 0.45 ? 2 : 3; }
    mouth = A.talkShown ? `talk${A.talkShown}` : 'smile'; faceS.squint = 0;
  }
  return mouth;
}

// ---------------- frame loop ----------------
let last = now(), firstFrame = true, skip = false;
const gov = { t0: now() + 2000, n: 0, sum: 0, fast: 0 };
function frame() {
  requestAnimationFrame(frame);
  tick(now());
}
function tick(t) {
  const rawDt = (t - last) / 1000;
  // weak phones: when nothing is happening, 30 fps is plenty and saves battery
  if (LOW && !pointers.size && !fx.busy && !A.hugging && !A.hisHug && A.talk < 0 && t - lastTouch > 3000 && A.hopY === 0) {
    skip = !skip;
    if (skip) return;
  }
  const dt = clamp(rawDt, 0, 0.05);
  last = t;
  if (!bear) return;
  U.uTime.value = t / 1000;
  governor(t, rawDt);

  // turntable spin with inertia
  let dragging = false;
  for (const q of pointers.values()) if (q.mode === 'rotate') dragging = true;
  if (!dragging) {
    A.rotY += A.rotVel * dt;
    A.rotVel *= Math.exp(-3 * dt);
    if (t - lastTouch > 5000) A.rotY = lerp(A.rotY, Math.round(A.rotY / (Math.PI * 2)) * Math.PI * 2, 1 - Math.exp(-1.2 * dt));
    A.tilt = lerp(A.tilt, 0, 1 - Math.exp(-2 * dt));
  }
  turntable.rotation.y = A.rotY;
  turntable.rotation.x = A.tilt * 0.4;

  // when mad, he keeps his back to her
  if (M.kind === 'mad' && M.need > 3) {
    const facing = Math.cos(A.rotY + A.yaw) > 0.5;
    if (facing) {
      if (!A.faceAt) A.faceAt = t;
      if (t - A.faceAt > 700 && t > A.madSayAt) { A.madSayAt = t + 4000; say(pick('madTurn'), 1500); sfx.hmph(); }
    } else A.faceAt = 0;
    const turnSpeed = facing && t - A.faceAt < 700 ? 0 : 2.2;
    A.yaw = lerpAngle(A.yaw, Math.PI - A.rotY, 1 - Math.exp(-turnSpeed * dt));
  } else {
    A.yaw = lerpAngle(A.yaw, 0, 1 - Math.exp(-3 * dt));
  }
  bearYaw.rotation.y = A.yaw;

  // tickling with two fingers keeps him giggling
  if (t > A.tickleNext) for (const q of pointers.values()) if (q.mode === 'tickle') { tickle(chest()); break; }

  if (A.hisHug && A.hisHugUntil && t > A.hisHugUntil) A.hisHug = false;
  if (A.hugging && live.here) tellHug(true); // renews itself every 3 s
  const held = A.hugging || A.hisHug;
  A.sleep = lerp(A.sleep, A.sleeping ? 1 : 0, 1 - Math.exp(-1.6 * dt));
  bear.wear.sleep(A.sleeping);
  bear.wear.update(t);

  // head
  const H = A.headT;
  if (!A.petting && !held) {
    let px = 0, py = 0, pz = 0;
    if (t < A.lookUntil) { py = A.look.x * 0.35; px = -A.look.y * 0.15; }
    if (t < A.waveUntil) { pz = -0.13; px = -0.04; py *= 0.3; } // tilts towards the waving hand, looks at her
    if (M.kind === 'sad') { px = 0.32; pz = Math.sin(t / 1400) * 0.06; }
    else if (M.kind === 'pouty') { py = 0.35; pz = 0.12; px = 0.05; }
    else if (M.kind === 'mad') { px = -0.12; pz = Math.sin(t / 220) * 0.03; }
    if (A.sleeping) { px = 0.2 + Math.sin(t / 1500) * 0.04; py = 0; pz = 0.16; }
    else if (t < A.yawnUntil) { px = -0.16; py = 0; pz = 0; }
    else if (A.talk >= 0) { px = -0.02 + Math.sin(t / 310) * 0.03 - A.talk * 0.06; py = Math.sin(t / 900) * 0.1; pz = Math.sin(t / 640) * 0.06; }
    H.x = lerp(H.x, px, 1 - Math.exp(-4 * dt));
    H.y = lerp(H.y, py, 1 - Math.exp(-4 * dt));
    H.z = lerp(H.z, pz, 1 - Math.exp(-3 * dt));
  }
  if (held) H.set(0.1, 0, 0.18);
  A.head.lerp(H, 1 - Math.exp(-8 * dt));

  // arms
  const waving = t < A.waveUntil;
  if (held) { A.armLT.set(0.3, 1.2); A.armRT.set(0.3, 1.2); }
  else if (A.sleeping) { A.armLT.set(-0.06, 0.1); A.armRT.set(-0.06, 0.1); }
  else if (A.talk >= 0) { const g = Math.sin(t / 420) * 0.12 + A.talk * 0.25; A.armLT.set(0.18 + g, 0.4); A.armRT.set(0.18 - g * 0.4 + A.talk * 0.15, 0.4); }
  else if (t < A.armsUntil) { const w = Math.sin(t / 110) * 0.12; A.armLT.set(1.3 + w, 0.35); A.armRT.set(1.3 - w, 0.35); }
  else if (M.kind === 'mad' || M.kind === 'pouty') { A.armLT.set(-0.3, 0.85); A.armRT.set(-0.3, 0.85); } // arms folded-ish
  else if (M.kind === 'sad') { A.armLT.set(-0.08, 0.05); A.armRT.set(-0.08, 0.05); }
  else if (waving) {
    // a friendly "hi": arm out and a little forward, hand swaying gently (eases in and out)
    const k = Math.min(1, (A.waveUntil - t) / 350, (t - A.waveStart) / 350);
    A.armLT.set(1.2 + Math.sin((t - A.waveStart) / 145) * 0.2 * k, 0.4);
    A.armRT.set(0.08, 0.15);
  }
  else { const b = Math.sin(t / 900) * 0.05; A.armLT.set(0.06 + b, 0.12); A.armRT.set(0.06 - b, 0.12); }
  A.armL.lerp(A.armLT, 1 - Math.exp(-9 * dt));
  A.armR.lerp(A.armRT, 1 - Math.exp(-9 * dt));

  if (bear.rig) {
    const R = bear.rig;
    R.head(A.head.x, A.head.y, A.head.z);
    R.arm(1, A.armL.x, A.armL.y);
    R.arm(-1, A.armR.x, A.armR.y);
    // ears: a happy flop when petted/poked, droop when sad, perk when surprised
    A.earWiggle *= Math.exp(-2.5 * dt);
    const flop = Math.sin(t / 55) * 0.35 * A.earWiggle;
    const base = M.kind === 'sad' ? 0.35 : t < A.wideUntil || A.earPerk ? -0.2 : A.sleep * 0.2;
    R.ear(1, base + flop, 0); R.ear(-1, base - flop, 0);
    // little happy kicks while hopping
    const kick = t < A.kickUntil ? Math.max(0, Math.sin(t / 70)) * 0.35 : 0;
    R.leg(1, kick); R.leg(-1, t < A.kickUntil ? Math.max(0, -Math.sin(t / 70)) * 0.35 : 0);
    if (bear.face) {
      bear.face.setMouth(faceState(t));
      bear.face.update(t, dt, faceS);
    }
  } else {
    U.uHead.value.copy(A.head);
    bear.pivot.rotation.set(A.head.x, A.head.y, A.head.z);
    U.uArmL.value.copy(A.armL);
    U.uArmR.value.copy(A.armR);
    let eT = A.eyeT;
    if (!A.petting && !A.hugging && t > A.wiggleUntil) eT = M.kind === 'sad' ? 0.55 : M.kind === 'mad' ? 0.6 : 1;
    if (held || A.sleeping) eT = 0.12;
    if (t < A.wideUntil) eT = 1.35;
    if (t > A.blinkAt) { if (t > A.blinkAt + 130) A.blinkAt = t + rnd(2500, 5500); else eT = 0.08; }
    A.eye = lerp(A.eye, eT, 1 - Math.exp(-22 * dt));
    U.uEye.value = A.eye;
  }

  // dent recovers like soft stuffing
  A.dentW *= Math.exp(-6 * dt);
  U.uDent.value.set(A.dentP.x, A.dentP.y, A.dentP.z, A.dentW);
  if (t > A.wiggleUntil) A.wiggle *= Math.exp(-5 * dt);
  U.uWiggle.value = A.wiggle;

  // hug: squeeze, glow, hearts, heartbeat, camera comes closer
  A.hug = lerp(A.hug, A.hugging ? 1 : A.hisHug ? 0.7 : 0, 1 - Math.exp(-(held ? 4 : 6) * dt));
  U.uGlow.value = A.hug * (A.together ? 1.5 : 1);
  if (held) {
    if (t > A.hugBeat) { A.hugBeat = t + 900; sfx.heartbeat(); vibrate(15); squish(0.35); }
    A.hugHeart -= dt;
    if (A.hugHeart <= 0) {
      A.hugHeart = (LOW ? 0.25 : 0.15) * (A.together ? 0.5 : 1);
      fx.emit({ pos: chest(), count: 1, idx: [S.heart, S.heartHot, S.heart], speed: 0.6, up: 1.2, gravity: 0.35, size: 0.15, life: 1.6, sway: 0.3, vz: 0.3 });
    }
  }

  // body: breathing + spring squash + hop
  A.squashV += (-A.squash * 90 - A.squashV * 9) * dt;
  A.squash += A.squashV * dt;
  A.hopV -= 9.8 * dt;
  A.hopY = Math.max(0, A.hopY + A.hopV * dt);
  if (A.hopY === 0 && A.hopV < 0) { if (A.hopV < -1) squish(-A.hopV * 0.12); A.hopV = 0; }
  const br = Math.sin(t / (A.sleeping ? 1150 : M.kind === 'sad' ? 900 : 520)) * (A.sleeping ? 0.022 : M.kind === 'mad' ? 0.02 : 0.012);
  const sq = A.squash * 0.06 + A.hug * 0.05;
  bearBody.scale.set(1 + sq - br * 0.5, 1 - sq + br, 1 + sq - br * 0.5);
  bearBody.position.y = 0.05 + A.hopY;
  bearBody.position.x = M.kind === 'mad' ? Math.sin(t / 60) * 0.004 : 0;

  // camera
  A.lift = lerp(A.lift, A.liftT, 1 - Math.exp(-6 * dt));
  const tf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), hat = bear.wear.tall;
  let dist = Math.max(baseDist, (1.06 + hat) / tf), mid = 0.84;
  if (A.lift > 0.001) {
    // fit cushion-to-hat between the pills and the sheet
    const free = Math.max(160, Hh - A.sheet - 150), size = 2.05 + hat;
    const d = Math.max(baseDist, (size * Hh) / (free * 2 * tf));
    const m = (1.72 + hat) / 2 - ((Hh / 2 - (140 + free / 2)) * 2 * tf * d) / Hh;
    dist = lerp(dist, d, A.lift); mid = lerp(mid, m, A.lift);
  }
  dist *= 1 - 0.3 * A.hug;
  camera.position.set(0, mid + 0.41 + 0.02 * A.hug, dist);
  camera.lookAt(0, mid + 0.08 * A.hug, 0);

  idle(t);
  moodFx(t);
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

// Quality governor: every second, look at real frame times. Slow -> fewer pixels; fast again -> back up.
function governor(t, rawDt) {
  if (t < gov.t0 || document.hidden || rawDt > 0.25) return;
  gov.n++; gov.sum += rawDt;
  if (t - gov.t0 < 1000) return;
  const avg = gov.sum / gov.n;
  gov.t0 = t; gov.n = 0; gov.sum = 0;
  if (avg > 0.022 && quality > 0.55) { quality = Math.max(0.55, quality * 0.85); gov.fast = 0; fit(); }
  else if (avg < 0.0135 && quality < 1) { if (++gov.fast >= 4) { quality = Math.min(1, quality * 1.12); gov.fast = 0; fit(); } }
  else gov.fast = 0;
}

// ---------------- public API for the UI ----------------
const teddy = {
  say,
  burst: (n = 16) => burst(chest(), n),
  chestScreen: () => toScreen(chest()),
  surprised() {
    A.wideUntil = now() + 1600; hop(1); armsUp(1.2); sfx.wow();
    A.earWiggle = 0.6;
    fx.emit({ pos: headTop(), count: 1, idx: S.bang, speed: 0.2, up: 1, gravity: 0.2, size: 0.32, life: 1.2, spin: 0 });
    burst(chest(), 14, [S.heart, S.sparkle, S.twinkle]);
    U.uGlow.value = 0.6;
    vibrate([15, 30, 15]);
  },
  happy() { hop(0.6); laugh(800); burst(chest(), 10); },
  wake,
  wave: () => wave(2),
  mood: () => M.kind,
  setMood(kind, need) {
    if (kind === M.kind) return;
    if (kind === 'happy') return forgive();
    setMood(kind, need);
    say(pick(kind), 3200);
    if (kind === 'sad') sfx.sad(); else sfx.hmph();
  },
  // ---- from him, live ----
  here(on) { live.here = on; if (on && A.hugging) tellHug(true); },
  // he holds the hug button on his page
  heldHug(on, ms = 0) {
    if (on) { wake(true); if (!A.hisHug) { sfx.hugStart(); vibrate(25); A.hugBeat = now() + 500; } A.hisHug = true; A.hisHugUntil = ms ? now() + ms : 0; return; }
    if (!A.hisHug) return;
    A.hisHug = false;
    hop(0.6); burst(chest(), LOW ? 10 : 16, [S.heart, S.heartHot, S.sparkle]);
  },
  together(on) {
    A.together = on;
    if (!on) return;
    say(pick('together'), 3600);
    sfx.love(); vibrate([30, 60, 30, 60, 30]);
    this.rain('hearts', 3);
  },
  kissed() {
    wake(true);
    sfx.kiss(); vibrate([12, 40, 12]);
    A.earWiggle = 1; laugh(1400); hop(0.5);
    burst(bearPoint([0, bear.cfg.neck[1] + 0.35, 0.6]), LOW ? 10 : 18, [S.heartHot, S.heart, S.sparkle], { speed: 1.1 });
  },
  // ---- voice notes ----
  talk(level) { if (A.talk < 0) wake(true); A.talk = level; lastTouch = now(); if (level > 0.5 && Math.random() < 0.05) fx.emit({ pos: headTop(), count: 1, idx: [S.note, S.heart], speed: 0.4, up: 1, gravity: 0.3, size: 0.14, life: 1.4 }); },
  quiet() { A.talk = -1; },
  listen(on) { A.earPerk = on ? 1 : 0; if (on) { wake(true); A.headT.z = 0.14; } },
  // ---- dressing up ----
  dress(o, fun) {
    outfit = o;
    bear.wear.set(o);
    if (!fun) return;
    wake(true); squish(0.8); hop(0.4); sfx.dress();
    fx.emit({ pos: headTop(), count: LOW ? 6 : 10, idx: [S.sparkle, S.twinkle, S.star], speed: 1.2, size: 0.13, life: 0.9 });
  },
  lift(px) { A.liftT = px ? 1 : 0; if (px) { A.sheet = px; A.rotVel = 0; } },
  // ---- bedtime ----
  isNight: () => part === 'night',
  lullaby() {
    if (lullabyOn()) { stopLullaby(); return false; }
    if (M.kind !== 'happy') return false;
    playLullaby(2);
    say(pick('lullaby'), 2400);
    setTimeout(fallAsleep, 2600);
    return true;
  },
  rain(effect = 'hearts', seconds = 3.5) {
    const idx = { hearts: [S.heart, S.heartHot], petals: [S.petal, S.flower], stars: [S.star, S.sparkle, S.twinkle], confetti: [S.confetti] }[effect] || [S.heart];
    const colors = effect === 'confetti' ? ['#ff6fa8', '#ffd25e', '#7fd6ff', '#b58cff', '#7ee0b0', '#ff9a6b'] : null;
    const end = now() + seconds * 1000;
    const p = new THREE.Vector3();
    const tick = () => {
      const d = 2.2; // a plane between camera and teddy
      const tf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      const hh = (camera.position.z - d) * tf, hw = hh * camera.aspect;
      for (let i = 0; i < (LOW ? 2 : 4); i++) {
        fx.emit({
          pos: p.set(rnd(-hw, hw), camera.position.y + hh + 0.1, d), count: 1, idx, colors,
          speed: 0.15, up: 0, vy: -rnd(0.5, 0.9), gravity: -0.25, drag: 0.2, size: rnd(0.09, 0.16), life: 4.5, sway: 0.4, spin: 3, jitter: 0,
        });
      }
      if (now() < end) setTimeout(tick, 100);
    };
    tick();
  },
  boom() {
    sfx.boom();
    vibrate([40, 30, 60]);
    hop(1.2); armsUp(2); laugh(2500);
    burst(chest(), LOW ? 26 : 44, [S.heart, S.heartHot, S.sparkle, S.star, S.flower], { speed: 2.4, size: 0.2, life: 1.8 });
  },
  addGift(g) { addGiftSprite(g, true); },
  isLow: LOW,
};

// gifts sit around the cushion
const giftSlots = [[-0.72, 0.62], [0.72, 0.62], [-0.88, 0.1], [0.88, 0.1], [-0.5, 0.86], [0.5, 0.86], [-0.7, -0.45], [0.7, -0.45]];
function addGiftSprite(g, fresh) {
  if (g.startsWith('wear-')) return; // clothes live in the wardrobe, not on the cushion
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
  giftShelf.add(sp);
  if (fresh) {
    const t0 = now();
    const grow = () => { const k = Math.min(1, (now() - t0) / 500); sp.scale.setScalar(0.3 * (1 + Math.sin(k * Math.PI) * 0.4) * k); if (k < 1) requestAnimationFrame(grow); };
    grow();
  }
}

async function makeRealBear(info) {
  const model = await loadModelBear(info, { low: LOW });
  model.rig = new Rig(model);
  model.face = new Face(model, info, { low: LOW });
  model.colliders = buildColliders(model);
  // compile shaders now, off the first interaction
  renderer.compile(model.root, camera);
  return model;
}

// ---------------- boot ----------------
async function boot() {
  fit();
  const fontReady = document.fonts?.load ? Promise.race([document.fonts.load('900 40px Nunito'), new Promise((r) => setTimeout(r, 1200))]) : null;
  let state = null;
  try { state = await get(`/api/state?tz=${encodeURIComponent(tz())}`); } catch (e) { console.error(e); }
  setLang(state?.settings || { lang: 'en' });
  M.role = state?.role || 'her';
  outfit = state?.outfit || {};
  await fontReady;

  // the real toy if there is one (the heart loader stays up while it downloads),
  // the procedural teddy if there isn't or it takes too long
  let real = null;
  if (state?.model?.url) {
    const loading = makeRealBear(state.model).catch((e) => { console.warn('model', e); return null; });
    real = await Promise.race([loading, new Promise((r) => setTimeout(() => r(null), 9000))]);
    if (!real) loading.then((b) => b && setBear(b));
  }
  setBear(real || buildProceduralBear(LOW ? 0.75 : 1, LOW));
  requestAnimationFrame(frame);

  const m = state?.mood || { kind: 'happy', need: 0 };
  setMood(m.kind, m.need);
  for (const l of state?.letters || []) if (l.kind === 'gift') addGiftSprite(l.gift, false);

  setTimeout(() => {
    if (m.first) { say(pick('first'), 3200); setTimeout(() => say(pick('first'), 3200), 3400); }
    else if (m.kind === 'sad') { say(pick('sad'), 3500); sfx.sad(); }
    else if (m.kind === 'mad') { say(pick('mad'), 3500); }
    else if (m.kind === 'pouty') { say(pick('pouty'), 3200); }
    else { say(pick({ morning: 'greetMorning', night: 'greetNight' }[part] || 'greet')); wave(2.2); A.earWiggle = 0.5; }
  }, 900);

  initUI(teddy, state || {});
}
if (location.hash === '#debug') {
  window.__fg = {
    A, M, U, pointers, renderer, tick, fx, teddy, fallAsleep, setTime(p) { forcedPart = p; daylight(); }, get bear() { return bear; }, get quality() { return quality; },
    spot: (name) => toScreen(bearPoint({ head: [0.12, 1.45, 0.35], belly: [0, 0.42, 0.42], chest: [0, 0.62, 0.42] }[name])),
  };
}
boot();
