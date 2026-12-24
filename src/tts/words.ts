// Text normalisation for the built-in voice: numbers, percentages and clock times become words.
// Hebrew numbers come out in a plain Latin spelling the Hebrew rules read phonetically. Latin text
// arrives in inscription style (capitals, interpuncts, Roman numerals) and is read in the classical way.

export type TtsLang = "en" | "es" | "de" | "fr" | "it" | "ru" | "he" | "la" | "oe" | "ko" | "ja" | "tl" | "haw";

const EN1 = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const EN10 = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
function en(n: number): string {
  if (n < 20) return EN1[n];
  if (n < 100) return EN10[Math.floor(n / 10)] + (n % 10 ? " " + EN1[n % 10] : "");
  if (n < 1000) return EN1[Math.floor(n / 100)] + " hundred" + (n % 100 ? " " + en(n % 100) : "");
  if (n < 1e6) return en(Math.floor(n / 1000)) + " thousand" + (n % 1000 ? " " + en(n % 1000) : "");
  return en(Math.floor(n / 1e6)) + " million" + (n % 1e6 ? " " + en(n % 1e6) : "");
}

const ES1 = "cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve".split(" ");
const ES10 = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const ES100 = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];
function es(n: number): string {
  if (n < 30) return ES1[n];
  if (n < 100) return ES10[Math.floor(n / 10)] + (n % 10 ? " y " + ES1[n % 10] : "");
  if (n === 100) return "cien";
  if (n < 1000) return ES100[Math.floor(n / 100)] + (n % 100 ? " " + es(n % 100) : "");
  if (n < 1e6) return (n < 2000 ? "mil" : es(Math.floor(n / 1000)) + " mil") + (n % 1000 ? " " + es(n % 1000) : "");
  return (n < 2e6 ? "un millón" : es(Math.floor(n / 1e6)) + " millones") + (n % 1e6 ? " " + es(n % 1e6) : "");
}

const DE1 = "null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn".split(" ");
const DE10 = ["", "", "zwanzig", "dreißig", "vierzig", "fünfzig", "sechzig", "siebzig", "achtzig", "neunzig"];
function de(n: number): string {
  if (n < 20) return DE1[n];
  if (n < 100) return (n % 10 ? (n % 10 === 1 ? "ein" : DE1[n % 10]) + "und" : "") + DE10[Math.floor(n / 10)];
  if (n < 1000) return (Math.floor(n / 100) === 1 ? "ein" : DE1[Math.floor(n / 100)]) + "hundert" + (n % 100 ? de(n % 100) : "");
  if (n < 1e6) return (Math.floor(n / 1000) === 1 ? "ein" : de(Math.floor(n / 1000))) + "tausend " + (n % 1000 ? de(n % 1000) : "");
  return (n < 2e6 ? "eine Million" : de(Math.floor(n / 1e6)) + " Millionen") + (n % 1e6 ? " " + de(n % 1e6) : "");
}

const FR1 = "zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf".split(" ");
const FR10 = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];
function fr(n: number): string {
  if (n < 20) return FR1[n];
  if (n < 100) {
    const t = Math.floor(n / 10);
    const u = n % 10;
    if (t === 7 || t === 9) return FR10[t] + (u === 1 && t === 7 ? " et " : "-") + FR1[10 + u];
    return FR10[t] + (u === 1 && t < 8 ? " et un" : u ? "-" + FR1[u] : t === 8 ? "s" : "");
  }
  if (n < 1000) return (Math.floor(n / 100) === 1 ? "cent" : FR1[Math.floor(n / 100)] + " cent") + (n % 100 ? " " + fr(n % 100) : "");
  if (n < 1e6) return (n < 2000 ? "mille" : fr(Math.floor(n / 1000)) + " mille") + (n % 1000 ? " " + fr(n % 1000) : "");
  return fr(Math.floor(n / 1e6)) + (n < 2e6 ? " million" : " millions") + (n % 1e6 ? " " + fr(n % 1e6) : "");
}

