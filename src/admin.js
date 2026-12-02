import { get, post } from './api.js';
import { GIFT_EMOJI } from './i18n.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const MOOD = { happy: ['😊', 'happy'], pouty: ['😗', 'pouty'], sad: ['🥺', 'sad'], mad: ['😤', 'mad'] };
const NOTES = {
  letter: 'stays in her letters box. she gets it the next time she opens the page.',
  gift: "drops from the sky as a gift box. after she opens it, it sits next to teddy. a note is optional.",
  secret: 'one-time: it explodes into lovely things, then disappears forever after she reads it.',
};

let kind = 'letter', gift = 'tulip', effect = 'hearts', data = null;

function ago(ts) {
  if (!ts) return 'never';
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
}
const when = (ts) => new Date(ts).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function toast(t) { const x = $('#toast'); x.textContent = t; x.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => x.classList.remove('on'), 2200); }

function paint() {
  const { mood, stats, settings, fromHer, sent } = data;
  const [emo, word] = MOOD[mood.kind] || MOOD.happy;
  $('#moodChip').textContent = `${emo} ${settings.teddyName || 'Teddy'} is ${word}${mood.kind !== 'happy' ? ` · needs ${mood.need} more cuddles` : ''}`;
  $('#love i').style.width = `${mood.love}%`;
  $('#love').title = `love ${mood.love}%`;
  const f = $('#facts'); f.textContent = '';
  const fact = (k, v) => { f.append(el('dt', '', k), el('dd', '', v)); };
  fact('last visit', ago(mood.lastVisit));
  fact('last cuddle', ago(mood.lastAffection));
  const td = stats.today || {};
  fact('today', `${td.visit || 0} visits · ${td.pet || 0} pets · ${td.hug || 0} hugs · ${td.tickle || 0} tickles`);
  fact('this week', `${stats.daysVisitedThisWeek || 0}/7 days · ${(stats.week || {}).hug || 0} hugs`);
  for (const b of document.querySelectorAll('#moodRemote button')) b.classList.toggle('on', b.dataset.mood === mood.kind);

  const fh = $('#fromHer'); fh.textContent = '';
  if (!fromHer.length) fh.append(el('p', 'note', 'nothing yet'));
  for (const n of fromHer) {
    const it = el('div', 'item');
    if (n.kind === 'photo') {
      const a = el('a'); a.href = `/api/admin/photo/${n.id}`; a.target = '_blank';
      const img = el('img'); img.loading = 'lazy'; img.src = `/api/admin/photo/${n.id}`; img.alt = 'photo';
      a.append(img); it.append(a);
    }
    if (n.text) it.append(el('div', 'txt', n.text));
    it.append(el('small', '', `${n.kind === 'photo' ? '📸' : '💌'} ${when(n.ts)}`));
    fh.append(it);
  }

  const se = $('#sent'); se.textContent = '';
  if (!sent.length) se.append(el('p', 'note', 'nothing yet'));
  for (const n of sent) {
    const it = el('div', 'item');
    const head = n.kind === 'gift' ? `${GIFT_EMOJI[n.gift] || '🎁'} gift` : n.kind === 'secret' ? '✨ one-time' : '💌 letter';
    it.append(el('b', '', head));
    if (n.text) it.append(el('div', 'txt', n.text));
    if (n.wiped) it.append(el('div', 'txt dim', '(read — gone forever)'));
    const st = n.opened_ts ? `opened ${ago(n.opened_ts)}` : 'waiting for her';
    const foot = el('small', '', `${when(n.ts)} · ${st}`);
    it.append(foot);
    if (!n.opened_ts) {
      const u = el('button', 'tiny', 'unsend');
      u.onclick = async () => { await post('/api/admin/unsend', { id: n.id }); refresh(); };
      it.append(u);
    }
    se.append(it);
  }
}

function paintSettings() {
  const s = data.settings;
  for (const k of ['herName', 'hisName', 'teddyName', 'lang', 'sadAfterH', 'madAfterH', 'poutyNoPetH', 'madNoPetH']) $(`#${k}`).value = s[k] ?? '';
  $('#tgNote').textContent = data.notify ? 'telegram pings: on' : 'telegram pings: off (set TG_BOT_TOKEN + TG_CHAT_ID on the server)';
}

async function refresh(first) {
  try {
    data = await get('/api/admin/overview');
    paint();
    if (first) paintSettings();
  } catch (e) { toast('could not load: ' + e.message); }
}

// composer
const grid = $('#giftGrid');
for (const [k, e] of Object.entries(GIFT_EMOJI)) {
  const b = el('button', k === gift ? 'on' : '', e);
  b.onclick = () => { gift = k; for (const x of grid.children) x.classList.toggle('on', x === b); };
  grid.append(b);
}
function setKind(k) {
  kind = k;
  for (const b of document.querySelectorAll('#kinds button')) b.classList.toggle('on', b.dataset.kind === k);
  grid.hidden = k !== 'gift';
  $('#effects').hidden = k === 'letter';
  $('#text').placeholder = k === 'gift' ? 'a little note (optional)' : k === 'secret' ? 'a secret she can read only once…' : 'write something sweet…';
  $('#kindNote').textContent = NOTES[k];
  if (k === 'gift' && effect === 'hearts') setEffect('confetti');
}
function setEffect(e) {
  effect = e;
  for (const b of document.querySelectorAll('#effects button')) b.classList.toggle('on', b.dataset.effect === e);
}
for (const b of document.querySelectorAll('#kinds button')) b.onclick = () => setKind(b.dataset.kind);
for (const b of document.querySelectorAll('#effects button')) b.onclick = () => setEffect(b.dataset.effect);
setKind('letter');

$('#send').onclick = async () => {
  const text = $('#text').value.trim();
  if (kind !== 'gift' && !text) return toast('write something first');
  $('#send').disabled = true;
  try {
    await post('/api/admin/send', { kind, text, gift, effect });
    $('#text').value = '';
    toast('sent 💗 it will drop on her screen');
    refresh();
  } catch (e) { toast('failed: ' + e.message); }
  $('#send').disabled = false;
};

for (const b of document.querySelectorAll('#moodRemote button')) {
  b.onclick = async () => { const r = await post('/api/admin/mood', { kind: b.dataset.mood }); data.mood = r.mood; paint(); toast(`teddy is ${b.dataset.mood} now`); };
}

$('#save').onclick = async () => {
  const body = {};
  for (const k of ['herName', 'hisName', 'teddyName', 'lang', 'sadAfterH', 'madAfterH', 'poutyNoPetH', 'madNoPetH']) body[k] = $(`#${k}`).value;
  try { const r = await post('/api/admin/settings', body); data.settings = r.settings; paintSettings(); paint(); toast('saved'); } catch (e) { toast('failed: ' + e.message); }
};

refresh(true);
setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 20000);
