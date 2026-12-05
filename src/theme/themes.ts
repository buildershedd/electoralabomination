// Themes: each one sets the page colours (as CSS variables), the typefaces (Google Fonts,
// loaded when the theme is picked) and the colours the canvas charts and maps draw with.
// Layout, backgrounds and finishing details live in src/themes.css under :root[data-theme=…].
import type { Key } from "../i18n/core.ts";

export type ThemeId = "ballot" | "ballot-dark" | "night" | "nyt" | "ddhq" | "broadsheet" | "blueprint" | "terminal" | "charter" | "civics" | "encyclopedia" | "glass" | "glass-dark" | "material" | "material-dark" | "adwaita" | "adwaita-dark" | "newgen" | "aero" | "view" | "metro" | "redmond" | "aqua" | "fluent" | "fluent-dark" | "contrast" | "v1" | "v1-dark";
export type ThemePick = ThemeId | "auto";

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
  /** how the settings are laid out */
  ballot: "stack" | "tabs" | "accordion" | "cli" | "ribbon";
  /** what clicking a state or district does: zoom the map in place, or open its own page with an entrance */
  open: "zoom" | "page" | "turn" | "unroll" | "flip" | "load" | "wipe";
  /** the settings sit above the results, full width (Aero's ribbon, Version 1's cards) */
  ballotTop?: boolean;
  /** settings shown somewhere other than the settings panel (e.g. the race picker at the top) */
  moved?: string[];
  /** the dark version used when the device is in dark mode (the theme follows the device) */
  night?: ThemeId;
  /** the other half of a light/dark pair, used only when dark mode is switched on or off by hand */
  pair?: ThemeId;
  /** a dark version: reached through its light theme, not listed in the picker */
  hidden?: boolean;
  /** styles the shared parts (state pages, tables, editors…) from its design tokens (themes-kit.css) */
  kit?: boolean;
  /** draw parties in the 16-colour text-console palette */
  vga?: boolean;
  /** fonts the app serves itself (public/fonts), as [family, file] */
  localFonts?: [string, string, string?, string?][];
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

const HEB_SERIF = '"Frank Ruhl Libre", ';
const ballotC = { bg: "#ffffff", ink: "#000000", ink2: "#4b5058", rule: "#000000", line: "#d8dade", panel: "#ffffff", ballot: "#ffffff", tile: "#eceef1", tie: "#b8bcc3", focus: "#1b5fb4", hover: "#f1f3f5", selected: "#e4e8ee", danger: "#a3121b" };
const ballotDarkC = { bg: "#111418", ink: "#f2f3f5", ink2: "#a7adb6", rule: "#e9ebee", line: "#2c3139", panel: "#181c22", ballot: "#14181d", tile: "#2e343d", tie: "#4a505a", focus: "#6aa6ff", hover: "#1f242b", selected: "#262c35", danger: "#ff8a8a" };
const archivo = { fonts: ["Archivo:wdth,wght@62..125,400..800"], font: 'Archivo, "Helvetica Neue", Arial, sans-serif', head: 'Archivo, "Helvetica Neue", Arial, sans-serif', fig: 'Archivo, "Helvetica Neue", Arial, sans-serif', cond: "72%", size: 16, ballot: "stack" as const, open: "zoom" as const };

