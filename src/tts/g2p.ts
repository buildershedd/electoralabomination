// Letter-to-sound rules for the built-in voice. Rough by design (a small rule set per language plus
// a short list of English exceptions): good enough for a robot newsreader, not a linguist.
// Phonemes: vowels i I e E Q a A O o U u V @ 3 y 2 Y M; sonorants m n N J l L r w j;
// fricatives f v T D s z S Z x C h; plosives p b t d k g, the tap R and the glottal stop 7.
import type { TtsLang } from "./words.ts";
import { hawWord, jaToKana, kanaWord, koWord, tlWord } from "./g2pAsia.ts";

type Rule = { l: RegExp | null; m: string; r: RegExp | null; o: string[] };
type RuleSet = Map<string, Rule[]>;

/** "left|match|right|phonemes" lines → rules indexed by the match's first letter */
function rules(src: string): RuleSet {
  const out: RuleSet = new Map();
  for (const raw of src.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("//")) continue;
    const [l, m, r, o] = line.split("|");
    const rule: Rule = { l: l ? new RegExp(`(?:${l})$`) : null, m, r: r ? new RegExp(`^(?:${r})`) : null, o: o ? o.trim().split(/\s+/).filter(Boolean) : [] };
    const k = m[0];
    if (!out.has(k)) out.set(k, []);
    out.get(k)!.push(rule);
  }
  return out;
}

const V = "[aeiouyàáâäèéêëìíîïòóôöùúûü]";
const C = "[^aeiouyàáâäèéêëìíîïòóôöùúûü#]";

const EN = rules(`
|augh||O
|ai||e I
|ay||e I
|au||O
|aw||O
|are|#|A r
|ar||A r
|all||O l
|a|${C}e#|e I
|a|${C}es#|e I
|a|${C}ed#|e I
|a|${C}i${V}|e I
|a|tion|e I
${C}|a|#|@
|a||Q
|bb||b
|b||b
|ch||tS
|ck||k
|cc||k
|c|[eiy]|s
|c||k
|dg|[eiy]|dZ
|dd||d
|d||d
#${C}+|e|#|i
.|e|#|
|eau||o U
|ee||i
|ea||i
|eigh||e I
|ei||e I
|ey|#|i
|ey||e I
|ew||u
|er|#|@ r
|er|${C}|3
s|es|#|I z
x|es|#|I z
z|es|#|I z
ch|es|#|I z
sh|es|#|I z
${C}|es|#|z
[pkfsx]|ed|#|t
ch|ed|#|t
sh|ed|#|t
[td]|ed|#|I d
${C}|ed|#|d
|e|${C}e#|i
|e||E
|ff||f
|f||f
|gh||
|gg||g
#|g|et|g
#|g|iv|g
|g|[eiy]|dZ
|g||g
|h||h
|igh||a I
#${C}+|ie|#|a I
|ie||i
|ir||3
|i|${C}e#|a I
|i|${C}es#|a I
|i|${C}ed#|a I
|i|nd|a I
|i|ld|a I
|i|[aeou]|i
|i||I
|j||dZ
#|kn||n
|k||k
|ll||l
${C}|le|#|@ l
|l||l
|mm||m
|m||m
|ng|#|N
|ng|${C}|N
|nk||N k
|nn||n
|n||n
|ough||o U
|oo||u
|ou||a U
|ow|#|o U
|ow||a U
|oa||o U
|oi||O I
|oy||O I
|or||O r
|old||o U l d
|o|${C}e#|o U
|o|${C}es#|o U
|o|#|o U
|o||A
|ph||f
|pp||p
|p||p
|qu||k w
|q||k
|rr||r
|r||r
|sh||S
|sion||Z @ n
|ss||s
${V}|s|${V}|z
[bdgmnlrv]|s|#|z
${V}|s|#|z
|s||s
|tion||S @ n
|tch||tS
|th||T
|tt||t
|ture||tS @ r
|t||t
|ur||3
|u|${C}e#|u
|ue|#|u
|u||V
|v||v
#|wh||w
#|wr||r
|w||w
#|x||z
|x||k s
#|y||j
#${C}+|y|#|a I
|y|#|i
|y|${C}|I
|y||j
|zz||z
|z||z
`);

