// The built-in themes, written in the .elabstyle format (theme/stylemap.ts, docs/elabstyle.md):
// the same fields a theme file has, so any of them can be exported, edited and loaded back.
// A built-in theme's layout and finishing details live in the stylesheets under
// :root[data-theme=…] and [data-family=…]; a theme file reaches them through its "base".
import type { BuiltinStyle } from "./stylemap.ts";

/** Microsoft's free twin of Segoe UI (themes.ts uses the real one where the computer has it) */
const SELAWIK = [{ family: "Selawik", src: "Selawik-Light.woff2", weight: "300" }, { family: "Selawik", src: "Selawik-Regular.woff2", weight: "400" }, { family: "Selawik", src: "Selawik-Semibold.woff2", weight: "600" }, { family: "Selawik", src: "Selawik-Bold.woff2", weight: "700" }];

/** Carbon's face, IBM Plex Sans, as IBM ships it (Latin; the other scripts come from Google Fonts) */
const PLEX = [{ family: "IBM Plex Sans", src: "IBMPlexSans-Light.woff2", weight: "300" }, { family: "IBM Plex Sans", src: "IBMPlexSans-Regular.woff2", weight: "400" }, { family: "IBM Plex Sans", src: "IBMPlexSans-SemiBold.woff2", weight: "600" }];

