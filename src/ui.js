// Everything on her page that isn't the 3D teddy: the two buttons, sheets, letters, gift drops.
import { sfx, isMuted, setMuted, unlock } from './sfx.js';
import { t, pick, giftName, GIFT_EMOJI } from './i18n.js';
import { get, post, postBlob } from './api.js';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function initUI(teddy, state) {
  const letters = [...(state.letters || [])];
  const seen = new Set();

  // ---- title, preview badge, sound ----
  $('#title').textContent = t('title');
  if (state.role === 'admin') document.body.classList.add('preview');
  const mute = $('#mute');
  const paintMute = () => { mute.classList.toggle('off', isMuted()); mute.setAttribute('aria-label', isMuted() ? 'sound off' : 'sound on'); };
  paintMute();
  mute.onclick = () => { unlock(); setMuted(!isMuted()); paintMute(); if (!isMuted()) sfx.pop(); };

  // ---- first-visit hint ----
  const seenHint = Number(localStorage.getItem('fg_hint') || 0);
  if (seenHint < 4) {
    localStorage.setItem('fg_hint', String(seenHint + 1));
    const hint = $('#hint');
    hint.textContent = t('hint');
    setTimeout(() => hint.classList.add('show'), 1800);
    const hide = () => hint.classList.remove('show');
    setTimeout(hide, 11000);
    $('#scene').addEventListener('pointerdown', () => setTimeout(hide, 1500), { once: true });
  }

  // ---- sheets ----
  const scrim = $('#scrim');
  let openSheet = null;
  function show(sheet) {
    unlock();
    if (openSheet) hide();
    openSheet = sheet;
    scrim.hidden = false; sheet.hidden = false;
    requestAnimationFrame(() => { scrim.classList.add('on'); sheet.classList.add('on'); });
    sfx.pop();
  }
  function hide() {
    if (!openSheet) return;
    const s = openSheet; openSheet = null;
    s.classList.remove('on'); scrim.classList.remove('on');
    setTimeout(() => { if (openSheet !== s) s.hidden = true; if (!openSheet) scrim.hidden = true; }, 260);
  }
  scrim.onclick = hide;
  for (const b of document.querySelectorAll('[data-close]')) b.onclick = hide;

  // ---- write a message ----
  const wSheet = $('#sheetWrite'), wText = $('#writeText'), wSend = $('#writeSend');
  $('#writeTitle').textContent = t('writeTitle');
  wText.placeholder = t('writePh');
  wSend.textContent = t('send');
  $('#btnWrite').onclick = () => { show(wSheet); setTimeout(() => wText.focus(), 280); };
  wText.oninput = () => { wSend.disabled = !wText.value.trim(); };
  wSend.disabled = true;
  wSend.onclick = async () => {
    const text = wText.value.trim();
    if (!text) return;
    wSend.disabled = true;
    try {
      await post('/api/message', { text });
      const from = wSend.getBoundingClientRect();
      hide();
      wText.value = '';
      sfx.send();
      fly('💌', from, { x: window.innerWidth / 2, y: -80 }, 900);
      await wait(500);
      teddy.happy();
      teddy.say(pick('sent'));
    } catch { teddy.say(t('err')); wSend.disabled = false; }
  };

  // ---- send a photo ----
  const file = $('#file'), pSheet = $('#sheetPhoto'), pImg = $('#photoPreview'), pCap = $('#photoCaption'), pSend = $('#photoSend');
  $('#photoTitle').textContent = t('photoTitle');
  pCap.placeholder = t('captionPh');
  pSend.textContent = t('sendPhoto');
  let photoBlob = null;
  $('#btnPhoto').onclick = () => { unlock(); file.value = ''; file.click(); };
  file.onchange = async () => {
    const f = file.files && file.files[0];
    if (!f) return;
    try {
      photoBlob = await shrink(f);
      if (pImg.src) URL.revokeObjectURL(pImg.src);
      pImg.src = URL.createObjectURL(photoBlob);
      pCap.value = '';
      pSend.disabled = false;
      show(pSheet);
    } catch { teddy.say(t('err')); }
  };
  pSend.onclick = async () => {
    if (!photoBlob) return;
    pSend.disabled = true;
    try {
      await postBlob('/api/photo', photoBlob, { 'X-Caption': encodeURIComponent(pCap.value.trim()) });
      const from = pImg.getBoundingClientRect();
      const src = pImg.src;
      hide();
      flyPhoto(src, from, teddy.chestScreen());
      await wait(750);
      teddy.surprised();
      teddy.say(pick('photoSay'), 2200);
      setTimeout(() => teddy.say(pick('photoSay'), 2400), 2300);
      photoBlob = null;
    } catch { teddy.say(t('err')); pSend.disabled = false; }
  };

  // ---- letters drawer ----
  const lBtn = $('#btnLetters'), lSheet = $('#sheetLetters'), lList = $('#lettersList');
  $('#lettersTitle').textContent = t('letters');
  function paintLetters() {
    lBtn.hidden = letters.length === 0;
    lList.textContent = '';
    if (!letters.length) { lList.append(el('p', 'empty', t('noLetters'))); return; }
    for (const n of letters) {
      const row = el('button', 'lrow');
      row.append(el('span', 'lic', n.kind === 'gift' ? (GIFT_EMOJI[n.gift] || '🎁') : '💌'));
      const body = el('span', 'lbody');
      body.append(el('b', '', n.kind === 'gift' ? giftName(n.gift) : (n.text || '').split('\n')[0].slice(0, 60)));
      body.append(el('small', '', fmtDate(n.ts)));
      row.append(body);
      row.onclick = () => { hide(); setTimeout(() => openCard(n, true), 280); };
      lList.append(row);
    }
  }
  lBtn.onclick = () => show(lSheet);
  paintLetters();

  // ---- things he sent: they drop from the sky ----
  const drops = $('#drops');
  const queue = [];
  function addDrop(n) {
    if (seen.has(n.id)) return;
    seen.add(n.id);
    queue.push(n);
    layDrops();
  }
  function layDrops() {
    const live = [...drops.children];
    while (live.length < 4 && queue.length) {
      const n = queue.shift();
      const b = el('button', `drop drop-${n.kind}`);
      b.append(el('span', 'drop-emoji', n.kind === 'gift' ? '🎁' : n.kind === 'secret' ? '💗' : '💌'));
      if (n.kind === 'secret') b.append(el('span', 'drop-ring'));
      b.style.setProperty('--delay', `${live.length * 0.35}s`);
      b.onclick = () => { b.remove(); unlock(); openFromDrop(n); layDrops(); };
      drops.append(b);
      live.push(b);
      setTimeout(() => sfx.drop(), 300 + live.length * 350);
    }
    [...drops.children].forEach((d, i, all) => d.style.setProperty('--x', `${(i - (all.length - 1) / 2) * 74}px`));
  }
  async function openFromDrop(n) {
    if (n.kind === 'letter') teddy.say(pick('letterSay'));
    if (n.kind === 'gift') teddy.say(pick('giftSay'));
    if (n.kind !== 'secret') {
      post('/api/open', { id: n.id }).catch(() => {});
      letters.unshift({ ...n, opened: Date.now() });
      paintLetters();
    }
    openCard(n, false);
  }

  // ---- the card (letter / gift / one-time note) ----
  const card = $('#card');
  function openCard(n, reread) {
    card.textContent = '';
    const box = el('div', `card card-${n.kind}`);
    if (n.kind === 'gift') {
      box.append(el('div', 'gift-emoji', GIFT_EMOJI[n.gift] || '🎁'));
      box.append(el('div', 'card-from', t('giftFrom')));
      box.append(el('div', 'gift-name', giftName(n.gift)));
      if (n.text) box.append(el('div', 'card-text', n.text));
      if (!reread) { teddy.addGift(n.gift); sfx.love(); teddy.rain(n.effect || 'confetti', 2.5); teddy.burst(20); }
    } else if (n.kind === 'secret') {
      box.append(el('div', 'card-hint', t('secretHint')));
      const tx = el('div', 'card-text big', '');
      box.append(tx);
      typeIn(tx, n.text || '');
      flash();
      teddy.boom();
      teddy.rain(n.effect || 'hearts', 4.5);
    } else {
      box.append(el('div', 'card-from', t('from')));
      box.append(el('div', 'card-text', n.text || ''));
      if (!reread) { sfx.chime(); teddy.burst(12); }
    }
    box.append(el('div', 'card-date', fmtDate(n.ts)));
    const close = el('button', 'pill', t('close'));
    close.onclick = () => {
      card.classList.remove('on');
      setTimeout(() => { card.hidden = true; card.textContent = ''; }, 250);
      if (n.kind === 'secret') {
        post('/api/open', { id: n.id }).catch(() => {});
        setTimeout(() => teddy.say(t('secretGone'), 2200), 300);
      }
    };
    box.append(close);
    card.append(box);
    card.hidden = false;
    requestAnimationFrame(() => card.classList.add('on'));
  }

  for (const n of state.inbox || []) addDrop(n);

  // check for new things from him while she's here
  const poll = async () => {
    if (document.visibilityState !== 'visible') return;
    try { const r = await get('/api/inbox'); for (const n of r.inbox || []) addDrop(n); } catch {}
  };
  setInterval(poll, 30000);
  document.addEventListener('visibilitychange', poll);
}

