/**
 * Drawing districts from precincts by recursive spanning-tree bisection — the
 * method of the 393-seat Arkansas map.
 *
 * The state's precincts form a graph: two precincts are joined where their
 * shapes share a border. A precinct holding more people than a small share of
 * a district is cut into equal pieces (each gets its precinct's people and
 * ballots in proportion), so districts can be balanced. Each step draws a
 * random spanning tree of a region and cuts one tree edge, leaving two
 * connected halves sized for whole districts. Tree weights make cuts fall on
 * county lines, keep split precincts together and keep neighbouring strongly
 * Democratic precincts together, so urban cores are not cracked. Among the
 * balanced cuts from many trees the step keeps the one that splits the fewest
 * counties with the shortest boundary. A balancing pass then re-splits
 * neighbouring pairs of districts until every district is within tolerance,
 * and the best of several candidate maps is kept.
 *
 * A party that controls redistricting chooses, among the few best cuts at
 * each step and among the candidate maps, the ones that win it the most
 * seats on 2024 votes: a "slight" gerrymander stays tidy but leans; stronger
 * settings widen the menu. Maps are drawn once on 2024 votes and kept while
 * votes swing.
 */
import type { DistrictResult } from "./types.ts";
import type { GeoData, Units } from "./geo.ts";
import { insidePolys } from "./geo.ts";
import { halton, hash } from "./math.ts";

export interface Plan {
  key: string;
  state: string;
  n: number;
  /** built from precinct units (vs county units) */
  precinct: boolean;
  /** graph nodes: whole precincts or pieces of one */
  x: Float32Array;
  y: Float32Array;
  pop: Float64Array;
  unit: Int32Array;
  county: Int32Array;
  district: Int32Array;
  /** population per district */
  dPop: Float64Array;
  /** sparse district × unit weights: share of the unit's people in the district */
  pDist: Int32Array;
  pUnit: Int32Array;
  pFrac: Float64Array;
  /** quality figures for the kept map */
  stats?: PlanStats;
}

export interface PlanStats {
  maps: number;
  maxDev: number;
  countiesSplit: number;
  cutEdges: number;
  /** the real 2024 congressional districts (true), or a country's real constituencies (`de`: Germany's) */
  real?: boolean | "uk" | "de" | "ca" | "fr" | "au";
}

/** Largest piece of a precinct, as a share of one district: finer for states
 *  with fewer districts (closer balance), coarser for huge counts (speed). */
export const pointCap = (n: number) => (n <= 60 ? 0.04 : n <= 600 ? 0.08 : n <= 3000 ? 0.12 : 0.15);

const Phi = (z: number) => 1 / (1 + Math.exp(-1.702 * z));

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The districting graph: nodes (precincts or pieces) and borders between them. */
export interface Graph {
  N: number;
  x: Float32Array;
  y: Float32Array;
  pop: Float64Array;
  unit: Int32Array;
  county: Int32Array;
  dv: Float64Array;
  rv: Float64Array;
  /** split units: how many pieces (1 = whole) */
  pieces: Int32Array;
  ea: Int32Array;
  eb: Int32Array;
  /** tree weight before noise: county line +1.6, same precinct −1.2, both strongly D −0.5 */
  base: Float32Array;
  /** incident edges per node */
  nadj0: Int32Array;
  nadj: Int32Array;
}

