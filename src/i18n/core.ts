// Translation: the current language, t() with {placeholders} and plural forms, locale-aware
// numbers (Roman numerals in Latin; Chinese numerals when that switch is on), place and party
// names, and right-to-left for Hebrew.
import { arabicText, romanInt, romanNum } from "./roman.ts";
import { en } from "./en.ts";
import { es } from "./es.ts";
import { de } from "./de.ts";
import { fr } from "./fr.ts";
import { it } from "./it.ts";
import { ru } from "./ru.ts";
import { he } from "./he.ts";
import { la } from "./la.ts";
import { oe } from "./oe.ts";
import { ko } from "./ko.ts";
import { ja } from "./ja.ts";
import { tl } from "./tl.ts";
import { haw } from "./haw.ts";
import { zh } from "./zh.ts";
import { py } from "./py.ts";
import { pt } from "./pt.ts";
import { nl } from "./nl.ts";
import { sco } from "./sco.ts";
import { chr } from "./chr.ts";
import { jam } from "./jam.ts";
import { gul } from "./gul.ts";
import { aave } from "./aave.ts";
import { PLACE_NAMES } from "./places.ts";
import type { PartyDef, RunResult } from "../engine/types.ts";
import { BUILTIN_PARTIES, ENTITIES } from "../data/base.ts";
import { ERA_PARTIES } from "../data/eras.ts";
import { localizeTemplateParty } from "../data/partyNames.ts";

export type Key = keyof typeof en;
export type Plural = { zero?: string; one?: string; two?: string; few?: string; many?: string; other: string };
export type Msg = string | Plural;
/** A language's catalog: every English key, a string where English has a string, plural forms where it has them. */
export type Catalog = { [K in Key]: (typeof en)[K] extends string ? string : Plural };
export type Vars = Record<string, string | number>;

export type Lang = "en" | "es" | "de" | "fr" | "it" | "ru" | "he" | "la" | "oe" | "ko" | "ja" | "tl" | "haw" | "zh" | "pt" | "nl" | "sco" | "chr" | "jam" | "gul" | "aave";
/** Pinyin is a reading of Chinese, not its own language. */
export type ReadAs = Lang | "py";
export interface LangInfo {
  id: Lang;
  /** the language's own name */
  name: string;
  /** used for numbers, plural rules and sorting */
  locale: string;
  rtl?: boolean;
}
export const LANGS: LangInfo[] = [
  { id: "en", name: "English", locale: "en-US" },
  { id: "es", name: "Español", locale: "es-US" },
  { id: "de", name: "Deutsch", locale: "de-DE" },
  { id: "fr", name: "Français", locale: "fr-FR" },
  { id: "it", name: "Italiano", locale: "it-IT" },
  { id: "ru", name: "Русский", locale: "ru-RU" },
  { id: "he", name: "עברית", locale: "he-IL", rtl: true },
  { id: "la", name: "Latina", locale: "en-US" },
  { id: "oe", name: "Ænglisc", locale: "en-US" },
  { id: "ko", name: "한국어", locale: "ko-KR" },
  { id: "ja", name: "日本語", locale: "ja-JP" },
  { id: "tl", name: "Tagalog", locale: "fil-PH" },
  { id: "haw", name: "ʻŌlelo Hawaiʻi", locale: "haw-US" },
  { id: "zh", name: "中文", locale: "zh-CN" },
  { id: "pt", name: "Português", locale: "pt-BR" },
  { id: "nl", name: "Nederlands", locale: "nl-NL" },
  { id: "sco", name: "Scots", locale: "en-US" },
  { id: "chr", name: "ᏣᎳᎩ", locale: "chr" },
  { id: "jam", name: "Jumiekan Patwa", locale: "en-US" },
  { id: "gul", name: "Gullah", locale: "en-US" },
  { id: "aave", name: "AAVE", locale: "en-US" },
];
export const CATALOGS: Record<Lang, Catalog> = { en: en as Catalog, es, de, fr, it, ru, he, la, oe, ko, ja, tl, haw, zh, pt, nl, sco, chr, jam, gul, aave };