export const BUILTIN: BuiltinStyle[] = [
  {
    id: "ballot", label: "theme.ballot", dark: false, pair: "ballot-dark",
    colors: { background: "#ffffff", text: "#000000", textMuted: "#4b5058", rule: "#000000", line: "#d8dade", panel: "#ffffff", ballot: "#ffffff", emptyTile: "#eceef1", tieTile: "#b8bcc3", focus: "#1b5fb4", hover: "#f1f3f5", selected: "#e4e8ee", danger: "#a3121b" },
    type: { googleFonts: ["Archivo:wdth,wght@62..125,400..800", "Courier Prime:wght@400;700"], body: "Archivo, \"Helvetica Neue\", Arial, sans-serif", headings: "Archivo, \"Helvetica Neue\", Arial, sans-serif", figures: "Archivo, \"Helvetica Neue\", Arial, sans-serif", headingStretch: "72%", size: 16 },
    layout: { settings: "stack", open: "zoom" },
    map: { gap: "#ffffff", softLine: "rgba(0,0,0,0.28)", grid: "rgba(0,0,0,0.14)", halo: "#ffffff", fadeTo: "#ffffff", fade: 0.6, fadedTile: "#f3f4f6", look: { texture: { kind: "paper", color: "rgba(0,0,0,0.05)" }, coast: { color: "#000000", width: 1 } } },
  },
  {
    id: "ballot-dark", label: "theme.ballotDark", dark: true, pair: "ballot",
    colors: { background: "#111418", text: "#f2f3f5", textMuted: "#a7adb6", rule: "#e9ebee", line: "#2c3139", panel: "#181c22", ballot: "#14181d", emptyTile: "#2e343d", tieTile: "#4a505a", focus: "#6aa6ff", hover: "#1f242b", selected: "#262c35", danger: "#ff8a8a" },
    type: { googleFonts: ["Archivo:wdth,wght@62..125,400..800", "Courier Prime:wght@400;700"], body: "Archivo, \"Helvetica Neue\", Arial, sans-serif", headings: "Archivo, \"Helvetica Neue\", Arial, sans-serif", figures: "Archivo, \"Helvetica Neue\", Arial, sans-serif", headingStretch: "72%", size: 16 },
    layout: { settings: "stack", open: "zoom" },
    map: { gap: "#111418", softLine: "rgba(242,243,245,0.32)", grid: "rgba(242,243,245,0.18)", halo: "#111418", fadeTo: "#111418", fade: 0.62, fadedTile: "#262b33", look: { coast: { color: "rgba(242,243,245,0.55)", width: 0.9 } } },
  },
  {
    id: "night", label: "theme.night", dark: true,
    colors: { background: "#170033", text: "#ffffff", textMuted: "#c6b3de", rule: "#ffffff", line: "#45266f", panel: "#210a45", ballot: "#210a45", emptyTile: "#33165c", tieTile: "#7a5ca3", focus: "#c9a6ff", hover: "#30125a", selected: "#40207a", danger: "#ff9b9b" },
    type: { googleFonts: ["Oswald:wght@500;600;700", "Rubik:wght@400;500;600;700;800;900", "JetBrains Mono:wght@400;700"], body: "Rubik, \"Segoe UI\", system-ui, sans-serif", headings: "Oswald, Rubik, \"Arial Narrow\", sans-serif", figures: "Oswald, Rubik, \"Arial Narrow\", sans-serif", size: 16 },
    layout: { settings: "tabs", open: "zoom" },
    map: { gap: "#170033", softLine: "rgba(255,255,255,0.32)", grid: "rgba(255,255,255,0.14)", halo: "#170033", fadeTo: "#170033", fade: 0.62, fadedTile: "#2a1050" },
  },
  // the Election Night of before the redesign
  {
    id: "altnet", label: "theme.altnet", dark: true,
    colors: { background: "#0b1433", text: "#f3f6ff", textMuted: "#a9b8dd", rule: "#f3f6ff", line: "#2a3a68", panel: "#121e47", ballot: "#0f1a40", emptyTile: "#25335f", tieTile: "#4c5a88", focus: "#7dd3fc", hover: "#172659", selected: "#1e2f6c", danger: "#ff9b9b" },
    type: { googleFonts: ["Oswald:wght@500;600;700", "Rubik:wght@400;500;600;700", "JetBrains Mono:wght@400;700"], body: "Rubik, \"Segoe UI\", system-ui, sans-serif", headings: "Oswald, Rubik, \"Arial Narrow\", sans-serif", figures: "Oswald, Rubik, \"Arial Narrow\", sans-serif", size: 16 },
    layout: { settings: "tabs", open: "wipe" },
    map: { gap: "#0b1433", softLine: "rgba(243,246,255,0.32)", grid: "rgba(243,246,255,0.16)", halo: "#0b1433", fadeTo: "#0b1433", fade: 0.62, fadedTile: "#18244c", look: { shadow: { color: "rgba(70,140,255,0.55)", blur: 22 }, gloss: [[0, "rgba(255,255,255,0.09)"], [0.45, "rgba(255,255,255,0)"], [1, "rgba(0,0,30,0.24)"]], coast: { color: "rgba(180,210,255,0.8)", width: 1 } } },
  },
  // the app as it was first handed over (Grok, November 2026): cards on warm paper, serif questions, segmented choices
  {
    id: "v1", label: "theme.v1", dark: false, pair: "v1-dark",
    colors: { background: "#f7f5f1", text: "#151c28", textMuted: "#5f6777", rule: "#151c28", line: "#dcdfe5", panel: "#ffffff", ballot: "#ffffff", emptyTile: "#eef0f3", tieTile: "#9ca3af", focus: "#2d3a53", hover: "#f1eee7", selected: "#ece8df", danger: "#cf2a30" },
    type: { googleFonts: ["Source Serif 4:opsz,wght@8..60,400..800"], body: "ui-sans-serif, system-ui, -apple-system, \"Segoe UI\", Roboto, Inter, sans-serif", headings: "\"Source Serif Pro\", \"Source Serif 4\", Georgia, serif", figures: "\"Source Serif Pro\", \"Source Serif 4\", Georgia, serif", size: 14 },
    layout: { settings: "stack", open: "zoom", settingsOnTop: true },
    map: { gap: "#ffffff", softLine: "rgba(21,28,40,0.24)", grid: "rgba(21,28,40,0.12)", halo: "#ffffff", fadeTo: "#ffffff", fade: 0.6, fadedTile: "#f1f2f4", look: { border: 1 } },
  },
  {
    id: "v1-dark", label: "theme.v1", dark: true, pair: "v1", hidden: true,
    colors: { background: "#0e131b", text: "#f7f5f1", textMuted: "#9aa3b2", rule: "#f7f5f1", line: "#2b3240", panel: "#141a24", ballot: "#141a24", emptyTile: "#222a37", tieTile: "#6b7280", focus: "#d6cdb8", hover: "#1c2330", selected: "#232b39", danger: "#e5484d" },
    type: { googleFonts: ["Source Serif 4:opsz,wght@8..60,400..800"], body: "ui-sans-serif, system-ui, -apple-system, \"Segoe UI\", Roboto, Inter, sans-serif", headings: "\"Source Serif Pro\", \"Source Serif 4\", Georgia, serif", figures: "\"Source Serif Pro\", \"Source Serif 4\", Georgia, serif", size: 14 },
    layout: { settings: "stack", open: "zoom", settingsOnTop: true },
    map: { gap: "#141a24", softLine: "rgba(247,245,241,0.28)", grid: "rgba(247,245,241,0.14)", halo: "#141a24", fadeTo: "#141a24", fade: 0.6, fadedTile: "#1f2633", look: { border: 1 } },
  },
  {
    id: "nyt", label: "theme.nyt", dark: false,
    colors: { background: "#ffffff", text: "#121212", textMuted: "#5a5a5a", rule: "#121212", line: "#dfdfdf", panel: "#ffffff", ballot: "#f7f7f7", emptyTile: "#ececec", tieTile: "#bdbdbd", focus: "#326891", hover: "#f3f3f3", selected: "#ebebeb", danger: "#b3261e" },
    type: { googleFonts: ["Libre Franklin:ital,wght@0,300..900;1,400", "Source Serif 4:opsz,wght@8..60,400..800", "Frank Ruhl Libre:wght@400;700"], body: "\"Libre Franklin\", \"Frank Ruhl Libre\", Arial, sans-serif", headings: "\"Source Serif 4\", \"Frank Ruhl Libre\", Georgia, serif", figures: "\"Libre Franklin\", Arial, sans-serif", size: 16 },
    layout: { settings: "tabs", open: "page" },
    map: { gap: "#ffffff", softLine: "rgba(18,18,18,0.22)", grid: "rgba(18,18,18,0.12)", halo: "#ffffff", fadeTo: "#ffffff", fade: 0.62, fadedTile: "#f4f4f4", look: { border: 0.8, coast: { color: "#121212", width: 0.5 } } },
  },
  {
    id: "ddhq", label: "theme.ddhq", dark: true,
    colors: { background: "#0c0c0f", text: "#f2f3f5", textMuted: "#a0a4ad", rule: "#eceef1", line: "#26282e", panel: "#141519", ballot: "#0f1013", emptyTile: "#2b2e36", tieTile: "#4c505a", focus: "#f5c400", hover: "#1b1d22", selected: "#22252b", danger: "#ff8a80" },
    type: { googleFonts: ["Inter:wght@400;500;600;700;800", "JetBrains Mono:wght@400;600"], body: "Inter, \"Segoe UI\", system-ui, sans-serif", headings: "Inter, \"Segoe UI\", system-ui, sans-serif", figures: "Inter, \"Segoe UI\", system-ui, sans-serif", size: 15 },
    layout: { settings: "accordion", open: "page", moved: ["chamber"] },
    map: { gap: "#0c0c0f", softLine: "rgba(242,243,245,0.28)", grid: "rgba(242,243,245,0.14)", halo: "#0c0c0f", fadeTo: "#0e0e12", fade: 0.62, fadedTile: "#1b1c21", look: { border: 1, coast: { color: "rgba(242,243,245,0.35)", width: 0.6 } } },
  },
  {
    id: "broadsheet", label: "theme.broadsheet", dark: false,
    colors: { background: "#eeebe3", text: "#141414", textMuted: "#4d4a44", rule: "#141414", line: "#c8c3b7", panel: "#f6f4ee", ballot: "#eeebe3", emptyTile: "#dcd8cd", tieTile: "#b2ada1", focus: "#1b4f9c", hover: "#e5e1d6", selected: "#dad5c7", danger: "#9b1c1c" },
    type: { googleFonts: ["UnifrakturCook:wght@700", "Old Standard TT:ital,wght@0,400;0,700;1,400", "PT Serif:ital,wght@0,400;0,700;1,400", "Frank Ruhl Libre:wght@400;700", "Courier Prime:wght@400;700"], body: "\"PT Serif\", \"Frank Ruhl Libre\", Georgia, serif", headings: "\"Old Standard TT\", \"PT Serif\", \"Frank Ruhl Libre\", Georgia, serif", figures: "\"Old Standard TT\", \"PT Serif\", \"Frank Ruhl Libre\", Georgia, serif", size: 16 },
    layout: { settings: "stack", open: "turn" },
    map: { gap: "#eeebe3", softLine: "rgba(20,20,20,0.28)", grid: "rgba(20,20,20,0.14)", halo: "#eeebe3", fadeTo: "#eeebe3", fade: 0.6, fadedTile: "#e5e2d9", look: { texture: { kind: "halftone", color: "rgba(20,20,20,0.22)", size: 4 }, tint: "#eeebe3", coast: { color: "#141414", width: 1.1 } } },
  },
  {
    id: "blueprint", label: "theme.blueprint", dark: true,
    colors: { background: "#0d3b72", text: "#eaf3ff", textMuted: "#acc8ec", rule: "#eaf3ff", line: "#4470a8", panel: "#10457f", ballot: "#0f427c", emptyTile: "#1f5594", tieTile: "#5079b0", focus: "#ffe58a", hover: "#164b8b", selected: "#1c5699", danger: "#ffb8b8" },
    type: { googleFonts: ["IBM Plex Mono:wght@400;500;600;700", "IBM Plex Sans Condensed:ital,wght@0,400;0,500;0,600;0,700;1,400", "IBM Plex Sans Hebrew:wght@400;600"], body: "\"IBM Plex Sans Condensed\", \"IBM Plex Sans Hebrew\", \"Arial Narrow\", sans-serif", headings: "\"IBM Plex Mono\", \"IBM Plex Sans Hebrew\", ui-monospace, monospace", figures: "\"IBM Plex Mono\", ui-monospace, monospace", size: 16 },
    layout: { settings: "tabs", open: "zoom" },
    map: { gap: "#0d3b72", softLine: "rgba(234,243,255,0.35)", grid: "rgba(234,243,255,0.22)", halo: "#0d3b72", fadeTo: "#0d3b72", fade: 0.6, fadedTile: "#174b87", look: { texture: { kind: "grid", color: "rgba(234,243,255,0.16)", size: 14 }, border: 1, coast: { color: "#eaf3ff", width: 1.4 } } },
  },
  {
    id: "terminal", label: "theme.terminal", dark: true,
    colors: { background: "#000000", text: "#ffffff", textMuted: "#aaaaaa", rule: "#aaaaaa", line: "#5555ff", panel: "#000000", ballot: "#000000", emptyTile: "#555555", tieTile: "#aaaaaa", focus: "#ffff55", hover: "#00aaaa", selected: "#00aaaa", danger: "#ff5555" },
    type: { fontFiles: [{ family: "BigBlue Terminal", src: "BigBlueTerminalPlus.ttf" }], body: "\"BigBlue Terminal\", \"Courier New\", ui-monospace, monospace", headings: "\"BigBlue Terminal\", \"Courier New\", ui-monospace, monospace", figures: "\"BigBlue Terminal\", \"Courier New\", ui-monospace, monospace", size: 24 },
    layout: { settings: "cli", open: "load", consolePalette: true },
    map: { gap: "#000000", softLine: "rgba(170,170,170,0.55)", grid: "rgba(170,170,170,0.35)", halo: "#000000", fadeTo: "#000000", fade: 0.6, fadedTile: "#202020", look: { pixel: true, border: 1, coast: { color: "#ffffff", width: 1 } } },
  },
  {
    id: "charter", label: "theme.charter", dark: false,
    colors: { background: "#ecdcb6", text: "#2a1b0c", textMuted: "#5b4427", rule: "#3a2511", line: "#c6ad84", panel: "#f3e6c6", ballot: "#f1e2bd", emptyTile: "#dbc79d", tieTile: "#b69e72", focus: "#1d4f8f", hover: "#e5d2a6", selected: "#d9c495", danger: "#8e1b12" },
    type: { googleFonts: ["IM Fell English:ital@0;1", "IM Fell English SC", "EB Garamond:ital,wght@0,400;0,600;0,700;1,400", "Frank Ruhl Libre:wght@400;700", "Courier Prime:wght@400;700"], body: "\"EB Garamond\", \"Frank Ruhl Libre\", Garamond, Georgia, serif", headings: "\"IM Fell English\", \"EB Garamond\", \"Frank Ruhl Libre\", Georgia, serif", figures: "\"IM Fell English\", \"EB Garamond\", \"Frank Ruhl Libre\", Georgia, serif", size: 17.5 },
    layout: { settings: "stack", open: "unroll" },
    map: { gap: "#ecdcb6", softLine: "rgba(42,27,12,0.30)", grid: "rgba(42,27,12,0.16)", halo: "#ecdcb6", fadeTo: "#ecdcb6", fade: 0.55, fadedTile: "#e2d0a7", look: { texture: { kind: "paper", color: "rgba(70,40,10,0.09)" }, tint: "#ecdcb6", coast: { color: "#2a1b0c", width: 1.4 } } },
  },
  {
    id: "civics", label: "theme.civics", dark: false,
    colors: { background: "#fbfbf5", text: "#1d2747", textMuted: "#4b5579", rule: "#1d2747", line: "#c3d1ea", panel: "#ffffff", ballot: "#fff3a0", emptyTile: "#e8ebf1", tieTile: "#bec4d0", focus: "#d6336c", hover: "#eef2fa", selected: "#e1e8f6", danger: "#c92a2a" },
    type: { googleFonts: ["Patrick Hand", "Permanent Marker", "Neucha", "Varela Round"], body: "\"Patrick Hand\", Neucha, \"Varela Round\", \"Comic Sans MS\", cursive", headings: "\"Permanent Marker\", Neucha, \"Varela Round\", \"Comic Sans MS\", cursive", figures: "\"Permanent Marker\", Neucha, \"Varela Round\", cursive", size: 18 },
    layout: { settings: "stack", open: "flip" },
    map: { gap: "#fbfbf5", softLine: "rgba(29,39,71,0.30)", grid: "rgba(29,39,71,0.14)", halo: "#fbfbf5", fadeTo: "#fbfbf5", fade: 0.6, fadedTile: "#f0f1ec", look: { texture: { kind: "hatch", color: "rgba(255,255,255,0.32)", size: 5 }, border: 1.6, coast: { color: "#1d2747", width: 1.6 } } },
  },
  // an election article in an online encyclopedia: serif headings over a sans-serif text, the settings
  // as the infobox on the right, plain grey-bordered tables and blue link-coloured controls
  {
    id: "encyclopedia", label: "theme.encyclopedia", dark: false,
    colors: { background: "#ffffff", text: "#202122", textMuted: "#54595d", rule: "#a2a9b1", line: "#c8ccd1", panel: "#f8f9fa", ballot: "#f8f9fa", emptyTile: "#eaecf0", tieTile: "#c8ccd1", focus: "#3366cc", hover: "#eaf3ff", selected: "#dbe6fb", danger: "#bf3c2c" },
    type: { googleFonts: ["Lato:ital,wght@0,400;0,700;1,400", "Libre Caslon Text:wght@400;700", "Frank Ruhl Libre:wght@400;700"], body: "Lato, -apple-system, \"Segoe UI\", Roboto, Helvetica, Arial, \"Frank Ruhl Libre\", sans-serif", headings: "\"Linux Libertine\", \"Libertinus Serif\", \"Libre Caslon Text\", Georgia, \"Frank Ruhl Libre\", Times, serif", figures: "Lato, -apple-system, \"Segoe UI\", Roboto, Helvetica, Arial, sans-serif", size: 15 },
    layout: { settings: "stack", open: "page" },
    map: { gap: "#ffffff", softLine: "rgba(32,33,34,0.26)", grid: "rgba(32,33,34,0.12)", halo: "#ffffff", fadeTo: "#ffffff", fade: 0.6, fadedTile: "#f3f4f6", look: { border: 0.8, coast: { color: "#646464", width: 0.6 } } },
  },
  // Apple's Liquid Glass: translucent, refracting glass controls floating over colourful content;
  // capsule buttons, concentric rounded corners, SF typography and the system blue
  {
    id: "glass", label: "theme.glass", dark: false, night: "glass-dark",
    colors: { background: "#eef1f8", text: "#1d1d1f", textMuted: "#5b5d66", rule: "#1d1d1f", line: "rgba(60,60,67,0.18)", panel: "rgba(255,255,255,0.62)", ballot: "rgba(255,255,255,0.5)", emptyTile: "#e3e6ee", tieTile: "#b9bdc8", focus: "#007aff", hover: "rgba(255,255,255,0.55)", selected: "rgba(255,255,255,0.8)", danger: "#ff3b30" },
    type: { googleFonts: ["Inter:wght@400..800"], body: "-apple-system, \"SF Pro Text\", \"SF Pro\", Inter, \"Helvetica Neue\", system-ui, sans-serif", headings: "-apple-system, \"SF Pro Display\", \"SF Pro\", Inter, \"Helvetica Neue\", system-ui, sans-serif", figures: "-apple-system, \"SF Pro Rounded\", \"SF Pro Display\", Inter, system-ui, sans-serif", size: 17 },
    layout: { settings: "stack", open: "page", kit: true },
    map: { gap: "#f6f7fb", softLine: "rgba(29,29,31,0.24)", grid: "rgba(29,29,31,0.12)", halo: "#ffffff", fadeTo: "#f0f2f8", fade: 0.58, fadedTile: "#e9ecf3", look: { shadow: { color: "rgba(0,0,0,0.22)", blur: 18, dy: 6 }, gloss: [[0, "rgba(255,255,255,0.35)"], [0.45, "rgba(255,255,255,0.05)"], [1, "rgba(255,255,255,0)"]] } },
  },
  {
    id: "glass-dark", label: "theme.glass", dark: true, hidden: true,
    colors: { background: "#0b0d14", text: "#f5f5f7", textMuted: "#a1a3ad", rule: "#f5f5f7", line: "rgba(235,235,245,0.16)", panel: "rgba(44,44,52,0.55)", ballot: "rgba(36,36,44,0.5)", emptyTile: "#2c2e38", tieTile: "#4b4e5a", focus: "#0a84ff", hover: "rgba(255,255,255,0.08)", selected: "rgba(255,255,255,0.16)", danger: "#ff453a" },
    type: { googleFonts: ["Inter:wght@400..800"], body: "-apple-system, \"SF Pro Text\", \"SF Pro\", Inter, \"Helvetica Neue\", system-ui, sans-serif", headings: "-apple-system, \"SF Pro Display\", \"SF Pro\", Inter, \"Helvetica Neue\", system-ui, sans-serif", figures: "-apple-system, \"SF Pro Rounded\", \"SF Pro Display\", Inter, system-ui, sans-serif", size: 17 },
    layout: { settings: "stack", open: "page", kit: true },
    map: { gap: "#1b1d26", softLine: "rgba(245,245,247,0.3)", grid: "rgba(245,245,247,0.14)", halo: "#14161e", fadeTo: "#14161e", fade: 0.6, fadedTile: "#22242e", look: { shadow: { color: "rgba(0,0,0,0.5)", blur: 18, dy: 6 }, gloss: [[0, "rgba(255,255,255,0.2)"], [0.45, "rgba(255,255,255,0.03)"], [1, "rgba(255,255,255,0)"]] } },
  },
  // Google's Material You (Material 3): tonal colour roles from one seed, Roboto, pill-shaped
  // buttons, segmented buttons with a check, filled cards and a navigation drawer
  {
    id: "material", label: "theme.material", dark: false, night: "material-dark",
    colors: { background: "#fef7ff", text: "#1d1b20", textMuted: "#49454f", rule: "#6750a4", line: "#cac4d0", panel: "#f3edf7", ballot: "#f7f2fa", emptyTile: "#e6e0e9", tieTile: "#c4bccd", focus: "#6750a4", hover: "rgba(29,27,32,0.08)", selected: "#e8def8", danger: "#b3261e" },
    type: { googleFonts: ["Google Sans Flex:opsz,wght,ROND@6..144,300..800,0..100", "Roboto Flex:opsz,wght@8..144,300..800", "Roboto Mono:wght@400;700"], body: "\"Google Sans Flex\", \"Roboto Flex\", Roboto, \"Segoe UI\", system-ui, sans-serif", headings: "\"Google Sans Flex\", \"Roboto Flex\", Roboto, \"Segoe UI\", system-ui, sans-serif", figures: "\"Google Sans Flex\", \"Roboto Flex\", Roboto, system-ui, sans-serif", size: 16 },
    layout: { settings: "stack", open: "page", kit: true },
    map: { gap: "#fef7ff", softLine: "rgba(29,27,32,0.26)", grid: "rgba(29,27,32,0.12)", halo: "#fef7ff", fadeTo: "#fef7ff", fade: 0.6, fadedTile: "#f1ebf4", look: { shadow: { color: "rgba(0,0,0,0.2)", blur: 6, dy: 2 } } },
  },
  {
    id: "material-dark", label: "theme.material", dark: true, hidden: true,
    colors: { background: "#141218", text: "#e6e0e9", textMuted: "#cac4d0", rule: "#d0bcff", line: "#49454f", panel: "#211f26", ballot: "#1d1b20", emptyTile: "#36343b", tieTile: "#56525e", focus: "#d0bcff", hover: "rgba(230,224,233,0.08)", selected: "#4a4458", danger: "#f2b8b5" },
    type: { googleFonts: ["Google Sans Flex:opsz,wght,ROND@6..144,300..800,0..100", "Roboto Flex:opsz,wght@8..144,300..800", "Roboto Mono:wght@400;700"], body: "\"Google Sans Flex\", \"Roboto Flex\", Roboto, \"Segoe UI\", system-ui, sans-serif", headings: "\"Google Sans Flex\", \"Roboto Flex\", Roboto, \"Segoe UI\", system-ui, sans-serif", figures: "\"Google Sans Flex\", \"Roboto Flex\", Roboto, system-ui, sans-serif", size: 16 },
    layout: { settings: "stack", open: "page", kit: true },
    map: { gap: "#141218", softLine: "rgba(230,224,233,0.3)", grid: "rgba(230,224,233,0.14)", halo: "#141218", fadeTo: "#141218", fade: 0.6, fadedTile: "#2b2930", look: { shadow: { color: "rgba(0,0,0,0.5)", blur: 6, dy: 2 } } },
  },
  // Android 4.1–4.3 Jelly Bean's Holo: black (Holo Dark only, 3.6), Roboto, square corners, holo blue
  // (#33b5e5) for focus and selection, thin blue underlines on fields and tabs, action bars
  {
    id: "holo", label: "theme.holo", dark: true,
    colors: { background: "#000000", text: "#ffffff", textMuted: "#bebebe", rule: "#33b5e5", line: "#3a3a3a", panel: "#1c1c1c", ballot: "#161616", emptyTile: "#2c2c2c", tieTile: "#555555", focus: "#33b5e5", hover: "rgba(51,181,229,0.2)", selected: "rgba(51,181,229,0.4)", danger: "#ff4444" },
    type: { googleFonts: ["Roboto Flex:opsz,wght@8..144,300..800", "Roboto Mono:wght@400;700"], body: "Roboto, \"Roboto Flex\", \"Droid Sans\", system-ui, sans-serif", headings: "Roboto, \"Roboto Flex\", \"Droid Sans\", system-ui, sans-serif", figures: "Roboto, \"Roboto Flex\", \"Droid Sans\", system-ui, sans-serif", size: 15 },
    layout: { settings: "stack", open: "page", kit: true },
    map: { gap: "#101010", softLine: "rgba(255,255,255,0.28)", grid: "rgba(255,255,255,0.12)", halo: "#101010", fadeTo: "#101010", fade: 0.62, fadedTile: "#202020", look: { border: 1, coast: { color: "#33b5e5", width: 1 } } },
  },

  // Material Design 1 (Android 5–6, Lollipop and Marshmallow): paper cards with real shadows,
  // 2dp corners, indigo primary with a pink accent, Roboto, ripples, a coloured app bar and a FAB
  {
    id: "marshmallow", label: "theme.marshmallow", dark: false, night: "marshmallow-dark",
    colors: { background: "#fafafa", text: "rgba(0,0,0,0.87)", textMuted: "rgba(0,0,0,0.54)", rule: "#3f51b5", line: "#e0e0e0", panel: "#ffffff", ballot: "#ffffff", emptyTile: "#eeeeee", tieTile: "#bdbdbd", focus: "#ff4081", hover: "rgba(0,0,0,0.06)", selected: "#eeeeee", danger: "#f44336" },
    type: { googleFonts: ["Roboto Flex:opsz,wght@8..144,300..800", "Roboto Mono:wght@400;700"], body: "Roboto, \"Roboto Flex\", \"Droid Sans\", system-ui, sans-serif", headings: "Roboto, \"Roboto Flex\", \"Droid Sans\", system-ui, sans-serif", figures: "Roboto, \"Roboto Flex\", \"Droid Sans\", system-ui, sans-serif", size: 15 },
    layout: { settings: "stack", open: "page", kit: true },
    map: { gap: "#ffffff", softLine: "rgba(0,0,0,0.26)", grid: "rgba(0,0,0,0.1)", halo: "#ffffff", fadeTo: "#ffffff", fade: 0.6, fadedTile: "#f2f2f2", look: { shadow: { color: "rgba(0,0,0,0.24)", blur: 4, dy: 2 } } },
  },
  {
    id: "marshmallow-dark", label: "theme.marshmallow", dark: true, hidden: true,
    colors: { background: "#303030", text: "#ffffff", textMuted: "rgba(255,255,255,0.7)", rule: "#7986cb", line: "#4a4a4a", panel: "#424242", ballot: "#424242", emptyTile: "#555555", tieTile: "#757575", focus: "#ff4081", hover: "rgba(255,255,255,0.08)", selected: "rgba(255,255,255,0.1)", danger: "#ef5350" },
    type: { googleFonts: ["Roboto Flex:opsz,wght@8..144,300..800", "Roboto Mono:wght@400;700"], body: "Roboto, \"Roboto Flex\", \"Droid Sans\", system-ui, sans-serif", headings: "Roboto, \"Roboto Flex\", \"Droid Sans\", system-ui, sans-serif", figures: "Roboto, \"Roboto Flex\", \"Droid Sans\", system-ui, sans-serif", size: 15 },
    layout: { settings: "stack", open: "page", kit: true },
    map: { gap: "#424242", softLine: "rgba(255,255,255,0.28)", grid: "rgba(255,255,255,0.12)", halo: "#424242", fadeTo: "#424242", fade: 0.6, fadedTile: "#4a4a4a", look: { shadow: { color: "rgba(0,0,0,0.5)", blur: 4, dy: 2 } } },
  },
  // GNOME's libadwaita: a header bar, a sidebar, boxed lists of rows, linked button groups,
  // Adwaita Sans (Cantarell before it) and the GNOME blue accent
  {
    id: "adwaita", label: "theme.adwaita", dark: false, night: "adwaita-dark",
    colors: { background: "#fafafb", text: "#2e2e33", textMuted: "#6c6c72", rule: "#2e2e33", line: "rgba(0,0,6,0.1)", panel: "#ffffff", ballot: "#ebebed", emptyTile: "#e6e6e9", tieTile: "#c0c0c6", focus: "#3584e4", hover: "rgba(0,0,6,0.05)", selected: "rgba(0,0,6,0.1)", danger: "#c01c28" },
    type: { googleFonts: ["Inter:wght@400..800", "Source Code Pro:wght@400;700"], body: "\"Adwaita Sans\", Cantarell, Inter, \"Noto Sans\", system-ui, sans-serif", headings: "\"Adwaita Sans\", Cantarell, Inter, \"Noto Sans\", system-ui, sans-serif", figures: "\"Adwaita Sans\", Cantarell, Inter, \"Noto Sans\", system-ui, sans-serif", size: 15 },
    layout: { settings: "stack", open: "page", kit: true },
    map: { gap: "#ffffff", softLine: "rgba(0,0,6,0.26)", grid: "rgba(0,0,6,0.12)", halo: "#ffffff", fadeTo: "#ffffff", fade: 0.6, fadedTile: "#f1f1f3", look: { border: 1.4, shadow: { color: "rgba(0,0,0,0.12)", blur: 3, dy: 1 } } },
  },
  {
    id: "adwaita-dark", label: "theme.adwaita", dark: true, hidden: true,
    colors: { background: "#222226", text: "#ffffff", textMuted: "#b4b4b8", rule: "#ffffff", line: "rgba(255,255,255,0.1)", panel: "#36363a", ballot: "#2e2e32", emptyTile: "#3a3a3f", tieTile: "#5b5b62", focus: "#78aeed", hover: "rgba(255,255,255,0.07)", selected: "rgba(255,255,255,0.12)", danger: "#ff7b63" },
    type: { googleFonts: ["Inter:wght@400..800", "Source Code Pro:wght@400;700"], body: "\"Adwaita Sans\", Cantarell, Inter, \"Noto Sans\", system-ui, sans-serif", headings: "\"Adwaita Sans\", Cantarell, Inter, \"Noto Sans\", system-ui, sans-serif", figures: "\"Adwaita Sans\", Cantarell, Inter, \"Noto Sans\", system-ui, sans-serif", size: 15 },
    layout: { settings: "stack", open: "page", kit: true },
    map: { gap: "#1d1d20", softLine: "rgba(255,255,255,0.28)", grid: "rgba(255,255,255,0.13)", halo: "#1d1d20", fadeTo: "#1d1d20", fade: 0.6, fadedTile: "#2a2a2e", look: { border: 1.4, shadow: { color: "rgba(0,0,0,0.4)", blur: 3, dy: 1 } } },
  },
  // KDE Plasma's Breeze: Noto Sans at 10 points, the Breeze blue highlight, framed 5px buttons and
  // fields that light their frame in the highlight on hover and focus, square check boxes, a
  // toolbar header, sidebars and Kirigami cards
  {
    id: "breeze", label: "theme.breeze", dark: false, night: "breeze-dark",
    colors: { background: "#eff0f1", text: "#232629", textMuted: "#707d8a", rule: "#232629", line: "#bcc0c4", panel: "#ffffff", ballot: "#eff0f1", emptyTile: "#e3e5e7", tieTile: "#babec2", focus: "#3daee9", hover: "rgba(61,174,233,0.12)", selected: "rgba(61,174,233,0.22)", danger: "#da4453" },
    type: { googleFonts: ["Noto Sans:wght@400;500;700"], body: "\"Noto Sans\", \"Oxygen\", \"Hack\", system-ui, sans-serif", headings: "\"Noto Sans\", \"Oxygen\", system-ui, sans-serif", figures: "\"Noto Sans\", system-ui, sans-serif", size: 14 },
    layout: { settings: "stack", open: "page", kit: true },
    map: { gap: "#ffffff", softLine: "rgba(35,38,41,0.26)", grid: "rgba(35,38,41,0.12)", halo: "#ffffff", fadeTo: "#ffffff", fade: 0.6, fadedTile: "#eceeef", look: { border: 1.2, shadow: { color: "rgba(0,0,0,0.12)", blur: 3, dy: 1 } } },
  },
  {
    id: "breeze-dark", label: "theme.breeze", dark: true, hidden: true,
    colors: { background: "#202326", text: "#fcfcfc", textMuted: "#a1a9b1", rule: "#fcfcfc", line: "#3d4247", panel: "#141618", ballot: "#202326", emptyTile: "#2d3135", tieTile: "#4d5257", focus: "#3daee9", hover: "rgba(61,174,233,0.14)", selected: "rgba(61,174,233,0.25)", danger: "#da4453" },
    type: { googleFonts: ["Noto Sans:wght@400;500;700"], body: "\"Noto Sans\", \"Oxygen\", \"Hack\", system-ui, sans-serif", headings: "\"Noto Sans\", \"Oxygen\", system-ui, sans-serif", figures: "\"Noto Sans\", system-ui, sans-serif", size: 14 },
    layout: { settings: "stack", open: "page", kit: true },
    map: { gap: "#141618", softLine: "rgba(252,252,252,0.26)", grid: "rgba(252,252,252,0.12)", halo: "#141618", fadeTo: "#141618", fade: 0.6, fadedTile: "#26292d", look: { border: 1.2, shadow: { color: "rgba(0,0,0,0.4)", blur: 3, dy: 1 } } },
  },
  // New Generation: the command-centre screens of a late-90s mecha anime: black glass, amber
  // wireframe, warning red, hexagons, squeezed heavy serif title cards and condensed readouts
  {
    id: "newgen", label: "theme.newgen", dark: true,
    colors: { background: "#000000", text: "#f4efe4", textMuted: "#ff9d2e", rule: "#ff8a00", line: "#4d2c00", panel: "#060606", ballot: "#040404", emptyTile: "#1a1a1a", tieTile: "#3c3c3c", focus: "#3dff6f", hover: "#1d1203", selected: "#2c1a03", danger: "#ff2d2d" },
    type: { googleFonts: ["Shippori Mincho B1:wght@800", "Barlow Condensed:ital,wght@0,400;0,500;0,600;0,700;1,500", "Share Tech Mono"], body: "\"Barlow Condensed\", \"Roboto Condensed\", \"Arial Narrow\", \"Helvetica Neue\", Arial, sans-serif", headings: "\"Shippori Mincho B1\", \"Hiragino Mincho ProN\", \"Yu Mincho\", \"Noto Serif JP\", \"Times New Roman\", Times, serif", figures: "\"Barlow Condensed\", \"Roboto Condensed\", \"Arial Narrow\", sans-serif", size: 17 },
    layout: { settings: "tabs", open: "wipe", kit: true },
    map: { gap: "#000000", softLine: "rgba(255,138,0,0.38)", grid: "rgba(255,138,0,0.22)", halo: "#000000", fadeTo: "#000000", fade: 0.62, fadedTile: "#141414", look: { shadow: { color: "rgba(255,138,0,0.55)", blur: 14 }, coast: { color: "#ff8a00", width: 1.2 } } },
  },
  // Aero: Windows 7. Translucent glass window frames over an aurora desktop, white client
  // areas, glossy gradient buttons with a blue glow, group boxes, Segoe UI Historic
  {
    id: "aero", label: "theme.aero", dark: false,
    colors: { background: "#ffffff", text: "#1e1e1e", textMuted: "#5a6270", rule: "#3c7fb1", line: "#d5dfe5", panel: "#ffffff", ballot: "#ffffff", emptyTile: "#e8ecf0", tieTile: "#c2c8d0", focus: "#3399ff", hover: "#e5f3fb", selected: "#cce8ff", danger: "#c42b1c" },
    type: { fontFiles: SELAWIK, googleFonts: ["Noto Sans:wght@400;600;700", "Inconsolata:wght@400;700"], body: "\"Segoe UI Historic\", \"Segoe UI\", \"Noto Sans\", Tahoma, Geneva, Verdana, sans-serif", headings: "\"Segoe UI Historic\", \"Segoe UI\", \"Noto Sans\", Tahoma, sans-serif", figures: "\"Segoe UI Historic\", \"Segoe UI\", \"Noto Sans\", Tahoma, sans-serif", size: 14.5 },
    layout: { settings: "ribbon", open: "page", kit: true },
    map: { gap: "#ffffff", softLine: "rgba(30,30,30,0.26)", grid: "rgba(30,30,30,0.12)", halo: "#ffffff", fadeTo: "#ffffff", fade: 0.6, fadedTile: "#f1f4f7", look: { shadow: { color: "rgba(0,40,90,0.28)", blur: 12, dy: 4 }, gloss: [[0, "rgba(255,255,255,0.28)"], [0.4, "rgba(255,255,255,0.06)"], [0.6, "rgba(255,255,255,0)"], [1, "rgba(255,255,255,0.06)"]] } },
  },
  // View: the first Aero look, kept as its own theme. Translucent glass window frames over an aurora desktop, white client
  // areas, glossy gradient buttons with a blue glow, group boxes, Segoe UI Historic
  {
    id: "view", label: "theme.view", dark: false,
    colors: { background: "#ffffff", text: "#1e1e1e", textMuted: "#5a6270", rule: "#3c7fb1", line: "#d5dfe5", panel: "#ffffff", ballot: "#ffffff", emptyTile: "#e8ecf0", tieTile: "#c2c8d0", focus: "#3399ff", hover: "#e5f3fb", selected: "#cce8ff", danger: "#c42b1c" },
    type: { fontFiles: SELAWIK, googleFonts: ["Noto Sans:wght@400;600;700", "Inconsolata:wght@400;700"], body: "\"Segoe UI Historic\", \"Segoe UI\", \"Noto Sans\", Tahoma, Geneva, Verdana, sans-serif", headings: "\"Segoe UI Historic\", \"Segoe UI\", \"Noto Sans\", Tahoma, sans-serif", figures: "\"Segoe UI Historic\", \"Segoe UI\", \"Noto Sans\", Tahoma, sans-serif", size: 14.5 },
    layout: { settings: "stack", open: "page", kit: true },
    map: { gap: "#ffffff", softLine: "rgba(30,30,30,0.26)", grid: "rgba(30,30,30,0.12)", halo: "#ffffff", fadeTo: "#ffffff", fade: 0.6, fadedTile: "#f1f4f7", look: { shadow: { color: "rgba(150,220,255,0.6)", blur: 20 }, gloss: [[0, "rgba(255,255,255,0.42)"], [0.4, "rgba(255,255,255,0.1)"], [0.6, "rgba(255,255,255,0)"], [1, "rgba(120,200,255,0.12)"]], coast: { color: "rgba(255,255,255,0.9)", width: 1.2 } } },
  },
  // Metro: Windows 8.1. Flat colour, no chrome, big light Segoe headings, live tiles, a settings
  // flyout, pivot headers and the square toggle switch
  {
    id: "metro", label: "theme.metro", dark: true,
    colors: { background: "#1d1d1d", text: "#ffffff", textMuted: "#a8a8a8", rule: "#ffffff", line: "#3d3d3d", panel: "#262626", ballot: "#ffffff", emptyTile: "#3a3a3a", tieTile: "#5a5a5a", focus: "#1ba1e2", hover: "#333333", selected: "#1ba1e2", danger: "#e51400" },
    type: { fontFiles: SELAWIK, googleFonts: ["Open Sans:wght@300..700", "Inconsolata:wght@400;700"], body: "\"Segoe UI\", \"Open Sans\", \"Helvetica Neue\", sans-serif", headings: "\"Segoe UI\", \"Open Sans\", \"Helvetica Neue\", sans-serif", figures: "\"Segoe UI\", \"Open Sans\", sans-serif", size: 15 },
    layout: { settings: "stack", open: "page", kit: true },
    map: { gap: "#1d1d1d", softLine: "rgba(255,255,255,0.3)", grid: "rgba(255,255,255,0.14)", halo: "#1d1d1d", fadeTo: "#1d1d1d", fade: 0.6, fadedTile: "#2a2a2a", look: { border: 1.8 } },
  },
  // Redmond: Windows 2000. The page is a management console window (title bar, menus,
  // toolbar, console tree, results pane, status bar) in the 3D grey of the era, in an aliased 8-point font
  {
    id: "redmond", label: "theme.redmond", dark: false,
    colors: { background: "#d4d0c8", text: "#000000", textMuted: "#404040", rule: "#808080", line: "#a0a0a0", panel: "#ffffff", ballot: "#d4d0c8", emptyTile: "#e0ded8", tieTile: "#b0aca4", focus: "#0a246a", hover: "#e8e6e1", selected: "#0a246a", danger: "#c00000" },
    type: { fontFiles: [{ family: "W95FA", src: "W95FA.woff2", stretch: "113.64%" }, { family: "EA Pixel Sans", src: "EAPixelSans-Regular.woff" }, { family: "EA Pixel Sans", src: "EAPixelSans-Bold.woff", weight: "700" }], body: "\"W95FA\", \"EA Pixel Sans\", Tahoma, \"Microsoft Sans Serif\", Verdana, \"DejaVu Sans\", Geneva, sans-serif", headings: "\"W95FA\", \"EA Pixel Sans\", Tahoma, Verdana, \"DejaVu Sans\", sans-serif", figures: "\"W95FA\", \"EA Pixel Sans\", Tahoma, Verdana, \"DejaVu Sans\", sans-serif", size: 11 },
    layout: { settings: "tabs", open: "zoom", kit: true },
    map: { gap: "#ffffff", softLine: "rgba(0,0,0,0.3)", grid: "rgba(0,0,0,0.14)", halo: "#ffffff", fadeTo: "#ffffff", fade: 0.6, fadedTile: "#eeece8", look: { pixel: true, border: 1, coast: { color: "#000000", width: 1 } } },
  },
  // Aqua: Mac OS X 10.0. Pinstriped window backgrounds, gel buttons (the default one blue),
  // the red, yellow and green window buttons, brushed tab panes, Lucida Grande
  {
    id: "aqua", label: "theme.aqua", dark: false,
    colors: { background: "#ececec", text: "#000000", textMuted: "#4c4c4c", rule: "#7a7a7a", line: "#c3c3c3", panel: "#ffffff", ballot: "#f2f2f2", emptyTile: "#e3e3e3", tieTile: "#bdbdbd", focus: "#3875d7", hover: "#e8eef9", selected: "#b5d5ff", danger: "#c4161c" },
    type: { fontFiles: [{ family: "Go", src: "Go-Regular.woff2", weight: "400" }, { family: "Go", src: "Go-Bold.woff2", weight: "700" }], body: "\"Lucida Grande\", Go, \"Lucida Sans Unicode\", \"Lucida Sans\", \"DejaVu Sans\", Geneva, Verdana, sans-serif", headings: "\"Lucida Grande\", Go, \"Lucida Sans Unicode\", \"DejaVu Sans\", Geneva, sans-serif", figures: "\"Lucida Grande\", Go, \"Lucida Sans Unicode\", \"DejaVu Sans\", Geneva, sans-serif", size: 13 },
    layout: { settings: "stack", open: "page", kit: true },
    map: { gap: "#ffffff", softLine: "rgba(0,0,0,0.26)", grid: "rgba(0,0,0,0.12)", halo: "#ffffff", fadeTo: "#ffffff", fade: 0.6, fadedTile: "#efefef", look: { shadow: { color: "rgba(0,0,0,0.35)", blur: 10, dy: 5 }, gloss: [[0, "rgba(255,255,255,0.5)"], [0.35, "rgba(255,255,255,0.16)"], [0.6, "rgba(255,255,255,0)"], [0.9, "rgba(255,255,255,0.1)"], [1, "rgba(255,255,255,0.25)"]], coast: { color: "rgba(0,0,0,0.45)", width: 0.8 } } },
  },
  // Fluent: Windows 11. Mica base layer, Segoe UI Variable on the Windows type ramp, 4px controls
  // and 8px containers, an accent colour used sparingly, acrylic only on transient surfaces
  {
    id: "fluent", label: "theme.fluent", dark: false, night: "fluent-dark",
    colors: { background: "#f3f3f3", text: "#1a1a1a", textMuted: "#5d5d5d", rule: "#e5e5e5", line: "#e5e5e5", panel: "#fbfbfb", ballot: "#fbfbfb", emptyTile: "#ececec", tieTile: "#c8c8c8", focus: "#005fb8", hover: "#f0f0f0", selected: "#e8f0fa", danger: "#c42b1c" },
    type: { fontFiles: SELAWIK, googleFonts: ["Noto Sans:wght@400;600", "Cascadia Mono:wght@400;700"], body: "\"Segoe UI Variable Text\", \"Segoe UI Variable\", \"Segoe UI\", \"Noto Sans\", system-ui, sans-serif", headings: "\"Segoe UI Variable Display\", \"Segoe UI Variable\", \"Segoe UI\", \"Noto Sans\", system-ui, sans-serif", figures: "\"Segoe UI Variable Display\", \"Segoe UI Variable\", \"Segoe UI\", \"Noto Sans\", sans-serif", size: 14 },
    layout: { settings: "stack", open: "page", kit: true },
    map: { gap: "#fbfbfb", softLine: "rgba(0,0,0,0.26)", grid: "rgba(0,0,0,0.1)", halo: "#fbfbfb", fadeTo: "#fbfbfb", fade: 0.6, fadedTile: "#f0f0f0", look: { shadow: { color: "rgba(0,0,0,0.14)", blur: 8, dy: 2 }, border: 1 } },
  },
  {
    id: "fluent-dark", label: "theme.fluent", dark: true, hidden: true,
    colors: { background: "#202020", text: "#ffffff", textMuted: "#c5c5c5", rule: "#3a3a3a", line: "#3a3a3a", panel: "#2b2b2b", ballot: "#2b2b2b", emptyTile: "#3a3a3a", tieTile: "#5a5a5a", focus: "#60cdff", hover: "#323232", selected: "#2d3b4a", danger: "#ff99a4" },
    type: { fontFiles: SELAWIK, googleFonts: ["Noto Sans:wght@400;600", "Cascadia Mono:wght@400;700"], body: "\"Segoe UI Variable Text\", \"Segoe UI Variable\", \"Segoe UI\", \"Noto Sans\", system-ui, sans-serif", headings: "\"Segoe UI Variable Display\", \"Segoe UI Variable\", \"Segoe UI\", \"Noto Sans\", system-ui, sans-serif", figures: "\"Segoe UI Variable Display\", \"Segoe UI Variable\", \"Segoe UI\", \"Noto Sans\", sans-serif", size: 14 },
    layout: { settings: "stack", open: "page", kit: true },
    map: { gap: "#2b2b2b", softLine: "rgba(255,255,255,0.28)", grid: "rgba(255,255,255,0.12)", halo: "#2b2b2b", fadeTo: "#2b2b2b", fade: 0.6, fadedTile: "#333333", look: { shadow: { color: "rgba(0,0,0,0.45)", blur: 8, dy: 2 }, border: 1 } },
  },
  // Carbon: IBM's design system (v11). Its White theme under the black UI shell; IBM Plex Sans on the
  // productive type scale, square corners, layers of grey instead of shadows, one blue for what acts
  {
    id: "carbon", label: "theme.carbon", dark: false, night: "carbon-dark",
    colors: { background: "#ffffff", text: "#161616", textMuted: "#525252", rule: "#8d8d8d", line: "#e0e0e0", panel: "#f4f4f4", ballot: "#ffffff", emptyTile: "#e0e0e0", tieTile: "#a8a8a8", focus: "#0f62fe", hover: "#e8e8e8", selected: "#e0e0e0", danger: "#da1e28" },
    type: { fontFiles: PLEX, googleFonts: ["IBM Plex Sans:wght@300;400;600", "IBM Plex Sans Hebrew:wght@300;400;600", "IBM Plex Mono:wght@400;700"], body: "\"IBM Plex Sans\", \"IBM Plex Sans Hebrew\", \"Helvetica Neue\", Arial, sans-serif", headings: "\"IBM Plex Sans\", \"IBM Plex Sans Hebrew\", \"Helvetica Neue\", Arial, sans-serif", figures: "\"IBM Plex Sans\", \"IBM Plex Sans Hebrew\", \"Helvetica Neue\", Arial, sans-serif", size: 14 },
    layout: { settings: "accordion", open: "page", kit: true },
    map: { gap: "#ffffff", softLine: "rgba(22,22,22,0.28)", grid: "rgba(22,22,22,0.12)", halo: "#ffffff", fadeTo: "#ffffff", fade: 0.6, fadedTile: "#f4f4f4", look: { border: 1, coast: { color: "#6f6f6f", width: 0.7 } } },
  },
  {
    id: "carbon-dark", label: "theme.carbon", dark: true, hidden: true,
    colors: { background: "#161616", text: "#f4f4f4", textMuted: "#c6c6c6", rule: "#6f6f6f", line: "#393939", panel: "#262626", ballot: "#161616", emptyTile: "#393939", tieTile: "#6f6f6f", focus: "#78a9ff", hover: "#333333", selected: "#393939", danger: "#fa4d56" },
    type: { fontFiles: PLEX, googleFonts: ["IBM Plex Sans:wght@300;400;600", "IBM Plex Sans Hebrew:wght@300;400;600", "IBM Plex Mono:wght@400;700"], body: "\"IBM Plex Sans\", \"IBM Plex Sans Hebrew\", \"Helvetica Neue\", Arial, sans-serif", headings: "\"IBM Plex Sans\", \"IBM Plex Sans Hebrew\", \"Helvetica Neue\", Arial, sans-serif", figures: "\"IBM Plex Sans\", \"IBM Plex Sans Hebrew\", \"Helvetica Neue\", Arial, sans-serif", size: 14 },
    layout: { settings: "accordion", open: "page", kit: true },
    map: { gap: "#161616", softLine: "rgba(244,244,244,0.3)", grid: "rgba(244,244,244,0.12)", halo: "#161616", fadeTo: "#161616", fade: 0.6, fadedTile: "#262626", look: { border: 1, coast: { color: "#8d8d8d", width: 0.7 } } },
  },
  {
    id: "contrast", label: "theme.contrast", dark: true,
    colors: { background: "#000000", text: "#ffffff", textMuted: "#ececec", rule: "#ffffff", line: "#a0a0a0", panel: "#000000", ballot: "#000000", emptyTile: "#2b2b2b", tieTile: "#6a6a6a", focus: "#ffe500", hover: "#1c1c1c", selected: "#2a2a2a", danger: "#ff7070" },
    type: { googleFonts: ["Atkinson Hyperlegible:ital,wght@0,400;0,700;1,400", "Atkinson Hyperlegible Mono:wght@400;700"], body: "\"Atkinson Hyperlegible\", Verdana, system-ui, sans-serif", headings: "\"Atkinson Hyperlegible\", Verdana, system-ui, sans-serif", figures: "\"Atkinson Hyperlegible\", Verdana, system-ui, sans-serif", size: 18 },
    layout: { settings: "stack", open: "page" },
    map: { gap: "#000000", softLine: "rgba(255,255,255,0.5)", grid: "rgba(255,255,255,0.3)", halo: "#000000", fadeTo: "#000000", fade: 0.5, fadedTile: "#151515", look: { border: 2.2, coast: { color: "#ffffff", width: 2 } } },
  },
];