export function buildGraph(geo: GeoData, u: Units, n: number): Graph {
  let total = 0;
  for (let i = 0; i < u.n; i++) total += u.pop[i];
  const size = (pointCap(n) * total) / Math.max(1, n);
  const first = new Int32Array(u.n + 1);
  const kOf = new Int32Array(u.n);
  for (let i = 0; i < u.n; i++) {
    kOf[i] = u.pop[i] > size && size > 0 ? Math.ceil(u.pop[i] / size) : 1;
    first[i + 1] = first[i] + kOf[i];
  }
  const N = first[u.n];
  const x = new Float32Array(N);
  const y = new Float32Array(N);
  const pop = new Float64Array(N);
  const unit = new Int32Array(N);
  const county = new Int32Array(N);
  const dv = new Float64Array(N);
  const rv = new Float64Array(N);
  const GOLD = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < u.n; i++) {
    const k = kOf[i];
    const f0 = first[i];
    for (let j = 0; j < k; j++) {
      unit[f0 + j] = i;
      county[f0 + j] = u.county[i];
      pop[f0 + j] = u.pop[i] / k;
      dv[f0 + j] = u.d[i] / k;
      rv[f0 + j] = u.r[i] / k;
      x[f0 + j] = u.x[i];
      y[f0 + j] = u.y[i];
    }
    if (k === 1) continue;
    const c = u.county[i] >= 0 ? geo.counties[u.county[i]] : null;
    if (u.geom[i] < 0 && c) {
      // a whole county: pieces spread evenly inside its shape
      const [x0, y0, x1, y1] = c.bbox;
      let got = 0;
      for (let j = 0; got < k && j < k * 40 + 200; j++) {
        const px = x0 + (x1 - x0) * halton(j, 2);
        const py = y0 + (y1 - y0) * halton(j, 3);
        if (insidePolys(px, py, c.polys)) {
          x[f0 + got] = px;
          y[f0 + got] = py;
          got++;
        }
      }
    } else {
      // a precinct: pieces on a sunflower over a disc of its area
      const R = Math.sqrt(Math.max(u.area[i], 1e-6) / Math.PI) * 0.9;
      for (let j = 0; j < k; j++) {
        const rr = R * Math.sqrt((j + 0.5) / k);
        x[f0 + j] = u.x[i] + rr * Math.cos(j * GOLD);
        y[f0 + j] = u.y[i] + rr * Math.sin(j * GOLD);
      }
    }
  }

  const EA: number[] = [];
  const EB: number[] = [];
  const seen = new Set<number>();
  const edge = (a: number, b: number) => {
    if (a === b) return;
    const lo = a < b ? a : b;
    const hi = a < b ? b : a;
    const key = lo * N + hi;
    if (seen.has(key)) return;
    seen.add(key);
    EA.push(lo);
    EB.push(hi);
  };
  const d2 = (a: number, b: number) => (x[a] - x[b]) ** 2 + (y[a] - y[b]) ** 2;
  // inside a split precinct: each piece to its three nearest pieces, then join any stray groups
  for (let i = 0; i < u.n; i++) {
    const k = kOf[i];
    if (k === 1) continue;
    const f0 = first[i];
    const near: [number, number][] = [];
    const e0 = EA.length;
    for (let a = 0; a < k; a++) {
      near.length = 0;
      for (let b = 0; b < k; b++) if (a !== b) near.push([d2(f0 + a, f0 + b), b]);
      near.sort((p, q) => p[0] - q[0]);
      for (let t = 0; t < Math.min(3, near.length); t++) edge(f0 + a, f0 + near[t][1]);
    }
    const par = Int32Array.from({ length: k }, (_, j) => j);
    const find = (a: number): number => {
      while (par[a] !== a) a = par[a] = par[par[a]];
      return a;
    };
    for (let e = e0; e < EA.length; e++) par[find(EA[e] - f0)] = find(EB[e] - f0);
    for (let guard = 0; guard < k; guard++) {
      const r0 = find(0);
      let bi = -1;
      let bj = -1;
      let bd = Infinity;
      for (let a = 0; a < k; a++) {
        if (find(a) !== r0) continue;
        for (let b = 0; b < k; b++) {
          if (find(b) === r0) continue;
          const dd = d2(f0 + a, f0 + b);
          if (dd < bd) [bi, bj, bd] = [a, b, dd];
        }
      }
      if (bi < 0) break;
      edge(f0 + bi, f0 + bj);
      par[find(bi)] = find(bj);
    }
  }
  // between neighbouring precincts: whole to whole, or the facing pieces of split ones
  for (let i = 0; i < u.n; i++)
    for (let t = u.adj0[i]; t < u.adj0[i + 1]; t++) {
      const j = u.adj[t];
      if (j <= i) continue;
      if (kOf[i] === 1 && kOf[j] === 1) {
        edge(first[i], first[j]);
        continue;
      }
      const link = (A: number, B: number) => {
        const fa = first[A];
        const fb = first[B];
        const ka = kOf[A];
        const kb = kOf[B];
        const best = new Float64Array(ka);
        const who = new Int32Array(ka);
        let dmin = Infinity;
        for (let a = 0; a < ka; a++) {
          let bd = Infinity;
          for (let b = 0; b < kb; b++) {
            const dd = d2(fa + a, fb + b);
            if (dd < bd) [bd, who[a]] = [dd, b];
          }
          best[a] = Math.sqrt(bd);
          if (best[a] < dmin) dmin = best[a];
        }
        const spacing = Math.sqrt(Math.max(u.area[A], 1e-6) / ka);
        for (let a = 0; a < ka; a++) if (best[a] <= dmin + spacing) edge(fa + a, fb + who[a]);
      };
      link(i, j);
      link(j, i);
    }
  const E = EA.length;
  const ea = Int32Array.from(EA);
  const eb = Int32Array.from(EB);
  const base = new Float32Array(E);
  const marg = (k: number) => (u.t[k] > 0 ? (u.r[k] - u.d[k]) / u.t[k] : 0);
  for (let e = 0; e < E; e++) {
    const a = ea[e];
    const b = eb[e];
    const sameUnit = unit[a] === unit[b];
    base[e] = 3 + (county[a] !== county[b] ? 1.6 : 0) - (sameUnit ? 1.2 : 0) - (marg(unit[a]) < -0.2 && marg(unit[b]) < -0.2 ? 0.5 : 0);
  }
  // a link much longer than a real neighbour (a region's centroid jumped to the nearest place)
  // must not be a cheap edge of the spanning tree, or the districts snake across the map
  if (E > 0) {
    const len = new Float32Array(E);
    for (let e = 0; e < E; e++) len[e] = Math.hypot(x[ea[e]] - x[eb[e]], y[ea[e]] - y[eb[e]]);
    const order = Float32Array.from(len).sort();
    const med = order[Math.floor(E * 0.5)] || 1;
    for (let e = 0; e < E; e++) {
      // only a bridge far longer than a real border (a centroid tied to the nearest region)
      const stretch = len[e] / med;
      if (stretch > 8) base[e] += Math.min(8, (stretch - 8) * 0.35);
    }
  }
  const nadj0 = new Int32Array(N + 1);
  for (let e = 0; e < E; e++) {
    nadj0[ea[e] + 1]++;
    nadj0[eb[e] + 1]++;
  }
  for (let i = 0; i < N; i++) nadj0[i + 1] += nadj0[i];
  const fill = nadj0.slice(0, N);
  const nadj = new Int32Array(2 * E);
  for (let e = 0; e < E; e++) {
    nadj[fill[ea[e]]++] = e;
    nadj[fill[eb[e]]++] = e;
  }
  return { N, x, y, pop, unit, county, dv, rv, pieces: kOf, ea, eb, base, nadj0, nadj };
}

interface Ctx {
  G: Graph;
  ideal: number;
  tolLeaf: number;
  tolMid: number;
  sign: number;
  g: number;
  rand: () => number;
  /** state population per county (global index) */
  cPop: Map<number, number>;
  // scratch, sized N
  loc: Int32Array;
  mark: Uint8Array;
}

interface Cut {
  score: number;
  E: number;
  dev: number;
  S: Int32Array;
  ka: number;
  kb: number;
}

const BUCKETS = 512;

/** Allowed miss for a side holding k districts: the leaf tolerance for one
 *  district, tighter for big sides (they have many precincts to choose from),
 *  so errors don't pile up on the way down. */
const tolFor = (c: Ctx, k: number) => (k === 1 ? c.tolLeaf : Math.max(0.003, (c.tolLeaf * 1.2) / k));

/**
 * Split a connected region into two connected parts holding k1 and k2
 * districts' worth of people. balanceOnly: the balancing pass, where the
 * most even split wins.
 */
function bisect(c: Ctx, nodes: Int32Array, edges: Int32Array, k: number, balanceOnly = false, maxPhase = 5): Cut | null {
  const run = bisector(c, nodes, edges, k, balanceOnly, maxPhase);
  while (run.step());
  return run.pick();
}

/** `bisect` a tree at a time: `step` draws and scores one spanning tree and is false once there are
 *  no more to draw, then `pick` gives the cut. */
