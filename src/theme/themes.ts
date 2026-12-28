// Themes: each one sets the page colours (as CSS variables), the typefaces (Google Fonts,
// loaded when the theme is picked) and the colours the canvas charts and maps draw with.
// Layout, backgrounds and finishing details live in src/themes.css under :root[data-theme=…].
import type { Key } from "../i18n/core.ts";
import { BUILTIN } from "./builtin.ts";
import { styleToTheme } from "./stylemap.ts";
import { BUILTIN_PARTIES } from "../data/base.ts";

export type ThemeId = "ballot" | "ballot-dark" | "night" | "altnet" | "nyt" | "ddhq" | "broadsheet" | "blueprint" | "terminal" | "charter" | "civics" | "encyclopedia" | "glass" | "glass-dark" | "material" | "material-dark" | "holo" | "marshmallow" | "marshmallow-dark" | "adwaita" | "adwaita-dark" | "breeze" | "breeze-dark" | "newgen" | "aero" | "view" | "metro" | "redmond" | "aqua" | "fluent" | "fluent-dark" | "carbon" | "carbon-dark" | "contrast" | "v1" | "v1-dark";
/** "auto", a built-in theme, or a loaded theme file's theme ("style:" and its id) */
export type ThemePick = ThemeId | "auto" | `style:${string}`;

export interface Theme {
  id: ThemeId;
  label: Key;
  dark: boolean;
  /** Google Fonts css2 family parameters */
  fonts: string[];
  /** body text, headings, big figures (CSS font-family lists) */
  font: string;
  head: string;
  fig: string;
  /** font-stretch for headings (only Archivo has a width axis) */
  cond: string;
  /** base text size in px */
  size: number;
  /** the layout in use when it isn't the theme's own (layouts.ts) */
  layout?: import("./layouts.ts").LayoutId;
  /** how the settings are laid out */
  ballot: "stack" | "tabs" | "accordion" | "cli" | "ribbon";
  /** what clicking a state or district does: zoom the map in place, or open its own page with an entrance */
  open: "zoom" | "page" | "turn" | "unroll" | "flip" | "load" | "wipe";
  /** the settings sit above the results, full width (Aero's ribbon, Version 1's cards) */
  ballotTop?: boolean;
  /** settings shown somewhere other than the settings panel (e.g. the race picker at the top) */
  moved?: string[];
  /** the dark version used when the device is in dark mode (the theme follows the device) */
  night?: ThemeId | `style:${string}`;
  /** the other half of a light/dark pair, used only when dark mode is switched on or off by hand */
  pair?: ThemeId | `style:${string}`;
  /** a dark version: reached through its light theme, not listed in the picker */
  hidden?: boolean;
  /** styles the shared parts (state pages, tables, editors…) from its design tokens (themes-kit.css) */
  kit?: boolean;
  /** draw parties in the 16-colour text-console palette */
  vga?: boolean;
  /** fonts the app serves itself (public/fonts), as [family, file]; a theme file's are data: URLs */
  localFonts?: [string, string, string?, string?][];
  /** a loaded theme file's theme: its pick ("style:" and its id), its name and its scoped stylesheet */
  style?: `style:${string}`;
  name?: string | Record<string, string>;
  css?: string;
  c: {
    bg: string; ink: string; ink2: string; rule: string; line: string; panel: string; ballot: string;
    tile: string; tie: string; focus: string; hover: string; selected: string; danger: string;
  };
  /** canvas: district gaps, soft lines, chart grid, label halo; page colour and strength for faded states */
  map: { gap: string; soft: string; grid: string; halo: string; fadeTo: [number, number, number]; fade: number; fadedTile: string; look?: MapLook };
}

