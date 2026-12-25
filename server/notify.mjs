// Everyone who should hear about something, in one place:
//   to her : web push from teddy (in her language)
//   to him : web push, plus optional Telegram pings (set TG_BOT_TOKEN + TG_CHAT_ID)
// None of these ever throw or block a request.
import fs from 'node:fs';
import { herText } from './texts.mjs';
import { inQuiet, localTime } from './time.mjs';

const FEEL = { love: '🥰 loved', happy: '😊 happy', meh: '😐 so-so', tired: '😴 tired', sad: '🥺 sad', angry: '😤 angry' };
const short = (s, n = 140) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s || '');

export function createNotifier({ db, push, live, tg = {}, publicUrl }) {
  const enabled = Boolean(tg.token && tg.chatId);
  const st = () => db.getSettings();
  const her = () => st().herName || 'She';
  const teddy = () => st().teddyName || 'Teddy';
  const button = { inline_keyboard: [[{ text: '🧸 open your page', url: `${publicUrl}/admin` }]] };
  const lastAt = {};
  const throttled = (k, ms) => { const t = Date.now(); if (t - (lastAt[k] || 0) < ms) return true; lastAt[k] = t; return false; };

  async function call(method, body) {
    if (!enabled) return null;
    const isForm = body instanceof FormData;
    const r = await fetch(`https://api.telegram.org/bot${tg.token}/${method}`, {
      method: 'POST',
      body: isForm ? body : JSON.stringify({ chat_id: tg.chatId, ...body }),
      headers: isForm ? undefined : { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(20000),
    });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) console.error('telegram', method, r.status, j.description);
    return j;
  }
  const tgText = (t) => call('sendMessage', { text: t, reply_markup: button, link_preview_options: { is_disabled: true } });
  const tgFile = (method, field, file, name, caption) => {
    if (!enabled) return null;
    const fd = new FormData();
    fd.append('chat_id', String(tg.chatId));
    fd.append('caption', caption.slice(0, 1000));
    fd.append('reply_markup', JSON.stringify(button));
    fd.append(field, new Blob([fs.readFileSync(file)]), name);
    return call(method, fd);
  };
  const safe = (p) => Promise.resolve(p).catch((e) => console.error('notify', e.message));

  // ---- to him ----
  const him = (title, body, tag, extra = {}) => safe(push.to('admin', { title, body, tag, url: '/admin', ...extra }));
  // ---- to her ----
  function toHer(key, { tag = key, vars, opts, ...extra } = {}) {
    const s = st();
    const silent = inQuiet(localTime(Date.now(), db.tz()), s.quietFrom, s.quietTo);
    return safe(push.to('her', { ...herText(s, key, vars), tag, url: '/', silent, ...extra }, opts));
  }

  return {
    telegram: enabled,

    message(text) { him(`💌 ${her()} wrote to you`, short(text), 'msg', { hug: true }); return safe(tgText(`💌 ${her()} wrote to you:\n\n${text}`)); },
    photo(file, caption) {
      him(`📸 ${her()} sent ${teddy()} a photo`, short(caption) || 'tap to see it', 'photo');
      return safe(tgFile('sendPhoto', 'photo', file, 'photo.jpg', `📸 ${her()} sent ${teddy()} a photo${caption ? `:\n\n${caption}` : ''}`));
    },
    voice(file, dur) {
      him(`🎙 ${her()} sent you her voice`, `${Math.max(1, Math.round(dur || 1))} seconds. tap to listen`, 'voice');
      return safe(tgFile('sendDocument', 'document', file, `voice.${file.split('.').pop()}`, `🎙 ${her()} sent you a voice note`));
    },
    opened(n) {
      if (!st().hisOpened) return null;
      const t = n.kind === 'secret' ? `✨ ${her()} read your one-time note. It's gone now.`
        : n.kind === 'gift' ? `🎁 ${her()} opened your gift.`
          : n.kind === 'voice' ? `🎙 ${her()} listened to your voice note.`
            : n.kind === 'openwhen' ? `📬 ${her()} opened an "open when" letter: ${n.label}.`
              : `💌 ${her()} read your letter.`;
      him(t, '', `open-${n.id}`);
      return safe(tgText(t));
    },
    back(awayH, mood) {
      if (!st().hisVisits) return null;
      const h = awayH >= 48 ? `${Math.round(awayH / 24)} days` : `${Math.round(awayH)} hours`;
      him(`🧸 ${her()} is back`, `after ${h}. ${teddy()} is ${mood}.`, 'back');
      return safe(tgText(`🧸 ${her()} is back after ${h}. ${teddy()} is ${mood}${mood === 'happy' ? '' : ', so she has to cheer him up'}.`));
    },
    forgiven(kind) {
      if (!st().hisHugs) return null;
      him(`💗 ${her()} cheered ${teddy()} up`, `he isn't ${kind} anymore`, 'forgiven');
      return safe(tgText(`💗 ${her()} cheered ${teddy()} up. He isn't ${kind} anymore.`));
    },
    // a long hug: if he isn't looking right now, his phone feels it
    hugged() {
      if (!st().hisHugs || live.isLive('admin') || throttled('hugged', 30 * 60e3)) return null;
      return him(`🤗 ${her()} is hugging ${teddy()}`, 'a long one. send one back?', 'hug', { hug: true });
    },
    checkin(mood) {
      if (!st().hisCheckin) return null;
      him(`${FEEL[mood]?.split(' ')[0] || '💗'} ${her()} feels ${FEEL[mood]?.split(' ').slice(1).join(' ')} today`, ['sad', 'tired', 'angry'].includes(mood) ? 'maybe send her something sweet?' : '', 'checkin', { hug: true });
      return safe(tgText(`${FEEL[mood]} — that's how ${her()} feels today.`));
    },
    touchToHim(kind) { return him(`${kind === 'kiss' ? '💋' : '🤗'} ${her()} ${kind === 'kiss' ? 'sent you a kiss' : 'hugged you back'}`, '', 'touch'); },

    // a letter, gift, voice... from him has arrived
    arrived(n) { return toHer(n.kind, { tag: `note-${n.id}` }); },
    touchToHer(kind) { return toHer(kind, { tag: 'touch', hug: true, hugLabel: herText(st(), 'hugBack'), opts: { ttl: 12 * 3600 } }); },
    nudge(key, vars) { return toHer(key, { tag: 'nudge', vars, opts: { ttl: 4 * 3600, urgency: 'normal' } }); },
    milestone(key, n) {
      const words = { days: [`💗 day ${n} together`, 'a good day to send her something'], years: [`🎂 ${n} year${n > 1 ? 's' : ''} together`, "don't forget to write to her!"], meet1: ['🧳 one day left', 'you see each other tomorrow'], meet0: ['💞 today is the day', 'go hug her for real'] }[key];
      him(words[0], words[1], 'milestone');
      return toHer(key, { tag: 'milestone', vars: { n }, opts: { ttl: 12 * 3600 } });
    },
    test(role) { return role === 'her' ? toHer('test', { silent: false }) : him('🔔 it works!', 'this is how you hear about her', 'test'); },
  };
}
