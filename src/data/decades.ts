// The decades the app can be set in: each decade's census decides how many House seats
// (and electoral votes) every state has, which places are states at all, which real
// congressional map the 435-seat House uses, and which presidential election the
// starting point is built from. Tables: decadeTables.ts (tools/decades/gen-decades.py).
import { hasUS, inRegion, regionOf, type Region } from "./regions.ts";
import { worldPopAt } from "./world.ts";
import { EXP_POP, TERRITORY_STATES } from "./expandedDecades.ts";
import type { EntityDef, Vec3 } from "../engine/types.ts";
import { ENTITIES } from "./base.ts";
import { DECADE_POP, DECADE_SEATS } from "./decadeTables.ts";
import { US_RESULTS, realOf } from "./usResults.ts";

export type DecadeId = "1930" | "1940" | "1950" | "1960" | "1990" | "2000" | "2010" | "2020" | "2030";
export const DECADE_IDS: DecadeId[] = ["1930", "1940", "1950", "1960", "1990", "2000", "2010", "2020", "2030"];
export const DEFAULT_DECADE: DecadeId = "2020";

export interface Decade {
  id: DecadeId;
  /** the census the decade's seats come from */
  census: number;
  /** the presidential election the starting point is built from */
  year: number;
  /** the Congress whose real districts the 435-seat House uses (null: computer-drawn, or the app's 2024 map) */
  congress: number | null;
  /** DC has electoral votes (the 23rd Amendment, first used in 1964) */
  dcVotes: boolean;
  /** Alaska and Hawaii are states (admitted 1959) */
  akHi: boolean;
  /** the seats are a projection, not a census */
  projected?: boolean;
}

export const DECADES: Record<DecadeId, Decade> = {
  "1930": { id: "1930", census: 1930, year: 1932, congress: 74, dcVotes: false, akHi: false },
  "1940": { id: "1940", census: 1940, year: 1940, congress: 78, dcVotes: false, akHi: false },
  "1950": { id: "1950", census: 1950, year: 1952, congress: 83, dcVotes: false, akHi: false },
  "1960": { id: "1960", census: 1960, year: 1960, congress: 88, dcVotes: true, akHi: true },
  "1990": { id: "1990", census: 1990, year: 1992, congress: 103, dcVotes: true, akHi: true },
  "2000": { id: "2000", census: 2000, year: 2008, congress: 111, dcVotes: true, akHi: true },
  "2010": { id: "2010", census: 2010, year: 2016, congress: 113, dcVotes: true, akHi: true },
  "2020": { id: "2020", census: 2020, year: 2024, congress: null, dcVotes: true, akHi: true },
  "2030": { id: "2030", census: 2030, year: 2024, congress: null, dcVotes: true, akHi: true, projected: true },
};

export const decadeOf = (id: string | undefined): Decade => DECADES[(id as DecadeId) ?? DEFAULT_DECADE] ?? DECADES[DEFAULT_DECADE];

