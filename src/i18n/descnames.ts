// The descriptive parts of place names, in each language. A county, city, town or precinct
// name like "Lake Charles", "Red River", "North Little Rock", "Poll 184", "Saint-Jean" or
// "Hamhung City" is split into its descriptive word and the proper name; the word is
// translated (in that language's word order) and the proper name is spelled the way the
// language adapts names (transliterated, or left alone). Latin and Old English have
// rules of their own, in classic.ts.
//
// Which words a language translates follows what its speakers do: the Romance languages,
// Tagalog and Hawaiian translate the
// geographical words too (Lago, Río, Isla, Monte, San, Ciudad de); German and Dutch, like
// Russian, Hebrew, Japanese, Korean and Chinese, keep geographical words in names and
// translate only administrative ones (county, district, polling place, municipality).
import type { ReadAs } from "./core.ts";
import { ADAPTED, saintName } from "./adapted.ts";

/** A template: {x} is the rest of the name, spelled for the language. */
type Tpl = string;
type Words = Partial<Record<Word, Tpl>>;
type Word =
  | "lake" | "river" | "island" | "islands" | "bay" | "valley" | "mount" | "falls" | "springs" | "beach" | "creek" | "hills" | "harbour" | "point" | "port" | "prairie" | "park" | "rock"
  | "city" | "county" | "parish" | "borough" | "municipality" | "district" | "division" | "subdivision" | "ward" | "township" | "poll" | "lot" | "census"
  | "saint" | "sainte" | "fort" | "north" | "south" | "east" | "west" | "new" | "little" | "big" | "grand" | "red" | "salt" | "green" | "white" | "black" | "upper" | "lower";

/** English words (and abbreviations) → the word they stand for, and whether it comes first. */
const PRE: Record<string, Word> = {
  lake: "lake", mount: "mount", mt: "mount", fort: "fort", ft: "fort", saint: "saint", st: "saint", sainte: "sainte", ste: "sainte", port: "port", point: "point",
  north: "north", south: "south", east: "east", west: "west", new: "new", little: "little", big: "big", grand: "grand", great: "grand", red: "red", salt: "salt",
  green: "green", white: "white", black: "black", upper: "upper", lower: "lower",
  poll: "poll", district: "district", division: "division", ward: "ward", township: "township", lot: "lot", precinct: "poll",
};
const POST: Record<string, Word> = {
  lake: "lake", lakes: "lake", river: "river", island: "island", islands: "islands", isle: "island", bay: "bay", valley: "valley", mountain: "mount", mountains: "mount",
  falls: "falls", springs: "springs", beach: "beach", creek: "creek", hills: "hills", hill: "hills", harbour: "harbour", harbor: "harbour", point: "point", prairie: "prairie",
  park: "park", rock: "rock", rocks: "rock", city: "city", county: "county", parish: "parish", borough: "borough", municipality: "municipality", district: "district",
  subdistrict: "subdivision", "subd.": "subdivision", township: "township", "census area": "census", ward: "ward",
};

/** Whole descriptive names translated as a unit, where the parts would read wrongly one by one. */
const WHOLE: Record<string, Partial<Record<ReadAs, string>>> = {
  "Little Rock": { fr: "Petite-Roche", es: "Pequeña Roca", it: "Piccola Roccia", pt: "Pequena Rocha", haw: "Pōhaku Liʻiliʻi", tl: "Munting Bato" },
  "North Little Rock": { fr: "Petite-Roche-Nord", es: "Pequeña Roca del Norte", it: "Piccola Roccia Nord", pt: "Pequena Rocha do Norte" },
  // a place to anchor: each language's own word for it
  Anchorage: { es: "Ancoraje", fr: "Ancrage", it: "Ancoraggio", pt: "Ancoragem", de: "Ankerplatz", nl: "Ankerplaats", tl: "Daungan", haw: "Kū Heleuma", sco: "Ankerage" },
  "Salt Lake City": { fr: "Salt Lake City", es: "Ciudad del Lago Salado", pt: "Cidade do Lago Salgado", it: "Città del Lago Salato", tl: "Lungsod ng Lawang Maalat", haw: "Kūlanakauhale Loko Paʻakai" },
  "Grand Rapids": { fr: "Grands-Rapides", es: "Grandes Rápidos", it: "Grandi Rapide", pt: "Grandes Corredeiras" },
  "Sioux Falls": { fr: "Chutes-Sioux", es: "Cataratas Sioux" },
  "Green Bay": { fr: "Baie-Verte", es: "Bahía Verde", it: "Baia Verde", pt: "Baía Verde" },
  "Baton Rouge": { es: "Bastón Rojo" },

  "Las Vegas": { fr: "Las Vegas" },



  "Colorado Springs": { es: "Manantiales de Colorado" },
  "Palm Springs": { es: "Manantiales de las Palmas" },
  "Hot Springs": { es: "Aguas Calientes", fr: "Sources-Chaudes", it: "Acque Calde", pt: "Águas Quentes" },



  "Great Falls": { es: "Grandes Cataratas", fr: "Grandes-Chutes" },
  "Twin Falls": { es: "Cataratas Gemelas" },

  "Atlantic City": { es: "Ciudad Atlántica" },
  "Rapid City": { es: "Ciudad Rápida" },

  "Prince George's": { fr: "Prince-George", es: "Príncipe Jorge" },
  "Queen Anne's": { es: "Reina Ana", fr: "Reine-Anne" },
  "Salt Lake": { es: "Lago Salado", fr: "Lac Salé", it: "Lago Salato", pt: "Lago Salgado" },







};