const EN_WORDS: Record<string, string> = {
  the: "D @", a: "@", an: "@ n", of: "V v", to: "t u", and: "Q n d", is: "I z", in: "I n", on: "A n", for: "f O r", with: "w I T", by: "b a I",
  that: "D Q t", "that's": "D Q t s", this: "D I s", there: "D E r", "there's": "D E r z", their: "D E r", these: "D i z", those: "D o U z",
  was: "w V z", what: "w V t", who: "h u", one: "w V n", two: "t u", three: "T r i", four: "f O r", five: "f a I v", six: "s I k s", seven: "s E v @ n",
  eight: "e I t", nine: "n a I n", ten: "t E n", eleven: "I l E v @ n", twelve: "t w E l v", twenty: "t w E n t i", thirty: "T 3 t i", forty: "f O r t i",
  fifty: "f I f t i", hundred: "h V n d r @ d", thousand: "T a U z @ n d", million: "m I l j @ n", percent: "p 3 s E n t", point: "p O I n t", points: "p O I n t s",
  vote: "v o U t", votes: "v o U t s", electoral: "I l E k t @ r @ l", election: "I l E k S @ n", president: "p r E z I d @ n t", presidency: "p r E z I d @ n s i",
  project: "p r @ dZ E k t", projection: "p r @ dZ E k S @ n", projections: "p r @ dZ E k S @ n z", ticket: "t I k I t", tickets: "t I k I t s",
  ahead: "@ h E d", lead: "l i d", leads: "l i d z", count: "k a U n t", counted: "k a U n t I d", state: "s t e I t", states: "s t e I t s",
  night: "n a I t", tonight: "t @ n a I t", evening: "i v n I N", welcome: "w E l k @ m", polls: "p o U l z", close: "k l o U z", about: "@ b a U t",
  closely: "k l o U s l i", campaigns: "k Q m p e I n z", says: "s E z", say: "s e I", have: "h Q v", way: "w e I", "we'll": "w i l", know: "n o U",
  right: "r a I t", "it's": "I t s", almost: "O l m o U s t", eye: "a I", could: "k U d", either: "i D @ r", none: "n V n", should: "S U d",
  expect: "I k s p E k t", some: "s V m", quick: "k w I k", more: "m O r", come: "k V m", path: "p Q T", through: "T r u", over: "o U v @ r",
  numbers: "n V m b @ r z", even: "i v @ n", every: "E v r i", "wouldn't": "w U d @ n t", "we're": "w i r", no: "n o U", new: "n u", now: "n a U",
  goes: "g o U z", put: "p U t", so: "s o U", popular: "p A p j @ l @ r", amendment: "@ m E n d m @ n t", house: "h a U s", choose: "tS u z",
  our: "a U r", coverage: "k V v @ r I dZ", thank: "T Q N k", you: "j u", good: "g U d", "i'm": "a I m", i: "a I", are: "A r", fighting: "f a I t I N",
  takes: "t e I k s", ballot: "b Q l @ t", most: "m o U s t", both: "b o U T", watching: "w A tS I N", waiting: "w e I t I N", "can't": "k Q n t",
  heart: "h A r t", wait: "w e I t", "won't": "w o U n t", supposed: "s @ p o U z d", nobody: "n o U b A d i", history: "h I s t @ r i",
  historic: "h I s t O r I k", landslide: "l Q n d s l a I d", unbelievable: "V n b @ l i v @ b @ l", stop: "s t A p", everything: "E v r i T I N",
  changed: "tS e I n dZ d", hands: "h Q n d z", ballgame: "b O l g e I m", here: "h I r", "here's": "h I r z", votes_: "v o U t s", sit: "s I t", down: "d a U n",
  big: "b I g", minute: "m I n I t", party: "p A r t i", parties: "p A r t i z", democratic: "d E m @ k r Q t I k", republican: "r I p V b l I k @ n",
  democrats: "d E m @ k r Q t s", republicans: "r I p V b l I k @ n z", libertarian: "l I b @ r t E r i @ n", green: "g r i n", reform: "r I f O r m",
  constitution: "k A n s t I t u S @ n", eastern: "i s t @ r n", district: "d I s t r I k t", flips: "f l I p s", flipped: "f l I p t", wins: "w I n z",
  illinois: "I l @ n O I", arkansas: "A r k @ n s O", kansas: "k Q n z @ s", iowa: "a I @ w @", ohio: "o U h a I o U", hawaii: "h @ w a I i",
  michigan: "m I S I g @ n", wisconsin: "w I s k A n s I n", georgia: "dZ O r dZ @", nevada: "n @ v Q d @", arizona: "Q r I z o U n @",
  washington: "w A S I N t @ n", connecticut: "k @ n E t I k @ t", massachusetts: "m Q s @ tS u s I t s", maine: "m e I n", hampshire: "h Q m p S @ r",
  carolina: "k Q r @ l a I n @", virginia: "v @ r dZ I n j @", oregon: "O r I g @ n", colorado: "k A l @ r Q d o U", utah: "j u t A", idaho: "a I d @ h o U",
  nebraska: "n @ b r Q s k @", missouri: "m I z U r i", louisiana: "l u i z i Q n @", texas: "t E k s @ s", florida: "f l O r I d @",
  alabama: "Q l @ b Q m @", mississippi: "m I s I s I p i", tennessee: "t E n @ s i", kentucky: "k E n t V k i", indiana: "I n d i Q n @",
  minnesota: "m I n @ s o U t @", montana: "m A n t Q n @", wyoming: "w a I o U m I N", dakota: "d @ k o U t @", oklahoma: "o U k l @ h o U m @",
  alaska: "@ l Q s k @", vermont: "v @ r m A n t", delaware: "d E l @ w E r", maryland: "m E r @ l @ n d", jersey: "dZ 3 z i", york: "j O r k",
  rhode: "r o U d", island: "a I l @ n d", columbia: "k @ l V m b i @", mexico: "m E k s I k o U", west: "w E s t", south: "s a U T", north: "n O r T",
  pennsylvania: "p E n s I l v e I n j @", california: "k Q l I f O r n j @", abomination: "@ b A m I n e I S @ n", news: "n u z", data: "d e I t @", desk: "d E s k",
};

