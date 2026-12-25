import { get, post, postBlob } from './api.js';
import { FEEL_EMOJI, GIFT_EMOJI, giftName, whenLabel } from './i18n.js';
import { connect } from './live.js';
import { shrink } from './photo.js';
import { disablePush, enablePush, initPush, pushState } from './push.js';
import { sfx, unlock } from './sfx.js';
import { canRecord, clock, play, record } from './voice.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const MOOD = { happy: ['😊', 'happy'], pouty: ['😗', 'pouty'], sad: ['🥺', 'sad'], mad: ['😤', 'mad'] };
const NOTES = {
  letter: 'stays in her letters box. her phone gets a notification, never the words themselves.',
  voice: 'teddy says it out loud with your voice, and his mouth moves along.',
  gift: 'drops from the sky as a gift box. clothes (second row) go into teddy\'s wardrobe.',
  openwhen: 'a sealed envelope she keeps for the right moment.',
  secret: 'one-time: it explodes into lovely things, then disappears forever after she reads it. photo too.',
};
const WHEN = ['missme', 'sad', 'cantsleep', 'happy', 'angry', 'lonely'];
const TEXTS = ['herName', 'hisName', 'teddyName', 'lang', 'sinceDate', 'meetDate', 'sadAfterH', 'madAfterH', 'poutyNoPetH', 'madNoPetH', 'missAfterH', 'morningAt', 'nightAt', 'quietFrom', 'quietTo'];
const CHECKS = ['missOn', 'hisHugs', 'hisOpened', 'hisCheckin', 'hisVisits'];

let kind = 'letter', gift = 'tulip', effect = 'hearts', when = 'missme', data = null, photo = null, take = null, rec = null;
const here = { on: false, hugging: false };