/** numbered districts per state in each decade's real map; the rest of its seats were elected at large (Lewis et al., UCLA) */
export const REAL_DISTRICTS: Record<string, Record<string, number>> = {"111":{"AK":0,"AL":7,"AR":4,"AZ":8,"CA":53,"CO":7,"CT":5,"DE":0,"FL":25,"GA":13,"HI":2,"IA":5,"ID":2,"IL":19,"IN":9,"KS":4,"KY":6,"LA":7,"MA":10,"MD":8,"ME":2,"MI":15,"MN":8,"MO":9,"MS":4,"MT":0,"NC":13,"ND":0,"NE":3,"NH":2,"NJ":13,"NM":3,"NV":3,"NY":29,"OH":18,"OK":5,"OR":5,"PA":19,"RI":2,"SC":6,"SD":0,"TN":9,"TX":32,"UT":3,"VA":11,"VT":0,"WA":9,"WI":8,"WV":3,"WY":0},"103":{"AK":0,"AL":7,"AR":4,"AZ":6,"CA":52,"CO":6,"CT":6,"DE":0,"FL":23,"GA":11,"HI":2,"IA":5,"ID":2,"IL":20,"IN":10,"KS":4,"KY":6,"LA":7,"MA":10,"MD":8,"ME":2,"MI":16,"MN":8,"MO":9,"MS":5,"MT":0,"NC":12,"ND":0,"NE":3,"NH":2,"NJ":13,"NM":3,"NV":2,"NY":31,"OH":19,"OK":6,"OR":5,"PA":21,"RI":2,"SC":6,"SD":0,"TN":9,"TX":30,"UT":3,"VA":11,"VT":0,"WA":9,"WI":9,"WV":3,"WY":0},"113":{"AK":0,"AL":7,"AR":4,"AZ":9,"CA":53,"CO":7,"CT":5,"DE":0,"FL":27,"GA":14,"HI":2,"IA":4,"ID":2,"IL":18,"IN":9,"KS":4,"KY":6,"LA":6,"MA":9,"MD":8,"ME":2,"MI":14,"MN":8,"MO":8,"MS":4,"MT":0,"NC":13,"ND":0,"NE":3,"NH":2,"NJ":12,"NM":3,"NV":4,"NY":27,"OH":16,"OK":5,"OR":5,"PA":18,"RI":2,"SC":7,"SD":0,"TN":9,"TX":36,"UT":4,"VA":11,"VT":0,"WA":10,"WI":8,"WV":3,"WY":0},"74":{"AL":9,"AR":7,"AZ":0,"CA":20,"CO":4,"CT":5,"DE":0,"FL":4,"GA":10,"IA":9,"ID":2,"IL":25,"IN":12,"KS":7,"KY":9,"LA":8,"MA":15,"MD":6,"ME":3,"MI":17,"MN":9,"MO":13,"MS":7,"MT":2,"NC":11,"ND":0,"NE":5,"NH":2,"NJ":14,"NM":0,"NV":0,"NY":43,"OH":22,"OK":8,"OR":3,"PA":34,"RI":2,"SC":6,"SD":2,"TN":9,"TX":21,"UT":2,"VA":9,"VT":0,"WA":6,"WI":10,"WV":6,"WY":0},"78":{"AL":9,"AR":7,"AZ":0,"CA":23,"CO":4,"CT":5,"DE":0,"FL":5,"GA":10,"IA":8,"ID":2,"IL":25,"IN":11,"KS":6,"KY":9,"LA":8,"MA":14,"MD":6,"ME":3,"MI":17,"MN":9,"MO":13,"MS":7,"MT":2,"NC":12,"ND":0,"NE":4,"NH":2,"NJ":14,"NM":0,"NV":0,"NY":43,"OH":22,"OK":8,"OR":4,"PA":32,"RI":2,"SC":6,"SD":2,"TN":10,"TX":21,"UT":2,"VA":9,"VT":0,"WA":6,"WI":10,"WV":6,"WY":0},"83":{"AL":9,"AR":6,"AZ":2,"CA":30,"CO":4,"CT":5,"DE":0,"FL":8,"GA":10,"IA":8,"ID":2,"IL":25,"IN":11,"KS":6,"KY":8,"LA":8,"MA":14,"MD":7,"ME":3,"MI":18,"MN":9,"MO":11,"MS":6,"MT":2,"NC":12,"ND":0,"NE":4,"NH":2,"NJ":14,"NM":0,"NV":0,"NY":43,"OH":23,"OK":6,"OR":4,"PA":30,"RI":2,"SC":6,"SD":2,"TN":9,"TX":21,"UT":2,"VA":10,"VT":0,"WA":6,"WI":10,"WV":6,"WY":0},"88":{"AK":0,"AL":0,"AR":4,"AZ":3,"CA":38,"CO":4,"CT":5,"DE":0,"FL":12,"GA":10,"HI":0,"IA":7,"ID":2,"IL":24,"IN":11,"KS":5,"KY":7,"LA":8,"MA":12,"MD":7,"ME":2,"MI":18,"MN":8,"MO":10,"MS":5,"MT":2,"NC":11,"ND":2,"NE":3,"NH":2,"NJ":15,"NM":0,"NV":0,"NY":41,"OH":23,"OK":6,"OR":4,"PA":27,"RI":2,"SC":6,"SD":2,"TN":9,"TX":22,"UT":2,"VA":10,"VT":0,"WA":7,"WI":10,"WV":5,"WY":0}};

