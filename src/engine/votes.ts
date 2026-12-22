import { affinityMatrix, appeal, applyBaseTurnout, groupShares, groupTurnoutTouched, issueScale, reweightComp, stanceDistance } from "./issues.ts";
import { ISSUES, NCAT } from "../data/issues.ts";
import { stateComposition } from "../data/demography.ts";
import { barredIn } from "./ballot.ts";
import { decadeOf } from "../data/decades.ts";
import { slateKey } from "../data/eras.ts";
import { issueWeight as issueWeightOf } from "./issues.ts";
/**
 * Vote-share model: a spatial (ideology) mixed-logit model anchored to real
 * results.
 *
 * Each state is a cloud of K quasi-random voters around its ideology centre.
 * A voter's utility for a party falls with importance-weighted squared
 * distance in (economic, diplomatic, cultural) space, plus a per-state party
 * constant α. The α's are fitted so the default parties reproduce the
 * certified 2024 result exactly. Any change (moving a party, removing one,
 * adding one, changing the two-party squeeze) then moves votes the way the
 * spatial model says, starting from reality instead of from a guess.
 *
 * Removing a party drops it from every voter's choice set, so its voters go to
 * whichever remaining parties *they* are closest to — no fixed transfer rule.
 *
 * "Ideology only" drops the per-state constants: every party has one national
 * constant (Democrats and Republicans level), and each place sits on the line
 * between the two big parties where its own lean puts it, keeping its own
 * offset off that line. Third parties and new parties are then judged on
 * ideology alone, while each state keeps a realistic two-party balance. The
 * Expanded places, which have no 2024 result, always work this way.
 *
 * "2026 midterms" fits the same per-state constants to each state's 2026 House
 * vote instead. DC and the Expanded places, with no House vote, move from their
 * usual lean by the national two-party swing.
 */
import type { EntityDef, PartyDef, Settings, Vec3 } from "./types.ts";
import { halton, invNorm } from "./math.ts";
import { house2026 } from "../data/midterm2026.ts";

const K = 64;
const SPREAD = 2.5;
const BETA = 0.07;
/** logit-scale advantage of "major" status, multiplied by settings.majorEffect */
export const MAJOR_DELTA = 1.2;
const DEFAULT_MAJORS = new Set(["D", "R"]);
/** how far (logit scale) a state's openness to new parties may differ from the typical state */
export const NEW_PARTY_BAND = 1;

const VOTERS: [number, number, number][] = Array.from({ length: K }, (_, i) => [
  invNorm(halton(i, 2)) * SPREAD,
  invNorm(halton(i, 3)) * SPREAD,
  invNorm(halton(i, 5)) * SPREAD,
]);

type Alpha = Record<string, number>;

/** how much an axis matters to a place's voters: by size, never below 0.5 */
const weight = (v: number) => Math.max(0.5, Math.abs(v));
const logit = (p: number) => Math.log(p / (1 - p));
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/** a place's lean as a two-party Democratic share (0–1), if it has one */
function leanOf(e: EntityDef): number | null {
  if (e.r2024) return e.r2024[0] / (e.r2024[0] + e.r2024[1]);
  return e.lean ?? null;
}

/** A smaller voter cloud for district-level work (thousands of districts per run). */
const VOTERS16 = VOTERS.slice(0, 16);

type Place = { pos: number[]; imp: number[] };

function rawShares(e: Place, parties: { pos: number[] }[], alpha: number[], voters = VOTERS): number[] {
  const n = parties.length;
  const out = new Array(n).fill(0);
  const u = new Array(n);
  const w0 = weight(e.imp[0]);
  const w1 = weight(e.imp[1]);
  const w2 = weight(e.imp[2]);
  for (const v of voters) {
    const x0 = e.pos[0] + v[0];
    const x1 = e.pos[1] + v[1];
    const x2 = e.pos[2] + v[2];
    let max = -Infinity;
    for (let j = 0; j < n; j++) {
      const p = parties[j].pos;
      const d = w0 * (x0 - p[0]) ** 2 + w1 * (x1 - p[1]) ** 2 + w2 * (x2 - p[2]) ** 2;
      u[j] = -BETA * d + alpha[j];
      if (u[j] > max) max = u[j];
    }
    let sum = 0;
    for (let j = 0; j < n; j++) {
      u[j] = Math.exp(u[j] - max);
      sum += u[j];
    }
    for (let j = 0; j < n; j++) out[j] += u[j] / sum;
  }
  for (let j = 0; j < n; j++) out[j] /= voters.length;
  return out;
}

