// GTK: dress the app in a GTK 3 theme. Its gtk.css is read for the colours it defines
// (@define-color: the window, its text, the views, the selection, borders, errors) and a few
// widget details, and turned into a theme file, which loads like any other .elabstyle. On the
// Linux desktop app the system's own theme can be detected; elsewhere the theme's files are
// chosen by hand.
import { t } from "../i18n/core.ts";
import { addStyle, readStyle, themeName, type StyleFile } from "./elabstyle.ts";

type RGBA = [number, number, number, number];

const NAMED: Record<string, RGBA> = {
  white: [255, 255, 255, 1], black: [0, 0, 0, 1], transparent: [0, 0, 0, 0], red: [255, 0, 0, 1],
  green: [0, 128, 0, 1], blue: [0, 0, 255, 1], gray: [128, 128, 128, 1], grey: [128, 128, 128, 1],
};

const clamp = (v: number, lo = 0, hi = 255) => Math.max(lo, Math.min(hi, v));

function hexColor(s: string): RGBA | null {
  const m = /^#([0-9a-f]{3,8})$/i.exec(s);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join("");
  if (h.length !== 6 && h.length !== 8) return null;
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
  return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
}

/** split a function's arguments at top-level commas */
function args(s: string): string[] {
  const out: string[] = [];
  let depth = 0, cur = "";
  for (const c of s) {
    if (c === "(") depth++;
    if (c === ")") depth--;
    if (c === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function shade([r, g, b, a]: RGBA, k: number): RGBA {
  // GTK's shade(): scale lightness and saturation in HLS
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  let l = (max + min) / 2, s = max === min ? 0 : l <= 0.5 ? (max - min) / (max + min) : (max - min) / (2 - max - min);
  let h = 0;
  if (max !== min) {
    const d = max - min;
    h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
    h /= 6;
  }
  l = clamp(l * k, 0, 1);
  s = clamp(s * k, 0, 1);
  const hue = (p: number, q: number, x: number) => {
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    return x < 1 / 6 ? p + (q - p) * 6 * x : x < 1 / 2 ? q : x < 2 / 3 ? p + (q - p) * (2 / 3 - x) * 6 : p;
  };
  if (s === 0) return [l * 255, l * 255, l * 255, a];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  return [hue(p, q, h + 1 / 3) * 255, hue(p, q, h) * 255, hue(p, q, h - 1 / 3) * 255, a];
}

const mix = (a: RGBA, b: RGBA, k: number): RGBA => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];

/** A GTK colour expression, with its @names looked up. Null if it can't be read. */
export function gtkColor(expr: string, defs: Map<string, string>, depth = 0): RGBA | null {
  const s = expr.trim().replace(/\s+/g, " ");
  if (depth > 20 || !s) return null;
  if (s.startsWith("@")) {
    const v = defs.get(s.slice(1));
    return v === undefined ? null : gtkColor(v, defs, depth + 1);
  }
  const hx = hexColor(s);
  if (hx) return hx;
  if (NAMED[s.toLowerCase()]) return NAMED[s.toLowerCase()];
  const fn = /^([a-z_-]+)\((.*)\)$/i.exec(s);
  if (!fn) return null;
  const name = fn[1].toLowerCase();
  const a = args(fn[2]);
  const num = (x: string) => (x.endsWith("%") ? parseFloat(x) / 100 : parseFloat(x));
  const col = (x: string) => gtkColor(x, defs, depth + 1);
  switch (name) {
    case "rgb":
    case "rgba": {
      if (a.length < 3) return null;
      const ch = a.slice(0, 3).map((x) => (x.endsWith("%") ? (parseFloat(x) / 100) * 255 : parseFloat(x)));
      return ch.some((v) => !Number.isFinite(v)) ? null : [ch[0], ch[1], ch[2], a[3] !== undefined ? num(a[3]) : 1];
    }
    case "shade": {
      const c = col(a[0]);
      return c ? shade(c, num(a[1])) : null;
    }
    case "lighter": {
      const c = col(a[0]);
      return c ? shade(c, 1.3) : null;
    }
    case "darker": {
      const c = col(a[0]);
      return c ? shade(c, 0.7) : null;
    }
    case "alpha": {
      const c = col(a[0]);
      return c ? [c[0], c[1], c[2], c[3] * num(a[1])] : null;
    }
    case "mix": {
      const x = col(a[0]), y = col(a[1]);
      return x && y ? mix(x, y, num(a[2])) : null;
    }
    case "transparentize": {
      const c = col(a[0]);
      return c ? [c[0], c[1], c[2], c[3] * (1 - num(a[1]))] : null;
    }
    default:
      return null;
  }
}

/** the colour as a solid #rrggbb, laid over `under` if it's see-through */
function solid(c: RGBA, under: RGBA = [255, 255, 255, 1]): string {
  const k = clamp(c[3], 0, 1);
  const v = [0, 1, 2].map((i) => Math.round(clamp(under[i] + (c[i] - under[i]) * k)));
  return "#" + v.map((x) => x.toString(16).padStart(2, "0")).join("");
}
const rgba = (c: RGBA, a: number) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
const luma = (c: RGBA) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;

/** Every @define-color in a stylesheet (later ones win, as in GTK). */
export function gtkDefines(css: string): Map<string, string> {
  const defs = new Map<string, string>();
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of clean.matchAll(/@define-color\s+([\w-]+)\s+([^;]+);/g)) defs.set(m[1], m[2].trim());
  return defs;
}

function slug(s: string): string {
  const v = s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return ("gtk-" + (v || "theme")).slice(0, 40).replace(/-+$/, "");
}

/** Turn a GTK 3 stylesheet into a theme file. Null when it defines no usable colours. */
export function gtkToStyle(css: string, name: string): StyleFile | null {
  const defs = gtkDefines(css);
  const pick = (...names: string[]): RGBA | null => {
    for (const n of names) {
      if (!defs.has(n)) continue;
      const c = gtkColor(`@${n}`, defs);
      if (c) return c;
    }
    return null;
  };
  const bg = pick("theme_bg_color", "bg_color", "window_bg_color");
  const fg = pick("theme_fg_color", "fg_color", "window_fg_color");
  if (!bg || !fg) return null;
  const base = pick("theme_base_color", "base_color", "view_bg_color") ?? bg;
  const accent = pick("theme_selected_bg_color", "selected_bg_color", "accent_bg_color", "accent_color") ?? [53, 132, 228, 1];
  const borders = pick("borders", "unfocused_borders", "border_color");
  const muted = pick("insensitive_fg_color", "unfocused_fg_color");
  const danger = pick("error_color", "destructive_color", "error_bg_color") ?? [192, 28, 40, 1];
  const dark = luma(bg) < 0.45;
  const page = solid(bg, dark ? [0, 0, 0, 1] : [255, 255, 255, 1]);
  const under = hexColor(page)!;
  const ink = solid(fg, under);
  const inkC = hexColor(ink)!;
  const panel = solid(base, under);
  const line = borders ? solid(borders, under) : solid(mix(under, inkC, 0.18));
  const focus = solid(accent, under);
  const theme = {
    id: slug(name),
    name: { en: `GTK: ${name}`.slice(0, 60) },
    base: (dark ? "adwaita-dark" : "adwaita") as "adwaita" | "adwaita-dark",
    dark,
    colors: {
      background: page, text: ink, textMuted: muted ? solid(muted, under) : solid(mix(under, inkC, 0.6)), rule: ink, line, panel,
      ballot: panel, emptyTile: solid(mix(under, inkC, 0.12)), tieTile: solid(mix(under, inkC, 0.35)), focus,
      hover: solid(mix(under, inkC, 0.07)), selected: solid(mix(hexColor(panel)!, accent, 0.28)), danger: solid(danger, under),
    },
    type: { body: "Cantarell, \"Noto Sans\", Ubuntu, \"DejaVu Sans\", system-ui, sans-serif", headings: "Cantarell, \"Noto Sans\", Ubuntu, \"DejaVu Sans\", system-ui, sans-serif", figures: "Cantarell, \"Noto Sans\", Ubuntu, \"DejaVu Sans\", system-ui, sans-serif", size: 15 },
    layout: { settings: "stack" as const, open: "zoom" as const },
    map: { gap: panel, softLine: rgba(inkC, 0.28), grid: rgba(inkC, 0.12), halo: page, fadeTo: page, fade: 0.6, fadedTile: solid(mix(under, inkC, 0.08)) },
  };
  // a few widget details: the theme's button rounding, and its selection colour on chosen controls
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const radius = /(?:^|[}\s,])button\s*\{[^}]*?border-radius:\s*(\d+(?:\.\d+)?)px/m.exec(clean)?.[1];
  const sel = solid(accent, under);
  const selFg = solid(pick("theme_selected_fg_color", "selected_fg_color", "accent_fg_color") ?? [255, 255, 255, 1], under);
  let extra = `.seg button[aria-checked="true"], .chip[aria-pressed="true"] { background: ${sel}; color: ${selFg}; border-color: ${sel}; }\n::selection { background: ${sel}; color: ${selFg}; }\n`;
  if (radius !== undefined) extra += `:is(button, select, input:not([type="range"]), .seg, .chip) { border-radius: ${Math.min(Number(radius), 24)}px; }\n`;
  return { elabstyle: 1, description: `Colours from the GTK 3 theme ${name}`.slice(0, 300), themes: [theme], css: extra };
}