function bisector(c: Ctx, nodes: Int32Array, edges: Int32Array, k: number, balanceOnly: boolean, maxPhase: number): { step(): boolean; pick(): Cut | null } {
  const { G, ideal, rand, loc } = c;
  const m = nodes.length;
  if (m < 2) return { step: () => false, pick: () => null };
  const k1 = Math.floor(k / 2);
  const k2 = k - k1;
  let P = 0;
  for (let t = 0; t < m; t++) {
    loc[nodes[t]] = t;
    P += G.pop[nodes[t]];
  }
  const L = edges.length;
  const la = new Int32Array(L);
  const lb = new Int32Array(L);
  for (let t = 0; t < L; t++) {
    la[t] = loc[G.ea[edges[t]]];
    lb[t] = loc[G.eb[edges[t]]];
  }
  // counties and split precincts in the region
  const cIdx = new Map<number, number>();
  const cl = new Int32Array(m);
  const cCount: number[] = [];
  const cRegPop: number[] = [];
  const uIdx = new Map<number, number>();
  const ul = new Int32Array(m).fill(-1);
  const uCount: number[] = [];
  let D = 0;
  let R = 0;
  for (let t = 0; t < m; t++) {
    const v = nodes[t];
    let ci = cIdx.get(G.county[v]);
    if (ci === undefined) {
      ci = cCount.length;
      cIdx.set(G.county[v], ci);
      cCount.push(0);
      cRegPop.push(0);
    }
    cl[t] = ci;
    cCount[ci]++;
    cRegPop[ci] += G.pop[v];
    if (G.pieces[G.unit[v]] > 1) {
      let ui = uIdx.get(G.unit[v]);
      if (ui === undefined) {
        ui = uCount.length;
        uIdx.set(G.unit[v], ui);
        uCount.push(0);
      }
      ul[t] = ui;
      uCount[ui]++;
    }
    D += G.dv[v];
    R += G.rv[v];
  }
  const full: boolean[] = [];
  for (const [gc, ci] of cIdx) full[ci] = Math.abs((c.cPop.get(gc) ?? 0) - cRegPop[ci]) < 1;
  const cS = new Int32Array(cCount.length);
  const uS = new Int32Array(uCount.length);
  const inS = new Uint8Array(m);

  // scratch for trees
  const parent = new Int32Array(m);
  const rank = new Uint8Array(m);
  const bucketOf = new Int32Array(L);
  const NB = Math.max(16, Math.min(BUCKETS, L));
  const cnt = new Int32Array(NB + 1);
  const sorted = new Int32Array(L);
  const tA = new Int32Array(m);
  const tB = new Int32Array(m);
  const deg = new Int32Array(m + 1);
  const tn = new Int32Array(2 * m);
  const order = new Int32Array(m);
  const par = new Int32Array(m);
  const tin = new Int32Array(m);
  const sub = new Float64Array(m);
  const size = new Int32Array(m);
  const stack = new Int32Array(m);
  const seenT = new Uint8Array(m);

  const pool: Cut[] = [];
  const POOL = balanceOnly ? 4 : 10 + Math.round(20 * c.g * Math.abs(c.sign));
  const consider = (cut: Cut) => {
    if (pool.length >= POOL && cut.score >= pool[pool.length - 1].score) return;
    pool.push(cut);
    pool.sort((a, b) => a.score - b.score);
    if (pool.length > POOL) pool.pop();
  };

  const base = m > 20000 ? 6 : m > 6000 ? 8 : m > 2000 ? 12 : m > 400 ? 16 : m > 60 ? 16 : m > 24 ? 20 : 30;
  const T = balanceOnly ? Math.min(base, 8) : base;
  // tolerance ×1, ×1.5, ×2.5; then the most even cut from a fresh batch of trees
  const phases = balanceOnly ? [Infinity] : [1, 1.5, 2.5, Infinity];
  let broken = false; // region not connected (should not happen)
  // one tree of a phase; true: this phase has what it needs
  const tree = (ph: number, it: number, count: number, mult: number): boolean => {
      // random spanning tree: Kruskal on noisy weights, sorted by bucket
      cnt.fill(0);
      for (let t = 0; t < L; t++) {
        const w = G.base[edges[t]] + rand();
        const bk = Math.min(NB - 1, Math.max(0, Math.floor((w - 1) * (NB / 5.2))));
        bucketOf[t] = bk;
        cnt[bk + 1]++;
      }
      for (let b = 0; b < NB; b++) cnt[b + 1] += cnt[b];
      for (let t = 0; t < L; t++) sorted[cnt[bucketOf[t]]++] = t;
      for (let t = 0; t < m; t++) parent[t] = t;
      rank.fill(0);
      let te = 0;
      for (let s = 0; s < L && te < m - 1; s++) {
        const t = sorted[s];
        let ra = la[t];
        while (parent[ra] !== ra) ra = parent[ra] = parent[parent[ra]];
        let rb = lb[t];
        while (parent[rb] !== rb) rb = parent[rb] = parent[parent[rb]];
        if (ra === rb) continue;
        if (rank[ra] < rank[rb]) parent[ra] = rb;
        else if (rank[ra] > rank[rb]) parent[rb] = ra;
        else {
          parent[rb] = ra;
          rank[ra]++;
        }
        tA[te] = la[t];
        tB[te] = lb[t];
        te++;
      }
      if (te < m - 1) {
        broken = true;
        return true;
      }
      deg.fill(0);
      for (let t = 0; t < te; t++) {
        deg[tA[t] + 1]++;
        deg[tB[t] + 1]++;
      }
      for (let t = 0; t < m; t++) deg[t + 1] += deg[t];
      const fillp = deg.slice(0, m);
      for (let t = 0; t < te; t++) {
        tn[fillp[tA[t]]++] = tB[t];
        tn[fillp[tB[t]]++] = tA[t];
      }
      // preorder DFS: a node's subtree is a contiguous run of the order
      const r0 = Math.floor(rand() * m);
      seenT.fill(0);
      let sp = 0;
      let on = 0;
      stack[sp++] = r0;
      seenT[r0] = 1;
      par[r0] = -1;
      while (sp) {
        const v = stack[--sp];
        tin[v] = on;
        order[on++] = v;
        for (let q = deg[v]; q < deg[v + 1]; q++) {
          const w = tn[q];
          if (!seenT[w]) {
            seenT[w] = 1;
            par[w] = v;
            stack[sp++] = w;
          }
        }
      }
      for (let t = 0; t < m; t++) {
        sub[t] = G.pop[nodes[t]];
        size[t] = 1;
      }
      for (let q = m - 1; q > 0; q--) {
        const v = order[q];
        sub[par[v]] += sub[v];
        size[par[v]] += size[v];
      }
      // balanced cuts
      const cands: [number, number, number, number][] = [];
      const orient = k1 === k2 ? [[k1, k2]] : [[k1, k2], [k2, k1]];
      let bestDev = Infinity;
      let bestV = -1;
      let bestO = 0;
      for (let q = 1; q < m; q++) {
        const v = order[q];
        for (let o = 0; o < orient.length; o++) {
          const [ka, kb] = orient[o];
          // targets in proportion to the region's people, so small misses higher up don't snowball
          const da = Math.abs(sub[v] / ((P * ka) / k) - 1);
          const db = Math.abs((P - sub[v]) / ((P * kb) / k) - 1);
          const ta = tolFor(c, ka) * mult;
          const tb = tolFor(c, kb) * mult;
          if (balanceOnly) {
            const dv = Math.max(Math.abs(sub[v] / ideal - 1), Math.abs((P - sub[v]) / ideal - 1));
            if (dv < bestDev) [bestDev, bestV, bestO] = [dv, v, o];
          } else if (mult === Infinity) {
            if (da + db < bestDev) [bestDev, bestV, bestO] = [da + db, v, o];
          } else if (da <= ta && db <= tb) cands.push([v, ka, kb, da + db]);
        }
      }
      if ((balanceOnly || mult === Infinity) && bestV >= 0) cands.push([bestV, orient[bestO][0], orient[bestO][1], bestDev]);
      // score a sample of them
      for (let s = cands.length - 1; s > 0; s--) {
        const r = Math.floor(rand() * (s + 1));
        const tmp = cands[s];
        cands[s] = cands[r];
        cands[r] = tmp;
      }
      const evals = (m > 6000 ? 2 : m > 2000 ? 3 : 6) + Math.round(6 * c.g * Math.abs(c.sign));
      for (let s = 0; s < Math.min(evals, cands.length); s++) {
        const [v, ka, kb, dev] = cands[s];
        const a0 = tin[v];
        const a1 = a0 + size[v];
        let dS = 0;
        let rS = 0;
        for (let q = a0; q < a1; q++) {
          const w = order[q];
          inS[w] = 1;
          cS[cl[w]]++;
          if (ul[w] >= 0) uS[ul[w]]++;
          dS += G.dv[nodes[w]];
          rS += G.rv[nodes[w]];
        }
        let cut = 0;
        if (2 * (a1 - a0) < m)
          for (let q = a0; q < a1; q++) {
            const gv = nodes[order[q]];
            for (let z = G.nadj0[gv]; z < G.nadj0[gv + 1]; z++) {
              const e = G.nadj[z];
              const o = G.ea[e] === gv ? G.eb[e] : G.ea[e];
              const lo = loc[o];
              if (lo >= 0 && lo < m && nodes[lo] === o && !inS[lo]) cut++;
            }
          }
        else for (let t = 0; t < L; t++) if (inS[la[t]] !== inS[lb[t]]) cut++;
        let cs = 0;
        let us = 0;
        for (let q = a0; q < a1; q++) {
          const w = order[q];
          const ci = cl[w];
          if (cS[ci] > 0) {
            if (cS[ci] < cCount[ci]) cs += full[ci] ? 100 : 35;
            cS[ci] = 0;
          }
          if (ul[w] >= 0 && uS[ul[w]] > 0) {
            if (uS[ul[w]] < uCount[ul[w]]) us += 20;
            uS[ul[w]] = 0;
          }
        }
        for (let q = a0; q < a1; q++) inS[order[q]] = 0;
        let Ev = 0;
        if (c.sign) {
          const sgm = (kk: number) => 0.06 + 0.1 / Math.sqrt(kk);
          const mA = (c.sign * (dS - rS)) / Math.max(1, dS + rS);
          const mB = (c.sign * (D - dS - (R - rS))) / Math.max(1, D - dS + R - rS);
          Ev = ka * Phi(mA / sgm(ka)) + kb * Phi(mB / sgm(kb));
        }
        const score = (balanceOnly ? 1000 * dev : mult === Infinity ? 5000 * dev : 200 * dev) + cs + us + cut;
        if (pool.length >= POOL && score >= pool[pool.length - 1].score) continue;
        const S = new Int32Array(a1 - a0);
        for (let q = a0; q < a1; q++) S[q - a0] = nodes[order[q]];
        consider({ score, E: Ev, dev, S, ka, kb });
      }
      return pool.length > 0 && mult !== Infinity && it + 1 >= Math.min(count, ph === 0 ? T : 1);
  };
  let ph = 0;
  let it = 0;
  const step = (): boolean => {
    if (broken || ph > Math.min(maxPhase, phases.length - 1)) return false;
    const mult = phases[ph];
    const count = mult === Infinity ? T : ph < 2 ? T : Math.max(4, T >> 1);
    const enough = tree(ph, it, count, mult);
    if (broken) return false;
    it++;
    if (enough || it >= count) {
      // the next phase only while nothing fits
      if (pool.length) return false;
      ph++;
      it = 0;
    }
    return ph <= Math.min(maxPhase, phases.length - 1);
  };
  return { step, pick: () => (broken || !pool.length ? null : choose(c, pool, balanceOnly)) };
}