const ES = rules(`
|á||a
|é||e
|í||i
|ó||o
|ú||u
|ü||w
|a||a
|e||e
|i|${V}|j
|i||i
|o||o
${"[gq]"}|u|[eéií]|
|u|[aeio]|w
|u||u
|b||b
|v||b
|ch||tS
|c|[eéiíy]|s
|c||k
|d||d
|f||f
|gu|[eéií]|g
|g|[eéiíy]|x
|g||g
|h||
|j||x
|k||k
|ll||j
|l||l
|m||m
|ñ||n j
|n||n
|p||p
|qu||k
|rr||r r
|r||r
|s||s
|t||t
|w||w
|x||k s
|y|#|i
|y||j
|z||s
`);

const HE_LAT = rules(`
|kh||x
|ch||x
|sh||S
|tz||t s
|ts||t s
|á||a
|é||e
|í||i
|ó||o
|ú||u
|a||a
|e||e
|i||i
|o||o
|u||u
|b||b
|v||v
|c|[ei]|s
|c||k
|d||d
|f||f
|g||g
|h||h
|j||dZ
|k||k
|ll||l
|l||l
|m||m
|n||n
|p||p
|q||k
|r||r
|s||s
|t||t
|w||v
|x||k s
|y|${V}|j
|y||i
|z||z
`);

const IT = rules(`
|à||a
|è||E
|é||e
|ì||i
|ò||O
|ó||o
|ù||u
|a||a
|e||e
|i|[aeouàèéòóù]|j
|i||i
|o||o
|u|[aeio]|w
|u||u
|b||b
|ch||k
|cc|[eèéi]|tS
|ci|[aouàòóù]|tS
|c|[eèéi]|tS
|c||k
|d||d
|f||f
|gli||L
|gn||J
|gh||g
|gi|[aouàòóù]|dZ
|g|[eèéi]|dZ
|g||g
|h||
|j||j
|k||k
|l||l
|m||m
|n||n
|p||p
|qu||k w
|r||r
|sch||s k
|sc|[eèéi]|S
${V}|s|${V}|z
|s||s
|t||t
|v||v
|w||v
|x||k s
|y||i
|zz||t s
|z||t s
`);