/** Each voter's distance term for each party at a place (−BETA × weighted squared distance), the
 *  part of rawShares that doesn't depend on the constants: worked out once, a fit's 50-odd rounds
 *  only add the constants (the same sums in the same order, so the same numbers as rawShares). */
function distTerms(e: Place, parties: { pos: number[] }[], voters = VOTERS): Float64Array {
  const n = parties.length;
  const out = new Float64Array(voters.length * n);
  const w0 = weight(e.imp[0]);
  const w1 = weight(e.imp[1]);
  const w2 = weight(e.imp[2]);
  for (let i = 0; i < voters.length; i++) {
    const v = voters[i];
    const x0 = e.pos[0] + v[0];
    const x1 = e.pos[1] + v[1];
    const x2 = e.pos[2] + v[2];
    for (let j = 0; j < n; j++) {
      const p = parties[j].pos;
      const d = w0 * (x0 - p[0]) ** 2 + w1 * (x1 - p[1]) ** 2 + w2 * (x2 - p[2]) ** 2;
      out[i * n + j] = -BETA * d;
    }
  }
  return out;
}

/** rawShares from distTerms */
function sharesFrom(dt: Float64Array, n: number, alpha: number[]): number[] {
  const out = new Array(n).fill(0);
  const u = new Array(n);
  const m = dt.length / n;
  for (let i = 0; i < m; i++) {
    let max = -Infinity;
    for (let j = 0; j < n; j++) {
      u[j] = dt[i * n + j] + alpha[j];
      if (u[j] > max) max = u[j];
    }
    let sum = 0;
    for (let j = 0; j < n; j++) {
      u[j] = Math.exp(u[j] - max);
      sum += u[j];
    }
    for (let j = 0; j < n; j++) out[j] += u[j] / sum;
  }
  for (let j = 0; j < n; j++) out[j] /= m;
  return out;
}

/** what the later stages of a vote model need from the first */
interface Late {
  ids: string[];
  minorIdx: number[];
  natTarget: number[];
  wsum: number;
  two24: number;
  fit: (e: EntityDef, result: [number, number, number]) => { a: Alpha; target: number[] };
}

export class VoteModel {
  readonly builtins: PartyDef[];
  /** α fitted to 2024, per entity id (US states + DC) */
  private fitted = new Map<string, Alpha>();
  // Everything below is worked out the first time it's asked for: a map of the 50 states from 2024
  // needs only the 2024 fit, and doing it all up front froze a phone for seconds as the app started.
  private late: Late;
  private made2026: { fitted: Map<string, Alpha>; swing: number } | null = null;
  private madeIdeo: { alpha: Alpha; v: number[] } | null = null;
  private ideoPos = new Map<string, Vec3 | undefined>();
  private ideoPos2026 = new Map<string, Vec3 | undefined>();
  private twoParty = new Map<string, number>();
  /** α fitted to the 2026 House vote (US states; DC by the national swing) */
  private get fitted2026() {
    return this.for2026().fitted;
  }
  /** national two-party swing from 2024 to the 2026 House vote, on the logit scale (+ = toward the Democrats) */
  get swing2026(): number {
    return this.for2026().swing;
  }
  /** "ideology only" (and the Expanded places): one national constant per party */
  get ideologyAlpha(): Alpha {
    return this.ideology().alpha;
  }
  /**
   * Typical minor-party constant across the states, per starting point. A new
   * party's constant in a state is the state's own minor-party constant held
   * within ±NEW_PARTY_BAND of this, so one state's odd third-party year (none
   * at all, or an unusually strong independent) doesn't decide a new party's
   * fate there.
   */
  private minorRef = new Map<Settings["baseline"], number | undefined>();
  private entities: EntityDef[];
  /** Advanced mode: per-place constants for the issue model, by place, starting point and slate */
  private advFit = new Map<string, Alpha>();
  /** Advanced mode, per slate: the default parties' appeal to each group, and the era's issue scale */
  private advEra = new Map<string, { u0: Float64Array; scale: number; nat: Float64Array }>();

