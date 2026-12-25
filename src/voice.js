// Voice notes: record one, and play one with a live loudness value (that's what moves teddy's mouth).
import { audio } from './sfx.js';

export const MAX_SEC = 60;
export const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
// mp4 first: every phone can play it. webm/opus is what older Chrome and Firefox can write.
const TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];

function meter(node) {
  const an = audio().createAnalyser();
  an.fftSize = 512;
  node.connect(an);
  const d = new Uint8Array(an.fftSize);
  return () => {
    an.getByteTimeDomainData(d);
    let s = 0;
    for (const v of d) s += ((v - 128) / 128) ** 2;
    return Math.min(1, Math.sqrt(s / d.length) * 4.5);
  };
}
function loop(fn) { let on = true; const f = () => { if (on) { fn(); requestAnimationFrame(f); } }; f(); return () => { on = false; }; }

// onTick(seconds, loudness); resolves when it is really recording
export async function record(onTick, onLimit) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const off = () => stream.getTracks().forEach((t) => t.stop());
  try {
    const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 64000 });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const level = meter(audio().createMediaStreamSource(stream));
    const t0 = performance.now();
    rec.start();
    let full = false;
    const end = loop(() => {
      const s = (performance.now() - t0) / 1000;
      onTick(Math.min(MAX_SEC, s), level());
      if (s >= MAX_SEC && !full) { full = true; onLimit(); }
    });
    let done = null;
    return {
      stop: () => (done ||= new Promise((resolve) => {
        const dur = Math.min(MAX_SEC, (performance.now() - t0) / 1000);
        end();
        rec.onstop = () => { off(); resolve({ blob: new Blob(chunks, { type: rec.mimeType || 'audio/webm' }), dur }); };
        rec.stop();
      })),
    };
  } catch (e) { off(); throw e; }
}

// source: a Blob or a URL. onTick(progress 0..1, loudness). Returns { stop, done }.
export async function play(source, onTick) {
  const ctx = audio();
  const buf = source instanceof Blob ? await source.arrayBuffer() : await fetch(source, { credentials: 'same-origin' }).then((r) => { if (!r.ok) throw new Error('gone'); return r.arrayBuffer(); });
  let finish;
  const done = new Promise((r) => { finish = r; });
  let sound = null;
  try { sound = await ctx.decodeAudioData(buf.slice(0)); } catch {}
  let stop, end;
  if (sound) {
    const src = ctx.createBufferSource();
    src.buffer = sound;
    src.connect(ctx.destination);
    const level = meter(src), t0 = ctx.currentTime;
    end = loop(() => onTick(Math.min(1, (ctx.currentTime - t0) / sound.duration), level()));
    src.onended = () => stop();
    src.start();
    stop = () => { end(); src.onended = null; try { src.stop(); } catch {} finish(); };
  } else {
    // this phone can't unpack it for us: let the media player try, and just chatter along
    const url = URL.createObjectURL(new Blob([buf], { type: source.type || 'audio/mp4' }));
    const a = new Audio(url);
    end = loop(() => onTick(a.duration > 0 && Number.isFinite(a.duration) ? a.currentTime / a.duration : 0, a.paused ? 0 : 0.35 + 0.35 * Math.sin(performance.now() / 70)));
    stop = () => { end(); a.pause(); URL.revokeObjectURL(url); finish(); };
    a.onended = stop;
    try { await a.play(); } catch (e) { stop(); throw e; }
  }
  return { stop: () => stop(), done };
}
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