function ago(ts) {
  if (!ts) return 'never';
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${many(s / 86400, 'day')} ago`;
}
const many = (n, word) => `${Math.round(n)} ${word}${Math.round(n) === 1 ? '' : 's'}`;
const fmt = (ts) => new Date(ts).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function toast(t) { const x = $('#toast'); x.textContent = t; x.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => x.classList.remove('on'), 2600); }

// one voice note at a time
let playing = null;
function voiceButton(id, dur) {
  const b = el('button', 'vplay', `▶ ${clock(dur || 0)}`);
  b.onclick = async () => {
    const mine = playing?.b === b;
    playing?.p.stop();
    if (mine) return;
    try {
      const p = await play(`/api/media/${id}`, (k) => { b.style.setProperty('--k', `${k * 100}%`); });
      playing = { b, p }; b.textContent = `⏹ ${clock(dur || 0)}`;
      await p.done;
    } catch { toast('could not play it'); }
    if (playing?.b === b) playing = null;
    b.textContent = `▶ ${clock(dur || 0)}`; b.style.setProperty('--k', '0%');
  };
  return b;
}

let painted = '';
function paint() {
  const { mood, stats, settings, fromHer, sent } = data;
  const [emo, word] = MOOD[mood.kind] || MOOD.happy;
  $('#moodChip').textContent = `${emo} ${settings.teddyName || 'Teddy'} is ${word}${mood.kind !== 'happy' ? ` · needs ${mood.need} more cuddles` : ''}`;
  $('#love i').style.width = `${mood.love}%`;
  $('#love').title = `love ${mood.love}%`;

  // her week: how she felt, and how many hugs
  const w = $('#week'); w.textContent = '';
  stats.days.forEach((d, i) => {
    const c = el('div', `wday${d.visit ? '' : ' none'}${i === 6 ? ' today' : ''}`);
    c.title = `${d.day}: ${['visit', 'hug', 'pet', 'tickle'].map((k) => many(d[k], k)).join(', ')}`;
    c.append(el('small', '', new Date(`${d.day}T12:00`).toLocaleDateString(undefined, { weekday: 'short' })), el('i', '', FEEL_EMOJI[d.mood] || (d.visit ? '💗' : '·')), el('small', '', d.hug ? `${Math.round(d.hug)} 🤗` : ' '));
    w.append(c);
  });
  const f = $('#facts'); f.textContent = '';
  const fact = (k, v) => { f.append(el('dt', '', k), el('dd', '', v)); };
  fact('last visit', here.on ? 'right now' : ago(mood.lastVisit));
  fact('last cuddle', ago(mood.lastAffection));
  const td = stats.today;
  fact('today', ['visit', 'pet', 'hug', 'tickle'].map((k) => many(td[k], k)).join(' · '));
  if (data.days.together) fact('together', `day ${data.days.together}`);
  if (data.days.meetIn != null) fact('you meet', data.days.meetIn ? `in ${many(data.days.meetIn, 'day')}` : 'today!!');
  for (const b of $$('#moodRemote button')) b.classList.toggle('on', b.dataset.mood === mood.kind);

  // the lists: only redraw when something changed (a playing voice note would stop)
  const key = JSON.stringify([fromHer, sent]);
  if (key === painted) return;
  painted = key;
  const fh = $('#fromHer'); fh.textContent = '';
  if (!fromHer.length) fh.append(el('p', 'note', 'nothing yet'));
  for (const n of fromHer) {
    const it = el('div', 'item');
    if (n.kind === 'photo') it.append(picture(n.id));
    if (n.kind === 'voice') it.append(voiceButton(n.id, n.dur));
    if (n.text) it.append(el('div', 'txt', n.text));
    it.append(el('small', '', `${{ photo: '📸', voice: '🎙️' }[n.kind] || '💌'} ${fmt(n.ts)}`));
    fh.append(it);
  }

  const se = $('#sent'); se.textContent = '';
  if (!sent.length) se.append(el('p', 'note', 'nothing yet'));
  for (const n of sent) {
    const it = el('div', 'item');
    it.append(el('b', '', { gift: `${GIFT_EMOJI[n.gift] || '🎁'} ${giftName(n.gift || '')}`, secret: '✨ one-time', voice: '🎙️ your voice', openwhen: `📬 open when ${whenLabel(n.label || '')}` }[n.kind] || '💌 letter'));
    if (n.hasFile) it.append(n.kind === 'voice' ? voiceButton(n.id, n.dur) : picture(n.id));
    if (n.text) it.append(el('div', 'txt', n.text));
    if (n.wiped) it.append(el('div', 'txt dim', '(read, gone forever)'));
    const waiting = n.deliver_ts > Date.now() ? `⏰ arrives ${fmt(n.deliver_ts)}` : 'waiting for her';
    it.append(el('small', '', `${fmt(n.ts)} · ${n.opened_ts ? `opened ${ago(n.opened_ts)}` : waiting}`));
    if (!n.opened_ts) {
      const u = el('button', 'tiny', 'unsend');
      u.onclick = async () => { u.disabled = true; try { const r = await post('/api/admin/unsend', { id: n.id }); toast(r.ok ? 'taken back' : 'too late, she opened it'); } catch (e) { toast(e.message); } refresh(); };
      it.append(u);
    }
    se.append(it);
  }
}
function picture(id) {
  const a = el('a'); a.href = `/api/media/${id}`; a.target = '_blank';
  const img = el('img'); img.loading = 'lazy'; img.src = a.href; img.alt = 'photo';
  a.append(img);
  return a;
}

function paintSettings() {
  const s = data.settings;
  for (const k of TEXTS) $(`#${k}`).value = s[k] ?? '';
  for (const k of CHECKS) $(`#${k}`).checked = !!s[k];
  $('#tz').textContent = data.tz;
  $('#herPush').textContent = data.herPush ? `on (${data.herPush} device${data.herPush > 1 ? 's' : ''})` : 'she hasn\'t turned them on yet. teddy offers it by himself after a nice hug, or she can tap the bell.';
  $('#tgNote').textContent = data.telegram ? 'telegram pings: on' : 'telegram pings: off (optional: TG_BOT_TOKEN + TG_CHAT_ID on the server)';
}

async function refresh(first) {
  try {
    data = await get('/api/admin/overview');
    here.on = data.here;
    paint(); paintHere();
    if (first) paintSettings();
  } catch (e) { toast('could not load: ' + e.message); }
}