  constructor(entities: EntityDef[], builtins: PartyDef[]) {
    this.builtins = builtins;
    this.entities = entities;
    const ids = builtins.map((p) => p.id);
    const minorIdx = ids.map((id, j) => (DEFAULT_MAJORS.has(id) ? -1 : j)).filter((j) => j >= 0);
    let wsum = 0;
    /** population-weighted national share each party gets from the 2024 fit */
    const natTarget = ids.map(() => 0);

    /** per-place constants that make the default parties reproduce `result` (% D, R, other) */
    const fit = (e: EntityDef, result: [number, number, number]) => {
      // Targets: D and R from the result; "other" split among minor parties by
      // their relative ideological appeal in this state.
      const dt = distTerms(e, builtins);
      const raw = sharesFrom(dt, ids.length, ids.map(() => 0));
      const minorRaw = minorIdx.reduce((a, j) => a + raw[j], 0);
      // a slate with real shares (seed) weights each minor party by the square of its national
      // result, so the year's third-party vote goes to the party that really won it
      const w = builtins.map((p) => (p.seed !== undefined ? Math.max(p.seed, 0.01) ** 2 : 1));
      const minorW = minorIdx.reduce((a, j) => a + raw[j] * w[j], 0);
      const target = ids.map((id, j) => {
        if (id === "D") return result[0] / 100;
        if (id === "R") return result[1] / 100;
        return minorIdx.length ? (result[2] / 100) * ((raw[j] * w[j]) / (minorW || minorRaw || 1)) : 0;
      });
      const alpha = ids.map(() => 0);
      for (let it = 0; it < 200; it++) {
        const s = sharesFrom(dt, ids.length, alpha);
        let err = 0;
        for (let j = 0; j < ids.length; j++) {
          const t = Math.max(target[j], 1e-6);
          alpha[j] += Math.log(t / Math.max(s[j], 1e-12));
          err = Math.max(err, Math.abs(s[j] - target[j]));
        }
        if (err < 2e-5) break;
      }
      const a: Alpha = {};
      ids.forEach((id, j) => (a[id] = alpha[j]));
      return { a, target };
    };

    let two24 = 0;
    for (const e of entities) {
      if (!e.r2024) continue;
      const { a, target } = fit(e, e.r2024);
      this.fitted.set(e.id, a);
      if (e.kind === "state") {
        target.forEach((t, j) => (natTarget[j] += t * e.pop));
        two24 += (e.r2024[0] / (e.r2024[0] + e.r2024[1])) * e.pop;
        wsum += e.pop;
      }
    }

    this.late = { ids, minorIdx, natTarget, wsum, two24, fit };
  }

  /** 2026: each state's House vote; the national swing moves everywhere else */
  private for2026() {
    if (this.made2026) return this.made2026;
    const { fit, two24, wsum } = this.late;
    const fitted = new Map<string, Alpha>();
    let vd = 0;
    let vr = 0;
    for (const e of this.entities) {
      const h = house2026(e.id);
      if (!h) continue;
      fitted.set(e.id, fit(e, h).a);
      vd += h[0] * e.pop;
      vr += h[1] * e.pop;
    }
    const swing = vd + vr > 0 ? logit(vd / (vd + vr)) - logit(two24 / wsum) : 0;
    for (const e of this.entities) {
      if (fitted.has(e.id) || !e.r2024) continue;
      const two = sigmoid(logit(e.r2024[0] / (e.r2024[0] + e.r2024[1])) + swing);
      const big = e.r2024[0] + e.r2024[1];
      fitted.set(e.id, fit(e, [big * two, big * (1 - two), e.r2024[2]]).a);
    }
    return (this.made2026 = { fitted, swing });
  }