const DE = rules(`
|tsch||tS
|sch||S
[aou]|ch||x
|chs||k s
|ch||C
|ck||k
|ph||f
|th||t
|tz||t s
|z||t s
|qu||k v
|v||f
|w||v
|j||j
|ß||s
#|s|[tp]|S
#|s|[aeiouäöü]|z
[aeiouäöü]|s|[aeiouäöü]|z
|ss||s
|s||s
|ei||a I
|ie||i
|eu||O I
|äu||O I
|au||a U
|ä||E
|ö||2
|ü||y
|er|#|@ r
|en|#|@ n
|e|#|@
|ee||e
|aa||a
|oo||o
[aeiouäöü]|h||
|h||h
|ig|#|I C
|g|#|k
|g||g
|d|#|t
|dt||t
|d||d
|b|#|p
|b||b
|a||a
|e||E
|i||I
|o||o
|u||U
|y||y
|ng||N
|nk||N k
|n||n
|m||m
|l||l
|r||r
|p||p
|t||t
|k||k
|c||k
|f||f
|x||k s
`);

const FR = rules(`
|et|#|e
|est|#|E
|eaux||o
|eau||o
|aux||o
|au||o
|oin||w E N
|oi||w a
|ou||u
|où||u
|aim|${C}|E N
|ain|${C}|E N
|ain|#|E N
|ein|${C}|E N
|ein|#|E N
|ai||E
|ei||E
|tion||s j o N
|an|${C}|A N
|an|#|A N
|am|${C}|A N
|en|${C}|A N
|en|#|A N
|em|${C}|A N
|on|${C}|o N
|on|#|o N
|om|${C}|o N
|in|${C}|E N
|in|#|E N
|im|${C}|E N
|un|${C}|E N
|un|#|E N
|eu||2
|œu||2
|ill|${V}|i j
${V}|il|#|j
|é||e
|è||E
|ê||E
|ë||E
|à||a
|â||a
|î||i
|ï||i
|ô||o
|û||y
|ù||y
|ç||s
|er|#|e
|ez|#|e
|es|#|
|e|#|
|e|${C}${C}|E
|e||@
|a||a
|i|${V}|j
|i||i
|o||o
|u||y
|y||i
|ch||S
|gn||J
|qu||k
|c|[eéèêiïy]|s
|c||k
|g|[eéèêiïy]|Z
|gu|[eéèêi]|g
|g|#|
|g||g
|j||Z
|h||
|th||t
|ph||f
${V}|s|${V}|z
|ss||s
|s|#|
|s||s
|t|#|
|t||t
|d|#|
|d||d
|x|#|
|x||k s
|z|#|
|z||z
|p|#|
|p||p
|b||b
|f||f
|k||k
|l||l
|m||m
|n||n
|r||r
|v||v
|w||w
`);

// Latin, classical (restored) pronunciation: C and G always hard, V as w before a vowel, AE as "ai",
// consonantal I as y. Text arrives in inscription style, so U is written V and has to be told apart.
// (the rule lines are split on "|", so these contexts are written as character classes)
const CE = "[^aeiouyàáâäèéêëìíîïòóôöùúûü]";
const LVL = "[#aeiouyàáâäèéêëìíîïòóôöùúûülrqg]";
const LA = rules(`
|qv|${V}|k w
|qu||k w
n|gv|${V}|g w
n|gu|${V}|g w
|ae||a j
|oe||o j
|av|${CE}|a w
|au|${CE}|a w
|ev|${CE}|e w
|eu|${CE}|e w
#|i|${V}|j
#|i|v${CE}|j
${V}|i|${V}|j
${LVL}|v|${V}|w
${LVL}|v|v${CE}|w
|v||u
|a||a
|e||e
|i||i
|o||o
|u||u
|y||y
|ch||k
|ph||p
|th||t
|rh||r
|c||k
|k||k
|g|n|N
|g||g
|h||h
|x||k s
|z||d z
|b|[st]|p
|b||b
|d||d
|f||f
|l||l
|m||m
|n|[cgkqx]|N
|n||n
|p||p
|r||r
|s||s
|t||t
`);
/** Latin stress: two syllables → the first; longer → the next-to-last when it's heavy (closed, or a
 *  diphthong) or likely long, else the one before. Vowel length isn't written, so short-looking I is the guess. */
