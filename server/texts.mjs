// What her phone shows. The words of a letter are never in a notification: only that it is there.
const T = {
  en: {
    _her: 'cutie', _him: 'your love', _teddy: 'Teddy',
    letter: ['💌 a letter for you', '{him} wrote you something. {teddy} is holding it 🤍'],
    gift: ['🎁 a gift is waiting', '{him} sent you something… come open it!'],
    secret: ['✨ a one-time note', 'you can read it only once. ready? 🤫'],
    voice: ['🎙 {him} sent you his voice', '{teddy} learned it by heart. come listen 🧸'],
    openwhen: ['📬 a letter for later', '{him} left you an "open when…" letter'],
    hug: ['🤗 a hug from {him}', 'he just hugged you through {teddy}'],
    kiss: ['💋 mwah!', '{him} sent you a kiss'],
    think: ['💭 {him} is thinking of you', 'right now, this very second'],
    miss: [['🧸 {teddy} saved you a hug', "it's still warm 🤍"], ['🧸 psst, {her}…', '{teddy} is sitting by the door'], ['🧸 {teddy} misses you', 'come say hi when you can 💗']],
    morning: [['☀️ good morning, {her}', '{teddy} woke up and thought of you'], ['🌷 morning, {her}!', 'have a soft day today 💗']],
    night: [['🌙 good night, {her}', 'come tuck {teddy} in?'], ['⭐ sleep well, {her}', '{teddy} saved you half the pillow']],
    days: ['💗 day {n} together', '{teddy} counted every single one'],
    years: ['🎂 years together: {n}!', 'happy anniversary, {her} 💗'],
    meet1: ['🧳 only one day left!', 'tomorrow you see each other 🥹'],
    meet0: ['💞 today is the day!!', 'go hug him for real 🤍'],
    test: ['🔔 it works!', "that's how i'll call you, {her} 🧸"],
    hugBack: '🤗 hug back',
  },
  uz: {
    _her: 'jonim', _him: 'Sevgiling', _teddy: 'Ayiqcha',
    letter: ['💌 senga xat bor', '{him} senga xat yozdi. {teddy} ushlab turibdi 🤍'],
    gift: ["🎁 sovg'a kutyapti", '{him} senga nimadir yubordi… kel, och!'],
    secret: ['✨ bir martalik xat', "uni faqat bir marta o'qiysan. tayyormisan? 🤫"],
    voice: ['🎙 {him} ovozini yubordi', '{teddy} yodlab oldi. kel, eshit 🧸'],
    openwhen: ['📬 keyinroq uchun xat', '{him} senga "…bo\'lganda och" xatini qoldirdi'],
    hug: ["🤗 {him}dan quchoq", '{teddy} orqali seni quchoqladi'],
    kiss: ["💋 o'pich!", "{him} senga o'pich yubordi"],
    think: ["💭 {him} seni o'ylayapti", 'aynan hozir, shu soniyada'],
    miss: [['🧸 {teddy} senga quchoq saqlab turibdi', 'hali iliq 🤍'], ['🧸 hey, {her}…', "{teddy} eshik oldida o'tiribdi"], ["🧸 {teddy} seni sog'indi", 'vaqting bo\'lsa kirib o\'t 💗']],
    morning: [['☀️ xayrli tong, {her}', "{teddy} uyg'onib, seni o'yladi"], ['🌷 xayrli tong, {her}!', "kuning yaxshi o'tsin 💗"]],
    night: [['🌙 xayrli tun, {her}', '{teddy}ni uxlatib qo\'yasanmi?'], ['⭐ yaxshi uxla, {her}', '{teddy} yostiqning yarmini senga qoldirdi']],
    days: ['💗 birga {n}-kun', '{teddy} har birini sanab chiqdi'],
    years: ['🎂 birga {n} yil!', 'yilligimiz muborak, {her} 💗'],
    meet1: ['🧳 bir kun qoldi!', "ertaga ko'rishasizlar 🥹"],
    meet0: ['💞 bugun o\'sha kun!!', "endi uni rostdan quchoqla 🤍"],
    test: ['🔔 ishlayapti!', 'seni shunday chaqiraman, {her} 🧸'],
    hugBack: '🤗 quchoqlash',
  },
  ru: {
    _her: 'солнышко', _him: 'Любимый', _teddy: 'Мишка',
    letter: ['💌 тебе письмо', 'от: {him}. {teddy} держит его в лапках 🤍'],
    gift: ['🎁 тебя ждёт подарок', 'от: {him}. приходи открывать!'],
    secret: ['✨ одноразовая записка', 'прочитать можно только один раз. готова? 🤫'],
    voice: ['🎙 голосовое для тебя', 'от: {him}. {teddy} выучил его наизусть 🧸'],
    openwhen: ['📬 письмо на потом', 'от: {him}. откроешь, когда придёт время'],
    hug: ['🤗 тебя обнимают', '{him} только что обнял тебя через мишку'],
    kiss: ['💋 чмок!', 'поцелуй для тебя. от: {him}'],
    think: ['💭 {him} думает о тебе', 'прямо сейчас, в эту секунду'],
    miss: [['🧸 {teddy} приберёг для тебя обнимашку', 'она ещё тёплая 🤍'], ['🧸 эй, {her}…', '{teddy} сидит у двери'], ['🧸 {teddy} скучает', 'загляни, когда сможешь 💗']],
    morning: [['☀️ доброе утро, {her}', '{teddy} проснулся и подумал о тебе'], ['🌷 доброе утро, {her}!', 'пусть день будет мягким 💗']],
    night: [['🌙 спокойной ночи, {her}', 'уложишь мишку спать?'], ['⭐ сладких снов, {her}', '{teddy} оставил тебе половину подушки']],
    days: ['💗 вместе уже {n}-й день', '{teddy} посчитал каждый'],
    years: ['🎂 вместе лет: {n}!', 'с годовщиной, {her} 💗'],
    meet1: ['🧳 остался один день!', 'завтра вы увидитесь 🥹'],
    meet0: ['💞 сегодня тот самый день!!', 'иди обними его по-настоящему 🤍'],
    test: ['🔔 работает!', 'вот так я буду тебя звать, {her} 🧸'],
    hugBack: '🤗 обнять в ответ',
  },
};

export function herText(st, key, vars = {}) {
  const d = T[st.lang] || T.en;
  const v = { her: st.herName || d._her, him: st.hisName || d._him, teddy: st.teddyName || d._teddy, ...vars };
  let x = d[key];
  if (Array.isArray(x[0])) x = x[(vars.i ?? Math.floor(Math.random() * x.length)) % x.length];
  const fill = (s) => { const r = s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? ''); return s.startsWith('{') ? r[0].toUpperCase() + r.slice(1) : r; };
  return Array.isArray(x) ? { title: fill(x[0]), body: fill(x[1]) } : fill(x);
}
