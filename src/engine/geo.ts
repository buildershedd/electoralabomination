/**
 * County geography: decode the app's projected TopoJSON (prepared by
 * tools/prep-geo.ts from Census/us-atlas shapes, 2020 Census populations and
 * certified 2024 county results) into planar polygons with attributes.
 * Coordinates are Albers USA screen units (975 × 610 frame).
 */
import { feature } from "./topojson.ts";

export type Ring = [number, number][];
export type Polygon = Ring[]; // [outer, ...holes]

export interface County {
  fips: string;
  name: string;
  state: string; // state FIPS, 2 digits
  pop: number;
  /** 2024 votes */
  d: number;
  r: number;
  t: number;
  cx: number;
  cy: number;
  area: number;
  polys: Polygon[];
  bbox: [number, number, number, number];
}

export interface GeoData {
  counties: County[];
  byState: Map<string, number[]>;
  /** 2024 totals per state from the county file: [d, r, total] */
  stateVotes: Map<string, [number, number, number]>;
  stateBBox: Map<string, [number, number, number, number]>;
  /** neighbouring counties (shared border), by global county index */
  countyNb: number[][];
  topo: unknown;
}

export function ringArea(r: Ring): number {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  return a / 2;
}

export function polysArea(polys: Polygon[]): number {
  let a = 0;
  for (const p of polys) {
    if (!p.length) continue;
    a += Math.abs(ringArea(p[0]));
    for (let k = 1; k < p.length; k++) a -= Math.abs(ringArea(p[k]));
  }
  return Math.max(0, a);
}

export function polysCentroid(polys: Polygon[]): [number, number] {
  let cx = 0;
  let cy = 0;
  let A = 0;
  for (const p of polys) {
    for (let k = 0; k < p.length; k++) {
      const r = p[k];
      const sign = k === 0 ? 1 : -1;
      let a = 0;
      let x = 0;
      let y = 0;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const f = r[j][0] * r[i][1] - r[i][0] * r[j][1];
        a += f;
        x += (r[j][0] + r[i][0]) * f;
        y += (r[j][1] + r[i][1]) * f;
      }
      const s = Math.sign(a) * sign;
      A += Math.abs(a) * sign;
      cx += x * s;
      cy += y * s;
    }
  }
  if (Math.abs(A) < 1e-9) {
    const r = polys[0]?.[0] ?? [[0, 0]];
    return [r.reduce((s, q) => s + q[0], 0) / r.length, r.reduce((s, q) => s + q[1], 0) / r.length];
  }
  return [cx / (3 * A), cy / (3 * A)];
}

export function bboxOf(polys: Polygon[]): [number, number, number, number] {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of polys)
    for (const r of p)
      for (const [x, y] of r) {
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
      }
  return [x0, y0, x1, y1];
}

/** Even-odd point-in-polygon over all rings. */
export function insidePolys(x: number, y: number, polys: Polygon[]): boolean {
  let inside = false;
  for (const p of polys)
    for (const r of p)
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const xi = r[i][0];
        const yi = r[i][1];
        const xj = r[j][0];
        const yj = r[j][1];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
  return inside;
}

interface RawGeo {
  topo: { objects: { counties: { geometries: { arcs: unknown }[] } } };
  /** [fips, pop, d, r, t, name] aligned with topo geometries */
  attrs: [string, number, number, number, number, string?][];
}

