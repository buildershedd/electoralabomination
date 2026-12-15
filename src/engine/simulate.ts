import type { DistrictResult, EntityDef, EntityResult, PartyDef, RunResult, Settings, Vec3 } from "./types.ts";
import { huntingtonHill } from "./apportion.ts";
import { VoteModel } from "./votes.ts";
import { districtResults, gerrymander, naturalOffsets, spreadFor } from "./districts.ts";
import { pluralityIndex, proportional } from "./allocate.ts";
import { divergeFromState } from "./diverge.ts";
import { barredIn } from "./ballot.ts";
import { REDISTRICTING_2021 } from "../data/redistricting.ts";
import { MAP_LEAN, planGroup } from "./defaults.ts";
import { countyUnits, type GeoData, type Units } from "./geo.ts";
import { buildPlan, unitDistricts, type Plan } from "./redistrict.ts";
import { wholePlan } from "./premade.ts";
import { borderMap, decodeAssign, editedEntities, expandedOwner, hasLandEdits, mergeUnits, unitOwner, type BorderMap, type UnitPart, type XLand } from "./borders.ts";
import { atLargeSeats, DECADES, decadeOf, decadeSeats, entitiesFor, realDistricts, type DecadeId } from "../data/decades.ts";
import { eraParties, slateKey, START_YEARS } from "../data/eras.ts";
import { advancedDeltas, placeShift } from "./issues.ts";
import { countyComposition, stateComposition } from "../data/demography.ts";
import { NCAT } from "../data/issues.ts";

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
   */
  xland?(place: string): XLand | undefined;
  /** Voting unit → admin county, once both files are loaded. May start those loads. */
  unitAdmin?(place: string): Int32Array | undefined;
  /** The admin file failed, so a split place can be skipped instead of waiting forever. */
  adminFailed?(place: string): boolean;
}

/** Past elections' votes by county, for decades that start from them (loaded on demand). */
export interface HistoryProvider {
  /** county FIPS → [Dem, Rep, total] votes in that year's presidential election; undefined while loading */
  county(year: number): Map<string, [number, number, number]> | undefined;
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

/** One expanded place's voting units, and which plan unit each of them landed in. */
export interface HeldPart {
  place: string;
  raw: Units;
  /** raw voting-unit index → plan unit, or -1 when that unit is not in the plan */
  unitOfRaw: Int32Array;
}
const heldByPlan = new WeakMap<Plan, HeldPart[]>();
/** The expanded places a plan was drawn from, so the map can colour their real precincts. */
export function planHeldParts(plan: Plan): HeldPart[] | null {
  return heldByPlan.get(plan) ?? null;
}

function heldPart(place: string, raw: Units, taken: Units, keep: number[] | null, collapsed: Units, offset: number): HeldPart {
  const unitOfRaw = new Int32Array(raw.n).fill(-1);
  const map = regionOf.get(collapsed);
  const local = new Int32Array(taken.n).fill(-1);
  if (!map || collapsed === taken) {
    for (let i = 0; i < taken.n; i++) local[i] = i;
  } else {
    for (let i = 0; i < taken.n; i++) {
      const g = taken.county[i] <= -2 ? -2 - taken.county[i] : -1;
      if (g >= 0 && g < map.length && map[g] >= 0) local[i] = map[g];
    }
  }
  if (!keep) {
    for (let k = 0; k < raw.n && k < local.length; k++) if (local[k] >= 0) unitOfRaw[k] = offset + local[k];
  } else {
    keep.forEach((k, i) => {
      if (k >= 0 && k < raw.n && local[i] >= 0) unitOfRaw[k] = offset + local[i];
    });
  }
  return { place, raw, unitOfRaw };
}

/** The units `keep` still holds, with neighbour links remapped. The whole set is returned unchanged. */
function takeUnits(u: Units, keep: number[]): Units {
  if (keep.length === u.n) return u;
  const n = keep.length;
  const at = new Int32Array(u.n).fill(-1);
  keep.forEach((k, i) => {
    at[k] = i;
  });
  const out: Units = {
    state: u.state,
    precinct: u.precinct,
    n,
    x: new Float32Array(n),
    y: new Float32Array(n),
    area: new Float32Array(n),
    pop: new Float64Array(n),
    d: new Float64Array(n),
    r: new Float64Array(n),
    t: new Float64Array(n),
    county: new Int32Array(n),
    geom: new Int32Array(n),
    adj0: new Int32Array(n + 1),
    adj: new Int32Array(0),
    regions: u.regions,
    names: u.names,
  };
  const nb: Set<number>[] = Array.from({ length: n }, () => new Set());
  keep.forEach((k, i) => {
    out.x[i] = u.x[k];
    out.y[i] = u.y[k];
    out.area[i] = u.area[k];
    out.pop[i] = u.pop[k];
    out.d[i] = u.d[k];
    out.r[i] = u.r[k];
    out.t[i] = u.t[k];
    out.county[i] = u.county[k];
    out.geom[i] = u.geom[k];
    for (let a = u.adj0[k]; a < u.adj0[k + 1]; a++) {
      const j = at[u.adj[a]];
      if (j >= 0 && j !== i) nb[i].add(j);
    }
  });
  let edges = 0;
  for (let i = 0; i < n; i++) {
    out.adj0[i] = edges;
    edges += nb[i].size;
  }
  out.adj0[n] = edges;
  out.adj = new Int32Array(edges);
  for (let i = 0; i < n; i++) {
    let k = out.adj0[i];
    for (const j of nb[i]) out.adj[k++] = j;
  }
  return out;
}

/** "" when the whole place is in no state, the holder when it moved as a whole, null when it is split. */
function wholeOwner(b: { xmoves?: Record<string, string>; removed: string[] }, id: string): string | null {
  const prefix = `${id}:`;
  let star: string | undefined;
  let partial = false;
  for (const [k, v] of Object.entries(b.xmoves ?? {})) {
    if (!k.startsWith(prefix)) continue;
    if (k.slice(prefix.length) === "*") star = v;
    else partial = true;
  }
  if (partial) return null;
  if (star !== undefined) return star;
  if (b.removed.includes(id)) return "";
  return id;
}

/**
 * D/R odds factor for a place whose file gave every unit the same lean.
 * People were shared out by area, so a compact unit is a city and a large one is countryside:
 * the city votes left of the place, the countryside right. Null when the file already varies,
 * or the units are all about the same size.
 */
function urbanFactor(u: Units): Float32Array | null {
  if (u.n < 2) return null;
  let n = 0;
  let mean = 0;
  for (let k = 0; k < u.n; k++) {
    const t = u.d[k] + u.r[k];
    if (t <= 0) continue;
    mean += u.d[k] / t;
    n++;
  }
  if (n < 2) return null;
  mean /= n;
  let v = 0;
  for (let k = 0; k < u.n; k++) {
    const t = u.d[k] + u.r[k];
    if (t <= 0) continue;
    const d = u.d[k] / t - mean;
    v += d * d;
  }
  if (Math.sqrt(v / n) > 0.02) return null;
  const la = new Float64Array(u.n);
  for (let k = 0; k < u.n; k++) la[k] = Math.log(Math.max(u.area[k], 1e-4));
  const sorted = Array.from(la).sort((a, b) => a - b);
  const med = sorted[Math.floor(sorted.length / 2)] ?? 0;
  if ((sorted[sorted.length - 1] ?? 0) - (sorted[0] ?? 0) < 0.5) return null;
  const out = new Float32Array(u.n);
  for (let k = 0; k < u.n; k++) {
    const shift = Math.max(-1.1, Math.min(1.1, -0.35 * (la[k] - med)));
    out[k] = Math.exp(shift);
  }
  return out;
}

/** Keep per-district vote shares only when the whole run has at most this many districts. */
const KEEP_SHARES_LIMIT = 20000;
/** votes cast per resident: about 155 million votes from 335 million people in 2024 */
const TURNOUT = 0.465;
/** a 32-bit seed from a string (FNV-1a) */
function hashSeed(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h | 0;
}

/** The single district of an at-large place: the statewide vote. */
function atLarge(sharesPct: number[], keep: boolean, counted?: number[]): DistrictResult {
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
  return {
    shares: keep ? sharesPct.map((v) => v / 100) : [],
    winner: top > 0 ? w : -1,
    margin: top - second,
    ...(counted ? { votes: counted.map((v) => Math.round(v)) } : {}),
  };
}

/** Areas inside a place (districts, counties, precincts) placed by ideology; see Simulator.areaIdeology. */
type Ideo = { pos: Float32Array; off: Float32Array; w: Float64Array; ok: Uint8Array };

/** one decade's places, vote model and 435-seat apportionment */
interface World {
  entities: EntityDef[];
  model: VoteModel;
  seatsAt435: Record<string, number>;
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
  private offsetCache = new Map<string, number[]>();
  geo: GeoData | null = null;
  plans: PlanProvider | null = null;

