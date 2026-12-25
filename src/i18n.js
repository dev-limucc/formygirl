// Every word on her page. Teddy talks to her informally.
const T = {
  en: {
    _her: 'cutie', _him: 'your love', _teddy: 'Teddy',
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
    greetMorning: ['good morning {her} ☀️', 'morning!! i woke up early for you 🥰'],
    greetNight: ['hi {her}… can\'t sleep? 🌙', 'you came to say good night? 🥹', 'psst… hi {her} ⭐'],
    wake: ['mm? oh, it\'s you 🥱💗', 'i was dreaming about you…', 'five more minutes… ok hi 🥰'],
    lullaby: ['our song… 🌙', 'sleepy time~'],
    together: ['you\'re hugging each other right now 🥹💞', '{him} is on the other side of this hug 💞'],
    hereNow: ['{him} is here right now!! 💗', '{him} just came! 🥰'], here: '{him} is here',
    hugged: ['a hug from {him}! 🤗', '{him} is squeezing you through me 🤍'],
    kissed: ['mwah! from {him} 💋', '{him} kissed you 🙈'],
    thinking: ['{him} is thinking of you right now 💭', 'psst… {him} misses you 💗'],
    away: 'while you were away: {list}',
    day: 'day {n} together', meetIn: '{n} days until you meet', meet1: 'you meet tomorrow!!', meet0: 'today you meet!! 💞',
    // check-in
    feelQ: 'how is your heart today?', feelNote: '{him} will see this',
    feels: { love: ['yay!! me too 🥰'], happy: ['that makes me happy too 😊'], meh: ['then stay with me a little 🤍'], tired: ['rest on me… i\'m soft 🧸'], sad: ['come here. hold me as long as you want 🤍'], angry: ['grr! who do i bite? 😤'] },
    forNow: '{him} left a letter for exactly this 📬',
    // open when
    owTitle: 'open when…', ow: { missme: 'you miss me', sad: 'you\'re sad', cantsleep: 'you can\'t sleep', happy: 'you\'re happy', angry: 'you\'re mad at me', lonely: 'you feel alone' },
    owAsk: 'is it that moment now?', owYes: 'yes, open it 💌', owNo: 'not yet', owNew: ['{him} left you a letter for later 📬'],
    // voice
    voiceTab: '🎙 voice', textTab: '✏️ words', voiceTap: 'tap and talk to {him}', voiceStop: 'tap to finish', voiceListen: 'listen', voiceAgain: 'again', voiceSend: 'Send 🎙',
    voiceFrom: '{him}\'s voice', voiceSay: ['i learned what {him} said… listen! 🎙'], micNo: 'let me use the microphone first 🥺',
    listening: ['i\'m listening… 👂', 'mhm… mhm… 🥰'],
    // wardrobe
    wearTitle: 'Dress {teddy} 🎀', wearLocked: ['{him} has to give me this one 🙈', 'ask {him} for it 😌'], wearSay: ['am i pretty? 🥰', 'wow, is that me?! 😳', 'fancy~ ✨'], wearNew: ['new clothes!! 🥹', 'can i wear it now?!'],
    wear: { bow: 'a bow', glasses: 'heart glasses', scarf: 'a scarf', santa: 'a santa hat', flowers: 'a flower crown', crown: 'a crown', party: 'a party hat', bunny: 'bunny ears', halo: 'a halo', nightcap: 'a nightcap' },
    // notifications
    bellTitle: 'Let {teddy} call you 🔔', bellWhy: 'when {him} writes, hugs you or sends a gift, {teddy} will tap you on the shoulder. even when this page is closed.',
    bellYes: 'yes, call me', bellLater: 'later', bellOn: 'it\'s on. {teddy} knows how to find you 💗', bellOff: 'turn off', bellAsk: ['want me to call you when {him} writes? 🔔'],
    bellDenied: 'notifications are blocked for this page. open the site settings in your browser (the icon next to the address) and allow notifications.',
    bellInstall: 'on iPhone, put {teddy} on your home screen first: tap Share ⬆️, then "Add to Home Screen", and open him from there.',
    bellNone: 'this browser can\'t do it. open this page in Chrome or Safari.',
  },
  uz: {
    _her: 'jonim', _him: 'sevgiling', _teddy: 'Ayiqcha',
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
    greetMorning: ['xayrli tong {her} ☀️', "tong!! sen uchun erta uyg'ondim 🥰"],
    greetNight: ["salom {her}… uxlay olmayapsanmi? 🌙", 'xayrli tun degani keldingmi? 🥹', 'psst… salom {her} ⭐'],
    wake: ['mm? voy, bu sensan 🥱💗', "tushimda seni ko'rayotgandim…", 'yana besh daqiqa… xo\'p, salom 🥰'],
    lullaby: ["bizning qo'shig'imiz… 🌙", 'uxlash vaqti~'],
    together: ["hozir bir-biringizni quchoqlayapsizlar 🥹💞", "bu quchoqning narigi tomonida {him} 💞"],
    hereNow: ['{him} hozir shu yerda!! 💗', '{him} keldi! 🥰'], here: '{him} shu yerda',
    hugged: ['{him}dan quchoq! 🤗', '{him} men orqali seni quchoqlayapti 🤍'],
    kissed: ["mwah! {him}dan 💋", "{him} seni o'pdi 🙈"],
    thinking: ["{him} hozir seni o'ylayapti 💭", "psst… {him} seni sog'indi 💗"],
    away: "sen yo'g'ingda: {list}",
    day: 'birga {n}-kun', meetIn: "uchrashuvgacha {n} kun", meet1: "ertaga ko'rishasizlar!!", meet0: "bugun ko'rishasizlar!! 💞",
    feelQ: "bugun kayfiyating qanday?", feelNote: "buni {him} ko'radi",
    feels: { love: ['yay!! men ham 🥰'], happy: ['men ham xursandman 😊'], meh: ["unda men bilan biroz o'tir 🤍"], tired: ['menga suyan… men yumshoqman 🧸'], sad: ["kel bu yoqqa. xohlagancha quchoqla 🤍"], angry: ['grr! kimni tishlay? 😤'] },
    forNow: '{him} aynan shu payt uchun xat qoldirgan 📬',
    owTitle: 'shunday paytda och…', ow: { missme: "meni sog'insang", sad: "xafa bo'lsang", cantsleep: 'uxlay olmasang', happy: "xursand bo'lsang", angry: 'mendan jahling chiqsa', lonely: "yolg'iz his qilsang" },
    owAsk: "hozir o'sha paytmi?", owYes: 'ha, ochaman 💌', owNo: 'hali emas', owNew: ['{him} senga keyinroq uchun xat qoldirdi 📬'],
    voiceTab: '🎙 ovoz', textTab: "✏️ so'z", voiceTap: 'bos va gapir', voiceStop: 'tugatish uchun bos', voiceListen: 'eshitish', voiceAgain: 'qaytadan', voiceSend: 'Yuborish 🎙',
    voiceFrom: '{him}ning ovozi', voiceSay: ['{him} aytganini yodlab oldim… eshit! 🎙'], micNo: 'avval mikrofonga ruxsat ber 🥺',
    listening: ['eshityapman… 👂', 'ha… ha… 🥰'],
    wearTitle: 'Kiyintirish 🎀', wearLocked: ["buni menga {him} sovg'a qilishi kerak 🙈", "{him}dan so'ra 😌"], wearSay: ['chiroylimanmi? 🥰', "voy, bu menmi?! 😳", 'zo\'r~ ✨'], wearNew: ['yangi kiyim!! 🥹', 'hozir kiysam maylimi?!'],
    wear: { bow: 'bantik', glasses: "yurakli ko'zoynak", scarf: 'sharf', santa: "qorbobo qalpog'i", flowers: 'gulchambar', crown: 'toj', party: "bayram qalpog'i", bunny: 'quyon quloqlari', halo: 'farishta halqasi', nightcap: "uyqu qalpog'i" },
    bellTitle: '{teddy} seni chaqirsinmi? 🔔', bellWhy: "{him} xat yozsa, quchoqlasa yoki sovg'a yuborsa, {teddy} senga aytadi. sahifa yopiq bo'lsa ham.",
    bellYes: 'ha, chaqir', bellLater: 'keyinroq', bellOn: 'yoqilgan. {teddy} seni topa oladi 💗', bellOff: "o'chirish", bellAsk: ['{him} yozganda seni chaqiraymi? 🔔'],
    bellDenied: "bu sahifa uchun bildirishnomalar yopilgan. brauzerda sayt sozlamalarini och (manzil yonidagi belgi) va bildirishnomalarga ruxsat ber.",
    bellInstall: "iPhone'da avval sahifani bosh ekranga qo'sh: Ulashish ⬆️, keyin \"Bosh ekranga qo'shish\", so'ng o'sha yerdan och.",
    bellNone: "bu brauzerda ishlamaydi. sahifani Chrome yoki Safari'da och.",
  },
  ru: {
    _her: 'солнышко', _him: 'любимый', _himG: 'любимого', _teddy: 'Мишка',
    title: 'для тебя, {her} 💗',
    hint: 'зажми, чтобы обнять · погладь по голове · быстро тапай, чтобы пощекотать',
    writeTitle: 'Написать 💌', writePh: 'напиши что-нибудь милое…', send: 'Отправить 💌',
    photoTitle: 'Показать фото 📸', captionPh: 'подпись (необязательно)', sendPhoto: 'Отправить 📸',
    sent: ['отправил! скоро прочитает 🥰', 'доставлено с любовью 💌'],
    photoSay: ['ого!! 😳', 'это мне?!', 'какая красота! сейчас отправлю 💗'],
    letters: 'Письма 💌', noLetters: 'пока нет писем', from: 'от {himG} 💗', close: 'закрыть',
    giftFrom: 'подарок от {himG}!', tapOpen: 'нажми, чтобы открыть', secretHint: 'одноразовая записка… исчезнет после прочтения 🤫', secretGone: 'её больше нет ✨',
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
    letterSay: ['письмо от {himG}! 💌'],
    err: 'ой, попробуй ещё раз',
    greetMorning: ['доброе утро, {her} ☀️', 'утро!! я встал пораньше ради тебя 🥰'],
    greetNight: ['привет, {her}… не спится? 🌙', 'ты пришла пожелать спокойной ночи? 🥹', 'псс… привет, {her} ⭐'],
    wake: ['мм? о, это ты 🥱💗', 'ты мне как раз снилась…', 'ещё пять минуточек… ладно, привет 🥰'],
    lullaby: ['наша песенка… 🌙', 'пора баиньки~'],
    together: ['вы прямо сейчас обнимаете друг друга 🥹💞', 'на другом конце этих объятий {him} 💞'],
    hereNow: ['{him} сейчас здесь!! 💗', '{him} пришёл! 🥰'], here: '{him} здесь',
    hugged: ['тебя обнимает {him}! 🤗', '{him} обнимает тебя через меня 🤍'],
    kissed: ['чмок! это {him} 💋', '{him} тебя целует 🙈'],
    thinking: ['{him} сейчас думает о тебе 💭', 'псс… {him} скучает 💗'],
    away: 'пока тебя не было: {list}',
    day: 'вместе {n}-й день', meetIn: 'до встречи дней: {n}', meet1: 'завтра встреча!!', meet0: 'сегодня встреча!! 💞',
    feelQ: 'как твоё сердечко сегодня?', feelNote: 'это увидит {him}',
    feels: { love: ['ура!! и я 🥰'], happy: ['и мне от этого радостно 😊'], meh: ['тогда побудь со мной немножко 🤍'], tired: ['отдохни на мне… я мягкий 🧸'], sad: ['иди сюда. обнимай сколько хочешь 🤍'], angry: ['ррр! кого укусить? 😤'] },
    forNow: 'на такой случай есть письмо. оставил {him} 📬',
    owTitle: 'открой, когда…', ow: { missme: 'соскучишься по мне', sad: 'станет грустно', cantsleep: 'не сможешь уснуть', happy: 'будешь счастлива', angry: 'разозлишься на меня', lonely: 'станет одиноко' },
    owAsk: 'сейчас как раз такой момент?', owYes: 'да, открыть 💌', owNo: 'ещё нет', owNew: ['тебе письмо на потом. оставил {him} 📬'],
    voiceTab: '🎙 голос', textTab: '✏️ слова', voiceTap: 'нажми и говори', voiceStop: 'нажми, чтобы закончить', voiceListen: 'послушать', voiceAgain: 'заново', voiceSend: 'Отправить 🎙',
    voiceFrom: 'голос: {him}', voiceSay: ['я выучил, что сказал {him}… слушай! 🎙'], micNo: 'сначала разреши мне микрофон 🥺',
    listening: ['слушаю… 👂', 'угу… угу… 🥰'],
    wearTitle: 'Нарядить мишку 🎀', wearLocked: ['это мне должен подарить {him} 🙈', 'такое дарит только {him} 😌'], wearSay: ['я красивый? 🥰', 'ого, это я?! 😳', 'какой я нарядный~ ✨'], wearNew: ['обновка!! 🥹', 'можно надеть прямо сейчас?!'],
    wear: { bow: 'бантик', glasses: 'очки-сердечки', scarf: 'шарфик', santa: 'шапка Санты', flowers: 'венок', crown: 'корона', party: 'весёлый колпак', bunny: 'заячьи ушки', halo: 'нимб', nightcap: 'ночной колпак' },
    bellTitle: 'Пусть {teddy} зовёт тебя 🔔', bellWhy: 'придёт письмо, подарок или обнимашка, и {teddy} сразу скажет тебе. даже если страница закрыта.',
    bellYes: 'да, зови', bellLater: 'потом', bellOn: 'включено. {teddy} знает, как тебя найти 💗', bellOff: 'выключить', bellAsk: ['позвать тебя, когда придёт письмо? 🔔'],
    bellDenied: 'уведомления для этой страницы запрещены. открой настройки сайта в браузере (значок рядом с адресом) и разреши уведомления.',
    bellInstall: 'на iPhone сначала добавь страницу на экран «Домой»: «Поделиться» ⬆️, потом «На экран „Домой“», и открой оттуда.',
    bellNone: 'этот браузер так не умеет. открой страницу в Chrome или Safari.',
  },
};

