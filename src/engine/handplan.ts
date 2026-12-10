// Tools for district maps drawn by hand in the borders editor: per-district figures, a population
// balancer that keeps districts in one piece, and filling land left with no state.
import type { GeoData, Units } from "./geo.ts";
import type { EntityDef } from "./types.ts";
import { moveCounties, type BorderMap, type Borders } from "./borders.ts";

export interface DistrictStat {
  pop: number;
  /** share off the ideal population (0.01 = 1% over, -0.01 = 1% under) */
  dev: number;
  /** separate pieces (1 = contiguous; 0 = empty) */
  pieces: number;
  /** 0–1, 1 for a circle: area² / (2π × moment of inertia about its centre) */
  compact: number;
  /** 2024 vote: Democratic minus Republican share, in points */
  lean: number;
}

/** Figures for every district of a hand-drawn map. */
export function districtStats(u: Units, assign: ArrayLike<number>, n: number): DistrictStat[] {
  const pop = new Float64Array(n);
  const area = new Float64Array(n);
  const cx = new Float64Array(n);
  const cy = new Float64Array(n);
  const dv = new Float64Array(n);
  const rv = new Float64Array(n);
  const tv = new Float64Array(n);
  for (let i = 0; i < u.n; i++) {
    const d = assign[i];
    if (d < 0 || d >= n) continue;
    pop[d] += u.pop[i];
    const a = Math.max(1e-9, u.area[i]);
    area[d] += a;
    cx[d] += u.x[i] * a;
    cy[d] += u.y[i] * a;
    dv[d] += u.d[i];
    rv[d] += u.r[i];
    tv[d] += u.t[i];
  }
  const inertia = new Float64Array(n);
  for (let d = 0; d < n; d++)
    if (area[d] > 0) {
      cx[d] /= area[d];
      cy[d] /= area[d];
    }
  for (let i = 0; i < u.n; i++) {
    const d = assign[i];
    if (d < 0 || d >= n) continue;
    const a = Math.max(1e-9, u.area[i]);
    inertia[d] += a * ((u.x[i] - cx[d]) ** 2 + (u.y[i] - cy[d]) ** 2) + (a * a) / (2 * Math.PI);
  }
  const total = pop.reduce((s, x) => s + x, 0);
  const ideal = total / Math.max(1, n);
  const pieces = countPieces(u, assign, n);
  return Array.from({ length: n }, (_, d) => ({
    pop: pop[d],
    dev: ideal > 0 ? (pop[d] - ideal) / ideal : 0,
    pieces: pieces[d],
    compact: inertia[d] > 0 ? Math.min(1, (area[d] * area[d]) / (2 * Math.PI * inertia[d])) : 0,
    lean: tv[d] > 0 ? ((dv[d] - rv[d]) / tv[d]) * 100 : 0,
  }));
}

/** Connected pieces of each district, by unit borders. */
export function countPieces(u: Units, assign: ArrayLike<number>, n: number): number[] {
  const out = new Array<number>(n).fill(0);
  const seen = new Uint8Array(u.n);
  const stack: number[] = [];
  for (let s = 0; s < u.n; s++) {
    const d = assign[s];
    if (seen[s] || d < 0 || d >= n || u.pop[s] <= 0 && u.area[s] <= 0) continue;
    out[d]++;
    seen[s] = 1;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      for (let a = u.adj0[i]; a < u.adj0[i + 1]; a++) {
        const j = u.adj[a];
        if (!seen[j] && assign[j] === d) {
          seen[j] = 1;
          stack.push(j);
        }
      }
    }
  }
  return out;
}