  /** "ideology only": national constants, Democrats and Republicans level; minor parties fitted to
   *  their national totals while every place is re-placed on the D–R line by its lean */
  private ideology() {
    if (this.madeIdeo) return this.madeIdeo;
    const { ids, minorIdx, natTarget, wsum } = this.late;
    const builtins = this.builtins;
    const ideo = ids.map((id) => (DEFAULT_MAJORS.has(id) ? 0 : -3));
    // only the states count toward the national totals here; every place is placed after the fit
    const placedStates = this.entities.filter((e) => e.kind === "state" && leanOf(e) !== null);
    for (let it = 0; it < 40; it++) {
      const tot = ids.map(() => 0);
      for (const e of placedStates) {
        const pos = this.placeOnLine(e, leanOf(e)!, ideo);
        rawShares({ pos, imp: e.imp }, builtins, ideo).forEach((v, j) => (tot[j] += v * e.pop));
      }
      let err = 0;
      for (const j of minorIdx) {
        const share = tot[j] / wsum;
        const want = Math.max(natTarget[j] / wsum, 1e-6);
        ideo[j] += Math.log(want / Math.max(share, 1e-9));
        err = Math.max(err, Math.abs(share - want));
      }
      if (err < 5e-5) break;
    }
    const alpha: Alpha = {};
    ids.forEach((id, j) => (alpha[id] = ideo[j]));
    return (this.madeIdeo = { alpha, v: ideo });
  }

  /** "ideology only": a place's position, on the D–R line where its lean puts it (its own without a lean) */
  private ideoAt(e: EntityDef): Vec3 | undefined {
    if (!this.ideoPos.has(e.id)) {
      // by this world's own place of that id (an edited state sits where the real one does)
      const own = this.ownById().get(e.id);
      const lean = own ? leanOf(own) : null;
      this.ideoPos.set(e.id, own && lean !== null ? this.placeOnLine(own, lean, this.ideology().v) : undefined);
    }
    return this.ideoPos.get(e.id);
  }
  /** Expanded places for "2026 midterms": on the D–R line at their lean moved by the national swing */
  private ideoAt2026(e: EntityDef): Vec3 | undefined {
    if (!this.ideoPos2026.has(e.id)) {
      const own = this.ownById().get(e.id);
      const lean = own ? leanOf(own) : null;
      this.ideoPos2026.set(e.id, own && lean !== null ? this.placeOnLine(own, sigmoid(logit(lean) + this.swing2026), this.ideology().v) : undefined);
    }
    return this.ideoPos2026.get(e.id);
  }

  /** the typical minor party's constant across the states, for one starting point */
  private minorRefFor(mode: Settings["baseline"]): number | undefined {
    if (mode !== "2024" && mode !== "2026") return undefined;
    if (!this.minorRef.has(mode)) {
      const { ids, minorIdx } = this.late;
      const fits = mode === "2024" ? this.fitted : this.fitted2026;
      const medianMinor = (a: Alpha) => {
        const v = minorIdx.map((j) => a[ids[j]]).sort((x, y) => x - y);
        return v[Math.floor(v.length / 2)];
      };
      const v = this.entities.filter((e) => e.kind === "state" && fits.has(e.id)).map((e) => medianMinor(fits.get(e.id)!)).sort((x, y) => x - y);
      this.minorRef.set(mode, v.length ? v[Math.floor(v.length / 2)] : undefined);
    }
    return this.minorRef.get(mode);
  }

  /** a place's baseline two-party D share, used to draw the fixed district maps (undefined: not a place of this world) */
  baseTwoParty(id: string): number | undefined {
    const hit = this.twoParty.get(id);
    if (hit !== undefined) return hit;
    const e = this.ownById().get(id);
    if (!e) return undefined;
    const pl = this.placeFor(e, "2024");
    const s = rawShares({ pos: pl.pos, imp: e.imp }, this.builtins, this.late.ids.map((k) => pl.alpha[k]));
    const v = s[0] / (s[0] + s[1]);
    this.twoParty.set(id, v);
    return v;
  }

  private own: Map<string, EntityDef> | null = null;
  private ownById() {
    return (this.own ??= new Map(this.entities.map((e) => [e.id, e])));
  }

