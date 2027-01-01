// Weekly Elections' own US map: the logo's colours from the west coast to the east, so that it reads as neither
// the United States' own card nor a result. The website's card and the apps' start screens both draw it.
import { STATES } from "../../data/states.ts";
import { ARCH } from "../../theme/themes.ts";

const COLUMN = new Map(STATES.map((s) => [s.abbr, s.col / 10]));
const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** `t` of the way from one #rrggbb to another, as #rrggbb (all that the apps read) */
const between = (from: string, to: string, t: number) => {
  const b = channels(to);
  // (the easternmost states are a column past red: held to what a channel can be)
  return "#" + channels(from).map((a, i) => Math.max(0, Math.min(255, Math.round(a + (b[i] - a) * t))).toString(16).padStart(2, "0")).join("");
};
export const weeklyFill = (id: string) => {
  const x = COLUMN.get(id);
  return x === undefined ? undefined : x < 0.5 ? between(ARCH.blue, ARCH.violet, x * 2) : between(ARCH.violet, ARCH.red, x * 2 - 1);
};