function choose(c: Ctx, pool: Cut[], balanceOnly: boolean): Cut {
  let pick = pool[0];
  if (c.sign && c.g > 0 && !balanceOnly) {
    const lim = pool[0].score * (1 + 3 * c.g) + 60 * c.g;
    const menu = pool.filter((p) => p.score <= lim).slice(0, 1 + Math.round(12 * c.g));
    pick = menu.reduce((b, p) => (p.E > b.E + 1e-9 ? p : b), menu[0]);
  }
  return pick;
}

/** Edges with both ends marked. */
function inner(G: Graph, edges: Int32Array, mark: Uint8Array, val: number): Int32Array {
  let n = 0;
  for (let t = 0; t < edges.length; t++) if (mark[G.ea[edges[t]]] === val && mark[G.eb[edges[t]]] === val) n++;
  const out = new Int32Array(n);
  n = 0;
  for (let t = 0; t < edges.length; t++) if (mark[G.ea[edges[t]]] === val && mark[G.eb[edges[t]]] === val) out[n++] = edges[t];
  return out;
}

/** Draws a map, pausing (`yield`) after every spanning tree and balancing step, so a page can spread
 *  a big one over many frames. `once`: each region is cut once, at its best cut, never sent back to try
 *  another (a world map's islands and chains make most tries fail, which took a minute). */