  /**
   * Where place e sits for "ideology only": on the line from the Democrats to
   * the Republicans at the point where the default parties, with the national
   * constants `alpha`, give it two-party Democratic share `lean`, plus its own
   * offset off that line.
   */
  private placeOnLine(e: EntityDef, lean: number, alpha: number[]): Vec3 {
    const ps = this.builtins;
    const iD = ps.findIndex((p) => p.id === "D");
    const iR = ps.findIndex((p) => p.id === "R");
    const D = ps[iD].pos;
    const R = ps[iR].pos;
    const dir = [0, 1, 2].map((k) => R[k] - D[k]);
    const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const u = dir.map((v) => v / len);
    const along = [0, 1, 2].reduce((a, k) => a + (e.pos[k] - D[k]) * u[k], 0);
    const perp = [0, 1, 2].map((k) => e.pos[k] - (D[k] + along * u[k]));
    const at = (t: number) => [0, 1, 2].map((k) => D[k] + t * len * u[k] + perp[k]) as Vec3;
    const over = (t: number) => {
      const sh = rawShares({ pos: at(t), imp: e.imp }, ps, alpha);
      return sh[iD] / (sh[iD] + sh[iR]) - lean;
    };
    // The answer is a bisection of [-1.5, 2.5] in 28 halvings. The crossing itself is found first in
    // a handful of evaluations (regula falsi, Illinois), so the halvings needn't evaluate the model
    // unless they land right on it: the same point, bit for bit, in a third of the time.
    let lo = -1.5;
    let hi = 2.5;
    let a = lo, b = hi, fa = over(a), fb = over(b);
    let sure = fa > 0 && fb <= 0;
    let x = 0;
    if (sure) {
      let side = 0;
      sure = false;
      for (let it = 0; it < 24; it++) {
        x = (a * fb - b * fa) / (fb - fa);
        const fx = over(x);
        if (Math.abs(fx) < 1e-14 || b - a < 1e-11) {
          sure = true;
          break;
        }
        if (fx > 0) {
          a = x;
          fa = fx;
          if (side === 1) fb /= 2;
          side = 1;
        } else {
          b = x;
          fb = fx;
          if (side === -1) fa /= 2;
          side = -1;
        }
      }
    }
    for (let it = 0; it < 28; it++) {
      const mid = (lo + hi) / 2;
      const more = sure && Math.abs(mid - x) > 1e-7 ? mid < x : over(mid) > 0;
      if (more) lo = mid;
      else hi = mid;
    }
    return at((lo + hi) / 2);
  }

  /** the position and party constants a place votes from */
  private placeFor(e: EntityDef, baseline: Settings["baseline"]): { pos: Vec3; alpha: Alpha } {
    if (baseline === "2024" && this.fitted.has(e.id)) return { pos: e.pos, alpha: this.fitted.get(e.id)! };
    if (baseline === "2026") {
      if (this.fitted2026.has(e.id)) return { pos: e.pos, alpha: this.fitted2026.get(e.id)! };
      return { pos: this.ideoAt2026(e) ?? this.ideoAt(e) ?? e.pos, alpha: this.ideologyAlpha };
    }
    return { pos: this.ideoAt(e) ?? e.pos, alpha: this.ideologyAlpha };
  }

  /** a place's voter makeup for the issue model (the nation's average where it has none of its own) */
  private compOf(e: EntityDef, decade: string): Float64Array {
    return stateComposition(e.id, decade) ?? this.natComp(decade);
  }

  private natCache = new Map<string, Float64Array>();
  /** the nation's voter makeup in a decade (states weighted by population) */
  natComp(decade: string): Float64Array {
    let nat = this.natCache.get(decade);
    if (nat) return nat;
    nat = new Float64Array(NCAT);
    let W = 0;
    for (const e of this.entities) {
      if (e.kind !== "state") continue;
      const c = stateComposition(e.id, decade);
      if (!c) continue;
      for (let k = 0; k < NCAT; k++) nat[k] += c[k] * e.pop;
      W += e.pop;
    }
    if (W) for (let k = 0; k < NCAT; k++) nat[k] /= W;
    this.natCache.set(decade, nat);
    return nat;
  }

  /** the era's default appeal and scale for Advanced mode */
  era(decade: string, slate: string) {
    const key = `${decade}|${slate}`;
    let v = this.advEra.get(key);
    if (!v) {
      const nat = this.natComp(decade);
      v = { u0: appeal(this.builtins, slate, ISSUES.map(() => 1), false), scale: issueScale(this.builtins, slate, nat), nat };
      this.advEra.set(key, v);
    }
    return v;
  }

