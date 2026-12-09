// The .elabstyle theme fields and the app's Theme, one into the other. Pure, with no imports but
// types, so the built-in themes (builtin.ts) and theme files go through the same code.
import type { Key } from "../i18n/core.ts";
import type { MapLook, Theme, ThemeId } from "./themes.ts";

/** One theme as a theme file writes it (docs/elabstyle.md). */
export interface StyleTheme {
  /** lowercase letters, digits and hyphens, 2 to 40 long; unique in its file */
  id: string;
  /** the name in the theme picker: one text, or one per language code */
  name?: string | Record<string, string>;
  /** the built-in theme whose layout and stylesheet this one builds on (default "ballot") */
  base?: ThemeId;
  dark: boolean;
  /** a theme (in this file, or built in) used when the device is in dark mode; the theme follows the device */
  night?: string;
  /** the other half of a light and dark pair, used when dark mode is switched on or off by hand */
  pair?: string;
  /** reached only through another theme's night or pair; not listed in the picker */
  hidden?: boolean;
  colors: {
    background: string; text: string; textMuted: string; rule: string; line: string; panel: string; ballot: string;
    emptyTile: string; tieTile: string; focus: string; hover: string; selected: string; danger: string;
  };
  type: {
    /** Google Fonts css2 family parameters, e.g. "Inter:wght@400..800" */
    googleFonts?: string[];
    /** font files: a built-in theme's are served with the app; a theme file's are its assets */
    fontFiles?: { family: string; src: string; weight?: string; stretch?: string }[];
    /** CSS font-family lists */
    body: string;
    headings: string;
    figures: string;
    /** font-stretch for headings (default 100%) */
    headingStretch?: string;
    /** base text size in px */
    size: number;
  };
  layout?: {
    settings?: Theme["ballot"];
    open?: Theme["open"];
    settingsOnTop?: boolean;
    moved?: string[];
    /** dress the shared parts from the design-kit tokens (themes-kit.css) */
    kit?: boolean;
    /** draw parties in the 16-colour text-console palette */
    consolePalette?: boolean;
  };
  map: {
    gap: string; softLine: string; grid: string; halo: string;
    /** the page colour faded states mix toward, as #rrggbb */
    fadeTo: string;
    fade: number;
    fadedTile: string;
    look?: MapLook;
  };
}

/** A built-in theme: a theme file's fields, named by a catalog key instead of a text. */
export type BuiltinStyle = Omit<StyleTheme, "id" | "name" | "base" | "night" | "pair"> & { id: ThemeId; label: Key; night?: ThemeId; pair?: ThemeId };

const hexRgb = (h: string): [number, number, number] => {
  const s = h.length === 4 ? h.slice(1).split("").map((c) => c + c).join("") : h.slice(1, 7);
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) || 0) as [number, number, number];
};
const rgbHex = (c: [number, number, number]) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

/** The theme a set of fields describes. Built-in themes keep their own id; a file's theme takes its base's. */
export function styleToTheme(st: StyleTheme | BuiltinStyle, extra: Partial<Theme> = {}): Theme {
  const c = st.colors;
  const m = st.map;
  const L = st.layout ?? {};
  const th: Theme = {
    id: ("label" in st ? st.id : (st.base ?? "ballot")) as ThemeId,
    label: ("label" in st ? st.label : "theme.ballot") as Key,
    dark: st.dark,
    fonts: st.type.googleFonts ?? [],
    font: st.type.body,
    head: st.type.headings,
    fig: st.type.figures,
    cond: st.type.headingStretch ?? "100%",
    size: st.type.size,
    ballot: L.settings ?? "stack",
    open: L.open ?? "zoom",
    c: {
      bg: c.background, ink: c.text, ink2: c.textMuted, rule: c.rule, line: c.line, panel: c.panel, ballot: c.ballot,
      tile: c.emptyTile, tie: c.tieTile, focus: c.focus, hover: c.hover, selected: c.selected, danger: c.danger,
    },
    map: { gap: m.gap, soft: m.softLine, grid: m.grid, halo: m.halo, fadeTo: hexRgb(m.fadeTo), fade: m.fade, fadedTile: m.fadedTile },
    ...extra,
  };
  if (m.look) th.map.look = m.look;
  if (L.settingsOnTop) th.ballotTop = true;
  if (L.moved?.length) th.moved = [...L.moved];
  if (L.kit) th.kit = true;
  if (L.consolePalette) th.vga = true;
  if (st.night) th.night = st.night as ThemeId;
  if (st.pair) th.pair = st.pair as ThemeId;
  if (st.hidden) th.hidden = true;
  if (st.type.fontFiles?.length)
    th.localFonts = st.type.fontFiles.map((f) => {
      const t: [string, string, string?, string?] = [f.family, f.src];
      if (f.weight || f.stretch) t.push(f.weight);
      if (f.stretch) t.push(f.stretch);
      return t;
    });
  return th;
}

/** A theme's fields, as a theme file writes them. */
export function themeToStyle(th: Theme, id: string, name: string | Record<string, string>, base: ThemeId): StyleTheme {
  const st: StyleTheme = {
    id,
    name,
    base,
    dark: th.dark,
    colors: {
      background: th.c.bg, text: th.c.ink, textMuted: th.c.ink2, rule: th.c.rule, line: th.c.line, panel: th.c.panel, ballot: th.c.ballot,
      emptyTile: th.c.tile, tieTile: th.c.tie, focus: th.c.focus, hover: th.c.hover, selected: th.c.selected, danger: th.c.danger,
    },
    type: { body: th.font, headings: th.head, figures: th.fig, size: th.size },
    layout: { settings: th.ballot, open: th.open },
    map: { gap: th.map.gap, softLine: th.map.soft, grid: th.map.grid, halo: th.map.halo, fadeTo: rgbHex(th.map.fadeTo), fade: th.map.fade, fadedTile: th.map.fadedTile },
  };
  if (th.fonts.length) st.type.googleFonts = [...th.fonts];
  if (th.localFonts?.length) st.type.fontFiles = th.localFonts.map(([family, src, weight, stretch]) => ({ family, src, ...(weight ? { weight } : {}), ...(stretch ? { stretch } : {}) }));
  if (th.cond !== "100%") st.type.headingStretch = th.cond;
  if (th.ballotTop) st.layout!.settingsOnTop = true;
  if (th.moved?.length) st.layout!.moved = [...th.moved];
  if (th.kit) st.layout!.kit = true;
  if (th.vga) st.layout!.consolePalette = true;
  if (th.map.look) st.map.look = JSON.parse(JSON.stringify(th.map.look)) as MapLook;
  if (th.night) st.night = th.night.replace(/^style:/, "");
  if (th.pair) st.pair = th.pair.replace(/^style:/, "");
  if (th.hidden) st.hidden = true;
  return st;
}