const IT1 = "zero uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici diciassette diciotto diciannove".split(" ");
const IT10 = ["", "", "venti", "trenta", "quaranta", "cinquanta", "sessanta", "settanta", "ottanta", "novanta"];
function it(n: number): string {
  if (n < 20) return IT1[n];
  if (n < 100) {
    const u = n % 10;
    const t = IT10[Math.floor(n / 10)];
    return u === 1 || u === 8 ? t.slice(0, -1) + IT1[u] : t + (u ? IT1[u] : "");
  }
  if (n < 1000) return (Math.floor(n / 100) === 1 ? "cento" : IT1[Math.floor(n / 100)] + "cento") + (n % 100 ? it(n % 100) : "");
  if (n < 1e6) return (n < 2000 ? "mille" : it(Math.floor(n / 1000)) + "mila") + " " + (n % 1000 ? it(n % 1000) : "");
  return (n < 2e6 ? "un milione" : it(Math.floor(n / 1e6)) + " milioni") + (n % 1e6 ? " " + it(n % 1e6) : "");
}

const RU1 = "ноль один два три четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать четырнадцать пятнадцать шестнадцать семнадцать восемнадцать девятнадцать".split(" ");
const RU10 = ["", "", "двадцать", "тридцать", "сорок", "пятьдесят", "шестьдесят", "семьдесят", "восемьдесят", "девяносто"];
const RU100 = ["", "сто", "двести", "триста", "четыреста", "пятьсот", "шестьсот", "семьсот", "восемьсот", "девятьсот"];
function ru(n: number, fem = false): string {
  if (n < 20) return fem && n === 1 ? "одна" : fem && n === 2 ? "две" : RU1[n];
  if (n < 100) return RU10[Math.floor(n / 10)] + (n % 10 ? " " + ru(n % 10, fem) : "");
  if (n < 1000) return RU100[Math.floor(n / 100)] + (n % 100 ? " " + ru(n % 100, fem) : "");
  if (n < 1e6) {
    const k = Math.floor(n / 1000);
    const l = k % 10;
    const word = k % 100 >= 11 && k % 100 <= 14 ? "тысяч" : l === 1 ? "тысяча" : l >= 2 && l <= 4 ? "тысячи" : "тысяч";
    return ru(k, true) + " " + word + (n % 1000 ? " " + ru(n % 1000) : "");
  }
  const m = Math.floor(n / 1e6);
  const l = m % 10;
  const word = m % 100 >= 11 && m % 100 <= 14 ? "миллионов" : l === 1 ? "миллион" : l >= 2 && l <= 4 ? "миллиона" : "миллионов";
  return ru(m) + " " + word + (n % 1e6 ? " " + ru(n % 1e6) : "");
}

// Hebrew, feminine counting forms, spelled the way the Hebrew rules read Latin letters
const HE1 = "efes akhat shtayim shalosh arba khamesh shesh sheva shmone tesha eser".split(" ");
const HE10 = ["", "eser", "esrim", "shloshim", "arbaim", "khamishim", "shishim", "shivim", "shmonim", "tishim"];
const HE100 = ["", "mea", "matayim", "shlosh meot", "arba meot", "khamesh meot", "shesh meot", "shva meot", "shmone meot", "tsha meot"];
function he(n: number): string {
  if (n <= 10) return HE1[n];
  if (n < 20) return (n === 12 ? "shteim" : HE1[n - 10]) + " esre";
  if (n < 100) return HE10[Math.floor(n / 10)] + (n % 10 ? " ve" + HE1[n % 10] : "");
  if (n < 1000) return HE100[Math.floor(n / 100)] + (n % 100 ? " " + he(n % 100) : "");
  if (n < 1e6) {
    const k = Math.floor(n / 1000);
    const w = k === 1 ? "elef" : k === 2 ? "alpayim" : k <= 10 ? he(k) + " alafim" : he(k) + " elef";
    return w + (n % 1000 ? " " + he(n % 1000) : "");
  }
  return he(Math.floor(n / 1e6)) + " milyon" + (n % 1e6 ? " " + he(n % 1e6) : "");
}