let L: LangInfo = LANGS[0];
let cat: Catalog = CATALOGS.en;
let plurals = new Intl.PluralRules("en-US");
const numFmts = new Map<string, Intl.NumberFormat>();
/** Chinese shown in tone-marked Pinyin instead of characters. */
let pinyin = false;
/** Chinese numbers as 〇一二三… with ＋ － ％, instead of Arabic digits. */
let zhNumerals = false;
/** Latin numbers in Roman numerals. Off writes Arabic digits, in the running text too. */
let romanOn = true;
/** Latin inscription spelling: capitals, interpuncts, V for U, I for J. Off leaves the catalog's own spelling. */
let inscription = true;

export function textLang(): ReadAs {
  return L.id === "zh" && pinyin ? "py" : L.id;
}
export const latinInscription = () => L.id === "la" && inscription;
export const romanNumerals = () => L.id === "la" && romanOn;
export const chineseNumerals = () => L.id === "zh" && zhNumerals;
export function scriptState() {
  return { pinyin, zhNumerals, inscription, roman: romanOn };
}
export function setScript(o: { pinyin?: boolean; zhNumerals?: boolean; inscription?: boolean; roman?: boolean }) {
  if (o.pinyin !== undefined) pinyin = o.pinyin;
  if (o.zhNumerals !== undefined) zhNumerals = o.zhNumerals;
  if (o.inscription !== undefined) inscription = o.inscription;
  if (o.roman !== undefined) romanOn = o.roman;
  applyPresentation();
}

function htmlLang(): string {
  if (L.id === "oe") return "ang";
  if (L.id === "zh") return pinyin ? "zh-Latn" : "zh-Hans";
  if (L.id === "aave") return "en";
  return L.id;
}
function applyPresentation() {
  cat = textLang() === "py" ? py : CATALOGS[L.id];
  plurals = new Intl.PluralRules(L.id === "la" || L.id === "oe" ? "en-US" : L.locale);
  numFmts.clear();
  if (typeof document !== "undefined") {
    document.documentElement.lang = htmlLang();
    document.documentElement.dir = L.rtl ? "rtl" : "ltr";
    document.title = t("app.title");
  }
}

export function setLang(id: Lang | "py") {
  if (id === "py") {
    pinyin = true;
    id = "zh";
  }
  L = LANGS.find((x) => x.id === id) ?? LANGS[0];
  applyPresentation();
}
export const lang = () => L;
export const isLatin = () => L.id === "la";
/** Compare two names in the current language's alphabetical order. */
export const compareNames = (a: string, b: string) => a.localeCompare(b, L.locale);

/** The Latin catalog writes its own numbers in Roman numerals; with the switch off they are Arabic digits. */
const digitText = new Map<string, string>();
function ownNumerals(s: string): string {
  if (L.id !== "la" || romanOn) return s;
  let d = digitText.get(s);
  if (d === undefined) digitText.set(s, (d = arabicText(s)));
  return d;
}
const YEAR_VARS = new Set(["y", "year", "census"]);
/** Translate a key. Numbers in vars are formatted for the language; {n} also picks the plural form. */
/** A primary's night on the general's broadcast (Weekly Elections): what it calls electors are delegates,
 *  and the winner is a nominee. */
let delegateWords = false;
export const setDelegateWords = (on: boolean) => void (delegateWords = on);
const PRIMARY_WORDS: Partial<Record<Key, Key>> = { "n.ev": "n.delegates", "nb.presWin": "wk.nominee", "nb.presWinSub": "wk.withDelegates", "nb.sWin": "wk.sNominee", "nb.office": "wk.sNominee" };
/** a line about electors or the White House, which a primary's night leaves unsaid */
export const generalOnly = (key: Key) => /elector|White House|president|House will/i.test(JSON.stringify(en[key]));