export function decodeGeo(raw: RawGeo): GeoData {
  const fc = feature(raw.topo, raw.topo.objects.counties) as { features: { id: string; geometry: { type: string; coordinates: unknown } | null }[] };
  const counties: County[] = [];
  const byState = new Map<string, number[]>();
  const stateVotes = new Map<string, [number, number, number]>();
  const stateBBox = new Map<string, [number, number, number, number]>();
  fc.features.forEach((f, i) => {
    const g = f.geometry;
    if (!g) return;
    const polys = (g.type === "Polygon" ? [g.coordinates] : g.coordinates) as Polygon[];
    const [fips, pop, d, r, t, name] = raw.attrs[i];
    const [cx, cy] = polysCentroid(polys);
    const bbox = bboxOf(polys);
    const c: County = { fips, name: name ?? fips, state: fips.slice(0, 2), pop, d, r, t, cx, cy, area: polysArea(polys), polys, bbox };
    const idx = counties.push(c) - 1;
    if (!byState.has(c.state)) byState.set(c.state, []);
    byState.get(c.state)!.push(idx);
    const sv = stateVotes.get(c.state) ?? [0, 0, 0];
    stateVotes.set(c.state, [sv[0] + d, sv[1] + r, sv[2] + t]);
    const sb = stateBBox.get(c.state) ?? [Infinity, Infinity, -Infinity, -Infinity];
    stateBBox.set(c.state, [Math.min(sb[0], bbox[0]), Math.min(sb[1], bbox[1]), Math.max(sb[2], bbox[2]), Math.max(sb[3], bbox[3])]);
  });
  // neighbours: counties whose shapes share an arc
  const fipsIdx = new Map(counties.map((c, i) => [c.fips, i]));
  const owners = new Map<number, number[]>();
  const flat = (a: unknown, out: number[]): number[] => {
    if (typeof a === "number") out.push(a < 0 ? ~a : a);
    else for (const x of a as unknown[]) flat(x, out);
    return out;
  };
  raw.topo.objects.counties.geometries.forEach((g, i) => {
    const ci = fipsIdx.get(raw.attrs[i][0]);
    if (ci === undefined) return;
    for (const a of new Set(flat(g.arcs, []))) {
      const l = owners.get(a);
      if (l) l.push(ci);
      else owners.set(a, [ci]);
    }
  });
  const nbSets = counties.map(() => new Set<number>());
  for (const l of owners.values()) for (const a of l) for (const b of l) if (a !== b) nbSets[a].add(b);
  const countyNb = nbSets.map((s) => [...s]);
  return { counties, byState, stateVotes, stateBBox, countyNb, topo: raw.topo };
}

/** Which units touch, as it's being built: each unit's neighbours in the order they were added, each
 *  once. (A Set per unit is most of a second's work for a country's 164,000 precincts.) */
export class Links {
  readonly n: number;
  private head: Int32Array;
  private tail: Int32Array;
  private next: Int32Array;
  private to: Int32Array;
  private used = 0;
  constructor(n: number) {
    this.n = n;
    this.head = new Int32Array(n).fill(-1);
    this.tail = new Int32Array(n).fill(-1);
    this.next = new Int32Array(Math.max(16, n * 6));
    this.to = new Int32Array(this.next.length);
  }
  /** i and j touch */
  add(i: number, j: number) {
    this.one(i, j);
    this.one(j, i);
  }
  /** j is listed as i's neighbour (one way only) */
  one(i: number, j: number) {
    for (let k = this.head[i]; k >= 0; k = this.next[k]) if (this.to[k] === j) return;
    if (this.used === this.to.length) {
      const bigger = (a: Int32Array) => {
        const b = new Int32Array(a.length * 2);
        b.set(a);
        return b;
      };
      this.next = bigger(this.next);
      this.to = bigger(this.to);
    }
    const k = this.used++;
    this.to[k] = j;
    this.next[k] = -1;
    if (this.head[i] < 0) this.head[i] = k;
    else this.next[this.tail[i]] = k;
    this.tail[i] = k;
  }
  /** as compressed rows: neighbours of i are adj[adj0[i] .. adj0[i+1]) */
  rows(): { adj0: Int32Array; adj: Int32Array } {
    const adj0 = new Int32Array(this.n + 1);
    const adj = new Int32Array(this.used);
    let at = 0;
    for (let i = 0; i < this.n; i++) {
      adj0[i] = at;
      for (let k = this.head[i]; k >= 0; k = this.next[k]) adj[at++] = this.to[k];
    }
    adj0[this.n] = at;
    return { adj0, adj };
  }
  /** every link added so far, once from each end */
  each(f: (i: number, j: number) => void) {
    for (let i = 0; i < this.n; i++) for (let k = this.head[i]; k >= 0; k = this.next[k]) f(i, this.to[k]);
  }
}

