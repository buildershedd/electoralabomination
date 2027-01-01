import type { Area, DistrictResult, EntityDef, EntityResult, PartyDef, RunResult, Settings, Vec3 } from "./types.ts";
import { customPlaces, hasUS, inRegion, isoOf, regionOf as mapRegion } from "../data/regions.ts";
import { nationBorders } from "./govMap.ts";
import { huntingtonHill } from "./apportion.ts";
import { VoteModel, type ModelOptions } from "./votes.ts";
import { districtResults, gerrymander, naturalOffsets, spreadFor } from "./districts.ts";
import { houseBallots, houseVote } from "../data/houseVotes.ts";
import { primaryBallots, primaryParty, primaryShares, runPrimary } from "./primary.ts";
import { pluralityIndex, proportional } from "./allocate.ts";
import { divergeFromState } from "./diverge.ts";
import { barredIn } from "./ballot.ts";
import { homeOf, HOMES, type Home } from "./realSeats.ts";
import { countRace, countStv, STV_SEATS, viewsOf } from "./ballots.ts";
import { REDISTRICTING_2021 } from "../data/redistricting.ts";
import { MAP_LEAN, planGroup } from "./defaults.ts";
import { countyUnits, type GeoData, type Units } from "./geo.ts";
import { buildPlan, finishSteps, planSteps, unitDistricts, type Plan } from "./redistrict.ts";
import { wholePlan } from "./premade.ts";
import { borderMap, decodeAssign, editedEntities, expandedOwner, hasLandEdits, mergeUnits, unitOwner, type BorderMap, type Borders, type UnitPart, type XLand } from "./borders.ts";
import { pastUnits, type DistrictLean } from "./pastUnits.ts";
import { asRaced, delegations, moved, partyOf, raceOf, racedHouse, racedSenate } from "./raced.ts";
import { atLargeSeats, DECADES, decadeOf, decadeSeats, electorSeats, entitiesFor, realDistricts, type DecadeId } from "../data/decades.ts";
import { eraParties, slateKey, START_YEARS } from "../data/eras.ts";
import { advancedDeltas, placeShift } from "./issues.ts";
import { TURNOUT, ballotsCast } from "./turnout.ts";
import { ABROAD, SEATS } from "../data/abroad.ts";
import { TEMPLATES } from "../data/templates.ts";
import { countyComposition, stateComposition } from "../data/demography.ts";
import { NCAT } from "../data/issues.ts";

/** the years with a precinct file of their own (public/pre/<year>/) */
export const PAST_YEARS: ReadonlySet<number> = new Set([2008, 2012, 2016, 2020]);

export interface PlanProvider {
  /**
   * The premade plan for a place with n districts (and the units it is built
   * on), if loaded; otherwise starts loading it and returns undefined.
   * real: the actual 2024 congressional districts (435-seat House only), or the tag of a
   * decade's real map ("c74" = the 74th Congress's districts).
   * group: the premade-map bundle this count belongs to (planGroup), when known.
   */
  get(place: string, n: number, real: boolean | string, group?: string | null): { plan: Plan; units: Units } | undefined;
  /** whether a premade plan exists at all (else the statistical districts are final) */
  has?(place: string, n: number, real: boolean | string, group?: string | null): boolean;
  /** Units already in memory. Must not start a load. */
  loaded?(place: string): Units | undefined;
  /**
   * Admin-county population of an expanded place (raw people and 2024-style votes).
   * Undefined until both the admin file and the voting units are loaded. May start those loads.
   * `whole`: the place moves as one, so its totals will do (the admin file isn't needed).
   */
  xland?(place: string, whole?: boolean): XLand | undefined;
  /**
   * How each of a state's voting units voted for president in an earlier year: [Democratic,
   * Republican] in 1/10000, or 0 where it isn't known. Null: no file for that place or year;
   * undefined: still coming.
   */
  past?(year: number, place: string): (0 | [number, number])[] | null | undefined;
}

/** Past elections' votes by county, for decades that start from them (loaded on demand). */
export interface HistoryProvider {
  /** county FIPS → [Dem, Rep, total] votes in that year's presidential election; undefined while loading */
  county(year: number): Map<string, [number, number, number]> | undefined;
  /** still on its way (false once it's here, or can't be had) */
  loading?(year: number): boolean;
  /** how a state's real House districts of the year voted, against what 2024's precincts say (pastUnits.ts) */
  lean?(year: number, fips: string): DistrictLean | undefined;
}

export const planKey = (place: string, n: number, real: boolean | string) => `${place}|${n}${real === true ? "|real" : real ? `|real-${real}` : ""}`;

/** An expanded place's regions as one unit each, so the automatic map doesn't walk every precinct. */
function collapseRegions(u: Units): Units {
  if (!u.regions || u.regions.length < 2) return u;
  const R = u.regions.length;
  const regOf = (i: number) => (u.county[i] <= -2 ? -2 - u.county[i] : -1);
  const pop = new Float64Array(R);
  const d = new Float64Array(R);
  const r = new Float64Array(R);
  const t = new Float64Array(R);
  const area = new Float32Array(R);
  const sx = new Float64Array(R);
  const sy = new Float64Array(R);
  for (let i = 0; i < u.n; i++) {
    const g = regOf(i);
    if (g < 0 || g >= R) continue;
    const w = Math.max(u.pop[i], 1);
    pop[g] += u.pop[i];
    d[g] += u.d[i];
    r[g] += u.r[i];
    t[g] += u.t[i];
    area[g] += u.area[i];
    sx[g] += u.x[i] * w;
    sy[g] += u.y[i] * w;
  }
  const x = new Float32Array(R);
  const y = new Float32Array(R);
  for (let g = 0; g < R; g++) {
    const w = Math.max(pop[g], 1);
    x[g] = sx[g] / w;
    y[g] = sy[g] / w;
  }
  const nb = Array.from({ length: R }, () => new Set<number>());
  for (let i = 0; i < u.n; i++) {
    const a = regOf(i);
    if (a < 0) continue;
    for (let k = u.adj0[i]; k < u.adj0[i + 1]; k++) {
      const b = regOf(u.adj[k]);
      if (b >= 0 && a !== b) {
        nb[a].add(b);
        nb[b].add(a);
      }
    }
  }
  for (let g = 0; g < R; g++) {
    if (nb[g].size > 0 || pop[g] <= 0) continue;
    let best = -1;
    let bd = Infinity;
    for (let h = 0; h < R; h++) {
      if (h === g || pop[h] <= 0) continue;
      const dx = x[g] - x[h];
      const dy = y[g] - y[h];
      const d2 = dx * dx + dy * dy;
      if (d2 < bd) {
        bd = d2;
        best = h;
      }
    }
    if (best >= 0) {
      nb[g].add(best);
      nb[best].add(g);
    }
  }
  // An empty region with no neighbours disconnects the graph, and then the draw puts every seat in one district.
  const keep: number[] = [];
  for (let g = 0; g < R; g++) if (pop[g] > 0 || nb[g].size > 0) keep.push(g);
  const n = keep.length;
  if (n < 2) return u;
  const map = new Int32Array(R).fill(-1);
  keep.forEach((g, i) => (map[g] = i));
  const nx = new Float32Array(n);
  const ny = new Float32Array(n);
  const npop = new Float64Array(n);
  const nd = new Float64Array(n);
  const nr = new Float64Array(n);
  const nt = new Float64Array(n);
  const narea = new Float32Array(n);
  const nnb = Array.from({ length: n }, () => new Set<number>());
  for (let i = 0; i < n; i++) {
    const g = keep[i];
    nx[i] = x[g];
    ny[i] = y[g];
    npop[i] = pop[g];
    nd[i] = d[g];
    nr[i] = r[g];
    nt[i] = t[g];
    narea[i] = area[g];
    for (const j of nb[g]) {
      const k = map[j];
      if (k >= 0 && k !== i) nnb[i].add(k);
    }
  }
  const adj0 = new Int32Array(n + 1);
  let edges = 0;
  for (let i = 0; i < n; i++) {
    adj0[i] = edges;
    edges += nnb[i].size;
  }
  adj0[n] = edges;
  const adj = new Int32Array(edges);
  for (let i = 0; i < n; i++) {
    let k = adj0[i];
    for (const j of nnb[i]) adj[k++] = j;
  }
  const out: Units = {
    state: u.state,
    precinct: false,
    n,
    x: nx,
    y: ny,
    area: narea,
    pop: npop,
    d: nd,
    r: nr,
    t: nt,
    county: Int32Array.from({ length: n }, (_, i) => -2 - i),
    geom: new Int32Array(n).fill(-1),
    adj0,
    adj,
    regions: u.regions ? keep.map((g) => u.regions![g]) : u.regions,
  };
  regionOf.set(out, map);
  return out;
}

/** original region index → collapsed unit index, for the units `collapseRegions` just built */
const regionOf = new WeakMap<Units, Int32Array>();
/** For units collapsed to regions: each unit's region in the place's own admin file (null: not collapsed). */
export function unitRegions(u: Units): Int32Array | null {
  const map = regionOf.get(u);
  if (!map) return null;
  const out = new Int32Array(u.n).fill(-1);
  map.forEach((unit, region) => {
    if (unit >= 0) out[unit] = region;
  });
  return out;
}

/** A joined-up place (a world government's) with more precincts than this is drawn from whole
 *  counties and regions, as every other place on an Expanded map is: the whole world as one state
 *  is 417,000 precincts (the United States as one is 164,000). */
const JOIN_COARSE = 200000;
/** Past this many units each cut of a joined-up place is made once, not tried several ways (see drawMap). */
const CUT_ONCE = 100000;
/** Whether a map takes long enough to be drawn in the background where the page can (Simulator.later):
 *  many units, or so many districts that each has only a few to balance with. */
const slowToDraw = (units: number, n: number) => units > 1200 || (n > 40 && units > 300);

/** A district map being drawn a piece at a time. */
export interface PlanJob {
  key: string;
  steps: Generator<void, Plan>;
  units: Units;
  /** where the finished map is kept */
  keep: (got: { plan: Plan; units: Units }) => void;
  /** the last run that asked for it (side calculations count as part of the run before them) */
  seen: number;
}

/**
 * D/R odds factor for a place whose file gave every unit the same lean.
 * People were shared out by area, so a compact unit is a city and a large one is countryside:
 * the city votes left of the place, the countryside right. Null when the file already varies,
 * or the units are all about the same size.
 */
function urbanFactor(u: Units): Float32Array | null {
  if (u.n < 2) return null;
  // weighted by votes, so a hamlet of three voters (whose split can only be 0, 1/3, 2/3, 1)
  // doesn't make a place look as if it had its own local results
  let n = 0;
  let w = 0;
  let mean = 0;
  for (let k = 0; k < u.n; k++) {
    const t = u.d[k] + u.r[k];
    if (t <= 0) continue;
    mean += u.d[k];
    w += t;
    n++;
  }
  if (n < 2 || w <= 0) return null;
  mean /= w;
  let v = 0;
  for (let k = 0; k < u.n; k++) {
    const t = u.d[k] + u.r[k];
    if (t <= 0) continue;
    const d = u.d[k] / t - mean;
    v += t * d * d;
  }
  if (Math.sqrt(v / w) > 0.02) return null;
  // Where the people are real (the British Isles' parishes), density says what's a town. Where
  // they were shared out by area, every unit is equally dense, so small units are the cities.
  const ld = new Float64Array(u.n);
  for (let k = 0; k < u.n; k++) ld[k] = Math.log(Math.max(u.pop[k], 1) / Math.max(u.area[k], 1e-4));
  const ds = Array.from(ld).sort((a, b) => a - b);
  const byDensity = (ds[Math.floor(ds.length * 0.9)] ?? 0) - (ds[Math.floor(ds.length * 0.1)] ?? 0) > 0.5;
  const la = new Float64Array(u.n);
  for (let k = 0; k < u.n; k++) la[k] = byDensity ? -ld[k] : Math.log(Math.max(u.area[k], 1e-4));
  const sorted = Array.from(la).sort((a, b) => a - b);
  const med = sorted[Math.floor(sorted.length / 2)] ?? 0;
  if ((sorted[sorted.length - 1] ?? 0) - (sorted[0] ?? 0) < 0.5) return null;
  const out = new Float32Array(u.n);
  const k0 = byDensity ? 0.18 : 0.35;
  for (let k = 0; k < u.n; k++) {
    const shift = Math.max(-1.1, Math.min(1.1, -k0 * (la[k] - med)));
    out[k] = Math.exp(shift);
  }
  return out;
}

/** Keep per-district vote shares only when the whole run has at most this many districts. */
const KEEP_SHARES_LIMIT = 20000;
/** votes cast per resident: about 155 million votes from 335 million people in 2024 */
/** a 32-bit seed from a string (FNV-1a) */
function hashSeed(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h | 0;
}

/**
 * Fit precincts so that each group of them (a district) adds up to its own vote: scale each party
 * to the group's share, renormalise each precinct, and repeat.
 */
function fitGroups(fit: Float64Array, wt: Float64Array, P: number, of: ArrayLike<number>, target: number[][], times: number): void {
  const n = wt.length;
  const G = target.length;
  for (let it = 0; it < times; it++) {
    const sum = new Float64Array(G * P);
    const W = new Float64Array(G);
    for (let k = 0; k < n; k++) {
      const g = of[k];
      if (g < 0 || g >= G) continue;
      W[g] += wt[k];
      for (let j = 0; j < P; j++) sum[g * P + j] += fit[k * P + j] * wt[k];
    }
    for (let k = 0; k < n; k++) {
      const g = of[k];
      if (g < 0 || g >= G || !(W[g] > 0)) continue;
      let tot = 0;
      for (let j = 0; j < P; j++) {
        const have = sum[g * P + j] / W[g];
        // (a party no precinct there had is given its share outright)
        fit[k * P + j] = have > 1e-12 ? (fit[k * P + j] * target[g][j]) / have : target[g][j];
        tot += fit[k * P + j];
      }
      if (tot > 0) for (let j = 0; j < P; j++) fit[k * P + j] /= tot;
    }
  }
}

/** The single district of an at-large place: the statewide vote. */
function atLarge(sharesPct: number[], keep: boolean, counted: number[] | undefined, seed: string): DistrictResult {
  let w = -1;
  let top = -1;
  let second = 0;
  sharesPct.forEach((v, j) => {
    const x = v / 100;
    if (x > top) {
      second = Math.max(second, top);
      top = x;
      w = j;
    } else if (x > second) second = x;
  });
  // a dead heat goes to a drawn lot (the place's own, the same every time)
  if (top - second < 1e-5) w = pluralityIndex(sharesPct, seed);
  return {
    shares: keep ? sharesPct.map((v) => v / 100) : [],
    winner: top > 0 ? w : -1,
    margin: top - second,
    ...(counted ? { votes: counted.map((v) => Math.round(v)) } : {}),
  };
}


/** Areas inside a place (districts, counties, precincts) placed by ideology; see Simulator.areaIdeology. */
type Ideo = { pos: Float32Array; off: Float32Array; w: Float64Array; ok: Uint8Array; real?: AreaReal | null };
/** areas' real results in the starting election ([area * party], parties in the model's order), and what the model has there */
type AreaReal = { s: Float64Array; at: Float64Array };

/** an edited state's voting units, and where each came from */
type JoinedUnits = { units: Units; from: { part: number; unit: number }[]; parts: UnitPart[] };
/** an edit applied to the map (`gov`: made by a government template, not by hand) */
type BordersNow = { key: string; landKey: string; gov: boolean; map: BorderMap; list: EntityDef[]; byId: Map<string, EntityDef>; land: Borders };
/** one decade's places, vote model and 435-seat apportionment */
interface World {
  entities: EntityDef[];
  model: VoteModel;
  seatsAt435: Record<string, number>;
}
/** which vote of a country's real election: for lists, or for local candidates */
type Tier = "list" | "local";
/** voters mostly choose a list here, rather than a local candidate */
const listSystem = (s: Settings) => s.system === "pr" || s.system === "mmp" || s.system === "parallel";

/** a map's districts gathered into areas of about `size` neighbours, by splitting it across its longer side again and again */
const areasOf = new WeakMap<Plan, Map<number, number[][]>>();
export function areaGroups(n: number, size: number, plan?: Plan): number[][] {
  const groups = Math.max(1, Math.round(n / size));
  const all = Array.from({ length: n }, (_, i) => i);
  if (!plan || plan.n !== n) return Array.from({ length: groups }, (_, g) => all.slice(Math.round((g * n) / groups), Math.round(((g + 1) * n) / groups)));
  const memo = areasOf.get(plan) ?? areasOf.set(plan, new Map()).get(plan)!;
  const got = memo.get(size);
  if (got) return got;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const w = new Float64Array(n);
  for (let k = 0; k < plan.district.length; k++) {
    const d = plan.district[k];
    const p = Math.max(1, plan.pop[k]);
    x[d] += plan.x[k] * p;
    y[d] += plan.y[k] * p;
    w[d] += p;
  }
  for (let d = 0; d < n; d++) {
    x[d] /= w[d] || 1;
    y[d] /= w[d] || 1;
  }
  const out: number[][] = [];
  const cut = (ids: number[], parts: number) => {
    if (parts <= 1) return void out.push(ids.sort((a, b) => a - b));
    const span = (v: Float64Array) => Math.max(...ids.map((i) => v[i])) - Math.min(...ids.map((i) => v[i]));
    const by = span(x) >= span(y) ? x : y;
    ids.sort((a, b) => by[a] - by[b]);
    const half = parts >> 1;
    const at = Math.round((ids.length * half) / parts);
    cut(ids.slice(0, at), half);
    cut(ids.slice(at), parts - half);
  };
  cut(all, groups);
  memo.set(size, out);
  return out;
}
/** An area's seats among its districts, for the map: each to the member who did best there against the area. */
export function seatAreas(list: DistrictResult[], areas: Area[]): DistrictResult[] {
  const out = list.slice();
  for (const a of areas) {
    const free = new Set(a.members);
    const want = a.seats.slice();
    const pairs = a.seats.flatMap((n, j) => (n > 0 ? a.members.map((d) => ({ d, j, lead: (list[d].shares[j] ?? 0) / (a.shares[j] || 1) })) : []));
    pairs.sort((p, q) => q.lead - p.lead || p.d - q.d || p.j - q.j);
    for (const { d, j } of pairs) {
      if (!free.has(d) || want[j] <= 0) continue;
      free.delete(d);
      want[j]--;
      out[d] = { ...list[d], winner: j, margin: a.margin, area: a };
    }
  }
  return out;
}