export function t(key: Key, vars?: Vars): string {
  if (delegateWords) key = PRIMARY_WORDS[key] ?? key;
  const m = (cat[key] ?? en[key]) as Msg;
  let s: string;
  if (typeof m === "string") s = m;
  else {
    const n = Number(vars?.n ?? 0);
    const form = plurals.select(n) as keyof Plural;
    s = (n === 0 && m.zero) || m[form] || m.other;
  }
  s = ownNumerals(s);
  if (vars) s = s.replace(/\{(\w+)\}/g, (all, k: string) => {
    const v = vars[k];
    // a year comes as text, so no language groups its digits; Latin still writes it in its own numerals
    const year = romanNumerals() && typeof v === "string" && YEAR_VARS.has(k) && /^[12]\d{3}$/.test(v);
    return v === undefined ? all : typeof v === "number" || year ? fmt(Number(v)) : String(v);
  });
  return latinInscription() ? latinStyle(s) : s;
}
/** A translation without the Latin inscription style, for text people edit (a party's name in its field). */
export function tPlain(key: Key): string {
  const m = (cat[key] ?? en[key]) as Msg;
  return ownNumerals(typeof m === "string" ? m : m.other);
}

/** Capitalise the first letter (sentences that start with a lower-case party name). */
export const ucfirst = (s: string) => (s ? s[0].toLocaleUpperCase(L.locale) + s.slice(1) : s);

export { romanInt, romanNum };

// ---------- Latin: inscription style ----------

/** Classical inscription style: capitals, interpuncts between words, V for U, I for J. */
export function romanise(s: string): string {
  // line by line, so multi-line text (help screens) keeps its lines
  if (s.includes("\n")) return s.split("\n").map(romanise).join("\n");
  return s
    .replace(/^[\s·\u200b]+/, "")
    .replace(/[ \t\u00a0·\u200b]+/g, "·\u200b") // an invisible break after each interpunct lets lines wrap
    .replace(/·\u200b$/, "")
    .toUpperCase()
    .replace(/Æ/g, "AE")
    .replace(/Œ/g, "OE")
    .replace(/U/g, "V")
    .replace(/J/g, "I");
}
/** Inscription style, applied only while the Latin spelling switch is on. */
const latinStyle = (s: string) => romanise(s);
/** A name shown as text (a county, a candidate, a party someone typed): inscription style in Latin. */
export const shownName = (s: string) => (latinInscription() && s ? romanise(s) : s);

// ---------- numbers ----------

function nf(d: number, style: "decimal" | "percent" = "decimal"): Intl.NumberFormat {
  const k = `${style}${d}`;
  let f = numFmts.get(k);
  if (!f) {
    f = new Intl.NumberFormat(L.locale, { style, minimumFractionDigits: d, maximumFractionDigits: d });
    numFmts.set(k, f);
  }
  return f;
}
/** A whole number with the language's grouping. Chinese numerals use 〇一二三 and 万/亿. */
export const fmt = (n: number) => (romanNumerals() ? romanInt(n) : chineseNumerals() ? zhInt(n) : nf(0).format(Math.round(n)));
/** A number with d decimals. */
export const num = (n: number, d = 1) => (romanNumerals() ? romanNum(n) : chineseNumerals() ? zhNum(n, d) : nf(d).format(n));
/** n is already in percent (49.3 → "49.3%", "49,3 %", "四十九点三％"…). */
export const pct = (n: number, d = 1) => (romanNumerals() ? `${romanNum(n)}%` : chineseNumerals() ? `${zhNum(n, d)}％` : nf(d, "percent").format(n / 100));
/** A change with its sign: +3.5, −1.0, and ± (or a dash) when it rounds to nothing. */
export function signed(n: number, d = 1, zero = "±"): string {
  const r = Math.round(n * 10 ** d) / 10 ** d;
  const plus = chineseNumerals() ? "＋" : "+";
  const minus = chineseNumerals() ? "－" : "−";
  return (r > 0 ? plus : r < 0 ? minus : zero) + num(Math.abs(r), d);
}

