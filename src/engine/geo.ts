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

/** Adjacency as compressed rows: neighbours of i are adj[adj0[i] .. adj0[i+1]). */
function toCSR(n: number, nb: Set<number>[]): { adj0: Int32Array; adj: Int32Array } {
  const adj0 = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) adj0[i + 1] = adj0[i] + nb[i].size;
  const adj = new Int32Array(adj0[n]);
  for (let i = 0; i < n; i++) {
    let k = adj0[i];
    for (const j of nb[i]) adj[k++] = j;
  }
  return { adj0, adj };
}

/** Join stray pieces (islands) to the nearest unit outside them until the graph is connected. */
function connectAll(n: number, x: ArrayLike<number>, y: ArrayLike<number>, nb: Set<number>[]) {
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = (a: number): number => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]];
    return a;
  };
  for (let i = 0; i < n; i++) for (const j of nb[i]) parent[find(i)] = find(j);
  for (let guard = 0; guard < n; guard++) {
    const comps = new Map<number, number[]>();
    for (let i = 0; i < n; i++) {
      const r = find(i);
      const l = comps.get(r);
      if (l) l.push(i);
      else comps.set(r, [i]);
    }
    if (comps.size <= 1) return;
    const small = [...comps.values()].sort((a, b) => a.length - b.length)[0];
    const r0 = find(small[0]);
    let bi = -1;
    let bj = -1;
    let bd = Infinity;
    for (const i of small)
      for (let j = 0; j < n; j++) {
        if (find(j) === r0) continue;
        const d = (x[i] - x[j]) ** 2 + (y[i] - y[j]) ** 2;
        if (d < bd) [bi, bj, bd] = [i, j, d];
      }
    nb[bi].add(bj);
    nb[bj].add(bi);
    parent[find(bi)] = find(bj);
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
}

export function countyUnits(geo: GeoData, fips: string): Units {
  const ids = geo.byState.get(fips) ?? [];
  const n = ids.length;
  const u: Units = { state: fips, precinct: false, n, x: new Float32Array(n), y: new Float32Array(n), area: new Float32Array(n), pop: new Float64Array(n), d: new Float64Array(n), r: new Float64Array(n), t: new Float64Array(n), county: new Int32Array(n), geom: new Int32Array(n).fill(-1), adj0: new Int32Array(n + 1), adj: new Int32Array(0) };
  const local = new Map(ids.map((ci, i) => [ci, i]));
  const nb = ids.map((ci) => new Set((geo.countyNb[ci] ?? []).map((cj) => local.get(cj)).filter((j): j is number => j !== undefined)));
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
  connectAll(n, u.x, u.y, nb);
  Object.assign(u, toCSR(n, nb));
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
  const nb = Array.from({ length: n }, () => new Set<number>());
  if (raw.a)
    raw.a.forEach((row, i) => {
      let j = i;
      for (const dlt of row) {
        j += dlt;
        if (j < n) {
          nb[i].add(j);
          nb[j].add(i);
        }
      }
    });
  connectAll(n, u.x, u.y, nb);
  Object.assign(u, toCSR(n, nb));
  return u;
}