function* drawMap(c: Ctx, n: number, once = false): Generator<void, Int32Array> {
  const { G } = c;
  const district = new Int32Array(G.N);
  const all = Int32Array.from({ length: G.N }, (_, i) => i);
  const allE = Int32Array.from({ length: G.ea.length }, (_, i) => i);
  // Within blocks of up to 8 districts, a split must land within 1.5× tolerance,
  // and a part that can't be split that well sends its parent back to try
  // another cut (a few times). Bigger regions take the best cut they find.
  const cutRegion = function* (nodes: Int32Array, edges: Int32Array, k: number, maxPhase: number) {
    const trees = bisector(c, nodes, edges, k, false, maxPhase);
    while (trees.step()) yield;
    const cut = trees.pick();
    if (!cut) return null;
    const mark = c.mark;
    for (const v of nodes) mark[v] = 2;
    for (const v of cut.S) mark[v] = 1;
    const R: number[] = [];
    for (const v of nodes) if (mark[v] === 2) R.push(v);
    const eS = inner(G, edges, mark, 1);
    const eR = inner(G, edges, mark, 2);
    for (const v of nodes) mark[v] = 0;
    return { cut, R: Int32Array.from(R), eS, eR };
  };
  const split = function* (nodes: Int32Array, edges: Int32Array, k: number, off: number, strict: boolean): Generator<void, boolean> {
    if (k <= 1 || nodes.length < 2) {
      for (const v of nodes) district[v] = off;
      return k <= 1 || !strict;
    }
    if (k > 8) {
      // A big region that can't be halved evenly (say, three lobes meeting at
      // one point) asks its parent for a different cut; one that keeps failing
      // is drawn anyway.
      for (let a = 0; a < 3; a++) {
        const r = yield* cutRegion(nodes, edges, k, 3);
        if (!r) break;
        if (strict && r.cut.dev > 0.02 + 4 * tolFor(c, r.cut.ka)) return false;
        let ok = true;
        for (const [part, ee, kk, o] of [[r.cut.S, r.eS, r.cut.ka, off], [r.R, r.eR, r.cut.kb, off + r.cut.ka]] as const) {
          if (kk <= 8) {
            if (!(yield* split(part, ee, kk, o, true))) yield* split(part, ee, kk, o, false);
          } else if (!(yield* split(part, ee, kk, o, true))) {
            ok = false;
            break;
          }
        }
        if (ok) return true;
      }
      const r = yield* cutRegion(nodes, edges, k, 3);
      if (!r) {
        for (const v of nodes) district[v] = off;
        return true;
      }
      yield* split(r.cut.S, r.eS, r.cut.ka, off, false);
      yield* split(r.R, r.eR, r.cut.kb, off + r.cut.ka, false);
      return true;
    }
    if (!strict) {
      const r = yield* cutRegion(nodes, edges, k, 3);
      if (!r) {
        for (const v of nodes) district[v] = off;
        return true;
      }
      yield* split(r.cut.S, r.eS, r.cut.ka, off, false);
      yield* split(r.R, r.eR, r.cut.kb, off + r.cut.ka, false);
      return true;
    }
    // blocks of up to 8 districts: every split within 1.5× tolerance, retrying the parent cut a few times
    for (let a = 0; a < 3; a++) {
      const r = yield* cutRegion(nodes, edges, k, 1);
      if (!r) continue;
      if ((yield* split(r.cut.S, r.eS, r.cut.ka, off, true)) && (yield* split(r.R, r.eR, r.cut.kb, off + r.cut.ka, true))) return true;
    }
    return false;
  };
  const splitOnce = function* (nodes: Int32Array, edges: Int32Array, k: number, off: number): Generator<void, void> {
    const r = k <= 1 || nodes.length < 2 ? null : yield* cutRegion(nodes, edges, k, 3);
    if (!r) {
      for (const v of nodes) district[v] = off;
      return;
    }
    yield* splitOnce(r.cut.S, r.eS, r.cut.ka, off);
    yield* splitOnce(r.R, r.eR, r.cut.kb, off + r.cut.ka);
  };
  if (once) yield* splitOnce(all, allE, n, 0);
  else if (!(yield* split(all, allE, n, 0, n > 8))) yield* split(all, allE, n, 0, false);
  yield* balance(c, n, district);
  yield* polish(c, n, district);
  return district;
}

/**
 * Last touch for districts still outside tolerance: hand single precincts
 * (or pieces) across a border to a neighbour that needs people, as long as
 * the giving district stays in one piece.
 */
