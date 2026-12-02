// Optional Telegram pings to him (set TG_BOT_TOKEN + TG_CHAT_ID). Without them everything
// still works — he just reads things on his /admin page.
import fs from 'node:fs';

export function createNotifier({ token, chatId, publicUrl }) {
  const enabled = Boolean(token && chatId);
  const her = (st) => st.herName || 'She';
  const teddy = (st) => st.teddyName || 'Teddy';
  const button = { inline_keyboard: [[{ text: '🧸 open your page', url: `${publicUrl}/admin` }]] };

  async function call(method, body) {
    if (!enabled) return null;
    const isForm = body instanceof FormData;
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      body: isForm ? body : JSON.stringify({ chat_id: chatId, ...body }),
      headers: isForm ? undefined : { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(20000),
    });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) console.error('telegram', method, r.status, j.description);
    return j;
  }
  const text = (t) => call('sendMessage', { text: t, reply_markup: button, link_preview_options: { is_disabled: true } });
  const hours = (h) => (h >= 48 ? `${Math.round(h / 24)} days` : `${Math.round(h)} hours`);

  return {
    enabled,
    message: (st, msg) => text(`💌 ${her(st)} wrote to you:\n\n${msg}`),
    async photo(st, file, caption) {
      if (!enabled) return null;
      const fd = new FormData();
      fd.append('chat_id', String(chatId));
      fd.append('caption', `📸 ${her(st)} sent ${teddy(st)} a photo${caption ? `:\n\n${caption}` : ''}`.slice(0, 1000));
      fd.append('reply_markup', JSON.stringify(button));
      fd.append('photo', new Blob([fs.readFileSync(file)]), 'photo.jpg');
      return call('sendPhoto', fd);
    },
    opened: (st, n) => text(
      n.kind === 'secret' ? `✨ ${her(st)} read your one-time note. It's gone now.`
        : n.kind === 'gift' ? `🎁 ${her(st)} opened your gift.`
          : `💌 ${her(st)} read your letter.`,
    ),
    back: (st, awayH, mood) => text(`🧸 ${her(st)} is back after ${hours(awayH)}. ${teddy(st)} is ${mood}, so she has to cheer him up.`),
    forgiven: (st, kind) => text(`💗 ${her(st)} cheered ${teddy(st)} up. He isn't ${kind} anymore.`),
  };
}