// ---------- hug, kiss, thinking of you ----------
const hugBtn = $('#hugBtn'), hugWord = hugBtn.querySelector('b');
function paintHere() {
  const p = $('#presence');
  p.classList.toggle('on', here.on);
  p.textContent = here.hugging ? 'she\'s hugging teddy right now!' : here.on ? 'she\'s here right now' : 'she\'s not here';
  $('#touchBox').classList.toggle('beat', here.hugging);
  $('#touchNote').textContent = here.together ? '' : here.hugging ? 'hold the button and hug together' : here.on ? 'she feels it live' : 'she\'ll feel it when she comes';
}
const vibrate = (p) => { try { navigator.vibrate?.(p); } catch {} };
let hugAt = 0, hugTimer = 0;
const hugOn = () => post('/api/hugging', { on: true }).catch(() => {});
hugBtn.addEventListener('pointerdown', (e) => {
  if (hugAt || e.button > 0) return;
  try { hugBtn.setPointerCapture(e.pointerId); } catch {}
  unlock();
  hugAt = Date.now();
  hugBtn.classList.add('on'); hugWord.textContent = 'hugging…';
  sfx.hugStart(); vibrate(25);
  if (here.on) hugOn();
  hugTimer = setInterval(() => { sfx.heartbeat(); vibrate(15); if (here.on && Math.round((Date.now() - hugAt) / 900) % 3 === 0) hugOn(); }, 900);
});
function hugEnd(cancelled) {
  if (!hugAt) return;
  const ms = Date.now() - hugAt; hugAt = 0;
  clearInterval(hugTimer);
  hugBtn.classList.remove('on', 'both'); hugWord.textContent = 'hold to hug';
  if (here.on && ms > 500) { post('/api/hugging', { on: false }).catch(() => {}); sfx.love(); toast('she felt that 🤍'); return; }
  if (here.on) post('/api/hugging', { on: false }).catch(() => {});
  if (!cancelled) touch('hug');
}
hugBtn.addEventListener('pointerup', () => hugEnd(false));
hugBtn.addEventListener('pointercancel', () => hugEnd(true));
hugBtn.addEventListener('contextmenu', (e) => e.preventDefault());
// keyboard and screen readers: a click without a pointer is one hug
hugBtn.addEventListener('click', (e) => { if (e.detail === 0) touch('hug'); });
let lastTouch = 0;
async function touch(k) {
  if (Date.now() - lastTouch < 1500) return;
  lastTouch = Date.now();
  unlock();
  if (k === 'kiss') sfx.kiss(); else sfx.love();
  try {
    const r = await post('/api/touch', { kind: k });
    toast(r.live ? 'she got it, right now 💗' : data?.herPush ? 'on its way to her phone 💗' : 'teddy will give it to her 💗');
  } catch (e) { toast('failed: ' + e.message); }
}
for (const b of $$('[data-touch]')) b.onclick = () => touch(b.dataset.touch);

connect('admin', {
  hello: (d) => { here.on = d.here; here.hugging = d.hug; paintHere(); refresh(); },
  presence: (d) => { here.on = d.on; if (!d.on) here.hugging = false; if (d.on) { sfx.hello(); if (hugAt) hugOn(); } paintHere(); refresh(); },
  hug: (d) => { here.hugging = d.on; paintHere(); if (d.on) { sfx.hugStart(); vibrate([20, 60, 20]); } },
  together: (d) => { here.together = d.on; hugBtn.classList.toggle('both', d.on); if (d.on) { hugWord.textContent = 'together 💞'; sfx.love(); vibrate([30, 60, 30, 60, 30]); } else if (hugAt) hugWord.textContent = 'hugging…'; paintHere(); },
  touch: (d) => { sfx[d.kind === 'kiss' ? 'kiss' : 'love'](); vibrate([30, 60, 30]); toast(d.kind === 'kiss' ? 'she sent you a kiss 💋' : 'she hugged you back 🤗'); },
  refresh: () => { refresh(); },
});