export const THEMES: Theme[] = [
  {
    id: "ballot", label: "theme.ballot", dark: false, pair: "ballot-dark", ...archivo, c: ballotC,
    map: { gap: "#ffffff", soft: "rgba(0,0,0,0.28)", grid: "rgba(0,0,0,0.14)", halo: "#ffffff", fadeTo: [255, 255, 255], fade: 0.6, fadedTile: "#f3f4f6", look: { texture: { kind: "paper", color: "rgba(0,0,0,0.05)" }, coast: { color: "#000000", width: 1 } } },
  },
  {
    id: "ballot-dark", label: "theme.ballotDark", dark: true, pair: "ballot", ...archivo, c: ballotDarkC,
    map: { gap: "#111418", soft: "rgba(242,243,245,0.32)", grid: "rgba(242,243,245,0.18)", halo: "#111418", fadeTo: [17, 20, 24], fade: 0.62, fadedTile: "#262b33", look: { coast: { color: "rgba(242,243,245,0.55)", width: 0.9 } } },
  },
  {
    id: "night", label: "theme.night", dark: true,
    fonts: ["Oswald:wght@500;600;700", "Rubik:wght@400;500;600;700"],
    font: 'Rubik, "Segoe UI", system-ui, sans-serif', head: 'Oswald, Rubik, "Arial Narrow", sans-serif', fig: 'Oswald, Rubik, "Arial Narrow", sans-serif', cond: "100%", size: 16, ballot: "tabs", open: "wipe",
    c: { bg: "#0b1433", ink: "#f3f6ff", ink2: "#a9b8dd", rule: "#f3f6ff", line: "#2a3a68", panel: "#121e47", ballot: "#0f1a40", tile: "#25335f", tie: "#4c5a88", focus: "#7dd3fc", hover: "#172659", selected: "#1e2f6c", danger: "#ff9b9b" },
    map: { gap: "#0b1433", soft: "rgba(243,246,255,0.32)", grid: "rgba(243,246,255,0.16)", halo: "#0b1433", fadeTo: [11, 20, 51], fade: 0.62, fadedTile: "#18244c", look: { shadow: { color: "rgba(70,140,255,0.55)", blur: 22 }, gloss: [[0, "rgba(255,255,255,0.16)"], [0.5, "rgba(255,255,255,0)"], [1, "rgba(0,0,30,0.18)"]], coast: { color: "rgba(180,210,255,0.8)", width: 1 } } },
  },
  {
    // the app as it was first handed over (Grok, November 2026): cards on warm paper, serif questions, segmented choices
    id: "v1", label: "theme.v1", dark: false, pair: "v1-dark", ballotTop: true, fonts: [],
    font: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Inter, sans-serif', head: '"Source Serif Pro", Georgia, serif', fig: '"Source Serif Pro", Georgia, serif', cond: "100%", size: 14, ballot: "stack", open: "zoom",
    c: { bg: "#f7f5f1", ink: "#151c28", ink2: "#5f6777", rule: "#151c28", line: "#dcdfe5", panel: "#ffffff", ballot: "#ffffff", tile: "#eef0f3", tie: "#9ca3af", focus: "#2d3a53", hover: "#f1eee7", selected: "#ece8df", danger: "#cf2a30" },
    map: { gap: "#ffffff", soft: "rgba(21,28,40,0.24)", grid: "rgba(21,28,40,0.12)", halo: "#ffffff", fadeTo: [255, 255, 255], fade: 0.6, fadedTile: "#f1f2f4", look: { border: 1 } },
  },
  {
    id: "v1-dark", label: "theme.v1", dark: true, pair: "v1", hidden: true, ballotTop: true, fonts: [],
    font: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Inter, sans-serif', head: '"Source Serif Pro", Georgia, serif', fig: '"Source Serif Pro", Georgia, serif', cond: "100%", size: 14, ballot: "stack", open: "zoom",
    c: { bg: "#0e131b", ink: "#f7f5f1", ink2: "#9aa3b2", rule: "#f7f5f1", line: "#2b3240", panel: "#141a24", ballot: "#141a24", tile: "#222a37", tie: "#6b7280", focus: "#d6cdb8", hover: "#1c2330", selected: "#232b39", danger: "#e5484d" },
    map: { gap: "#141a24", soft: "rgba(247,245,241,0.28)", grid: "rgba(247,245,241,0.14)", halo: "#141a24", fadeTo: [20, 26, 36], fade: 0.6, fadedTile: "#1f2633", look: { border: 1 } },
  },
  {
    id: "nyt", label: "theme.nyt", dark: false,
    fonts: ["Libre Franklin:ital,wght@0,300..900;1,400", "Source Serif 4:opsz,wght@8..60,400..800", "Frank Ruhl Libre:wght@400;700"],
    font: '"Libre Franklin", "Frank Ruhl Libre", Arial, sans-serif', head: '"Source Serif 4", "Frank Ruhl Libre", Georgia, serif', fig: '"Libre Franklin", Arial, sans-serif', cond: "100%", size: 16, ballot: "tabs", open: "page",
    c: { bg: "#ffffff", ink: "#121212", ink2: "#5a5a5a", rule: "#121212", line: "#dfdfdf", panel: "#ffffff", ballot: "#f7f7f7", tile: "#ececec", tie: "#bdbdbd", focus: "#326891", hover: "#f3f3f3", selected: "#ebebeb", danger: "#b3261e" },
    map: { gap: "#ffffff", soft: "rgba(18,18,18,0.22)", grid: "rgba(18,18,18,0.12)", halo: "#ffffff", fadeTo: [255, 255, 255], fade: 0.62, fadedTile: "#f4f4f4", look: { border: 0.8, coast: { color: "#121212", width: 0.5 } } },
  },
  {
    id: "ddhq", label: "theme.ddhq", dark: true,
    fonts: ["Inter:wght@400;500;600;700;800", "JetBrains Mono:wght@400;600"],
    font: 'Inter, "Segoe UI", system-ui, sans-serif', head: 'Inter, "Segoe UI", system-ui, sans-serif', fig: 'Inter, "Segoe UI", system-ui, sans-serif', cond: "100%", size: 15, ballot: "accordion", open: "page", moved: ["chamber"],
    c: { bg: "#0c0c0f", ink: "#f2f3f5", ink2: "#a0a4ad", rule: "#eceef1", line: "#26282e", panel: "#141519", ballot: "#0f1013", tile: "#2b2e36", tie: "#4c505a", focus: "#f5c400", hover: "#1b1d22", selected: "#22252b", danger: "#ff8a80" },
    map: { gap: "#0c0c0f", soft: "rgba(242,243,245,0.28)", grid: "rgba(242,243,245,0.14)", halo: "#0c0c0f", fadeTo: [14, 14, 18], fade: 0.62, fadedTile: "#1b1c21", look: { border: 1, coast: { color: "rgba(242,243,245,0.35)", width: 0.6 } } },
  },

  {
    id: "broadsheet", label: "theme.broadsheet", dark: false,
    fonts: ["UnifrakturCook:wght@700", "Old Standard TT:ital,wght@0,400;0,700;1,400", "PT Serif:ital,wght@0,400;0,700;1,400", "Frank Ruhl Libre:wght@400;700"],
    font: `"PT Serif", ${HEB_SERIF}Georgia, serif`, head: `"Old Standard TT", "PT Serif", ${HEB_SERIF}Georgia, serif`, fig: `"Old Standard TT", "PT Serif", ${HEB_SERIF}Georgia, serif`, cond: "100%", size: 16, ballot: "stack", open: "turn",
    c: { bg: "#eeebe3", ink: "#141414", ink2: "#4d4a44", rule: "#141414", line: "#c8c3b7", panel: "#f6f4ee", ballot: "#eeebe3", tile: "#dcd8cd", tie: "#b2ada1", focus: "#1b4f9c", hover: "#e5e1d6", selected: "#dad5c7", danger: "#9b1c1c" },
    map: { gap: "#eeebe3", soft: "rgba(20,20,20,0.28)", grid: "rgba(20,20,20,0.14)", halo: "#eeebe3", fadeTo: [238, 235, 227], fade: 0.6, fadedTile: "#e5e2d9", look: { texture: { kind: "halftone", color: "rgba(20,20,20,0.22)", size: 4 }, tint: "#eeebe3", coast: { color: "#141414", width: 1.1 } } },
  },
  {
    id: "blueprint", label: "theme.blueprint", dark: true,
    fonts: ["IBM Plex Mono:wght@400;500;600;700", "IBM Plex Sans Condensed:ital,wght@0,400;0,500;0,600;0,700;1,400", "IBM Plex Sans Hebrew:wght@400;600"],
    font: '"IBM Plex Sans Condensed", "IBM Plex Sans Hebrew", "Arial Narrow", sans-serif', head: '"IBM Plex Mono", "IBM Plex Sans Hebrew", ui-monospace, monospace', fig: '"IBM Plex Mono", ui-monospace, monospace', cond: "100%", size: 16, ballot: "tabs", open: "zoom",
    c: { bg: "#0d3b72", ink: "#eaf3ff", ink2: "#acc8ec", rule: "#eaf3ff", line: "#4470a8", panel: "#10457f", ballot: "#0f427c", tile: "#1f5594", tie: "#5079b0", focus: "#ffe58a", hover: "#164b8b", selected: "#1c5699", danger: "#ffb8b8" },
    map: { gap: "#0d3b72", soft: "rgba(234,243,255,0.35)", grid: "rgba(234,243,255,0.22)", halo: "#0d3b72", fadeTo: [13, 59, 114], fade: 0.6, fadedTile: "#174b87", look: { texture: { kind: "grid", color: "rgba(234,243,255,0.16)", size: 14 }, border: 1, coast: { color: "#eaf3ff", width: 1.4 } } },
  },
  {
    id: "terminal", label: "theme.terminal", dark: true, vga: true,
    fonts: [], localFonts: [["BigBlue Terminal", "BigBlueTerminalPlus.ttf"]],
    font: '"BigBlue Terminal", "Courier New", ui-monospace, monospace', head: '"BigBlue Terminal", "Courier New", ui-monospace, monospace', fig: '"BigBlue Terminal", "Courier New", ui-monospace, monospace', cond: "100%", size: 24, ballot: "cli", open: "load",
    c: { bg: "#000000", ink: "#ffffff", ink2: "#aaaaaa", rule: "#aaaaaa", line: "#5555ff", panel: "#000000", ballot: "#000000", tile: "#555555", tie: "#aaaaaa", focus: "#ffff55", hover: "#00aaaa", selected: "#00aaaa", danger: "#ff5555" },
    map: { gap: "#000000", soft: "rgba(170,170,170,0.55)", grid: "rgba(170,170,170,0.35)", halo: "#000000", fadeTo: [0, 0, 0], fade: 0.6, fadedTile: "#202020", look: { pixel: true, border: 1, coast: { color: "#ffffff", width: 1 } } },
  },
  {
    id: "charter", label: "theme.charter", dark: false,
    fonts: ["IM Fell English:ital@0;1", "IM Fell English SC", "EB Garamond:ital,wght@0,400;0,600;0,700;1,400", "Frank Ruhl Libre:wght@400;700"],
    font: `"EB Garamond", ${HEB_SERIF}Garamond, Georgia, serif`, head: `"IM Fell English", "EB Garamond", ${HEB_SERIF}Georgia, serif`, fig: `"IM Fell English", "EB Garamond", ${HEB_SERIF}Georgia, serif`, cond: "100%", size: 17.5, ballot: "stack", open: "unroll",
    c: { bg: "#ecdcb6", ink: "#2a1b0c", ink2: "#5b4427", rule: "#3a2511", line: "#c6ad84", panel: "#f3e6c6", ballot: "#f1e2bd", tile: "#dbc79d", tie: "#b69e72", focus: "#1d4f8f", hover: "#e5d2a6", selected: "#d9c495", danger: "#8e1b12" },
    map: { gap: "#ecdcb6", soft: "rgba(42,27,12,0.30)", grid: "rgba(42,27,12,0.16)", halo: "#ecdcb6", fadeTo: [236, 220, 182], fade: 0.55, fadedTile: "#e2d0a7", look: { texture: { kind: "paper", color: "rgba(70,40,10,0.09)" }, tint: "#ecdcb6", coast: { color: "#2a1b0c", width: 1.4 } } },
  },
  {
    id: "civics", label: "theme.civics", dark: false,
    fonts: ["Patrick Hand", "Permanent Marker", "Neucha", "Varela Round"],
    font: '"Patrick Hand", Neucha, "Varela Round", "Comic Sans MS", cursive', head: '"Permanent Marker", Neucha, "Varela Round", "Comic Sans MS", cursive', fig: '"Permanent Marker", Neucha, "Varela Round", cursive', cond: "100%", size: 18, ballot: "stack", open: "flip",
    c: { bg: "#fbfbf5", ink: "#1d2747", ink2: "#4b5579", rule: "#1d2747", line: "#c3d1ea", panel: "#ffffff", ballot: "#fff3a0", tile: "#e8ebf1", tie: "#bec4d0", focus: "#d6336c", hover: "#eef2fa", selected: "#e1e8f6", danger: "#c92a2a" },
    map: { gap: "#fbfbf5", soft: "rgba(29,39,71,0.30)", grid: "rgba(29,39,71,0.14)", halo: "#fbfbf5", fadeTo: [251, 251, 245], fade: 0.6, fadedTile: "#f0f1ec", look: { texture: { kind: "hatch", color: "rgba(255,255,255,0.32)", size: 5 }, border: 1.6, coast: { color: "#1d2747", width: 1.6 } } },
  },
  {
    // an election article in an online encyclopedia: serif headings over a sans-serif text, the settings
    // as the infobox on the right, plain grey-bordered tables and blue link-coloured controls
    id: "encyclopedia", label: "theme.encyclopedia", dark: false,
    fonts: ["Lato:ital,wght@0,400;0,700;1,400", "Libre Caslon Text:wght@400;700", "Frank Ruhl Libre:wght@400;700"],
    font: 'Lato, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, "Frank Ruhl Libre", sans-serif', head: `"Linux Libertine", "Libertinus Serif", "Libre Caslon Text", Georgia, ${HEB_SERIF}Times, serif`, fig: 'Lato, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif', cond: "100%", size: 15, ballot: "stack", open: "page",
    c: { bg: "#ffffff", ink: "#202122", ink2: "#54595d", rule: "#a2a9b1", line: "#c8ccd1", panel: "#f8f9fa", ballot: "#f8f9fa", tile: "#eaecf0", tie: "#c8ccd1", focus: "#3366cc", hover: "#eaf3ff", selected: "#dbe6fb", danger: "#bf3c2c" },
    map: { gap: "#ffffff", soft: "rgba(32,33,34,0.26)", grid: "rgba(32,33,34,0.12)", halo: "#ffffff", fadeTo: [255, 255, 255], fade: 0.6, fadedTile: "#f3f4f6", look: { border: 0.8, coast: { color: "#646464", width: 0.6 } } },
  },
  {
    // Apple's Liquid Glass: translucent, refracting glass controls floating over colourful content;
    // capsule buttons, concentric rounded corners, SF typography and the system blue
    id: "glass", label: "theme.glass", dark: false, kit: true, night: "glass-dark",
    fonts: ["Inter:wght@400..800"],
    font: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro", Inter, "Helvetica Neue", system-ui, sans-serif', head: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro", Inter, "Helvetica Neue", system-ui, sans-serif', fig: '-apple-system, BlinkMacSystemFont, "SF Pro Rounded", "SF Pro Display", Inter, system-ui, sans-serif', cond: "100%", size: 17, ballot: "stack", open: "page",
    c: { bg: "#eef1f8", ink: "#1d1d1f", ink2: "#5b5d66", rule: "#1d1d1f", line: "rgba(60,60,67,0.18)", panel: "rgba(255,255,255,0.62)", ballot: "rgba(255,255,255,0.5)", tile: "#e3e6ee", tie: "#b9bdc8", focus: "#007aff", hover: "rgba(255,255,255,0.55)", selected: "rgba(255,255,255,0.8)", danger: "#ff3b30" },
    map: { gap: "#f6f7fb", soft: "rgba(29,29,31,0.24)", grid: "rgba(29,29,31,0.12)", halo: "#ffffff", fadeTo: [240, 242, 248], fade: 0.58, fadedTile: "#e9ecf3", look: { shadow: { color: "rgba(0,0,0,0.22)", blur: 18, dy: 6 }, gloss: [[0, "rgba(255,255,255,0.35)"], [0.45, "rgba(255,255,255,0.05)"], [1, "rgba(255,255,255,0)"]] } },
  },
  {
    id: "glass-dark", label: "theme.glass", dark: true, kit: true, hidden: true,
    fonts: ["Inter:wght@400..800"],
    font: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro", Inter, "Helvetica Neue", system-ui, sans-serif', head: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro", Inter, "Helvetica Neue", system-ui, sans-serif', fig: '-apple-system, BlinkMacSystemFont, "SF Pro Rounded", "SF Pro Display", Inter, system-ui, sans-serif', cond: "100%", size: 17, ballot: "stack", open: "page",
    c: { bg: "#0b0d14", ink: "#f5f5f7", ink2: "#a1a3ad", rule: "#f5f5f7", line: "rgba(235,235,245,0.16)", panel: "rgba(44,44,52,0.55)", ballot: "rgba(36,36,44,0.5)", tile: "#2c2e38", tie: "#4b4e5a", focus: "#0a84ff", hover: "rgba(255,255,255,0.08)", selected: "rgba(255,255,255,0.16)", danger: "#ff453a" },
    map: { gap: "#1b1d26", soft: "rgba(245,245,247,0.3)", grid: "rgba(245,245,247,0.14)", halo: "#14161e", fadeTo: [20, 22, 30], fade: 0.6, fadedTile: "#22242e", look: { shadow: { color: "rgba(0,0,0,0.5)", blur: 18, dy: 6 }, gloss: [[0, "rgba(255,255,255,0.2)"], [0.45, "rgba(255,255,255,0.03)"], [1, "rgba(255,255,255,0)"]] } },
  },
  {
    // Google's Material You (Material 3): tonal colour roles from one seed, Roboto, pill-shaped
    // buttons, segmented buttons with a check, filled cards and a navigation drawer
    id: "material", label: "theme.material", dark: false, kit: true, night: "material-dark",
    fonts: ["Roboto Flex:opsz,wght@8..144,300..800"],
    font: '"Google Sans Text", "Roboto Flex", Roboto, "Segoe UI", system-ui, sans-serif', head: '"Google Sans", "Google Sans Display", "Roboto Flex", Roboto, "Segoe UI", system-ui, sans-serif', fig: '"Google Sans", "Roboto Flex", Roboto, system-ui, sans-serif', cond: "100%", size: 16, ballot: "stack", open: "page",
    c: { bg: "#fef7ff", ink: "#1d1b20", ink2: "#49454f", rule: "#6750a4", line: "#cac4d0", panel: "#f3edf7", ballot: "#f7f2fa", tile: "#e6e0e9", tie: "#c4bccd", focus: "#6750a4", hover: "rgba(29,27,32,0.08)", selected: "#e8def8", danger: "#b3261e" },
    map: { gap: "#fef7ff", soft: "rgba(29,27,32,0.26)", grid: "rgba(29,27,32,0.12)", halo: "#fef7ff", fadeTo: [254, 247, 255], fade: 0.6, fadedTile: "#f1ebf4", look: { shadow: { color: "rgba(0,0,0,0.2)", blur: 6, dy: 2 } } },
  },
  {
    id: "material-dark", label: "theme.material", dark: true, kit: true, hidden: true,
    fonts: ["Roboto Flex:opsz,wght@8..144,300..800"],
    font: '"Google Sans Text", "Roboto Flex", Roboto, "Segoe UI", system-ui, sans-serif', head: '"Google Sans", "Google Sans Display", "Roboto Flex", Roboto, "Segoe UI", system-ui, sans-serif', fig: '"Google Sans", "Roboto Flex", Roboto, system-ui, sans-serif', cond: "100%", size: 16, ballot: "stack", open: "page",
    c: { bg: "#141218", ink: "#e6e0e9", ink2: "#cac4d0", rule: "#d0bcff", line: "#49454f", panel: "#211f26", ballot: "#1d1b20", tile: "#36343b", tie: "#56525e", focus: "#d0bcff", hover: "rgba(230,224,233,0.08)", selected: "#4a4458", danger: "#f2b8b5" },
    map: { gap: "#141218", soft: "rgba(230,224,233,0.3)", grid: "rgba(230,224,233,0.14)", halo: "#141218", fadeTo: [20, 18, 24], fade: 0.6, fadedTile: "#2b2930", look: { shadow: { color: "rgba(0,0,0,0.5)", blur: 6, dy: 2 } } },
  },
  {
    // GNOME's libadwaita: a header bar, a sidebar, boxed lists of rows, linked button groups,
    // Adwaita Sans (Cantarell before it) and the GNOME blue accent
    id: "adwaita", label: "theme.adwaita", dark: false, kit: true, night: "adwaita-dark",
    fonts: ["Inter:wght@400..800"],
    font: '"Adwaita Sans", Cantarell, Inter, "Noto Sans", system-ui, sans-serif', head: '"Adwaita Sans", Cantarell, Inter, "Noto Sans", system-ui, sans-serif', fig: '"Adwaita Sans", Cantarell, Inter, "Noto Sans", system-ui, sans-serif', cond: "100%", size: 15, ballot: "stack", open: "page",
    c: { bg: "#fafafb", ink: "#2e2e33", ink2: "#6c6c72", rule: "#2e2e33", line: "rgba(0,0,6,0.1)", panel: "#ffffff", ballot: "#ebebed", tile: "#e6e6e9", tie: "#c0c0c6", focus: "#3584e4", hover: "rgba(0,0,6,0.05)", selected: "rgba(0,0,6,0.1)", danger: "#c01c28" },
    map: { gap: "#ffffff", soft: "rgba(0,0,6,0.26)", grid: "rgba(0,0,6,0.12)", halo: "#ffffff", fadeTo: [255, 255, 255], fade: 0.6, fadedTile: "#f1f1f3", look: { border: 1.4, shadow: { color: "rgba(0,0,0,0.12)", blur: 3, dy: 1 } } },
  },
  {
    id: "adwaita-dark", label: "theme.adwaita", dark: true, kit: true, hidden: true,
    fonts: ["Inter:wght@400..800"],
    font: '"Adwaita Sans", Cantarell, Inter, "Noto Sans", system-ui, sans-serif', head: '"Adwaita Sans", Cantarell, Inter, "Noto Sans", system-ui, sans-serif', fig: '"Adwaita Sans", Cantarell, Inter, "Noto Sans", system-ui, sans-serif', cond: "100%", size: 15, ballot: "stack", open: "page",
    c: { bg: "#222226", ink: "#ffffff", ink2: "#b4b4b8", rule: "#ffffff", line: "rgba(255,255,255,0.1)", panel: "#36363a", ballot: "#2e2e32", tile: "#3a3a3f", tie: "#5b5b62", focus: "#78aeed", hover: "rgba(255,255,255,0.07)", selected: "rgba(255,255,255,0.12)", danger: "#ff7b63" },
    map: { gap: "#1d1d20", soft: "rgba(255,255,255,0.28)", grid: "rgba(255,255,255,0.13)", halo: "#1d1d20", fadeTo: [29, 29, 32], fade: 0.6, fadedTile: "#2a2a2e", look: { border: 1.4, shadow: { color: "rgba(0,0,0,0.4)", blur: 3, dy: 1 } } },
  },
  {
    // New Generation: the command-centre screens of a late-90s mecha anime: black glass, amber
    // wireframe, warning red, hexagons, squeezed heavy serif title cards and condensed readouts
    id: "newgen", label: "theme.newgen", dark: true, kit: true,
    fonts: ["Shippori Mincho B1:wght@800", "Barlow Condensed:ital,wght@0,400;0,500;0,600;0,700;1,500", "Share Tech Mono"],
    font: '"Barlow Condensed", "Roboto Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif', head: '"Shippori Mincho B1", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", "Times New Roman", Times, serif', fig: '"Barlow Condensed", "Roboto Condensed", "Arial Narrow", sans-serif', cond: "100%", size: 17, ballot: "tabs", open: "wipe",
    c: { bg: "#000000", ink: "#f4efe4", ink2: "#ff9d2e", rule: "#ff8a00", line: "#4d2c00", panel: "#060606", ballot: "#040404", tile: "#1a1a1a", tie: "#3c3c3c", focus: "#3dff6f", hover: "#1d1203", selected: "#2c1a03", danger: "#ff2d2d" },
    map: { gap: "#000000", soft: "rgba(255,138,0,0.38)", grid: "rgba(255,138,0,0.22)", halo: "#000000", fadeTo: [0, 0, 0], fade: 0.62, fadedTile: "#141414", look: { shadow: { color: "rgba(255,138,0,0.55)", blur: 14 }, coast: { color: "#ff8a00", width: 1.2 } } },
  },
  {
    // Aero: Windows Vista. Translucent glass window frames over an aurora desktop, white client
    // areas, glossy gradient buttons with a blue glow, group boxes, Segoe UI
    id: "aero", label: "theme.aero", dark: false, kit: true,
    fonts: ["Noto Sans:wght@400;600;700"],
    font: '"Segoe UI", Selawik, "Noto Sans", Tahoma, Geneva, Verdana, sans-serif', head: '"Segoe UI", Selawik, "Noto Sans", Tahoma, sans-serif', fig: '"Segoe UI", Selawik, "Noto Sans", Tahoma, sans-serif', cond: "100%", size: 14.5, ballot: "ribbon", open: "page",
    c: { bg: "#ffffff", ink: "#1e1e1e", ink2: "#5a6270", rule: "#3c7fb1", line: "#d5dfe5", panel: "#ffffff", ballot: "#ffffff", tile: "#e8ecf0", tie: "#c2c8d0", focus: "#3399ff", hover: "#e5f3fb", selected: "#cce8ff", danger: "#c42b1c" },
    map: { gap: "#ffffff", soft: "rgba(30,30,30,0.26)", grid: "rgba(30,30,30,0.12)", halo: "#ffffff", fadeTo: [255, 255, 255], fade: 0.6, fadedTile: "#f1f4f7", look: { shadow: { color: "rgba(0,40,90,0.28)", blur: 12, dy: 4 }, gloss: [[0, "rgba(255,255,255,0.28)"], [0.4, "rgba(255,255,255,0.06)"], [0.6, "rgba(255,255,255,0)"], [1, "rgba(255,255,255,0.06)"]] } },
  },
  {
    // View: the first Aero look, kept as its own theme. Translucent glass window frames over an aurora desktop, white client
    // areas, glossy gradient buttons with a blue glow, group boxes, Segoe UI
    id: "view", label: "theme.view", dark: false, kit: true,
    fonts: ["Noto Sans:wght@400;600;700"],
    font: '"Segoe UI", Selawik, "Noto Sans", Tahoma, Geneva, Verdana, sans-serif', head: '"Segoe UI", Selawik, "Noto Sans", Tahoma, sans-serif', fig: '"Segoe UI", Selawik, "Noto Sans", Tahoma, sans-serif', cond: "100%", size: 14.5, ballot: "stack", open: "page",
    c: { bg: "#ffffff", ink: "#1e1e1e", ink2: "#5a6270", rule: "#3c7fb1", line: "#d5dfe5", panel: "#ffffff", ballot: "#ffffff", tile: "#e8ecf0", tie: "#c2c8d0", focus: "#3399ff", hover: "#e5f3fb", selected: "#cce8ff", danger: "#c42b1c" },
    map: { gap: "#ffffff", soft: "rgba(30,30,30,0.26)", grid: "rgba(30,30,30,0.12)", halo: "#ffffff", fadeTo: [255, 255, 255], fade: 0.6, fadedTile: "#f1f4f7", look: { shadow: { color: "rgba(150,220,255,0.6)", blur: 20 }, gloss: [[0, "rgba(255,255,255,0.42)"], [0.4, "rgba(255,255,255,0.1)"], [0.6, "rgba(255,255,255,0)"], [1, "rgba(120,200,255,0.12)"]], coast: { color: "rgba(255,255,255,0.9)", width: 1.2 } } },
  },
  {
    // Metro: Windows 8.1. Flat colour, no chrome, big light Segoe headings, live tiles, a settings
    // flyout, pivot headers and the square toggle switch
    id: "metro", label: "theme.metro", dark: true, kit: true,
    fonts: ["Open Sans:wght@300..700"],
    font: '"Segoe UI", "Segoe UI Web (West European)", Selawik, "Open Sans", "Helvetica Neue", sans-serif', head: '"Segoe UI Light", "Segoe UI", Selawik, "Open Sans", "Helvetica Neue", sans-serif', fig: '"Segoe UI Light", "Segoe UI", Selawik, "Open Sans", sans-serif', cond: "100%", size: 15, ballot: "stack", open: "page",
    c: { bg: "#1d1d1d", ink: "#ffffff", ink2: "#a8a8a8", rule: "#ffffff", line: "#3d3d3d", panel: "#262626", ballot: "#ffffff", tile: "#3a3a3a", tie: "#5a5a5a", focus: "#1ba1e2", hover: "#333333", selected: "#1ba1e2", danger: "#e51400" },
    map: { gap: "#1d1d1d", soft: "rgba(255,255,255,0.3)", grid: "rgba(255,255,255,0.14)", halo: "#1d1d1d", fadeTo: [29, 29, 29], fade: 0.6, fadedTile: "#2a2a2a", look: { border: 1.8 } },
  },
  {
    // Redmond: Windows 2000. The page is a management console window (title bar, menus,
    // toolbar, console tree, results pane, status bar) in the 3D grey of the era, in an aliased 8-point font
    id: "redmond", label: "theme.redmond", dark: false, kit: true,
    fonts: [], localFonts: [["W95FA", "W95FA.woff2", undefined, "113.64%"], ["EA Pixel Sans", "EAPixelSans-Regular.woff"], ["EA Pixel Sans", "EAPixelSans-Bold.woff", "700"]],
    font: '"W95FA", "EA Pixel Sans", Tahoma, "Microsoft Sans Serif", Verdana, "DejaVu Sans", Geneva, sans-serif', head: '"W95FA", "EA Pixel Sans", Tahoma, Verdana, "DejaVu Sans", sans-serif', fig: '"W95FA", "EA Pixel Sans", Tahoma, Verdana, "DejaVu Sans", sans-serif', cond: "100%", size: 11, ballot: "tabs", open: "zoom",
    c: { bg: "#d4d0c8", ink: "#000000", ink2: "#404040", rule: "#808080", line: "#a0a0a0", panel: "#ffffff", ballot: "#d4d0c8", tile: "#e0ded8", tie: "#b0aca4", focus: "#0a246a", hover: "#e8e6e1", selected: "#0a246a", danger: "#c00000" },
    map: { gap: "#ffffff", soft: "rgba(0,0,0,0.3)", grid: "rgba(0,0,0,0.14)", halo: "#ffffff", fadeTo: [255, 255, 255], fade: 0.6, fadedTile: "#eeece8", look: { pixel: true, border: 1, coast: { color: "#000000", width: 1 } } },
  },
  {
    // Aqua: Mac OS X 10.0. Pinstriped window backgrounds, gel buttons (the default one blue),
    // the red, yellow and green window buttons, brushed tab panes, Lucida Grande
    id: "aqua", label: "theme.aqua", dark: false, kit: true,
    fonts: [],
    font: '"Lucida Grande", "Lucida Sans Unicode", "Lucida Sans", "DejaVu Sans", Geneva, Verdana, sans-serif', head: '"Lucida Grande", "Lucida Sans Unicode", "DejaVu Sans", Geneva, sans-serif', fig: '"Lucida Grande", "Lucida Sans Unicode", "DejaVu Sans", Geneva, sans-serif', cond: "100%", size: 13, ballot: "stack", open: "page",
    c: { bg: "#ececec", ink: "#000000", ink2: "#4c4c4c", rule: "#7a7a7a", line: "#c3c3c3", panel: "#ffffff", ballot: "#f2f2f2", tile: "#e3e3e3", tie: "#bdbdbd", focus: "#3875d7", hover: "#e8eef9", selected: "#b5d5ff", danger: "#c4161c" },
    map: { gap: "#ffffff", soft: "rgba(0,0,0,0.26)", grid: "rgba(0,0,0,0.12)", halo: "#ffffff", fadeTo: [255, 255, 255], fade: 0.6, fadedTile: "#efefef", look: { shadow: { color: "rgba(0,0,0,0.35)", blur: 10, dy: 5 }, gloss: [[0, "rgba(255,255,255,0.5)"], [0.35, "rgba(255,255,255,0.16)"], [0.6, "rgba(255,255,255,0)"], [0.9, "rgba(255,255,255,0.1)"], [1, "rgba(255,255,255,0.25)"]], coast: { color: "rgba(0,0,0,0.45)", width: 0.8 } } },
  },
  {
    // Fluent: Windows 11. Mica base layer, Segoe UI Variable on the Windows type ramp, 4px controls
    // and 8px containers, an accent colour used sparingly, acrylic only on transient surfaces
    id: "fluent", label: "theme.fluent", dark: false, kit: true, night: "fluent-dark",
    fonts: ["Noto Sans:wght@400;600"],
    font: '"Segoe UI Variable Text", "Segoe UI Variable", "Segoe UI", Selawik, "Noto Sans", system-ui, sans-serif', head: '"Segoe UI Variable Display", "Segoe UI Variable", "Segoe UI", Selawik, "Noto Sans", system-ui, sans-serif', fig: '"Segoe UI Variable Display", "Segoe UI Variable", "Segoe UI", Selawik, "Noto Sans", sans-serif', cond: "100%", size: 14, ballot: "stack", open: "page",
    c: { bg: "#f3f3f3", ink: "#1a1a1a", ink2: "#5d5d5d", rule: "#e5e5e5", line: "#e5e5e5", panel: "#fbfbfb", ballot: "#fbfbfb", tile: "#ececec", tie: "#c8c8c8", focus: "#005fb8", hover: "#f0f0f0", selected: "#e8f0fa", danger: "#c42b1c" },
    map: { gap: "#fbfbfb", soft: "rgba(0,0,0,0.26)", grid: "rgba(0,0,0,0.1)", halo: "#fbfbfb", fadeTo: [251, 251, 251], fade: 0.6, fadedTile: "#f0f0f0", look: { shadow: { color: "rgba(0,0,0,0.14)", blur: 8, dy: 2 }, border: 1 } },
  },
  {
    id: "fluent-dark", label: "theme.fluent", dark: true, kit: true, hidden: true,
    fonts: ["Noto Sans:wght@400;600"],
    font: '"Segoe UI Variable Text", "Segoe UI Variable", "Segoe UI", Selawik, "Noto Sans", system-ui, sans-serif', head: '"Segoe UI Variable Display", "Segoe UI Variable", "Segoe UI", Selawik, "Noto Sans", system-ui, sans-serif', fig: '"Segoe UI Variable Display", "Segoe UI Variable", "Segoe UI", Selawik, "Noto Sans", sans-serif', cond: "100%", size: 14, ballot: "stack", open: "page",
    c: { bg: "#202020", ink: "#ffffff", ink2: "#c5c5c5", rule: "#3a3a3a", line: "#3a3a3a", panel: "#2b2b2b", ballot: "#2b2b2b", tile: "#3a3a3a", tie: "#5a5a5a", focus: "#60cdff", hover: "#323232", selected: "#2d3b4a", danger: "#ff99a4" },
    map: { gap: "#2b2b2b", soft: "rgba(255,255,255,0.28)", grid: "rgba(255,255,255,0.12)", halo: "#2b2b2b", fadeTo: [43, 43, 43], fade: 0.6, fadedTile: "#333333", look: { shadow: { color: "rgba(0,0,0,0.45)", blur: 8, dy: 2 }, border: 1 } },
  },
  {
    id: "contrast", label: "theme.contrast", dark: true,
    fonts: ["Atkinson Hyperlegible:ital,wght@0,400;0,700;1,400"],
    font: '"Atkinson Hyperlegible", Verdana, system-ui, sans-serif', head: '"Atkinson Hyperlegible", Verdana, system-ui, sans-serif', fig: '"Atkinson Hyperlegible", Verdana, system-ui, sans-serif', cond: "100%", size: 18, ballot: "stack", open: "page",
    c: { bg: "#000000", ink: "#ffffff", ink2: "#ececec", rule: "#ffffff", line: "#a0a0a0", panel: "#000000", ballot: "#000000", tile: "#2b2b2b", tie: "#6a6a6a", focus: "#ffe500", hover: "#1c1c1c", selected: "#2a2a2a", danger: "#ff7070" },
    map: { gap: "#000000", soft: "rgba(255,255,255,0.5)", grid: "rgba(255,255,255,0.3)", halo: "#000000", fadeTo: [0, 0, 0], fade: 0.5, fadedTile: "#151515", look: { border: 2.2, coast: { color: "#ffffff", width: 2 } } },
  },
];
export const THEME_BY_ID = new Map(THEMES.map((x) => [x.id, x]));
/** Picker order (Match device first). */
export const THEME_PICKS: { id: ThemePick; label: Key }[] = [{ id: "auto", label: "theme.auto" }, ...THEMES.filter((x) => !x.hidden).map((x) => ({ id: x.id, label: x.label }))];