/** the real map's seats elected statewide, for a state in a decade (0 when it used districts for all) */
export function atLargeSeats(decade: DecadeId, id: string): number {
  const d = DECADES[decade];
  if (!d.congress) return 0;
  const seats = DECADE_SEATS[d.census === 2030 ? "2030" : String(d.census)]?.[id] ?? 0;
  const n = REAL_DISTRICTS[String(d.congress)]?.[id] ?? seats;
  return seats > 1 ? Math.max(0, seats - Math.max(n, n === 0 ? 0 : 1)) : 0;
}
/** the number of districts the real map draws for a state in a decade */
export function realDistricts(decade: DecadeId, id: string, seats: number): number {
  const d = DECADES[decade];
  if (!d.congress) return seats;
  const n = REAL_DISTRICTS[String(d.congress)]?.[id];
  return n === undefined || (n === 0 && seats <= 1) ? seats : n;
}

/** the 435 seats of a decade, exactly as apportioned (null for 2020: the app's own figures) */
export function decadeSeats(decade: DecadeId): Record<string, number> | null {
  if (decade === "2020") return null;
  return DECADE_SEATS[String(DECADES[decade].census)] ?? null;
}

/** the 1960 election ran on the 1950 census, with a seat each for the new states and no votes for DC */
const SEATS_1960: Record<string, number> = { ...DECADE_SEATS["1950"], AK: 1, HI: 1 };
/** House seats behind a year's electoral votes, where the election came before its decade's census took effect */
export const electorSeats = (s: { chamber?: string; year?: number }): Record<string, number> | null => (s.chamber === "president" && s.year === 1960 ? SEATS_1960 : null);
/** DC votes for president in these settings */
export const dcVotesIn = (s: { decade?: string; year?: number }) => decadeOf(s.decade).dcVotes && s.year !== 1960;

// ── each decade's leanings on the three axes ────────────────────────────────────────
const SOUTH = new Set(["AL", "AR", "FL", "GA", "LA", "MS", "NC", "SC", "TN", "TX", "VA"]);
const BORDER = new Set(["KY", "OK", "WV", "MD", "MO", "DE"]);
const MIDWEST_PLAINS = new Set(["ND", "SD", "NE", "KS", "IA", "MN", "WI", "MI", "IL", "IN", "OH", "MO", "MT", "ID", "WY"]);
const logit = (p: number) => Math.log(p / (1 - p));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * A state's position in an older decade. Before the 1960s the parties split mostly on
 * economics (New Deal Democrats against business Republicans), the South was solidly
 * Democratic and the most traditionalist region, and the interior leaned isolationist; so
 * the economic axis follows the state's own Democratic lean that year, the cultural axis
 * puts the South far to the traditional side, and the diplomatic axis rises inland. From
 * the 1990s on the app's present positions hold, nudged by the state's lean that year.
 */
function positionIn(e: EntityDef, decade: DecadeId, two: number, nat: number): Vec3 {
  const lean = logit(clamp(two, 0.02, 0.98)) - logit(nat);
  const [ec, di, cu] = e.pos;
  if (decade === "2020" || decade === "2030") return e.pos;
  if (decade === "1990" || decade === "2000" || decade === "2010") return [clamp(ec - 0.6 * lean, -3, 3), di, cu];
  const old = decade === "1930" || decade === "1940";
  const econ = clamp(-1.6 * lean + (SOUTH.has(e.id) ? -0.5 : 0.4), -3, 3);
  const dipl = clamp((MIDWEST_PLAINS.has(e.id) ? (old ? 2.2 : 1.4) : 0.3) + (SOUTH.has(e.id) ? -0.6 : 0) + 0.2 * di, -3, 3);
  const cult = clamp(SOUTH.has(e.id) ? 2.8 : BORDER.has(e.id) ? 1.8 : 0.9 + 0.35 * cu, -3, 3);
  return [econ, dipl, cult];
}