function* polish(c: Ctx, n: number, district: Int32Array): Generator<void, void> {
  const { G, ideal } = c;
  const members: Set<number>[] = Array.from({ length: n }, () => new Set());
  const dPop = new Float64Array(n);
  for (let v = 0; v < G.N; v++) {
    members[district[v]].add(v);
    dPop[district[v]] += G.pop[v];
  }
  const dev = (d: number) => dPop[d] / ideal - 1;
  const other = (e: number, v: number) => (G.ea[e] === v ? G.eb[e] : G.ea[e]);
  const seen = c.mark;
  /** Nodes that leave with v: v itself plus any parts of d cut off by its removal (null if that's most of d). */
  const leaving = (d: number, v: number): number[] | null => {
    const mem = members[d];
    if (mem.size <= 1) return null;
    // v's own neighbours in d (2 = still to be reached): once one search has reached them all, v
    // leaves nothing behind, and there's no need to walk the rest of the district
    let left = 0;
    for (let q = G.nadj0[v]; q < G.nadj0[v + 1]; q++) {
      const y = other(G.nadj[q], v);
      if (y === v || seen[y] || district[y] !== d) continue;
      seen[y] = 2;
      left++;
    }
    if (left <= 1) {
      for (let q = G.nadj0[v]; q < G.nadj0[v + 1]; q++) seen[other(G.nadj[q], v)] = 0;
      return [v];
    }
    const comps: number[][] = [];
    seen[v] = 1;
    const touched = [v];
    for (let q = G.nadj0[v]; q < G.nadj0[v + 1]; q++) {
      const s0 = other(G.nadj[q], v);
      if (seen[s0] === 1 || district[s0] !== d) continue;
      const comp = [s0];
      seen[s0] = 1;
      left--;
      touched.push(s0);
      for (let i = 0; i < comp.length; i++) {
        const x = comp[i];
        for (let z = G.nadj0[x]; z < G.nadj0[x + 1]; z++) {
          const y = other(G.nadj[z], x);
          if (seen[y] === 1 || district[y] !== d) continue;
          if (seen[y] === 2) left--;
          seen[y] = 1;
          touched.push(y);
          comp.push(y);
        }
        if (!left && !comps.length) break;
      }
      comps.push(comp);
    }
    for (const x of touched) seen[x] = 0;
    if (comps.length <= 1) return [v];
    let big = 0;
    const popOf = (cc: number[]) => cc.reduce((a, x) => a + G.pop[x], 0);
    for (let i = 1; i < comps.length; i++) if (popOf(comps[i]) > popOf(comps[big])) big = i;
    const out = [v];
    for (let i = 0; i < comps.length; i++) if (i !== big) out.push(...comps[i]);
    let moved = 0;
    for (const x of out) moved += G.pop[x];
    return moved <= 0.35 * dPop[d] ? out : null;
  };
  // Each move lowers the sum of squared misses, so a crowded area drains
  // outward district by district until it meets districts with room.
  let moves = 0;
  const cap = 40 * n + 200;
  for (let round = 0; round < 30 && moves < cap; round++) {
    let worst = 0;
    for (let d = 0; d < n; d++) worst = Math.max(worst, Math.abs(dev(d)));
    if (worst <= c.tolLeaf) return;
    const order: number[] = [];
    for (let d = 0; d < n; d++) order.push(d);
    order.sort((p, q) => dev(q) - dev(p));
    let moved = 0;
    for (const A of order) {
      yield;
      for (let step = 0; step < 6 && moves < cap; step++) {
        let best: number[] | null = null;
        let bestTo = -1;
        let bestGain = 1e-12;
        const tried = new Set<number>();
        for (const v of members[A]) {
          for (let q = G.nadj0[v]; q < G.nadj0[v + 1]; q++) {
            const B = district[other(G.nadj[q], v)];
            if (B === A) continue;
            if (Math.abs(dev(A)) <= c.tolLeaf && Math.abs(dev(B)) <= c.tolLeaf) continue;
            // the best a move of v alone could gain; skip the connectivity work if it can't beat the best so far
            const p1 = G.pop[v] / ideal;
            if (2 * p1 * (dev(A) - dev(B)) - 2 * p1 * p1 <= bestGain && dev(A) - dev(B) < 2 * p1) continue;
            if (tried.has(v * n + B)) continue;
            tried.add(v * n + B);
            const go = leaving(A, v);
            if (!go) continue;
            let P = 0;
            for (const x of go) P += G.pop[x];
            P /= ideal;
            const gain = 2 * P * (dev(A) - dev(B)) - 2 * P * P;
            if (gain > bestGain) [best, bestTo, bestGain] = [go, B, gain];
          }
        }
        if (!best) break;
        for (const x of best) {
          members[A].delete(x);
          members[bestTo].add(x);
          dPop[A] -= G.pop[x];
          dPop[bestTo] += G.pop[x];
          district[x] = bestTo;
        }
        moves++;
        moved++;
      }
    }
    if (!moved) return;
  }
}

/** Re-split neighbouring pairs of districts until every district is within tolerance. */
function* balance(c: Ctx, n: number, district: Int32Array): Generator<void, void> {
  const { G, ideal } = c;
  const members: number[][] = Array.from({ length: n }, () => []);
  const dPop = new Float64Array(n);
  for (let v = 0; v < G.N; v++) {
    members[district[v]].push(v);
    dPop[district[v]] += G.pop[v];
  }
  const dev = (d: number) => dPop[d] / ideal - 1;
  const mark = c.mark;
  for (let sweep = 0; sweep < (n > 500 ? 6 : 3); sweep++) {
    const todo: number[] = [];
    for (let d = 0; d < n; d++) if (Math.abs(dev(d)) > c.tolLeaf) todo.push(d);
    if (!todo.length) return;
    todo.sort((p, q) => Math.abs(dev(q)) - Math.abs(dev(p)));
    let changed = 0;
    for (const A of todo) {
    if (Math.abs(dev(A)) <= c.tolLeaf) continue;
    const nbs = new Map<number, number>();
    for (const v of members[A])
      for (let q = G.nadj0[v]; q < G.nadj0[v + 1]; q++) {
        const e = G.nadj[q];
        const w = G.ea[e] === v ? G.eb[e] : G.ea[e];
        const d = district[w];
        if (d !== A) nbs.set(d, (nbs.get(d) ?? 0) + 1);
      }
    const over = dev(A) > 0;
    const list = [...nbs.keys()].sort((p, q) => (over ? dev(p) - dev(q) : dev(q) - dev(p))).slice(0, 3);
    for (const B of list) {
      const nodes = Int32Array.from([...members[A], ...members[B]]);
      for (const v of nodes) mark[v] = 1;
      const es: number[] = [];
      for (const v of nodes)
        for (let q = G.nadj0[v]; q < G.nadj0[v + 1]; q++) {
          const e = G.nadj[q];
          const w = G.ea[e] === v ? G.eb[e] : G.ea[e];
          if (mark[w] === 1 && v < w) es.push(e);
        }
      for (const v of nodes) mark[v] = 0;
      const before = Math.max(Math.abs(dev(A)), Math.abs(dev(B)));
      yield;
      const cut = bisect(c, nodes, Int32Array.from(es), 2, true);
      if (!cut || cut.dev >= before - 1e-6) continue;
      for (const v of nodes) mark[v] = 2;
      for (const v of cut.S) mark[v] = 1;
      members[A] = [];
      members[B] = [];
      dPop[A] = 0;
      dPop[B] = 0;
      for (const v of nodes) {
        const d = mark[v] === 1 ? A : B;
        district[v] = d;
        members[d].push(v);
        dPop[d] += G.pop[v];
        mark[v] = 0;
      }
      changed++;
      break;
    }
    }
    if (!changed) return;
  }
}