/** How the map itself is dressed to fit the theme (all optional; none = flat). */
export interface MapLook {
  /** a shadow (or glow) cast by the land, in screen px */
  shadow?: { color: string; blur: number; dx?: number; dy?: number };
  /** a sheen laid over the land, top to bottom, as gradient stops */
  gloss?: [number, string][];
  /** a texture printed over the land */
  texture?: { kind: "halftone" | "scanlines" | "grid" | "paper" | "hatch"; color: string; size?: number };
  /** a colour multiplied over the land (ink on coloured paper) */
  tint?: string;
  /** state border width (screen px; the default is 1.2) */
  border?: number;
  /** the coast and outer edge of the land */
  coast?: { color: string; width: number };
  /** drawn at one canvas pixel per screen pixel and shown unsmoothed, like an old screen */
  pixel?: boolean;
}

/** The built-in themes, from their .elabstyle fields (builtin.ts). */
export const THEMES: Theme[] = BUILTIN.map((b) => styleToTheme(b));
// "-apple-system" is San Francisco only on Apple's computers. Everywhere else it is that computer's own
// interface font, so it is taken off and the named face (SF Pro, where it is installed) is what's left.
if (typeof document !== "undefined" && !/Mac|iP(hone|ad|od)/.test(navigator.platform))
  for (const t of THEMES) for (const k of ["font", "head", "fig"] as const) t[k] = t[k].replace(/^(?:-apple-system,\s*)+/, "");
export const THEME_BY_ID = new Map(THEMES.map((x) => [x.id, x]));
// Holo lost its light half in 3.6: a saved theme file built on it gets Holo
THEME_BY_ID.set("holo-light" as ThemeId, THEME_BY_ID.get("holo")!);
/** Picker order (Match device first). */
export const THEME_PICKS: { id: ThemePick; label: Key }[] = [{ id: "auto", label: "theme.auto" }, ...THEMES.filter((x) => !x.hidden).map((x) => ({ id: x.id, label: x.label }))];

/** Themes from loaded theme files (theme/elabstyle.ts keeps them), by their pick. */
const CUSTOM = new Map<string, Theme>();
export function setCustomThemes(list: Theme[]) {
  CUSTOM.clear();
  for (const th of list) if (th.style) CUSTOM.set(th.style, th);
}
/** A theme by its pick or id: a loaded file's theme, or a built-in one. */
export const themeByKey = (k: string | undefined): Theme | undefined => (k ? (CUSTOM.get(k) ?? THEME_BY_ID.get(k as ThemeId)) : undefined);
/** The loaded files' themes the picker lists. */
export const customPicks = (): Theme[] => [...CUSTOM.values()].filter((x) => !x.hidden);
/** Whether a saved pick still names a theme. */
export const isThemePick = (x: unknown): x is ThemePick => typeof x === "string" && (THEME_PICKS.some((p) => p.id === x) || CUSTOM.has(x));

export type DarkMode = "auto" | "on" | "off";

/**
 * The theme to draw. Dark mode "auto" follows the device for themes that have a dark version
 * (`night`) and leaves the rest as they are; "on" and "off" pick the dark or light half of a pair.
 */
export function resolveTheme(pick: ThemePick, osDark: boolean, mode: DarkMode = "auto"): Theme {
  if (pick === "auto") {
    // in the apps, "Match device" is the system's own look; on the website, the ballot
    const sys = systemTheme();
    pick = sys ?? ((mode === "auto" ? osDark : mode === "on") ? "ballot-dark" : "ballot");
  }
  const th = themeByKey(pick) ?? THEMES[0];
  const wantDark = mode === "auto" ? (th.night ? osDark : th.dark) : mode === "on";
  if (wantDark && !th.dark) return themeByKey(th.night ?? th.pair) ?? th;
  if (!wantDark && th.dark) return themeByKey(th.pair) ?? th;
  return th;
}
/** The app's own system look (Android: Material You, Windows: Fluent, Linux: Libadwaita, macOS: Liquid
 *  Glass); null on the website. The apps add " EAApp/" to their user agent. */