  /** Forget everything derived (district shapes' fits, map offsets): the next run starts fresh. */
  reset() {
    this.offsetCache.clear();
    this.ideoCache = new WeakMap();
    // a resimulated night: every precinct's turnout and swing are drawn again
    this.countRound++;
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
    const adj = s.advanced
      ? `${JSON.stringify(s.precinctDiv?.[e.id] ?? null)}|${JSON.stringify(s.precinctPref?.[e.id] ?? null)}|${JSON.stringify(s.countyDiv?.[e.id] ?? null)}|${JSON.stringify(s.countyPref?.[e.id] ?? null)}|${JSON.stringify(s.districtDiv?.[e.id] ?? null)}|${JSON.stringify(s.districtPref?.[e.id] ?? null)}`
      : "";
    // the same statewide vote, the same precincts and the same round: the same count
    const dkey = s.advanced && (s.districtDiv?.[e.id] || s.districtPref?.[e.id]) ? (this.drawnPlan(e, this.curHouse[e.id] ?? 0, s)?.plan.key ?? "pending") : "";
    const modelKey = `${this.worldKey}|${this.countRound}|${s.advanced ? 1 : 0}|${JSON.stringify(s.parties.map((p) => [p.id, p.pos, p.onlyIn ?? ""]))}|${JSON.stringify(s.ballotOff ?? {})}|${modelShares.join(",")}|${tf.toFixed(5)}|${adj}|${dkey}`;
    const prev = this.counts.get(ckey);
    if (prev && prev.units === got.units && prev.model === modelKey && prev.P === P) return { shares: prev.shares, counted: prev.counted };
    const u = this.unitsIn(got.units);
    // each precinct's lean: its county's modelled result (the state's, without counties), moved by
    // how the precinct voted against its county last time, then balanced to the statewide vote
    const S = modelShares.map((v) => v / 100);
    const cty = e.fips ? this.countyShares(e, s, modelShares) : new Map<number, { s: number[]; w: number; ballots?: number }>();
    const iD = s.parties.findIndex((p) => p.id === "D");
    const iR = s.parties.findIndex((p) => p.id === "R");
    const lean = iD >= 0 && iR >= 0 ? this.precinctLean(u, cty) : null;
    // a file that stamped one lean on every unit has no local result. Compact units are the
    // cities and large ones the countryside (people were spread by area), so they vote apart.
    const urban = !e.fips && iD >= 0 && iR >= 0 ? this.urbanLean(u) : null;
    const fit = new Float64Array(u.n * P);
    const wt = new Float64Array(u.n);
    for (let k = 0; k < u.n; k++) {
      const c = cty.get(u.county[k])?.s ?? S;
      for (let j = 0; j < P; j++) fit[k * P + j] = c[j];
      wt[k] = u.t[k] > 0 ? u.t[k] : Math.max(u.pop[k] * 0.45, 0);
      if (lean && lean[k] !== 1) {
        fit[k * P + iD] *= lean[k];
        fit[k * P + iR] /= lean[k];
      }
      if (urban && urban[k] !== 1) {
        fit[k * P + iD] *= urban[k];
        fit[k * P + iR] /= urban[k];
      }
      let tot = 0;
      for (let j = 0; j < P; j++) tot += fit[k * P + j];
      if (tot > 0) for (let j = 0; j < P; j++) fit[k * P + j] /= tot;
    }
    // proportional fitting to the model's statewide vote
    let W = 0;
    for (let k = 0; k < u.n; k++) W += wt[k];
    for (let it = 0; it < 2 && W > 0; it++) {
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
    if (s.advanced && (s.precinctDiv?.[e.id] || s.precinctPref?.[e.id] || s.countyDiv?.[e.id] || s.countyPref?.[e.id] || s.districtDiv?.[e.id] || s.districtPref?.[e.id])) {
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
          const alt = raw <= -2 ? String(-2 - raw) : "";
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
    const scale = base > 0 && e.pop > 0 ? (e.pop * TURNOUT * tf) / base : 1;
    const votes = new Float64Array(u.n * P);
    const sums = new Array<number>(P).fill(0);
    // each precinct's own turnout and swing this round: drawn once per place, kept until Resimulate
    const noise = this.precinctNoise(e.id, u.n, P);
    const w = new Float64Array(P);
    const rest = new Float64Array(P);
    for (let k = 0; k < u.n; k++) {
      // its own turnout this time: its usual one, give or take a few per cent
      const cast = Math.max(0, Math.round(fitted.w[k] * scale * noise[k * (P + 1)]));
      if (cast <= 0) continue;
      // its own small swing on top of its lean
      let tot = 0;
      for (let j = 0; j < P; j++) {
        w[j] = fit[k * P + j] * noise[k * (P + 1) + 1 + j];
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

  private noiseCache = new Map<string, Float32Array>();
  /** per precinct: a turnout factor, then a swing factor per party ([unit * (P + 1) + …]) */
  private precinctNoise(id: string, n: number, P: number): Float32Array {
    const key = `${id}|${this.worldKey}|${this.countRound}|${n}|${P}`;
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
    if (this.noiseCache.size > 120) this.noiseCache.clear();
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
    const mode = `${baseline}@${this.worldKey}`;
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
      if (ok[q]) off.set(this.model.districtOffsets(e, baseline, p, d[q] / tt, r[q] / tt), q * 3);
      pos.set(p, q * 3);
    }
    const out = { pos, off, w, ok };
    byMode.set(mode, out);
    return out;
  }

  /** A plan's districts, as areas (see areaIdeology). */
  districtIdeology(plan: Plan, u0: Units, e: EntityDef, baseline: Settings["baseline"]): Ideo {
    const cached = this.ideoCache.get(plan)?.get(`${baseline}@${this.worldKey}`);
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
    return this.areaIdeology(plan, e, baseline, d, r, t, pop, area);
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
    const memoKey = `${this.worldKey}|${JSON.stringify({ ...s, tweaks: {} })}|${comps ? 1 : 0}`;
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
      const pts = s.advanced ? s.countyDiv?.[e.id]?.[String(ci)] : undefined;
      const pref = s.advanced ? s.countyPref?.[e.id]?.[String(ci)] : undefined;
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

  private makeWorld(entities: EntityDef[], seats: Record<string, number> | null, builtins: PartyDef[]): World {
    const model = new VoteModel(entities, builtins);
    const usPops = Object.fromEntries(entities.filter((e) => e.kind === "state").map((e) => [e.id, e.pop]));
    const seatsAt435 = seats ? { ...seats } : huntingtonHill(usPops, 435);
    const usTotal = entities.reduce((a, e) => (e.kind === "state" ? a + e.pop : a), 0);
    const perSeat = usTotal / 435;
    for (const e of entities) if (e.kind === "expanded") seatsAt435[e.id] = Math.max(1, Math.round(e.pop / perSeat));
    return { entities, model, seatsAt435 };
  }

  /** switch to the decade (and starting year) these settings are set in; each world is built once */
  use(s: Settings) {
    const d = decadeOf(s.decade).id;
    const y = s.year !== undefined && START_YEARS.includes(s.year) ? s.year : DECADES[d].year;
    const slate = slateKey(d, s.year);
    const key = `${d}@${y}@${slate}`;
    if (key === this.worldKey) return;
    let w = this.worlds.get(key);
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

  /** the year the current world starts from, when its county votes differ from the 2024 map's */
  private pastYear(): number | null {
    return this.year === 2024 ? null : this.year;
  }
  /** the current decade's county votes (undefined: 2024's, or still loading) */
  private pastVotes(): Map<string, [number, number, number]> | undefined {
    const y = this.pastYear();
    return y === null ? undefined : this.history?.county(y);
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
   * A place's units with the current decade's votes: each county's votes that year shared
   * among its units by population (the precinct pattern of 2024 says nothing about 1932).
   */
  unitsIn(u: Units): Units {
    const past = this.pastVotes();
    if (!past || !this.geo || u.regions) return u;
    let m = this.derived.get(u);
    if (!m) this.derived.set(u, (m = new WeakMap()));
    const hit = m.get(past);
    if (hit) return hit;
    const popBy = new Map<number, number>();
    for (let i = 0; i < u.n; i++) popBy.set(u.county[i], (popBy.get(u.county[i]) ?? 0) + Math.max(u.pop[i], 1));
    const d = new Float64Array(u.n);
    const r = new Float64Array(u.n);
    const t = new Float64Array(u.n);
    for (let i = 0; i < u.n; i++) {
      const c = this.geo.counties[u.county[i]];
      const v = c ? past.get(c.fips) : undefined;
      if (!v) {
        d[i] = u.d[i];
        r[i] = u.r[i];
        t[i] = u.t[i];
        continue;
      }
      const f = Math.max(u.pop[i], 1) / (popBy.get(u.county[i]) ?? 1);
      d[i] = v[0] * f;
      r[i] = v[1] * f;
      t[i] = v[2] * f;
    }
    const out: Units = { ...u, d, r, t };
    m.set(past, out);
    return out;
  }

  // ── edited borders (see borders.ts) ─────────────────────────────────────────────
  /** the edit in force: its county map and the states in play under it */
  private bcur: { key: string; map: BorderMap; list: EntityDef[]; byId: Map<string, EntityDef> } | null = null;
  private bUnits = new Map<string, { units: Units; from: { part: number; unit: number }[]; parts: UnitPart[] } | null>();
  private bPlans = new Map<string, { plan: Plan; units: Units }>();

  /** The edit for these settings (null: the real map, or the county map isn't loaded yet). */
  private bordersFor(s: Settings): { key: string; map: BorderMap; list: EntityDef[]; byId: Map<string, EntityDef> } | null {
    if (!s.borders || !hasLandEdits(s.borders) || !this.geo) {
      this.bcur = null;
      return null;
    }
    const land = { moves: s.borders.moves, added: s.borders.added, removed: s.borders.removed, pmoves: s.borders.pmoves, xmoves: s.borders.xmoves };
    // single moved precincts need their home state's units; expanded splits need admin counties. Rebuilt once they load.
    const homes = Object.keys(land.pmoves ?? {}).map((k) => k.split(":")[0]);
    const unitsOf = (id: string) => this.plans?.get(id, 1, false, null)?.units;
    const xOf = (id: string) => this.plans?.xland?.(id);
    const xids = new Set<string>();
    for (const k of Object.keys(land.xmoves ?? {})) xids.add(k.split(":")[0]);
    for (const id of land.removed) if (this.entities.some((e) => e.id === id && e.kind === "expanded")) xids.add(id);
    const loaded = [...new Set(homes)].filter((h) => !!unitsOf(h)).sort().join(",");
    const xloaded = [...xids].filter((id) => !!xOf(id)).sort().join(",");
    const key = `${this.worldKey}|${JSON.stringify(land)}|${loaded}|${xloaded}`;
    if (this.bcur?.key === key) return this.bcur;
    const real = this.entities.filter((e) => e.kind !== "expanded");
    const map = borderMap(this.geo, real, land);
    const list = editedEntities(this.entities, this.geo, map, land, unitsOf, xOf);
    this.bcur = { key, map, list, byId: new Map(list.map((e) => [e.id, e])) };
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
    let w = 0;
    for (const [fips, people] of take) {
      const donor = this.entities.find((x) => x.fips === fips);
      if (!donor) continue;
      const sh = this.model.shares(donor, s);
      for (let j = 0; j < P; j++) out[j] += sh[j] * people;
      w += people;
    }
    const xw = this.bcur!.map.xweight.get(e.id);
    if (xw) {
      if (xw.own > 0) {
        const base = this.realState(e.id) ?? e;
        const sh = this.model.shares(base, s);
        for (let j = 0; j < P; j++) out[j] += sh[j] * xw.own;
        w += xw.own;
      }
      for (const [donorId, people] of xw.take) {
        const donor = this.realState(donorId);
        if (!donor || !(people > 0)) continue;
        const sh = this.model.shares(donor, s);
        for (let j = 0; j < P; j++) out[j] += sh[j] * people;
        w += people;
      }
    }
    return w > 0 ? out.map((v) => v / w) : this.model.shares(e, s);
  }

  /** An edited state's voting units: its donors' units in its counties. Null while a donor's are loading. */
  private editedUnits(e: EntityDef): { units: Units; from: { part: number; unit: number }[]; parts: UnitPart[] } | null {
    if (!this.bcur || !this.geo || !this.plans) return null;
    const key = `${this.bcur.key}|${e.id}`;
    const hit = this.bUnits.get(key);
    if (hit) return hit;
    const map = this.bcur.map;
    const parts: UnitPart[] = [];
    for (const d of map.donors.get(e.id) ?? []) {
      const got = this.plans.get(d, 1, false, null);
      if (!got) return null;
      const keep: number[] = [];
      for (let k = 0; k < got.units.n; k++) if (unitOwner(map, d, k, got.units.county[k]) === e.id) keep.push(k);
      if (keep.length) parts.push({ state: d, units: got.units, keep });
    }
    if (!parts.length) return null;
    const merged = mergeUnits(this.geo, e.id, parts);
    const out = { ...merged, parts };
    if (this.bUnits.size > 200) this.bUnits.clear();
    this.bUnits.set(key, out);
    return out;
  }

  /** A district map for an edited state, drawn here (fair, compact, county lines kept where it can). */
  private editedPlan(e: EntityDef, n: number): { plan: Plan; units: Units } | null {
    const eu = this.editedUnits(e);
    if (!eu || !this.geo) return null;
    const key = `B${hashSeed(this.bcur!.key) >>> 0}|${e.id}|${n}`;
    const hit = this.bPlans.get(key);
    if (hit && hit.units === eu.units) return hit;
    const plan = n <= 1 ? wholePlan(eu.units, key) : buildPlan(this.geo, eu.units, n, 0, 0, key, 2);
    if (this.bPlans.size > 300) this.bPlans.clear();
    const out = { plan, units: eu.units };
    this.bPlans.set(key, out);
    return out;
  }

  private hPlans = new Map<string, { plan: Plan; units: Units }>();
  /** One district per voting unit, used when a place has no more pieces than seats. */
  private piecesPlan(u: Units, key: string): Plan {
    const N = u.n;
    const dPop = new Float64Array(N);
    for (let i = 0; i < N; i++) dPop[i] = u.pop[i];
    return {
      key,
      state: u.state,
      n: N,
      precinct: u.precinct,
      x: Float32Array.from(u.x),
      y: Float32Array.from(u.y),
      pop: Float64Array.from(u.pop),
      unit: Int32Array.from({ length: N }, (_, i) => i),
      county: Int32Array.from(u.county),
      district: Int32Array.from({ length: N }, (_, i) => i),
      dPop,
      pDist: Int32Array.from({ length: N }, (_, i) => i),
      pUnit: Int32Array.from({ length: N }, (_, i) => i),
      pFrac: new Float64Array(N).fill(1),
      stats: { maps: 1, maxDev: 0, countiesSplit: 0, cutEdges: 0 },
    };
  }

  /**
   * A place can be given more seats than it has pieces of land (a merged country,
   * or a House far larger than its counties). The map draws one district per piece
   * and the extra seats are further members of the largest districts.
   */
  private padToSeats(list: DistrictResult[], n: number, plan: Plan): DistrictResult[] {
    if (list.length >= n || !list.length) return list;
    const order = list.map((_, i) => i).sort((a, b) => (plan.dPop[b] ?? 0) - (plan.dPop[a] ?? 0) || a - b);
    const out = list.slice();
    let k = 0;
    while (out.length < n) {
      const src = list[order[k % order.length]];
      out.push({ ...src, shares: src.shares.slice() });
      k++;
    }
    return out;
  }

  /** County units for the temporary expanded-mode maps, built once per state. */
  private countyCache = new Map<string, Units>();
  /** Region units collapsed from an expanded place's precincts, once per units object. */
  private regionCache = new WeakMap<Units, Units>();
  /** Fair maps from the borders editor's automatic draw, keyed by place and seat count. */
  private autoPlans = new Map<string, { plan: Plan; units: Units }>();

  /**
   * Temporary: while Expanded mode's premade district files and precinct shapes don't load,
   * draw every place with the borders editor's automatic map (a fair spanning-tree plan).
   * US states use their counties, which are already in memory. Expanded places use their
   * regions once those units have loaded, not the precinct shape files.
   */
  private automaticPlan(e: EntityDef, n: number): { plan: Plan; units: Units } | null {
    if (!this.geo || n < 1) return null;
    let units: Units | undefined;
    let raw: Units | undefined;
    if (e.kind === "state" && e.fips && this.geo.byState.has(e.fips)) {
      units = this.countyCache.get(e.fips);
      if (!units) {
        units = countyUnits(this.geo, e.fips);
        this.countyCache.set(e.fips, units);
      }
    } else if (e.kind === "expanded") {
      raw = this.plans?.loaded?.(e.id);
      if (!raw) return null;
      let collapsed = this.regionCache.get(raw);
      if (!collapsed) {
        collapsed = collapseRegions(raw);
        this.regionCache.set(raw, collapsed);
      }
      units = collapsed;
    }
    if (!units || units.n < 1) return null;
    // more seats than pieces: one district per piece, and the caller adds the extra members
    const drawN = Math.min(n, units.n, 2000);
    const key = `auto|${e.id}|${drawN}|${units.n}`;
    const hit = this.autoPlans.get(key);
    if (hit && hit.units === units) return hit;
    try {
      const plan = drawN <= 1 ? wholePlan(units, key) : drawN === units.n ? this.piecesPlan(units, key) : buildPlan(this.geo, units, drawN, 0, 0, key, 1);
      if (e.kind === "expanded" && raw) heldByPlan.set(plan, [heldPart(e.id, raw, raw, null, units, 0)]);
      const out = { plan, units };
      if (this.autoPlans.size > 400) this.autoPlans.clear();
      this.autoPlans.set(key, out);
      return out;
    } catch {
      return null;
    }
  }

  private heldPlans = new Map<string, { plan: Plan; units: Units }>();
  /**
   * A district map for an expanded place whose land was edited (countries merged or given away).
   * The US county joiner does not see this land, which is why a merged place stayed on "loading
   * districts". The plan is the automatic map of the regions the place still holds.
   */
  private expandedHeldPlan(e: EntityDef, n: number, s: Settings): { plan: Plan; units: Units } | null {
    if (!this.geo || !this.plans || !s.borders || n < 1) return null;
    const plans = this.plans;
    const borders = s.borders;
    const sources: string[] = [];
    for (const ent of this.entities) {
      if (ent.kind !== "expanded") continue;
      const whole = wholeOwner(borders, ent.id);
      if (whole === e.id) sources.push(ent.id);
      else if (whole === null) {
        const prefix = `${ent.id}:`;
        const gave = Object.entries(borders.xmoves ?? {}).some(([k, v]) => k.startsWith(prefix) && v === e.id);
        if (ent.id === e.id || gave) sources.push(ent.id);
      }
    }
    const loaded = sources.map((id) => plans.loaded?.(id)?.n ?? -1).join(",");
    const drawN = Math.min(n, 2000);
    const key = `held|${this.bcur?.key ?? ""}|${e.id}|${drawN}|${loaded}`;
    const hit = this.heldPlans.get(key);
    if (hit) return hit;
    const parts: UnitPart[] = [];
    const records: HeldPart[] = [];
    let offset = 0;
    for (const id of sources) {
      let raw = plans.loaded?.(id);
      if (!raw) {
        // loaded() must not start a fetch. Without this, the host of a merge
        // (nothing else asks for its file) stays pending and the districts never draw.
        plans.get(id, 1, false, null);
        return null;
      }
      const whole = wholeOwner(borders, id);
      let keep: number[] | null = null;
      if (whole === null) {
        const admin = plans.unitAdmin?.(id);
        if (!admin) {
          if (plans.adminFailed?.(id)) continue;
          return null;
        }
        keep = [];
        for (let k = 0; k < raw.n; k++) {
          const c = k < admin.length ? admin[k] : -1;
          if (c >= 0 && expandedOwner(borders, id, c) === e.id) keep.push(k);
        }
        if (!keep.length) continue;
      }
      const taken = keep ? takeUnits(raw, keep) : raw;
      if (taken.n < 1) continue;
      let collapsed = taken === raw ? this.regionCache.get(raw) : undefined;
      if (!collapsed) {
        collapsed = collapseRegions(taken);
        if (taken === raw) this.regionCache.set(raw, collapsed);
      }
      if (collapsed.n < 1) continue;
      records.push(heldPart(id, raw, taken, keep, collapsed, offset));
      parts.push({ state: id, units: collapsed, keep: Array.from({ length: collapsed.n }, (_, i) => i) });
      offset += collapsed.n;
    }
    if (!parts.length || offset < 1) return null;
    const seats = Math.min(n, offset, 2000);
    try {
      const merged = parts.length === 1 ? parts[0].units : mergeUnits(this.geo, e.id, parts).units;
      const plan = seats <= 1 ? wholePlan(merged, key) : seats === offset ? this.piecesPlan(merged, key) : buildPlan(this.geo, merged, seats, 0, 0, key, 1);
      heldByPlan.set(plan, records);
      const out = { plan, units: merged };
      if (this.heldPlans.size > 80) this.heldPlans.clear();
      this.heldPlans.set(key, out);
      return out;
    } catch {
      return null;
    }
  }

  /** The hand-drawn map for a place, as a plan on these units (null: none, or it no longer fits). */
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

  /** Any plan the engine made itself (edited states' and hand-drawn maps), by key. */
  planByKey(key: string): { plan: Plan; units: Units } | null {
    return this.hPlans.get(key) ?? this.autoPlans.get(key) ?? this.heldPlans.get(key) ?? this.editedPlanByKey(key);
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
    const P = s.parties.length;
    const votes = new Float64Array(eu.units.n * P);
    const sums = new Array<number>(P).fill(0);
    const donorVotes: Float64Array[] = [];
    for (const part of eu.parts) {
      const d = this.realState(part.state);
      if (!d) return null;
      const got = this.countPlace(d, s, this.model.shares(d, s), this.model.ballotScale(d, s));
      const c = got ? this.counts.get(this.countKey(d)) : undefined;
      if (!c) return null;
      donorVotes.push(c.votes);
    }
    eu.from.forEach((f, i) => {
      const src = donorVotes[f.part];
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
    return (this.bordersFor(s)?.list ?? this.entities).filter((e) => {
      if (e.kind === "expanded") return s.expanded;
      if (e.kind === "district") return s.chamber === "president";
      return true;
    });
  }

  apportion(s: Settings): Record<string, number> {
    this.use(s);
    // the 435-seat House of a past (or projected) decade is the real apportionment
    const exact = decadeSeats(this.decade);
    const b = this.bordersFor(s);
    // an edited map apportions from its own states' people (the real apportionment is for the real map)
    if (exact && Math.round(s.houseSize) === 435 && !s.expanded && !b) return { ...exact };
    const pops = Object.fromEntries(
      (b?.list ?? this.entities).filter((e) => e.kind === "state" || (s.expanded && e.kind === "expanded")).map((e) => [e.id, e.pop]),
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
      const t0 = this.model.baseTwoParty.get(e.id) ?? 0.5;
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
  private drawnPlan(e: EntityDef, n: number, s: Settings): { plan: Plan; units: Units } | undefined {
    // Expanded mode draws its own maps (see automaticPlan) instead of waiting on premade bundles.
    if (s.expanded && !this.edited(e)) return this.automaticPlan(e, n) ?? undefined;
    if (!this.plans || n < 1) return undefined;
    const seats = this.seatsAt435[e.id] ?? -1;
    const real0 = !s.expanded && s.houseSize === 435 && n === realDistricts(this.decade, e.id, seats);
    const congress = DECADES[this.decade].congress;
    const real: boolean | string = real0 && (congress ? `c${congress}` : this.decade === "2020");
    const group = planGroup(s.expanded, s.houseSize, n === this.curHouse[e.id] || real0, this.decade);
    return this.plans.get(e.id, n, real, group);
  }

  private districts(e: EntityDef, n: number, shares: number[], s: Settings, drawer: "R" | "D" | null, keep: boolean): { list: DistrictResult[]; drawn: boolean; key: string | null; pending: boolean } {
    const { a, b, sign } = this.axis(shares, s, drawer);
    if (a === b) return { list: Array.from({ length: n }, () => ({ shares: [], winner: a, margin: 1 })), drawn: true, key: null, pending: false };
    // Expanded mode: the automatic map, never a premade bundle. Waiting on those files is what
    // leaves a selected state on "loading districts" / "loading precinct shapes".
    if (s.expanded && this.geo && (e.kind === "state" || e.kind === "expanded") && !this.edited(e)) {
      const modelled = () => ({ list: this.stampDistricts(e, shares, s, districtResults(shares, s.parties, new Set(s.removed), this.offsets(e, n, s, sign), a, b, keep)), drawn: false, key: null, pending: false });
      const auto = this.automaticPlan(e, n);
      const hand = auto && n > 1 ? this.handPlan(e.id, n, auto.units, s) : null;
      const got = auto ? { plan: hand ?? auto.plan, units: auto.units } : null;
      if (got && got.plan.n > 1) {
        const ideo = this.districtIdeology(got.plan, got.units, e, s.baseline);
        // the precinct count, added up into these districts (regions are only how the map is drawn)
        const raw = e.kind === "expanded" ? this.plans?.loaded?.(e.id) : undefined;
        const counted = raw ? this.countFor(e, raw, shares) : null;
        if (counted && raw) {
          const list = got.units === raw ? this.districtsFromCount(got.plan, counted, ideo, keep) : this.districtsFromRegions(got.plan, got.units, counted, raw, ideo, keep);
          if (list) return { list: this.stampDistricts(e, shares, s, this.padToSeats(list, n, got.plan)), drawn: true, key: got.plan.key, pending: false };
        }
        const comps = s.advanced ? this.planComps(got.plan, got.units) : null;
        return { list: this.stampDistricts(e, shares, s, this.padToSeats(this.districtsByIdeology(e, ideo, s, shares, keep, comps), n, got.plan)), drawn: true, key: got.plan.key, pending: false };
      }
      if (got) return { list: this.stampDistricts(e, shares, s, this.padToSeats([atLarge(shares, keep, this.countFor(e, got.units, shares)?.counted)], n, got.plan)), drawn: true, key: got.plan.key, pending: false };
      return modelled();
    }
    if (s.expanded && this.edited(e) && e.kind === "expanded" && this.geo) {
      const got = this.expandedHeldPlan(e, n, s);
      if (got && got.plan.n > 1) {
        const ideo = this.districtIdeology(got.plan, got.units, e, s.baseline);
        const comps = s.advanced ? this.planComps(got.plan, got.units) : null;
        return { list: this.stampDistricts(e, shares, s, this.padToSeats(this.districtsByIdeology(e, ideo, s, shares, keep, comps), n, got.plan)), drawn: true, key: got.plan.key, pending: false };
      }
      if (got) return { list: this.stampDistricts(e, shares, s, this.padToSeats([atLarge(shares, keep, this.countFor(e, got.units, shares)?.counted)], n, got.plan)), drawn: true, key: got.plan.key, pending: false };
      return { list: this.stampDistricts(e, shares, s, districtResults(shares, s.parties, new Set(s.removed), this.offsets(e, n, s, sign), a, b, keep)), drawn: false, key: null, pending: true };
    }
    const real0 = !s.expanded && s.houseSize === 435 && n === realDistricts(this.decade, e.id, this.seatsAt435[e.id] ?? -1);
    const congress = DECADES[this.decade].congress;
    const real: boolean | string = real0 && (congress ? `c${congress}` : this.decade === "2020");
    const group = planGroup(s.expanded, s.houseSize, n === this.curHouse[e.id] || real0, this.decade);
    const edited = this.edited(e);
    const mappable = edited || (((e.kind === "state" && !!e.fips && !!this.geo?.byState.has(e.fips)) || e.kind === "expanded") && this.plans?.has?.(e.id, n, real, group) !== false && (e.kind === "state" || !!this.plans?.has));
    if (this.geo && this.plans && mappable) {
      const drawn = edited ? this.editedPlan(e, n) : this.plans.get(e.id, n, real, group);
      // a map drawn by hand in the editor wins, while it still fits the state's units and seats
      const hand = drawn && n > 1 ? this.handPlan(e.id, n, drawn.units, s) : null;
      const got = hand ? { plan: hand, units: drawn!.units } : drawn;
      if (got) {
        if (got.plan.n > 1) {
          const ideo = this.districtIdeology(got.plan, got.units, e, s.baseline);
          const counted = this.countFor(e, got.units, shares);
          if (counted) return { list: this.districtsFromCount(got.plan, counted, ideo, keep), drawn: true, key: got.plan.key, pending: false };
          const comps = s.advanced ? this.planComps(got.plan, got.units) : null;
          return { list: this.stampDistricts(e, shares, s, this.padToSeats(this.districtsByIdeology(e, ideo, s, shares, keep, comps), n, got.plan)), drawn: true, key: got.plan.key, pending: false };
        }
        // one district for the whole place: its vote is the statewide vote
        return { list: this.stampDistricts(e, shares, s, [atLarge(shares, keep, this.countFor(e, got.units, shares)?.counted)]), drawn: true, key: got.plan.key, pending: false };
      }
      return { list: this.stampDistricts(e, shares, s, districtResults(shares, s.parties, new Set(s.removed), this.offsets(e, n, s, sign), a, b, keep)), drawn: false, key: null, pending: true };
    }
    return { list: this.stampDistricts(e, shares, s, districtResults(shares, s.parties, new Set(s.removed), this.offsets(e, n, s, sign), a, b, keep)), drawn: false, key: null, pending: false };
  }

  /** Where a district was given its own divergence and the precinct count didn't already carry it. */
  private stampDistricts(e: EntityDef, shares: number[], s: Settings, list: DistrictResult[]): DistrictResult[] {
    if (!s.advanced || (!s.districtDiv?.[e.id] && !s.districtPref?.[e.id])) return list;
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
   */
  run(s: Settings, opts: { count?: boolean } = {}): RunResult {
    const doCount = opts.count !== false;
    this.use(s);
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

    // Rough district count to decide whether to keep per-district shares.
    const sizeOf = (e: EntityDef) => (s.chamber === "senate" ? 2 : e.kind === "district" ? 3 : (house[e.id] ?? 0) + (s.chamber === "president" ? 2 : 0));
    const districtTotal = entities.reduce((a, e) => a + sizeOf(e), 0);
    const keep = districtTotal <= KEEP_SHARES_LIMIT;

    // the country's share before any place is moved off it, so a state's +5 is five points above the country
    const rawShare = new Map<string, number[]>();
    const nation = new Array<number>(P).fill(0);
    let nationPop = 0;
    for (const e of entities) {
      const raw = this.modelShares(e, s);
      rawShare.set(e.id, raw);
      nationPop += e.pop;
      raw.forEach((v, j) => (nation[j] += v * e.pop));
    }
    const national = nation.map((v) => (nationPop > 0 ? v / nationPop : 0));

    const counted = new Array<number>(P).fill(0);
    let anyCounted = false;
    for (const e of entities) {
      // the model's statewide vote, then the precincts' own count of it when they're loaded
      let shares = rawShare.get(e.id) ?? this.modelShares(e, s);
      if (s.advanced && (s.stateDiv?.[e.id] || s.statePref?.[e.id])) {
        const pref = s.statePref?.[e.id];
        let delta: number[] | undefined;
        if (pref?.some((v) => v)) {
          const prep = this.model.prepare(e, s);
          const at = this.model.evaluate(prep, [...e.pos]);
          const moved = this.model.evaluate(prep, e.pos.map((v, k) => Math.max(-3.5, Math.min(3.5, v + pref[k]))));
          delta = moved.map((v, j) => v - at[j]);
        }
        shares = divergeFromState(national, s.parties, s.stateDiv?.[e.id], delta);
      }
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
      if (count && !(xtra > 0)) {
        shares = count.shares;
        anyCounted = true;
        count.counted.forEach((v, j) => (counted[j] += v));
      }
      popSum += e.pop;
      shares.forEach((v, j) => (votes[j] += v * e.pop));
      const { drawer, basis } = this.drawerFor(e, s);
      const seed = `${e.id}:${shares.map((v) => v.toFixed(3)).join(",")}`;
      let seats = new Array<number>(P).fill(0);
      let districts: DistrictResult[] | null = null;
      let listSeats: number[] | null = null;
      let overhang = 0;
      let drawn = false;
      let pKey: string | null = null;
      const winnerAll = (n: number) => {
        const w = pluralityIndex(shares, seed);
        if (w >= 0) seats[w] += n;
      };
      const fromDistricts = (n0: number) => {
        // a past decade's real map: some states elected members statewide, the rest by district
        const real = !s.expanded && Math.round(s.houseSize) === 435 && n0 === house[e.id] && e.kind === "state" && !this.bcur;
        const big = real ? atLargeSeats(this.decade, e.id) : 0;
        const n = real ? realDistricts(this.decade, e.id, n0) : n0;
        if (big > 0) winnerAll(big);
        if (n <= 0) {
          // the whole delegation elected statewide: shown as one statewide district (its seats are counted above)
          const one = this.geo && (this.edited(e) ? this.editedPlan(e, 1) : this.plans?.get(e.id, 1, false, null));
          districts = [atLarge(shares, keep, count?.counted)];
          drawn = !!one;
          pKey = one ? one.plan.key : null;
          return;
        }
        const r = this.districts(e, n, shares, s, drawer, keep);
        districts = r.list;
        drawn = r.drawn;
        pKey = r.key;
        if (r.pending) pending++;
        for (const d of r.list) if (d.winner >= 0) seats[d.winner]++;
      };

      if (s.chamber === "senate") {
        const n = 2;
        if (s.system === "pr") seats = proportional(shares, n, s.prFormula, threshold);
        else if (s.system === "parallel") {
          winnerAll(1);
          const l = proportional(shares, 1, s.prFormula, threshold);
          listSeats = l;
          seats = seats.map((v, j) => v + l[j]);
        } else if (s.system === "mmp") {
          winnerAll(1);
          const target = proportional(shares, n, s.prFormula, threshold);
          listSeats = seats.map((d, j) => Math.max(0, target[j] - d));
          seats = seats.map((d, j) => Math.max(d, target[j]));
          overhang = seats.reduce((a, b) => a + b, 0) - n;
        } else winnerAll(n);
      } else if (s.chamber === "president") {
        const hs = e.kind === "district" ? 1 : house[e.id];
        const ev = e.kind === "district" ? 3 : hs + 2;
        const districtMethod = s.system === "fptp" || (s.system === "wta" && s.splitMeNe && (e.id === "ME" || e.id === "NE"));
        if (s.system === "pr") seats = proportional(shares, ev, s.prFormula, threshold);
        else if (districtMethod && e.kind !== "district") {
          winnerAll(2);
          fromDistricts(hs);
        } else winnerAll(ev);
      } else {
        const n = house[e.id];
        if (s.system === "pr") seats = proportional(shares, n, s.prFormula, threshold);
        else if (s.system === "wta") winnerAll(n);
        else if (s.system === "fptp") fromDistricts(n);
        else {
          const nd = Math.ceil(n / 2);
          fromDistricts(nd);
          if (s.system === "parallel") {
            const l = proportional(shares, n - nd, s.prFormula, threshold);
            listSeats = l;
            seats = seats.map((d, j) => d + l[j]);
          } else {
            const target = proportional(shares, n, s.prFormula, threshold);
            listSeats = seats.map((d, j) => Math.max(0, target[j] - d));
            seats = seats.map((d, j) => Math.max(d, target[j]));
            overhang = seats.reduce((a, b) => a + b, 0) - n;
          }
        }
      }

      let max = 0;
      seats.forEach((v) => (max = Math.max(max, v)));
      const tied = max > 0 ? seats.map((v, j) => (v === max ? j : -1)).filter((j) => j >= 0) : [];
      seats.forEach((v, j) => (totals[j] += v));
      results.push({
        id: e.id,
        name: e.name,
        seats,
        total: seats.reduce((a, b) => a + b, 0),
        shares,
        districts,
        listSeats,
        overhang,
        plurality: tied.length === 1 ? tied[0] : -1,
        tiedParties: tied,
        drawer,
        drawerBasis: basis,
        drawn,
        planKey: pKey,
        ...(count ? { counted: count.counted } : {}),
        ...(tf !== 1 ? { turnout: tf } : {}),
      });
    }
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