/** Join stray pieces (islands) to the nearest unit outside them until the graph is connected. */
export function connectAll(x: ArrayLike<number>, y: ArrayLike<number>, nb: Links) {
  const n = nb.n;
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = (a: number): number => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]];
    return a;
  };
  nb.each((i, j) => (parent[find(i)] = find(j)));
  // each group: its size, its lowest unit, and its units as a chain
  const size = new Int32Array(n);
  const low = new Int32Array(n).fill(-1);
  const head = new Int32Array(n).fill(-1);
  const tail = new Int32Array(n).fill(-1);
  const next = new Int32Array(n).fill(-1);
  let groups = 0;
  for (let i = 0; i < n; i++) {
    const r = find(i);
    if (low[r] < 0) {
      low[r] = head[r] = i;
      groups++;
    } else next[tail[r]] = i;
    tail[r] = i;
    size[r]++;
  }
  if (groups <= 1) return;
  // the smallest group first, then the one with the lowest unit (a heap; stale entries are skipped)
  const heap: { r: number; size: number; low: number }[] = [];
  const less = (p: { size: number; low: number }, q: { size: number; low: number }) => p.size < q.size || (p.size === q.size && p.low < q.low);
  const push = (r: number) => {
    const v = { r, size: size[r], low: low[r] };
    let i = heap.push(v) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (!less(v, heap[up])) break;
      heap[i] = heap[up];
      i = up;
    }
    heap[i] = v;
  };
  const pop = () => {
    const top = heap[0];
    const v = heap.pop()!;
    if (heap.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && less(heap[c + 1], heap[c])) c++;
        if (!less(heap[c], v)) break;
        heap[i] = heap[c];
        i = c;
      }
      heap[i] = v;
    }
    return top;
  };
  for (let i = 0; i < n; i++) if (parent[i] === i) push(i);

  // a k-d tree of the units, each node with its box and, when all its units are in one group, a unit
  // of it: a search skips its own group's parts of the map
  const LEAF = 12;
  const perm = Int32Array.from({ length: n }, (_, i) => i);
  const box: number[] = [];
  const kids: number[] = [];
  const span: number[] = [];
  const build = (lo: number, hi: number): number => {
    const id = span.length >> 1;
    span.push(lo, hi);
    kids.push(-1, -1);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let q = lo; q < hi; q++) {
      const px = x[perm[q]], py = y[perm[q]];
      if (px < x0) x0 = px;
      if (px > x1) x1 = px;
      if (py < y0) y0 = py;
      if (py > y1) y1 = py;
    }
    box.push(x0, y0, x1, y1);
    if (hi - lo <= LEAF) return id;
    const v = x1 - x0 >= y1 - y0 ? x : y;
    // the middle unit along the longer side (quickselect)
    const mid = (lo + hi) >> 1;
    let a = lo, b = hi - 1;
    while (a < b) {
      const pv = v[perm[(a + b) >> 1]];
      let i = a, j = b;
      while (i <= j) {
        while (v[perm[i]] < pv) i++;
        while (v[perm[j]] > pv) j--;
        if (i <= j) {
          const t = perm[i];
          perm[i] = perm[j];
          perm[j] = t;
          i++;
          j--;
        }
      }
      if (mid <= j) b = j;
      else if (mid >= i) a = i;
      else break;
    }
    const l = build(lo, mid);
    const r = build(mid, hi);
    kids[2 * id] = l;
    kids[2 * id + 1] = r;
    return id;
  };
  build(0, n);
  const nodes = span.length >> 1;
  const one = new Int32Array(nodes);
  const mark = () => {
    for (let id = nodes - 1; id >= 0; id--) {
      if (kids[2 * id] < 0) {
        const u = perm[span[2 * id]];
        const r = find(u);
        let same = true;
        for (let q = span[2 * id] + 1; q < span[2 * id + 1] && same; q++) same = find(perm[q]) === r;
        one[id] = same ? u : -1;
      } else {
        const l = one[kids[2 * id]], r = one[kids[2 * id + 1]];
        one[id] = l >= 0 && r >= 0 && find(l) === find(r) ? l : -1;
      }
    }
  };
  mark();
  let marked = groups;
  let bi = -1, bj = -1, bd = Infinity;
  const away = (id: number, px: number, py: number) => {
    const dx = px < box[4 * id] ? box[4 * id] - px : px > box[4 * id + 2] ? px - box[4 * id + 2] : 0;
    const dy = py < box[4 * id + 1] ? box[4 * id + 1] - py : py > box[4 * id + 3] ? py - box[4 * id + 3] : 0;
    return dx * dx + dy * dy;
  };
  const search = (id: number, i: number, r0: number) => {
    if (one[id] >= 0 && find(one[id]) === r0) return;
    const l = kids[2 * id];
    if (l < 0) {
      for (let q = span[2 * id]; q < span[2 * id + 1]; q++) {
        const j = perm[q];
        const d = (x[i] - x[j]) ** 2 + (y[i] - y[j]) ** 2;
        // equal distances: the lowest unit of the group, then the lowest outside it
        if (d > bd || (d === bd && (i > bi || (i === bi && j > bj))) || find(j) === r0) continue;
        bi = i;
        bj = j;
        bd = d;
      }
      return;
    }
    const r = kids[2 * id + 1];
    const dl = away(l, x[i], y[i]), dr = away(r, x[i], y[i]);
    if (dl <= dr) {
      if (dl <= bd) search(l, i, r0);
      if (dr <= bd) search(r, i, r0);
    } else {
      if (dr <= bd) search(r, i, r0);
      if (dl <= bd) search(l, i, r0);
    }
  };
  while (groups > 1) {
    const top = pop();
    if (find(top.r) !== top.r || size[top.r] !== top.size) continue;
    const r0 = top.r;
    bi = bj = -1;
    bd = Infinity;
    for (let i = head[r0]; i >= 0; i = next[i]) search(0, i, r0);
    if (bi < 0) return;
    nb.add(bi, bj);
    // the smaller group goes under the other; its chain is added to the end
    const r1 = find(bj);
    parent[r0] = r1;
    size[r1] += size[r0];
    low[r1] = Math.min(low[r1], low[r0]);
    next[tail[r1]] = head[r0];
    tail[r1] = tail[r0];
    groups--;
    push(r1);
    if (groups * 2 < marked) {
      mark();
      marked = groups;
    }
  }
}