/** Would district d stay in one piece without unit k? (searches only d's units) */
function staysWhole(u: Units, assign: Int32Array, d: number, k: number): boolean {
  let start = -1;
  for (let a = u.adj0[k]; a < u.adj0[k + 1]; a++) if (assign[u.adj[a]] === d) {
    start = u.adj[a];
    break;
  }
  if (start < 0) return true; // k was on its own
  // every neighbour of k inside d must be reachable from the first one without passing k
  const want = new Set<number>();
  for (let a = u.adj0[k]; a < u.adj0[k + 1]; a++) if (assign[u.adj[a]] === d) want.add(u.adj[a]);
  const seen = new Set<number>([k, start]);
  const stack = [start];
  want.delete(start);
  let steps = 0;
  while (stack.length && want.size) {
    const i = stack.pop()!;
    if (++steps > 20000) return false;
    for (let a = u.adj0[i]; a < u.adj0[i + 1]; a++) {
      const j = u.adj[a];
      if (seen.has(j) || assign[j] !== d) continue;
      seen.add(j);
      want.delete(j);
      stack.push(j);
    }
  }
  return want.size === 0;
}

/**
 * Even out district populations by moving units across district lines, never splitting a district
 * into pieces. Stops at `tol` (largest deviation) or when nothing more helps. Returns a new map.
 */
export function balanceAssign(u: Units, assign0: ArrayLike<number>, n: number, tol = 0.005, maxSteps = 20000): Int32Array {
  const assign = Int32Array.from(assign0);
  const pop = new Float64Array(n);
  for (let i = 0; i < u.n; i++) if (assign[i] >= 0) pop[assign[i]] += u.pop[i];
  const ideal = pop.reduce((s, x) => s + x, 0) / Math.max(1, n);
  if (ideal <= 0) return assign;
  const tried = new Set<number>();
  for (let step = 0; step < maxSteps; step++) {
    // the district furthest from the ideal, either way
    let worst = -1;
    let wv = tol * ideal;
    for (let d = 0; d < n; d++) {
      const v = Math.abs(pop[d] - ideal);
      if (v > wv && !tried.has(d)) {
        wv = v;
        worst = d;
      }
    }
    if (worst < 0) break;
    const over = pop[worst] > ideal;
    // over: give one of its border units to a neighbour; under: take a border unit from a neighbour.
    // Candidates by gain, then the first that leaves the losing district in one piece.
    const cands: { i: number; from: number; to: number; gain: number }[] = [];
    for (let i = 0; i < u.n; i++) {
      const di = assign[i];
      if (di < 0 || (over ? di !== worst : di === worst)) continue;
      const seenTo = new Set<number>();
      for (let a = u.adj0[i]; a < u.adj0[i + 1]; a++) {
        const dj = assign[u.adj[a]];
        if (dj < 0 || dj === di || (!over && dj !== worst) || seenTo.has(dj)) continue;
        seenTo.add(dj);
        const from = di;
        const to = dj;
        const p = u.pop[i];
        // squared deviations: a move into a district already at the ideal still helps when it
        // relieves a fuller one, so people can pass along a chain of districts
        const da = pop[from] - ideal;
        const db = pop[to] - ideal;
        const gain = 2 * p * (da - db) - 2 * p * p;
        if (gain > 1e-9) cands.push({ i, from, to, gain });
      }
    }
    cands.sort((x, y) => y.gain - x.gain);
    // apply as many as still help, in order, each checked against the map as it now stands
    let moved = 0;
    for (const c of cands.slice(0, 400)) {
      if (assign[c.i] !== c.from) continue;
      const p = u.pop[c.i];
      const gain = 2 * p * (pop[c.from] - ideal - (pop[c.to] - ideal)) - 2 * p * p;
      if (gain <= 1e-9 || !staysWhole(u, assign, c.from, c.i)) continue;
      pop[c.from] -= p;
      pop[c.to] += p;
      assign[c.i] = c.to;
      moved++;
      if (Math.abs(pop[worst] - ideal) <= tol * ideal) break;
    }
    if (!moved) {
      tried.add(worst);
      continue;
    }
    tried.clear();
    step += moved - 1;
  }
  return assign;
}

/** Largest deviation from the ideal population, as a share. */
export function worstDeviation(stats: DistrictStat[]): number {
  return stats.reduce((m, s) => Math.max(m, Math.abs(s.dev)), 0);
}

/**
 * Give every county with no state to a neighbouring state (the one it shares the most borders with),
 * spreading outward until all reachable land has a state.
 */
