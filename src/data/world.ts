// The world beyond the 3.5 map (3.6): places built from data/worldPlaces.ts. They are Expanded
// places like Canada's provinces (kind "expanded"), flagged `world`, with no tile on the tile grid.
// Their counties and precincts come in per-country (or per-continent) bundles, public/w/*.json,
// in Equal Earth map units (d3.geoEqualEarth().scale(2000).translate([12000, 4000])).
import type { EntityDef } from "../engine/types.ts";
import { WORLD_GROW, WORLD_ROWS } from "./worldPlaces.ts";

export interface WorldPlace {
  id: string;
  name: string;
  iso: string;
  country: string;
  pop: number;
  lean: number;
  bundle: string;
  cont: string;
  ll: [number, number];
  eu: boolean;
  split: boolean;
  grow: string;
}

export const WORLD_PLACES: WorldPlace[] = WORLD_ROWS.map((r) => ({
  id: r[0], name: r[1], iso: r[2], country: r[3], pop: r[4], lean: r[5], bundle: r[6], cont: r[7], ll: [r[8], r[9]], eu: r[10] === 1, split: r[11] === 1, grow: r[12],
}));
export const WORLD_BY_ID: ReadonlyMap<string, WorldPlace> = new Map(WORLD_PLACES.map((p) => [p.id, p]));

/** [economic, diplomatic, cultural] from a lean, as the 3.5 places' generators set them */
function posOf(lean: number): [number, number, number] {
  const e = Math.max(-2.5, Math.min(2.5, Math.round((0.5 - lean) * 16) / 2));
  const dipl = Math.max(-2, Math.min(2, Math.round(e) / 2));
  return [e, dipl, e];
}

export const WORLD_ENTITIES: EntityDef[] = WORLD_PLACES.map((p) => ({
  id: p.id, name: p.name, kind: "expanded", fips: null, pop: p.pop, col: -1, row: -1, pos: posOf(p.lean), imp: [2, 1.5, 2], r2024: null, lean: p.lean, world: true,
}));

const DECADE_INDEX: Record<string, number> = { "1930": 0, "1940": 1, "1950": 2, "1960": 3, "1990": 4, "2000": 5, "2010": 6, "2020": 7, "2030": 8 };
/** a world place's people at a decade's census (scaled from today by its continent's growth) */
export function worldPopAt(id: string, decade: string): number | undefined {
  const p = WORLD_BY_ID.get(id);
  if (!p) return undefined;
  const g = WORLD_GROW[p.grow] ?? WORLD_GROW.Asia;
  const k = g?.[DECADE_INDEX[decade] ?? 7] ?? 1;
  return Math.max(1000, Math.round(p.pop * k));
}

/** the data bundle (public/w/NAME.json) holding a world place's counties and precincts */
export const worldBundleOf = (id: string): string | null => WORLD_BY_ID.get(id)?.bundle ?? null;
