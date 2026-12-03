import type { DistrictResult, EntityDef, EntityResult, PartyDef, RunResult, Settings } from "./types.ts";
import { huntingtonHill } from "./apportion.ts";
import { VoteModel } from "./votes.ts";
import { districtResults, gerrymander, naturalOffsets, spreadFor } from "./districts.ts";
import { pluralityIndex, proportional } from "./allocate.ts";
import { REDISTRICTING_2021 } from "../data/redistricting.ts";
import { MAP_LEAN, planGroup } from "./defaults.ts";
import type { GeoData, Units } from "./geo.ts";
import type { Plan } from "./redistrict.ts";

export interface PlanProvider {
  /**
   * The premade plan for a place with n districts (and the units it is built
   * on), if loaded; otherwise starts loading it and returns undefined.
   * real: the actual 2024 congressional districts (435-seat House only).
   * group: the premade-map bundle this count belongs to (planGroup), when known.
   */
  get(place: string, n: number, real: boolean, group?: string | null): { plan: Plan; units: Units } | undefined;
  /** whether a premade plan exists at all (else the statistical districts are final) */
  has?(place: string, n: number, real: boolean, group?: string | null): boolean;
}

export const planKey = (place: string, n: number, real: boolean) => `${place}|${n}${real ? "|real" : ""}`;

/** Keep per-district vote shares only when the whole run has at most this many districts. */
const KEEP_SHARES_LIMIT = 20000;

/** The single district of an at-large place: the statewide vote. */
function atLarge(sharesPct: number[], keep: boolean): DistrictResult {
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
  return { shares: keep ? sharesPct.map((v) => v / 100) : [], winner: top > 0 ? w : -1, margin: top - second };
}

/** Areas inside a place (districts, counties, precincts) placed by ideology; see Simulator.areaIdeology. */
type Ideo = { pos: Float32Array; off: Float32Array; w: Float64Array; ok: Uint8Array };

export class Simulator {
  readonly model: VoteModel;
  readonly entities: EntityDef[];
  private seatsAt435: Record<string, number>;
  private offsetCache = new Map<string, number[]>();
  geo: GeoData | null = null;
  plans: PlanProvider | null = null;

  /** Forget everything derived (district shapes' fits, map offsets): the next run starts fresh. */
  reset() {
    this.offsetCache.clear();
    this.ideoCache = new WeakMap();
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
    const hit = byMode.get(baseline);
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
    byMode.set(baseline, out);
    return out;
  }