/** a constituency's real two rounds, as shares by party */
interface Runoff {
  first: number[];
  second: number[];
}
/**
 * A second round (or, with ranked ballots, the final two of the count) as it really went, withdrawals and all, moved by what has changed in the first: each side of it gains or
 * loses what it has there. Null when it no longer describes the race: someone left out has passed someone who was in it.
 */
function runoff(shares: ArrayLike<number>, real: Runoff | null): { winner: number; margin: number; final: number[] } | null {
  if (!real) return null;
  const n = real.first.length;
  const votes = new Array<number>(n).fill(0);
  for (let j = 0; j < n; j++) {
    if (shares[j] > 0.5) return null;
    if (real.second[j] <= 0) {
      for (let k = 0; k < n; k++) if (real.second[k] > 0 && shares[j] > shares[k] + 0.01 && real.first[j] <= real.first[k]) return null;
      continue;
    }
    // (under a point is only the region's balancing to its total, not a change)
    const moved = shares[j] - real.first[j];
    votes[j] = Math.max(0, real.second[j] + Math.sign(moved) * Math.max(0, Math.abs(moved) - 0.01));
  }
  const sum = votes.reduce((a, v) => a + v, 0);
  if (sum <= 0) return null;
  let winner = 0;
  for (let j = 1; j < n; j++) if (votes[j] > votes[winner]) winner = j;
  return { winner, margin: (votes[winner] - Math.max(...votes.filter((_, j) => j !== winner))) / sum, final: votes.map((v) => v / sum) };
}

export class Simulator {
  model: VoteModel;
  entities: EntityDef[];
  private seatsAt435: Record<string, number>;
  private readonly builtins: PartyDef[];
  private readonly worlds = new Map<string, World>();
  /** the decade the last call was for */
  private decade: DecadeId = "2020";
  /** the election year its starting point comes from */
  private year = 2024;
  /** decade, year and slate of the world in use: what every per-world cache is keyed by */
  private worldKey = "2020@2024@2024";
  history: HistoryProvider | null = null;
  /**
   * Set by a page that can work between frames: a big edited map's districts are drawn by it a piece
   * at a time (see ui/background.ts), and the run says `pending` until they're in. Not set (tests,
   * the Mac app's engine): drawn at once.
   */
  later: ((job: PlanJob) => void) | null = null;
  /** With `later`: how long (ms) one run may spend on first-time work (counting a place's precincts,
   *  joining edited land, drawing small maps). The rest keep the model's figures, and `unfinished`
   *  says how much a further run has to do. */
  budget = Infinity;
  unfinished = 0;
  private spent = 0;
  /** in a run that keeps to the budget (side calculations don't: nothing would run them again) */
  private counting = false;
  /** whether first-time work must wait for the next run */
  private over(): boolean {
    if (!this.counting || this.spent < this.budget) return false;
    this.unfinished++;
    return true;
  }
  private timed<T>(work: () => T): T {
    if (!this.counting || this.budget === Infinity) return work();
    const t0 = performance.now();
    try {
      return work();
    } finally {
      this.spent += performance.now() - t0;
    }
  }
  private jobs = new Map<string, PlanJob>();
  private runNo = 0;
  private offsetCache = new Map<string, number[]>();
  geo: GeoData | null = null;
  plans: PlanProvider | null = null;

  /** Forget everything derived (district shapes' fits, map offsets): the next run starts fresh. */
  reset(round = this.countRound + 1) {
    this.offsetCache.clear();
    this.ideoCache = new WeakMap();
    // a resimulated night: every precinct's turnout and swing are drawn again
    this.countRound = round;
  }

  // ── the count: every precinct votes, and everything above it is a sum ─────────────
  /** how many times the count has been drawn (Resimulate draws it again) */
  private countRound = 0;
  /** the last count of each place: its units, votes [unit * P + party], and the statewide shares it adds up to */
  private counts = new Map<string, { units: Units; votes: Float64Array; P: number; shares: number[]; model: string; counted: number[] }>();

  /**
   * Count a place precinct by precinct. Each precinct leans the way its own voters do (the
   * ideology fit that the map already uses, matched to the model's statewide vote); then it gets
   * a turnout of its own and a little swing of its own, and its people cast whole votes. The
   * place's result is the sum of its precincts, as on a real night, so it lands near the model's
   * statewide figure but not exactly on it. Null when the place's precincts aren't loaded yet.
   */
  private countPlace(e: EntityDef, s: Settings, modelShares: number[], tf = 1): { shares: number[]; counted: number[] } | null {
    if (this.edited(e)) return this.countEdited(e, s);
    if (!this.geo || !this.plans || (e.kind !== "state" && e.kind !== "expanded")) return null;
    if (e.kind === "state" && !(e.fips && this.geo.byState.has(e.fips))) return null;
    // Expanded places load only when opened. plans.get would fetch all of them and stall the state you picked.
    const ready = e.kind === "expanded" ? this.plans.loaded?.(e.id) : undefined;
    const got = e.kind === "expanded" ? (ready ? { units: ready } : undefined) : this.plans.get(e.id, 1, false, null);
    if (!got) return null;
    const P = s.parties.length;
    const ckey = this.countKey(e);
    // 3.6: the leans set on states, counties, districts and precincts apply in both models
    const adj = `${JSON.stringify(s.precinctDiv?.[e.id] ?? null)}|${JSON.stringify(s.precinctPref?.[e.id] ?? null)}|${JSON.stringify(s.countyDiv?.[e.id] ?? null)}|${JSON.stringify(s.countyPref?.[e.id] ?? null)}|${JSON.stringify(s.districtDiv?.[e.id] ?? null)}|${JSON.stringify(s.districtPref?.[e.id] ?? null)}`;
    // (county leans go by the counties on the map: their file is wanted too)
    const countyMoved = e.kind === "expanded" && !!(s.countyDiv?.[e.id] || s.countyPref?.[e.id]);
    if (countyMoved) this.plans.xland?.(e.id);
    // the same statewide vote, the same precincts and the same round: the same count
    const raced = racedHouse(s);
    const lines = raced && delegations(raced.year)[e.id]?.numbered;
    const dkey = `${s.chamber}|${lines && lines > 1 ? (this.drawnPlan(e, lines, s)?.plan.key ?? "pending") : ""}|${s.districtDiv?.[e.id] || s.districtPref?.[e.id] ? (this.drawnPlan(e, this.curHouse[e.id] ?? 0, s)?.plan.key ?? "pending") : ""}`;
    const modelKey = `${this.worldKey}|${this.countRound}|${s.advanced ? 1 : 0}|${JSON.stringify(s.parties.map((p) => [p.id, p.pos, p.onlyIn ?? "", p.pull ?? 0, p.reach ?? 0]))}|${JSON.stringify(s.ballotOff ?? {})}|${modelShares.join(",")}|${tf.toFixed(5)}|${s.year ?? ""}|${adj}|${dkey}${countyMoved && got.units.onMap ? "|map" : ""}`;
    const prev = this.counts.get(ckey);
    if (prev && prev.units === got.units && prev.model === modelKey && prev.P === P) return { shares: prev.shares, counted: prev.counted };
    // a count follows its own year's counties: not before they're here (a count already made stays
    // as it is, so one made on 2024's counties would never have been drawn again)
    if (this.pastWaiting()) return null;
    if (s.year !== undefined && !s.primary && e.kind === "state" && this.plans.past?.(s.year, e.id) === undefined && this.plans.past) return null;
    // first counts are spread over several runs where the page asks for it
    if (!prev && this.over()) return null;
    return this.timed(() => this.countNow(e, s, modelShares, tf, got.units, ckey, modelKey));
  }

  private countNow(e: EntityDef, s: Settings, modelShares: number[], tf: number, units: Units, ckey: string, modelKey: string): { shares: number[]; counted: number[] } | null {
    const P = s.parties.length;
    const got = { units };
    const u = this.unitsIn(got.units);
    // each precinct's lean: its county's modelled result (the state's, without counties), moved by
    // how the precinct voted against its county last time, then balanced to the statewide vote
    let S = modelShares.map((v) => v / 100);
    // an election the app starts from is counted to what really happened: its precincts add up to
    // each House district (or county, and the state), with no luck of the night on the first count
    const real = s.year !== undefined && !s.primary && !this.model.abroad && e.kind === "state";
    const race = real ? racedSenate(s)?.[e.id]?.[0]?.[1] : undefined;
    const ran = race && moved(race, s.year!, e.id, s, modelShares);
    if (ran) S = ran.shares.map((v) => v / 100);
    const cty = e.fips ? this.countyShares(e, s, modelShares) : new Map<number, { s: number[]; w: number; ballots?: number }>();
    const iD = s.parties.findIndex((p) => p.id === "D");
    const iR = s.parties.findIndex((p) => p.id === "R");
    const lean = iD >= 0 && iR >= 0 ? this.precinctLean(u, cty) : null;
    // a file that stamped one lean on every unit has no local result. Compact units are the
    // cities and large ones the countryside (people were spread by area), so they vote apart.
    const urban = !e.fips && iD >= 0 && iR >= 0 ? this.urbanLean(u) : null;
    const fit = new Float64Array(u.n * P);
    const wt = new Float64Array(u.n);
    // a country's own parties: each precinct by its own politics and its constituency's real result
    const abroad = this.model.abroad ? this.areaIdeology(u, e, s.baseline, u.d, u.r, u.t, u.pop, u.area) : null;
    if (abroad) {
      this.addReal(abroad, e, s.baseline, got.units, (q) => q);
      fit.set(this.fitAreas(e, abroad, s, modelShares, null));
      wt.set(abroad.w);
    }
    const file = real && s.year !== undefined ? this.plans?.past?.(s.year, e.id) : null;
    const past = file && file.length === u.n ? file : null;
    for (let k = 0; k < u.n && !abroad; k++) {
      const c = cty.get(u.county[k])?.s ?? S;
      for (let j = 0; j < P; j++) fit[k * P + j] = c[j];
      // (a primary's precincts weigh by the party's own votes there)
      wt[k] = s.primary ? (primaryParty(s) === "D" ? u.d[k] : u.r[k]) || Math.max(u.pop[k] * 0.05, 0) : u.t[k] > 0 ? u.t[k] : Math.max(u.pop[k] * 0.45, 0);
      // where the year's own presidential vote is known precinct by precinct, that is the pattern
      const was = past?.[k] ? past[k] : real && s.year === 2024 && u.t[k] > 0 && u.d[k] + u.r[k] > 0 ? [(1e4 * u.d[k]) / u.t[k], (1e4 * u.r[k]) / u.t[k]] : null;
      if (was && iD >= 0 && iR >= 0 && was[0] + was[1] > 0) {
        const other = Math.max(0, 1e4 - was[0] - was[1]) / 1e4;
        let minor = 0;
        for (let j = 0; j < P; j++) if (j !== iD && j !== iR) minor += S[j];
        for (let j = 0; j < P; j++) fit[k * P + j] = j === iD ? was[0] / 1e4 : j === iR ? was[1] / 1e4 : minor > 0 ? (other * S[j]) / minor : 0;
      } else if (lean && lean[k] !== 1) {
        fit[k * P + iD] *= lean[k];
        fit[k * P + iR] /= lean[k];
      }
      if (urban && urban[k] !== 1 && !was) {
        fit[k * P + iD] *= urban[k];
        fit[k * P + iR] /= urban[k];
      }
      let tot = 0;
      for (let j = 0; j < P; j++) tot += fit[k * P + j];
      if (tot > 0) for (let j = 0; j < P; j++) fit[k * P + j] /= tot;
    }
    // the House as it was won: each district's precincts fitted to its own result
    const house = real ? this.racedDistricts(e, s, u.n, modelShares) : null;
    if (house) fitGroups(fit, wt, P, house.of, house.target, 6);
    // proportional fitting to the model's statewide vote
    let W = 0;
    for (let k = 0; k < u.n; k++) W += wt[k];
    for (let it = 0; it < 2 && W > 0 && !abroad && !house; it++) {
      for (let j = 0; j < P; j++) {
        let avg = 0;
        for (let k = 0; k < u.n; k++) avg += fit[k * P + j] * wt[k];
        avg /= W;
        const f = avg > 1e-12 ? S[j] / avg : 0;
        for (let k = 0; k < u.n; k++) fit[k * P + j] *= f;
      }
      for (let k = 0; k < u.n; k++) {
        let tot = 0;
        for (let j = 0; j < P; j++) tot += fit[k * P + j];
        if (tot > 0) for (let j = 0; j < P; j++) fit[k * P + j] /= tot;
      }
    }
    // a precinct, county, or district the user has moved sits that far from the place's share
    if (s.precinctDiv?.[e.id] || s.precinctPref?.[e.id] || s.countyDiv?.[e.id] || s.countyPref?.[e.id] || s.districtDiv?.[e.id] || s.districtPref?.[e.id]) {
      const divs = s.precinctDiv?.[e.id];
      const prefs = s.precinctPref?.[e.id];
      const cDiv = s.countyDiv?.[e.id];
      const cPref = s.countyPref?.[e.id];
      const dDiv = s.districtDiv?.[e.id];
      const dPref = s.districtPref?.[e.id];
      let distOf: Int32Array | null = null;
      if (dDiv || dPref) {
        const n = this.curHouse[e.id] ?? 0;
        const drawn = n > 1 ? this.drawnPlan(e, n, s) : undefined;
        if (drawn && drawn.units.n === u.n) distOf = unitDistricts(drawn.plan, u.n);
      }
      const prep = this.model.prepare(e, s);
      const atState = this.model.evaluate(prep, [...e.pos]);
      const shift = (pref?: Vec3) => {
        if (!pref || !pref.some((v) => v)) return undefined;
        const moved = this.model.evaluate(prep, e.pos.map((v, i) => Math.max(-3.5, Math.min(3.5, v + pref[i]))));
        return moved.map((v, j) => v - atState[j]);
      };
      for (let k = 0; k < u.n; k++) {
        let pts = divs?.[String(k)];
        let pref = prefs?.[String(k)];
        if (!pts && !pref) {
          const raw = u.county[k];
          const alt = raw <= -2 ? String(got.units.onMap?.county[k] ?? -2 - raw) : "";
          pts = cDiv?.[String(raw)] ?? (alt ? cDiv?.[alt] : undefined);
          pref = cPref?.[String(raw)] ?? (alt ? cPref?.[alt] : undefined);
        }
        if (!pts && !pref && distOf && distOf[k] >= 0) {
          const d = String(distOf[k]);
          pts = dDiv?.[d];
          pref = dPref?.[d];
        }
        if (!pts && !pref) continue;
        const pcts = divergeFromState(modelShares, s.parties, pts, shift(pref));
        for (let j = 0; j < P; j++) if (barredIn(s.parties[j], e.id, s)) pcts[j] = 0;
        const pt = pcts.reduce((a, b) => a + b, 0);
        for (let j = 0; j < P; j++) fit[k * P + j] = pt > 0 ? pcts[j] / pt : 0;
      }
    }
    const fitted = { s: fit, w: wt };
    // turnout follows each precinct's own last turnout, scaled to the place's population in
    // this scenario's decade
    let base = 0;
    for (let k = 0; k < u.n; k++) base += wt[k];
    const scale = base > 0 && e.pop > 0 ? (this.ballots(e, s) * tf) / base : 1;
    const votes = new Float64Array(u.n * P);
    const sums = new Array<number>(P).fill(0);
    // each precinct's own turnout and swing this round: drawn once per place, kept until Resimulate
    const noise = real && this.countRound === 0 ? new Float32Array(u.n * (P + 1)).fill(1) : this.precinctNoise(e.id, u.n, P);
    const w = new Float64Array(P);
    const rest = new Float64Array(P);
    // The first count is the election the settings describe: its precincts wander, but they add up to
    // the place's own figure (Florida in 2000 was 537 votes apart, less than the wandering). Resimulate
    // draws a night of its own, and may land on the other side.
    const even = new Float64Array(P).fill(1);
    if (this.countRound === 0) {
      const S0 = new Float64Array(P);
      const N0 = new Float64Array(P);
      for (let it = 0; it < 2; it++) {
        S0.fill(0);
        N0.fill(0);
        for (let k = 0; k < u.n; k++) {
          const at = k * (P + 1);
          let tot = 0;
          for (let j = 0; j < P; j++) tot += w[j] = fit[k * P + j] * noise[at + 1 + j] * even[j];
          if (tot <= 0) continue;
          const c = fitted.w[k];
          for (let j = 0; j < P; j++) {
            S0[j] += fit[k * P + j] * c;
            N0[j] += (w[j] / tot) * c * noise[at];
          }
        }
        const a = S0.reduce((x, y) => x + y, 0);
        const b = N0.reduce((x, y) => x + y, 0);
        for (let j = 0; j < P; j++) if (N0[j] > 0 && a > 0) even[j] *= S0[j] / a / (N0[j] / b);
      }
    }
    for (let k = 0; k < u.n; k++) {
      // its own turnout this time: its usual one, give or take a few per cent
      const cast = Math.max(0, Math.round(fitted.w[k] * scale * noise[k * (P + 1)]));
      if (cast <= 0) continue;
      // its own small swing on top of its lean
      let tot = 0;
      for (let j = 0; j < P; j++) {
        w[j] = fit[k * P + j] * noise[k * (P + 1) + 1 + j] * even[j];
        tot += w[j];
      }
      if (tot <= 0) continue;
      // whole votes, largest remainder
      let given = 0;
      for (let j = 0; j < P; j++) {
        const x = (cast * w[j]) / tot;
        const v = Math.floor(x);
        votes[k * P + j] = v;
        rest[j] = x - v;
        given += v;
      }
      for (let left = cast - given; left > 0; left--) {
        let bj = 0;
        for (let j = 1; j < P; j++) if (rest[j] > rest[bj]) bj = j;
        votes[k * P + bj]++;
        rest[bj] = -1;
      }
      for (let j = 0; j < P; j++) sums[j] += votes[k * P + j];
    }
    const all = sums.reduce((a, b) => a + b, 0);
    if (all <= 0) return null;
    const shares = sums.map((v) => (v / all) * 100);
    this.counts.set(ckey, { units: got.units, votes, P, shares, model: modelKey, counted: sums });
    return { shares, counted: sums };
  }

