import { TEMPLATES } from "../data/templates.ts";
import type { Settings } from "./types.ts";
import { BUILTIN_PARTIES, ENTITIES } from "../data/base.ts";
import { sizeRules } from "./apportion.ts";
import { entitiesFor, decadeOf } from "../data/decades.ts";
import { hasUS, placesIn, regionOf, type Region } from "../data/regions.ts";

export const DEFAULT_SETTINGS: Settings = {
  chamber: "house",
  houseSize: 435,
  system: "fptp",
  prFormula: "dhondt",
  threshold: 0,
  baseline: "ideology",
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

/** The House sizes on offer. `slot` is the premade-map bundle index and does not move when a size is added. */
export function sizePresets(where: Region | boolean, decade?: string, livePops?: Record<string, number> | null, template?: string): { n: number; label: string; desc: string; slot: number }[] {
  const d = decadeOf(decade).id;
  const region = regionOf(where);
  const expanded = region !== "usa";
  const list = d === "2020" ? ENTITIES : entitiesFor(d);
  const base = placesIn(region, list).filter((e) => e.kind === "state" || e.kind === "expanded");
  const basePops = Object.fromEntries(base.map((e) => [e.id, e.pop]));
  const pops = livePops && Object.keys(livePops).length ? livePops : basePops;
  const states = list.reduce((a, e) => (e.kind === "state" ? a + e.pop : a), 0);
  const usResident = d === "2020" ? US_RESIDENT_POP_2020 : states;
  const fullExpanded = Object.values(basePops).reduce((a, b) => a + b, 0);
  const resident = !expanded ? usResident : hasUS(region) ? fullExpanded - states + usResident : fullExpanded;
  const r = sizeRules(pops, resident);
  const min = Math.max(1, Object.values(pops).filter((v) => v > 0).length);
  const chamber = region === "usa" ? undefined : TEMPLATES.find((x) => x.id === template)?.sys?.seats;
  const f = (n: number) => n.toLocaleString("en-US");
  // Fixed kind order, so "Wyoming rule" stays the Wyoming rule when the list is switched.
  // 870 and 4,350 have no premade bundles (slot 8 and 9); the older sizes keep slots 0–7.
  const raw = [
    { n: min, label: f(min), desc: expanded ? "size.onePerPlace" : "size.onePerState", slot: 0 },
    { n: 100, label: "100", desc: "size.senateSized", slot: 1 },
    { n: 435, label: "435", desc: "size.today", slot: 2 },
    { n: r.wyoming, label: f(r.wyoming), desc: "size.wyoming", slot: 3 },
    { n: r.cubeRoot, label: f(r.cubeRoot), desc: "size.cubeRoot", slot: 4 },
    { n: 870, label: "870", desc: "size.double", slot: 8 },
    { n: 1000, label: "1,000", desc: "size.thousand", slot: 5 },
    { n: 4350, label: "4,350", desc: "size.tenX", slot: 9 },
    { n: r.perThirtyThousand, label: f(r.perThirtyThousand), desc: "size.cap", slot: 6 },
    { n: 100000, label: "100,000", desc: "size.abomination", slot: 7 },
    // 3.6: the real chambers' sizes
    ...(region === "uk" ? [{ n: 650, label: "650", desc: "size.realUK", slot: 10 }] : []),
    ...(region === "de" ? [{ n: 598, label: "598", desc: "size.realDE", slot: 11 }, { n: 630, label: "630", desc: "size.nowDE", slot: 12 }] : []),
    // the chamber of the country whose parties are on the ballot
    ...(chamber && region !== "uk" ? [{ n: chamber, label: f(chamber), desc: "size.realOf", slot: 13 }] : []),
  ];
  raw.sort((a, b) => a.n - b.n || a.slot - b.slot);
  const out: { n: number; label: string; desc: string; slot: number }[] = [];
  // A computed rule can land on the same count as a fixed size (one place left
  // makes the Wyoming rule 1). The rule still has to be on the list.
  const keep = new Set(["size.wyoming", "size.cubeRoot", "size.cap"]);
  for (const p of raw) if (keep.has(p.desc) || !out.some((q) => q.n === p.n)) out.push(p);
  return out;
}

/** The same kind of size (Wyoming rule stays the Wyoming rule) on another place list or decade. */
export function carryPreset(n: number, fromExpanded: Region | boolean, toExpanded: Region | boolean, fromDecade?: string, toDecade?: string, fromLive?: Record<string, number> | null, toLive?: Record<string, number> | null): number {
  const from = sizePresets(fromExpanded, fromDecade, fromLive);
  const to = sizePresets(toExpanded, toDecade, toLive);
  const cur = from.find((p) => p.n === n);
  const hit = cur && to.find((p) => p.desc === cur.desc);
  return hit?.n ?? nearestPreset(n, toExpanded, toDecade);
}

/** The nearest offered size (old links with a custom size land here). */
export function nearestPreset(n: number, expanded: Region | boolean, decade?: string, template?: string): number {
  let best = 435;
  let bd = Infinity;
  for (const p of sizePresets(expanded, decade, null, template)) {
    const d = Math.abs(Math.log(Math.max(1, n) / p.n));
    if (d < bd) [best, bd] = [p.n, d];
  }
  return best;
}

const presets = new Map<string, ReturnType<typeof sizePresets>>();
/**
 * The premade-map bundle a district count belongs to: one file per apportionment
 * (s = 50 states, x = Expanded US), preset House size and seat type (f = every
 * House seat is a district, h = half are, for the mixed systems).
 * Null when the House size is not a preset.
 */
export function planGroup(where: Region | boolean, houseSize: number, full: boolean, decade?: string): string | null {
  const d = decadeOf(decade).id;
  const region = regionOf(where);
  // premade bundles exist for the 50 states and the 3.5 Expanded map only
  if (region !== "usa" && region !== "legacy") return null;
  const expanded = region === "legacy";
  // (asked for every place in every run; these two maps' places don't change)
  const k = `${region}|${d}`;
  let sizes = presets.get(k);
  if (!sizes) presets.set(k, (sizes = sizePresets(region, d)));
  const hit = sizes.find((p) => p.n === Math.round(houseSize));
  // Double (870) and 10× (4,350) have no premade bundles. A live Wyoming-rule
  // count that isn't the full-map preset also misses, and the map is drawn here.
  if (!hit || hit.slot >= 8) return null;
  return `${d === "2020" ? "" : `d${d}-`}${expanded ? "x" : "s"}${hit.slot}${full ? "f" : "h"}`;
}