export type DarkMode = "auto" | "on" | "off";

/**
 * The theme to draw. Dark mode "auto" follows the device for themes that have a dark version
 * (`night`) and leaves the rest as they are; "on" and "off" pick the dark or light half of a pair.
 */
export function resolveTheme(pick: ThemePick, osDark: boolean, mode: DarkMode = "auto"): Theme {
  if (pick === "auto") pick = (mode === "auto" ? osDark : mode === "on") ? "ballot-dark" : "ballot";
  const th = THEME_BY_ID.get(pick) ?? THEMES[0];
  const wantDark = mode === "auto" ? (th.night ? osDark : th.dark) : mode === "on";
  if (wantDark && !th.dark) return THEME_BY_ID.get(th.night ?? th.pair ?? th.id) ?? th;
  if (!wantDark && th.dark) return THEME_BY_ID.get(th.pair ?? th.id) ?? th;
  return th;
}
/** Whether a picked theme changes with the device's light or dark mode. */
export const followsDevice = (pick: ThemePick) => pick === "auto" || !!THEME_BY_ID.get(pick)?.night;
/** Whether a picked theme has both a light and a dark version, so the dark mode switch can change it. */
export const hasDarkMode = (pick: ThemePick) => pick === "auto" || !!(THEME_BY_ID.get(pick)?.night || THEME_BY_ID.get(pick)?.pair);