  /** which district each precinct is in and what each district's vote was, for a real House election */
  private racedDistricts(e: EntityDef, s: Settings, units: number, modelShares: number[]): { of: ArrayLike<number>; target: number[][] } | null {
    const raced = racedHouse(s);
    const seats = raced && delegations(raced.year)[e.id];
    if (!raced || !seats || (seats.numbered === 0 && seats.atLarge.length !== 1)) return null;
    const n = seats.numbered || 1;
    let of: ArrayLike<number> = new Int32Array(units);
    if (n > 1) {
      const drawn = this.drawnPlan(e, n, s);
      if (!drawn || drawn.units.n !== units) return null;
      of = unitDistricts(drawn.plan, units);
    }
    const target = Array.from({ length: n }, (_, k) => {
      const race = raceOf(raced.year, e.id, k, n);
      return ((race && moved(race, raced.year, e.id, s, modelShares)?.shares) || modelShares).map((v) => v / 100);
    });
    return { of, target };
  }

  private noiseCache = new Map<string, Float32Array>();
  /** the round the cached noise belongs to (another round's is never asked for again) */
  private noiseFor = "";
  /** per precinct: a turnout factor, then a swing factor per party ([unit * (P + 1) + …]) */
  private precinctNoise(id: string, n: number, P: number): Float32Array {
    const key = `${id}|${this.worldKey}|${this.countRound}|${n}|${P}`;
    const round = `${this.worldKey}|${this.countRound}|${P}`;
    if (this.noiseFor !== round) {
      this.noiseCache.clear();
      this.noiseFor = round;
    }
    const hit = this.noiseCache.get(key);
    if (hit) return hit;
    let rnd = hashSeed(key);
    const next = () => {
      // mulberry32
      rnd = (rnd + 0x6d2b79f5) | 0;
      let t = Math.imul(rnd ^ (rnd >>> 15), 1 | rnd);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const gauss = () => Math.sqrt(-2 * Math.log(next() + 1e-12)) * Math.cos(2 * Math.PI * next());
    const out = new Float32Array(n * (P + 1));
    for (let k = 0; k < n; k++) {
      // its turnout this time: its usual one, give or take a few per cent
      out[k * (P + 1)] = Math.exp(0.03 * gauss());
      // its own small swing on top of its lean
      for (let j = 0; j < P; j++) out[k * (P + 1) + 1 + j] = Math.exp(0.02 * gauss());
    }
    this.noiseCache.set(key, out);
    return out;
  }

  private leanCache = new WeakMap<Units, Map<string, Float32Array>>();
  /** per precinct: how much more Democratic than its county it voted last time, as a D/R odds factor */
  private precinctLean(u: Units, cty: Map<number, unknown>): Float32Array {
    let m = this.leanCache.get(u);
    if (!m) this.leanCache.set(u, (m = new Map()));
    const tag = cty.size ? "county" : "state";
    const hit = m.get(tag);
    if (hit) return hit;
    const cd = new Map<number, number>(), cr = new Map<number, number>();
    let stD = 0, stR = 0;
    for (let k = 0; k < u.n; k++) {
      cd.set(u.county[k], (cd.get(u.county[k]) ?? 0) + u.d[k]);
      cr.set(u.county[k], (cr.get(u.county[k]) ?? 0) + u.r[k]);
      stD += u.d[k];
      stR += u.r[k];
    }
    const logit = (x: number) => { const y = Math.min(0.995, Math.max(0.005, x)); return Math.log(y / (1 - y)); };
    const out = new Float32Array(u.n).fill(1);
    for (let k = 0; k < u.n; k++) {
      if (u.d[k] + u.r[k] <= 0) continue;
      const ad = cty.has(u.county[k]) ? cd.get(u.county[k])! : stD;
      const ar = cty.has(u.county[k]) ? cr.get(u.county[k])! : stR;
      if (ad + ar <= 0) continue;
      const shift = Math.max(-2.5, Math.min(2.5, logit(u.d[k] / (u.d[k] + u.r[k])) - logit(ad / (ad + ar))));
      out[k] = Math.exp(shift / 2);
    }
    m.set(tag, out);
    return out;
  }

  /**
   * Where every unit was given the place's one lean, split the vote by size.
   * People were shared out by area, so a small unit is a city and a large one is countryside.
   * Returns a D/R odds factor per unit, or null when the file already has a local result.
   */
  private urbanCache = new WeakMap<Units, Float32Array | null>();
  private urbanLean(u: Units): Float32Array | null {
    if (this.urbanCache.has(u)) return this.urbanCache.get(u) ?? null;
    const built = urbanFactor(u);
    this.urbanCache.set(u, built);
    return built;
  }

  /** the last count of a place, if it is the one these statewide shares came from */
  private countFor(e: EntityDef, u0: Units | null, stateShares: number[]) {
    const c = this.counts.get(this.countKey(e));
    if (!c || (u0 && c.units !== u0) || c.shares.length !== stateShares.length) return null;
    for (let j = 0; j < stateShares.length; j++) if (Math.abs(c.shares[j] - stateShares[j]) > 1e-9) return null;
    return c;
  }

  /** a district plan's results, added up from the precinct count */
  private districtsFromCount(plan: Plan, c: { votes: Float64Array; P: number }, ideo: Ideo, keep: boolean): DistrictResult[] {
    const P = c.P;
    const dv = new Float64Array(plan.n * P);
    for (let j = 0; j < plan.pDist.length; j++) {
      const k = plan.pUnit[j];
      const q = plan.pDist[j];
      const f = plan.pFrac[j];
      for (let p = 0; p < P; p++) dv[q * P + p] += c.votes[k * P + p] * f;
    }
    const out: DistrictResult[] = new Array(plan.n);
    for (let q = 0; q < plan.n; q++) {
      let tot = 0;
      for (let p = 0; p < P; p++) tot += dv[q * P + p];
      const sh = new Array<number>(P);
      let w = -1, top = -1, second = 0;
      for (let p = 0; p < P; p++) {
        const x = tot > 0 ? dv[q * P + p] / tot : 0;
        sh[p] = x;
        if (x > top) { second = Math.max(second, top); top = x; w = p; } else if (x > second) second = x;
      }
      const votes = new Array<number>(P);
      for (let p = 0; p < P; p++) votes[p] = Math.round(dv[q * P + p]);
      out[q] = { shares: keep ? sh : [], votes, winner: top > 0 ? w : -1, margin: top - second, pos: [ideo.pos[q * 3], ideo.pos[q * 3 + 1], ideo.pos[q * 3 + 2]] };
    }
    return out;
  }

  /**
   * District results for an expanded place whose plan is on collapsed regions:
   * each precinct's counted votes go to its region, then the plan splits regions
   * the same way it splits units.
   */
  private districtsFromRegions(plan: Plan, collapsed: Units, count: { votes: Float64Array; P: number }, raw: Units, ideo: Ideo, keep: boolean): DistrictResult[] | null {
    const map = regionOf.get(collapsed);
    if (!map) return null;
    const P = count.P;
    const votes = new Float64Array(collapsed.n * P);
    for (let k = 0; k < raw.n; k++) {
      const g = raw.county[k] <= -2 ? -2 - raw.county[k] : -1;
      if (g < 0 || g >= map.length) continue;
      const unit = map[g];
      if (unit < 0) continue;
      for (let p = 0; p < P; p++) votes[unit * P + p] += count.votes[k * P + p];
    }
    return this.districtsFromCount(plan, { votes, P }, ideo, keep);
  }
  /** the current run's House apportionment, for naming plan bundles */
  private curHouse: Record<string, number> = {};
  private ideoCache = new WeakMap<object, Map<string, Ideo>>();

  /**
   * Each area's ideology position and constants (areas = a plan's districts,
   * a state's counties or its precincts), fitted once per area set and
   * starting-point mode: placed on the D–R line by its own 2024 vote, shifted
   * on the cultural axis by population density (denser = more progressive),
   * with D/R constants fitted to reproduce its 2024 result.
   */
  private areaIdeology(key: object, e: EntityDef, baseline: Settings["baseline"], d: ArrayLike<number>, r: ArrayLike<number>, t: ArrayLike<number>, pop: ArrayLike<number>, area: ArrayLike<number>): Ideo {
    let byMode = this.ideoCache.get(key);
    if (!byMode) this.ideoCache.set(key, (byMode = new Map()));
    const mode = this.ideoMode(baseline);
    const hit = byMode.get(mode);
    if (hit) return hit;
    const n = d.length;
    const ok = new Uint8Array(n);
    const logDens: number[] = [];
    let sd = 0;
    let sr = 0;
    for (let q = 0; q < n; q++) {
      sd += d[q];
      sr += r[q];
      if (d[q] + r[q] > 0 && t[q] > 0) {
        ok[q] = 1;
        logDens.push(Math.log(Math.max(pop[q], 1) / Math.max(area[q], 1e-6)));
      }
    }
    const sorted = logDens.slice().sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)] ?? 0;
    const stateT = sd + sr > 0 ? sd / (sd + sr) : 0.5;
    const pos = new Float32Array(n * 3);
    const off = new Float32Array(n * 3);
    const w = new Float64Array(n);
    for (let q = 0; q < n; q++) {
      w[q] = ok[q] ? t[q] : Math.max(pop[q] * 0.45, 1);
      const ld = Math.log(Math.max(pop[q], 1) / Math.max(area[q], 1e-6));
      const cult = ok[q] ? Math.max(-1.2, Math.min(1.2, -0.25 * (ld - med))) : 0;
      const two = d[q] + r[q] > 0 ? d[q] / (d[q] + r[q]) : stateT;
      const p = this.model.districtPosition(e, two, cult);
      const tt = Math.max(t[q], 1);
      if (ok[q] && !this.model.abroad) off.set(this.model.districtOffsets(e, baseline, p, d[q] / tt, r[q] / tt), q * 3);
      pos.set(p, q * 3);
    }
    const out = { pos, off, w, ok };
    byMode.set(mode, out);
    return out;
  }

  private ideoMode = (baseline: Settings["baseline"]) => `${baseline}@${this.worldKey}${this.pastWaiting() ? "@early" : ""}`;

  /** A plan's districts, as areas (see areaIdeology). */
  districtIdeology(plan: Plan, u0: Units, e: EntityDef, baseline: Settings["baseline"]): Ideo {
    const cached = this.ideoCache.get(plan)?.get(this.ideoMode(baseline));
    if (cached) return cached;
    const u = this.unitsIn(u0);
    const n = plan.n;
    const d = new Float64Array(n);
    const r = new Float64Array(n);
    const t = new Float64Array(n);
    const pop = new Float64Array(n);
    const area = new Float64Array(n);
    for (let j = 0; j < plan.pDist.length; j++) {
      const k = plan.pUnit[j];
      const f = plan.pFrac[j];
      const q = plan.pDist[j];
      d[q] += u.d[k] * f;
      r[q] += u.r[k] * f;
      t[q] += u.t[k] * f;
      pop[q] += u.pop[k] * f;
      area[q] += u.area[k] * f;
    }
    const out = this.areaIdeology(plan, e, baseline, d, r, t, pop, area);
    this.addReal(out, e, baseline, u0, (q) => q, plan);
    return out;
  }

  // ── a country's real constituency results ──────────────────────────────────────
  private unitReals = new WeakMap<Units, Map<string, { s: Float64Array; w: Float64Array; raw: Float64Array }>>();
  /**
   * How each precinct of a place voted in the country's real election: its constituency's own result,
   * moved within the constituency by the precinct's politics, with the votes really cast there.
   * Null without a table for this place, or while the constituencies are loading.
   */
  private unitReal(e: EntityDef, u: Units, baseline: Settings["baseline"]): { s: Float64Array; w: Float64Array; raw: Float64Array } | null {
    const table = this.tpl && baseline !== "ideology" ? SEATS[this.tpl] : undefined;
    if (!table || !this.realDistricts?.nation) return null;
    const key = `${this.worldKey}|${e.id}`;
    let m = this.unitReals.get(u);
    if (!m) this.unitReals.set(u, (m = new Map()));
    const hit = m.get(key);
    if (hit) return hit;
    if (this.edited(e)) {
      // joined places: each precinct as in the place it's from
      const eu = this.editedUnits(e);
      if (!eu || eu.units !== u || eu.parts.some((p) => p.fine)) return null;
      const parts = eu.parts.map((p) => {
        const d = this.realState(p.state);
        return d ? this.unitReal(d, p.units, baseline) : null;
      });
      if (parts.some((p) => !p)) return null;
      const B = this.model.builtins.length;
      const out = { s: new Float64Array(u.n * B), w: new Float64Array(u.n), raw: new Float64Array(u.n) };
      // a constituency with land in two of the places counts its votes once, over all of it
      const seats = eu.parts.map((p) => this.realDistricts!.nation!(p.state));
      const inSeat = new Map<number, { parts: Set<number>; cast: number; raw: number }>();
      const shared = eu.parts.some((p) => p.state === "CW");
      const at = (f: { part: number; unit: number }) => (shared && seats[f.part] ? seats[f.part]![f.unit] : -1);
      eu.from.forEach((f, i) => {
        const p = parts[f.part]!;
        out.w[i] = p.w[f.unit];
        out.raw[i] = p.raw[f.unit];
        for (let j = 0; j < B; j++) out.s[i * B + j] = p.s[f.unit * B + j];
        const c = at(f);
        if (c < 0) return;
        const q = inSeat.get(c) ?? { parts: new Set<number>(), cast: 0, raw: 0 };
        q.parts.add(f.part);
        q.cast += out.w[i];
        q.raw += out.raw[i];
        inSeat.set(c, q);
      });
      eu.from.forEach((f, i) => {
        const q = inSeat.get(at(f));
        if (q && q.parts.size > 1 && q.raw > 0) out.w[i] = (out.raw[i] * q.cast) / q.parts.size / q.raw;
      });
      m.set(key, out);
      return out;
    }
    const seat = this.realDistricts.nation(e.id);
    if (!seat || seat.length !== u.n) return null;
    const rows = (this.tier === "local" && table.local ? table.local : table.votes);
    const list = rows[e.id] ?? rows[homeOf(e.id)?.toUpperCase() ?? (rows.DE ? "DE" : "EN")];
    if (!list) return null;
    const ps = this.model.builtins;
    const B = ps.length;
    const col = ps.map((p) => table.ids.indexOf(p.id));
    const ideo = this.areaIdeology(u, e, baseline, u.d, u.r, u.t, u.pop, u.area);
    const sh = new Float64Array(u.n * B);
    const w = new Float64Array(u.n);
    const inSeat = new Map<number, number[]>();
    for (let k = 0; k < u.n; k++) {
      const v = this.model.startAt(e, baseline, [ideo.pos[k * 3], ideo.pos[k * 3 + 1], ideo.pos[k * 3 + 2]]);
      for (let j = 0; j < B; j++) sh[k * B + j] = v[j];
      w[k] = ideo.w[k];
      const c = seat[k];
      const l = inSeat.get(c);
      if (l) l.push(k);
      else inSeat.set(c, [k]);
    }
    for (const [c, ks] of inSeat) {
      const row = list[c];
      if (!row) continue;
      const want = col.map((i) => Math.max(i < 0 ? 0 : row[i], 0) / 1000);
      const cast = row[row.length - 1];
      let W = 0;
      for (const k of ks) W += w[k];
      for (const k of ks) w[k] = W > 0 ? (w[k] * cast) / W : cast / ks.length;
      for (let it = 0; it < 40; it++) {
        // (ends on the parties' totals, so the constituency's result is exact)
        let worst = 0;
        for (let j = 0; j < B; j++) {
          let have = 0;
          for (const k of ks) have += sh[k * B + j] * w[k];
          const f = have > 0 ? (want[j] * cast) / have : 0;
          if (want[j] > 0) worst = Math.max(worst, Math.abs(f - 1));
          for (const k of ks) sh[k * B + j] *= f;
        }
        if (worst < 1e-3) break;
        for (const k of ks) {
          let t = 0;
          for (let j = 0; j < B; j++) t += sh[k * B + j];
          if (t > 0) for (let j = 0; j < B; j++) sh[k * B + j] /= t;
        }
      }
    }
    const out = { s: sh, w, raw: ideo.w.slice() };
    m.set(key, out);
    return out;
  }
  /** Give an area set its real results (districts of `plan`, or the precincts themselves). */
  private addReal(ideo: Ideo, e: EntityDef, baseline: Settings["baseline"], u: Units, _q: (k: number) => number, plan?: Plan) {
    if (ideo.real || !this.tpl) return;
    const own = this.unitReal(e, u, baseline);
    if (!own) return;
    const B = this.model.builtins.length;
    const n = ideo.w.length;
    let s = own.s;
    let w = own.w;
    if (plan) {
      s = new Float64Array(n * B);
      w = new Float64Array(n);
      for (let j = 0; j < plan.pDist.length; j++) {
        const k = plan.pUnit[j];
        const q = plan.pDist[j];
        const v = own.w[k] * plan.pFrac[j];
        w[q] += v;
        for (let i = 0; i < B; i++) s[q * B + i] += own.s[k * B + i] * v;
      }
      for (let q = 0; q < n; q++) if (w[q] > 0) for (let i = 0; i < B; i++) s[q * B + i] /= w[q];
    }
    const at = new Float64Array(n * B);
    for (let q = 0; q < n; q++) {
      const v = this.model.startAt(e, baseline, [ideo.pos[q * 3], ideo.pos[q * 3 + 1], ideo.pos[q * 3 + 2]]);
      for (let i = 0; i < B; i++) at[q * B + i] = v[i];
      ideo.ok[q] = 1;
    }
    ideo.w.set(w);
    ideo.real = { s, at };
  }

  /**
   * Vote shares (fractions, area-major: [area * P + party]) for areas inside
   * place e: each area votes by its own ideology position, then every party is
   * re-balanced so the areas add up to the place's current statewide shares.
   * A party's strength therefore follows where its kind of voter lives, not
   * where some other minor party happened to do well in 2024.
   */
  /** the scenario with every party's axes back at its default (a new party at the place's centre) */
  private frozenAxes(e: EntityDef, s: Settings): Settings {
    const parties = s.parties.map((p) => {
      const b = this.model.builtins.find((x) => x.id === p.id);
      return { ...p, pos: (b ? b.pos : e.pos) as Vec3, imp: b ? b.imp : p.imp };
    });
    return { ...s, parties, advanced: false };
  }

  private patternMemo = new WeakMap<Ideo, { key: string; sh: Float64Array }>();
  private fitAreas(e: EntityDef, ideo: Ideo, s: Settings, stateShares: number[], comps?: Float64Array | null): Float64Array {
    const n = ideo.w.length;
    const P = s.parties.length;
    // Advanced mode: where in the state each party is strong comes from the default parties' map
    // (axes held at the defaults; a new party sits at the state's centre), moved by each area's makeup
    const adv = !!s.advanced;
    const prep = adv ? this.model.prepare(e, this.frozenAxes(e, s), true) : this.model.prepare(e, s);
    const S = stateShares.map((v) => v / 100);
    // each area's pattern doesn't depend on the swings (tweaks), only its balancing below does:
    // keep it, so dragging a swing slider doesn't re-run the model for every area
    const memoKey = `${this.worldKey}|${JSON.stringify({ ...s, tweaks: {} })}|${comps ? 1 : 0}${ideo.real ? "R" : ""}`;
    const memo = this.patternMemo.get(ideo);
    let sh: Float64Array;
    if (memo && memo.key === memoKey) sh = memo.sh.slice();
    else {
    sh = new Float64Array(n * P);
    for (let q = 0; q < n; q++) {
      if (!ideo.ok[q]) {
        for (let j = 0; j < P; j++) sh[q * P + j] = S[j];
        continue;
      }
      const v = this.model.evaluate(prep, [ideo.pos[q * 3], ideo.pos[q * 3 + 1], ideo.pos[q * 3 + 2]], true, [ideo.off[q * 3], ideo.off[q * 3 + 1], ideo.off[q * 3 + 2]]);
      for (let j = 0; j < P; j++) sh[q * P + j] = v[j] / 100;
    }
    // a country's own election: each area's real result, moved as the model moves there
    if (ideo.real) {
      const B = this.model.builtins.length;
      this.model.builtins.forEach((b, i) => {
        const j = s.parties.findIndex((p) => p.id === b.id);
        if (j < 0) return;
        for (let q = 0; q < n; q++) sh[q * P + j] *= ideo.real!.s[q * B + i] / Math.max(ideo.real!.at[q * B + i], 1e-9);
      });
    }
    // Advanced mode: each area moves by its own makeup against the state's (the fitting below keeps the state total)
    const stComp = comps && adv ? stateComposition(e.id, this.decade) : null;
    if (comps && stComp) {
      const slate = slateKey(this.decade, s.year);
      const deltas = advancedDeltas(s, this.model.builtins, slate, this.model.era(this.decade, slate).scale);
      const base = placeShift(stComp, deltas, P);
      for (let q = 0; q < n; q++) {
        if (!ideo.ok[q]) continue;
        const own = placeShift(comps.subarray(q * NCAT, q * NCAT + NCAT), deltas, P);
        for (let j = 0; j < P; j++) sh[q * P + j] *= Math.exp(own[j] - base[j]);
      }
    }
    this.patternMemo.set(ideo, { key: memoKey, sh: sh.slice() });
    }
    // proportional fitting: keep each area's pattern, match the statewide shares
    let W = 0;
    for (let q = 0; q < n; q++) W += Math.max(ideo.w[q], 1);
    for (let it = 0; it < 6; it++) {
      for (let j = 0; j < P; j++) {
        let avg = 0;
        for (let q = 0; q < n; q++) avg += sh[q * P + j] * Math.max(ideo.w[q], 1);
        avg /= W;
        const f = avg > 1e-12 ? S[j] / avg : 0;
        for (let q = 0; q < n; q++) sh[q * P + j] *= f;
      }
      for (let q = 0; q < n; q++) {
        let tot = 0;
        for (let j = 0; j < P; j++) tot += sh[q * P + j];
        if (tot > 0) for (let j = 0; j < P; j++) sh[q * P + j] /= tot;
      }
    }
    return sh;
  }

  /** District results from each district's own ideology, re-balanced to the state's current totals. */
  private districtsByIdeology(e: EntityDef, ideo: Ideo, s: Settings, stateShares: number[], keep: boolean, comps?: Float64Array | null): DistrictResult[] {
    const n = ideo.w.length;
    const P = s.parties.length;
    const sh = this.fitAreas(e, ideo, s, stateShares, comps);
    const out: DistrictResult[] = new Array(n);
    for (let q = 0; q < n; q++) {
      let w = -1;
      let top = -1;
      let second = 0;
      for (let j = 0; j < P; j++) {
        const x = sh[q * P + j];
        if (x > top) {
          second = Math.max(second, top);
          top = x;
          w = j;
        } else if (x > second) second = x;
      }
      out[q] = { shares: keep ? Array.from(sh.subarray(q * P, q * P + P)) : [], winner: top > 0 ? w : -1, margin: top - second, pos: [ideo.pos[q * 3], ideo.pos[q * 3 + 1], ideo.pos[q * 3 + 2]] };
    }
    return out;
  }

  /** Current-scenario shares (fractions) for each county of place e, by ideology (see fitAreas). */
  countyShares(e: EntityDef, s: Settings, stateShares: number[], geo: GeoData | null = this.geo): Map<number, { s: number[]; w: number; ballots?: number }> {
    const out = new Map<number, { s: number[]; w: number; ballots?: number }>();
    const ids = this.edited(e) && geo === this.geo ? [...(this.bcur!.map.counties.get(e.id) ?? []), ...(this.bcur!.map.partial.get(e.id) ?? [])] : e.fips && geo ? geo.byState.get(e.fips) : undefined;
    if (!geo || !ids?.length) return out;
    this.use(s);
    const cs = ids.map((ci) => geo.counties[ci]);
    if (s.primary) return this.primaryCounties(e, s, ids, cs, stateShares);
    const past = this.pastVotes();
    const v = (c: (typeof cs)[number]) => past?.get(c.fips) ?? [c.d, c.r, c.t];
    const ideo = this.areaIdeology(
      past ? this.keyFor(ids, past) : ids,
      e,
      s.baseline,
      cs.map((c) => v(c)[0]),
      cs.map((c) => v(c)[1]),
      cs.map((c) => v(c)[2]),
      cs.map((c) => c.pop),
      cs.map((c) => c.area),
    );
    const P = s.parties.length;
    // after a count: each county is the sum of its precincts
    const c = this.countFor(e, null, stateShares);
    if (c && geo === this.geo) {
      const u = this.unitsIn(c.units);
      const sums = new Map<number, Float64Array>();
      for (let k = 0; k < u.n; k++) {
        const ci = u.county[k];
        let v = sums.get(ci);
        if (!v) sums.set(ci, (v = new Float64Array(P)));
        for (let j = 0; j < P; j++) v[j] += c.votes[k * P + j];
      }
      let complete = true;
      for (const ci of ids) if (!sums.has(ci)) complete = false;
      if (complete) {
        for (const ci of ids) {
          const v = sums.get(ci)!;
          const tot = v.reduce((a, b) => a + b, 0);
          out.set(ci, { s: Array.from(v, (x) => (tot > 0 ? x / tot : 0)), w: tot, ballots: tot });
        }
        return out;
      }
    }
    const sh = this.fitAreas(e, ideo, s, stateShares, s.advanced ? this.countyComps(ids, geo) : null);
    ids.forEach((ci, q) => {
      let row = Array.from(sh.subarray(q * P, q * P + P), (x) => x * 100);
      const pts = s.countyDiv?.[e.id]?.[String(ci)];
      const pref = s.countyPref?.[e.id]?.[String(ci)];
      if (pts || pref) {
        let delta: number[] | undefined;
        if (pref?.some((v) => v)) {
          const prep = this.model.prepare(e, s);
          const at = this.model.evaluate(prep, [...e.pos]);
          const moved = this.model.evaluate(prep, e.pos.map((v, k) => Math.max(-3.5, Math.min(3.5, v + pref[k]))));
          delta = moved.map((v, j) => v - at[j]);
        }
        row = divergeFromState(stateShares, s.parties, pts, delta);
      }
      out.set(ci, { s: row.map((x) => x / 100), w: ideo.w[q] });
    });
    return out;
  }

  /** a primary's counties: each one's own party voters (by who lives there), brought to add up to the state */
  private primaryCounties(e: EntityDef, s: Settings, ids: number[], cs: GeoData["counties"], stateShares: number[]) {
    const side = primaryParty(s);
    const w = cs.map((c) => (side === "D" ? c.d : c.r) || c.pop * 0.1);
    const S = stateShares.map((v) => v / 100);
    const P = s.parties.length;
    const fit = cs.map((c) => primaryShares(s, e.id, countyComposition(c.fips, this.decade)).map((v) => v / 100));
    const total = w.reduce((a, b) => a + b, 0) || 1;
    for (let it = 0; it < 4; it++) {
      for (let j = 0; j < P; j++) {
        const avg = fit.reduce((a, row, q) => a + row[j] * w[q], 0) / total;
        const f = avg > 1e-12 ? S[j] / avg : 0;
        for (const row of fit) row[j] *= f;
      }
      for (const row of fit) {
        const t = row.reduce((a, b) => a + b, 0);
        if (t > 0) for (let j = 0; j < P; j++) row[j] /= t;
      }
    }
    return new Map<number, { s: number[]; w: number; ballots?: number }>(ids.map((ci, q) => {
      const pts = s.countyDiv?.[e.id]?.[String(ci)];
      return [ci, { s: pts ? divergeFromState(stateShares, s.parties, pts, undefined).map((v) => v / 100) : fit[q], w: w[q] }];
    }));
  }

  // ── Advanced mode: who makes up each area's vote, from its counties ──────────────
  private compCache = new WeakMap<object, Map<string, Float64Array>>();
  private cachedComps(key: object, build: () => Float64Array): Float64Array {
    let m = this.compCache.get(key);
    if (!m) this.compCache.set(key, (m = new Map()));
    let v = m.get(this.decade);
    if (!v) m.set(this.decade, (v = build()));
    return v;
  }
  /** a county's makeup in the current decade (its state's, or the national middle, when it has no census profile) */
  private compOfCounty(ci: number, geo: GeoData | null = this.geo): Float64Array | null {
    const c = geo?.counties[ci];
    return c ? countyComposition(c.fips, this.decade) : null;
  }
  /** each county's makeup, [county * NCAT + category] */
  countyComps(ids: number[], geo: GeoData | null = this.geo): Float64Array {
    return this.cachedComps(ids, () => {
      const out = new Float64Array(ids.length * NCAT);
      ids.forEach((ci, q) => {
        const c = this.compOfCounty(ci, geo);
        if (c) out.set(c, q * NCAT);
      });
      return out;
    });
  }
  /** each precinct's makeup: its county's */
  unitComps(u: Units): Float64Array {
    return this.cachedComps(u, () => {
      const out = new Float64Array(u.n * NCAT);
      for (let i = 0; i < u.n; i++) {
        const c = this.compOfCounty(u.county[i]);
        if (c) out.set(c, i * NCAT);
      }
      return out;
    });
  }
  /** each district's makeup: its precincts' counties, by population */
  planComps(plan: Plan, u: Units): Float64Array {
    return this.cachedComps(plan, () => {
      const out = new Float64Array(plan.n * NCAT);
      const w = new Float64Array(plan.n);
      for (let j = 0; j < plan.pDist.length; j++) {
        const k = plan.pUnit[j];
        const q = plan.pDist[j];
        const c = this.compOfCounty(u.county[k]);
        if (!c) continue;
        const f = plan.pFrac[j] * Math.max(u.pop[k], 1);
        w[q] += f;
        for (let x = 0; x < NCAT; x++) out[q * NCAT + x] += c[x] * f;
      }
      for (let q = 0; q < plan.n; q++) if (w[q] > 0) for (let x = 0; x < NCAT; x++) out[q * NCAT + x] /= w[q];
      return out;
    });
  }

  /** Current-scenario shares (fractions, [unit * P + party]) for each precinct of place e, by ideology. */
  unitShares(e: EntityDef, u0: Units, s: Settings, stateShares: number[]): { s: Float64Array; w: Float64Array; counted: boolean } {
    this.use(s);
    const u = this.unitsIn(u0);
    const ideo = this.areaIdeology(u, e, s.baseline, u.d, u.r, u.t, u.pop, u.area);
    this.addReal(ideo, e, s.baseline, u0, (q) => q);
    // after a count: each precinct's own counted result
    const c = this.countFor(e, u0, stateShares);
    if (c) {
      const P = c.P;
      const sh = new Float64Array(u.n * P);
      const wt = new Float64Array(u.n);
      for (let k = 0; k < u.n; k++) {
        let tot = 0;
        for (let j = 0; j < P; j++) tot += c.votes[k * P + j];
        wt[k] = tot;
        for (let j = 0; j < P; j++) sh[k * P + j] = tot > 0 ? c.votes[k * P + j] / tot : stateShares[j] / 100;
      }
      return { s: sh, w: wt, counted: true };
    }
    return { s: this.fitAreas(e, ideo, s, stateShares, s.advanced ? this.unitComps(u0) : null), w: ideo.w, counted: false };
  }

  constructor(entities: EntityDef[], builtins: PartyDef[]) {
    this.builtins = builtins;
    const w = this.makeWorld(entities, null, builtins);
    this.worlds.set(this.worldKey, w);
    this.entities = w.entities;
    this.model = w.model;
    this.seatsAt435 = w.seatsAt435;
  }

  private makeWorld(entities: EntityDef[], seats: Record<string, number> | null, builtins: PartyDef[], opt: ModelOptions = {}): World {
    const model = new VoteModel(entities, builtins, opt);
    const usPops = Object.fromEntries(entities.filter((e) => e.kind === "state").map((e) => [e.id, e.pop]));
    const seatsAt435 = seats ? { ...seats } : huntingtonHill(usPops, 435);
    const usTotal = entities.reduce((a, e) => (e.kind === "state" ? a + e.pop : a), 0);
    const perSeat = usTotal / 435;
    for (const e of entities) if (e.kind === "expanded") seatsAt435[e.id] = Math.max(1, Math.round(e.pop / perSeat));
    return { entities, model, seatsAt435 };
  }

  /** switch to the decade (and starting year) these settings are set in; each world is built once */
  use(s: Settings, tier?: Tier) {
    const d = decadeOf(s.decade).id;
    const y = s.year !== undefined && START_YEARS.includes(s.year) ? s.year : DECADES[d].year;
    const slate = slateKey(d, s.year);
    // a country's slate votes from that country's own election: by lists, or by the vote for local candidates
    const tpl = this.slateOf(s);
    this.tpl = tpl;
    this.tier = tier ?? (tpl && ABROAD[tpl].local && !listSystem(s) ? "local" : "list");
    const key = tpl ? `${d}@${y}@tpl:${tpl}:${this.tier}` : `${d}@${y}@${slate}`;
    if (key === this.worldKey) return;
    let w = this.worlds.get(key);
    if (!w && tpl) {
      w = this.abroadWorld(tpl, this.tier, entitiesFor(d, y), decadeSeats(d));
      this.worlds.set(key, w);
    }
    if (!w) {
      // the 2020s from 2024 with today's parties is the world built at start-up
      w = this.makeWorld(entitiesFor(d, y), decadeSeats(d), slate === "2024" ? this.builtins : eraParties(d, s.year));
      this.worlds.set(key, w);
    }
    this.entities = w.entities;
    this.model = w.model;
    this.seatsAt435 = w.seatsAt435;
    this.decade = d;
    this.year = y;
    this.worldKey = key;
  }

  /** the country template in use, when its parties are the ones on the ballot */
  private tpl: string | null = null;
  private tier: Tier = "list";
  private slateOf(s: Settings): string | null {
    const id = s.template;
    if (!id || !ABROAD[id]) return null;
    const t = TEMPLATES.find((x) => x.id === id);
    return t && s.parties.some((p) => t.parties.some((q) => q.id === p.id)) ? id : null;
  }
  private abroadWorld(id: string, tier: Tier, entities: EntityDef[], seats: Record<string, number> | null): World {
    const t = TEMPLATES.find((x) => x.id === id)!;
    const real = ABROAD[id];
    const vote = tier === "local" && real.local ? real.local : real;
    const home = new Set(entities.filter((e) => e.kind === "expanded" && isoOf(e.id) === t.iso).map((e) => e.id));
    const pop = entities.reduce((a, e) => a + (home.has(e.id) ? e.pop : 0), 0);
    const mine = entities.map((e) => {
      if (!home.has(e.id)) return e;
      const { v, ...sh } = vote.places?.[e.id] ?? { v: Math.round((vote.votes * e.pop) / Math.max(1, pop)) };
      return { ...e, votes: v, ...(vote.places?.[e.id] ? { real: sh } : home.size === 1 ? { real: vote.national } : {}) };
    });
    const w = this.makeWorld(mine, seats, t.parties, { left: t.heirs.D, right: t.heirs.R, abroad: { home, national: vote.national, held: tier === "local" ? { system: "fptp", threshold: 0 } : { system: t.sys?.system ?? real.home, threshold: t.sys?.threshold ?? real.threshold, ballot: t.sys?.ballot } } });
    w.model.splitVote = !!real.local;
    return w;
  }
  /** Votes cast in a place: its own in the starting election, or its people at a usual turnout. */
  private ballots(e: EntityDef, s: Settings): number {
    if (s.primary) return primaryBallots(s, e.id, e.pop);
    // a midterm draws a smaller electorate than a presidential year: count the one that voted
    if (!this.edited(e)) return (s.year !== undefined ? houseBallots(s.year, e.id) : null) ?? ballotsCast(e);
    let v = 0;
    let p = 0;
    for (const id of this.donorsOf(e.id)) {
      const d = this.realState(id);
      if (!d) continue;
      v += ballotsCast(d);
      p += d.pop;
    }
    return e.pop * (p > 0 ? v / p : TURNOUT);
  }

  /** the year the current world starts from, when its county votes differ from the 2024 map's */
  private pastYear(): number | null {
    return this.year === 2024 ? null : this.year;
  }
  /** the current decade's county votes (undefined: 2024's, or still loading) */
  private pastVotes(): Map<string, [number, number, number]> | undefined {
    const y = this.pastYear();
    return y === null ? undefined : this.history?.county(y);
  }
  /** this election's own county votes are still on their way (areas go by 2024's until then) */
  private pastWaiting(): boolean {
    const y = this.pastYear();
    return y !== null && !this.pastVotes() && !!this.history?.loading?.(y);
  }
  private keys = new WeakMap<object, WeakMap<object, object>>();
  /** a cache key for an area set under one year's votes */
  private keyFor(base: object, votes: object): object {
    let m = this.keys.get(base);
    if (!m) this.keys.set(base, (m = new WeakMap()));
    let k = m.get(votes);
    if (!k) m.set(votes, (k = {}));
    return k;
  }
  private derived = new WeakMap<Units, WeakMap<object, Units>>();
  /**
   * A place's units with the current election's votes: each county's votes that year, shared among its
   * units. How they are shared follows 2024's precincts as far as those still say something about the
   * year (PATTERN: all of it in 2020, some of it in 2000), and population for the rest: today's
   * neighbourhoods say nothing about 1932.
   */
  unitsIn(u: Units): Units {
    const past = this.pastVotes();
    if (!past || !this.geo || u.regions) return u;
    let m = this.derived.get(u);
    if (!m) this.derived.set(u, (m = new WeakMap()));
    const hit = m.get(past);
    if (hit) return hit;
    const out = pastUnits(this.geo, u, past, this.year, this.history?.lean?.(this.year, u.state));
    m.set(past, out);
    return out;
  }

  // ── edited borders (see borders.ts) ─────────────────────────────────────────────
  /** the edit in force: its county map and the states in play under it */
  private bcur: BordersNow | null = null;
  /** each edit's moves written out (its identity), once per edit */
  private landJson = new WeakMap<Borders, string>();
  /** joined units by edit (its landKey), then place; the last few edits are kept (undo) */
  private bUnits = new Map<string, Map<string, JoinedUnits>>();
  private bPlans = new Map<string, { plan: Plan; units: Units }>();

  /** The edit for these settings (null: the real map, or the county map isn't loaded yet). */
  private bordersFor(s: Settings): BordersNow | null {
    // 3.6: the UK template joins each country into one place (engine/govMap.ts), unless the map was edited by hand
    const sb = this.effectiveBorders(s);
    if (!sb || !hasLandEdits(sb) || !this.geo) {
      this.bcur = null;
      return null;
    }
    const land = { moves: sb.moves, added: sb.added, removed: sb.removed, pmoves: sb.pmoves, xmoves: sb.xmoves };
    // single moved precincts need their home state's units; expanded splits need admin counties. Rebuilt once they load.
    const homes = Object.keys(land.pmoves ?? {}).map((k) => k.split(":")[0]);
    const unitsOf = (id: string) => this.plans?.get(id, 1, false, null)?.units;
    const xOf = (id: string, whole: boolean) => this.plans?.xland?.(id, whole);
    // each place's moves: whole (its totals do), or some of its admin counties (their file is needed)
    const xids = new Map<string, boolean>();
    for (const k of Object.keys(land.xmoves ?? {})) {
      const at = k.indexOf(":");
      const id = k.slice(0, at);
      xids.set(id, xids.get(id) !== false && k.slice(at + 1) === "*");
    }
    for (const id of land.removed) if (!xids.has(id) && this.realState(id)?.kind === "expanded") xids.set(id, true);
    const loaded = [...new Set(homes)].filter((h) => !!unitsOf(h)).sort().join(",");
    const xloaded = [...xids].filter(([id, whole]) => !!xOf(id, whole)).map(([id]) => id).sort().join(",");
    let json = this.landJson.get(sb);
    if (json === undefined) this.landJson.set(sb, (json = JSON.stringify(land)));
    const gov = sb !== s.borders;
    const key = `${this.worldKey}|${json}|${loaded}|${xloaded}|${gov ? "gov" : ""}`;
    if (this.bcur?.key === key) return this.bcur;
    // what the units and districts depend on: not on the admin files, which arrive a few at a time
    // (each would start the district map over)
    const landKey = `${this.worldKey}|${json}|${loaded}||${gov ? "gov" : ""}`;
    const real = this.entities.filter((e) => e.kind !== "expanded");
    const map = borderMap(this.geo, real, land);
    let list = editedEntities(this.entities, this.geo, map, land, unitsOf, xOf);
    if (sb !== s.borders && sb.renamed) list = list.map((e) => (sb.renamed![e.id]?.name ? { ...e, name: sb.renamed![e.id].name! } : e));
    this.bcur = { key, landKey, gov, map, list, byId: new Map(list.map((e) => [e.id, e])), land };
    return this.bcur;
  }

  /** True for a state the edit rebuilt (its land differs from the real map's). */
  private edited(e: EntityDef): boolean {
    return !!this.bcur && this.bcur.byId.get(e.id) === e && this.bcur.map.changed.has(e.id);
  }

  /** Where a place's count is kept: a real state whose land was edited keeps its own count apart. */
  private countKey(e: EntityDef): string {
    return this.bcur && this.bcur.map.changed.has(e.id) && this.bcur.byId.get(e.id) !== e ? `@${e.id}` : e.id;
  }

  /** The real state (as the world defines it) with this id. */
  private realState(id: string): EntityDef | undefined {
    return this.entities.find((x) => x.id === id);
  }

  /** The statewide vote before counting: an edited state's is its donors', weighted by the people it took. */
  private modelShares(e: EntityDef, s: Settings): number[] {
    if (!this.edited(e) || !this.geo) return this.model.shares(e, s);
    const list = this.bcur!.map.counties.get(e.id) ?? [];
    const take = new Map<string, number>();
    for (const ci of list) {
      const c = this.geo.counties[ci];
      take.set(c.state, (take.get(c.state) ?? 0) + c.pop);
    }
    const P = s.parties.length;
    const out = new Array<number>(P).fill(0);
    const rate = (d: EntityDef) => (d.pop > 0 ? ballotsCast(d) / d.pop : TURNOUT);
    let w = 0;
    for (const [fips, people] of take) {
      const donor = this.entities.find((x) => x.fips === fips);
      if (!donor) continue;
      const sh = this.model.shares(donor, s);
      const cast = people * rate(donor);
      for (let j = 0; j < P; j++) out[j] += sh[j] * cast;
      w += cast;
    }
    const xw = this.bcur!.map.xweight.get(e.id);
    if (xw) {
      if (xw.own > 0) {
        const base = this.realState(e.id) ?? e;
        const sh = this.model.shares(base, s);
        const cast = xw.own * rate(base);
        for (let j = 0; j < P; j++) out[j] += sh[j] * cast;
        w += cast;
      }
      for (const [donorId, people] of xw.take) {
        const donor = this.realState(donorId);
        if (!donor || !(people > 0)) continue;
        const sh = this.model.shares(donor, s);
        const cast = people * rate(donor);
        for (let j = 0; j < P; j++) out[j] += sh[j] * cast;
        w += cast;
      }
    }
    return w > 0 ? out.map((v) => v / w) : this.model.shares(e, s);
  }

  /** The places an edited state's land comes from, its own first (so its own units keep their numbers when they're joined). */
  private donorsOf(id: string): string[] {
    const { map, land } = this.bcur!;
    const byId = new Map(this.entities.map((x) => [x.id, x]));
    // US states by their counties and moved precincts; expanded places (whole, by admin county, or by
    // admin precinct) through their own moves
    const donors = new Set(map.donors.get(id) ?? []);
    if (byId.get(id)?.kind === "expanded") donors.add(id);
    for (const [k, to] of Object.entries(land.xmoves ?? {})) {
      if (to !== id) continue;
      const from = k.slice(0, k.indexOf(":"));
      if (byId.get(from)?.kind === "expanded") donors.add(from);
    }
    // (a new state is listed as its own donor when all its land is expanded; it has no units of its own)
    return [...donors].filter((d) => byId.has(d)).sort((x, y) => (x === id ? -1 : y === id ? 1 : x < y ? -1 : 1));
  }

  /** The places an edited state is joined from, and whether a government template joined them (null: not edited). */
  joinedFrom(id: string, s: Settings): { places: string[]; gov: boolean } | null {
    this.use(s);
    const b = this.bordersFor(s);
    const e = b?.byId.get(id);
    return b && e && this.edited(e) ? { places: this.donorsOf(id), gov: b.gov } : null;
  }

  /** An edited state's voting units: its donors' units in its counties. Null while a donor's are loading. */
  private editedUnits(e: EntityDef): JoinedUnits | null {
    if (!this.bcur || !this.geo || !this.plans) return null;
    const hit = this.bUnits.get(this.bcur.landKey)?.get(e.id);
    if (hit) return hit;
    const order = this.donorsOf(e.id);
    const got = new Map<string, Units>();
    const cut = new Set<string>();
    for (const k of Object.keys(this.bcur.land.xmoves ?? {})) if (!k.endsWith(":*")) cut.add(k.slice(0, k.indexOf(":")));
    let missing = false;
    for (const d of order) {
      const g = this.plans.get(d, 1, false, null);
      // ask for all that's missing at once, not one per run (a place cut up by the map's own counties needs
      // its map file too, to say which unit is in which)
      if (!g || (cut.has(d) && this.plans.xland && !this.plans.xland(d))) missing = true;
      else got.set(d, g.units);
    }
    if (missing || this.over()) return null;
    const made = this.timed(() => this.joinUnits(e, order, got));
    if (!made) return null;
    let mine = this.bUnits.get(this.bcur.landKey);
    if (!mine) {
      if (this.bUnits.size >= 5) this.bUnits.delete(this.bUnits.keys().next().value!);
      this.bUnits.set(this.bcur.landKey, (mine = new Map()));
    }
    mine.set(e.id, made);
    return made;
  }

  private joinUnits(e: EntityDef, order: string[], got: Map<string, Units>): JoinedUnits | null {
    const geo = this.geo!;
    const { map, land, gov } = this.bcur!;
    // a government template moves whole places: the biggest joined maps are drawn from counties and regions
    const coarse = gov && !map.pmoves.size && order.reduce((a, d) => a + got.get(d)!.n, 0) > JOIN_COARSE;
    const parts: UnitPart[] = [];
    for (const d of order) {
      const fine = got.get(d)!;
      const def = this.entities.find((x) => x.id === d);
      const x = def?.kind === "expanded";
      const units = !coarse ? fine : x ? this.regionUnits(fine) : def?.fips && geo.byState.has(def.fips) ? this.stateCounties(def.fips) : fine;
      const keep: number[] = [];
      for (let k = 0; k < units.n; k++) {
        const c = units.county[k];
        const own = x ? expandedOwner(land, d, coarse || c > -2 ? "*" : (units.onMap?.county[k] ?? -2 - c), units.onMap?.precinct[k] ?? k) : unitOwner(map, d, k, c);
        if (own === e.id) keep.push(k);
      }
      if (keep.length) parts.push({ state: d, units, keep, ...(units !== fine ? { fine } : {}) });
    }
    if (!parts.length) return null;
    return { ...mergeUnits(geo, e.id, parts), parts };
  }

  /** For a place the UK template joined (England with Cornwall), each unit's real constituency (null: not that case). */
  private ukRealAssign(eu: JoinedUnits, n: number, s: Settings): Int32Array | null {
    if (n < 2 || !this.ukReal(s) || !this.realDistricts?.nation) return null;
    const out = new Int32Array(eu.units.n);
    const local = new Map<number, number>();
    for (let i = 0; i < eu.units.n; i++) {
      const f = eu.from[i];
      const a = this.realDistricts.nation(eu.parts[f.part].state);
      if (!a || f.unit >= a.length) return null;
      const g = a[f.unit];
      out[i] = local.get(g) ?? local.set(g, local.size).get(g)!;
    }
    return local.size === n ? out : null;
  }

  /** A district map for an edited state, drawn here (fair, compact, county lines kept where it can). */
  private editedPlan(e: EntityDef, n: number, s?: Settings): { plan: Plan; units: Units } | null {
    const eu = this.editedUnits(e);
    if (!eu || !this.geo) return null;
    const real = s ? this.ukRealAssign(eu, n, s) : null;
    const key = `${real ? "U" : "B"}${hashSeed(this.bcur!.landKey) >>> 0}|${e.id}|${n}`;
    const hit = this.bPlans.get(key);
    if (hit && hit.units === eu.units) return hit;
    const once = eu.units.n > CUT_ONCE || eu.parts.some((p) => p.fine);
    const draw = (): Generator<void, Plan> => planSteps(this.geo!, eu.units, n, 0, 0, key, once ? 1 : 2, once);
    if (!real && n > 1 && this.later && slowToDraw(eu.units.n, n)) {
      this.drawLater(key, eu.units, draw, (got) => this.keepPlan(key, got));
      return null;
    }
    let plan: Plan;
    if (real) {
      // the UK template: Britain's real constituencies
      plan = wholePlan(eu.units, key);
      plan.n = n;
      plan.district.set(real);
      plan.pDist.set(real);
      plan.dPop = new Float64Array(n);
      for (let i = 0; i < eu.units.n; i++) plan.dPop[real[i]] += eu.units.pop[i];
      plan.stats = { maps: 1, maxDev: 0, countiesSplit: 0, cutEdges: 0, real: "uk" };
    } else if (n <= 1) plan = wholePlan(eu.units, key);
    else if (this.over()) return null;
    else plan = this.timed(() => finishSteps(draw()));
    const out = { plan, units: eu.units };
    this.keepPlan(key, out);
    return out;
  }
  /** Have a slow map drawn between frames; the run is pending until it's in. */
  private drawLater(key: string, units: Units, draw: () => Generator<void, Plan>, keep: PlanJob["keep"]) {
    let job = this.jobs.get(key);
    if (!job || job.units !== units) {
      job = { key, units, steps: draw(), keep, seen: this.runNo };
      this.jobs.set(key, job);
      this.later!(job);
    }
    job.seen = this.runNo;
  }
  private keepPlan(key: string, got: { plan: Plan; units: Units }) {
    // room for a few edits' maps; one edit can hold hundreds (every country of the world joined up)
    if (this.bPlans.size > 1200) this.bPlans.clear();
    this.bPlans.set(key, got);
  }

  /** Whether a background map is still wanted (asked for in the last run or two: another edit or size may have replaced it). */
  wanted(job: PlanJob): boolean {
    if (this.jobs.get(job.key) !== job) return false;
    if (this.runNo - job.seen <= 1) return true;
    this.jobs.delete(job.key);
    return false;
  }
  /** A background map is drawn: the next run uses it. */
  finish(job: PlanJob, plan: Plan) {
    if (this.jobs.get(job.key) !== job) return;
    this.jobs.delete(job.key);
    job.keep({ plan, units: job.units });
  }

  private hPlans = new Map<string, { plan: Plan; units: Units }>();
  /** County units for the temporary expanded-mode maps, built once per state. */
  private countyCache = new Map<string, Units>();
  /** Region units collapsed from an expanded place's precincts, once per units object. */
  private regionCache = new WeakMap<Units, Units>();
  /** a US state's counties as units */
  private stateCounties(fips: string): Units {
    let u = this.countyCache.get(fips);
    if (!u) this.countyCache.set(fips, (u = countyUnits(this.geo!, fips)));
    return u;
  }
  /** an expanded place's regions as units */
  private regionUnits(raw: Units): Units {
    let u = this.regionCache.get(raw);
    if (!u) this.regionCache.set(raw, (u = collapseRegions(raw)));
    return u;
  }
  /** Fair maps from the borders editor's automatic draw, keyed by place and seat count. */
  private autoPlans = new Map<string, { plan: Plan; units: Units }>();

  /**
   * Temporary: while Expanded mode's premade district files and precinct shapes don't load,
   * draw every place with the borders editor's automatic map (a fair spanning-tree plan).
   * US states use their counties, which are already in memory. Expanded places use their
   * regions once those units have loaded, not the precinct shape files.
   */
  private automaticPlan(e: EntityDef, n: number): { plan: Plan; units: Units } | null {
    if (!this.geo || n < 1 || n > 2000) return null;
    let units: Units | undefined;
    if (e.kind === "state" && e.fips && this.geo.byState.has(e.fips)) units = this.stateCounties(e.fips);
    else if (e.kind === "expanded") {
      const raw = this.plans?.loaded?.(e.id);
      if (!raw) return null;
      units = this.regionUnits(raw);
    }
    // one seat is the whole place; more seats than pieces can't be cut
    if (!units || units.n < 1 || (n > 1 && (units.n < 2 || n > units.n))) return null;
    const key = `auto|${e.id}|${n}|${units.n}`;
    const hit = this.autoPlans.get(key);
    if (hit && hit.units === units) return hit;
    const keep = (got: { plan: Plan; units: Units }) => {
      // (the whole world is 800 places: a smaller limit had each run drawing them all again)
      if (this.autoPlans.size > 4000) this.autoPlans.clear();
      this.autoPlans.set(key, got);
      return got;
    };
    // one candidate on a huge graph (a world run must not redraw every place several times);
    // a few candidates otherwise, or the single spanning tree is a random snake
    const maps = slowToDraw(units.n, n) ? 1 : undefined;
    if (n > 1 && this.later && slowToDraw(units.n, n)) {
      this.drawLater(key, units, () => planSteps(this.geo!, units, n, 0, 0, key, maps), keep);
      return null;
    }
    try {
      if (n > 1 && this.over()) return null;
      return keep({ plan: n <= 1 ? wholePlan(units, key) : this.timed(() => buildPlan(this.geo!, units, n, 0, 0, key, maps)), units });
    } catch {
      return null;
    }
  }

  /** The hand-drawn map for a place, as a plan on these units (null: none, or it no longer fits). */
  /** 3.6: real constituencies (Britain's, Germany's, Japan's and South Korea's, under their templates): each
   *  precinct's constituency, per place (`nation`: numbered across the nation, for joined places). */
  realDistricts: { count(id: string): number; assign(id: string): ArrayLike<number> | null; nation?(id: string): ArrayLike<number> | null } | null = null;
  /** The UK template on the UK map at 650 seats, as drawn by the template (not by hand): the real constituencies. */
  private ukReal(s: Settings): boolean {
    return s.gov === "uk" && s.chamber === "house" && mapRegion(s) === "uk" && Math.round(s.houseSize) === 650 && !hasLandEdits(s.borders) && !!this.realDistricts;
  }
  /** The German template on Germany's map at one of the Bundestag's sizes (299: constituencies alone). */
  private deReal(s: Settings): boolean {
    const size = Math.round(s.houseSize);
    return s.gov === "de" && s.chamber === "house" && mapRegion(s) === "de" && !!this.realDistricts && (s.system === "fptp" ? size === 299 : size === 598 || size === 630);
  }
  /** France's template on its own regions, at its constituencies' number */
  private frReal(s: Settings): boolean {
    return this.tpl === "fr" && s.chamber === "house" && mapRegion(s) === "custom" && Math.round(s.houseSize) === 558 && !hasLandEdits(s.borders) && !!this.realDistricts;
  }
  /** each of a place's real constituencies' two rounds, in its districts' order, by the parties of this slate */
  private secondRounds(e: EntityDef, s: Settings): (Runoff | null)[] | null {
    const table = this.tpl ? SEATS[this.tpl] : undefined;
    const seat = this.realDistricts?.nation?.(e.id);
    const own = this.realDistricts?.assign(e.id);
    if (!table?.second || !seat || !own) return null;
    const col = s.parties.map((p) => table.ids.indexOf(p.id));
    const by = (row: number[]) => col.map((i) => (i < 0 ? 0 : row[i] / 1000));
    const out: (Runoff | null)[] = [];
    Array.from(own).forEach((d, unit) => {
      if (out[d] !== undefined) return;
      const c = seat[unit];
      const two = table.second![homeOf(e.id)!.toUpperCase()][c];
      out[d] = two ? { first: by(table.votes[homeOf(e.id)!.toUpperCase()][c]), second: by(two) } : null;
    });
    return out;
  }
  /** the country whose template is on its own places at its real constituencies' number, if it is one of HOMES */
  private home(s: Settings): Home | null {
    const c = this.tpl && Object.hasOwn(HOMES, this.tpl) ? (this.tpl as Home) : null;
    return c && s.chamber === "house" && mapRegion(s) === "custom" && Math.round(s.houseSize) === HOMES[c].seats && !hasLandEdits(s.borders) && !!this.realDistricts ? c : null;
  }
  /** Japan or South Korea under its own template: its single-member districts are the real ones. */
  private homeReal(e: EntityDef): boolean {
    return (this.tpl === "jp" && e.id === "JP") || (this.tpl === "kr" && e.id === "KR");
  }
  private blockShares = new Map<string, Float64Array[]>();
  /**
   * The list seats of a country that shares them out block by block (Japan's eleven), each block's by its own
   * vote. Null where the template has no blocks or this isn't its home as it really is.
   */
  private byBlock(e: EntityDef, s: Settings, shares: number[], n: number, lists: (sh: number[]) => number[], bar: number): number[] | null {
    const blocks = this.tpl ? ABROAD[this.tpl].blocks : undefined;
    const table = this.tpl ? SEATS[this.tpl] : undefined;
    if (!blocks || !table || !this.homeReal(e) || this.edited(e) || s.chamber !== "house") return null;
    const P = s.parties.length;
    const at = new Map<number, number>();
    blocks.forEach((b, i) => b.of.forEach((c) => at.set(c, i)));
    const got = blocks.map(() => new Array<number>(P).fill(0));
    const count = this.counts.get(this.countKey(e));
    const seat = this.realDistricts?.nation?.(e.id);
    if (count && seat && count.P === P && seat.length === count.units.n && count.shares === shares) {
      for (let k = 0; k < seat.length; k++) {
        const row = got[at.get(seat[k]) ?? 0];
        for (let j = 0; j < P; j++) row[j] += count.votes[k * P + j];
      }
    } else {
      // not counted by precinct: each block as far from the country as it really was
      let real = this.blockShares.get(this.tpl!);
      if (!real) {
        const m = table.ids.length;
        const rows = table.votes[e.id];
        real = [...blocks.map((b) => b.of), rows.map((_, i) => i)].map((of) => {
          const v = new Float64Array(m);
          let w = 0;
          for (const c of of) {
            for (let j = 0; j < m; j++) v[j] += rows[c][j] * rows[c][m];
            w += rows[c][m];
          }
          return v.map((x) => x / w);
        });
        this.blockShares.set(this.tpl!, real);
      }
      const all = real[blocks.length];
      got.forEach((row, i) => {
        for (let j = 0; j < P; j++) {
          const q = table.ids.indexOf(s.parties[j].id);
          row[j] = shares[j] * (q >= 0 && all[q] > 0 ? real![i][q] / all[q] : 1);
        }
      });
    }
    const size = blocks.reduce((a, b) => a + b.seats, 0);
    const each = size === n ? blocks.map((b) => b.seats) : proportional(blocks.map((b) => b.seats), n, "sainte-lague", 0);
    const out = new Array<number>(P).fill(0);
    got.forEach((row, i) => {
      const tot = row.reduce((a, v) => a + v, 0);
      if (tot > 0) proportional(lists(row.map((v) => (v / tot) * 100)), each[i], s.prFormula, bar).forEach((v, j) => (out[j] += v));
    });
    return out;
  }
  /**
   * South Korea's 46 list seats, half linked to the constituencies since 2020: a party over the threshold is
   * due half of what its list vote would earn it of the whole Assembly beyond the constituencies it won, scaled
   * to the seats there are. The big parties run their lists as separate satellite parties, so what they won in
   * the constituencies isn't counted against them. Null anywhere else, or by another formula.
   */
  private halfLinked(e: EntityDef, s: Settings, shares: number[], direct: number[], n: number, lists: (sh: number[]) => number[]): number[] | null {
    if (this.tpl !== "kr" || !this.homeReal(e) || this.edited(e) || s.chamber !== "house" || s.prFormula !== "hare" || n <= 0) return null;
    const v = lists(shares);
    const all = v.reduce((a, x) => a + x, 0);
    if (!(all > 0)) return null;
    const big = 5; // constituencies that make a party one of those the seats are shared among, whatever its vote
    const outside = direct.reduce((a, d, j) => a + (v[j] > 0 || d >= big ? 0 : d), 0);
    const pot = n + direct.reduce((a, d) => a + d, 0) - outside;
    const due = v.map((x, j) => (x > 0 ? Math.max(0, Math.round(((x / all) * pot - (direct[j] >= big ? 0 : direct[j])) / 2)) : 0));
    const sum = due.reduce((a, x) => a + x, 0);
    if (sum >= n) return proportional(due, n, "hare", 0);
    const rest = proportional(v, n - sum, "hare", 0);
    return due.map((x, j) => x + rest[j]);
  }
  private realPlans = new Map<string, { plan: Plan; units: Units }>();
  private realPlan(e: EntityDef, n: number, s: Settings): { plan: Plan; units: Units } | null {
    const on = (s.gov === "de" && mapRegion(s) === "de") || this.ukReal(s) || (!!homeOf(e.id) && this.home(s) === homeOf(e.id)) || this.homeReal(e);
    if (!on || !this.realDistricts || this.realDistricts.count(e.id) !== n || n < 2) return null;
    const raw = this.plans?.loaded?.(e.id);
    const a = this.realDistricts.assign(e.id);
    if (!raw || !a || a.length !== raw.n) return null;
    const key = `R|${e.id}|${n}`;
    const hit = this.realPlans.get(key);
    if (hit && hit.units === raw) return hit;
    const plan = wholePlan(raw, key);
    plan.n = n;
    const assign = Int32Array.from(a);
    plan.district.set(assign);
    plan.pDist.set(assign);
    plan.dPop = new Float64Array(n);
    for (let i = 0; i < raw.n; i++) plan.dPop[assign[i]] += raw.pop[i];
    plan.stats = { maps: 1, maxDev: 0, countiesSplit: 0, cutEdges: 0, real: s.gov === "de" ? "de" : (homeOf(e.id) ?? "uk") };
    const out = { plan, units: raw };
    this.realPlans.set(key, out);
    return out;
  }

  private handPlan(id: string, n: number, units: Units, s: Settings): Plan | null {
    const hp = s.borders?.plans?.[id];
    if (!hp) return null;
    const key = `H${hashSeed(`${id}|${hp.n}|${hp.d}`) >>> 0}|${id}|${n}`;
    const hit = this.hPlans.get(key);
    if (hit && hit.units === units) return hit.plan;
    const assign = decodeAssign(hp, units.n, n);
    if (!assign) return null;
    const plan = wholePlan(units, key);
    plan.n = n;
    plan.district.set(assign);
    plan.pDist.set(assign);
    plan.dPop = new Float64Array(n);
    for (let i = 0; i < units.n; i++) plan.dPop[assign[i]] += units.pop[i];
    let ideal = 0;
    for (let d = 0; d < n; d++) ideal += plan.dPop[d] / n;
    let maxDev = 0;
    for (let d = 0; d < n; d++) maxDev = Math.max(maxDev, ideal > 0 ? Math.abs(plan.dPop[d] - ideal) / ideal : 0);
    plan.stats = { maps: 1, maxDev, countiesSplit: 0, cutEdges: 0 };
    if (this.hPlans.size > 100) this.hPlans.clear();
    this.hPlans.set(key, { plan, units });
    return plan;
  }

  /** 3.6: the land edit in force: the user's, or the UK template's joined-up countries. */
  effectiveBorders(s: Settings): Borders | null {
    if ((s.gov === "uk" || s.gov === "wc" || s.gov === "wu") && s.chamber === "house" && this.geo && !hasLandEdits(s.borders))
      return nationBorders(mapRegion(s), this.geo, this.entities, `${this.worldKey}|${[...customPlaces()].join(",")}`, s.gov) ?? null;
    return s.borders ?? null;
  }

  /** Any plan the engine made itself (edited states' and hand-drawn maps), by key. */
  planByKey(key: string): { plan: Plan; units: Units } | null {
    return this.hPlans.get(key) ?? this.autoPlans.get(key) ?? this.editedPlanByKey(key);
  }

  /**
   * A place's voting units as the editor sees them: an edited state's merged units (with where each
   * came from), otherwise the place's own. Null while loading.
   */
  unitsFor(id: string, s: Settings): { units: Units; from?: { part: number; unit: number }[]; parts?: UnitPart[] } | null {
    this.use(s);
    const b = this.bordersFor(s);
    const e = b?.byId.get(id);
    if (e && this.edited(e)) return this.editedUnits(e);
    const got = this.plans?.get(id, 1, false, null);
    return got ? { units: got.units } : null;
  }

  /** A plan drawn for an edited state, by its key (for the map). */
  editedPlanByKey(key: string): { plan: Plan; units: Units } | null {
    return this.bPlans.get(key) ?? null;
  }


  /** Every place of the decade as election night sees it: the edit's states in place of the real ones. */
  nightEntities(s: Settings): EntityDef[] {
    const all = entitiesFor(decadeOf(s.decade).id);
    this.use(s);
    const b = this.bordersFor(s);
    if (!b) return all;
    const byId = new Map(all.map((e) => [e.id, e]));
    for (const e of b.list) byId.set(e.id, e);
    return [...byId.values()];
  }

  /** The real state most of a place's people come from (itself, for a place the edit left alone). */
  homeOf(id: string): string {
    const map = this.bcur?.map;
    const donors = map?.donors.get(id);
    if (!map || !donors?.length || !this.geo) return id;
    if (donors.length === 1) return donors[0];
    const fipsOf = new Map(this.entities.filter((e) => e.fips).map((e) => [e.fips!, e.id]));
    const people = new Map<string, number>();
    for (const ci of map.counties.get(id) ?? []) {
      const c = this.geo.counties[ci];
      const h = fipsOf.get(c.state);
      if (h) people.set(h, (people.get(h) ?? 0) + c.pop);
    }
    let best = donors[0];
    for (const [h, n] of people) if (n > (people.get(best) ?? 0)) best = h;
    return best;
  }

  /** A place as the last run defined it (edited and new states included). */
  defFor(id: string): EntityDef | undefined {
    return this.bcur?.byId.get(id) ?? this.entities.find((x) => x.id === id);
  }

  /** The edit's county map, for the map and the editor (null: the real map). */
  borderMapFor(s: Settings): BorderMap | null {
    this.use(s);
    return this.bordersFor(s)?.map ?? null;
  }

  /**
   * An edited state's count: each donor counted as itself, its precincts in this state's counties
   * regrouped here. Null while a donor's precincts are loading.
   */
  private countEdited(e: EntityDef, s: Settings): { shares: number[]; counted: number[] } | null {
    const eu = this.editedUnits(e);
    if (!eu) return null;
    // expanded land blended into the vote (xweight): the blend stands whatever its precincts say, so
    // the biggest joined places (the whole world) aren't counted for nothing
    const xw = this.bcur!.map.xweight.get(e.id);
    if (eu.parts.some((p) => p.fine) && xw && (xw.own > 0 || xw.take.size)) return null;
    const P = s.parties.length;
    const votes = new Float64Array(eu.units.n * P);
    const sums = new Array<number>(P).fill(0);
    const donorVotes: (Float64Array | null)[] = [];
    let waiting = false;
    for (const part of eu.parts) {
      const d = this.realState(part.state);
      if (!d) return null;
      const got = this.countPlace(d, s, this.model.shares(d, s), this.model.ballotScale(d, s));
      const c = got ? this.counts.get(this.countKey(d)) : undefined;
      if (!c) {
        // go on: the others can be counted meanwhile
        waiting = true;
        continue;
      }
      if (!part.fine) donorVotes.push(c.votes);
      else {
        // drawn from counties (or regions): each one's precincts added up
        const at = new Map<number, number>();
        const map = regionOf.get(part.units);
        for (let k = 0; k < part.units.n; k++) at.set(part.units.county[k], k);
        const v = new Float64Array(part.units.n * P);
        for (let k = 0; k < part.fine.n; k++) {
          const ci = part.fine.county[k];
          const u = map && ci <= -2 ? map[-2 - ci] : at.get(ci);
          if (u === undefined || u < 0) continue;
          for (let j = 0; j < P; j++) v[u * P + j] += c.votes[k * P + j];
        }
        donorVotes.push(v);
      }
    }
    if (waiting) return null;
    eu.from.forEach((f, i) => {
      const src = donorVotes[f.part]!;
      for (let j = 0; j < P; j++) {
        const v = src[f.unit * P + j];
        votes[i * P + j] = v;
        sums[j] += v;
      }
    });
    const all = sums.reduce((a, b) => a + b, 0);
    if (all <= 0) return null;
    const shares = sums.map((v) => (v / all) * 100);
    this.counts.set(e.id, { units: eu.units, votes, P, shares, model: "", counted: sums });
    return { shares, counted: sums };
  }

  inPlay(s: Settings): EntityDef[] {
    this.use(s);
    const r = mapRegion(s);
    return (this.bordersFor(s)?.list ?? this.entities).filter((e) => {
      if (e.kind === "district") return s.chamber === "president" && hasUS(r) && s.year !== 1960;
      return inRegion(r, e);
    });
  }

  apportion(s: Settings): Record<string, number> {
    this.use(s);
    // the 435-seat House of a past (or projected) decade is the real apportionment
    const exact = electorSeats(s) ?? decadeSeats(this.decade);
    const b = this.bordersFor(s);
    // an edited map apportions from its own states' people (the real apportionment is for the real map)
    // an election the app starts from seats each state as that November did (1960 sat on the 1950 census)
    const raced = b ? null : racedHouse(s);
    if (raced) {
      const d = delegations(raced.year);
      return Object.fromEntries(this.entities.filter((e) => e.kind === "state").map((e) => [e.id, d[e.id] ? d[e.id].numbered + d[e.id].atLarge.length : 0]));
    }
    if (exact && Math.round(s.houseSize) === 435 && !s.expanded && !b) return { ...exact };
    // Germany's Bundestag under the German template: each state's real constituencies, and its share of the list seats
    if (this.deReal(s) && !b) {
      const own = this.entities.filter((e) => e.kind === "expanded" && inRegion("de", e)).map((e) => ({ id: e.id, k: this.realDistricts!.count(e.id) }));
      if (own.every((x) => x.k > 0)) {
        const size = Math.round(s.houseSize);
        const list = proportional(own.map((x) => x.k), size - own.reduce((a, x) => a + x.k, 0), "sainte-lague", 0);
        return Object.fromEntries(own.map((x, i) => [x.id, x.k + list[i]]));
      }
    }
    // 3.6: the UK's 650-seat Commons under the UK template: each nation has its real constituencies
    if (this.ukReal(s) && b && this.realDistricts) {
      const out: Record<string, number> = {};
      let tot = 0;
      for (const e of b.list) if ((e.kind === "state" || e.kind === "expanded") && inRegion("uk", e)) {
        const k = this.realDistricts.count(e.id);
        out[e.id] = k;
        tot += k;
      }
      if (tot === 650) return out;
    }
    // Canada, France and Australia under their templates: each place has its constituencies
    const c = this.home(s);
    if (c) {
      const own = this.entities.filter((e) => e.kind === "expanded" && inRegion(mapRegion(s), e));
      const out = Object.fromEntries(own.map((e) => [e.id, HOMES[c].places.has(e.id) ? this.realDistricts!.count(e.id) : 0]));
      if (Object.values(out).reduce((a, k) => a + k, 0) === HOMES[c].seats && Object.values(out).every((k) => k > 0)) return out;
    }
    const pops = Object.fromEntries(
      (b?.list ?? this.entities).filter((e) => (e.kind === "state" || e.kind === "expanded") && inRegion(mapRegion(s), e)).map((e) => [e.id, e.pop]),
    );
    const min = Object.keys(pops).length;
    return huntingtonHill(pops, Math.max(min, Math.round(s.houseSize)));
  }

  /** Effective map-drawing party for an entity under the current settings. */
  drawerFor(e: EntityDef, s: Settings): { drawer: "R" | "D" | null; basis: string | null } {
    const r = REDISTRICTING_2021[e.id];
    if (!r) return { drawer: null, basis: null };
    void s;
    return { drawer: r.drawer, basis: r.basis };
  }

  private offsets(e: EntityDef, n: number, s: Settings, drawerSign: number): number[] {
    const key = `${this.worldKey}|${e.id}|${n}|${drawerSign}`;
    let o = this.offsetCache.get(key);
    if (!o) {
      const nat = naturalOffsets(n, spreadFor(this.seatsAt435[e.id] ?? 1));
      const t0 = this.model.baseTwoParty(e.id) ?? 0.5;
      o = gerrymander(nat, 2 * t0 - 1, drawerSign, MAP_LEAN);
      if (this.offsetCache.size > 4000) this.offsetCache.clear();
      this.offsetCache.set(key, o);
    }
    return o;
  }

  /** The two parties defining the main left–right axis, and the drawer's side. */
  private axis(shares: number[], s: Settings, drawer: "R" | "D" | null) {
    const ids = s.parties.map((p) => p.id);
    const removed = new Set(s.removed);
    let a = ids.indexOf("D");
    let b = ids.indexOf("R");
    if (a < 0 || b < 0 || removed.has("D") || removed.has("R")) {
      const order = shares.map((v, j) => [v, j]).sort((x, y) => y[0] - x[0]);
      [a, b] = [order[0][1], order[1]?.[1] ?? order[0][1]];
      if (s.parties[a].pos[0] > s.parties[b].pos[0]) [a, b] = [b, a]; // a = the more left-wing
    }
    const sign = drawer === "D" ? (ids[a] === "D" || ids[b] !== "D" ? 1 : -1) : drawer === "R" ? -1 : 0;
    return { a, b, sign };
  }

  /** The premade or real district plan for this place, if it is already loaded. */
  /** which premade map a state's `n` districts come from, and the bundle that holds it */
  private linesFor(e: EntityDef, n: number, s: Settings): { real0: boolean; real: boolean | string; group: string | null } {
    const raced = this.edited(e) ? null : racedHouse(s);
    if (raced && n === delegations(raced.year)[e.id]?.numbered) return { real0: true, real: raced.lines, group: raced.group ?? planGroup(mapRegion(s), s.houseSize, true, this.decade) };
    const real0 = !s.expanded && s.houseSize === 435 && n === realDistricts(this.decade, e.id, this.seatsAt435[e.id] ?? -1);
    const congress = DECADES[this.decade].congress;
    const real: boolean | string = real0 && (congress ? `c${congress}` : this.decade === "2020");
    return { real0, real, group: planGroup(mapRegion(s), s.houseSize, n === this.curHouse[e.id] || real0, this.decade) };
  }

  /** The premade or real district plan for this place, if it is already loaded. */
  private drawnPlan(e: EntityDef, n: number, s: Settings): { plan: Plan; units: Units } | undefined {
    // Expanded mode draws its own maps (see automaticPlan) instead of waiting on premade bundles.
    if (s.expanded && !this.edited(e)) return this.automaticPlan(e, n) ?? undefined;
    if (!this.plans || n < 1) return undefined;
    const { real, group } = this.linesFor(e, n, s);
    return this.plans.get(e.id, n, real, group);
  }

  private districts(e: EntityDef, n: number, shares: number[], s: Settings, drawer: "R" | "D" | null, keep: boolean): { list: DistrictResult[]; drawn: boolean; key: string | null; pending: boolean; plan?: Plan } {
    const { a, b, sign } = this.axis(shares, s, drawer);
    if (a === b) return { list: Array.from({ length: n }, () => ({ shares: [], winner: a, margin: 1 })), drawn: true, key: null, pending: false };
    // Expanded mode: the automatic map, never a premade bundle. Waiting on those files is what
    // leaves a selected state on "loading districts" / "loading precinct shapes".
    if (s.expanded && this.geo && (e.kind === "state" || e.kind === "expanded") && !this.edited(e)) {
      const modelled = () => ({ list: this.stampDistricts(e, shares, s, districtResults(shares, s.parties, new Set(s.removed), this.offsets(e, n, s, sign), a, b, keep, e.id)), drawn: false, key: null, pending: false });
      const realGot = this.realPlan(e, n, s);
      const auto = realGot ?? this.automaticPlan(e, n);
      const hand = auto && n > 1 && !realGot ? this.handPlan(e.id, n, auto.units, s) : null;
      const got = auto ? { plan: hand ?? auto.plan, units: auto.units } : null;
      if (got && got.plan.n > 1) {
        const ideo = this.districtIdeology(got.plan, got.units, e, s.baseline);
        // the precinct count, added up into these districts (regions are only how the map is drawn)
        const raw = e.kind === "expanded" ? this.plans?.loaded?.(e.id) : undefined;
        const counted = raw ? this.countFor(e, raw, shares) : null;
        if (counted && raw) {
          const list = got.units === raw ? this.districtsFromCount(got.plan, counted, ideo, keep) : this.districtsFromRegions(got.plan, got.units, counted, raw, ideo, keep);
          if (list) return { list: this.stampDistricts(e, shares, s, list), drawn: true, key: got.plan.key, pending: false, plan: got.plan };
        }
        const comps = s.advanced ? this.planComps(got.plan, got.units) : null;
        return { list: this.stampDistricts(e, shares, s, this.districtsByIdeology(e, ideo, s, shares, keep, comps)), drawn: true, key: got.plan.key, pending: false, plan: got.plan };
      }
      if (got) return { list: this.stampDistricts(e, shares, s, [atLarge(shares, keep, this.countFor(e, got.units, shares)?.counted, e.id)]), drawn: true, key: got.plan.key, pending: false, plan: got.plan };
      return modelled();
    }
    const { real0, real, group } = this.linesFor(e, n, s);
    const edited = this.edited(e);
    const mappable = edited || (((e.kind === "state" && !!e.fips && !!this.geo?.byState.has(e.fips)) || e.kind === "expanded") && this.plans?.has?.(e.id, n, real, group) !== false && (e.kind === "state" || !!this.plans?.has));
    if (this.geo && this.plans && mappable) {
      const drawn = edited ? this.editedPlan(e, n, s) : this.plans.get(e.id, n, real, group);
      // a map drawn by hand in the editor wins, while it still fits the state's units and seats
      const hand = drawn && n > 1 ? this.handPlan(e.id, n, drawn.units, s) : null;
      const got = hand ? { plan: hand, units: drawn!.units } : drawn;
      if (got) {
        if (got.plan.n > 1) {
          const ideo = this.districtIdeology(got.plan, got.units, e, s.baseline);
          const counted = this.countFor(e, got.units, shares);
          if (counted) {
            const list = this.districtsFromCount(got.plan, counted, ideo, keep);
            return { list, drawn: true, key: got.plan.key, pending: false, plan: got.plan };
          }
          const comps = s.advanced ? this.planComps(got.plan, got.units) : null;
          return { list: this.stampDistricts(e, shares, s, this.districtsByIdeology(e, ideo, s, shares, keep, comps)), drawn: true, key: got.plan.key, pending: false, plan: got.plan };
        }
        // one district for the whole place: its vote is the statewide vote
        return { list: this.stampDistricts(e, shares, s, [atLarge(shares, keep, this.countFor(e, got.units, shares)?.counted, e.id)]), drawn: true, key: got.plan.key, pending: false, plan: got.plan };
      }
      return { list: this.stampDistricts(e, shares, s, districtResults(shares, s.parties, new Set(s.removed), this.offsets(e, n, s, sign), a, b, keep, e.id)), drawn: false, key: null, pending: true };
    }
    return { list: this.stampDistricts(e, shares, s, districtResults(shares, s.parties, new Set(s.removed), this.offsets(e, n, s, sign), a, b, keep, e.id)), drawn: false, key: null, pending: false };
  }

  /** Where a district was given its own divergence and the precinct count didn't already carry it. */
  private stampDistricts(e: EntityDef, shares: number[], s: Settings, list: DistrictResult[]): DistrictResult[] {
    if (!s.districtDiv?.[e.id] && !s.districtPref?.[e.id]) return list;
    const prep = this.model.prepare(e, s);
    const at = this.model.evaluate(prep, [...e.pos]);
    return list.map((d, i) => {
      const pts = s.districtDiv?.[e.id]?.[String(i)];
      const pref = s.districtPref?.[e.id]?.[String(i)];
      if (!pts && !pref) return d;
      let delta: number[] | undefined;
      if (pref?.some((v) => v)) {
        const moved = this.model.evaluate(prep, e.pos.map((v, k) => Math.max(-3.5, Math.min(3.5, v + pref[k]))));
        delta = moved.map((v, j) => v - at[j]);
      }
      const pcts = divergeFromState(shares, s.parties, pts, delta);
      let win = -1;
      let top = -1;
      let second = 0;
      pcts.forEach((v, j) => {
        if (v > top) {
          second = Math.max(second, top);
          top = v;
          win = j;
        } else if (v > second) second = v;
      });
      return { ...d, shares: pcts.map((v) => v / 100), winner: top > 0 ? win : -1, margin: Math.max(0, (top - second) / 100) };
    });
  }

  /**
   * One election. Each place's result is its precinct count when its precincts are loaded (see
   * countPlace); `count: false` skips counting (for side calculations, such as the comparison run
   * without swings), using the model's statewide vote and leaving the last count in place.
   * `budget`: a side calculation that's run again until nothing is `unfinished`, so it keeps to the
   * budget ("shared" with the main run before it, or its "own").
   */
  run(s: Settings, opts: { count?: boolean; budget?: "shared" | "own" } = {}): RunResult {
    const doCount = opts.count !== false;
    if (doCount) this.runNo++;
    if (doCount || opts.budget === "own") {
      this.spent = 0;
      this.unfinished = 0;
    }
    this.counting = doCount || !!opts.budget;
    try {
      return this.runNow(s, doCount);
    } finally {
      this.counting = false;
    }
  }

  /**
   * Count places that haven't been, for as long as the budget lasts: the first part of `run` alone,
   * so a run's worth of districts isn't worked out again for every few places. True: more to count.
   */
  countMore(s: Settings): boolean {
    this.use(s);
    this.runNo++;
    this.spent = 0;
    this.unfinished = 0;
    const entities = this.inPlay(s);
    const { sharesOf } = this.beforeCount(entities, s);
    this.counting = true;
    try {
      for (const e of entities) {
        this.countPlace(e, s, sharesOf(e), this.edited(e) ? 1 : this.model.ballotScale(e, s));
        if (this.unfinished) return true;
      }
      return false;
    } finally {
      this.counting = false;
    }
  }

  private warmed = new WeakMap<VoteModel, number>();
  /** Fit the model's constants for places not on the map yet, for `ms` at most, so opening the world's
   *  800 doesn't do them all at once. True: more to do. */
  warm(s: Settings, ms: number): boolean {
    this.use(s);
    const t0 = performance.now();
    let i = this.warmed.get(this.model) ?? 0;
    for (; i < this.entities.length && performance.now() - t0 < ms; i++) this.model.shares(this.entities[i], s);
    this.warmed.set(this.model, i);
    return i < this.entities.length;
  }

  /** The model's vote everywhere: the country's, and each place's with its own divergence from it. */
  private beforeCount(entities: EntityDef[], s: Settings): { national: number[]; sharesOf: (e: EntityDef) => number[] } {
    // the country's share before any place is moved off it, so a state's +5 is five points above the country
    const raws = new Map<string, number[]>();
    const nation = new Array<number>(s.parties.length).fill(0);
    let pop = 0;
    for (const e of entities) {
      const raw = this.modelShares(e, s);
      raws.set(e.id, raw);
      const cast = this.ballots(e, s);
      pop += cast;
      raw.forEach((v, j) => (nation[j] += v * cast));
    }
    const national = nation.map((v) => (pop > 0 ? v / pop : 0));
    const sharesOf = (e: EntityDef) => {
      if (!s.stateDiv?.[e.id] && !s.statePref?.[e.id]) return raws.get(e.id)!;
      return divergeFromState(national, s.parties, s.stateDiv?.[e.id], this.leanDelta(e, s));
    };
    return { national, sharesOf };
  }

  /** What a place's own preferences (economy, foreign policy, culture) move each party's vote by there. */
  private leanDelta(e: EntityDef, s: Settings): number[] | undefined {
    const pref = s.statePref?.[e.id];
    if (!pref?.some((v) => v)) return undefined;
    const prep = this.model.prepare(e, s);
    const at = this.model.evaluate(prep, [...e.pos]);
    const moved = this.model.evaluate(prep, e.pos.map((v, k) => Math.max(-3.5, Math.min(3.5, v + pref[k]))));
    return moved.map((v, j) => v - at[j]);
  }

  /** the last count of each place's vote for local candidates, where its precincts or counties were moved */
  private localCounts: Simulator["counts"] = new Map();
  /** a place's districts by the country's separate vote for local candidates */
  private byLocalVote(e: EntityDef, n: number, s: Settings, drawer: "R" | "D" | null, keep: boolean) {
    const seats = this.model.seats;
    const local: Settings = { ...s, system: "fptp" };
    const own = this.entities.find((x) => x.id === e.id) ?? e;
    const ck = this.countKey(own);
    const listCount = this.counts.get(ck);
    try {
      this.use(local, "local");
      this.model.seats = seats;
      let shares = this.model.shares(own, local);
      // the place's own divergence moves the vote for its candidates too
      if (s.stateDiv?.[e.id] || s.statePref?.[e.id]) shares = divergeFromState(shares, s.parties, s.stateDiv?.[e.id], this.leanDelta(own, local));
      // and so do its counties' and precincts': this vote is counted then as well, beside the list vote's count
      if ([s.precinctDiv, s.precinctPref, s.countyDiv, s.countyPref].some((x) => x?.[e.id])) {
        const last = this.localCounts.get(ck);
        if (last) this.counts.set(ck, last);
        else this.counts.delete(ck);
        shares = this.countPlace(own, local, shares, this.model.ballotScale(own, local))?.shares ?? shares;
        const now = this.counts.get(ck);
        if (now) this.localCounts.set(ck, now);
      }
      return this.districts(own, n, shares, local, drawer, keep);
    } finally {
      if (listCount) this.counts.set(ck, listCount);
      else this.counts.delete(ck);
      this.use(s);
    }
  }

  private runNow(s: Settings, doCount: boolean): RunResult {
    this.use(s);
    if (s.primary) return runPrimary(s, this.inPlay(s));
    const P = s.parties.length;
    const entities = this.inPlay(s);
    const house = this.apportion(s);
    this.curHouse = house;
    const removed = new Set(s.removed);
    const results: EntityResult[] = [];
    const totals = new Array<number>(P).fill(0);
    const votes = new Array<number>(P).fill(0);
    let popSum = 0;
    let pending = 0;
    const threshold = s.threshold;
    /** how a race with one winner is decided, when it isn't by most votes */
    const rule = s.ballot ?? null;
    const views = rule || s.system === "stv" ? viewsOf(s.parties) : null;

    // Rough district count to decide whether to keep per-district shares.
    // Two electors beyond each place's House seats, an extra state the same as one of the fifty.
    // They share the House; each one still adds its two. DC's three are its own.
    const evBonus = (e: EntityDef) => (e.kind === "district" ? 0 : 2);
    const senate = racedSenate(s);
    const sizeOf = (e: EntityDef) => (s.chamber === "senate" ? (senate ? (senate[e.id]?.length ?? 0) : 2) : e.kind === "district" ? 3 : (house[e.id] ?? 0) + (s.chamber === "president" ? evBonus(e) : 0));
    const districtTotal = entities.reduce((a, e) => a + sizeOf(e), 0);
    const keep = districtTotal <= KEEP_SHARES_LIMIT;

    const seatsOf: Record<string, number> = {};
    for (const e of entities) seatsOf[e.id] = sizeOf(e);
    this.model.seats = seatsOf;
    const { national, sharesOf } = this.beforeCount(entities, s);
    // lists that need their share of the whole country's vote, as in Germany: the others win no list seats anywhere
    const tplSys = this.tpl ? TEMPLATES.find((x) => x.id === this.tpl)?.sys : undefined;
    const home = this.model.abroad?.home;
    const athome = !!home && entities.every((e) => home.has(e.id) || (this.edited(e) && this.donorsOf(e.id).every((id) => home.has(id))));
    const countrywide = s.gov === "de" || (!!tplSys?.countrywide && athome);
    /** the list seats of the whole country are shared out together, then each party's go to the places by its votes there */
    const together = s.chamber === "house" && s.system !== "fptp" && s.system !== "wta" && s.system !== "stv" && (s.gov === "de" ? mapRegion(s) === "de" : countrywide && s.system !== "mmp");
    const directShare = athome && tplSys?.direct ? tplSys.direct / tplSys.seats : 0.5;
    const listed = countrywide ? national.map((v) => v >= threshold) : null;
    // "Others" are many small parties: none of them reaches a threshold on its own
    const small = threshold > 0 ? s.parties.map((p) => !!p.lump) : null;
    const lists = (sh: number[]) => {
      const kept = small ? sh.map((v, j) => (small[j] ? 0 : v)) : sh;
      return listed && listed.some(Boolean) ? kept.map((v, j) => (listed[j] ? v : 0)) : kept;
    };
    const bar = listed ? 0 : threshold;
    // seats for local candidates go by the vote for them, where the country's voters cast one
    /** with lists shared out together: the constituencies each party won in a place, its seats and the votes cast */
    const pool: { i: number; direct: number[]; seats: number; cast: number }[] = [];
    const leading = (seats: number[]) => {
      const max = Math.max(0, ...seats);
      return max > 0 ? seats.map((v, j) => (v === max ? j : -1)).filter((j) => j >= 0) : [];
    };
    const twoVotes = !!this.tpl && !!ABROAD[this.tpl].local && this.tier === "list" && (s.system === "mmp" || s.system === "parallel");
    const counted = new Array<number>(P).fill(0);
    let anyCounted = false;
    for (const e of entities) {
      // the model's statewide vote, then the precincts' own count of it when they're loaded
      let shares = sharesOf(e);
      const tf = this.edited(e) ? 1 : this.model.ballotScale(e, s);
      const count = doCount ? this.countPlace(e, s, shares, tf) : null;
      // A precinct count only covers the place's own units. Expanded land blended in
      // (xweight) is not in that count, so the blended model stands.
      const xw = this.bcur?.map.xweight.get(e.id);
      let xtra = 0;
      if (xw) {
        xtra += xw.own;
        for (const n of xw.take.values()) xtra += n;
      }
      const cast = this.ballots(e, s) * tf;
      // (unless the joined land's own precincts were counted with it, as Cornwall's are in England)
      const whole = !!count && (!(xtra > 0) || Math.abs(count.counted.reduce((a, v) => a + v, 0) / Math.max(1, cast) - 1) < 0.02);
      if (count && whole) {
        shares = count.shares;
        anyCounted = true;
        count.counted.forEach((v, j) => (counted[j] += v));
      }
      popSum += cast;
      shares.forEach((v, j) => (votes[j] += v * cast));
      const { drawer, basis } = this.drawerFor(e, s);
      const seed = `${e.id}:${shares.map((v) => v.toFixed(3)).join(",")}`;
      let seats = new Array<number>(P).fill(0);
      let districts: DistrictResult[] | null = null;
      let listSeats: number[] | null = null;
      let overhang = 0;
      let drawn = false;
      let pKey: string | null = null;
      let uncovered = 0;
      const covered = (target: number[]) => {
        listSeats = seats.map((d, j) => Math.max(0, target[j] - d));
        uncovered = seats.reduce((a, d, j) => a + Math.max(0, d - target[j]), 0);
        seats = target;
      };
      let race: EntityResult["race"];
      let gathered: Area[] | null = null;
      const winnerAll = (n: number) => {
        if (rule) race = countRace(rule, shares, views!);
        const w = race ? race.winner : pluralityIndex(shares, seed);
        if (w >= 0) seats[w] += n;
      };
      const fromDistricts = (n0: number) => {
        // a past decade's real map: some states elected members statewide, the rest by district
        const real = !s.expanded && Math.round(s.houseSize) === 435 && n0 === house[e.id] && e.kind === "state" && !this.bcur;
        // (districts drawn by hand are no longer the ones that raced: counted from their precincts)
        const raced = real && !s.borders?.plans?.[e.id] ? racedHouse(s) : null;
        const seated = raced ? delegations(raced.year)[e.id] : undefined;
        // that year's delegation: who sat statewide (one seat to a single-district state), and by district
        const statewide = seated && (seated.numbered > 0 || seated.atLarge.length > 1) ? seated.atLarge : [];
        const big = seated ? statewide.length : real ? atLargeSeats(this.decade, e.id) : 0;
        const n = seated ? seated.numbered || (statewide.length ? 0 : 1) : real ? realDistricts(this.decade, e.id, n0) : n0;
        if (statewide.length) for (const [code] of statewide) { const w = partyOf(code, s, sharesOf(e)); if (w >= 0) seats[w]++; }
        else if (big > 0) winnerAll(big);
        if (n <= 0) {
          // the whole delegation elected statewide: shown as one statewide district (its seats are counted above)
          const one = this.geo && (this.edited(e) ? this.editedPlan(e, 1) : this.plans?.get(e.id, 1, false, null));
          const whole = atLarge(shares, keep, count?.counted, e.id);
          districts = [rule ? { ...whole, ...decided(shares) } : whole];
          drawn = !!one;
          pKey = one ? one.plan.key : null;
          return;
        }
        const r = twoVotes && !this.edited(e) ? this.byLocalVote(e, n, s, drawer, keep || !!rule) : this.districts(e, n, shares, s, drawer, keep || !!rule);
        // (a ballot with more on it than one name is counted again from each district's first choices)
        const seconds = (rule === "tworound" || rule === "rank") && r.key?.startsWith("R|") ? this.secondRounds(e, s) : null;
        districts = rule ? r.list.map((d, k) => (d.shares.length ? { ...d, ...((seconds && runoff(d.shares, seconds[k])) || decided(d.shares)), shares: keep ? d.shares : [] } : d)) : r.list;
        drawn = r.drawn;
        pKey = r.key;
        if (r.pending) pending++;
        if (seated) districts = asRaced(raced!.year, e.id, s, districts, sharesOf(e), keep);
        for (const d of districts) if (d.winner >= 0) seats[d.winner]++;
      };
      const decided = (sh: ArrayLike<number>) => {
        const { winner, margin } = countRace(rule!, sh, views!);
        return { winner, margin };
      };
      /** the place's seats by single transferable vote, in areas of a few seats made of neighbouring districts */
      const transferable = (n: number) => {
        if (n <= 0) return;
        const r = this.districts(e, n, shares, s, drawer, true);
        drawn = r.drawn;
        pKey = r.key;
        if (r.pending) pending++;
        const area = (members: number[]): Area => {
          const sum = new Array<number>(P).fill(0);
          for (const d of members) {
            const v = r.list[d].votes;
            const sh = r.list[d].shares.length ? r.list[d].shares : shares;
            for (let j = 0; j < P; j++) sum[j] += v ? v[j] : sh[j];
          }
          const all = sum.reduce((a, b) => a + b, 0) || 1;
          const c = countStv(sum, members.length, views!);
          return { members, shares: sum.map((v) => v / all), seats: c.seats, last: c.last, margin: c.margin };
        };
        const areas = areaGroups(n, s.stvSeats ?? STV_SEATS, r.plan).map(area);
        for (const a of areas) a.seats.forEach((v, j) => (seats[j] += v));
        gathered = areas;
        districts = seatAreas(r.list, areas).map((d) => (keep ? d : { ...d, shares: [] }));
      };

      // an election the app starts from: only the seats that were up, each as its race went
      let shown = shares;
      if (senate && s.chamber === "senate") {
        for (const [k, [, race]] of (senate[e.id] ?? []).entries()) {
          const got = moved(race, s.year!, e.id, s, sharesOf(e));
          const w = got ? got.winner : pluralityIndex(shares, seed);
          if (w >= 0) seats[w]++;
          if (got && k === 0) shown = got.shares;
        }
      } else if (s.chamber === "senate") {
        const n = 2;
        if (s.system === "pr") seats = proportional(lists(shares), n, s.prFormula, bar);
        else if (s.system === "stv") seats = countStv(shares, n, views!).seats;
        else if (s.system === "parallel") {
          winnerAll(1);
          const l = proportional(lists(shares), 1, s.prFormula, bar);
          listSeats = l;
          seats = seats.map((v, j) => v + l[j]);
        } else if (s.system === "mmp") {
          winnerAll(1);
          const target = proportional(lists(shares), n, s.prFormula, bar);
          listSeats = seats.map((d, j) => Math.max(0, target[j] - d));
          seats = seats.map((d, j) => Math.max(d, target[j]));
          overhang = seats.reduce((a, b) => a + b, 0) - n;
        } else winnerAll(n);
      } else if (s.chamber === "president") {
        const hs = e.kind === "district" ? 1 : (house[e.id] ?? 0);
        const bonus = evBonus(e);
        const ev = e.kind === "district" ? 3 : hs + bonus;
        const districtMethod = s.system === "fptp" || (s.system === "wta" && s.splitMeNe && (e.id === "ME" || e.id === "NE"));
        if (s.system === "pr") seats = proportional(lists(shares), ev, s.prFormula, bar);
        else if (districtMethod && e.kind !== "district") {
          if (bonus) winnerAll(bonus);
          fromDistricts(hs);
        } else winnerAll(ev);
      } else {
        const n = house[e.id];
        if (s.system === "pr" && together) pool.push({ i: results.length, direct: seats, seats: n, cast });
        if (s.system === "pr") seats = proportional(lists(shares), n, s.prFormula, bar);
        else if (s.system === "wta") winnerAll(n);
        else if (s.system === "fptp") fromDistricts(n);
        else if (s.system === "stv") transferable(n);
        else {
          const nd = (this.deReal(s) && !this.bcur && this.realDistricts!.count(e.id)) || (directShare === 0.5 ? Math.ceil(n / 2) : Math.round(n * directShare));
          fromDistricts(nd);
          if (s.system === "parallel") {
            if (together) pool.push({ i: results.length, direct: seats, seats: n, cast });
            const l = this.byBlock(e, s, shares, n - nd, lists, bar) ?? this.halfLinked(e, s, shares, seats, n - nd, lists) ?? proportional(lists(shares), n - nd, s.prFormula, bar);
            listSeats = l;
            seats = seats.map((d, j) => d + l[j]);
          } else {
            const target = proportional(lists(shares), n, s.prFormula, bar);
            if (s.gov === "de") {
              // Germany since 2025: a constituency's winner needs a seat its party's list votes cover
              if (together) pool.push({ i: results.length, direct: seats, seats: n, cast });
              covered(target);
            } else {
              listSeats = seats.map((d, j) => Math.max(0, target[j] - d));
              seats = seats.map((d, j) => Math.max(d, target[j]));
              overhang = seats.reduce((a, b) => a + b, 0) - n;
            }
          }
        }
      }

      const tied = leading(seats);
      results.push({
        id: e.id,
        name: e.name,
        seats,
        total: seats.reduce((a, b) => a + b, 0),
        shares: shown,
        cast,
        districts,
        listSeats,
        overhang,
        ...(gathered ? { areas: gathered } : {}),
        ...(race ? { race: { winner: race.winner, margin: race.margin } } : {}),
        ...(uncovered ? { uncovered } : {}),
        plurality: tied.length === 1 ? tied[0] : -1,
        tiedParties: tied,
        drawer,
        drawerBasis: basis,
        drawn,
        planKey: pKey,
        ...(count && whole ? { counted: count.counted } : {}),
        ...(tf !== 1 ? { turnout: tf } : {}),
      });
    }
    if (pool.length > 1) {
      const won = pool[0].direct.map((_, j) => pool.reduce((a, c) => a + c.direct[j], 0));
      const size = pool.reduce((a, c) => a + c.seats, 0);
      const fills = s.system === "mmp";
      // Germany: a party's whole seats go by its list votes, and its constituency winners come out of them
      const all = proportional(lists(national), fills ? size : size - won.reduce((a, b) => a + b, 0), s.prFormula, 0);
      const split = all.map((k, j) => proportional(pool.map((c) => results[c.i].shares[j] * c.cast), k, s.prFormula === "dhondt" ? "sainte-lague" : s.prFormula, 0));
      pool.forEach((c, i) => {
        const e = results[c.i];
        const list = split.map((x) => x[i]);
        const own = fills ? list : list.map((v, j) => v + c.direct[j]);
        const bare = fills ? c.direct.reduce((a, d, j) => a + Math.max(0, d - own[j]), 0) : 0;
        const tied = leading(own);
        delete e.uncovered;
        Object.assign(e, { seats: own, total: own.reduce((a, b) => a + b, 0), plurality: tied.length === 1 ? tied[0] : -1, tiedParties: tied }, bare ? { uncovered: bare } : {});
        if (s.system !== "pr") e.listSeats = own.map((v, j) => Math.max(0, v - c.direct[j]));
      });
    }
    for (const e of results) e.seats.forEach((v, j) => (totals[j] += v));
    const totalSeats = totals.reduce((a, b) => a + b, 0);
    void removed;
    return {
      parties: s.parties,
      entities: results,
      totals,
      totalSeats,
      majority: Math.floor(totalSeats / 2) + 1,
      votes: votes.map((v) => v / popSum),
      pending,
      ...(anyCounted ? { counted } : {}),
      national,
    };
  }
}