  /** Advanced mode's per-place constants: the default parties, by issue appeal alone, reproduce the place's result. */
  private advancedAlpha(e: EntityDef, baseline: Settings["baseline"], decade: string, slate: string): Alpha {
    const key = `${e.id}|${baseline}|${decade}|${slate}`;
    const hit = this.advFit.get(key);
    if (hit) return hit;
    const pl = this.placeFor(e, baseline);
    const ids = this.builtins.map((p) => p.id);
    const target = rawShares({ pos: pl.pos, imp: e.imp }, this.builtins, ids.map((id) => pl.alpha[id]));
    const { u0, scale } = this.era(decade, slate);
    const comp = this.compOf(e, decade);
    const alpha = target.map((t) => Math.log(Math.max(t, 1e-6)));
    for (let it = 0; it < 300; it++) {
      const sh = groupShares(comp, alpha, u0, scale);
      let err = 0;
      for (let j = 0; j < ids.length; j++) {
        alpha[j] += Math.log(Math.max(target[j], 1e-6) / Math.max(sh[j], 1e-12));
        err = Math.max(err, Math.abs(sh[j] - target[j]));
      }
      if (err < 2e-5) break;
    }
    const a: Alpha = {};
    ids.forEach((id, j) => (a[id] = alpha[j]));
    this.advFit.set(key, a);
    return a;
  }

  /** Per-scenario setup for one place: active parties and their constants. With `spatial`, always the
   *  ideology-axes model (Advanced mode uses it, with the axes held at the defaults, for where in a state each party is strong). */
  prepare(e: EntityDef, s: Settings, spatial = false) {
    const place = this.placeFor(e, s.baseline);
    const decade = decadeOf(s.decade).id;
    const slate = slateKey(decade, s.year);
    const adv = s.advanced && !spatial;
    const base = adv ? this.advancedAlpha(e, s.baseline, decade, slate) : place.alpha;
    const minors = this.builtins.filter((p) => !DEFAULT_MAJORS.has(p.id)).map((p) => base[p.id]).sort((a, b) => a - b);
    const med = minors[Math.floor(minors.length / 2)];
    const ref = base === this.ideologyAlpha || adv ? undefined : this.minorRefFor(s.baseline);
    const customAlpha = ref === undefined ? med : ref + Math.max(-NEW_PARTY_BAND, Math.min(NEW_PARTY_BAND, med - ref));
    const removed = new Set(s.removed);
    for (const p of s.parties) if (!removed.has(p.id) && barredIn(p, e.id, s)) removed.add(p.id);
    const active = s.parties.filter((p) => !removed.has(p.id));
    const { majors, inherits } = effectiveMajors(s.parties, s.majors, removed, s.heirs, adv ? stanceDistance : undefined);
    const alpha = active.map((p) => {
      const heir = inherits.get(p.id);
      const a0 = heir ? Math.max(base[heir] ?? customAlpha, base[p.id] ?? customAlpha) : base[p.id] ?? customAlpha;
      const v = majors.has(p.id) ? 1 : -1;
      const v0 = DEFAULT_MAJORS.has(p.id) || heir ? 1 : -1;
      return a0 + MAJOR_DELTA * (s.majorEffect * v - v0);
    });
    // Advanced mode: each voter group's appeal for the active parties, from their issue stances and the weights.
    // Group turnout reweights the makeup here; the historical fit above stays on the raw composition.
    const rw = adv ? reweightComp(this.compOf(e, decade), s) : null;
    const issue = adv ? { u: appeal(active, slate, ISSUES.map((iss) => issueWeightOf(s, iss)), true), scale: this.era(decade, slate).scale, comp: rw!.comp, demo: rw!.factor, aff: affinityMatrix(active) } : null;
    const index = s.parties.map((p) => active.findIndex((a) => a.id === p.id));
    // which active party carries the Democratic / Republican district constant
    const heirOf = (id: string) => (removed.has(id) ? [...inherits.entries()].find(([, gone]) => gone === id)?.[0] : id);
    const offD = active.findIndex((p) => p.id === heirOf("D"));
    const offR = active.findIndex((p) => p.id === heirOf("R"));
    const known = new Set(this.builtins.map((p) => p.id));
    const fresh = active.map((p) => !known.has(p.id) && !inherits.has(p.id));
    return { e, s, removed, active, alpha, index, offD, offR, fresh, pos: place.pos, issue };
  }

