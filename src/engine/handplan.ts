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