// ---------- composer ----------
const grid = $('#giftGrid');
for (const [k, e] of Object.entries(GIFT_EMOJI).sort((a, b) => a[0].startsWith('wear-') - b[0].startsWith('wear-'))) {
  const b = el('button', k === gift ? 'on' : '', e);
  b.title = giftName(k); b.setAttribute('aria-label', giftName(k));
  if (k.startsWith('wear-')) b.classList.add('wear');
  b.onclick = () => { gift = k; for (const x of grid.children) x.classList.toggle('on', x === b); };
  grid.append(b);
}
const chips = $('#whenChips');
for (const k of [...WHEN, 'own']) {
  const b = el('button', k === when ? 'on' : '', k === 'own' ? '✏️ own words' : whenLabel(k));
  b.onclick = () => { when = k; for (const x of chips.children) x.classList.toggle('on', x === b); $('#whenText').hidden = k !== 'own'; if (k === 'own') $('#whenText').focus(); };
  chips.append(b);
}
function setKind(k) {
  if (k !== 'voice') dropTake();
  kind = k;
  for (const b of $$('#kinds button')) b.classList.toggle('on', b.dataset.kind === k);
  grid.hidden = k !== 'gift'; $('#whenBox').hidden = k !== 'openwhen'; $('#recBox').hidden = k !== 'voice';
  $('#effects').hidden = k !== 'gift' && k !== 'secret';
  $('#photoBtn').hidden = k === 'voice' || !!photo; $('#photoThumb').hidden = $('#photoX').hidden = k === 'voice' || !photo;
  $('#text').rows = k === 'voice' ? 1 : 4;
  $('#text').classList.toggle('one', k === 'voice');
  $('#text').placeholder = { gift: 'a little note (optional)', secret: 'a secret she can read only once…', voice: 'a title (optional)', openwhen: 'what she needs to hear then…' }[k] || 'write something sweet…';
  $('#kindNote').textContent = k === 'voice' && !canRecord() ? 'this browser can\'t record. open the page in Chrome or Safari.' : NOTES[k];
  setEffect(k === 'gift' ? 'confetti' : 'hearts');
}
function setEffect(e) {
  effect = e;
  for (const b of $$('#effects button')) b.classList.toggle('on', b.dataset.effect === e);
}
for (const b of $$('#kinds button')) b.onclick = () => setKind(b.dataset.kind);
for (const b of $$('#effects button')) b.onclick = () => setEffect(b.dataset.effect);

// photo
$('#photoBtn').onclick = () => { $('#file').value = ''; $('#file').click(); };
$('#file').onchange = async () => {
  const f = $('#file').files[0];
  if (!f) return;
  try { setPhoto(await shrink(f)); } catch { toast('that picture did not open'); }
};
function setPhoto(b) {
  if (photo) URL.revokeObjectURL($('#photoThumb').src);
  photo = b;
  if (b) $('#photoThumb').src = URL.createObjectURL(b);
  $('#photoBtn').hidden = !!b; $('#photoThumb').hidden = $('#photoX').hidden = !b;
}
$('#photoX').onclick = () => setPhoto(null);

// voice
const recBtn = $('#recBtn');
let trial = null, recBusy = false;
function dropTake() { rec?.stop(); rec = null; take = null; trial?.stop(); paintRec(); }
function paintRec() {
  recBtn.classList.toggle('on', !!rec); recBtn.textContent = rec ? '⏹' : take ? '↺' : '🎙️';
  recBtn.style.setProperty('--l', 0);
  $('#recTime').textContent = clock(take?.dur || 0);
  $('#recHint').textContent = rec ? 'tap to finish' : take ? 'ready. tap ↺ to redo' : 'tap to record';
  $('#recPlay').hidden = !take; $('#recPlay').textContent = trial ? '⏹ stop' : '▶ listen';
}
async function recStop() {
  if (!rec) return;
  const r = rec; rec = null;
  const got = await r.stop();
  if (got.dur > 0.6) take = got;
  paintRec();
}
recBtn.onclick = async () => {
  if (rec) return recStop();
  if (recBusy) return;
  dropTake(); recBusy = true;
  try { rec = await record((s, l) => { $('#recTime').textContent = clock(s); recBtn.style.setProperty('--l', l); }, recStop); } catch { toast('allow the microphone first'); }
  recBusy = false;
  paintRec();
};
$('#recPlay').onclick = async () => {
  if (trial) return trial.stop();
  try { trial = await play(take.blob, () => {}); paintRec(); await trial.done; } catch { toast('could not play it'); }
  trial = null; paintRec();
};
setKind('letter');