function latinStress(ph: string[]): number {
  const vs = ph.map((p, i) => (isVowel(p) ? i : -1)).filter((i) => i >= 0);
  if (vs.length <= 2) return vs.length ? vs[0] : -1;
  const pen = vs[vs.length - 2];
  const last = vs[vs.length - 1];
  const cons = last - pen - 1;
  return cons >= 2 || ph[pen] !== "i" ? pen : vs[vs.length - 3];
}

const RU_MAP: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", ж: "Z", з: "z", и: "i", й: "j", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t",
  у: "u", ф: "f", х: "x", ц: "t s", ч: "tS", ш: "S", щ: "S", ъ: "", ы: "Y", ь: "", э: "E",
};
function ruWord(w: string): string[] {
  const out: string[] = [];
  const word = w.replace(/ого$/, "ово").replace(/его$/, "ево");
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    const prev = i ? word[i - 1] : "";
    const softStart = !prev || "аеёиоуыэюяьъ".includes(prev);
    if (ch === "е") out.push(...(softStart ? ["j", "e"] : ["e"]));
    else if (ch === "ё") out.push(...(softStart ? ["j", "o"] : ["o"]));
    else if (ch === "ю") out.push(...(softStart ? ["j", "u"] : ["u"]));
    else if (ch === "я") out.push(...(softStart ? ["j", "a"] : ["a"]));
    else if (RU_MAP[ch] !== undefined) out.push(...RU_MAP[ch].split(" ").filter(Boolean));
  }
  return out;
}

const HE_MAP: Record<string, string> = {
  ג: "g", ד: "d", ז: "z", ח: "x", ט: "t", ך: "x", ל: "l", מ: "m", ם: "m", נ: "n", ן: "n", ס: "s", ף: "f", צ: "t s", ץ: "t s", ק: "k", ר: "r", ש: "S", ת: "t",
};
function heWord(w: string): string[] {
  const out: string[] = [];
  const letters = [...w].filter((c) => /[א-ת]/.test(c));
  letters.forEach((ch, i) => {
    const first = i === 0;
    const last = i === letters.length - 1;
    const between = !first && !last;
    if (ch === "א" || ch === "ע") out.push(first ? "a" : "");
    else if (ch === "ב") out.push(first ? "b" : "v");
    else if (ch === "כ") out.push(first ? "k" : "x");
    else if (ch === "פ") out.push(first ? "p" : "f");
    else if (ch === "ה") out.push(last ? (i > 0 ? "a" : "h") : "h");
    else if (ch === "ו") out.push(first ? "v" : letters[i + 1] === "ו" ? "" : between || last ? "o" : "v");
    else if (ch === "י") out.push(first ? "j" : between || last ? "i" : "j");
    else out.push(HE_MAP[ch] ?? "");
  });
  // no vowel letters between two consonants: say an "a" there, as unpointed Hebrew mostly does
  const ph = out.flatMap((p) => p.split(" ").filter(Boolean));
  const res: string[] = [];
  ph.forEach((p, i) => {
    res.push(p);
    const next = ph[i + 1];
    if (next && !isVowel(p) && !isVowel(next) && !(p === "t" && next === "s") && i < ph.length - 1) res.push(i === 0 ? "e" : "a");
  });
  return res;
}

/**
 * Old English (West Saxon, as reconstructed): c and g turn soft (ch, y) next to front vowels, sc is
 * sh, cg is j, h inside a word is a throaty ch, and f, s, þ/ð are voiced between voiced sounds.
 * Stress falls on the first syllable, or the second after the prefixes ge- and be-.
 */
