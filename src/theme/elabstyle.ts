// .elabstyle: a theme packaged so it can be moved, shared and loaded (docs/elabstyle.md).
// A file holds one or more themes (a light one and its dark version travel together), an
// optional stylesheet scoped to those themes, and optional assets (pictures and fonts as data:
// URLs). Loading checks every field, refuses a stylesheet that could reach outside the page,
// keeps the file in this browser and adds its themes to the picker. Exporting writes the theme
// in use the same way, built-in ones included (their layout comes from their base).
import { useSyncExternalStore } from "react";
import { CATALOGS, LANGS, lang, t, type Key } from "../i18n/core.ts";
import { setCustomThemes, THEME_BY_ID, THEMES, type Theme, type ThemeId } from "./themes.ts";
import { styleToTheme, themeToStyle, type StyleTheme } from "./stylemap.ts";

export type { StyleTheme } from "./stylemap.ts";

export const STYLE_EXT = ".elabstyle";
export const STYLE_VERSION = 1;
const STORE = "ea-styles";
const MAX_BYTES = 1_500_000;
const MAX_CSS = 200_000;
const MAX_THEMES = 8;
const MAX_FILES = 12;

/** A theme file. */
export interface StyleFile {
  /** the format and its version: always 1 for now */
  elabstyle: number;
  themes: StyleTheme[];
  /** a stylesheet for these themes; its rules apply only while one of them is in use */
  css?: string;
  /** pictures and fonts the stylesheet and fontFiles use, as data: URLs, by name */
  assets?: Record<string, string>;
  author?: string;
  description?: string;
  version?: string;
}

export type StyleProblem =
  | { code: "json" }
  | { code: "format" }
  | { code: "newer" }
  | { code: "size" }
  | { code: "field"; field: string }
  | { code: "css"; what: string };

/** The reason a file could not be loaded, in the current language. */
export function problemText(p: StyleProblem): string {
  const why =
    p.code === "field" ? t("style.why.field", { field: p.field })
    : p.code === "css" ? t("style.why.css", { what: p.what })
    : t(`style.why.${p.code}` as Key);
  return t("style.bad", { why });
}

// ── checking ────────────────────────────────────────────────────────────────────

const ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
const COLOR = /^(#[0-9a-fA-F]{3}|#[0-9a-fA-F]{4}|#[0-9a-fA-F]{6}|#[0-9a-fA-F]{8}|rgba?\(\s*[\d.]+%?\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?\s*(,\s*[\d.]+%?\s*)?\)|transparent)$/;
const HEX6 = /^#[0-9a-fA-F]{6}$/;
/** a CSS font-family list: names, quoted names and commas, nothing that could end the declaration */
const FAMILY = /^(?!.*url\s*\()[\w\s"',.()\-\u00c0-\uffff]{1,300}$/i;
const GFONT = /^[\w\s:;@.,+\-]{1,120}$/;
const DATA_URL = /^data:(image\/(png|jpeg|gif|webp|svg\+xml)|font\/(woff2?|ttf|otf)|application\/(font-woff2?|x-font-ttf|x-font-woff));base64,[A-Za-z0-9+/=\s]+$/;
const SETTINGS = ["stack", "tabs", "accordion", "cli", "ribbon"];
const OPENS = ["zoom", "page", "turn", "unroll", "flip", "load", "wipe"];
const TEXTURES = ["halftone", "scanlines", "grid", "paper", "hatch"];
const COLOR_KEYS = ["background", "text", "textMuted", "rule", "line", "panel", "ballot", "emptyTile", "tieTile", "focus", "hover", "selected", "danger"] as const;
const MAP_COLORS = ["gap", "softLine", "grid", "halo", "fadedTile"] as const;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isNum = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && isFinite(v) && v >= lo && v <= hi;

function checkTheme(raw: unknown, at: string, ids: Set<string>): StyleProblem | null {
  const bad = (f: string): StyleProblem => ({ code: "field", field: `${at}.${f}` });
  if (!isObj(raw)) return { code: "field", field: at };
  if (typeof raw.id !== "string" || !ID.test(raw.id)) return bad("id");
  const name = raw.name;
  if (name !== undefined && !(typeof name === "string" && name.length > 0 && name.length <= 60) && !(isObj(name) && Object.values(name).every((v) => typeof v === "string" && v.length > 0 && v.length <= 60) && Object.keys(name).length > 0)) return bad("name");
  if (raw.base !== undefined && !(typeof raw.base === "string" && THEME_BY_ID.has(raw.base as ThemeId))) return bad("base");
  if (typeof raw.dark !== "boolean") return bad("dark");
  for (const k of ["night", "pair"] as const) {
    const v = raw[k];
    if (v !== undefined && !(typeof v === "string" && (ids.has(v) || THEME_BY_ID.has(v as ThemeId)))) return bad(k);
  }
  if (raw.hidden !== undefined && typeof raw.hidden !== "boolean") return bad("hidden");
  if (!isObj(raw.colors)) return bad("colors");
  for (const k of COLOR_KEYS) if (typeof raw.colors[k] !== "string" || !COLOR.test(raw.colors[k] as string)) return bad(`colors.${k}`);
  const ty = raw.type;
  if (!isObj(ty)) return bad("type");
  for (const k of ["body", "headings", "figures"] as const) if (typeof ty[k] !== "string" || !FAMILY.test(ty[k] as string)) return bad(`type.${k}`);
  if (!isNum(ty.size, 9, 32)) return bad("type.size");
  if (ty.headingStretch !== undefined && !(typeof ty.headingStretch === "string" && /^\d{2,3}(\.\d+)?%$/.test(ty.headingStretch))) return bad("type.headingStretch");
  if (ty.googleFonts !== undefined && !(Array.isArray(ty.googleFonts) && ty.googleFonts.length <= 6 && ty.googleFonts.every((f) => typeof f === "string" && GFONT.test(f)))) return bad("type.googleFonts");
  if (ty.fontFiles !== undefined) {
    if (!Array.isArray(ty.fontFiles) || ty.fontFiles.length > 6) return bad("type.fontFiles");
    for (const f of ty.fontFiles) {
      if (!isObj(f) || typeof f.family !== "string" || !FAMILY.test(f.family) || typeof f.src !== "string") return bad("type.fontFiles");
      if (f.weight !== undefined && !(typeof f.weight === "string" && /^\d{3}$/.test(f.weight))) return bad("type.fontFiles");
      if (f.stretch !== undefined && !(typeof f.stretch === "string" && /^\d{2,3}(\.\d+)?%$/.test(f.stretch))) return bad("type.fontFiles");
    }
  }
  const L = raw.layout;
  if (L !== undefined) {
    if (!isObj(L)) return bad("layout");
    if (L.settings !== undefined && !SETTINGS.includes(L.settings as string)) return bad("layout.settings");
    if (L.open !== undefined && !OPENS.includes(L.open as string)) return bad("layout.open");
    for (const k of ["settingsOnTop", "kit", "consolePalette"] as const) if (L[k] !== undefined && typeof L[k] !== "boolean") return bad(`layout.${k}`);
    if (L.moved !== undefined && !(Array.isArray(L.moved) && L.moved.every((x) => typeof x === "string" && /^[a-z]{2,20}$/.test(x)))) return bad("layout.moved");
  }
  const m = raw.map;
  if (!isObj(m)) return bad("map");
  for (const k of MAP_COLORS) if (typeof m[k] !== "string" || !COLOR.test(m[k] as string)) return bad(`map.${k}`);
  if (typeof m.fadeTo !== "string" || !HEX6.test(m.fadeTo)) return bad("map.fadeTo");
  if (!isNum(m.fade, 0, 1)) return bad("map.fade");
  if (m.look !== undefined) {
    const k = m.look;
    if (!isObj(k)) return bad("map.look");
    if (k.shadow !== undefined && !(isObj(k.shadow) && typeof k.shadow.color === "string" && COLOR.test(k.shadow.color) && isNum(k.shadow.blur, 0, 80) && (k.shadow.dx === undefined || isNum(k.shadow.dx, -40, 40)) && (k.shadow.dy === undefined || isNum(k.shadow.dy, -40, 40)))) return bad("map.look.shadow");
    if (k.gloss !== undefined && !(Array.isArray(k.gloss) && k.gloss.length <= 8 && k.gloss.every((g) => Array.isArray(g) && g.length === 2 && isNum(g[0], 0, 1) && typeof g[1] === "string" && COLOR.test(g[1])))) return bad("map.look.gloss");
    if (k.texture !== undefined && !(isObj(k.texture) && TEXTURES.includes(k.texture.kind as string) && typeof k.texture.color === "string" && COLOR.test(k.texture.color) && (k.texture.size === undefined || isNum(k.texture.size, 2, 64)))) return bad("map.look.texture");
    if (k.tint !== undefined && !(typeof k.tint === "string" && COLOR.test(k.tint))) return bad("map.look.tint");
    if (k.border !== undefined && !isNum(k.border, 0, 6)) return bad("map.look.border");
    if (k.coast !== undefined && !(isObj(k.coast) && typeof k.coast.color === "string" && COLOR.test(k.coast.color) && isNum(k.coast.width, 0, 6))) return bad("map.look.coast");
    if (k.pixel !== undefined && typeof k.pixel !== "boolean") return bad("map.look.pixel");
  }
  return null;
}

// ── the stylesheet ──────────────────────────────────────────────────────────────

/** what a theme file's stylesheet may not use: anything that loads from elsewhere or runs code */
const CSS_BANNED: [RegExp, string][] = [
  [/@import/i, "@import"],
  [/@namespace/i, "@namespace"],
  [/expression\s*\(/i, "expression()"],
  [/javascript:/i, "javascript:"],
  [/-moz-binding/i, "-moz-binding"],
  [/behavior\s*:/i, "behavior"],
  [/<\/?\s*style/i, "<style>"],
  [/image-set\s*\(/i, "image-set()"],
  [/(^|[^-\w])src\s*\(/i, "src()"],
];
/** the stylesheet with its quoted strings blanked: escapes are fine in text, not in names */
const outsideStrings = (s: string) => s.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""');

/** Check a stylesheet's url()s, put the assets in, and keep its rules to these themes. */
export function scopeCss(css: string, scope: string, assets: Record<string, string> = {}): string | StyleProblem {
  for (const [re, what] of CSS_BANNED) if (re.test(css)) return { code: "css", what };
  if (/\\/.test(outsideStrings(stripComments(css)))) return { code: "css", what: "\\" };
  // url(): only the file's own assets (asset:name) or data: pictures and fonts
  let bad: string | null = null;
  const withAssets = css.replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi, (_m, _q, u: string) => {
    const v = u.trim();
    if (v.startsWith("asset:")) {
      const a = assets[v.slice(6)];
      if (!a) {
        bad = v;
        return "none";
      }
      return `url("${a}")`;
    }
    if (DATA_URL.test(v)) return `url("${v}")`;
    bad = `url(${v.slice(0, 40)})`;
    return "none";
  });
  if (bad) return { code: "css", what: bad };
  if (/url\(/i.test(withAssets.replace(/url\("data:[^"]*"\)/g, ""))) return { code: "css", what: "url()" };
  return scopeRules(stripComments(withAssets), `:root[data-style="${scope}"]`);
}

const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "");

/** Prefix every selector with the scope, down through @media, @supports and @layer blocks. */
function scopeRules(css: string, scope: string): string {
  let out = "";
  let i = 0;
  const n = css.length;
  while (i < n) {
    const open = css.indexOf("{", i);
    if (open < 0) break;
    const head = css.slice(i, open).trim();
    // the matching close brace
    let depth = 1;
    let j = open + 1;
    let q: string | null = null;
    while (j < n && depth > 0) {
      const ch = css[j];
      if (q) {
        if (ch === q && css[j - 1] !== "\\") q = null;
      } else if (ch === '"' || ch === "'") q = ch;
      else if (ch === "{") depth++;
      else if (ch === "}") depth--;
      j++;
    }
    const body = css.slice(open + 1, j - 1);
    if (head.startsWith("@")) {
      const name = head.slice(1).split(/[\s(]/)[0].toLowerCase();
      if (name === "media" || name === "supports" || name === "layer" || name === "container") out += `${head}{${scopeRules(body, scope)}}`;
      else if (name === "keyframes" || name === "-webkit-keyframes" || name === "font-face" || name === "property") out += `${head}{${body}}`;
      // other at-rules (@page, @counter-style…) are left out
    } else if (head) {
      const sels = splitTop(head).map((sel) => {
        const s = sel.trim();
        if (!s) return "";
        if (s.startsWith(":root")) return scope + s.slice(5);
        if (/^html\b/i.test(s)) return scope + s.slice(4);
        return `${scope} ${s}`;
      });
      out += `${sels.filter(Boolean).join(",")}{${body}}`;
    }
    i = j;
  }
  return out;
}

/** split a selector list at its top-level commas */
function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

// ── reading a file ──────────────────────────────────────────────────────────────

export interface LoadedStyle {
  file: StyleFile;
  themes: Theme[];
}

/** Read and check a theme file. Returns its themes, or the first problem found. */
export function readStyle(text: string): LoadedStyle | StyleProblem {
  if (text.length > MAX_BYTES) return { code: "size" };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { code: "json" };
  }
  if (!isObj(raw) || !("elabstyle" in raw)) return { code: "format" };
  if (typeof raw.elabstyle !== "number" || !Number.isInteger(raw.elabstyle) || raw.elabstyle < 1) return { code: "format" };
  if (raw.elabstyle > STYLE_VERSION) return { code: "newer" };
  if (!Array.isArray(raw.themes) || raw.themes.length < 1 || raw.themes.length > MAX_THEMES) return { code: "field", field: "themes" };
  for (const k of ["author", "description", "version"] as const) if (raw[k] !== undefined && !(typeof raw[k] === "string" && (raw[k] as string).length <= 300)) return { code: "field", field: k };
  const assets: Record<string, string> = {};
  if (raw.assets !== undefined) {
    if (!isObj(raw.assets)) return { code: "field", field: "assets" };
    for (const [k, v] of Object.entries(raw.assets)) {
      if (!/^[\w-]{1,40}$/.test(k) || typeof v !== "string" || !DATA_URL.test(v)) return { code: "field", field: `assets.${k}` };
      assets[k] = v.replace(/\s+/g, "");
    }
  }
  const ids = new Set<string>();
  for (const th of raw.themes) if (isObj(th) && typeof th.id === "string") ids.add(th.id);
  if (ids.size !== raw.themes.length) return { code: "field", field: "themes.id" };
  for (let k = 0; k < raw.themes.length; k++) {
    const p = checkTheme(raw.themes[k], `themes[${k}]`, ids);
    if (p) return p;
  }
  const file = raw as unknown as StyleFile;
  if (file.css !== undefined && typeof file.css !== "string") return { code: "field", field: "css" };
  if (typeof file.css === "string" && file.css.length > MAX_CSS) return { code: "size" };
  // font files: a file's own assets, or (for an exported built-in theme) a font the app serves
  for (const st of file.themes)
    for (const f of st.type.fontFiles ?? []) {
      if (f.src.startsWith("asset:") ? !assets[f.src.slice(6)] : !THEMES.some((b) => b.localFonts?.some((lf) => lf[1] === f.src))) return { code: "field", field: `${st.id}.type.fontFiles` };
    }
  const themes: Theme[] = [];
  for (const st of file.themes) {
    let css: string | undefined;
    if (file.css) {
      const scoped = scopeCss(file.css, st.id, assets);
      if (typeof scoped !== "string") return scoped;
      css = scoped;
    }
    const key = `style:${st.id}` as const;
    const ref = (r: string | undefined) => (r === undefined ? undefined : ids.has(r) ? (`style:${r}` as const) : (r as ThemeId));
    const fixed: StyleTheme = {
      ...st,
      type: { ...st.type, fontFiles: st.type.fontFiles?.map((f) => ({ ...f, src: f.src.startsWith("asset:") ? assets[f.src.slice(6)] : f.src })) },
    };
    const th = styleToTheme(fixed, { style: key, name: st.name ?? st.id, css });
    th.night = ref(st.night);
    th.pair = ref(st.pair);
    if (!th.night) delete th.night;
    if (!th.pair) delete th.pair;
    themes.push(th);
  }
  return { file, themes };
}

// ── the themes kept in this browser ─────────────────────────────────────────────

let loaded: LoadedStyle[] = [];
const subs = new Set<() => void>();

function keep(): boolean {
  try {
    localStorage.setItem(STORE, JSON.stringify(loaded.map((l) => l.file)));
    return true;
  } catch {
    return false;
  }
}
function publish() {
  setCustomThemes(loaded.flatMap((l) => l.themes));
  subs.forEach((f) => f());
}

/** Read the theme files kept in this browser (before the preferences are read). */
export function initStyles() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? "[]");
    if (Array.isArray(raw))
      for (const f of raw) {
        const r = readStyle(JSON.stringify(f));
        if ("themes" in r) loaded.push(r);
      }
  } catch {
    /* nothing kept */
  }
  publish();
}

export const loadedStyles = () => loaded;
export function onStyles(f: () => void) {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}

/** Add a file's themes (a file with the same theme ids replaces the older one). Returns the first theme's pick. */
export function addStyle(r: LoadedStyle): { pick: `style:${string}`; kept: boolean } {
  const ids = new Set(r.themes.map((x) => x.style));
  loaded = [...loaded.filter((l) => !l.themes.some((x) => ids.has(x.style))), r].slice(-MAX_FILES);
  const kept = keep();
  publish();
  const first = r.themes.find((x) => !x.hidden) ?? r.themes[0];
  return { pick: first.style!, kept };
}

/** Take a loaded file's themes away. */
export function removeStyle(pick: string) {
  loaded = loaded.filter((l) => !l.themes.some((x) => x.style === pick));
  keep();
  publish();
}

/** The file a loaded theme came from. */
export const styleFileOf = (pick: string) => loaded.find((l) => l.themes.some((x) => x.style === pick))?.file;

// ── names ───────────────────────────────────────────────────────────────────────

/** A theme's name in the current language. */
export function themeName(th: Theme): string {
  if (!th.style) return t(th.label);
  const n = th.name;
  if (typeof n === "string") return n;
  if (n) return n[lang().id] ?? n.en ?? Object.values(n)[0] ?? th.style.slice(6);
  return th.style.slice(6);
}

/** A catalog key in every language, for a built-in theme's name in an exported file. */
function namesOf(key: Key): Record<string, string> {
  const out: Record<string, string> = {};
  for (const l of LANGS) {
    const v = CATALOGS[l.id]?.[key];
    if (typeof v === "string") out[l.id] = v;
  }
  return out;
}

// ── writing a file ──────────────────────────────────────────────────────────────

/** The file for a theme: a loaded file as it came, or a built-in theme with its dark or light other half. */
export function styleFileFor(th: Theme): StyleFile {
  if (th.style) {
    const f = styleFileOf(th.style);
    if (f) return f;
  }
  const group = [th, ...[th.night, th.pair].map((k) => (k ? THEME_BY_ID.get(k as ThemeId) : undefined)).filter((x): x is Theme => !!x && x !== th)];
  // keep a light theme first, so the picker lists it
  group.sort((a, b) => Number(a.dark) - Number(b.dark));
  const ids = new Map(group.map((x) => [x.id, x.id]));
  return {
    elabstyle: STYLE_VERSION,
    description: `${t(th.label)} (Electoral Abomination)`,
    themes: group.map((x) => {
      const st = themeToStyle(x, x.id, namesOf(x.label), x.id as ThemeId);
      if (x.night && ids.has(x.night as ThemeId)) st.night = x.night;
      if (x.pair && ids.has(x.pair as ThemeId)) st.pair = x.pair;
      return st;
    }),
  };
}

/** Download a theme as an .elabstyle file. */
export function exportStyle(th: Theme) {
  const f = styleFileFor(th);
  const blob = new Blob([JSON.stringify(f, null, 2) + "\n"], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${f.themes[0].id}${STYLE_EXT}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** Ask for an .elabstyle file and load it. Resolves with a message to show, or null if none was chosen. */
export function pickStyleFile(apply: (pick: `style:${string}`) => void): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = `${STYLE_EXT},application/json,.json`;
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      void openStyleFile(f, apply).then(resolve);
    };
    input.click();
  });
}

/** Load a theme file the person chose or dropped. Resolves with the message to show. */
export async function openStyleFile(f: File, apply: (pick: `style:${string}`) => void): Promise<string> {
  if (f.size > MAX_BYTES) return problemText({ code: "size" });
  const r = readStyle(await f.text());
  if (!("themes" in r)) return problemText(r);
  const { pick, kept } = addStyle(r);
  apply(pick);
  const th = r.themes.find((x) => x.style === pick)!;
  return kept ? t("style.loaded", { name: themeName(th) }) : `${t("style.loaded", { name: themeName(th) })} ${t("style.why.storage")}`;
}

// ── the last message (loaded, removed, or why a file was refused) ───────────────

let message = "";
let messageTimer: ReturnType<typeof setTimeout> | undefined;
const msgSubs = new Set<() => void>();
/** Show a short message beside the theme picker for a few seconds. */
export function setStyleMessage(m: string) {
  message = m;
  msgSubs.forEach((f) => f());
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => {
    message = "";
    msgSubs.forEach((f) => f());
  }, 7000);
}
export const styleMessage = () => message;
export function useStyleMessage(): string {
  return useSyncExternalStore(
    (f) => {
      msgSubs.add(f);
      return () => msgSubs.delete(f);
    },
    () => message,
    () => "",
  );
}