  /** Vote shares in % at a position (default: the place's own centre). */
  evaluate(prep: ReturnType<VoteModel["prepare"]>, pos?: number[], small = false, off?: [number, number, number]): number[] {
    const { e, s, removed, active, index, offD, offR } = prep;
    let alpha = prep.alpha;
    if (off) {
      // a new party takes the area's third-party offset only within the same band as its state constant
      const offNew = Math.max(-NEW_PARTY_BAND, Math.min(NEW_PARTY_BAND, off[2]));
      alpha = alpha.map((a, j) => a + (j === offD ? off[0] : j === offR ? off[1] : prep.fresh[j] ? offNew : off[2]));
    }
    const sh = !active.length ? [] : prep.issue ? groupShares(prep.issue.comp, alpha, prep.issue.u, prep.issue.scale, prep.issue.aff) : rawShares({ pos: pos ?? prep.pos, imp: e.imp }, active, alpha, small ? VOTERS16 : VOTERS);
    const out = index.map((k) => (k >= 0 ? sh[k] * 100 : 0));
    const home = s.homeSwing?.[e.id];
    const tweaks = home ? Object.fromEntries([...new Set([...Object.keys(s.tweaks), ...Object.keys(home)])].map((id) => [id, (s.tweaks[id] ?? 0) + (home[id] ?? 0)])) : s.tweaks;
    return applySwing(out, s.parties, tweaks, removed);
  }

  /** Statewide vote shares in %, aligned with settings.parties. Party-base turnout is applied here, after swing, so area patterns are not counted twice. */
  shares(e: EntityDef, s: Settings): number[] {
    const raw = this.evaluate(this.prepare(e, s));
    return applyBaseTurnout(raw, s.parties, s).shares;
  }

  /**
   * How many ballots a place casts against the usual turnout. 1 when Advanced mode is off or every
   * multiplier is ×1. Demographic turnout and each party's own turnout multiply.
   */
  ballotScale(e: EntityDef, s: Settings): number {
    if (!s.advanced || (!groupTurnoutTouched(s) && !s.baseTurnout)) return 1;
    const prep = this.prepare(e, s);
    const demo = prep.issue?.demo ?? 1;
    const pf = applyBaseTurnout(this.evaluate(prep), s.parties, s).factor;
    const f = demo * pf;
    return Math.abs(f - 1) < 1e-9 ? 1 : f;
  }

  /**
   * Ideology position for a district inside place e. Along the Democratic–
   * Republican line it sits by its own 2024 vote (a 70% Democratic district is
   * 30% of the way from the Democrats to the Republicans); off that line it keeps
   * its state's offset; a population-density prior shifts the cultural axis.
   */
  districtPosition(e: EntityDef, demShare2p: number, cult: number): Vec3 {
    const ps = this.builtins;
    const D = ps.find((p) => p.id === "D")!.pos;
    const R = ps.find((p) => p.id === "R")!.pos;
    const dir = [0, 1, 2].map((k) => R[k] - D[k]);
    const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const u = dir.map((v) => v / len);
    const along = [0, 1, 2].reduce((a, k) => a + (e.pos[k] - D[k]) * u[k], 0);
    const perp = [0, 1, 2].map((k) => e.pos[k] - (D[k] + along * u[k]));
    const t = Math.min(1, Math.max(0, demShare2p));
    return [0, 1, 2].map((k) => Math.max(-3.5, Math.min(3.5, D[k] + (1 - t) * len * u[k] + perp[k] + (k === 2 ? cult : 0)))) as Vec3;
  }

