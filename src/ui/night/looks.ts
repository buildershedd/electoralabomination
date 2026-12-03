// Broadcast looks: how the election-night picture is dressed. Each is a palette for the studio and
// the graphics plus a few pieces only it has. They are styled after kinds of coverage, with their
// own names and no real logos or channel names:
//   studio   the house look, following the page theme's accent
//   board    a US network's big-board night: navy and white, glossy cards, the map wall
//   alert    a US cable channel's night: red alert banners, chrome bars, flag-blue, bold italic caps
//   public   a public broadcaster's results night: flat black, white and red, a swingometer
//   central  a state broadcaster's announcement: red and gold, painted sunrise, slogans, a 4:3 frame
//   neon     a streamer's night: a synthwave holding screen and a screen-shared results page
import type { Key } from "../../i18n/core.ts";

export type LookId = "studio" | "board" | "alert" | "public" | "central" | "neon";

export interface Look {
  id: LookId;
  label: Key;
  /** the accent (bars, banners, the bug); "theme" means the page theme's accent */
  accent: string;
  /** text on the accent */
  onAccent: string;
  wall: string;
  /** a colour wash over the set (before the maps and presenters are drawn), with its strength */
  tint?: [string, number];
  /** bars: lower third and ticker background, the ticker label, soft text */
  bar: [string, string];
  barText: string;
  soft: string;
  ticker: string;
  tickerLabel: string;
  tickerLabelInk: string;
  live: string;
  /** the projection card: the tab (light, mid, dark), the banner, the strip, the check */
  tabLight: [string, string];
  tabInk: string;
  tabMid: [string, string];
  tabDark: string;
  banner?: [string, string, string];
  bannerInk: string;
  strip: [string, string];
  stripInk: string;
  stripInk2: string;
  check: [string, string, string];
  checkInk: string;
  /** card body: stripes and stars, or flat */
  ornate: boolean;
  /** shapes: rounded corners for pills, italic heads, upper-case heads */
  round: number;
  italic: boolean;
  /** fonts that suit the look (tried first, then the page theme's) */
  head?: string;
  body?: string;
}

const base = {
  onAccent: "#0b0f1a",
  bar: ["rgba(7,11,23,0.96)", "rgba(7,11,23,0.88)"] as [string, string],
  barText: "#ffffff",
  soft: "#c7cfe0",
  ticker: "#090d18",
  tickerLabelInk: "#0b0f1a",
  live: "#e5252a",
  tabLight: ["#ffffff", "#dfe6f6"] as [string, string],
  tabInk: "#0d1a3a",
  tabMid: ["#23439a", "#0b1d4f"] as [string, string],
  tabDark: "#0b1d4f",
  bannerInk: "#0b0f1a",
  strip: ["#f6f8ff", "#c7d4f1"] as [string, string],
  stripInk: "#0d1a3a",
  stripInk2: "#2a4a9a",
  check: ["#fff6b8", "#ffd23f", "#dba200"] as [string, string, string],
  checkInk: "#0d2a6e",
  ornate: true,
  round: 3,
  italic: false,
};