/**
 * Voting units for one state: precincts (NYT 2024 precinct results) where
 * available, whole counties otherwise. Population per precinct is the county's
 * 2020 Census count split by votes cast.
 */
export interface Units {
  state: string;
  precinct: boolean;
  n: number;
  x: Float32Array;
  y: Float32Array;
  area: Float32Array;
  pop: Float64Array;
  d: Float64Array;
  r: Float64Array;
  t: Float64Array;
  /** global county index */
  county: Int32Array;
  /** index into the state's precinct shapes; -1 = drawn from the county shape */
  geom: Int32Array;
  /** units that share a border: neighbours of i are adj[adj0[i] .. adj0[i+1]) */
  adj0: Int32Array;
  adj: Int32Array;
  /** Expanded-US places: region names (unit county = -2 - region index) and unit names */
  regions?: string[];
  names?: string[];
  /** Expanded places whose map counties and precincts aren't these regions and units one for one: which
   *  map county and map precinct (in the xd/ file's order) each unit is in */
  onMap?: { county: Int32Array; precinct: Int32Array };
}

export function countyUnits(geo: GeoData, fips: string): Units {
  const ids = geo.byState.get(fips) ?? [];
  const n = ids.length;
  const u: Units = { state: fips, precinct: false, n, x: new Float32Array(n), y: new Float32Array(n), area: new Float32Array(n), pop: new Float64Array(n), d: new Float64Array(n), r: new Float64Array(n), t: new Float64Array(n), county: new Int32Array(n), geom: new Int32Array(n).fill(-1), adj0: new Int32Array(n + 1), adj: new Int32Array(0) };
  const local = new Map(ids.map((ci, i) => [ci, i]));
  // each county's neighbours in the order the county map lists them
  const nb = new Links(n);
  ids.forEach((ci, i) => {
    for (const cj of geo.countyNb[ci] ?? []) {
      const j = local.get(cj);
      if (j !== undefined) nb.one(i, j);
    }
  });
  ids.forEach((ci, i) => {
    const c = geo.counties[ci];
    u.x[i] = c.cx;
    u.y[i] = c.cy;
    u.area[i] = c.area;
    u.pop[i] = c.pop;
    u.d[i] = c.d;
    u.r[i] = c.r;
    u.t[i] = c.t;
    u.county[i] = ci;
  });
  connectAll(u.x, u.y, nb);
  Object.assign(u, nb.rows());
  return u;
}

export function decodeUnits(geo: GeoData, fips: string, raw: { c: string[]; u: number[][]; a?: number[][]; x?: number; n?: string[] }): Units {
  const fipsToIdx = new Map((geo.byState.get(fips) ?? []).map((ci) => [geo.counties[ci].fips, ci]));
  const n = raw.u.length;
  const u: Units = { state: fips, precinct: true, n, x: new Float32Array(n), y: new Float32Array(n), area: new Float32Array(n), pop: new Float64Array(n), d: new Float64Array(n), r: new Float64Array(n), t: new Float64Array(n), county: new Int32Array(n), geom: new Int32Array(n), adj0: new Int32Array(n + 1), adj: new Int32Array(0) };
  raw.u.forEach((row, i) => {
    u.x[i] = row[0] / 10;
    u.y[i] = row[1] / 10;
    u.area[i] = row[2] / 100;
    u.pop[i] = row[3];
    u.d[i] = row[4];
    u.r[i] = row[5];
    u.t[i] = row[6];
    u.county[i] = raw.x ? -2 - row[7] : (fipsToIdx.get(raw.c[row[7]]) ?? -1);
    u.geom[i] = row[8];
  });
  if (raw.x) {
    u.regions = raw.c;
    u.names = raw.n;
  }
  const nb = new Links(n);
  if (raw.a)
    raw.a.forEach((row, i) => {
      let j = i;
      for (const dlt of row) {
        j += dlt;
        if (j < n) nb.add(i, j);
      }
    });
  connectAll(u.x, u.y, nb);
  Object.assign(u, nb.rows());
  return u;
}