function oeWord(raw: string): Word {
  const w = raw
    .replace(/ċ/g, "1")
    .replace(/ġ/g, "2")
    .replace(/[āàá]/g, "a")
    .replace(/[ǣ]/g, "æ")
    .replace(/[ēé]/g, "e")
    .replace(/[īí]/g, "i")
    .replace(/[ōó]/g, "o")
    .replace(/[ūú]/g, "u")
    .replace(/[ȳý]/g, "y")
    .replace(/ƿ/g, "w")
    .replace(/[^a-zæþð12]/g, "");
  const vowel = (c?: string) => !!c && /[aeiouyæ]/.test(c);
  const front = (c?: string) => !!c && /[eiyæ]/.test(c);
  const voiced = (c?: string) => !!c && /[aeiouyælrmnwbdg2]/.test(c);
  const out: string[] = [];
  const V: Record<string, string> = { a: "A", æ: "Q", e: "e", i: "i", o: "o", u: "u", y: "y" };
  for (let i = 0; i < w.length; i++) {
    const c = w[i];
    const n = w[i + 1];
    const p = w[i - 1];
    if (c === n && !vowel(c)) continue; // double consonants
    if (vowel(c)) {
      const two = c + (n ?? "");
      if (two === "ea") (out.push("Q", "@"), i++);
      else if (two === "eo") (out.push("e", "o"), i++);
      else if (two === "ie") (out.push("i", "@"), i++);
      else if (two === "io") (out.push("i", "o"), i++);
      else out.push(V[c]);
      continue;
    }
    if (c === "s" && n === "c") {
      out.push("S");
      i++;
      continue;
    }
    if (c === "c" && n === "g") {
      out.push("dZ");
      i++;
      continue;
    }
    if (c === "n" && (n === "g" || n === "c")) {
      out.push("N");
      continue;
    }
    switch (c) {
      case "1":
        out.push("tS");
        break;
      case "2":
        out.push("j");
        break;
      case "c":
        out.push(front(n) || (front(p) && !vowel(n) && i === w.length - 1) ? "tS" : "k");
        break;
      case "g":
        out.push((i === 0 && front(n)) || (front(p) && !(n && /[aou]/.test(n))) ? "j" : "g");
        break;
      case "h":
        out.push(i === 0 || (n && /[wlrn]/.test(n) && i === 0) ? "h" : front(p) ? "C" : "x");
        break;
      case "f":
        out.push(voiced(p) && vowel(n) ? "v" : "f");
        break;
      case "s":
        out.push(vowel(p) && vowel(n) ? "z" : "s");
        break;
      case "þ":
      case "ð":
        out.push(voiced(p) && vowel(n) ? "D" : "T");
        break;
      case "x":
        out.push("k", "s");
        break;
      default:
        if (/[bdklmnprtwvz]/.test(c)) out.push(c);
        else if (c === "j") out.push("dZ");
        else if (c === "q") out.push("k");
    }
  }
  const vs = out.map((x, i) => (isVowel(x) ? i : -1)).filter((i) => i >= 0);
  const prefixed = /^(ge|be)/.test(w) && vs.length > 1;
  return { ph: out, stress: vs.length ? vs[prefixed ? 1 : 0] : -1 };
}

export const VOWELS = new Set(["i", "I", "e", "E", "Q", "a", "A", "O", "o", "U", "u", "V", "@", "3", "y", "2", "Y", "M"]);
export const isVowel = (p: string) => VOWELS.has(p);

function applyRules(set: RuleSet, word: string): string[] {
  const w = `#${word}#`;
  const out: string[] = [];
  let i = 1;
  while (i < w.length - 1) {
    const list = set.get(w[i]);
    let hit: Rule | null = null;
    if (list)
      for (const r of list) {
        if (!w.startsWith(r.m, i)) continue;
        if (r.l && !r.l.test(w.slice(0, i))) continue;
        if (r.r && !r.r.test(w.slice(i + r.m.length))) continue;
        hit = r;
        break;
      }
    if (hit) {
      out.push(...hit.o);
      i += hit.m.length;
    } else i++;
  }
  // doubled phonemes from doubled letters
  return out.filter((p, k) => !(k && p === out[k - 1] && !isVowel(p) && p !== "r"));
}

export interface Word {
  ph: string[];
  /** index into ph of the stressed vowel, -1 if none */
  stress: number;
}