const cache = new Map<string, EntityDef[]>();
/** The places in play in a decade, with that decade's populations, starting results and positions. */
export function entitiesFor(decade: DecadeId, year?: number): EntityDef[] {
  const d = DECADES[decade];
  const y = year ?? d.year;
  if (decade === "2020" && y === 2024) return ENTITIES;
  const key = `${decade}@${y}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const pops = decade === "2020" ? {} : (DECADE_POP[String(d.census)] ?? {});
  const seats = decadeSeats(decade) ?? Object.fromEntries(ENTITIES.filter((e) => e.kind === "state").map((e) => [e.id, 1]));
  const res = US_RESULTS[String(y)] ?? {};
  let nd = 0;
  let nt = 0;
  for (const [id, r] of Object.entries(res))
    if (seats[id]) {
      nd += (r.D ?? 0) * r.v;
      nt += ((r.D ?? 0) + (r.R ?? 0)) * r.v;
    }
  const nat = nt ? nd / nt : 0.5;
  const out: EntityDef[] = [];
  for (const e of ENTITIES) {
    if (e.kind === "expanded") {
      // the Expanded places at that decade's census
      out.push({ ...e, pop: EXP_POP[e.id]?.[decade] ?? (e.world ? (worldPopAt(e.id, decade) ?? e.pop) : e.pop) });
      continue;
    }
    if (e.kind === "district" && !d.dcVotes) continue;
    if (e.kind === "state" && !seats[e.id]) {
      // Alaska and Hawaii before statehood: territories, on the map only as Expanded places
      const terr = TERRITORY_STATES[e.id];
      const pop = terr?.pop[decade];
      if (terr && pop) out.push({ ...e, kind: "expanded", pop, r2024: null, lean: terr.lean });
      continue;
    }
    // DC's first vote was 1964: in the 1960s it starts from that result
    const r = realOf(String(y), e.id) ?? (e.id === "DC" ? { r2024: [85.5, 14.5, 0] as [number, number, number], real: { D: 85.5, R: 14.5 }, votes: 198597 } : realOf("2024", e.id));
    const two = r ? r.r2024[0] / Math.max(1e-9, r.r2024[0] + r.r2024[1]) : 0.5;
    const pop = pops[e.id] ?? e.pop;
    out.push({
      ...e,
      ...(r ?? {}),
      pop,
      // a decade ahead votes as often as its people did in the starting election
      ...(r && d.projected ? { votes: Math.round((r.votes * pop) / Math.max(1, e.pop)) } : {}),
      pos: positionIn(e, decade, two, nat),
    });
  }
  cache.set(key, out);
  return out;
}

/** the Senate's size in a decade: two per state (and per Expanded place) */
export function senateSize(s: { decade?: string; expanded: boolean; region?: Region }): number {
  const r = regionOf(s);
  return entitiesFor(decadeOf(s.decade).id).reduce((a, e) => a + ((e.kind === "state" || e.kind === "expanded") && inRegion(r, e) ? 2 : 0), 0);
}

/** House seats shared out: the chosen size, or one per place when that is larger. */
export function houseTotal(s: { decade?: string; expanded: boolean; region?: Region; houseSize: number }): number {
  const r = regionOf(s);
  const places = entitiesFor(decadeOf(s.decade).id).reduce((a, e) => a + ((e.kind === "state" || e.kind === "expanded") && inRegion(r, e) ? 1 : 0), 0);
  return Math.max(places, Math.round(s.houseSize));
}

/**
 * Presidential electors beyond the House. US rules on a map that has the states: two per state
 * (an Expanded place already takes its House seats from the same 435). Any other map: two per place.
 */
export function senatorElectors(s: { decade?: string; expanded: boolean; region?: Region; gov?: string }): number {
  const r = regionOf(s);
  const us = hasUS(r) && (s.gov ?? "us") === "us";
  return entitiesFor(decadeOf(s.decade).id).reduce((a, e) => {
    if (!inRegion(r, e)) return a;
    if (e.kind === "state") return a + 2;
    if (e.kind === "expanded" && !us) return a + 2;
    return a;
  }, 0);
}