export function fillUnassigned(b: Borders, geo: GeoData, entities: readonly EntityDef[], map: BorderMap): Borders {
  const owner = map.stateOf.slice();
  const take = new Map<string, string[]>();
  for (let pass = 0; pass < 200; pass++) {
    const assign: [number, string][] = [];
    owner.forEach((o, i) => {
      if (o) return;
      const votes = new Map<string, number>();
      for (const j of geo.countyNb[i] ?? []) if (owner[j]) votes.set(owner[j]!, (votes.get(owner[j]!) ?? 0) + 1);
      let best: string | null = null;
      let bv = 0;
      for (const [id, v] of votes) if (v > bv || (v === bv && best !== null && id < best)) {
        best = id;
        bv = v;
      }
      if (best) assign.push([i, best]);
    });
    if (!assign.length) break;
    for (const [i, id] of assign) {
      owner[i] = id;
      (take.get(id) ?? take.set(id, []).get(id)!).push(geo.counties[i].fips);
    }
  }
  let next = b;
  for (const [id, list] of take) next = moveCounties(next, geo, entities, list, id);
  return next;
}

// ── gerrymandering ───────────────────────────────────────────────────────────────

/** how sure a district looks for the favoured party, from its 2-party margin (logistic in points) */
const winChance = (margin: number, width: number) => 1 / (1 + Math.exp(-margin / width));

/**
 * Seats the favoured party expects on a map, from each district's 2024 two-party margin.
 * `sign`: +1 favours the Democrats (more D than R), -1 the Republicans.
 */
export function expectedSeats(u: Units, assign: ArrayLike<number>, n: number, sign: number, width = 0.03): number {
  const d = new Float64Array(n);
  const r = new Float64Array(n);
  for (let i = 0; i < u.n; i++) {
    const k = assign[i];
    if (k < 0) continue;
    d[k] += u.d[i];
    r[k] += u.r[i];
  }
  let e = 0;
  for (let k = 0; k < n; k++) e += winChance((sign * (d[k] - r[k])) / Math.max(1, d[k] + r[k]), width);
  return e;
}

/**
 * Redraw district lines for one party, starting from a (fair) map: border units move between
 * districts when that raises the seats the party can expect from 2024's votes (packing the other
 * side's voters into a few safe seats, spreading its own just past winning), keeping every district
 * in one piece and, at the end, within `tol` of the ideal population.
 * `strength` (0–1) is the share of the most it can gain that it takes: 1 goes as far as it can,
 * 0.5 stops at half the extra seats, 0 leaves the map as it is. Deterministic for a given start.
 */
export function gerrymanderAssign(u: Units, start: ArrayLike<number>, n: number, sign: number, strength: number, tol = 0.005): Int32Array {
  const s = Math.max(0, Math.min(1, strength));
  if (!sign || s <= 0 || n < 2) return Int32Array.from(start);
  const sharp = (a: ArrayLike<number>) => expectedSeats(u, a, n, sign, 0.01);
  const full = balanceAssign(u, packAndCrack(u, start, n, sign, Infinity), n, tol);
  if (s >= 1) return full;
  const e0 = sharp(start);
  const e1 = sharp(full);
  if (e1 <= e0) return full;
  const part = packAndCrack(u, start, n, sign, e0 + s * (e1 - e0));
  return balanceAssign(u, part, n, tol);
}