/** The stylesheet of a GTK theme chosen as files: gtk-3.0/gtk.css (or the only .css), with its local @imports filled in. */
export async function gtkCssFromFiles(files: File[]): Promise<{ css: string; name: string } | null> {
  const byPath = new Map<string, File>();
  for (const f of files) byPath.set(((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name).replace(/\\/g, "/"), f);
  const paths = [...byPath.keys()];
  const main =
    paths.find((p) => /(^|\/)gtk-3\.0\/gtk\.css$/.test(p)) ??
    paths.find((p) => /(^|\/)gtk\.css$/.test(p)) ??
    paths.find((p) => p.endsWith(".css"));
  if (!main) return null;
  const dir = (p: string) => p.slice(0, p.lastIndexOf("/") + 1);
  const read = async (p: string, depth: number): Promise<string> => {
    const f = byPath.get(p);
    if (!f || depth > 6) return "";
    let text = await f.text();
    const imports = [...text.matchAll(/@import\s+(?:url\()?\s*["']?([^"')]+)["']?\s*\)?\s*;/g)];
    for (const m of imports) {
      const target = m[1];
      if (/^(resource|https?|file):/i.test(target)) continue;
      const joined = (dir(p) + target).split("/").reduce<string[]>((acc, part) => (part === ".." ? acc.slice(0, -1) : part === "." ? acc : [...acc, part]), []).join("/");
      text = text.replace(m[0], await read(joined, depth + 1));
    }
    return text;
  };
  const css = await read(main, 0);
  const parts = main.split("/");
  const name = parts.length >= 3 && parts[parts.length - 2] === "gtk-3.0" ? parts[parts.length - 3] : parts.length >= 2 ? parts[parts.length - 2] : main.replace(/\.css$/, "");
  // a lone gtk.css says nothing of its theme's name
  return { css, name: !name || /^gtk(-dark)?$/i.test(name) ? t("style.gtkCustom") : name };
}

type Detect = { name: string; css: string; builtin?: "adwaita" | "adwaita-dark" } | null;
const desktop = (): { gtkTheme?: () => Promise<Detect> } | undefined =>
  typeof window !== "undefined" ? (window as unknown as { eaDesktop?: { gtkTheme?: () => Promise<Detect> } }).eaDesktop : undefined;

/** Whether this app can read the system's GTK theme (the Linux desktop app). */
export const canDetectGtk = () => !!desktop()?.gtkTheme;

function apply(file: StyleFile, use: (pick: `style:${string}`) => void): string {
  const r = readStyle(JSON.stringify(file));
  if (!("themes" in r)) return t("style.gtkBad");
  const { pick, kept } = addStyle(r);
  use(pick);
  const th = r.themes.find((x) => x.style === pick)!;
  return kept ? t("style.loaded", { name: themeName(th) }) : `${t("style.loaded", { name: themeName(th) })} ${t("style.why.storage")}`;
}

/** Use the system's GTK theme. Resolves with the message to show. */
export async function useSystemGtk(use: (pick: `style:${string}`) => void, useBuiltin: (id: "adwaita" | "adwaita-dark") => void): Promise<string> {
  const d = desktop();
  if (!d?.gtkTheme) return t("style.gtkWeb");
  let got: Detect = null;
  try {
    got = await d.gtkTheme();
  } catch {
    got = null;
  }
  if (!got) return t("style.gtkNone");
  if (got.builtin) {
    useBuiltin(got.builtin);
    return t("style.gtkAdwaita");
  }
  const file = gtkToStyle(got.css, got.name);
  return file ? apply(file, use) : t("style.gtkBad");
}

/** Ask for a GTK theme's files (a folder, or its .css files) and use them. Resolves with a message, or null if nothing was chosen. */
export function pickGtkTheme(use: (pick: `style:${string}`) => void, folder: boolean): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    if (folder) input.setAttribute("webkitdirectory", "");
    else input.accept = ".css,text/css";
    input.onchange = () => {
      const files = [...(input.files ?? [])];
      if (!files.length) return resolve(null);
      void gtkCssFromFiles(files).then((got) => {
        const file = got ? gtkToStyle(got.css, got.name) : null;
        resolve(file ? apply(file, use) : t("style.gtkBad"));
      });
    };
    input.click();
  });
}