let lang = 'en', names = {};
export function setLang(settings) {
  lang = T[settings.lang] ? settings.lang : 'en';
  const d = T[lang];
  names = { her: settings.herName || d._her, him: settings.hisName || d._him, himG: settings.hisName || d._himG, teddy: settings.teddyName || d._teddy };
  document.documentElement.lang = lang;
}
const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (m, k) => vars?.[k] ?? names[k] ?? m);
export function t(key, vars) {
  const v = T[lang][key] ?? T.en[key];
  return typeof v === 'string' ? fill(v, vars) : v;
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
export const giftName = (g) => (g.startsWith('wear-') ? T[lang].wear[g.slice(5)] : T[lang].gifts[g]) || g;
// a preset ("sad") or his own words
export const whenLabel = (l) => T[lang].ow[l] || l;
export const feel = (m) => fill(T[lang].feels[m][0]);
export const WEAR_GIFTS = { 'wear-flowers': '🌸', 'wear-crown': '👑', 'wear-party': '🥳', 'wear-bunny': '🐰', 'wear-halo': '😇', 'wear-nightcap': '🌙' };
export const FEEL_EMOJI = { love: '🥰', happy: '😊', meh: '😐', tired: '😴', sad: '🥺', angry: '😤' };
export const GIFT_EMOJI = { ...WEAR_GIFTS, tulip: '🌷', bouquet: '💐', chocolate: '🍫', strawberry: '🍓', cupcake: '🧁', balloon: '🎈', star: '⭐', ring: '💍', teddy: '🧸', kiss: '💋', letter: '💌', cake: '🎂' };
