// Place names in Latin and Old English. The owner's rules, in the order they are tried:
//
//   1. The owner's own forms and the attested ones win (classicNames.ts): Ancoraticum, Londinium, Eoforwīc.
//   2. A name whose parts mean something is translated part by part, endings included: Anchor + -age is
//      Ancor- + -aticum; Little Rock is Petricula; Greenfield is Campus Viridis, Grēnefeld.
//   3. Any other name keeps its sound and takes a natural ending: Tokyo is Tocium, Seoul is Sevolum,
//      Fargo is Farga.
//
// Every Latin and Old English name lives in classicNames.ts; adapted.ts, descnames.ts and gazetteer.ts serve
// the other languages.
import { NAMES, PEOPLE, WORDS } from "./classicNames.ts";
import { saintName } from "./adapted.ts";

type Id = "la" | "oe";
type Gender = "m" | "f" | "n" | "mp" | "fp" | "np";
interface Noun { n: string; g: string; s: Gender }
interface Entry { noun?: Noun; adj?: string; oe: string }

const plain = (s: string) => s.replace(/ð/g, "d").replace(/Ð/g, "D").replace(/þ/g, "th").replace(/Þ/g, "Th").replace(/ø/g, "o").replace(/Ø/g, "O").replace(/ł/g, "l").replace(/Ł/g, "L").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/ı/g, "i").replace(/ß/g, "ss")
  .replace(/æ/g, "ae").replace(/ə/g, "a").normalize("NFD").replace(/\p{M}/gu, "").replace(/[ʻʼ’‘`]/g, "'");
const cap = (s: string) => s.replace(/^(\P{L}*)(\p{L})/u, (_, a: string, b: string) => a + b.toUpperCase());

// ── the tables ────────────────────────────────────────────────────────────────
interface Tables { names: Map<string, [string, string]>; words: Map<string, Entry>; people: Map<string, { la: string; g: string; oe: string }>; gen: Map<string, string>; kind: Map<string, Gender> }
let built: Tables | null = null;
function tables(): Tables {
  if (built) return built;
  const rows = (s: string) => s.trim().split("\n").map((l) => l.split("|"));
  const names = new Map<string, [string, string]>();
  for (const [k, la, oe] of rows(NAMES)) names.set(k, [la, oe]);
  for (const [k, v] of [...names]) if (!names.has(plain(k))) names.set(plain(k), v);
  const words = new Map<string, Entry>();
  const gen = new Map<string, string>();
  const kind = new Map<string, Gender>();
  for (const [k, noun, adj, oe] of rows(WORDS)) {
    const e: Entry = { oe };
    if (noun) {
      const [n, g, s] = noun.split(",");
      e.noun = { n, g, s: s as Gender };
      // Lacus is one lake before it is several
      if (!gen.has(n) || s.length === 1) {
        gen.set(n, g);
        kind.set(n, s as Gender);
      }
    }
    if (adj) e.adj = adj;
    words.set(k, e);
  }
  const people = new Map<string, { la: string; g: string; oe: string }>();
  for (const [k, la, oe] of rows(PEOPLE)) {
    const [n, g] = la.split(",");
    gen.set(n, g);
    for (const w of k.split(",")) people.set(w, { la: n, g, oe });
  }
  return (built = { names, words, people, gen, kind });
}

/** Spanish, Portuguese and French words in place names, by the English word they stand for. */
const ROMANCE: Record<string, string> = {
  rio: "river", grande: "big", gran: "big", campo: "field", campos: "fields", monte: "mount", montes: "mountains", puerto: "port", porto: "port", villa: "ville", vila: "ville", ciudad: "city", cidade: "city",
  nuevo: "new", nueva: "new", novo: "new", nova: "new", nouveau: "new", nouvelle: "new", blanca: "white", blanco: "white", branco: "white", branca: "white", negro: "black", negra: "black", preto: "black",
  verde: "green", rojo: "red", roja: "red", laguna: "lake", lagoa: "lake", lago: "lake", isla: "island", ilha: "island", agua: "water", aguas: "waters", caliente: "hot", calientes: "hot", tierra: "land",
  valle: "valley", vale: "valley", cruz: "cross", cruces: "cross", piedra: "stone", piedras: "rocks", pedra: "stone", pedras: "rocks", punta: "point", ponta: "point", boca: "mouth", barra: "mouth", costa: "coast",
  bahia: "bay", playa: "beach", praia: "beach", bosque: "wood", buena: "good", bueno: "good", boa: "good", bom: "good", bella: "fair", bello: "fair", bela: "fair", belo: "fair", feliz: "happy", viejo: "old", vieja: "old",
  velho: "old", velha: "old", alto: "high", alta: "high", altos: "heights", bajo: "low", baixo: "low", palmas: "palms", palma: "palm", paso: "pass", passo: "pass", paz: "peace", esperanza: "hope", esperanca: "hope", libertad: "freedom",
  liberdade: "freedom", castillo: "castle", torre: "tower", puente: "bridge", ponte: "bridge", salto: "falls", cachoeira: "falls", rey: "king", reina: "queen", sol: "sun", oro: "gold", ouro: "gold", plata: "silver", prata: "silver",
  union: "unity", uniao: "unity", victoria: "victory", vitoria: "victory", norte: "north", sur: "south", sul: "south", este: "east", leste: "east", oeste: "west", oriental: "east", occidental: "west", real: "royal", santo: "holy",
  vista: "view", mar: "sea", cabo: "cape", serra: "ridge", sierra: "ridge", cerro: "hill", mesa: "plain", flores: "flower", lobos: "wolf", leon: "lion", leones: "lion",
};

// ── Latin grammar, as far as names need it ────────────────────────────────────
const GI = { m: 0, f: 1, n: 2 } as const;
/** An adjective (given by its masculine) agreeing with a noun, in the nominative or the genitive. */
function agree(adj: string, s: Gender, genitive = false): string {
  const g = GI[s[0] as "m" | "f" | "n"];
  const many = s.length > 1;
  const end = (stem: string, one: string[], oneG: string[], all: string[], allG: string[]) => stem + (many ? (genitive ? allG : all) : genitive ? oneG : one)[g];
  if (adj === "Vetus") return end("Vet", ["us", "us", "us"], ["eris", "eris", "eris"], ["eres", "eres", "era"], ["erum", "erum", "erum"]);
  if (/ior$/.test(adj)) return end(adj.slice(0, -2), ["or", "or", "us"], ["oris", "oris", "oris"], ["ores", "ores", "ora"], ["orum", "orum", "orum"]);
  if (/is$/.test(adj)) return end(adj.slice(0, -2), ["is", "is", "e"], ["is", "is", "is"], ["es", "es", "ia"], ["ium", "ium", "ium"]);
  if (/ex$/.test(adj)) return end(adj.slice(0, -2), ["ex", "ex", "ex"], ["icis", "icis", "icis"], ["ices", "ices", "icia"], ["icium", "icium", "icium"]);
  if (/er$/.test(adj)) {
    const stem = adj === "Liber" ? adj : adj === "Silvester" ? "Silvestr" : adj.slice(0, -2) + "r";
    if (adj === "Silvester") return end(stem, ["is", "is", "e"], ["is", "is", "is"], ["es", "es", "ia"], ["ium", "ium", "ium"]);
    return !many && !genitive && g === 0 ? adj : end(stem, ["", "a", "um"], ["i", "ae", "i"], ["i", "ae", "a"], ["orum", "arum", "orum"]);
  }
  return end(adj.replace(/us$/, ""), ["us", "a", "um"], ["i", "ae", "i"], ["i", "ae", "a"], ["orum", "arum", "orum"]);
}
/** What gender a finished Latin name takes, by its ending. */
function genderOf(name: string): Gender {
  const w = name.split(/[\s-]/)[0];
  const known = tables().kind.get(w);
  if (known) return known;
  return /um$/.test(w) ? "n" : /ae$/.test(w) ? "fp" : /us$/.test(w) ? "m" : /i$/.test(w) ? "mp" : "f";
}
/** The genitive of a finished Latin name, or the name itself where its ending doesn't show one. */
function genitive(name: string): string {
  const { gen } = tables();
  const out: string[] = [];
  for (const w of name.split(" ")) {
    const known = gen.get(w);
    if (known) out.push(known);
    else if (w === "et" || /(?:polis|is|i)$/.test(w)) out.push(w);
    else if (/ior$/.test(w)) out.push(w + "is");
    else if (/ae$/.test(w)) out.push(w.slice(0, -2) + "arum");
    else if (/a$/.test(w)) out.push(w + "e");
    else if (/(?:us|um)$/.test(w)) out.push(w.slice(0, -2) + "i");
    else return name;
  }
  return out.join(" ");
}

// ── spelling a name that means nothing ────────────────────────────────────────
/** English and foreign endings that Latin has its own form of. */
const LA_END: [RegExp, string][] = [
  [/ville$/, "villa"], [/burgh?$/, "burgum"], [/(?:borough|boro)$/, "burgum"], [/bury$/, "buria"], [/polis$/, "polis"], [/port$/, "portus"], [/ford$/, "fordia"], [/field$/, "feldia"], [/land$/, "landia"],
  [/wood$/, "vudia"], [/mouth$/, "muthum"], [/town$/, "tonia"], [/ton$/, "tonia"], [/son$/, "sonia"], [/ham$/, "hamia"], [/(?:chester|cester)$/, "cestria"], [/caster$/, "castria"], [/(?:wich|wick)$/, "vicum"], [/worth$/, "vorthia"],
  [/ley$/, "leia"], [/stan$/, "stania"], [/abad$/, "abada"], [/(?:stadt|stad)$/, "stadium"], [/(?:pur|pore)$/, "pura"], [/sk$/, "scum"], [/berg$/, "berga"], [/heim$/, "hemium"], [/grad$/, "gradum"], [/o[vw]$/, "ovia"], [/mond$/, "mondia"],
];
const laLetters = (s: string) => s
  .replace(/kh/g, "ch").replace(/ck/g, "c").replace(/zh/g, "z").replace(/sh/g, "s").replace(/gh/g, "g").replace(/k/g, "c").replace(/q(?!u)/g, "c").replace(/(?<=[aeo])w(?=[^aeiouyw])/g, "u").replace(/w/g, "v").replace(/j(?=i)/g, "g").replace(/j/g, "i").replace(/oo/g, "u").replace(/ou/g, "u").replace(/ee/g, "e")
  .replace(/y(?=[aeiou])/g, "i").replace(/(?<=[aeiou])y/g, "i").replace(/(?<=[^aeiou])y$/g, "i").replace(/ii+/g, "i").replace(/vv/g, "v");
function laWord(raw: string): string {
  const s = plain(raw).toLowerCase().replace(/'/g, "");
  if (s.length < 3) return cap(laLetters(s));
  for (const [re, end] of LA_END) if (re.test(s) && s.replace(re, "").length > 1) return cap(laLetters(s.replace(re, "")) + end);
  const x = laLetters(s);
  if (/(?:a|ae|um|us)$/.test(x)) return cap(x);
  if (/ah$/.test(x)) return cap(x.slice(0, -1));
  if (/as$/.test(x)) return cap(x.slice(0, -1) + "e");
  if (/os$/.test(x)) return cap(x.slice(0, -2) + "i");
  if (/(?:es|is)$/.test(x) && x.length > 6) return cap(x);
  if (/o$/.test(x)) return cap(x.slice(0, -1) + "um");
  if (/u$/.test(x)) return cap(x.slice(0, -1) + "um");
  if (/[ei]$/.test(x)) return cap(x.replace(/[ei]+$/, "") + "ia");
  if (/(?:on|or|av|ev|iv)$/.test(x)) return cap(x + "ia");
  if (/(?:er|s|x|z)$/.test(x)) return cap(x + "ium");
  return cap(x + "um");
}

/** English endings turned back into the Old English words they come from. */
const OE_END: [RegExp, string][] = [
  [/(?:ville|town|ton)$/, "tūn"], [/(?:burgh|burg|borough|boro|grad|abad)$/, "burg"], [/bury$/, "byrig"], [/ford$/, "ford"], [/field$/, "feld"], [/wood$/, "wudu"], [/mouth$/, "mūþa"], [/land$/, "land"], [/port$/, "port"],
  [/bridge$/, "brycg"], [/church$/, "cirice"], [/water$/, "wæter"], [/stone$/, "stān"], [/(?<![ck])ham$/, "hām"], [/worth$/, "worþ"], [/(?:wich|wick)$/, "wīc"], [/(?:chester|cester|caster)$/, "ceaster"], [/(?:ley|leigh)$/, "lēah"], [/dale$/, "dæl"],
  [/hurst$/, "hyrst"], [/stead$/, "stede"], [/son$/, "sunu"], [/man$/, "mann"], [/smith$/, "smiþ"], [/hill$/, "hyll"], [/brook$/, "brōc"], [/burn$/, "burna"], [/gate$/, "geat"], [/haven$/, "hæfen"], [/shire$/, "scīr"], [/berg$/, "beorg"], [/by$/, "bȳ"],
];
const oeLetters = (s: string) => s
  .replace(/qu(?=[eiy])/g, "c").replace(/qu/g, "cw").replace(/sch/g, "sc").replace(/tch/g, "cc").replace(/ch(?=[aou])/g, "ce").replace(/ch/g, "c").replace(/dge?/g, (m) => (m === "dge" ? "cge" : m)).replace(/th/g, "þ").replace(/sh/g, "sc").replace(/ph/g, "f")
  .replace(/kh/g, "h").replace(/zh/g, "s").replace(/gh$/g, "h").replace(/ck/g, "cc").replace(/k/g, "c").replace(/q/g, "c").replace(/v/g, "f").replace(/j(?=i)/g, "g").replace(/j/g, "i").replace(/z/g, "s").replace(/ee/g, "ē").replace(/oo/g, "ō").replace(/aa/g, "ā");
function oeWord(raw: string): string {
  const s = plain(raw).toLowerCase().replace(/'/g, "");
  if (s.length < 3) return cap(oeLetters(s));
  const { people } = tables();
  for (const [re, end] of OE_END) {
    if (!re.test(s)) continue;
    const stem = s.replace(re, "");
    // (-son is a son in English surnames only: not in Rason or Hyeson)
    if (stem.length < 2 || (end === "sunu" && stem.length < 4 && !/^(?:hud|nel|wil|wat|edi|daw|law|sim|rob|ben|car|dob|gib|jac|jack|john|ma)$/.test(stem))) break;
    return cap((people.get(stem)?.oe ?? oeLetters(stem)) + end);
  }
  const x = oeLetters(s);
  if (/[^aeiou]o$/.test(x) || /io$/.test(x)) return cap(x.slice(0, -1) + "a");
  if (/(?:ey|ay)$/.test(s) && s.length > 4) return cap(x.slice(0, -2) + "ēg");
  if (/[^aeiou]y$/.test(x)) return cap(x.slice(0, -1) + "ig");
  return cap(x);
}
const spellWord = (w: string, id: Id) => (/^\P{L}*$/u.test(w) ? w : id === "la" ? laWord(w) : oeWord(w));

// ── names whose parts mean something ──────────────────────────────────────────
/** A built name: its text, its genitive, and the gender it takes. */
interface Built { la: string; g: string; s: Gender; oe: string; loose?: boolean }
/** Adjectives Old English keeps as a word of their own before a name. */
const APART = new Set(["north", "south", "east", "west", "new", "old", "big", "great", "grand", "little", "small", "upper", "lower"]);
const many: Record<string, string> = { micel: "micle", "lȳtel": "lȳtle", eald: "ealde" };

/** `mod` + `head` ("green" + "field"): Campus Viridis, Grēnefeld. */
function join(mod: string, head: string): Built | null {
  const { words } = tables();
  const m = words.get(mod);
  const h = words.get(head);
  if (!m || !h?.noun) return null;
  const { n, g, s } = h.noun;
  const la = m.adj ? agree(m.adj, s) : m.noun!.g;
  const laG = m.adj ? agree(m.adj, s, true) : m.noun!.g;
  const front = APART.has(mod) && !["ville", "town", "ton", "land", "port", "burg", "burgh", "boro", "borough", "bury", "ford", "field", "castle", "side", "haven", "ham"].includes(head);
  const oe = front ? `${cap(s.length > 1 ? many[m.oe] ?? m.oe : m.oe)} ${cap(h.oe)}` : cap(m.oe + h.oe);
  return { la: `${n} ${la}`, g: `${g} ${laG}`, s, oe };
}
/** A single word: a word of its own, or two run together (Rockford, Jamestown, Hillsboro). */
function single(w: string): Built | null {
  const { words, people } = tables();
  const e = words.get(w);
  if (e?.noun && !["ton", "ville", "boro", "burgh", "burg", "ham", "worth", "bury", "hurst", "stead", "mont"].includes(w)) return { la: e.noun.n, g: e.noun.g, s: e.noun.s, oe: cap(e.oe) };
  const who = people.get(w);
  if (who) return { la: who.la, g: who.g, s: "m", oe: who.oe };
  // Adams, Roberts, Phillips: Adam's
  const whose = /s$/.test(w) ? people.get(w.slice(0, -1)) : undefined;
  if (whose) return { la: whose.g, g: whose.g, s: "m", oe: oeGen(whose.oe) };
  for (let k = w.length - 3; k >= 2; k--) {
    const head = w.slice(k);
    const h = words.get(head);
    if (!h?.noun) continue;
    for (const first of [w.slice(0, k), w.slice(0, k).replace(/s$/, "")]) {
      if (first.length < 2) continue;
      if (words.has(first) && !["ton", "ville", "ham", "boro", "in"].includes(first)) {
        const b = join(first, head);
        if (b) return b;
      }
      const p = people.get(first);
      if (p) {
        const stem = /ae$/.test(p.g) ? p.g.slice(0, -1) : p.g.replace(/(?:is|i)$/, "") + "o";
        const oe = cap(oeGen(p.oe) + h.oe);
        if (/^(?:ton|town|ville)$/.test(head)) return { la: `${stem}polis`, g: `${stem}polis`, s: "f", oe };
        if (/^(?:burgh?|boro|borough|bury)$/.test(head)) return { la: `${stem}burgum`, g: `${stem}burgi`, s: "n", oe };
        return { la: `${h.noun.n} ${p.g}`, g: `${h.noun.g} ${p.g}`, s: h.noun.s, oe };
      }
    }
  }
  return null;
}
const oeGen = (s: string) => (/sunu$/.test(s) ? s.slice(0, -1) + "a" : /[ae]$/.test(s) ? s.slice(0, -1) + "an" : /s$/.test(s) ? s : s + "es");

const ADMIN: [RegExp, string, string][] = [
  [/ (?:County|Subd\.|Subdistrict)$/i, "Comitatus", "Hundred"], [/ Parish$/i, "Paroecia", "Prēostscīr"], [/ (?:City and )?Borough$/i, "Burgus", "Burhscīr"], [/ Municipality$/i, "Municipium", "Burhscipe"], [/ Census Area$/i, "Regio censualis", "Rīmland"],
  [/ Planning Region$/i, "Regio", "Land"], [/ Township$/i, "Pagus", "Tūnscipe"], [/ District$/i, "Regio", "Gemǣre"], [/ Ward$/i, "Vicus", "Weard"], [/ Province$/i, "Provincia", "Underrīce"],
];
/** Ranks and titles before a person's name: General Roca, Coronel Oviedo. */
const TITLES: [RegExp, string, string][] = [
  [/^General /, "Dux", "Heretoga"], [/^Coronel (?=\p{Lu})/u, "Tribunus", "Þūsendealdor"], [/^Com[ao]ndante /, "Praefectus", "Hēafodmann"], [/^(?:Capit[aá]n|Capitão) /, "Centurio", "Hundredealdor"], [/^Mariscal /, "Marescalcus", "Horsþegn"],
  [/^Ingeniero /, "Machinator", "Cræftwyrhta"], [/^Presiden(?:te|cia) /, "Praeses", "Foresittend"], [/^Doctor /, "Doctor", "Lārēow"], [/^Libertador /, "Liberator", "Ālīesend"],
];
const NUMBERED: [RegExp, string, string][] = [
  [/^(?:Poll|Precinct)$/i, "Sectio", "Stefnstōw"], [/^(?:District|Division)$/i, "Regio", "Gemǣre"], [/^(?:Subdivision|Subd\.)$/i, "Subdivisio", "Underdǣl"], [/^Ward$/i, "Vicus", "Weard"], [/^Lot$/i, "Sors", "Hlot"], [/^Township$/i, "Pagus", "Tūnscipe"],
];

/** A place's name in Latin or Old English (without the inscription style, which the caller adds). */
export function classicName(raw: string, id: Id): string {
  const name = raw.replace(/\bNo\.\s*/g, "").replace(/^Ft\.? /, "Fort ").replace(/^Mt\.? /, "Mount ").replace(/\s+/g, " ").trim();
  if (!name || /^\P{L}*$/u.test(name)) return raw;
  const { names, words, people } = tables();
  const col = id === "la" ? 0 : 1;
  const own = (names.get(name) ?? names.get(plain(name)))?.[col];
  if (own) return own;
  const saint = saintName(name, id);
  if (saint) return saint;
  let m: RegExpExecArray | null;
  // Poll 12, District 4, Lot 7
  if ((m = /^([A-Za-z.]+) (\d[\w-]*|[A-Z]{1,3})$/.exec(name))) for (const [re, la, oe] of NUMBERED) if (re.test(m[1])) return `${id === "la" ? la : oe} ${m[2]}`;
  for (const [re, la, oe] of ADMIN) if (re.test(name)) {
    const x = classicName(name.replace(re, ""), id);
    return id === "la" ? `${la} ${genitive(x)}` : `${x} ${oe}`;
  }
  for (const [re, la, oe] of TITLES) if (re.test(name)) return `${id === "la" ? la : oe} ${classicName(name.replace(re, ""), id)}`;
  if ((m = /^(.+?) and (.+)$/.exec(name))) return `${classicName(m[1], id)} ${id === "la" ? "et" : "and"} ${classicName(m[2], id)}`;
  // San, Santa, São, Saint: the saint's own name
  if ((m = /^(San|Santo|São|Sao|Sant|Saint|St\.?|Santa|Sainte|Ste\.?)[\s-]+(.+)$/i.exec(name))) {
    const she = /^(?:Santa|Sainte|Ste\.?)$/i.test(m[1]);
    const rest = m[2].split(/ (?=(?:de|del|da|do|dos|das|on|sur) )/i);
    const p = people.get(plain(rest[0]).toLowerCase());
    const who = p ? (id === "la" ? p.la : p.oe) : classicName(rest[0], id);
    const s = id === "la" ? `${she ? "Sancta" : "Sanctus"} ${who}` : `${she ? "Sancte" : "Sanct"} ${who}`;
    return rest[1] ? of(s, rest[1].replace(/^(?:de los|de las|de la|del|de|da|do|dos|das|on|sur) /i, ""), id) : s;
  }
  // an article inside the name says nothing: Puerto la Cruz
  if (/^\p{L}{3,} (?:la|las|los|el) \p{Lu}/u.test(name)) return classicName(name.replace(/ (?:la|las|los|el) (?=\p{Lu})/u, " "), id);
  const body = name.replace(/^(?:The|El|La|Los|Las|Le|Les|O|Os|As) (?=\p{L}{3})/u, "");
  if (body !== name) return classicName(body, id);
  // Santiago de Cuba, Ciudad del Este, Port of Spain
  if ((m = /^(.+?)[ -](?:[Dd]e [Ll]os|[Dd]e [Ll]as|[Dd]e [Ll]a|[Dd]el|[Dd]e|da|do|dos|das|du|des|di|della|of the|of|d')[ -]?(?=\p{Lu})(.+)$/u.exec(name))) return of(m[1], m[2], id);

  const toks = plain(name).toLowerCase().split(/[\s-]+/);
  const key = (t: string) => (words.has(t) ? t : ROMANCE[t] && words.has(ROMANCE[t]) ? ROMANCE[t] : "");
  const alone = toks.length === 1 ? single(toks[0]) : null;
  if (alone) return id === "la" ? alone.la : alone.oe;
  if (toks.length > 1) {
    const first = key(toks[0]);
    const last = key(toks[toks.length - 1]);
    const latin = !words.has(toks[0]) && !!ROMANCE[toks[0]];
    // two words that both mean something: Broken Bow, Cedar Falls, Rio Negro, Campo Verde
    if (toks.length === 2 && first && last) {
      const b = latin && words.get(first)?.noun ? join(last, first) : join(first, last);
      if (b) return id === "la" ? b.la : b.oe;
    }
    const cut = name.search(/[\s-]/);
    const lastCut = Math.max(name.lastIndexOf(" "), name.lastIndexOf("-"));
    // North, New, Little, Big and the like before a name
    const e = first ? words.get(first) : undefined;
    if (e && !e.noun && e.adj && !last) {
      const x = classicName(name.slice(cut + 1), id);
      if (id === "oe") return `${cap(e.oe)} ${x}`;
      const a = agree(e.adj, genderOf(x));
      return first === "new" ? `${a} ${x}` : `${x} ${a}`;
    }
    if (e && !e.noun && e.adj && last && toks.length > 2) {
      const x = classicName(name.slice(cut + 1), id);
      return id === "oe" ? `${cap(e.oe)} ${x}` : `${x} ${agree(e.adj, genderOf(x))}`;
    }
    // Lake Charles, Port Arthur, Rio Bravo; Powell River, Daytona Beach
    const h = first ? words.get(first)?.noun : undefined;
    if (h && !last) return under(h, words.get(first)!.oe, name.slice(cut + 1), id);
    const t = last ? words.get(last)?.noun : undefined;
    if (t && !["ton", "ham", "worth", "boro"].includes(last)) return under(t, words.get(last)!.oe, name.slice(0, lastCut), id);
  }
  // nothing in it to translate: each word by its sound, the last with the ending
  const parts = name.split(/([\s-]+)/);
  return parts.map((w, i) => (i % 2 ? w : id === "la" && i < parts.length - 1 && !words.has(w.toLowerCase()) && !people.has(w.toLowerCase()) ? cap(laLetters(plain(w).toLowerCase())) : (() => {
    const b = single(plain(w).toLowerCase());
    return b ? (id === "la" ? b.la : b.oe) : spellWord(w, id);
  })())).join("");
}
/** "Lake" and "Charles": Lacus Caroli, Ceorles Mere. */
function under(noun: Noun, oe: string, rest: string, id: Id): string {
  const { people } = tables();
  const x = classicName(rest, id);
  if (id === "la") return `${noun.n} ${genitive(x)}`;
  if (people.has(plain(rest).toLowerCase()) || /sunu$/.test(x)) return `${oeGen(x)} ${cap(oe)}`;
  return /\s/.test(x) || x.length > 9 ? `${x} ${cap(oe)}` : x + oe;
}
/** "A of B". */
function of(a: string, b: string, id: Id): string {
  const x = /^Sanct/.test(a) ? a : classicName(a, id);
  const y = classicName(b, id);
  return id === "la" ? `${x} ${genitive(y)}` : `${x} on ${y}`;
}