export const LOOKS: Look[] = [
  { ...base, id: "studio", label: "nb.lookStudio", accent: "theme", wall: "theme", tickerLabel: "theme" },
  {
    ...base, id: "board", label: "nb.lookBoard", accent: "#ffffff", onAccent: "#0a1a4a", wall: "#0a1b4d", tint: ["#173a9e", 0.35],
    bar: ["rgba(9,22,64,0.95)", "rgba(16,40,110,0.9)"], soft: "#c6d4f5", ticker: "#06122f", tickerLabel: "#ffffff",
    tabMid: ["#2a5bd7", "#0d2a7a"], tabDark: "#081a52", banner: ["#ffffff", "#e9efff", "#c9d6f7"], bannerInk: "#0a1a4a",
    strip: ["#ffffff", "#dbe4fb"], check: ["#ffffff", "#e9eefc", "#b7c6ee"], checkInk: "#0d2a7a", round: 6,
    head: '"Inter Tight", "Helvetica Neue", Arial, sans-serif',
  },
  {
    ...base, id: "alert", label: "nb.lookAlert", accent: "#d71920", onAccent: "#ffffff", wall: "#0b1f56", tint: ["#103080", 0.3],
    bar: ["rgba(6,22,70,0.97)", "rgba(10,40,120,0.95)"], soft: "#d4def5", ticker: "#ffffff", tickerLabel: "#d71920", tickerLabelInk: "#ffffff", live: "#d71920",
    tabLight: ["#ffffff", "#d8dee8"], tabInk: "#0a1f5c", tabMid: ["#d71920", "#8d0d12"], tabDark: "#0a1f5c",
    banner: ["#ff5a5f", "#d71920", "#8d0d12"], bannerInk: "#ffffff", strip: ["#e8ecf3", "#aeb8c9"], stripInk: "#0a1f5c", stripInk2: "#d71920",
    check: ["#ffffff", "#f1f4f9", "#c3ccdb"], checkInk: "#d71920", round: 0, italic: true,
    head: '"Roboto Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif',
  },
  {
    ...base, id: "public", label: "nb.lookPublic", accent: "#e1001a", onAccent: "#ffffff", wall: "#140a12", tint: ["#3a0c1c", 0.55],
    bar: ["rgba(255,255,255,0.97)", "rgba(255,255,255,0.97)"], barText: "#111111", soft: "#4a4a4a", ticker: "#111111", tickerLabel: "#e1001a", tickerLabelInk: "#ffffff", live: "#e1001a",
    tabLight: ["#111111", "#111111"], tabInk: "#ffffff", tabMid: ["#e1001a", "#b80015"], tabDark: "#111111",
    banner: ["#ffffff", "#ffffff", "#f0f0f0"], bannerInk: "#111111", strip: ["#111111", "#111111"], stripInk: "#ffffff", stripInk2: "#ff6b7a",
    check: ["#ffffff", "#ffffff", "#ffffff"], checkInk: "#e1001a", ornate: false, round: 0,
    head: '"Helvetica Neue", Helvetica, Arial, sans-serif',
  },
  {
    ...base, id: "central", label: "nb.lookCentral", accent: "#f2c14e", onAccent: "#5a0a0a", wall: "#5a0b0b", tint: ["#b3121a", 0.62],
    bar: ["rgba(120,8,12,0.96)", "rgba(165,18,22,0.94)"], soft: "#ffe2a6", ticker: "#6d0a0d", tickerLabel: "#f2c14e", tickerLabelInk: "#6d0a0d", live: "#c8102e",
    tabLight: ["#fff3cf", "#f2c14e"], tabInk: "#6d0a0d", tabMid: ["#c8102e", "#7a0a0e"], tabDark: "#5a0a0a",
    banner: ["#ffe7a3", "#f2c14e", "#b7861d"], bannerInk: "#6d0a0d", strip: ["#fff3cf", "#e8b84a"], stripInk: "#6d0a0d", stripInk2: "#a3141a",
    check: ["#fff3cf", "#f2c14e", "#b7861d"], checkInk: "#7a0a0e", round: 0,
    head: '"Noto Serif KR", "Nanum Myeongjo", "Batang", "Times New Roman", serif',
  },
  {
    ...base, id: "neon", label: "nb.lookNeon", accent: "#ff3d6e", onAccent: "#ffffff", wall: "#1a0b2e",
    bar: ["rgba(0,0,0,0.72)", "rgba(0,0,0,0.72)"], soft: "#e9e9e9", ticker: "#0f0f0f", tickerLabel: "#ff0033", tickerLabelInk: "#ffffff", live: "#ff0033",
    tabLight: ["#ffffff", "#ffffff"], tabInk: "#121212", tabMid: ["#ffffff", "#f4f4f4"], tabDark: "#ffffff",
    banner: ["#ffffff", "#ffffff", "#f2f2f2"], bannerInk: "#121212", strip: ["#ffffff", "#f2f2f2"], stripInk: "#121212", stripInk2: "#5a5a5a",
    check: ["#2e7d32", "#2e7d32", "#2e7d32"], checkInk: "#ffffff", ornate: false, round: 4,
    head: '"Libre Franklin", "Franklin Gothic Medium", "Helvetica Neue", Arial, sans-serif',
    body: '"Libre Franklin", "Helvetica Neue", Arial, sans-serif',
  },
];
export const LOOK_BY_ID = new Map(LOOKS.map((l) => [l.id, l]));

/** the look with the page theme's colours filled in where it follows the theme */
export function resolveLook(id: LookId, themeAccent: string, themeWall: string): Look {
  const l = LOOK_BY_ID.get(id) ?? LOOKS[0];
  if (l.id !== "studio") return l;
  return { ...l, accent: themeAccent, wall: themeWall, tickerLabel: themeAccent };
}