const loadedFonts = new Set<string>();
/** Put the theme's colours, fonts and data-theme on the page. */
export function applyTheme(th: Theme) {
  setVga(!!th.vga);
  const root = document.documentElement;
  root.dataset.theme = th.id;
  // a theme's light and dark versions share one family name for the stylesheet
  root.dataset.family = th.id.replace(/-dark$/, "");
  if (th.kit) root.dataset.kit = "";
  else delete root.dataset.kit;
  root.dataset.mode = th.dark ? "dark" : "light";
  const v: Record<string, string> = {
    "--bg": th.c.bg, "--ink": th.c.ink, "--ink-2": th.c.ink2, "--rule": th.c.rule, "--line": th.c.line, "--panel": th.c.panel, "--ballot": th.c.ballot,
    "--tile-empty": th.c.tile, "--tile-tie": th.c.tie, "--focus": th.c.focus, "--hover": th.c.hover, "--selected": th.c.selected, "--danger": th.c.danger,
    "--font": th.font, "--font-head": th.head, "--font-fig": th.fig, "--cond": th.cond, "--size": `${th.size}px`,
  };
  for (const [k, val] of Object.entries(v)) root.style.setProperty(k, val);
  root.style.colorScheme = th.dark ? "dark" : "light";
  for (const [family, file, weight, sizeAdjust] of th.localFonts ?? []) {
    if (loadedFonts.has(file) || typeof FontFace === "undefined") continue;
    loadedFonts.add(file);
    // served beside the page, like the map data
    // a pixel font is only crisp at its own grid, so it can be scaled to land there at the theme's size
    const desc: Record<string, string> = {};
    if (weight) desc.weight = weight;
    if (sizeAdjust) desc.sizeAdjust = sizeAdjust;
    const face = new FontFace(family, `url(${new URL("fonts/" + file, document.baseURI).href})`, desc as FontFaceDescriptors);
    face.load().then((f) => {
      document.fonts.add(f);
      window.dispatchEvent(new Event("ea-fonts"));
    }, () => loadedFonts.delete(file));
  }
  const key = th.fonts.join("|");
  if (th.fonts.length && !loadedFonts.has(key)) {
    loadedFonts.add(key);
    const link = document.createElement("link");
    link.rel = "stylesheet";
    // the Android app carries its fonts (mobile/build-app.mjs); the web page asks Google Fonts
    link.href = document.documentElement.classList.contains("native-app") ? `gf/${fontFile(th.fonts)}.css` : googleFontsUrl(th.fonts);
    document.head.appendChild(link);
  }
  // canvases draw text with these fonts: redraw once they arrive
  document.fonts?.ready.then(() => window.dispatchEvent(new Event("ea-fonts")));
}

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
