// Every word on her page. Teddy talks to her informally.
const T = {
  en: {
    _her: 'cutie', _him: 'him', _teddy: 'Teddy',
    title: 'for you, {her} 💗',
    hint: 'hold him to hug · stroke his head · tap fast to tickle',
    writeTitle: 'Write to {him} 💌', writePh: 'say something sweet…', send: 'Send 💌',
    photoTitle: 'Show {teddy} a photo 📸', captionPh: 'a little note (optional)', sendPhoto: 'Send 📸',
    sent: ["sent! he'll read it soon 🥰", 'delivered with love 💌'],
    photoSay: ['wow!! 😳', 'is that for me?!', 'sooo pretty! sending it to {him} 💗'],
    letters: 'Letters 💌', noLetters: 'no letters yet', from: 'from {him} 💗', close: 'close',
    giftFrom: 'a gift from {him}!', tapOpen: 'tap to open', secretHint: 'a one-time note… it vanishes after you read it 🤫', secretGone: "it's gone now ✨",
    gifts: { tulip: 'a tulip', bouquet: 'flowers', chocolate: 'chocolate', strawberry: 'a strawberry', cupcake: 'a cupcake', balloon: 'a balloon', star: 'a star', ring: 'a ring', teddy: 'a tiny teddy', kiss: 'a kiss', letter: 'a love letter', cake: 'cake' },
    greet: ['hi {her}! 💗', 'you came!! 🥰', 'i missed you a little~'],
    first: ["hi {her}! i'm {teddy} 🧸", 'hold me to hug me 🤍'],
    pet: ['mmm~ more pats 🥰', 'that feels so nice', 'hehe 💗', "don't stop~"],
    hug: ['i love your hugs 🤍', 'squeeeeze 🥹', 'warm and cozy~', 'best hug ever!!'],
    tickle: ['hehe that tickles!', 'stoppp hehe 😆', 'no fair!! 🤭'],
    poke: ['boop!', 'hey! 😳', 'eep!'],
    idle: ['pet me? 🥺', 'hug? 🤲', "i'm here~"],
    sad: ['where were you… 🥺', 'i missed you so much…', 'i thought you forgot me 😢'],
    mad: ['hmph! 😤', "i'm not talking to you!", 'you forgot about me 😾', '…hmph'],
    pouty: ['no pats yesterday… 😗', "you didn't hug me…", 'hmm 😒'],
    madTurn: ['hmph!', 'not looking!'],
    soften: ['…okay maybe a little', 'keep going… 🥺', 'hmm… more'],
    forgive: ['okay… i forgive you 🥹💗', "yay you're back!!", 'never leave me again 🥺💗'],
    giftSay: ['yay a gift!!', 'for me?? 🥹'],
    letterSay: ['a letter from {him}! 💌'],
    err: 'oops, try again',
  },
  uz: {
    _her: 'jonim', _him: 'sevgilingiz', _teddy: 'Ayiqcha',
    title: 'senga, {her} 💗',
    hint: 'quchoqlash uchun bosib turing · boshini siylang · qitiqlash uchun tez-tez bosing',
    writeTitle: 'Xat yozish 💌', writePh: 'shirin gap yozing…', send: 'Yuborish 💌',
    photoTitle: 'Rasm yuborish 📸', captionPh: 'kichik izoh (ixtiyoriy)', sendPhoto: 'Yuborish 📸',
    sent: ["yuborildi! tez orada o'qiydi 🥰", 'mehr bilan yetkazildi 💌'],
    photoSay: ['voy!! 😳', 'bu menga-mi?!', "juda chiroyli! hoziroq jo'nataman 💗"],
    letters: 'Xatlar 💌', noLetters: "hali xat yo'q", from: '{him}dan 💗', close: 'yopish',
    giftFrom: "{him}dan sovg'a!", tapOpen: 'ochish uchun bosing', secretHint: "bir martalik xat… o'qigandan keyin yo'qoladi 🤫", secretGone: "endi u yo'q ✨",
    gifts: { tulip: 'lola', bouquet: 'gullar', chocolate: 'shokolad', strawberry: 'qulupnay', cupcake: 'keks', balloon: 'shar', star: 'yulduzcha', ring: 'uzuk', teddy: 'kichkina ayiqcha', kiss: "o'pich", letter: 'sevgi xati', cake: 'tort' },
    greet: ['salom {her}! 💗', 'keldingmi!! 🥰', "seni sog'indim~"],
    first: ['salom {her}! men {teddy} 🧸', 'meni quchoqlash uchun bosib tur 🤍'],
    pet: ['mmm~ yana siyla 🥰', 'juda yoqimli', 'hehe 💗', "to'xtama~"],
    hug: ["quchog'ingni yaxshi ko'raman 🤍", 'qattiqroq 🥹', 'issiq va yoqimli~', "eng zo'r quchoq!!"],
    tickle: ["hehe qitiq bo'ladi!", "bo'ldi-iii hehe 😆", 'adolatsizlik!! 🤭'],
    poke: ['bup!', 'hey! 😳', 'iy!'],
    idle: ['siylaysanmi? 🥺', 'quchoqlaysanmi? 🤲', 'men shu yerdaman~'],
    sad: ['qayerda eding… 🥺', "seni juda sog'indim…", "meni unutding deb o'yladim 😢"],
    mad: ['hmph! 😤', 'sen bilan gaplashmayman!', 'meni unutding 😾', '…hmph'],
    pouty: ['kecha siylamading… 😗', 'quchoqlamading…', 'hmm 😒'],
    madTurn: ['hmph!', 'qaramayman!'],
    soften: ['…mayli, ozgina', 'davom et… 🥺', 'hmm… yana'],
    forgive: ['mayli… kechirdim 🥹💗', 'yay qaytding!!', 'boshqa tashlab ketma 🥺💗'],
    giftSay: ["voy sovg'a!!", 'menga-mi?? 🥹'],
    letterSay: ['{him}dan xat! 💌'],
    err: "voy, yana urinib ko'ring",
  },
  ru: {
    _her: 'солнышко', _him: 'любимого', _teddy: 'Мишка',
    title: 'для тебя, {her} 💗',
    hint: 'зажми, чтобы обнять · погладь по голове · быстро тапай, чтобы пощекотать',
    writeTitle: 'Написать 💌', writePh: 'напиши что-нибудь милое…', send: 'Отправить 💌',
    photoTitle: 'Показать фото 📸', captionPh: 'подпись (необязательно)', sendPhoto: 'Отправить 📸',
    sent: ['отправил! скоро прочитает 🥰', 'доставлено с любовью 💌'],
    photoSay: ['ого!! 😳', 'это мне?!', 'какая красота! сейчас отправлю 💗'],
    letters: 'Письма 💌', noLetters: 'пока нет писем', from: 'от {him} 💗', close: 'закрыть',
    giftFrom: 'подарок от {him}!', tapOpen: 'нажми, чтобы открыть', secretHint: 'одноразовая записка… исчезнет после прочтения 🤫', secretGone: 'её больше нет ✨',
    gifts: { tulip: 'тюльпан', bouquet: 'цветы', chocolate: 'шоколад', strawberry: 'клубника', cupcake: 'капкейк', balloon: 'шарик', star: 'звёздочка', ring: 'колечко', teddy: 'маленький мишка', kiss: 'поцелуй', letter: 'любовное письмо', cake: 'торт' },
    greet: ['привет, {her}! 💗', 'ты пришла!! 🥰', 'я скучал~'],
    first: ['привет, {her}! я {teddy} 🧸', 'зажми меня, чтобы обнять 🤍'],
    pet: ['ммм~ ещё 🥰', 'так приятно', 'хехе 💗', 'не останавливайся~'],
    hug: ['обожаю твои обнимашки 🤍', 'крепче 🥹', 'тепло и уютно~', 'лучшие обнимашки!!'],
    tickle: ['хехе щекотно!', 'ну хвати-и-ит 😆', 'нечестно!! 🤭'],
    poke: ['буп!', 'эй! 😳', 'ой!'],
    idle: ['погладишь? 🥺', 'обнимешь? 🤲', 'я тут~'],
    sad: ['где ты была… 🥺', 'я так скучал…', 'я думал, ты меня забыла 😢'],
    mad: ['хмф! 😤', 'не разговариваю с тобой!', 'ты меня забыла 😾', '…хмф'],
    pouty: ['вчера не гладила… 😗', 'не обнимала…', 'хмм 😒'],
    madTurn: ['хмф!', 'не смотрю!'],
    soften: ['…ну ладно, чуть-чуть', 'продолжай… 🥺', 'хмм… ещё'],
    forgive: ['ладно… прощаю 🥹💗', 'ура, ты вернулась!!', 'больше не бросай меня 🥺💗'],
    giftSay: ['ура, подарок!!', 'это мне?? 🥹'],
    letterSay: ['письмо от {him}! 💌'],
    err: 'ой, попробуй ещё раз',
  },
};