const LA1 = "nihil unus duo tres quattuor quinque sex septem octo novem decem undecim duodecim tredecim quattuordecim quindecim sedecim septendecim duodeviginti undeviginti".split(" ");
const LA10 = ["", "", "viginti", "triginta", "quadraginta", "quinquaginta", "sexaginta", "septuaginta", "octoginta", "nonaginta"];
const LA100 = ["", "centum", "ducenti", "trecenti", "quadringenti", "quingenti", "sescenti", "septingenti", "octingenti", "nongenti"];
function la(n: number): string {
  if (n < 20) return LA1[n];
  if (n < 100) return LA10[Math.floor(n / 10)] + (n % 10 ? " " + LA1[n % 10] : "");
  if (n < 1000) return LA100[Math.floor(n / 100)] + (n % 100 ? " " + la(n % 100) : "");
  if (n < 1e6) {
    const k = Math.floor(n / 1000);
    return (k === 1 ? "mille" : la(k) + " milia") + (n % 1000 ? " " + la(n % 1000) : "");
  }
  const m = Math.floor(n / 1e6);
  return (m === 1 ? "unus millio" : la(m) + " milliones") + (n % 1e6 ? " " + la(n % 1e6) : "");
}

/** the value of a Roman numeral as this app writes them (a bar over a letter multiplies it by a thousand),
 *  or null when the letters aren't a numeral written the usual way (so a word like DIC stays a word) */
const ROMAN: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
function toRoman(n: number): string {
  let r = "";
  for (const [v, sym] of ROMAN) while (n >= v) { r += sym; n -= v; }
  return r;
}
function plainRoman(s: string): number | null {
  if (!s) return 0;
  let n = 0;
  let i = 0;
  for (const [v, sym] of ROMAN) while (s.startsWith(sym, i)) { n += v; i += sym.length; }
  return i === s.length && toRoman(n) === s ? n : null;
}
export function romanValue(tok: string): number | null {
  const m = /^((?:[IVXLCDM]\u0305)*)([IVXLCDM]*)$/.exec(tok);
  if (!m || !tok) return null;
  const th = plainRoman(m[1].replace(/\u0305/g, ""));
  const rest = plainRoman(m[2]);
  if (th === null || rest === null) return null;
  return th * 1000 + rest;
}
/** Latin in inscription style → plain lower-case Latin with the numbers in words */
function latinWords(text: string): string {
  let s = text.replace(/[\u200b\u200e\u200f]/g, "").replace(/·/g, " ");
  // clock times: VI:XXX P.M.
  s = s.replace(/\b([IVX]+):([IVXLN]+)\s*(P\.M\.|A\.M\.)?/g, (all, h: string, m: string, ap?: string) => {
    const hh = romanValue(h);
    const mm = m === "N" ? 0 : romanValue(m);
    if (hh === null || mm === null) return all;
    return la(hh) + (mm ? " " + la(mm) : "") + (ap ? (ap[0] === "P" ? " post meridiem" : " ante meridiem") : "");
  });
  s = s.replace(/\bP\.M\./g, "post meridiem").replace(/\bA\.M\./g, "ante meridiem");
  // numerals, halves (II S), zero (N), millions (XII MILL.)
  s = s.replace(/(^|[^A-Z\u0305])((?:[IVXLCDM]\u0305?)+|N)(?:\s+(S))?(?:\s+(MILL\.?))?(?=$|[^A-Z\u0305])/g, (all, pre: string, tok: string, half?: string, mill?: string) => {
    const v = tok === "N" ? 0 : romanValue(tok);
    if (v === null) return all;
    return pre + la(v) + (half ? " et semis" : "") + (mill ? (v === 1 ? " millio" : " milliones") : "");
  });
  s = s.replace(/(^|[^A-Z])S(?=$|[^A-Z])/g, "$1semis");
  s = s.replace(/%/g, " per centum");
  return s.toLowerCase();
}

// Old English: "twā hund and hundseofontig" (the tens from seventy up take hund-)
const OE1 = "nāht ān twā þrēo fēower fīf siex seofon eahta nigon tīen endleofan twelf þrēotīene fēowertīene fīftīene siextīene seofontīene eahtatīene nigontīene".split(" ");
const OE10 = ["", "", "twēntig", "þrītig", "fēowertig", "fīftig", "siextig", "hundseofontig", "hundeahtatig", "hundnigontig"];
function oe(n: number): string {
  if (n < 20) return OE1[n];
  if (n < 100) return (n % 10 ? OE1[n % 10] + " and " : "") + OE10[Math.floor(n / 10)];
  if (n < 1000) return (Math.floor(n / 100) === 1 ? "hund" : OE1[Math.floor(n / 100)] + " hund") + (n % 100 ? " and " + oe(n % 100) : "");
  if (n < 1e6) return (Math.floor(n / 1000) === 1 ? "þūsend" : oe(Math.floor(n / 1000)) + " þūsend") + (n % 1000 ? " " + oe(n % 1000) : "");
  return oe(Math.floor(n / 1e6)) + " þūsend þūsenda" + (n % 1e6 ? " " + oe(n % 1e6) : "");
}