const ZD = "〇一二三四五六七八九";
const ZU = ["", "十", "百", "千"];
const ZG = ["", "万", "亿", "兆", "京"];
function zhFour(n: number): string {
  let s = "";
  let zero = false;
  for (let i = 3; i >= 0; i--) {
    const d = Math.floor(n / 10 ** i) % 10;
    if (d === 0) {
      if (s) zero = true;
    } else {
      if (zero) { s += "〇"; zero = false; }
      s += ZD[d] + ZU[i];
    }
  }
  return s;
}
/** An integer in Chinese numerals. Zero is 〇. Past the safe range, Arabic. */
export function zhInt(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  const neg = n < 0;
  const x = Math.trunc(Math.abs(n));
  if (x === 0) return (neg ? "－" : "") + "〇";
  if (x >= 1e16) return (neg ? "－" : "") + String(x);
  const groups: number[] = [];
  let rest = x;
  while (rest > 0) {
    groups.push(rest % 10000);
    rest = Math.floor(rest / 10000);
  }
  let out = "";
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (g === 0) continue;
    if (out && g < 1000) out += "〇";
    out += zhFour(g) + (ZG[i] ?? "");
  }
  return (neg ? "－" : "") + out.replace(/^一十/, "十");
}
/** A decimal in Chinese numerals: 49.3 → 四十九点三. Digits after 点 are read one by one. */
export function zhNum(n: number, d = 0): string {
  if (d <= 0) return zhInt(Math.round(n));
  const neg = n < 0;
  const [a, b] = Math.abs(n).toFixed(d).split(".");
  const body = zhInt(Number(a)).replace(/^－/, "") + "点" + [...b].map((ch) => ZD[Number(ch)]).join("");
  return (neg ? "－" : "") + body;
}
/** A clock time in Chinese numerals: 18:05 → 下午六点〇五分. Minutes under ten keep the 〇. */
export function zhClock(h24: number, minute: number): string {
  const ap = h24 < 12 ? "上午" : "下午";
  const h = h24 % 12 || 12;
  const min = minute === 0 ? "" : `${minute < 10 ? "〇" : ""}${zhInt(minute)}分`;
  return `${ap}${zhInt(h)}点${min}`;
}

// ---------- names ----------

/** Names and abbreviations the user gave states in the borders editor (new states, and real ones renamed). */
let LABELS = new Map<string, { name?: string; short?: string }>();
export function setPlaceLabels(b: { added?: readonly { id: string; name: string; short: string }[]; renamed?: Record<string, { name?: string; short?: string }> } | undefined): void {
  const m = new Map<string, { name?: string; short?: string }>();
  for (const a of b?.added ?? []) m.set(a.id, { name: a.name, short: a.short });
  for (const [id, l] of Object.entries(b?.renamed ?? {})) if (l.name || l.short) m.set(id, { name: l.name, short: l.short });
  LABELS = m;
}
/** A state's abbreviation: the one the user gave it, or its id ("AR"). */
export function placeShort(id: string): string {
  const s = LABELS.get(id)?.short;
  return s ? (latinInscription() ? romanise(s) : s) : id;
}
export function placeName(id: string, english: string): string {
  const own = LABELS.get(id)?.name;
  return own ? (latinInscription() ? romanise(own) : own) : placeNameOwn(id, english);
}
const ENGLISH = new Map(ENTITIES.map((e) => [e.id, e.name]));
let regions: Map<string, string> | null = null;
/** the catalogs' own country names, by the English one */
const NAMED = new Map((Object.keys(en) as (keyof typeof en)[]).filter((k) => k === "region.usa" || (k.startsWith("ib.country.") && k !== "ib.country.world")).map((k) => [String(en[k]), k as Key]));
/** the world, where the system has no name for it */
const WORLD_IN: Partial<Record<Lang, string>> = { la: "Orbis terrarum", oe: "Middangeard", haw: "Honua" };
/** A country's name (or "World") in the language, from its English one (null: not a country's name). */
function countryName(english: string): string | null {
  if (english === "World" && WORLD_IN[L.id]) return WORLD_IN[L.id]!;
  const own = NAMED.get(english);
  if (own && t(own) !== english) return t(own);
  try {
    if (!regions) {
      regions = new Map([["World", "001"]]);
      const en = new Intl.DisplayNames("en", { type: "region", fallback: "none" });
      for (let a = 65; a < 91; a++)
        for (let b = 65; b < 91; b++) {
          const code = String.fromCharCode(a, b);
          const n = en.of(code);
          if (n && !regions.has(n)) regions.set(n, code);
        }
    }
    const code = regions.get(english);
    if (!code) return null;
    if (L.locale.startsWith("en")) return english;
    const n = new Intl.DisplayNames(L.locale, { type: "region", fallback: "none" }).of(code);
    return n ? n[0].toUpperCase() + n.slice(1) : english;
  } catch {
    return english === "World" ? english : null;
  }
}
/** A place's own name in the language, whatever the user renamed it. */
export function placeNameOwn(id: string, english: string): string {
  const show = (s: string) => (latinInscription() ? romanise(s) : s);
  // a place that a government template joined goes by its country's name, not by the member's whose id it has
  if (english !== ENGLISH.get(id)) {
    const c = countryName(english);
    if (c) return show(c);
  }
  const n = PLACE_NAMES[textLang()]?.[id];
  return n ? show(n) : L.id === "la" ? show(english) : english;
}

