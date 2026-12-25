// Tiny synthesized sounds — no audio files to download.
let ctx = null, master = null;
let muted = localStorage.getItem('fg_mute') === '1';

export function unlock() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.55;
  master.connect(ctx.destination);
}
export const audio = () => { unlock(); return ctx; };
export const isMuted = () => muted;
export function setMuted(m) {
  muted = m;
  localStorage.setItem('fg_mute', m ? '1' : '0');
  if (master) master.gain.value = m ? 0 : 0.55;
}

function tone({ f0, f1 = f0, t = 0.15, type = 'sine', vol = 0.3, delay = 0, attack = 0.008, vib = 0 }) {
  if (!ctx || muted) return;
  const now = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, now);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + t);
  if (vib) {
    const l = ctx.createOscillator(), lg = ctx.createGain();
    l.frequency.value = 28; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(now); l.stop(now + t + 0.05);
  }
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(vol, now + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, now + t);
  o.connect(g); g.connect(master);
  o.start(now); o.stop(now + t + 0.02);
}
function noise({ t = 0.3, vol = 0.2, f = 800, delay = 0 }) {
  if (!ctx || muted) return;
  const now = ctx.currentTime + delay;
  const len = Math.ceil(ctx.sampleRate * t), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; flt.type = 'lowpass'; flt.frequency.value = f; g.gain.value = vol;
  src.connect(flt); flt.connect(g); g.connect(master); src.start(now);
}
const rnd = (a, b) => a + Math.random() * (b - a);