// ── the words, per language ─────────────────────────────────────────────────────
const ROMANCE_ES: Words = {
  lake: "Lago {x}", river: "Río {x}", island: "Isla {x}", islands: "Islas {x}", bay: "Bahía {x}", valley: "Valle de {x}", mount: "Monte {x}", falls: "Cataratas de {x}",
  springs: "Manantiales de {x}", beach: "Playa {x}", creek: "Arroyo {x}", hills: "Colinas de {x}", harbour: "Puerto {x}", point: "Punta {x}", port: "Puerto {x}", prairie: "Pradera {x}",
  park: "Parque {x}", city: "Ciudad de {x}", county: "Condado de {x}", parish: "Parroquia de {x}", borough: "Distrito de {x}", municipality: "Municipio de {x}",
  district: "Distrito {x}", division: "División {x}", subdivision: "Subdivisión {x}", ward: "Barrio {x}", township: "Municipio {x}", poll: "Mesa {x}", lot: "Lote {x}", census: "Área censal de {x}",
  saint: "San {x}", sainte: "Santa {x}", fort: "Fuerte {x}", north: "{x} del Norte", south: "{x} del Sur", east: "{x} del Este", west: "{x} del Oeste", new: "Nuevo {x}",
  upper: "Alto {x}", lower: "Bajo {x}",
};
const FR: Words = {
  lake: "Lac {x}", river: "Rivière {x}", island: "Île {x}", islands: "Îles {x}", bay: "Baie {x}", valley: "Vallée de {x}", mount: "Mont {x}", falls: "Chutes {x}",
  springs: "Sources {x}", beach: "Plage {x}", creek: "Ruisseau {x}", hills: "Collines {x}", harbour: "Havre {x}", point: "Pointe {x}", port: "Port-{x}", prairie: "Prairie {x}",
  park: "Parc {x}", city: "{x} City", county: "Comté de {x}", parish: "Paroisse de {x}", borough: "Arrondissement de {x}", municipality: "Municipalité de {x}",
  district: "District {x}", division: "Division {x}", subdivision: "Subdivision {x}", ward: "Quartier {x}", township: "Canton {x}", poll: "Bureau de vote {x}", lot: "Lot {x}", census: "Région de recensement de {x}",
  saint: "Saint-{x}", sainte: "Sainte-{x}", fort: "Fort-{x}", north: "{x}-Nord", south: "{x}-Sud", east: "{x}-Est", west: "{x}-Ouest", new: "Nouveau-{x}",
  upper: "Haut-{x}", lower: "Bas-{x}",
};
const IT: Words = {
  lake: "Lago {x}", river: "Fiume {x}", island: "Isola {x}", islands: "Isole {x}", bay: "Baia {x}", valley: "Valle di {x}", mount: "Monte {x}", falls: "Cascate {x}",
  springs: "Sorgenti di {x}", beach: "Spiaggia {x}", creek: "Torrente {x}", hills: "Colline di {x}", harbour: "Porto {x}", point: "Punta {x}", port: "Porto {x}", prairie: "Prateria {x}",
  park: "Parco {x}", city: "Città di {x}", county: "Contea di {x}", parish: "Parrocchia di {x}", borough: "Distretto di {x}", municipality: "Comune di {x}",
  district: "Distretto {x}", division: "Divisione {x}", subdivision: "Suddivisione {x}", ward: "Rione {x}", township: "Municipalità {x}", poll: "Seggio {x}", lot: "Lotto {x}", census: "Area censuaria di {x}",
  saint: "San {x}", sainte: "Santa {x}", fort: "Forte {x}", north: "{x} Nord", south: "{x} Sud", east: "{x} Est", west: "{x} Ovest", new: "Nuova {x}",
  upper: "Alto {x}", lower: "Basso {x}",
};
const PT: Words = {
  lake: "Lago {x}", river: "Rio {x}", island: "Ilha {x}", islands: "Ilhas {x}", bay: "Baía {x}", valley: "Vale de {x}", mount: "Monte {x}", falls: "Cataratas de {x}",
  springs: "Fontes de {x}", beach: "Praia {x}", creek: "Riacho {x}", hills: "Colinas de {x}", harbour: "Porto {x}", point: "Ponta {x}", port: "Porto {x}", prairie: "Pradaria {x}",
  park: "Parque {x}", city: "Cidade de {x}", county: "Condado de {x}", parish: "Paróquia de {x}", borough: "Distrito de {x}", municipality: "Município de {x}",
  district: "Distrito {x}", division: "Divisão {x}", subdivision: "Subdivisão {x}", ward: "Bairro {x}", township: "Município {x}", poll: "Secção de voto {x}", lot: "Lote {x}", census: "Área censitária de {x}",
  saint: "São {x}", sainte: "Santa {x}", fort: "Forte {x}", north: "{x} do Norte", south: "{x} do Sul", east: "{x} do Leste", west: "{x} do Oeste", new: "Nova {x}",
  upper: "Alto {x}", lower: "Baixo {x}",
};
const DE: Words = {
  county: "Kreis {x}", parish: "Kirchspiel {x}", borough: "Bezirk {x}", lake: "{x}see", river: "{x}fluss", islands: "{x}inseln", island: "{x}insel", bay: "{x}bucht",
  municipality: "Gemeinde {x}", district: "Distrikt {x}", division: "Division {x}", subdivision: "Unterbezirk {x}", ward: "Stadtbezirk {x}",
  township: "Township {x}", poll: "Wahllokal {x}", lot: "Parzelle {x}", census: "Zensusgebiet {x}",
  north: "Nord-{x}", south: "Süd-{x}", east: "Ost-{x}", west: "West-{x}", city: "{x} City",
};
const NL: Words = {
  county: "Graafschap {x}", parish: "Kerspel {x}", borough: "Arrondissement {x}", lake: "{x}meer", river: "{x}rivier", islands: "{x}eilanden", island: "{x}eiland", bay: "{x}baai",
  municipality: "Gemeente {x}", district: "District {x}", division: "Divisie {x}", subdivision: "Subdivisie {x}", ward: "Wijk {x}", township: "Township {x}",
  poll: "Stembureau {x}", lot: "Kavel {x}", census: "Censusgebied {x}", north: "Noord-{x}", south: "Zuid-{x}", east: "Oost-{x}", west: "West-{x}",
};
const SCO: Words = {
  lake: "Loch {x}", creek: "{x} Burn", hills: "{x} Braes", little: "Wee {x}", big: "Muckle {x}", county: "{x} Coonty", municipality: "{x} Burgh", ward: "{x} Waird",
  poll: "Pollin Place {x}", district: "Destrict {x}", division: "Diveesion {x}", north: "North {x}", south: "Sooth {x}", east: "Aist {x}", west: "Wast {x}",
};
const TL: Words = {
  lake: "Lawa ng {x}", river: "Ilog {x}", island: "Pulo ng {x}", islands: "Kapuluan ng {x}", bay: "Look ng {x}", valley: "Lambak ng {x}", mount: "Bundok {x}", falls: "Talon ng {x}",
  beach: "Dalampasigan ng {x}", city: "Lungsod ng {x}", county: "Kondado ng {x}", parish: "Parokya ng {x}", municipality: "Bayan ng {x}", district: "Distrito {x}",
  division: "Dibisyon {x}", ward: "Purok {x}", poll: "Presinto {x}", lot: "Lote {x}", saint: "San {x}", sainte: "Santa {x}", fort: "Kuta ng {x}",
  north: "Hilagang {x}", south: "Timog na {x}", east: "Silangang {x}", west: "Kanlurang {x}", new: "Bagong {x}",
};
const HAW: Words = {
  lake: "Loko {x}", river: "Kahawai {x}", island: "Mokupuni ʻo {x}", islands: "Pae Moku ʻo {x}", bay: "Kai Kūono ʻo {x}", valley: "Awāwa ʻo {x}", mount: "Mauna {x}",
  falls: "Wailele ʻo {x}", beach: "Kahakai ʻo {x}", city: "Kūlanakauhale ʻo {x}", county: "Kalana ʻo {x}", municipality: "Kaona ʻo {x}", district: "Moku {x}",
  poll: "Wahi Koho {x}", division: "Mahele {x}", ward: "Apana {x}", lot: "Ka ʻĀpana {x}", north: "{x} ʻĀkau", south: "{x} Hema", east: "{x} Hikina", west: "{x} Komohana", new: "{x} Hou",
};
const JAM: Words = { north: "Naat {x}", south: "Sout {x}", east: "Iis {x}", west: "Wes {x}", new: "Nyuu {x}" };
const GUL: Words = { north: "Nort {x}", south: "Sout {x}", west: "Wes {x}", new: "Nyew {x}", islands: "{x} Islan dem", island: "{x} Islan" };
// scripts that keep proper names as they sound: only the administrative words change
const RU: Words = {
  county: "округ {x}", parish: "приход {x}", borough: "боро {x}", municipality: "муниципалитет {x}", district: "район {x}", division: "округ {x}", subdivision: "подрайон {x}",
  ward: "квартал {x}", township: "тауншип {x}", poll: "участок {x}", lot: "лот {x}", census: "зона переписи {x}",
};
const HE: Words = {
  borough: "בורו {x}", county: "מחוז {x}", parish: "קהילה {x}", municipality: "עיריית {x}", district: "אזור {x}", division: "אגף {x}", subdivision: "תת־אזור {x}", ward: "רובע {x}",
  township: "טאונשיפ {x}", poll: "קלפי {x}", lot: "חלקה {x}", census: "אזור מפקד {x}",
};
const JA: Words = {
  borough: "{x}バラ", city: "{x}市", county: "{x}郡", parish: "{x}郡", municipality: "{x}町", district: "第{x}区", division: "第{x}区画", subdivision: "{x}小区", ward: "{x}区",
  township: "{x}タウンシップ", poll: "第{x}投票所", lot: "{x}番区画",
};
const KO: Words = {
  borough: "{x} 버러", city: "{x}시", county: "{x} 군", parish: "{x} 군", municipality: "{x} 읍", district: "제{x}구", division: "제{x}구획", subdivision: "{x} 소구역", ward: "{x}구",
  township: "{x} 타운십", poll: "제{x}투표소", lot: "{x}번 구획",
};
const ZH: Words = {
  borough: "{x}自治市", city: "{x}市", county: "{x}县", parish: "{x}堂区", municipality: "{x}镇", district: "第{x}区", division: "第{x}分区", subdivision: "{x}小区", ward: "{x}区",
  township: "{x}镇区", poll: "第{x}投票站", lot: "第{x}地块",
};
const PY: Words = {
  borough: "{x} Zìzhìshì", city: "{x} Shì", county: "{x} Xiàn", parish: "{x} Tángqū", municipality: "{x} Zhèn", district: "Dì {x} Qū", division: "Dì {x} Fēnqū", subdivision: "{x} Xiǎoqū", ward: "{x} Qū",
  township: "{x} Zhènqū", poll: "Dì {x} Tóupiàozhàn", lot: "Dì {x} Dìkuài",
};

