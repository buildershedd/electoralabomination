import type { Settings } from "./types.ts";
import { BUILTIN_PARTIES, ENTITIES } from "../data/base.ts";
import { sizeRules } from "./apportion.ts";
import { entitiesFor, decadeOf } from "../data/decades.ts";

export const DEFAULT_SETTINGS: Settings = {
  chamber: "house",
  houseSize: 435,
  system: "fptp",
  prFormula: "dhondt",
  threshold: 0,
  baseline: "2024",
  expanded: false,
  majorEffect: 1,
  splitMeNe: true,
  parties: BUILTIN_PARTIES.map((p) => ({ ...p, pos: [...p.pos] as [number, number, number], imp: [...p.imp] as [number, number, number] })),
  removed: [],
  majors: ["D", "R"],
  tweaks: {},
  tickets: {},
};

/** 2020 Census resident population (for the 1-per-30,000 and cube-root rules). */
export const US_RESIDENT_POP_2020 = 331449281;

/** Every map leans slightly toward the party that controlled 2021 redistricting (0 = fair, 1 = maximal). */
export const MAP_LEAN = 0.3;

/** The House sizes on offer (district maps are premade for exactly these); desc is a translation key. */
export function sizePresets(expanded: boolean, decade?: string): { n: number; label: string; desc: string }[] {
  const d = decadeOf(decade).id;
  const list = d === "2020" ? ENTITIES : entitiesFor(d);
  const pops = Object.fromEntries(list.filter((e) => e.kind === "state" || (expanded && e.kind === "expanded")).map((e) => [e.id, e.pop]));
  const states = list.reduce((a, e) => (e.kind === "state" ? a + e.pop : a), 0);
  const usResident = d === "2020" ? US_RESIDENT_POP_2020 : states;
  const resident = expanded ? Object.values(pops).reduce((a, b) => a + b, 0) - states + usResident : usResident;
  const r = sizeRules(pops, resident);
  const min = Object.keys(pops).length;
  const f = (n: number) => n.toLocaleString("en-US");
  return [
    { n: min, label: f(min), desc: expanded ? "size.onePerPlace" : "size.onePerState" },
    { n: 100, label: "100", desc: "size.senateSized" },
    { n: 435, label: "435", desc: "size.today" },
    { n: r.wyoming, label: f(r.wyoming), desc: "size.wyoming" },
    { n: r.cubeRoot, label: f(r.cubeRoot), desc: "size.cubeRoot" },
    { n: 1000, label: "1,000", desc: "size.thousand" },
    { n: r.perThirtyThousand, label: f(r.perThirtyThousand), desc: "size.cap" },
    { n: 100000, label: "100,000", desc: "size.abomination" },
  ];
}

/** The nearest offered size (old links with a custom size land here). */
export function nearestPreset(n: number, expanded: boolean, decade?: string): number {
  let best = 435;
  let bd = Infinity;
  for (const p of sizePresets(expanded, decade)) {
    const d = Math.abs(Math.log(Math.max(1, n) / p.n));
    if (d < bd) [best, bd] = [p.n, d];
  }
  return best;
}

/**
 * The premade-map bundle a district count belongs to: one file per apportionment
 * (s = 50 states, x = Expanded US), preset House size and seat type (f = every
 * House seat is a district, h = half are, for the mixed systems).
 * Null when the House size is not a preset.
 */
export function planGroup(expanded: boolean, houseSize: number, full: boolean, decade?: string): string | null {
  const d = decadeOf(decade).id;
  const i = sizePresets(expanded, d).findIndex((p) => p.n === Math.round(houseSize));
  if (i < 0) return null;
  return `${d === "2020" ? "" : `d${d}-`}${expanded ? "x" : "s"}${i}${full ? "f" : "h"}`;
}