// Korean: Sino-Korean numbers in Hangul ("이백 칠십"); clock hours use the native numbers ("아홉 시")
const KO1 = ["영", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
function koSmall(n: number): string {
  const parts: string[] = [];
  const th = Math.floor(n / 1000), h = Math.floor(n / 100) % 10, t = Math.floor(n / 10) % 10, u = n % 10;
  if (th) parts.push((th > 1 ? KO1[th] : "") + "천");
  if (h) parts.push((h > 1 ? KO1[h] : "") + "백");
  if (t) parts.push((t > 1 ? KO1[t] : "") + "십" + (u ? KO1[u] : ""));
  else if (u) parts.push(KO1[u]);
  return parts.join(" ");
}
function ko(n: number): string {
  if (n === 0) return KO1[0];
  if (n >= 1e8) return koSmall(Math.floor(n / 1e8)) + "억" + (n % 1e8 ? " " + ko(n % 1e8) : "");
  const man = Math.floor(n / 1e4);
  const rest = n % 1e4;
  return [man ? (man === 1 ? "만" : koSmall(man) + "만") : "", rest ? koSmall(rest) : ""].filter(Boolean).join(" ");
}
const KO_HOURS = ["열두", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열", "열한", "열두"];

// Japanese, in kana (the voice reads kana; kanji go through a reading list)
const JA1 = ["", "いち", "に", "さん", "よん", "ご", "ろく", "なな", "はち", "きゅう"];
function jaSmall(n: number): string {
  const th = Math.floor(n / 1000), h = Math.floor(n / 100) % 10, t = Math.floor(n / 10) % 10, u = n % 10;
  let s = "";
  if (th) s += th === 1 ? "せん" : th === 3 ? "さんぜん" : th === 8 ? "はっせん" : JA1[th] + "せん";
  if (h) s += h === 1 ? "ひゃく" : h === 3 ? "さんびゃく" : h === 6 ? "ろっぴゃく" : h === 8 ? "はっぴゃく" : JA1[h] + "ひゃく";
  if (t) s += (t > 1 ? JA1[t] : "") + "じゅう";
  if (u) s += JA1[u];
  return s;
}
function ja(n: number): string {
  if (n === 0) return "ゼロ";
  if (n >= 1e8) return jaSmall(Math.floor(n / 1e8)) + "おく" + (n % 1e8 ? " " + ja(n % 1e8) : "");
  const man = Math.floor(n / 1e4);
  const rest = n % 1e4;
  return [man ? jaSmall(man) + "まん" : "", rest ? jaSmall(rest) : ""].filter(Boolean).join(" ");
}
const JA_H = ["れい", "いち", "に", "さん", "よ", "ご", "ろく", "しち", "はち", "く"];
const jaHour = (h: number) => (h < 10 ? JA_H[h] : (h >= 20 ? "にじゅう" : "じゅう") + (h % 10 ? JA_H[h % 10] : "")) + "じ";
function jaMinutes(m: number): string {
  const w = ja(m);
  const u = m % 10;
  if (u === 0) return w.replace(/じゅう$/, "じゅっ") + "ぷん";
  if (u === 1) return w.replace(/いち$/, "いっ") + "ぷん";
  if (u === 6) return w.replace(/ろく$/, "ろっ") + "ぷん";
  if (u === 8) return w.replace(/はち$/, "はっ") + "ぷん";
  return w + (u === 3 || u === 4 ? "ぷん" : "ふん");
}

// Tagalog: native numbers with the linker (dalawang daan, apat na raan); clock times the Spanish way (alas nuwebe y medya)
const TL1 = ["sero", "isa", "dalawa", "tatlo", "apat", "lima", "anim", "pito", "walo", "siyam"];
const TL_TEEN = ["sampu", "labing-isa", "labindalawa", "labintatlo", "labing-apat", "labinlima", "labing-anim", "labimpito", "labingwalo", "labinsiyam"];
const TL10 = ["", "", "dalawampu", "tatlumpu", "apatnapu", "limampu", "animnapu", "pitumpu", "walumpu", "siyamnapu"];
/** "dalawa" + "daan" → "dalawang daan"; "apat" + "daan" → "apat na raan" */
const tlLink = (w: string, unit: string) => (/[aeiou]$/.test(w) ? w + "ng " + unit : w + " na " + unit.replace(/^d/, "r"));
function tl(n: number): string {
  if (n < 10) return TL1[n];
  if (n < 20) return TL_TEEN[n - 10];
  if (n < 100) return TL10[Math.floor(n / 10)] + (n % 10 ? "'t " + TL1[n % 10] : "");
  if (n < 1000) {
    const h = Math.floor(n / 100);
    return (h === 1 ? "sandaan" : tlLink(TL1[h], "daan")) + (n % 100 ? " at " + tl(n % 100) : "");
  }
  if (n < 1e6) {
    const k = Math.floor(n / 1000);
    return (k === 1 ? "sanlibo" : tlLink(tl(k), "libo")) + (n % 1000 ? " " + tl(n % 1000) : "");
  }
  const m = Math.floor(n / 1e6);
  return tlLink(m === 1 ? "isa" : tl(m), "milyon") + (n % 1e6 ? " " + tl(n % 1e6) : "");
}
const TL_HOURS = ["alas dose", "ala una", "alas dos", "alas tres", "alas kuwatro", "alas singko", "alas sais", "alas siyete", "alas otso", "alas nuwebe", "alas diyes", "alas onse"];
const TL_MIN: Record<number, string> = { 5: "singko", 10: "diyes", 15: "kinse", 20: "beinte", 25: "beinte singko", 30: "y medya", 35: "trenta'y singko", 40: "kuwarenta", 45: "kuwarenta'y singko", 50: "singkuwenta", 55: "singkuwenta'y singko" };

// Hawaiian: ʻekahi … ʻumi, iwakālua, kanakolu…; tens and units joined with kūmā
const HAW1 = ["ʻole", "ʻekahi", "ʻelua", "ʻekolu", "ʻehā", "ʻelima", "ʻeono", "ʻehiku", "ʻewalu", "ʻeiwa"];
const HAW_STEM = ["", "kahi", "lua", "kolu", "hā", "lima", "ono", "hiku", "walu", "iwa"];
const HAW10 = ["", "ʻumi", "iwakālua", "kanakolu", "kanahā", "kanalima", "kanaono", "kanahiku", "kanawalu", "kanaiwa"];
function haw(n: number): string {
  if (n < 10) return HAW1[n];
  if (n < 100) return HAW10[Math.floor(n / 10)] + (n % 10 ? "kūmā" + HAW_STEM[n % 10] : "");
  if (n < 1000) {
    const h = Math.floor(n / 100);
    return (h === 1 ? "hoʻokahi" : HAW1[h]) + " haneli" + (n % 100 ? " " + haw(n % 100) : "");
  }
  if (n < 1e6) {
    const k = Math.floor(n / 1000);
    return (k === 1 ? "hoʻokahi" : haw(k)) + " kaukani" + (n % 1000 ? " " + haw(n % 1000) : "");
  }
  const m = Math.floor(n / 1e6);
  return (m === 1 ? "hoʻokahi" : haw(m)) + " miliona" + (n % 1e6 ? " " + haw(n % 1e6) : "");
}

/** languages that read a clock in their own pattern; h is 0–23 when no AM/PM was written */
const CLOCK: Partial<Record<TtsLang, (h: number, m: number, pm: boolean | null) => string>> = {
  ko: (h, m) => KO_HOURS[h % 12] + " 시" + (m ? " " + ko(m) + " 분" : ""),
  ja: (h, m, pm) => (pm === null ? "" : pm ? "ごご " : "ごぜん ") + jaHour(pm === null ? h : h % 12) + (m ? " " + jaMinutes(m) : ""),
  tl: (h, m, pm) => TL_HOURS[h % 12] + (m ? " " + (TL_MIN[m] ?? "at " + tl(m) + " minuto") : "") + (pm === null ? (h >= 18 || h < 4 ? " ng gabi" : "") : pm ? " ng gabi" : " ng umaga"),
  haw: (h, m, pm) => "hola " + haw(h % 12 || 12) + (m ? " " + haw(m) : "") + (pm === null ? (h >= 18 ? " o ke ahiahi" : "") : pm ? " o ke ahiahi" : " o ke kakahiaka"),
};
/** decimals read digit by digit (CJK) rather than as a number */
const DIGITWISE = new Set<TtsLang>(["ko", "ja"]);

const SAY: Record<TtsLang, (n: number) => string> = { en, es, de, fr, it, ru, he, la, oe, ko, ja, tl, haw };
const POINT: Record<TtsLang, string> = { en: "point", es: "coma", de: "Komma", fr: "virgule", it: "virgola", ru: "и", he: "nekuda", la: "et", oe: "and", ko: "점", ja: "てん", tl: "punto", haw: "kiko" };
const PERCENT: Record<TtsLang, string> = { en: "percent", es: "por ciento", de: "Prozent", fr: "pour cent", it: "per cento", ru: "процента", he: "akhuz", la: "per centum", oe: "on hundrede", ko: "퍼센트", ja: "パーセント", tl: "porsiyento", haw: "pākēneka" };
const DECIMAL: Record<TtsLang, "." | ","> = { en: ".", he: ".", es: ",", de: ",", fr: ",", it: ",", ru: ",", la: ".", oe: ".", ko: ".", ja: ".", tl: ".", haw: "." };

/** how a clock's AM / PM is read, where the letters wouldn't do */
const AMPM: Partial<Record<TtsLang, [string, string]>> = { oe: [" on morgen", " on ǣfen"] };

export function sayNumber(n: number, lang: TtsLang): string {
  return SAY[lang](Math.min(999_999_999, Math.max(0, Math.round(n))));
}

/** Numbers, percentages and times to words, and a few symbols, for the given language. */
export function normalise(text: string, lang: TtsLang): string {
  const dec = DECIMAL[lang];
  if (lang === "la") text = latinWords(text);
  let s = text.replace(/[​‎‏]/g, "").replace(/[·]/g, " ");
  // clock times: 9:30 PM, 21:30
  if (lang === "ko") s = s.replace(/%p/g, "% 포인트");
  s = s.replace(/(\d{1,2}):(\d{2})(?:\s*(AM|PM|A\.M\.|P\.M\.))?/gi, (_a, h: string, m: string, ap?: string) => {
    const hh = Number(h);
    const mm = Number(m);
    const own = CLOCK[lang];
    if (own) return own(hh, mm, ap ? /p/i.test(ap) : null) + " ";
    const words = sayNumber(hh, lang) + (mm ? " " + (mm < 10 && lang === "en" ? "oh " : "") + sayNumber(mm, lang) : lang === "en" && !ap ? " hundred" : "");
    return words + (ap ? (AMPM[lang] ? (/p/i.test(ap) ? AMPM[lang]![1] : AMPM[lang]![0]) : /p/i.test(ap) ? " P M" : " A M") : "");
  });
  // numbers with the language's grouping and decimal marks
  const group = dec === "." ? "," : "[.\\s\\u00a0\\u202f]";
  const re = new RegExp(`(\\d{1,3}(?:${group}\\d{3})+|\\d+)(?:\\${dec}(\\d+))?(\\s*%)?`, "g");
  s = s.replace(re, (_a, int: string, frac?: string, pc?: string) => {
    const whole = Number(int.replace(/[^\d]/g, ""));
    let out = sayNumber(whole, lang);
    if (frac) out += " " + POINT[lang] + " " + (frac.length <= 2 && !frac.startsWith("0") && !DIGITWISE.has(lang) ? sayNumber(Number(frac), lang) : frac.split("").map((d) => sayNumber(Number(d), lang)).join(" "));
    if (pc) out += " " + PERCENT[lang];
    return lang === "ja" ? ` ${out} ` : out;
  });
  s = s.replace(/%/g, " " + PERCENT[lang]);
  s = s.replace(/\bET\b/g, lang === "en" ? "Eastern" : "").replace(/[–—]/g, ", ").replace(/[«»"“”„]/g, "").replace(/\+/g, lang === "en" ? " plus " : " ");
  return s.replace(/\s+/g, " ").trim();
}