  /** A plan's districts, as areas (see areaIdeology). */
  districtIdeology(plan: Plan, u: Units, e: EntityDef, baseline: Settings["baseline"]): Ideo {
    const cached = this.ideoCache.get(plan)?.get(baseline);
    if (cached) return cached;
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
  private fitAreas(e: EntityDef, ideo: Ideo, s: Settings, stateShares: number[]): Float64Array {
    const n = ideo.w.length;
    const P = s.parties.length;
    const prep = this.model.prepare(e, s);
    const S = stateShares.map((v) => v / 100);
    const sh = new Float64Array(n * P);
    for (let q = 0; q < n; q++) {
      if (!ideo.ok[q]) {
        for (let j = 0; j < P; j++) sh[q * P + j] = S[j];
        continue;
      }
      const v = this.model.evaluate(prep, [ideo.pos[q * 3], ideo.pos[q * 3 + 1], ideo.pos[q * 3 + 2]], true, [ideo.off[q * 3], ideo.off[q * 3 + 1], ideo.off[q * 3 + 2]]);
      for (let j = 0; j < P; j++) sh[q * P + j] = v[j] / 100;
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
  private districtsByIdeology(e: EntityDef, ideo: Ideo, s: Settings, stateShares: number[], keep: boolean): DistrictResult[] {
    const n = ideo.w.length;
    const P = s.parties.length;
    const sh = this.fitAreas(e, ideo, s, stateShares);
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
  countyShares(e: EntityDef, s: Settings, stateShares: number[], geo: GeoData | null = this.geo): Map<number, { s: number[]; w: number }> {
    const out = new Map<number, { s: number[]; w: number }>();
    const ids = e.fips && geo ? geo.byState.get(e.fips) : undefined;
    if (!geo || !ids?.length) return out;
    const cs = ids.map((ci) => geo.counties[ci]);
    const ideo = this.areaIdeology(
      ids,
      e,
      s.baseline,
      cs.map((c) => c.d),
      cs.map((c) => c.r),
      cs.map((c) => c.t),
      cs.map((c) => c.pop),
      cs.map((c) => c.area),
    );
    const P = s.parties.length;
    const sh = this.fitAreas(e, ideo, s, stateShares);
    ids.forEach((ci, q) => out.set(ci, { s: Array.from(sh.subarray(q * P, q * P + P)), w: ideo.w[q] }));
    return out;
  }

  /** Current-scenario shares (fractions, [unit * P + party]) for each precinct of place e, by ideology. */
  unitShares(e: EntityDef, u: Units, s: Settings, stateShares: number[]): { s: Float64Array; w: Float64Array } {
    const ideo = this.areaIdeology(u, e, s.baseline, u.d, u.r, u.t, u.pop, u.area);
    return { s: this.fitAreas(e, ideo, s, stateShares), w: ideo.w };
  }

  constructor(entities: EntityDef[], builtins: PartyDef[]) {
    this.entities = entities;
    this.model = new VoteModel(entities, builtins);
    const usPops = Object.fromEntries(entities.filter((e) => e.kind === "state").map((e) => [e.id, e.pop]));
    this.seatsAt435 = huntingtonHill(usPops, 435);
    const perSeat = 331108434 / 435;
    for (const e of entities) if (e.kind === "expanded") this.seatsAt435[e.id] = Math.max(1, Math.round(e.pop / perSeat));
  }

  inPlay(s: Settings): EntityDef[] {
    return this.entities.filter((e) => {
      if (e.kind === "expanded") return s.expanded;
      if (e.kind === "district") return s.chamber === "president";
      return true;
    });
  }

  apportion(s: Settings): Record<string, number> {
    const pops = Object.fromEntries(
      this.entities.filter((e) => e.kind === "state" || (s.expanded && e.kind === "expanded")).map((e) => [e.id, e.pop]),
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
    const key = `${e.id}|${n}|${drawerSign}`;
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

  private districts(e: EntityDef, n: number, shares: number[], s: Settings, drawer: "R" | "D" | null, keep: boolean): { list: DistrictResult[]; drawn: boolean; key: string | null; pending: boolean } {
    const { a, b, sign } = this.axis(shares, s, drawer);
    if (a === b) return { list: Array.from({ length: n }, () => ({ shares: [], winner: a, margin: 1 })), drawn: true, key: null, pending: false };
    const real = !s.expanded && s.houseSize === 435 && n === (this.seatsAt435[e.id] ?? -1);
    const group = planGroup(s.expanded, s.houseSize, n === this.curHouse[e.id]);
    const mappable = ((e.kind === "state" && !!e.fips && !!this.geo?.byState.has(e.fips)) || e.kind === "expanded") && this.plans?.has?.(e.id, n, real, group) !== false && (e.kind === "state" || !!this.plans?.has);
    if (this.geo && this.plans && mappable) {
      const got = this.plans.get(e.id, n, real, group);
      if (got) {
        if (got.plan.n > 1) {
          const ideo = this.districtIdeology(got.plan, got.units, e, s.baseline);
          return { list: this.districtsByIdeology(e, ideo, s, shares, keep), drawn: true, key: got.plan.key, pending: false };
        }
        // one district for the whole place: its vote is the statewide vote
        return { list: [atLarge(shares, keep)], drawn: true, key: got.plan.key, pending: false };
      }
      return { list: districtResults(shares, s.parties, new Set(s.removed), this.offsets(e, n, s, sign), a, b, keep), drawn: false, key: null, pending: true };
    }
    return { list: districtResults(shares, s.parties, new Set(s.removed), this.offsets(e, n, s, sign), a, b, keep), drawn: false, key: null, pending: false };
  }

  run(s: Settings): RunResult {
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

    for (const e of entities) {
      const shares = this.model.shares(e, s);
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
      const fromDistricts = (n: number) => {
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
    };
  }
}