let lang = 'en', names = {};
export function setLang(settings) {
  lang = T[settings.lang] ? settings.lang : 'en';
  const d = T[lang];
  names = { her: settings.herName || d._her, him: settings.hisName || d._him, teddy: settings.teddyName || d._teddy };
  document.documentElement.lang = lang;
}
const fill = (s) => s.replace(/\{(her|him|teddy)\}/g, (_, k) => names[k]);
export function t(key) {
  const v = T[lang][key] ?? T.en[key];
  return typeof v === 'string' ? fill(v) : v;
}
const last = {};
export function pick(key) {
  const arr = T[lang][key] ?? T.en[key];
  if (!Array.isArray(arr)) return fill(String(arr));
  let i = (Math.random() * arr.length) | 0;
  if (arr.length > 1 && i === last[key]) i = (i + 1) % arr.length;
  last[key] = i;
  return fill(arr[i]);
}
export const giftName = (g) => (T[lang].gifts[g] || T.en.gifts[g] || g);
export const GIFT_EMOJI = { tulip: '🌷', bouquet: '💐', chocolate: '🍫', strawberry: '🍓', cupcake: '🧁', balloon: '🎈', star: '⭐', ring: '💍', teddy: '🧸', kiss: '💋', letter: '💌', cake: '🎂' };