// Brahms' lullaby on a tiny music box. [note, beats]
const LULLABY = 'E4 .5,E4 .5,G4 1.5,E4 .5,E4 1,G4 2,E4 .5,G4 .5,C5 1,B4 1.5,A4 .5,A4 1,G4 1,D4 .5,E4 .5,F4 1,D4 1,D4 .5,E4 .5,F4 2,D4 .5,F4 .5,B4 .5,A4 .5,G4 1,B4 1,C5 2,C4 .5,C4 .5,C5 2,A4 .5,F4 .5,G4 2,E4 .5,C4 .5,F4 1,G4 1,A4 1,G4 2,C4 .5,C4 .5,C5 2,A4 .5,F4 .5,G4 2,E4 .5,C4 .5,F4 1,E4 1,D4 1,C4 3';
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
let box = null;
export const lullabyOn = () => !!box;
export function stopLullaby() { if (!box) return; clearTimeout(box.timer); box.out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4); box = null; }
export function playLullaby(times = 2, onEnd) {
  stopLullaby();
  unlock();
  if (!ctx) return;
  const out = ctx.createGain(); out.gain.value = 1; out.connect(master);
  const beat = 0.62;
  let at = ctx.currentTime + 0.15;
  const start = at;
  for (let k = 0; k < times; k++) for (const step of LULLABY.split(',')) {
    const [n, b] = step.split(' ');
    const f = 440 * 2 ** ((SEMI[n[0]] + (n[1] - 4) * 12 - 9 + 12) / 12);
    // a plucked tine: the note, and a glassy overtone that dies fast
    for (const [mul, vol, len] of [[1, 0.13, 1.9], [4.02, 0.028, 0.5]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f * mul;
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      o.connect(g); g.connect(out); o.start(at); o.stop(at + len + 0.05);
    }
    at += b * beat;
  }
  box = { out, timer: setTimeout(() => { box = null; onEnd?.(); }, (at - start + 1) * 1000) };
}

export const sfx = {
  pop: () => tone({ f0: rnd(700, 900), f1: 260, t: 0.09, vol: 0.25 }),
  squeak: () => { tone({ f0: rnd(900, 1100), f1: rnd(1500, 1800), t: 0.12, type: 'triangle', vol: 0.18, vib: 40 }); tone({ f0: 1600, f1: 900, t: 0.14, type: 'triangle', vol: 0.12, delay: 0.1, vib: 30 }); },
  giggle: () => { const base = rnd(650, 780); for (let i = 0; i < 6; i++) tone({ f0: base + rnd(-40, 160), f1: base - 120, t: 0.07, type: 'triangle', vol: 0.16, delay: i * 0.075 }); },
  chime: () => { const n = [1319, 1568, 2093]; n.forEach((f, i) => tone({ f0: f, t: 0.35, vol: 0.07, delay: i * 0.06 })); },
  pat: () => tone({ f0: rnd(500, 600), f1: rnd(700, 800), t: 0.12, vol: 0.06, type: 'sine' }),
  purr: () => { tone({ f0: 110, f1: 105, t: 0.9, type: 'sawtooth', vol: 0.025, attack: 0.25, vib: 6 }); },
  hugStart: () => { tone({ f0: 330, f1: 392, t: 0.5, vol: 0.08, attack: 0.1 }); tone({ f0: 494, f1: 587, t: 0.6, vol: 0.05, attack: 0.15, delay: 0.08 }); },
  heartbeat: () => { tone({ f0: 70, f1: 45, t: 0.12, vol: 0.4 }); tone({ f0: 70, f1: 45, t: 0.12, vol: 0.28, delay: 0.18 }); },
  love: () => { [523, 659, 784, 1047].forEach((f, i) => tone({ f0: f, t: 0.45, vol: 0.08, delay: i * 0.08 })); },
  wow: () => { tone({ f0: 400, f1: 1100, t: 0.25, type: 'triangle', vol: 0.15 }); tone({ f0: 1100, f1: 900, t: 0.2, type: 'triangle', vol: 0.1, delay: 0.24 }); },
  sad: () => { [523, 494, 440, 392].forEach((f, i) => tone({ f0: f, f1: f * 0.97, t: 0.4, vol: 0.06, delay: i * 0.22, type: 'triangle' })); },
  hmph: () => { noise({ t: 0.18, vol: 0.12, f: 900 }); tone({ f0: 220, f1: 160, t: 0.18, type: 'square', vol: 0.04 }); },
  send: () => { tone({ f0: 500, f1: 1400, t: 0.3, vol: 0.12 }); tone({ f0: 1800, t: 0.2, vol: 0.05, delay: 0.25 }); },
  drop: () => { tone({ f0: 900, f1: 300, t: 0.25, vol: 0.12, type: 'triangle' }); tone({ f0: 200, f1: 120, t: 0.12, vol: 0.2, delay: 0.25 }); },
  boom: () => { noise({ t: 0.7, vol: 0.35, f: 500 }); tone({ f0: 120, f1: 40, t: 0.6, vol: 0.4 }); [1047, 1319, 1568, 2093, 2637].forEach((f, i) => tone({ f0: f, t: 0.5, vol: 0.06, delay: 0.15 + i * 0.07 })); },
  kiss: () => { noise({ t: 0.07, vol: 0.25, f: 3200 }); tone({ f0: 700, f1: 1900, t: 0.09, vol: 0.14, delay: 0.03 }); [1319, 1760].forEach((f, i) => tone({ f0: f, t: 0.3, vol: 0.05, delay: 0.16 + i * 0.08 })); },
  yawn: () => { tone({ f0: 300, f1: 420, t: 0.45, type: 'triangle', vol: 0.06, attack: 0.15 }); tone({ f0: 420, f1: 210, t: 0.7, type: 'triangle', vol: 0.06, attack: 0.05, delay: 0.42 }); },
  dress: () => { noise({ t: 0.16, vol: 0.12, f: 2400 }); tone({ f0: 880, f1: 1320, t: 0.14, vol: 0.09, delay: 0.08 }); },
  hello: () => { [784, 1175].forEach((f, i) => tone({ f0: f, t: 0.3, vol: 0.07, delay: i * 0.1 })); },
  forgive: () => { [392, 494, 587, 784, 988].forEach((f, i) => tone({ f0: f, t: 0.5, vol: 0.08, delay: i * 0.09 })); },
};