const BY: Partial<Record<ReadAs, Words>> = { es: ROMANCE_ES, fr: FR, it: IT, pt: PT, de: DE, nl: NL, sco: SCO, tl: TL, haw: HAW, jam: JAM, gul: GUL, ru: RU, he: HE, ja: JA, ko: KO, zh: ZH, py: PY };
/** Numbered divisions read the number in place of a name; these words never take a proper name. */
const NUMBERED = new Set<Word>(["poll", "district", "division", "ward", "lot", "subdivision"]);

function fill(tpl: Tpl, x: string, id: ReadAs): string {
  let out = tpl.replace("{x}", x);
  if (id === "fr") out = out.replace(/\bde le /g, "du ").replace(/\bde les /g, "des ").replace(/\bde (?=[AEIOUYÉÈÎÔaeiouy])/g, "d'");
  if (id === "es") out = out.replace(/\bde el /g, "del ");
  if (id === "pt") out = out.replace(/\bde o /g, "do ").replace(/\bde a /g, "da ");
  if (id === "it") out = out.replace(/\bdi il /g, "del ").replace(/\bdi la /g, "della ").replace(/\bdi l'/g, "dell'");
  return out.replace(/\s+/g, " ").trim();
}

/**
 * The name with its descriptive word translated, or "" when the language keeps it as it is.
 * `spell` writes the proper-name part the language's way (and is called recursively).
 */
export function describeName(name: string, id: ReadAs, spell: (s: string) => string): string {
  const whole = ADAPTED[name]?.[id] || WHOLE[name]?.[id] || saintName(name, id);
  if (whole) return whole;
  const words = BY[id];
  if (!words) return "";
  const norm = name.replace(/\bNo\.\s*/g, "").replace(/\s+/g, " ").trim();
  // "X County", "X River", "Hamhung City", "Census Area" …
  const lower = norm.toLowerCase();
  for (const [eng, w] of Object.entries(POST)) {
    if (!lower.endsWith(" " + eng) || !words[w]) continue;
    const rest = norm.slice(0, -eng.length - 1).trim();
    if (!rest) continue;
    return fill(words[w]!, spellPart(rest, id, spell, w), id);
  }
  // a geographical word on its own ("Lake", "Bay", "Prairie" counties)
  const solo = POST[lower] ?? PRE[lower];
  if (solo && words[solo] && !NUMBERED.has(solo) && /^\S*\{x\}\S*$|^\S+ \{x\}$|^\{x\} \S+$/.test(words[solo]!)) {
    const bare = words[solo]!.replace("{x}", "").replace(/[\s-]+$|^[\s-]+/g, "");
    if (bare) return bare.replace(/^(\S)/, (c) => c.toUpperCase());
  }
  // "Lake X", "Saint X", "North X", "Poll 12", "St. Louis" …
  const m = /^([A-Za-z]+)\.?[\s-]+(.+)$/.exec(norm);
  if (m) {
    const w = PRE[m[1].toLowerCase()];
    const rest = m[2].trim();
    if (w && words[w] && (!NUMBERED.has(w) || /^[\dA-Z]{1,4}$/.test(rest) || /^\d/.test(rest))) return fill(words[w]!, spellPart(rest, id, spell), id);
  }
  // a numbered division with nothing after it is left alone; "Unorganized" and friends too
  return "";
}

const ARTICLE: Partial<Record<ReadAs, [string, string, string]>> = { es: ["el ", "la ", "la "], pt: ["o ", "a ", "a "], it: ["il ", "la ", "l'"], fr: ["le ", "la ", "l'"] };
function spellPart(rest: string, id: ReadAs, spell: (s: string) => string, noun?: Word): string {
  if (/^[\d\s.,/-]+$/.test(rest)) return rest;
  const art = ARTICLE[id];
  const geo = POST[rest.toLowerCase()];
  if (noun && art && geo && !NUMBERED.has(geo) && BY[id]?.[geo]) {
    const word = describeName(rest, id, spell);
    if (word && !/\s/.test(word)) {
      const g = GENDER[id]?.[geo] ?? 0;
      const a = /^[AEIOUÉÎH]/.test(word) && art[2].endsWith("'") ? art[2] : art[g === 1 ? 1 : 0];
      return a + word;
    }
  }
  const adj = noun ? adjective(rest, id, noun) : "";
  if (adj) return adj;
  return describeName(rest, id, spell) || spell(rest);
}

// colour and size words before a geographical word ("Red River", "Clear Lake"), agreeing with it
const ADJ_EN = ["red", "white", "black", "green", "big", "little", "clear", "salt", "grand", "yellow", "blue", "long"] as const;
const ADJ: Partial<Record<ReadAs, Record<(typeof ADJ_EN)[number], string[]>>> = {
  es: { red: ["Rojo", "Roja"], white: ["Blanco", "Blanca"], black: ["Negro", "Negra"], green: ["Verde", "Verde"], big: ["Grande", "Grande"], little: ["Pequeño", "Pequeña"], clear: ["Claro", "Clara"], salt: ["Salado", "Salada"], grand: ["Grande", "Grande"], yellow: ["Amarillo", "Amarilla"], blue: ["Azul", "Azul"], long: ["Largo", "Larga"] },
  pt: { red: ["Vermelho", "Vermelha"], white: ["Branco", "Branca"], black: ["Negro", "Negra"], green: ["Verde", "Verde"], big: ["Grande", "Grande"], little: ["Pequeno", "Pequena"], clear: ["Claro", "Clara"], salt: ["Salgado", "Salgada"], grand: ["Grande", "Grande"], yellow: ["Amarelo", "Amarela"], blue: ["Azul", "Azul"], long: ["Longo", "Longa"] },
  it: { red: ["Rosso", "Rossa"], white: ["Bianco", "Bianca"], black: ["Nero", "Nera"], green: ["Verde", "Verde"], big: ["Grande", "Grande"], little: ["Piccolo", "Piccola"], clear: ["Chiaro", "Chiara"], salt: ["Salato", "Salata"], grand: ["Grande", "Grande"], yellow: ["Giallo", "Gialla"], blue: ["Azzurro", "Azzurra"], long: ["Lungo", "Lunga"] },
  fr: { red: ["Rouge", "Rouge"], white: ["Blanc", "Blanche"], black: ["Noir", "Noire"], green: ["Vert", "Verte"], big: ["Grand", "Grande"], little: ["Petit", "Petite"], clear: ["Clair", "Claire"], salt: ["Salé", "Salée"], grand: ["Grand", "Grande"], yellow: ["Jaune", "Jaune"], blue: ["Bleu", "Bleue"], long: ["Long", "Longue"] },
  tl: { red: ["Pula"], white: ["Puti"], black: ["Itim"], green: ["Berde"], big: ["Malaki"], little: ["Munti"], clear: ["Malinaw"], salt: ["Maalat"], grand: ["Dakila"], yellow: ["Dilaw"], blue: ["Asul"], long: ["Mahaba"] },
  haw: { red: ["ʻUlaʻula"], white: ["Keʻokeʻo"], black: ["ʻEleʻele"], green: ["ʻŌmaʻomaʻo"], big: ["Nui"], little: ["Liʻiliʻi"], clear: ["Maʻemaʻe"], salt: ["Paʻakai"], grand: ["Nui"], yellow: ["Melemele"], blue: ["Polū"], long: ["Lōʻihi"] },
  de: { red: ["Rot"], white: ["Weiß"], black: ["Schwarz"], green: ["Grün"], big: ["Groß"], little: ["Klein"], clear: ["Klar"], salt: ["Salz"], grand: ["Groß"], yellow: ["Gelb"], blue: ["Blau"], long: ["Lang"] },
  nl: { red: ["Rood"], white: ["Wit"], black: ["Zwart"], green: ["Groen"], big: ["Groot"], little: ["Klein"], clear: ["Helder"], salt: ["Zout"], grand: ["Groot"], yellow: ["Geel"], blue: ["Blauw"], long: ["Lang"] },
};
/** Grammatical gender of each geographical word's translation: 0 masculine, 1 feminine, 2 neuter. */
const GENDER: Partial<Record<ReadAs, Partial<Record<Word, number>>>> = {
  es: { river: 0, lake: 0, mount: 0, valley: 0, creek: 0, island: 1, bay: 1, beach: 1, point: 1, prairie: 1, harbour: 0, port: 0 },
  pt: { river: 0, lake: 0, mount: 0, valley: 0, creek: 0, island: 1, bay: 1, beach: 1, point: 1, prairie: 1, harbour: 0, port: 0 },
  it: { river: 0, lake: 0, mount: 0, valley: 1, creek: 0, island: 1, bay: 1, beach: 1, point: 1, prairie: 1, harbour: 0, port: 0 },
  fr: { river: 1, lake: 0, mount: 0, valley: 1, creek: 0, island: 1, bay: 1, beach: 1, point: 1, prairie: 1, harbour: 0, port: 0 },
};
function adjective(rest: string, id: ReadAs, noun: Word): string {
  const forms = ADJ[id]?.[rest.toLowerCase() as (typeof ADJ_EN)[number]];
  const g = GENDER[id]?.[noun];
  if (!forms || (g === undefined && forms.length > 1)) return "";
  return forms[Math.min(g ?? 0, forms.length - 1)];
}