function scoreMap(c: Ctx, n: number, district: Int32Array) {
  const { G, ideal } = c;
  const dPop = new Float64Array(n);
  const dD = new Float64Array(n);
  const dR = new Float64Array(n);
  for (let v = 0; v < G.N; v++) {
    dPop[district[v]] += G.pop[v];
    dD[district[v]] += G.dv[v];
    dR[district[v]] += G.rv[v];
  }
  let maxDev = 0;
  let E = 0;
  for (let d = 0; d < n; d++) {
    maxDev = Math.max(maxDev, Math.abs(dPop[d] / ideal - 1));
    if (c.sign) E += Phi((c.sign * (dD[d] - dR[d])) / Math.max(1, dD[d] + dR[d]) / 0.05);
  }
  const cFirst = new Map<number, number>();
  const cSplit = new Set<number>();
  const uFirst = new Map<number, number>();
  let uSplit = 0;
  for (let v = 0; v < G.N; v++) {
    const f = cFirst.get(G.county[v]);
    if (f === undefined) cFirst.set(G.county[v], district[v]);
    else if (f !== district[v]) cSplit.add(G.county[v]);
    if (G.pieces[G.unit[v]] > 1) {
      const h = uFirst.get(G.unit[v]);
      if (h === undefined) uFirst.set(G.unit[v], district[v]);
      else if (h !== district[v] && h >= 0) {
        uSplit++;
        uFirst.set(G.unit[v], -1);
      }
    }
  }
  let small = 0;
  for (const ci of cSplit) if ((c.cPop.get(ci) ?? 0) < 0.97 * ideal) small++;
  let cut = 0;
  for (let e = 0; e < G.ea.length; e++) if (district[G.ea[e]] !== district[G.eb[e]]) cut++;
  const score = cSplit.size * 3 + small * 4 + uSplit * 0.5 + cut / 8 + maxDev * 100 - (c.sign ? c.g * 8 * E : 0);
  return { score, maxDev, countiesSplit: cSplit.size, cutEdges: cut };
}

/** How many candidate maps to draw. One spanning tree is a random snake, so keep a few unless the graph is huge. */
export function mapsFor(N: number, n: number) {
  if (n <= 1) return 1;
  const work = N * Math.log2(n + 1);
  const cap = N >= 15000 ? 2 : N >= 4000 ? 4 : 8;
  const fit = Math.floor(140000 / Math.max(1, work));
  return Math.max(N >= 25000 ? 1 : 2, Math.min(cap, Math.max(1, fit)));
}

export function buildPlan(geo: GeoData, u: Units, n: number, drawerSign: number, g: number, key = "", maps?: number): Plan {
  return finishSteps(planSteps(geo, u, n, drawerSign, g, key, maps));
}