/** The partisan local search behind gerrymanderAssign; stops once the expected seats reach `stopAt`. */
function packAndCrack(u: Units, start: ArrayLike<number>, n: number, sign: number, stopAt: number): Int32Array {
  const assign = Int32Array.from(start);
  const pop = new Float64Array(n);
  const dv = new Float64Array(n);
  const rv = new Float64Array(n);
  for (let i = 0; i < u.n; i++) {
    const k = assign[i];
    if (k < 0) continue;
    pop[k] += u.pop[i];
    dv[k] += u.d[i];
    rv[k] += u.r[i];
  }
  const ideal = pop.reduce((a, b) => a + b, 0) / n;
  // room on population while it works (balanceAssign evens it out afterwards)
  const slack = 0.04;
  // how wide a "safe" margin is: wide at first (every district has a gradient to follow), then
  // thin (just enough to win), so the other side's voters end up packed and the party's spread
  const endWidth = 0.02;
  let width = 0.1;
  const value = (dk: number, rk: number) => winChance((sign * (dk - rk)) / Math.max(1, dk + rk), width);
  const seats = () => {
    let e = 0;
    for (let k = 0; k < n; k++) e += winChance((sign * (dv[k] - rv[k])) / Math.max(1, dv[k] + rv[k]), 0.01);
    return e;
  };
  const rounds = 60;
  const order = Array.from({ length: u.n }, (_, i) => i);
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;
  let since = 0;
  for (let round = 0; round < rounds; round++) {
    width = 0.1 + (endWidth - 0.1) * (round / (rounds - 1));
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    let moved = 0;
    for (const i of order) {
      const from = assign[i];
      if (from < 0) continue;
      let best = -1;
      let bestGain = 1e-7;
      for (let a = u.adj0[i]; a < u.adj0[i + 1]; a++) {
        const to = assign[u.adj[a]];
        if (to < 0 || to === from || to === best) continue;
        const p = u.pop[i];
        if (Math.abs(pop[to] + p - ideal) > slack * ideal || Math.abs(pop[from] - p - ideal) > slack * ideal) continue;
        const gain = value(dv[from] - u.d[i], rv[from] - u.r[i]) + value(dv[to] + u.d[i], rv[to] + u.r[i]) - value(dv[from], rv[from]) - value(dv[to], rv[to]);
        if (gain > bestGain) {
          bestGain = gain;
          best = to;
        }
      }
      if (best < 0 || !staysWhole(u, assign, from, i)) continue;
      const p = u.pop[i];
      pop[from] -= p;
      pop[best] += p;
      dv[from] -= u.d[i];
      rv[from] -= u.r[i];
      dv[best] += u.d[i];
      rv[best] += u.r[i];
      assign[i] = best;
      moved++;
      if (++since >= 25) {
        since = 0;
        if (seats() >= stopAt) return assign;
      }
    }
    if (!moved && round > rounds / 2) break;
  }
  return assign;
}

/**
 * The paint bucket in Districts mode: the units connected to `start` through unit borders that
 * share its district (the contiguous piece it sits in). With `sameCounty` the fill also stops at
 * the clicked unit's county line.
 */
/** The paint bucket's "fill inside the lines": the precincts connected to `start` that aren't
 *  already in district `wall` (the district being painted), so a gap closed in by what has been
 *  drawn fills up to those lines. null when the area isn't closed in: it would take over half of
 *  the people not yet in `wall` (with `sameCounty`, the fill stays in the county and is always allowed). */
export function floodInside(u: Units, assign: ArrayLike<number>, start: number, wall: number, sameCounty = false): number[] | null {
  if (start < 0 || start >= u.n || assign[start] === wall) return [];
  const c = u.county[start];
  const seen = new Uint8Array(u.n);
  const out = [start];
  seen[start] = 1;
  for (let s = 0; s < out.length; s++) {
    const i = out[s];
    for (let a = u.adj0[i]; a < u.adj0[i + 1]; a++) {
      const j = u.adj[a];
      if (seen[j] || assign[j] === wall || (sameCounty && u.county[j] !== c)) continue;
      seen[j] = 1;
      out.push(j);
    }
  }
  if (sameCounty) return out;
  let rest = 0;
  for (let i = 0; i < u.n; i++) if (assign[i] !== wall) rest += u.pop[i];
  const got = out.reduce((a, i) => a + u.pop[i], 0);
  return rest > 0 && got > rest / 2 ? null : out;
}

export function floodUnits(u: Units, assign: ArrayLike<number>, start: number, sameCounty = false): number[] {
  if (start < 0 || start >= u.n) return [];
  const d = assign[start];
  const c = u.county[start];
  const seen = new Uint8Array(u.n);
  const out = [start];
  seen[start] = 1;
  for (let s = 0; s < out.length; s++) {
    const i = out[s];
    for (let a = u.adj0[i]; a < u.adj0[i + 1]; a++) {
      const j = u.adj[a];
      if (seen[j] || assign[j] !== d || (sameCounty && u.county[j] !== c)) continue;
      seen[j] = 1;
      out.push(j);
    }
  }
  return out;
}