export function systemTheme(): ThemeId | null {
  if (typeof navigator === "undefined") return null;
  const ua = navigator.userAgent;
  if (!/\bEAApp\//.test(ua)) return null;
  if (/Android/i.test(ua)) return "material";
  if (/Windows/i.test(ua)) return "fluent";
  if (/Macintosh|Mac OS X/i.test(ua)) return "glass";
  if (/Linux|X11|CrOS/i.test(ua)) return "adwaita";
  return null;
}
/** Whether a picked theme changes with the device's light or dark mode. */
export const followsDevice = (pick: ThemePick) => pick === "auto" || !!themeByKey(pick)?.night;
/** Whether a picked theme has both a light and a dark version, so the dark mode switch can change it. */
export const hasDarkMode = (pick: ThemePick) => pick === "auto" || !!(themeByKey(pick)?.night || themeByKey(pick)?.pair);

const loadedFonts = new Set<string>();
/** Put the theme's colours, fonts and data-theme on the page. */
export function applyTheme(th: Theme) {
  setVga(!!th.vga);
  tvOn = th.id === "night" || th.id === "altnet";
  // Election night also draws the big two in the logo's own blue and red
  logoInks = th.id === "night";
  const root = document.documentElement;
  root.dataset.theme = th.id;
  // a theme's light and dark versions share one family name for the stylesheet
  // (KDE's Breeze is built on the Libadwaita layout, the desktop-Linux one, and restyles it)
  const fam = th.id.replace(/-(dark|light)$/, "");
  root.dataset.family = fam === "breeze" ? "adwaita" : fam;
  // Android's three design languages share Material's layout rules (data-kin); each restyles them
  if (/^(material|holo|marshmallow)/.test(th.id)) root.dataset.kin = "android";
  else delete root.dataset.kin;
  if (th.kit) root.dataset.kit = "";
  else delete root.dataset.kit;
  if (th.layout) root.dataset.layout = th.layout;
  else delete root.dataset.layout;
  root.dataset.mode = th.dark ? "dark" : "light";
  // a theme file's own stylesheet, scoped to :root[data-style=…] when it was loaded
  if (th.style) root.dataset.style = th.style.slice(6);
  else delete root.dataset.style;
  let css = document.getElementById("ea-style-css") as HTMLStyleElement | null;
  if (th.css) {
    if (!css) {
      css = document.createElement("style");
      css.id = "ea-style-css";
      document.head.appendChild(css);
    }
    if (css.textContent !== th.css) css.textContent = th.css;
  } else if (css) css.textContent = "";
  const v: Record<string, string> = {
    "--bg": th.c.bg, "--ink": th.c.ink, "--ink-2": th.c.ink2, "--rule": th.c.rule, "--line": th.c.line, "--panel": th.c.panel, "--ballot": th.c.ballot,
    "--tile-empty": th.c.tile, "--tile-tie": th.c.tie, "--focus": th.c.focus, "--hover": th.c.hover, "--selected": th.c.selected, "--danger": th.c.danger,
    "--font": th.font, "--font-head": th.head, "--font-fig": th.fig, "--cond": th.cond, "--size": `${th.size}px`,
  };
  for (const [k, val] of Object.entries(v)) root.style.setProperty(k, val);
  root.style.colorScheme = th.dark ? "dark" : "light";
  if (!loadedFonts.has("*system") && typeof FontFace !== "undefined") {
    loadedFonts.add("*system");
    for (const [name, weight] of SYSTEM_FACES) {
      const face = new FontFace(name, `local("${name}")`, { weight });
      face.load().then((f) => document.fonts.add(f), () => {});
    }
  }
  for (const [family, file, weight, sizeAdjust] of th.localFonts ?? []) {
    if (loadedFonts.has(file) || typeof FontFace === "undefined") continue;
    loadedFonts.add(file);
    // served beside the page, like the map data
    // a pixel font is only crisp at its own grid, so it can be scaled to land there at the theme's size
    const desc: Record<string, string> = {};
    if (weight) desc.weight = weight;
    if (sizeAdjust) desc.sizeAdjust = sizeAdjust;
    const src = file.startsWith("data:") ? file : new URL("fonts/" + file, document.baseURI).href;
    const url = `url(${JSON.stringify(src)})`;
    const add = (fam: string, localName: string | false, d: Record<string, string>) => {
      const face = new FontFace(fam, `${localName ? `local("${localName}"), ` : ""}${url}`, d as FontFaceDescriptors);
      face.load().then((f) => {
        document.fonts.add(f);
        window.dispatchEvent(new Event("ea-fonts"));
      }, () => {});
    };
    const own = family === "Selawik" ? SEGOE[weight ?? "400"] : family === "Go" ? "Lucida Grande" : "";
    add(family, own || false, desc);
    // the same file, under the design's own name, so a missing system font still sets that name
    if (family === "Selawik" && own) {
      add("Segoe UI", own, desc);
      add("Segoe UI Historic", "Segoe UI Historic", desc);
    }
    if (family === "Go") add("Lucida Grande", "Lucida Grande", desc);
  }
  // a system theme's icons load only while it is on
  const icons = ICON_SHEETS[fam];
  if (icons && !document.getElementById(`ico-${fam}`)) {
    const link = document.createElement("link");
    link.id = `ico-${fam}`;
    link.rel = "stylesheet";
    link.href = new URL(icons, document.baseURI).href;
    document.head.appendChild(link);
  }
  // and the Ribbon layout's, only with that layout
  const rib = th.layout === "ribbon" && fam !== "aero" ? RIBBON_ICONS[th.id.replace(/-dark$/, "")] ?? "regular" : "";
  const old = document.getElementById("ico-ribbon") as HTMLLinkElement | null;
  if (old?.dataset.set !== rib && (old || rib)) {
    old?.remove();
    if (rib) {
      const link = document.createElement("link");
      link.id = "ico-ribbon";
      link.dataset.set = rib;
      link.rel = "stylesheet";
      link.href = new URL(`icons/ribbon/${rib}.css`, document.baseURI).href;
      document.head.appendChild(link);
    }
  }
  const key = th.fonts.join("|");
  if (th.fonts.length && !loadedFonts.has(key)) {
    loadedFonts.add(key);
    const link = document.createElement("link");
    link.rel = "stylesheet";
    // the apps carry their fonts (mobile/build-app.mjs); the web page asks Google Fonts, and where
    // that is blocked or offline (a page under a strict content policy) falls back to a bundled copy
    const local = new URL(`gf/${fontFile(th.fonts)}.css`, document.baseURI).href;
    link.href = document.documentElement.classList.contains("native-app") ? local : googleFontsUrl(th.fonts);
    link.onerror = () => {
      if (link.href !== local) link.href = local;
    };
    document.head.appendChild(link);
  }
  // canvases draw text with these fonts: redraw once they arrive
  document.fonts?.ready.then(() => window.dispatchEvent(new Event("ea-fonts")));
}

/** each system theme's icons (public/icons, made by tools/icons), by family */
const ICON_SHEETS: Record<string, string> = {
  aero: "icons/aero.css",
  material: "icons/material.css",
  marshmallow: "icons/marshmallow.css",
  holo: "icons/holo.css",
  fluent: "icons/fluent.css",
  metro: "icons/metro.css",
  glass: "icons/glass.css",
  aqua: "icons/aqua.css",
  redmond: "icons/redmond.css",
  carbon: "icons/carbon.css",
};
/** the icons each theme's ribbon has in the Ribbon layout (public/icons/ribbon, made by tools/icons/ribbon.py): its own
 *  system's, or for a theme with no system the weight that suits its type */
const RIBBON_ICONS: Record<string, string> = {
  view: "view", aqua: "aqua", redmond: "redmond", metro: "metro", fluent: "fluent", glass: "glass", material: "material", marshmallow: "marshmallow",
  holo: "holo", carbon: "carbon", adwaita: "adwaita", breeze: "breeze", terminal: "terminal", encyclopedia: "encyclopedia",
  night: "fill", altnet: "fill", ddhq: "fill", newgen: "fill", ballot: "bold", contrast: "bold", civics: "bold",
  blueprint: "light", broadsheet: "light", charter: "duotone", v1: "duotone", nyt: "regular",
};
/** Selawik is Microsoft's free twin of Segoe UI, letter for letter as wide. The real faces are asked for by
 *  their own names (local), and Selawik is what is drawn when that computer has no such font. Naming
 *  "Segoe UI" on its own is not enough: Linux answers to that name with another font. */
const SEGOE: Record<string, string> = { "300": "Segoe UI Light", "400": "Segoe UI", "600": "Segoe UI Semibold", "700": "Segoe UI Bold" };
/** A face the system may have, used as itself; if it isn't installed the face is simply not added. */
const SYSTEM_FACES: [string, string][] = [
  ["Segoe UI Historic", "100 700"],
  ["Segoe UI Variable Text", "100 700"],
  ["Segoe UI Variable Display", "100 700"],
  ["Segoe UI Variable Small", "100 700"],
  ["SF Pro Text", "100 900"],
  ["SF Pro Display", "100 900"],
  ["SF Pro Rounded", "100 900"],
  ["SF Pro", "100 900"],
  ["Lucida Grande", "400 700"],
];

/** The Google Fonts stylesheet for a theme's font list. */
export const googleFontsUrl = (fonts: string[]) =>
  `https://fonts.googleapis.com/css2?${fonts.map((f) => "family=" + encodeURIComponent(f).replace(/%20/g, "+").replace(/%3A/g, ":").replace(/%2C/g, ",").replace(/%40/g, "@").replace(/%3B/g, ";")).join("&")}&display=swap`;
/** The bundled copy's file name for a font list (the Android app), stable across builds. */
export function fontFile(fonts: string[]): string {
  let h = 2166136261;
  for (const ch of fonts.join("|")) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return "f" + (h >>> 0).toString(36);
}

/** A colour mixed toward the theme's page colour (for states that aren't open). */
export function fadeColor(f: string, th: Theme): string {
  const m = f.startsWith("#") ? [1, 3, 5].map((i) => parseInt(f.slice(i, i + 2), 16)) : (f.match(/\d+/g) ?? ["0", "0", "0"]).map(Number);
  return `rgb(${m.map((v, i) => Math.round(v + (th.map.fadeTo[i] - v) * th.map.fade)).join(",")})`;
}
/** The theme's ink as rgb(), for canvas strokes. */
export const inkOf = (th: Theme) => th.c.ink;
/** The theme's ink at an opacity, for canvas lines. */
export function inkA(th: Theme, a: number): string {
  const h = th.c.ink;
  return `rgba(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(",")},${a})`;
}

/** seas of their own: where the accent is no colour for water (a pink, a yellow, a green phosphor) */
const SEAS: Partial<Record<ThemeId, string>> = {
  night: "#1c0a3d", altnet: "#0c1a58", civics: "#cfe6f5", nyt: "#eaf1f5", newgen: "#130900", blueprint: "#0a2f5e", contrast: "#0b1626", v1: "#e2e8ee",
  marshmallow: "#dde4f8", "marshmallow-dark": "#282d42", broadsheet: "#dcdcd3", encyclopedia: "#d3e6f3", terminal: "#000055",
};
/** 3.6: the sea on the flat and globe maps, tinted from the theme (its page with a little of its accent). */
export function seaColor(th: Theme): string {
  const own = SEAS[th.id];
  if (own) return own;
  const rgb = (h: string) => (/^#[0-9a-f]{6}$/i.test(h) ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : null);
  const a = rgb(th.c.bg), b = rgb(th.c.focus);
  if (!a || !b) return th.dark ? "#0f2a3d" : "#d8e9f3";
  const k = th.dark ? 0.22 : 0.16;
  return `rgb(${a.map((v, i) => Math.round(v * (1 - k) + b[i] * k)).join(",")})`;
}

/** themes with something behind the map worth showing: they offer the see-through sea and globe */
const SEE_THROUGH = new Set<ThemeId>(["night", "altnet", "ddhq", "nyt", "broadsheet", "blueprint", "charter", "civics", "glass", "glass-dark", "holo", "marshmallow", "marshmallow-dark", "breeze", "breeze-dark", "newgen", "view", "metro", "aqua"]);
export const canSeeThrough = (th: Theme) => SEE_THROUGH.has(th.id);
/** a colour at an opacity */
export const fadeTo = (c: string, a: number) => `rgba(${rgbOf(c).join(",")},${a})`;

// ---------- Election night's party colours: as strong as on television ----------
/** the logo's arch, blue to violet to red: the big two are its ends, and a close place turns to its middle */
export const ARCH = { blue: "#2f46ff", violet: "#9a2ad4", red: "#e10600" };
let tvOn = false;
let logoInks = false;
export const isTv = () => tvOn;
const LOGO: Record<string, string> = Object.fromEntries(BUILTIN_PARTIES.filter((p) => p.id === "D" || p.id === "R").map((p) => [p.color.toLowerCase(), p.id === "D" ? ARCH.blue : ARCH.red]));
const tvMemo = new Map<string, string>();
/** A party's colour lifted off the navy by lightness and saturation alone (the dark themes' own versions are pastel). */
export function tvColor(hex: string, grey = hex): string {
  const hit = tvMemo.get(hex);
  if (hit) return hit;
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  if (logoInks && LOGO[hex.toLowerCase()]) return LOGO[hex.toLowerCase()];
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = Math.max(0.55, Math.min(0.84, 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s));
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  // as much more colour as the screen can show at that lightness; a black or grey party keeps its dark version
  let out = grey;
  for (let k = Math.hypot(A, B) < 0.03 ? 0 : 1.12; k > 0.3; k -= 0.02) {
    const p = (L + 0.3963377774 * A * k + 0.2158037573 * B * k) ** 3;
    const q = (L - 0.1055613458 * A * k - 0.0638541728 * B * k) ** 3;
    const t = (L - 0.0894841775 * A * k - 1.291485548 * B * k) ** 3;
    const rgb = [4.0767416621 * p - 3.3077115913 * q + 0.2309699292 * t, -1.2684380046 * p + 2.6097574011 * q - 0.3413193965 * t, -0.0041960863 * p - 0.7034186147 * q + 1.707614701 * t];
    if (rgb.some((v) => v < -0.002 || v > 1.002)) continue;
    out = `#${rgb.map((v) => Math.round(255 * Math.max(0, Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))).toString(16).padStart(2, "0")).join("")}`;
    break;
  }
  tvMemo.set(hex, out);
  return out;
}

// ---------- the 16-colour text-console palette (Terminal) ----------
const VGA: Record<string, [string, string]> = {
  red: ["#ff5555", "#aa0000"], yellow: ["#ffff55", "#aa5500"], green: ["#55ff55", "#00aa00"], cyan: ["#55ffff", "#00aaaa"],
  blue: ["#5555ff", "#0000aa"], magenta: ["#ff55ff", "#aa00aa"], gray: ["#ffffff", "#aaaaaa"],
};
let vgaOn = false;
export const setVga = (on: boolean) => (vgaOn = on);
export const isVga = () => vgaOn;
/** Nearest console colour family for any colour: [bright, dim]. */
export function vgaPair(hex: string): [string, string] {
  const m = hex.startsWith("#") ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) : (hex.match(/\d+/g) ?? ["0", "0", "0"]).slice(0, 3).map((v) => Number(v) / 255);
  const [r, g, b] = m;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const sat = mx === 0 ? 0 : (mx - mn) / mx;
  if (sat < 0.18) return VGA.gray;
  let h = 0;
  if (mx === r) h = ((g - b) / (mx - mn)) % 6;
  else if (mx === g) h = (b - r) / (mx - mn) + 2;
  else h = (r - g) / (mx - mn) + 4;
  h = (h * 60 + 360) % 360;
  const fam = h < 20 || h >= 335 ? "red" : h < 70 ? "yellow" : h < 160 ? "green" : h < 195 ? "cyan" : h < 265 ? "blue" : "magenta";
  return VGA[fam];
}
/** [r, g, b] from "#rgb", "#rrggbb" or "rgb(r, g, b)". */
export function rgbOf(c: string): [number, number, number] {
  if (c.startsWith("#")) {
    const h = c.length === 4 ? c.slice(1).split("").map((x) => x + x).join("") : c.slice(1, 7);
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
  }
  const m = c.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0];
  return [m[0] ?? 0, m[1] ?? 0, m[2] ?? 0];
}