const BUILTIN = new Map([...ERA_PARTIES, ...BUILTIN_PARTIES.map((p) => [p.id, p] as const)]);
const PARTY_IDS = new Set(["D", "R", "L", "G", "C", "F", "P", "SP", "CP", "SLP", "PRO", "SRD", "PROG", "UD", "AI", "IND"]);
/** Built-in party names follow the language until the user renames them. */
export function localParty(p: PartyDef): PartyDef {
  const show = latinInscription() ? romanise : undefined;
  // (a party can have a number in its name: Foedus XC et Virides)
  const tpl = localizeTemplateParty(p, textLang(), L.id === "la" ? (s) => (show ? show(ownNumerals(s)) : ownNumerals(s)) : undefined);
  if (tpl) return { ...p, ...tpl };
  const b = BUILTIN.get(p.id);
  if (L.id === "la" && (!b || !PARTY_IDS.has(p.id) || p.name !== b.name)) {
    // a party someone named: still written like the rest of the page
    const spell = show ?? ((s: string) => s);
    return { ...p, name: spell(p.name), short: spell(p.short), plural: p.plural ? spell(p.plural) : p.plural };
  }
  if (!b || !PARTY_IDS.has(p.id) || L.id === "en") return p;
  const id = p.id as "D";
  const sameName = p.name === b.name;
  return {
    ...p,
    name: sameName ? t(`party.${id}`) : p.name,
    short: p.short === b.short ? t(`party.${id}.short`) : p.short,
    plural: sameName && p.plural === b.plural ? t(`party.${id}.plural`) : p.plural,
  };
}

/** A party's names as they should appear in its edit fields: the translation without the Latin capitals. */
export function plainParty(p: PartyDef): PartyDef {
  const tpl = localizeTemplateParty(p, textLang());
  if (tpl) return { ...p, name: tpl.name, short: tpl.short };
  const b = BUILTIN.get(p.id);
  if (!b || !PARTY_IDS.has(p.id) || L.id === "en") return p;
  const id = p.id as "D";
  return { ...p, name: p.name === b.name ? tPlain(`party.${id}`) : p.name, short: p.short === b.short ? tPlain(`party.${id}.short`) : p.short };
}

const BASIS: Record<string, Key> = {
  "R trifecta": "basis.Rtri",
  "D trifecta": "basis.Dtri",
  "Divided government": "basis.div",
  "D veto-proof legislature": "basis.Dveto",
  "R legislature (no governor veto on maps)": "basis.Rleg",
  "R legislature overrode the governor's veto": "basis.Rover",
  "D legislature overrode the governor's veto": "basis.Dover",
};

/** Names in a finished run, in the current language. */
export function localizeRun(run: RunResult): RunResult {
  if (L.id === "en") {
    // English names are the run's own, except states the user renamed in the borders editor
    if (!LABELS.size) return run;
    return { ...run, entities: run.entities.map((e) => (LABELS.get(e.id)?.name ? { ...e, name: placeName(e.id, e.name) } : e)) };
  }
  return {
    ...run,
    parties: run.parties.map(localParty),
    entities: run.entities.map((e) => ({ ...e, name: placeName(e.id, e.name), drawerBasis: e.drawerBasis && BASIS[e.drawerBasis] ? t(BASIS[e.drawerBasis]) : e.drawerBasis })),
  };
}

/** The first supported language in the browser's list. */
export function detectLang(): Lang {
  const prefs = typeof navigator !== "undefined" ? (navigator.languages ?? [navigator.language]) : [];
  for (const p of prefs) {
    const code = (p || "").toLowerCase().split("-")[0];
    if (code === "iw") return "he";
    if (LANGS.some((x) => x.id === code)) return code as Lang;
  }
  return "en";
}