// later
$('#later').onchange = () => {
  const on = $('#later').checked, w = $('#when');
  w.hidden = !on;
  if (on && !w.value) { const d = new Date(Date.now() + 3600e3); d.setMinutes(0, 0, 0); w.value = new Date(d - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 16); }
};

$('#send').onclick = async () => {
  const text = $('#text').value.trim(), withPhoto = photo && kind !== 'voice';
  if (['letter', 'secret', 'openwhen'].includes(kind) && !text && !withPhoto) return toast('write something first');
  if (kind === 'voice' && !take) return toast('record something first');
  const label = kind === 'openwhen' ? (when === 'own' ? $('#whenText').value.trim() : when) : null;
  if (kind === 'openwhen' && !label) return toast('open when what?');
  const deliverTs = $('#later').checked ? new Date($('#when').value).getTime() : null;
  if ($('#later').checked && !(deliverTs > Date.now())) return toast('pick a time in the future');
  $('#send').disabled = true;
  try {
    const blob = kind === 'voice' ? take.blob : withPhoto ? photo : null;
    const file = blob ? (await postBlob('/api/admin/media', blob)).file : null;
    await post('/api/admin/send', { kind, text, gift, effect, label, file, deliverTs, dur: take?.dur });
    $('#text').value = ''; $('#whenText').value = '';
    setPhoto(null); dropTake();
    $('#later').checked = false; $('#when').hidden = true; $('#when').value = '';
    setKind(kind);
    toast(deliverTs ? `will arrive ${fmt(deliverTs)} ⏰` : kind === 'openwhen' ? 'the envelope is in her box 📬' : here.on ? 'it just dropped on her screen 💗' : 'sent 💗');
    refresh();
  } catch (e) { toast('failed: ' + e.message); }
  $('#send').disabled = false;
};

for (const b of $$('#moodRemote button')) {
  b.onclick = async () => { try { const r = await post('/api/admin/mood', { kind: b.dataset.mood }); data.mood = r.mood; paint(); toast(`teddy is ${b.dataset.mood} now`); } catch (e) { toast('failed: ' + e.message); } };
}

$('#save').onclick = async () => {
  const body = {};
  for (const k of TEXTS) body[k] = $(`#${k}`).value;
  for (const k of CHECKS) body[k] = $(`#${k}`).checked;
  try { data.settings = (await post('/api/admin/settings', body)).settings; await refresh(true); toast('saved'); } catch (e) { toast('failed: ' + e.message); }
};

// ---------- notifications on this device ----------
async function paintBell(s) {
  s ||= await pushState();
  $('#bellBox').hidden = s === 'on';
  $('#bellHead').textContent = '🔔 hear her right away';
  $('#bellText').textContent = {
    off: 'get a notification the moment she writes, sends a photo or needs a hug.',
    denied: 'notifications are blocked for this page. click the icon next to the address and allow them.',
    install: 'on iPhone: tap Share, then "Add to Home Screen", and open it from there.',
    none: 'this browser can\'t do it. open the page in Chrome or Safari.',
  }[s] || '';
  $('#bellGo').hidden = s !== 'off'; $('#bellGo').disabled = false;
  $('#pushTest').hidden = $('#pushOff').hidden = s !== 'on';
}
$('#bellGo').onclick = async () => {
  $('#bellGo').disabled = true;
  try { const s = await enablePush(); await paintBell(s); if (s === 'on') toast('it\'s on 💗'); } catch (e) { console.warn(e); await paintBell(); toast('it didn\'t work: ' + e.message); }
};
$('#pushTest').onclick = async () => { try { await enablePush(); toast('sent. it only shows when this page is not in front'); } catch (e) { toast(e.message); } };
$('#pushOff').onclick = async () => { await disablePush().catch(() => {}); paintBell(); };
initPush().then(() => paintBell());

refresh(true);
setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 30000);