/** Run a map's steps to the end. */
export function finishSteps(steps: Generator<void, Plan>): Plan {
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/** `buildPlan`, a small piece at a time: the same map, with a pause after each piece. */
export function* planSteps(geo: GeoData, u: Units, n: number, drawerSign: number, g: number, key = "", maps?: number, once = false): Generator<void, Plan> {
  const G = buildGraph(geo, u, n);
  yield;
  let total = 0;
  for (let v = 0; v < G.N; v++) total += G.pop[v];
  const ideal = total / Math.max(1, n);
  const cap = pointCap(n);
  const cPop = new Map<number, number>();
  for (let i = 0; i < u.n; i++) cPop.set(u.county[i], (cPop.get(u.county[i]) ?? 0) + u.pop[i]);
  const tries = maps ?? mapsFor(G.N, n);
  let best: Int32Array | null = null;
  let bestS: ReturnType<typeof scoreMap> | null = null;
  if (n <= 1) best = new Int32Array(G.N);
  else
    for (let m = 0; m < tries; m++) {
      const c: Ctx = { G, ideal, tolLeaf: Math.max(0.02, 0.35 * cap), tolMid: 0, sign: drawerSign, g, rand: mulberry(hash(`${key}#${m}`)), cPop, loc: new Int32Array(G.N), mark: new Uint8Array(G.N) };
      const d = yield* drawMap(c, n, once);
      const s = scoreMap(c, n, d);
      if (!bestS || s.score < bestS.score) [best, bestS] = [d, s];
    }
  const district = best!;
  const dPop = new Float64Array(n);
  const pair = new Map<number, number>();
  for (let v = 0; v < G.N; v++) {
    dPop[district[v]] += G.pop[v];
    const k = district[v] * 1048576 + G.unit[v]; // unit index < 2^20
    const w = u.pop[G.unit[v]] > 0 ? G.pop[v] / u.pop[G.unit[v]] : 1 / G.pieces[G.unit[v]];
    pair.set(k, (pair.get(k) ?? 0) + w);
  }
  const pDist = new Int32Array(pair.size);
  const pUnit = new Int32Array(pair.size);
  const pFrac = new Float64Array(pair.size);
  let j = 0;
  for (const [k, f] of pair) {
    pDist[j] = Math.floor(k / 1048576);
    pUnit[j] = k % 1048576;
    pFrac[j] = f;
    j++;
  }
  const stats = bestS ? { maps: tries, maxDev: bestS.maxDev, countiesSplit: bestS.countiesSplit, cutEdges: bestS.cutEdges } : { maps: 1, maxDev: 0, countiesSplit: 0, cutEdges: 0 };
  return { key, state: u.state, n, precinct: u.precinct, x: G.x, y: G.y, pop: G.pop, unit: G.unit, county: G.county, district, dPop, pDist, pUnit, pFrac, stats };
}

/**
 * Current vote shares for every unit (precinct or county) in a state: 2024
 * results swung so the state matches its current statewide shares (logit
 * swing on the main two-party axis, re-centred; minor parties keep their 2024
 * geographic concentration). Shares flattened [unit * P + party].
 */
export function unitShares(u: Units, stateShares: number[], a: number, b: number): { s: Float64Array; w: Float64Array } {
  const P = stateShares.length;
  const S = stateShares.map((v) => v / 100);
  let SD = 0;
  let SR = 0;
  let ST = 0;
  for (let i = 0; i < u.n; i++) {
    SD += u.d[i];
    SR += u.r[i];
    ST += u.t[i];
  }
  const lg = (t: number) => Math.log(t / (1 - t));
  const cl = (t: number) => Math.min(1 - 1e-4, Math.max(1e-4, t));
  const sAB = S[a] + S[b];
  const tNow = cl(sAB > 0 ? S[a] / sAB : 0.5);
  const shift = lg(tNow) - lg(cl(SD / Math.max(1, SD + SR)));
  const oS = Math.max(1e-4, (ST - SD - SR) / Math.max(1, ST));
  const base = new Float64Array(u.n);
  for (let i = 0; i < u.n; i++) base[i] = u.d[i] + u.r[i] > 0 ? lg(cl(u.d[i] / (u.d[i] + u.r[i]))) : NaN;
  let c = 0;
  for (let it = 0; it < 20; it++) {
    let num = 0;
    let den = 0;
    let deriv = 0;
    for (let i = 0; i < u.n; i++) {
      if (Number.isNaN(base[i])) continue;
      const w = u.d[i] + u.r[i];
      const q = 1 / (1 + Math.exp(-(base[i] + shift + c)));
      num += q * w;
      den += w;
      deriv += q * (1 - q) * w;
    }
    if (den <= 0) break;
    const step = (num / den - tNow) / Math.max(deriv / den, 1e-9);
    c -= step;
    if (Math.abs(step) < 1e-9) break;
  }
  const s = new Float64Array(u.n * P);
  const w = new Float64Array(u.n);
  for (let i = 0; i < u.n; i++) {
    const o = i * P;
    if (Number.isNaN(base[i]) || u.t[i] <= 0) {
      for (let j = 0; j < P; j++) s[o + j] = S[j];
      w[i] = Math.max(1, u.pop[i] * 0.45);
      continue;
    }
    const oC = Math.max(0, (u.t[i] - u.d[i] - u.r[i]) / u.t[i]);
    let minor = 0;
    for (let j = 0; j < P; j++) {
      if (j === a || j === b) continue;
      s[o + j] = S[j] * (oC / oS);
      minor += s[o + j];
    }
    if (minor > 0.95) {
      for (let j = 0; j < P; j++) if (j !== a && j !== b) s[o + j] *= 0.95 / minor;
      minor = 0.95;
    }
    const q = sAB > 0 ? 1 / (1 + Math.exp(-(base[i] + shift + c))) : 0.5;
    s[o + a] = sAB > 0 ? (1 - minor) * q : 0;
    s[o + b] = sAB > 0 ? (1 - minor) * (1 - q) : 0;
    w[i] = u.t[i];
  }
  return { s, w };
}

/**
 * Current vote shares for each county in a state: 2024 county results, swung
 * so the state matches its current statewide shares (logit swing on the main
 * two-party axis; minor parties keep their 2024 geographic concentration).
 * Returns shares (fractions) and vote weights per county index.
 */
export function countyShares(geo: GeoData, state: string, stateShares: number[], a: number, b: number): Map<number, { s: number[]; w: number }> {
  const out = new Map<number, { s: number[]; w: number }>();
  const ids = geo.byState.get(state) ?? [];
  const [SD, SR, ST] = geo.stateVotes.get(state) ?? [1, 1, 2];
  const S = stateShares.map((v) => v / 100);
  const P = S.length;
  const lg = (t: number) => Math.log(t / (1 - t));
  const cl = (t: number) => Math.min(1 - 1e-4, Math.max(1e-4, t));
  const sAB = S[a] + S[b];
  const tNow = cl(sAB > 0 ? S[a] / sAB : 0.5);
  const t0 = cl(SD / (SD + SR));
  const oS = Math.max(1e-4, (ST - SD - SR) / ST);
  const shift = lg(tNow) - lg(t0);
  // re-centre the logit swing so the vote-weighted county average hits the statewide share
  let c = 0;
  for (let it = 0; it < 20; it++) {
    let num = 0;
    let den = 0;
    let deriv = 0;
    for (const ci of ids) {
      const k = geo.counties[ci];
      if (k.t <= 0 || k.d + k.r <= 0) continue;
      const q = 1 / (1 + Math.exp(-(lg(cl(k.d / (k.d + k.r))) + shift + c)));
      num += q * (k.d + k.r);
      den += k.d + k.r;
      deriv += q * (1 - q) * (k.d + k.r);
    }
    if (den <= 0) break;
    const step = (num / den - tNow) / Math.max(deriv / den, 1e-9);
    c -= step;
    if (Math.abs(step) < 1e-9) break;
  }
  for (const ci of ids) {
    const k = geo.counties[ci];
    if (k.t <= 0 || k.d + k.r <= 0) {
      out.set(ci, { s: S.slice(), w: Math.max(k.pop * 0.45, 1) });
      continue;
    }
    const oC = Math.max(0, (k.t - k.d - k.r) / k.t);
    const s = new Array<number>(P).fill(0);
    let minor = 0;
    for (let j = 0; j < P; j++) {
      if (j === a || j === b) continue;
      s[j] = S[j] * (oC / oS);
      minor += s[j];
    }
    if (minor > 0.95) {
      for (let j = 0; j < P; j++) if (j !== a && j !== b) s[j] *= 0.95 / minor;
      minor = 0.95;
    }
    const q = sAB > 0 ? 1 / (1 + Math.exp(-(lg(cl(k.d / (k.d + k.r))) + shift + c))) : 0.5;
    s[a] = sAB > 0 ? (1 - minor) * q : 0;
    s[b] = sAB > 0 ? (1 - minor) * (1 - q) : 0;
    out.set(ci, { s, w: k.t });
  }
  return out;
}

export function districtsFromPlan(plan: Plan, us: { s: Float64Array; w: Float64Array }, P: number, keepShares: boolean): DistrictResult[] {
  const votes = new Float64Array(plan.n * P);
  for (let j = 0; j < plan.pDist.length; j++) {
    const k = plan.pUnit[j];
    const wv = us.w[k] * plan.pFrac[j];
    const o = plan.pDist[j] * P;
    const so = k * P;
    for (let p = 0; p < P; p++) votes[o + p] += us.s[so + p] * wv;
  }
  const out: DistrictResult[] = new Array(plan.n);
  for (let d = 0; d < plan.n; d++) {
    const o = d * P;
    let tot = 0;
    for (let p = 0; p < P; p++) tot += votes[o + p];
    let w = -1;
    let top = -1;
    let second = 0;
    for (let p = 0; p < P; p++) {
      const sh = tot > 0 ? votes[o + p] / tot : 0;
      if (sh > top) {
        second = Math.max(second, top);
        top = sh;
        w = p;
      } else if (sh > second) second = sh;
    }
    out[d] = { shares: keepShares ? Array.from(votes.subarray(o, o + P), (x) => (tot > 0 ? x / tot : 0)) : [], winner: top > 0 ? w : -1, margin: top - second };
  }
  return out;
}

/** For each unit, the district holding most of its people. */
export function unitDistricts(plan: Plan, nUnits: number): Int32Array {
  const best = new Int32Array(nUnits).fill(-1);
  const bestF = new Float64Array(nUnits);
  for (let j = 0; j < plan.pDist.length; j++) {
    const k = plan.pUnit[j];
    if (plan.pFrac[j] > bestF[k]) {
      bestF[k] = plan.pFrac[j];
      best[k] = plan.pDist[j];
    }
  }
  return best;
}
