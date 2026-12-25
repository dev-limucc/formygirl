// Everything on her page that isn't the 3D teddy: buttons, sheets, letters, gift drops, voice notes,
// the wardrobe, and the live line to him.
import { sfx, isMuted, setMuted, unlock } from './sfx.js';
import { t, pick, feel, giftName, whenLabel, GIFT_EMOJI, FEEL_EMOJI } from './i18n.js';
import { get, post, postBlob } from './api.js';
import { SLOT, WEAR_EMOJI } from './wear.js';
import { connect } from './live.js';
import { shrink } from './photo.js';
import { canRecord, clock, play, record } from './voice.js';
import { disablePush, enablePush, initPush, pushState } from './push.js';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text, onclick) => { const b = el('button', cls, text); b.onclick = onclick; return b; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function initUI(teddy, state) {
  const isHer = state.role !== 'admin'; // his cookie on her page = a preview, nothing counts
  const letters = [...(state.letters || [])];
  let sealed = [...(state.sealed || [])];
  const seen = new Set();

  // ---- title, sound ----
  $('#title').textContent = t('title');
  if (!isHer) document.body.classList.add('preview');
  const mute = $('#mute');
  const paintMute = () => { mute.classList.toggle('off', isMuted()); mute.setAttribute('aria-label', isMuted() ? 'sound off' : 'sound on'); };
  paintMute();
  mute.onclick = () => { unlock(); setMuted(!isMuted()); paintMute(); if (!isMuted()) sfx.pop(); };

  // ---- little pills under the title: days together, days until they meet, "he's here" ----
  const pills = $('#pills'), days = state.days || {};
  if (days.together) pills.append(el('span', '', `💗 ${t('day', { n: days.together })}`));
  if (days.meetIn != null) pills.append(el('span', 'meet', `✈️ ${days.meetIn > 1 ? t('meetIn', { n: days.meetIn }) : t(`meet${days.meetIn}`)}`));
  if (days.meetIn === 0) setTimeout(() => { teddy.rain('confetti', 4); teddy.say(t('meet0'), 3500); }, 4000);
  // a long name must not push the title into a second line
  const title = $('#title');
  const fitTitle = () => { title.style.fontSize = ''; for (let px = parseFloat(getComputedStyle(title).fontSize); px > 14 && title.scrollWidth > title.clientWidth; px--) title.style.fontSize = `${px}px`; };
  fitTitle(); addEventListener('resize', fitTitle); document.fonts?.ready.then(fitTitle);
  const herePill = el('span', 'here', t('here'));
  herePill.hidden = true;
  pills.append(herePill);

  // ---- first-visit hint ----
  const hint = $('#hint');
  const seenHint = Number(localStorage.getItem('fg_hint') || 0);
  if (seenHint < 4) {
    localStorage.setItem('fg_hint', String(seenHint + 1));
    hint.textContent = t('hint');
    setTimeout(() => { if (ask.hidden) hint.classList.add('show'); }, 1800);
    setTimeout(hideHint, 11000);
    $('#scene').addEventListener('pointerdown', () => setTimeout(hideHint, 1500), { once: true });
  }
  function hideHint() { hint.classList.remove('show'); }

  // ---- sheets ----
  const ask = $('#ask'), player = $('#player');
  const scrim = $('#scrim');
  let openSheet = null, onHide = null;
  function show(sheet, hidden) {
    unlock();
    if (openSheet) hide();
    document.body.classList.add('sheet-open');
    openSheet = sheet; onHide = hidden || null;
    scrim.hidden = false; sheet.hidden = false;
    paintLow();
    requestAnimationFrame(() => { scrim.classList.add('on'); sheet.classList.add('on'); });
    sfx.pop();
  }
  function hide() {
    if (!openSheet) return;
    const s = openSheet; openSheet = null;
    onHide?.(); onHide = null;
    s.classList.remove('on'); scrim.classList.remove('on');
    document.body.classList.remove('low-open', 'sheet-open'); paintLift();
    setTimeout(() => { if (openSheet !== s) s.hidden = true; if (!openSheet) scrim.hidden = true; }, 260);
  }
  // low sheets leave teddy in sight: no dark veil, and he moves up a bit
  function paintLow() {
    const low = !!openSheet?.classList.contains('low');
    scrim.classList.toggle('clear', low);
    document.body.classList.toggle('low-open', low);
    paintLift();
  }
  // whatever covers the bottom of the screen: he sits above it
  function paintLift() {
    const asking = !ask.hidden && ask.classList.contains('on') && player.hidden;
    teddy.lift(openSheet?.classList.contains('low') ? openSheet.offsetHeight : asking && !openSheet ? innerHeight - ask.offsetTop : 0);
  }
  scrim.onclick = hide;
  for (const b of document.querySelectorAll('[data-close]')) b.onclick = hide;

  // ---- teddy's questions: a small card above the buttons, one at a time ----
  async function question(build) {
    while (!ask.hidden || $('#drops').children.length || openSheet || !$('#card').hidden || !$('#player').hidden) await wait(1200);
    ask.textContent = '';
    build(ask, () => { ask.classList.remove('on'); paintLift(); setTimeout(() => { ask.hidden = true; }, 260); });
    hideHint();
    ask.hidden = false;
    requestAnimationFrame(() => { ask.classList.add('on'); paintLift(); });
  }

  // ---- write a message ----
  const wSheet = $('#sheetWrite'), wText = $('#writeText'), wSend = $('#writeSend');
  $('#writeTitle').textContent = t('writeTitle');
  wText.placeholder = t('writePh');
  wSend.textContent = t('send');
  $('#btnWrite').onclick = () => { setTab('text'); show(wSheet, resetVoice); setTimeout(() => wText.focus(), 280); };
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

  // ---- ...or say it: teddy listens, then carries her voice to him ----
  const mic = $('#mic'), ring = $('#micRing'), micTime = $('#micTime'), micHint = $('#micHint'), vDone = $('#voiceDone'), vSend = $('#voiceSend');
  $('#tabText').textContent = t('textTab'); $('#tabVoice').textContent = t('voiceTab');
  $('#voiceAgain').textContent = `↺ ${t('voiceAgain')}`;
  vSend.textContent = t('voiceSend');
  $('#writeTabs').hidden = !canRecord();
  let rec = null, take = null, playing = null, micBusy = false;
  const setTab = (k) => {
    $('#tabText').classList.toggle('on', k === 'text'); $('#tabVoice').classList.toggle('on', k === 'voice');
    $('#paneText').hidden = k !== 'text'; $('#paneVoice').hidden = k !== 'voice';
    wSheet.classList.toggle('low', k === 'voice');
    if (openSheet) paintLow();
    resetVoice();
  };
  $('#tabText').onclick = () => setTab('text');
  $('#tabVoice').onclick = () => { wText.blur(); setTab('voice'); };
  function resetVoice() {
    rec?.stop(); rec = null; take = null;
    playing?.stop(); playing = null;
    teddy.listen(false);
    paintVoice();
  }
  function paintVoice() {
    mic.classList.toggle('rec', !!rec); mic.hidden = !!take;
    ring.style.transform = '';
    micTime.textContent = clock(take ? take.dur : 0);
    micHint.textContent = take ? '' : t(rec ? 'voiceStop' : 'voiceTap');
    vDone.hidden = vSend.hidden = !take;
    vSend.disabled = false;
    $('#voiceListen').textContent = playing ? '⏹' : `▶ ${t('voiceListen')}`;
  }
  async function stopRec() {
    if (!rec) return;
    const r = rec; rec = null;
    teddy.listen(false);
    const got = await r.stop();
    if (openSheet === wSheet && got.dur > 0.6 && got.blob.size > 200) take = got;
    paintVoice();
  }
  mic.onclick = async () => {
    unlock();
    if (rec) return stopRec();
    if (micBusy) return;
    micBusy = true;
    try {
      const r = await record((s, level) => { micTime.textContent = clock(s); ring.style.transform = `scale(${1 + level * 0.8})`; }, stopRec);
      if (openSheet !== wSheet) { r.stop(); return; } // she closed it while the phone was asking
      rec = r;
      teddy.listen(true);
      setTimeout(() => { if (rec === r) teddy.say(pick('listening')); }, 1200);
      paintVoice();
    } catch { teddy.say(t('micNo')); } finally { micBusy = false; }
  };
  $('#voiceListen').onclick = async () => {
    if (playing) { playing.stop(); return; }
    try {
      playing = await play(take.blob, (p, level) => { teddy.talk(level); micTime.textContent = clock(p * (take?.dur || 0)); });
      paintVoice();
      await playing.done;
    } catch { teddy.say(t('err')); }
    playing = null; teddy.quiet(); paintVoice();
  };
  $('#voiceAgain').onclick = resetVoice;
  vSend.onclick = async () => {
    if (!take) return;
    vSend.disabled = true;
    playing?.stop();
    try {
      await postBlob('/api/voice', take.blob, { 'X-Duration': take.dur.toFixed(1) });
      const from = vSend.getBoundingClientRect();
      hide();
      sfx.send();
      fly('🎙️', from, { x: window.innerWidth / 2, y: -80 }, 900);
      await wait(500);
      teddy.happy();
      teddy.say(pick('sent'));
    } catch { teddy.say(t('err')); vSend.disabled = false; }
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

  // ---- letters drawer: "open when…" envelopes on top, everything she has opened below ----
  const lBtn = $('#btnLetters'), lSheet = $('#sheetLetters'), lList = $('#lettersList');
  $('#lettersTitle').textContent = t('letters');
  $('#sealedTitle').textContent = t('owTitle');
  function paintLetters() {
    lBtn.hidden = !letters.length && !sealed.length;
    $('#sealed').hidden = !sealed.length;
    const g = $('#sealedGrid'); g.textContent = '';
    for (const n of sealed) {
      const b = btn('env', null, () => { hide(); setTimeout(() => confirmOpen(n), 280); });
      b.append(el('i', '', '💌'), el('span', '', whenLabel(n.label)));
      g.append(b);
    }
    lList.textContent = '';
    if (!letters.length && !sealed.length) lList.append(el('p', 'empty', t('noLetters')));
    for (const n of letters) {
      const row = btn('lrow', null, () => { hide(); setTimeout(() => (n.kind === 'voice' ? openVoice(n) : openCard(n, true)), 280); });
      row.append(el('span', 'lic', n.kind === 'gift' ? (GIFT_EMOJI[n.gift] || '🎁') : n.kind === 'voice' ? '🎙️' : n.kind === 'openwhen' ? '📬' : n.photo ? '🖼️' : '💌'));
      const body = el('span', 'lbody');
      const title = n.kind === 'gift' ? giftName(n.gift) : n.kind === 'voice' ? `${t('voiceFrom')} · ${clock(n.dur || 0)}` : n.kind === 'openwhen' ? whenLabel(n.label) : (n.text || '').split('\n')[0].slice(0, 60) || '📷';
      body.append(el('b', '', title), el('small', '', fmtDate(n.ts)));
      row.append(body);
      lList.append(row);
    }
  }
  lBtn.onclick = () => { lBtn.classList.remove('new'); show(lSheet); };
  paintLetters();

  function confirmOpen(n) {
    showCard('ask', (box, close) => {
      box.append(el('div', 'gift-emoji', '💌'), el('div', 'card-hint', t('owTitle')), el('div', 'gift-name', whenLabel(n.label)), el('div', 'card-hint', t('owAsk')));
      box.append(btn('cta', t('owYes'), async (e) => {
        e.currentTarget.disabled = true;
        try {
          // a preview may look, but doesn't open it
          const note = isHer ? (await post('/api/open', { id: n.id })).note : { ...n, text: '…' };
          if (isHer) sealed = sealed.filter((x) => x.id !== n.id);
          close();
          if (!note) return paintLetters();
          if (isHer) letters.unshift(note);
          paintLetters();
          setTimeout(() => openCard(note, false), 280);
        } catch { close(); teddy.say(t('err')); }
      }), btn('pill', t('owNo'), close));
    });
  }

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
      b.dataset.id = n.id;
      b.setAttribute('aria-label', t('tapOpen'));
      b.append(el('span', 'drop-emoji', { gift: '🎁', secret: '💗', voice: '🎙️' }[n.kind] || '💌'));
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
    teddy.wake(true);
    if (n.kind === 'letter') teddy.say(pick('letterSay'));
    if (n.kind === 'gift') teddy.say(pick(n.gift?.startsWith('wear-') ? 'wearNew' : 'giftSay'));
    if (n.kind !== 'secret') {
      post('/api/open', { id: n.id }).catch(() => {});
      letters.unshift({ ...n, opened: Date.now() });
      paintLetters();
    }
    if (n.kind === 'voice') openVoice(n, true); else openCard(n, false);
  }

  // ---- the card (letter / gift / one-time note / open-when) ----
  const card = $('#card');
  function showCard(kind, build, onClose) {
    card.textContent = '';
    const box = el('div', `card card-${kind}`);
    const close = () => {
      if (!card.classList.contains('on')) return;
      card.classList.remove('on');
      setTimeout(() => { card.hidden = true; card.textContent = ''; onClose?.(); }, 250);
    };
    build(box, close);
    card.append(box);
    card.hidden = false;
    requestAnimationFrame(() => card.classList.add('on'));
  }
  function openCard(n, reread) {
    showCard(n.kind === 'openwhen' ? 'letter' : n.kind, (box, close) => {
      const photo = () => { const i = el('img', 'card-photo'); i.src = `/api/media/${n.id}`; i.alt = ''; return i; };
      if (n.kind === 'gift') {
        box.append(el('div', 'gift-emoji', GIFT_EMOJI[n.gift] || '🎁'), el('div', 'card-from', t('giftFrom')), el('div', 'gift-name', giftName(n.gift)));
        if (n.photo) box.append(photo());
        if (n.text) box.append(el('div', 'card-text', n.text));
        if (!reread) { teddy.addGift(n.gift); sfx.love(); teddy.rain(n.effect || 'confetti', 2.5); teddy.burst(20); }
      } else if (n.kind === 'secret') {
        box.append(el('div', 'card-hint', t('secretHint')));
        if (n.photo) box.append(photo());
        if (n.text) { const tx = el('div', 'card-text big', ''); box.append(tx); typeIn(tx, n.text); }
        flash();
        teddy.boom();
        teddy.rain(n.effect || 'hearts', 4.5);
      } else {
        box.append(el('div', 'card-from', n.kind === 'openwhen' ? `📬 ${whenLabel(n.label)}` : t('from')));
        if (n.photo) box.append(photo());
        if (n.text) box.append(el('div', 'card-text', n.text));
        if (!reread) { sfx.chime(); teddy.burst(12); if (n.kind === 'openwhen') teddy.rain('petals', 3); }
      }
      box.append(el('div', 'card-date', fmtDate(n.ts)));
      box.append(btn('pill', t('close'), close));
    }, () => {
      if (n.kind === 'secret') {
        post('/api/open', { id: n.id }).catch(() => {});
        setTimeout(() => teddy.say(t('secretGone'), 2200), 50);
      } else if (!reread && n.gift?.startsWith('wear-')) {
        const w = n.gift.slice(5);
        if (!wear.includes(w)) wear.push(w);
        setTimeout(() => putOn(w, true), 150);
      }
      if (!reread) offerBell();
    });
  }

  // ---- his voice: teddy says it out loud ----
  let voice = null;
  async function openVoice(n, fresh) {
    voice?.close();
    if (fresh) teddy.say(pick('voiceSay'), 1700);
    player.textContent = '';
    const go = el('button', 'pgo', '▶'), bar = el('i'), track = el('span', 'ptrack'), time = el('small', '', clock(n.dur || 0));
    go.setAttribute('aria-label', t('voiceListen'));
    track.append(bar);
    const body = el('span', 'pbody');
    body.append(el('b', '', n.text || t('voiceFrom')), track);
    let p = null, closed = false;
    const run = async () => {
      if (p) { p.stop(); return; }
      go.disabled = true;
      try {
        p = await play(`/api/media/${n.id}`, (k, level) => { bar.style.width = `${k * 100}%`; teddy.talk(level); time.textContent = clock(k * (n.dur || 0)); });
        if (closed) p.stop();
        go.disabled = false; go.textContent = '⏹';
        await p.done;
        if (!closed) teddy.happy();
      } catch { teddy.say(t('err')); }
      p = null; go.disabled = false; go.textContent = '▶'; bar.style.width = '0'; time.textContent = clock(n.dur || 0);
      teddy.quiet();
    };
    voice = { close() { closed = true; voice = null; p?.stop(); player.classList.remove('on'); setTimeout(() => { if (!voice) { player.hidden = true; document.body.classList.remove('playing'); paintLift(); } }, 250); } };
    go.onclick = run;
    const x = btn('px', '✕', () => { voice?.close(); if (fresh) offerBell(); });
    x.setAttribute('aria-label', t('close'));
    player.append(go, body, time, x);
    player.hidden = false;
    document.body.classList.add('playing'); paintLift();
    hideHint();
    requestAnimationFrame(() => player.classList.add('on'));
    if (fresh) await wait(1500);
    if (!closed) run();
  }

  // ---- wardrobe ----
  const wear = [...(state.wear || [])], locked = state.locked || [];
  let outfit = { ...(state.outfit || {}) };
  $('#wearTitle').textContent = t('wearTitle');
  function putOn(name, only) {
    const slot = SLOT[name];
    if (outfit[slot] === name && !only) delete outfit[slot]; else outfit[slot] = name;
    teddy.dress(outfit, true);
    if (outfit[slot]) teddy.say(pick('wearSay'), 1800);
    post('/api/outfit', outfit).catch(() => {});
    paintWear();
  }
  function paintWear() {
    const g = $('#wearGrid'); g.textContent = '';
    for (const w of new Set([...wear, ...locked])) {
      const have = wear.includes(w), on = outfit[SLOT[w]] === w;
      const b = btn(`witem${on ? ' on' : ''}${have ? '' : ' locked'}`, null, () => (have ? putOn(w) : (sfx.pop(), teddy.say(pick('wearLocked'), 2400))));
      b.setAttribute('aria-pressed', on);
      b.append(el('i', '', WEAR_EMOJI[w]), el('span', '', t('wear')[w]));
      g.append(b);
    }
  }
  $('#btnWear').onclick = () => { teddy.wake(true); paintWear(); show($('#sheetWear')); };

  // ---- the moon plays a lullaby ----
  $('#moon').onclick = () => { unlock(); $('#moon').classList.toggle('on', teddy.lullaby()); };

  // ---- notifications ----
  const bell = $('#bell'), bSheet = $('#sheetBell'), bGo = $('#bellGo'), bOff = $('#bellOff');
  let bellState = 'none';
  $('#bellTitle').textContent = t('bellTitle');
  bOff.textContent = t('bellOff');
  async function paintBell(s) {
    bellState = s || (await pushState());
    bell.hidden = !isHer;
    bell.classList.toggle('off', bellState !== 'on');
    $('#bellText').textContent = t({ on: 'bellOn', off: 'bellWhy', denied: 'bellDenied', install: 'bellInstall', none: 'bellNone' }[bellState]);
    bGo.textContent = t('bellYes');
    bGo.hidden = bellState !== 'off'; bOff.hidden = bellState !== 'on';
    bGo.disabled = false;
  }
  async function turnOn() {
    bGo.disabled = true;
    try {
      const s = await enablePush();
      await paintBell(s);
      if (s === 'on') { hide(); teddy.happy(); teddy.say(t('bellOn'), 3000); } else if (s === 'denied') show(bSheet);
    } catch (e) { console.warn(e); await paintBell(); teddy.say(t('err')); }
  }
  bell.onclick = async () => { await paintBell(); show(bSheet); };
  bGo.onclick = turnOn;
  bOff.onclick = async () => { await disablePush().catch(() => {}); await paintBell(); hide(); };
  initPush().then(() => paintBell());

  // he offers it himself, after a nice moment: at most three times ever, never twice a day
  let offered = false;
  function offerBell() {
    const past = JSON.parse(localStorage.getItem('fg_ask') || '{"n":0,"t":0}');
    if (!isHer || offered || !['off', 'install'].includes(bellState) || past.n >= 3 || Date.now() - past.t < 20 * 3600e3) return;
    offered = true;
    setTimeout(() => question((box, close) => {
      localStorage.setItem('fg_ask', JSON.stringify({ n: past.n + 1, t: Date.now() }));
      box.append(el('b', '', pick('bellAsk')));
      const row = el('div', 'askrow');
      row.append(btn('yes', t('bellYes'), () => { close(); if (bellState === 'off') turnOn(); else bell.click(); }), btn('no', t('bellLater'), close));
      box.append(row);
    }), 2600);
  }
  addEventListener('fg:hugged', offerBell);

  // ---- once a day: "how is your heart today?" ----
  if (isHer && !state.checkin && state.mood && !state.mood.first && state.mood.kind === 'happy') {
    setTimeout(() => question((box, close) => {
      box.append(el('b', '', t('feelQ')));
      const row = el('div', 'feels');
      for (const [m, e] of Object.entries(FEEL_EMOJI)) row.append(btn('', e, () => { close(); felt(m); }));
      box.append(row, el('small', '', t('feelNote')));
      const x = btn('askx', '✕', close);
      x.setAttribute('aria-label', t('close'));
      box.append(x);
    }), 6500);
  }
  function felt(m) {
    post('/api/checkin', { mood: m }).catch(() => {});
    sfx.pop();
    teddy.say(feel(m), 3400);
    if (m === 'love' || m === 'happy') teddy.happy(); else if (m !== 'angry') teddy.heldHug(true, 3200);
    // he may have left an envelope for a moment like this
    const label = { sad: ['sad', 'lonely'], tired: ['cantsleep'], angry: ['angry'], happy: ['happy'], love: ['happy', 'missme'], meh: ['missme'] }[m];
    if (sealed.some((n) => label.includes(n.label))) setTimeout(() => { teddy.say(t('forNow'), 3600); lBtn.classList.add('new'); }, 3900);
  }

  // ---- the live line ----
  function kissPrint() {
    const k = el('div', 'kiss', '💋');
    const p = teddy.chestScreen();
    k.style.left = `${p.x + (Math.random() - 0.5) * 120}px`; k.style.top = `${p.y - 150 + (Math.random() - 0.5) * 60}px`;
    document.body.append(k);
    setTimeout(() => k.remove(), 2600);
  }
  function touched(kind) {
    if (kind === 'hug') { teddy.heldHug(true, 2600); teddy.say(pick('hugged'), 3000); }
    else if (kind === 'kiss') { kissPrint(); teddy.kissed(); teddy.say(pick('kissed'), 2600); }
    else { teddy.wake(true); sfx.hello(); teddy.wave(); teddy.burst(10); teddy.say(pick('thinking'), 3400); }
  }
  // what he sent while she was away
  if (state.touches?.length) {
    const icon = { hug: '🤗', kiss: '💋', think: '💭' }, n = {};
    for (const x of state.touches) n[x.kind] = (n[x.kind] || 0) + 1;
    setTimeout(() => {
      teddy.say(t('away', { list: Object.entries(n).map(([k, c]) => (c > 1 ? `${icon[k]}×${c}` : icon[k])).join(' ') }), 3200);
      post('/api/touches/seen', {}).catch(() => {});
      setTimeout(() => touched(n.hug ? 'hug' : n.kiss ? 'kiss' : 'think'), 2400);
      if (n.hug && n.kiss) setTimeout(() => touched('kiss'), 6200);
    }, 3300);
  }

  let saidHere = 0;
  const here = (on) => {
    if (!isHer) return;
    teddy.here(on);
    herePill.hidden = !on;
    if (on && Date.now() - saidHere > 10 * 60e3) { saidHere = Date.now(); setTimeout(() => { sfx.hello(); teddy.say(pick('hereNow'), 3000); teddy.wave(); }, 700); }
  };
  connect('her', {
    hello: (d) => { setTimeout(() => here(d.here), state.booted ? 0 : 4500); state.booted = true; if (d.hug) teddy.heldHug(true); poll(); },
    presence: (d) => here(d.on),
    note: () => poll(),
    unsent: (d) => { drops.querySelector(`[data-id="${d.id}"]`)?.remove(); sealed = sealed.filter((n) => n.id !== d.id); for (let i = queue.length; i--;) if (queue[i].id === d.id) queue.splice(i, 1); paintLetters(); },
    touch: (d) => touched(d.kind),
    hug: (d) => { teddy.heldHug(d.on); if (d.on) teddy.say(pick('hugged'), 3000); },
    together: (d) => teddy.together(d.on),
    mood: (d) => teddy.setMood(d.kind, d.need),
  });

  for (const n of state.inbox || []) addDrop(n);
  function takeSealed(list) {
    const known = new Set(sealed.map((n) => n.id));
    const fresh = list.some((n) => !known.has(n.id));
    sealed = list;
    paintLetters();
    if (fresh) { teddy.say(pick('owNew'), 3200); lBtn.classList.add('new'); sfx.hello(); }
  }
  async function poll() {
    if (document.visibilityState !== 'visible') return;
    try {
      const r = await get('/api/inbox');
      for (const n of r.inbox || []) addDrop(n);
      if (r.sealed && r.sealed.map((n) => n.id).join() !== sealed.map((n) => n.id).join()) takeSealed(r.sealed);
    } catch {}
  }
  setInterval(poll, 60000); // a safety net: the live line normally brings things at once
}

// ---------------- helpers ----------------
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