// ---------------- helpers ----------------
async function shrink(f) {
  const url = URL.createObjectURL(f);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error('blob'))), 'image/jpeg', 0.86));
  } finally { URL.revokeObjectURL(url); }
}

function fly(emoji, from, to, ms) {
  const f = el('div', 'flyer', emoji);
  document.body.append(f);
  const x0 = from.left + from.width / 2, y0 = from.top;
  f.animate([
    { transform: `translate(${x0}px, ${y0}px) translate(-50%,-50%) scale(1) rotate(0deg)`, opacity: 1 },
    { transform: `translate(${(x0 + to.x) / 2 + 60}px, ${(y0 + to.y) / 2}px) translate(-50%,-50%) scale(1.4) rotate(-12deg)`, opacity: 1, offset: 0.4 },
    { transform: `translate(${to.x}px, ${to.y}px) translate(-50%,-50%) scale(0.6) rotate(10deg)`, opacity: 0 },
  ], { duration: ms, easing: 'cubic-bezier(.3,.7,.4,1)' }).onfinish = () => f.remove();
}
function flyPhoto(src, from, to) {
  const f = el('div', 'polaroid');
  const img = el('img'); img.src = src; img.alt = '';
  f.append(img);
  document.body.append(f);
  const x0 = from.left + from.width / 2, y0 = from.top + from.height / 2;
  f.animate([
    { transform: `translate(${x0}px, ${y0}px) translate(-50%,-50%) scale(1) rotate(0deg)` },
    { transform: `translate(${x0}px, ${y0 - 40}px) translate(-50%,-50%) scale(1.05) rotate(-6deg)`, offset: 0.25 },
    { transform: `translate(${to.x}px, ${to.y}px) translate(-50%,-50%) scale(0.15) rotate(14deg)`, opacity: 0.2 },
  ], { duration: 900, easing: 'cubic-bezier(.5,0,.3,1)' }).onfinish = () => f.remove();
}
function flash() {
  const f = $('#flash');
  f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
}
function typeIn(node, text) {
  const chars = [...text];
  let i = 0;
  const step = () => { node.textContent = chars.slice(0, ++i).join(''); if (i < chars.length) setTimeout(step, chars.length > 120 ? 15 : 35); };
  setTimeout(step, 700);
}
function fmtDate(ts) {
  try { return new Date(ts).toLocaleString(document.documentElement.lang || undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
}
