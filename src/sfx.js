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
  forgive: () => { [392, 494, 587, 784, 988].forEach((f, i) => tone({ f0: f, t: 0.5, vol: 0.08, delay: i * 0.09 })); },
};