  /**
   * Per-district constants for the two big parties so that, at the district's
   * position, the default parties reproduce its 2024 Democratic and Republican
   * shares (`d`, `r` as fractions of all votes). Same idea as the statewide fit.
   * "Ideology only" fits just the balance between the two (the district's lean)
   * and leaves third parties to ideology.
   */
  districtOffsets(e: EntityDef, baseline: Settings["baseline"], pos: Vec3, d: number, r: number): [number, number, number] {
    const base = this.placeFor(e, baseline).alpha;
    const ps = this.builtins;
    const iD = ps.findIndex((p) => p.id === "D");
    const iR = ps.findIndex((p) => p.id === "R");
    const tD = Math.max(1e-4, d);
    const tR = Math.max(1e-4, r);
    const tM = Math.max(1e-4, 1 - d - r);
    let oD = 0;
    let oR = 0;
    let oM = 0;
    if (baseline === "ideology") {
      let gap = 0;
      for (let it = 0; it < 8; it++) {
        const alpha = ps.map((p, j) => base[p.id] + (j === iD ? gap / 2 : j === iR ? -gap / 2 : 0));
        const sh = rawShares({ pos, imp: e.imp }, ps, alpha, VOTERS16);
        const step = Math.log(tD / tR) - Math.log(Math.max(sh[iD], 1e-9) / Math.max(sh[iR], 1e-9));
        gap += step;
        if (Math.abs(step) < 1e-4) break;
      }
      return [gap / 2, -gap / 2, 0];
    }
    for (let it = 0; it < 10; it++) {
      const alpha = ps.map((p, j) => base[p.id] + (j === iD ? oD : j === iR ? oR : oM));
      const sh = rawShares({ pos, imp: e.imp }, ps, alpha, VOTERS16);
      const sM = sh.reduce((a, v, j) => (j === iD || j === iR ? a : a + v), 0);
      const eD = Math.log(tD / Math.max(sh[iD], 1e-9));
      const eR = Math.log(tR / Math.max(sh[iR], 1e-9));
      const eM = Math.log(tM / Math.max(sM, 1e-9));
      oD += eD;
      oR += eR;
      oM += eM;
      if (Math.abs(eD) + Math.abs(eR) + Math.abs(eM) < 1e-4) break;
    }
    return [oD, oR, oM];
  }
}

/**
 * Major-party status after removals: when a major party is removed, the party
 * system re-forms around the closest remaining party (Duverger's law): that
 * party takes over the removed party's structural position (its fitted
 * constant: ballot access, habit, donors) while keeping its own ideology, so
 * the removed party's voters split by ideological distance.
 */
export function effectiveMajors(parties: PartyDef[], majors: string[], removed: Set<string>, heirs?: Record<string, string>, distance?: (a: PartyDef, b: PartyDef) => number) {
  const out = new Set(majors.filter((id) => !removed.has(id)));
  /** heir id -> removed major whose structural position it takes over */
  const inherits = new Map<string, string>();
  for (const id of majors) {
    if (!removed.has(id)) continue;
    const gone = parties.find((p) => p.id === id);
    if (!gone) continue;
    let best: PartyDef | null = null;
    let bestD = Infinity;
    // a named heir (a party template's choice) wins if it's on the ballot and not already major
    const named = heirs?.[id] ? parties.find((p) => p.id === heirs[id] && !removed.has(p.id) && !out.has(p.id)) : undefined;
    if (named) {
      out.add(named.id);
      inherits.set(named.id, id);
      continue;
    }
    for (const p of parties) {
      if (removed.has(p.id) || out.has(p.id)) continue;
      const d = distance ? distance(p, gone) : (p.pos[0] - gone.pos[0]) ** 2 + (p.pos[1] - gone.pos[1]) ** 2 + (p.pos[2] - gone.pos[2]) ** 2;
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) {
      out.add(best.id);
      inherits.set(best.id, id);
    }
  }
  return { majors: out, inherits };
}

/**
 * Uniform national swing: each tweaked party gains/loses its points in every
 * state (floored at 0); the net change is taken proportionally from the
 * untweaked parties. Result renormalised to 100.
 */
export function applySwing(shares: number[], parties: PartyDef[], tweaks: Record<string, number>, removed: Set<string>): number[] {
  const out = shares.slice();
  let net = 0;
  const tweaked = new Set<number>();
  parties.forEach((p, j) => {
    const t = tweaks[p.id] ?? 0;
    if (!t || removed.has(p.id)) return;
    const after = Math.max(0, out[j] + t);
    net += after - out[j];
    out[j] = after;
    tweaked.add(j);
  });
  if (Math.abs(net) > 1e-9) {
    let pool = 0;
    out.forEach((v, j) => {
      if (!tweaked.has(j) && !removed.has(parties[j].id)) pool += v;
    });
    if (pool > 0) {
      out.forEach((v, j) => {
        if (!tweaked.has(j) && !removed.has(parties[j].id)) out[j] = Math.max(0, v - net * (v / pool));
      });
    }
  }
  const total = out.reduce((a, b) => a + b, 0);
  return total > 0 ? out.map((v) => (v / total) * 100) : out;
}