function stressOf(ph: string[], lang: TtsLang | "en", accented: number): number {
  const vs = ph.map((p, i) => (isVowel(p) ? i : -1)).filter((i) => i >= 0);
  if (!vs.length) return -1;
  if (accented >= 0) return accented;
  if (lang === "en" || lang === "de") return vs[0];
  if (lang === "fr" || lang === "he") return vs[vs.length - 1];
  return vs.length > 1 ? vs[vs.length - 2] : vs[0];
}

/** Korean and Japanese: no word stress, but a phrase rises onto its second syllable */
function second(ph: string[]): Word {
  const vs = ph.map((p, i) => (isVowel(p) ? i : -1)).filter((i) => i >= 0);
  return { ph, stress: vs.length > 1 ? vs[1] : vs.length ? vs[0] : -1 };
}

/** One word to phonemes, in the language of its script (Latin-script names in Russian follow English). */
export function wordToPhonemes(raw: string, lang: TtsLang): Word {
  const w = raw.toLowerCase().replace(/[’']/g, "'");
  if (/[Ѐ-ӿ]/.test(w)) {
    const ph = ruWord(w.replace(/[^Ѐ-ӿ]/g, ""));
    return { ph, stress: stressOf(ph, "ru", -1) };
  }
  if (/[א-ת]/.test(w)) {
    const ph = heWord(w);
    return { ph, stress: stressOf(ph, "he", -1) };
  }
  if (/[\uac00-\ud7a3]/.test(w)) return second(koWord(w));
  if (/[\u3040-\u30ff]/.test(w)) return second(kanaWord(w.replace(/[^\u3040-\u30ff]/g, "")));
  if (lang === "oe") return oeWord(w);
  if (lang === "tl") {
    const ph = tlWord(w);
    return { ph, stress: stressOf(ph, "tl", -1) };
  }
  if (lang === "haw") return hawWord(w);
  const clean = w.replace(/[^a-zàáâäèéêëìíîïòóôöùúûüçñœß']/g, "");
  if (!clean) return { ph: [], stress: -1 };
  const useLang: TtsLang = lang === "ru" || lang === "ko" || lang === "ja" ? "en" : lang;
  if (useLang === "en") {
    const dict = EN_WORDS[clean] ?? EN_WORDS[clean.replace(/'s$/, "")];
    if (dict) {
      const ph = dict.split(" ");
      if (clean.endsWith("'s") && !EN_WORDS[clean]) ph.push("z");
      return { ph, stress: stressOf(ph, "en", -1) };
    }
    const ph = applyRules(EN, clean.replace(/'/g, ""));
    return { ph, stress: stressOf(ph, "en", -1) };
  }
  if (useLang === "la") {
    const ph = applyRules(LA, clean.replace(/'/g, ""));
    return { ph, stress: latinStress(ph) };
  }
  const set = useLang === "es" ? ES : useLang === "it" ? IT : useLang === "de" ? DE : useLang === "fr" ? FR : HE_LAT;
  const ph = applyRules(set, clean.replace(/'/g, ""));
  // a written accent marks the stress (Spanish, Italian)
  let accented = -1;
  if (useLang === "es" || useLang === "it") {
    const m = /[áéíóúàèìòù]/.exec(clean);
    if (m) {
      const before = applyRules(set, clean.slice(0, m.index + 1));
      accented = before.length - 1;
    }
  }
  return { ph, stress: stressOf(ph, useLang, accented) };
}

/** A sentence's words; punctuation becomes pauses ("," short, "." long). */
export type Pause = "," | "." | "?" | "!";
export function textToPhonemes(text: string, lang: TtsLang): (Word | Pause)[] {
  const out: (Word | Pause)[] = [];
  if (lang === "ja") text = jaToKana(text);
  for (const tok of text.split(/(\s+|[,;:、，；：]|[.!?。！？…]+)/)) {
    if (!tok || /^\s+$/.test(tok)) continue;
    if (/^[,;:、，；：]$/.test(tok)) out.push(",");
    else if (/^[.!?。！？…]+$/.test(tok)) out.push(/[?？]/.test(tok) ? "?" : /[!！]/.test(tok) ? "!" : ".");
    else for (const part of tok.split(/-/)) {
      const w = wordToPhonemes(part, lang);
      if (w.ph.length) out.push(w);
    }
  }
  return out;
}
