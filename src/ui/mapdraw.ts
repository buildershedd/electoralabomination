import { Delaunay } from "d3-delaunay";
import type { SplitLineData } from "../engine/splitlines.ts";
import type { GeoData, Polygon, Ring } from "../engine/geo.ts";
import type { Plan } from "../engine/redistrict.ts";
import { mesh } from "../engine/topojson.ts";
import { classifyMesh, expandedEdges, outlineMesh, type Seg } from "../engine/xmesh.ts";

export function polysPath(polys: Polygon[], into?: Path2D): Path2D {
  const p = into ?? new Path2D();
  for (const poly of polys)
    for (const r of poly) {
      if (r.length < 3) continue;
      p.moveTo(r[0][0], r[0][1]);
      for (let i = 1; i < r.length; i++) p.lineTo(r[i][0], r[i][1]);
      p.closePath();
    }
  return p;
}

const countyPathCache = new WeakMap<GeoData, Path2D[]>();
export function countyPaths(geo: GeoData): Path2D[] {
  let c = countyPathCache.get(geo);
  if (!c) {
    c = geo.counties.map((k) => polysPath(k.polys));
    countyPathCache.set(geo, c);
  }
  return c;
}

function linesPath(ml: { coordinates: number[][][] }): Path2D {
  const p = new Path2D();
  for (const line of ml.coordinates) {
    if (line.length < 2) continue;
    p.moveTo(line[0][0], line[0][1]);
    for (let i = 1; i < line.length; i++) p.lineTo(line[i][0], line[i][1]);
  }
  return p;
}

function segsPath(segs: readonly Seg[]): Path2D {
  const p = new Path2D();
  if (!segs.length) return p;
  // endpoints are tenths of a map unit; chain them so a coast joins the way a TopoJSON arc does
  const key = (x: number, y: number) => `${Math.round(x * 10)}:${Math.round(y * 10)}`;
  const at = new Map<string, number[]>();
  const add = (k: string, i: number) => {
    const list = at.get(k);
    if (list) list.push(i);
    else at.set(k, [i]);
  };
  segs.forEach((s, i) => {
    add(key(s.x1, s.y1), i);
    add(key(s.x2, s.y2), i);
  });
  const used = new Uint8Array(segs.length);
  const take = (k: string): number => {
    const list = at.get(k);
    if (!list) return -1;
    for (const i of list) if (!used[i]) return i;
    return -1;
  };
  for (let start = 0; start < segs.length; start++) {
    if (used[start]) continue;
    used[start] = 1;
    const back: { x: number; y: number }[] = [];
    let k = key(segs[start].x1, segs[start].y1);
    for (let guard = 0; guard < segs.length; guard++) {
      const n = take(k);
      if (n < 0) break;
      used[n] = 1;
      const s = segs[n];
      const k1 = key(s.x1, s.y1);
      if (k1 === k) {
        back.push({ x: s.x2, y: s.y2 });
        k = key(s.x2, s.y2);
      } else {
        back.push({ x: s.x1, y: s.y1 });
        k = k1;
      }
    }
    const chain = back.reverse();
    chain.push({ x: segs[start].x1, y: segs[start].y1 }, { x: segs[start].x2, y: segs[start].y2 });
    k = key(segs[start].x2, segs[start].y2);
    for (let guard = 0; guard < segs.length; guard++) {
      const n = take(k);
      if (n < 0) break;
      used[n] = 1;
      const s = segs[n];
      const k1 = key(s.x1, s.y1);
      if (k1 === k) {
        chain.push({ x: s.x2, y: s.y2 });
        k = key(s.x2, s.y2);
      } else {
        chain.push({ x: s.x1, y: s.y1 });
        k = k1;
      }
    }
    p.moveTo(chain[0].x, chain[0].y);
    for (let i = 1; i < chain.length; i++) p.lineTo(chain[i].x, chain[i].y);
    if (chain.length > 2 && key(chain[0].x, chain[0].y) === key(chain[chain.length - 1].x, chain[chain.length - 1].y)) p.closePath();
  }
  return p;
}

const xLineCache = new Map<string, { borders: Path2D; coast: Path2D; outlines: Map<string, Path2D> }>();
/**
 * Expanded-map borders from the same rule as the US mesh: a state line only where
 * the owner changes, and a coast where the land meets water or the edge of the map.
 * `outline` is that owner's outer edge (a merged country is one shape).
 */
export function expandedLines(owner: (id: string) => string, sea: boolean, outlineId?: string | null): { borders: Path2D; coast: Path2D; outline: Path2D | null } {
  const edges = expandedEdges();
  const ids = new Set<string>();
  for (const e of edges) for (const id of e.places) ids.add(id);
  const key = [...ids].sort().map((id) => `${id}=${owner(id) || ""}`).join(";") + (sea ? "|s" : "|l");
  let hit = xLineCache.get(key);
  if (!hit) {
    const c = classifyMesh(edges, owner, sea);
    hit = { borders: segsPath(c.borders), coast: segsPath(c.coast), outlines: new Map() };
    if (xLineCache.size > 6) xLineCache.clear();
    xLineCache.set(key, hit);
  }
  let outline: Path2D | null = null;
  if (outlineId) {
    const got = hit.outlines.get(outlineId);
    if (got) outline = got;
    else {
      outline = segsPath(outlineMesh(edges, owner, outlineId));
      hit.outlines.set(outlineId, outline);
    }
  }
  return { borders: hit.borders, coast: hit.coast, outline };
}

/**
 * The crack between two traces of a border one state holds both sides of.
 * Stroking this in that state's colour, about 18 map units wide, closes it.
 * A border between two different states is not here: that gap is the state line.
 */
export function expandedBridges(owner: (id: string) => string): { owner: string; path: Path2D }[] {
  const edges = expandedEdges();
  const groups = new Map<string, Seg[]>();
  for (const e of edges) {
    const a = owner(e.places[0]) || "";
    if (!a) continue;
    const other = e.places[1];
    const b = other ? owner(other) || "" : e.beside ? owner(e.beside) || "" : "";
    if (!b || a !== b) continue;
    const list = groups.get(a);
    if (list) list.push(e);
    else groups.set(a, [e]);
  }
  return [...groups].map(([id, segs]) => ({ owner: id, path: segsPath(segs) }));
}
const meshCache = new WeakMap<GeoData, { states: Path2D; nation: Path2D }>();
export function meshes(geo: GeoData) {
  let m = meshCache.get(geo);
  if (!m) {
    const topo = geo.topo as { objects: { counties: unknown } };
    const st = (a: { id: string }, b: { id: string }) => a.id.slice(0, 2) !== b.id.slice(0, 2);
    m = {
      states: linesPath(mesh(topo, topo.objects.counties, st) as { coordinates: number[][][] }),
      nation: linesPath(mesh(topo, topo.objects.counties, (a, b) => a === b) as { coordinates: number[][][] }),
    };
    meshCache.set(geo, m);
  }
  return m;
}

const meshNoAkCache = new WeakMap<GeoData, { states: Path2D; nation: Path2D }>();
/** The same borders without Alaska and Hawaii (the Expanded map moves both into boxes of their own). */
export function meshesWithoutAlaska(geo: GeoData) {
  let m = meshNoAkCache.get(geo);
  if (!m) {
    const topo = geo.topo as { objects: { counties: unknown } };
    const inset = (a: { id: string }) => a.id.startsWith("02") || a.id.startsWith("15");
    m = {
      states: linesPath(mesh(topo, topo.objects.counties, (a: { id: string }, b: { id: string }) => a.id.slice(0, 2) !== b.id.slice(0, 2) && !inset(a) && !inset(b)) as { coordinates: number[][][] }),
      nation: linesPath(mesh(topo, topo.objects.counties, (a: { id: string }, b: { id: string }) => a === b && !inset(a)) as { coordinates: number[][][] }),
    };
    meshNoAkCache.set(geo, m);
  }
  return m;
}

/** Clip polygons to a convex cell (Sutherland–Hodgman against each cell edge). */
export function clipRing(ring: Ring, cell: [number, number][]): Ring {
  let out = ring;
  // orientation of the cell
  let area = 0;
  for (let i = 0, j = cell.length - 1; i < cell.length; j = i++) area += (cell[j][0] - cell[i][0]) * (cell[j][1] + cell[i][1]);
  const sgn = area > 0 ? 1 : -1;
  for (let e = 0; e < cell.length - 1 && out.length; e++) {
    const [ax, ay] = cell[e];
    const [bx, by] = cell[e + 1];
    const inside = (p: [number, number]) => sgn * ((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax)) >= 0;
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const cur = input[i];
      const prev = input[(i + input.length - 1) % input.length];
      const ci = inside(cur);
      const pi = inside(prev);
      if (ci !== pi) {
        const dx = cur[0] - prev[0];
        const dy = cur[1] - prev[1];
        const den = (bx - ax) * dy - (by - ay) * dx;
        const t = den === 0 ? 0 : ((bx - ax) * (ay - prev[1]) - (by - ay) * (ax - prev[0])) / den;
        out.push([prev[0] + t * dx, prev[1] + t * dy]);
      }
      if (ci) out.push(cur);
    }
  }
  return out;
}

export interface Piece {
  path: Path2D;
  district: number;
  county: number;
}

const pieceCache = new WeakMap<Plan, Piece[]>();
/** Shapes for a plan: whole counties where a county sits in one district, Voronoi slices of the county otherwise. */
const unitPieceCache = new WeakMap<Plan, Piece[]>();
/** A plan's pieces: whole counties, Voronoi slices where a county is split between districts. With an
 *  edited state's unit shapes, those shapes instead wherever a county is split (between districts, or
 *  with another state: `parted`). */
export function planPieces(geo: GeoData, plan: Plan, unitShapes?: readonly Path2D[] | null, parted?: ReadonlySet<number>): Piece[] {
  if (unitShapes && unitShapes.length && plan.unit.every((un) => un < unitShapes.length)) {
    const hit = unitPieceCache.get(plan);
    if (hit) return hit;
    const paths = countyPaths(geo);
    const byCounty = new Map<number, number[]>();
    for (let i = 0; i < plan.county.length; i++) (byCounty.get(plan.county[i]) ?? byCounty.set(plan.county[i], []).get(plan.county[i])!).push(i);
    const pieces: Piece[] = [];
    for (const [c, idx] of byCounty) {
      const d0 = plan.district[idx[0]];
      if (!parted?.has(c) && idx.every((i) => plan.district[i] === d0) && paths[c]) {
        pieces.push({ path: paths[c], district: d0, county: c });
        continue;
      }
      const byD = new Map<number, Set<number>>();
      for (const i of idx) (byD.get(plan.district[i]) ?? byD.set(plan.district[i], new Set()).get(plan.district[i])!).add(plan.unit[i]);
      for (const [d, units] of byD) {
        const path = new Path2D();
        for (const un of units) if (unitShapes[un]) path.addPath(unitShapes[un]);
        pieces.push({ path, district: d, county: c });
      }
    }
    unitPieceCache.set(plan, pieces);
    return pieces;
  }
  const hit = pieceCache.get(plan);
  if (hit) return hit;
  const byCounty = new Map<number, number[]>();
  for (let i = 0; i < plan.county.length; i++) {
    const c = plan.county[i];
    if (!byCounty.has(c)) byCounty.set(c, []);
    byCounty.get(c)!.push(i);
  }
  const pieces: Piece[] = [];
  const paths = countyPaths(geo);
  for (const [c, idx] of byCounty) {
    const d0 = plan.district[idx[0]];
    if (idx.every((i) => plan.district[i] === d0)) {
      pieces.push({ path: paths[c], district: d0, county: c });
      continue;
    }
    const k = geo.counties[c];
    if (!k) continue;
    const [x0, y0, x1, y1] = k.bbox;
    const vor = Delaunay.from(idx.map((i) => [plan.x[i], plan.y[i]] as [number, number])).voronoi([x0 - 1, y0 - 1, x1 + 1, y1 + 1]);
    // merge cells of the same district within the county into one path
    const merged = new Map<number, Path2D>();
    idx.forEach((pi, j) => {
      const cell = vor.cellPolygon(j) as [number, number][] | null;
      if (!cell) return;
      const polys: Polygon[] = k.polys.map((poly) => poly.map((r) => clipRing(r, cell)).filter((r) => r.length >= 3)).filter((p) => p.length);
      const d = plan.district[pi];
      merged.set(d, polysPath(polys, merged.get(d)));
    });
    for (const [d, path] of merged) pieces.push({ path, district: d, county: c });
  }
  pieceCache.set(plan, pieces);
  return pieces;
}

// Ids are coded in coarse colour steps (5 bits per channel, centred in each
// step) so the ±2 drift from 8-bit blending at shape seams decodes to the same
// id. Up to 32,767 ids.
export const encodeId = (id: number) => {
  const v = id + 1;
  return `rgb(${(v & 31) * 8 + 4},${((v >> 5) & 31) * 8 + 4},${((v >> 10) & 31) * 8 + 4})`;
};
const q5 = (c: number) => Math.min(31, Math.max(0, Math.round((c - 4) / 8)));
export const decodeId = (r: number, g: number, b: number) => (q5(r) | (q5(g) << 5) | (q5(b) << 10)) - 1;

/** Blend a hex colour toward a background hex by t (1 = full colour). */
export function mix(hex: string, bg: string, t: number): string {
  const p = (h: string) => {
    const s = h.replace("#", "");
    const f = s.length === 3 ? s.split("").map((c) => c + c).join("") : s;
    return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)];
  };
  const a = p(hex);
  const b = p(bg);
  const c = a.map((v, i) => Math.round(b[i] + (v - b[i]) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function stripes(ctx: CanvasRenderingContext2D, colors: string[], band = 4): CanvasPattern | string {
  const size = band * colors.length;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d")!;
  for (let x = -size; x < size * 2; x += band) {
    g.fillStyle = colors[(((x / band) % colors.length) + colors.length) % colors.length];
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + band, 0);
    g.lineTo(x + band - size, size);
    g.lineTo(x - size, size);
    g.fill();
  }
  return ctx.createPattern(c, "repeat") ?? colors[0];
}

let borderLineCache: { geo: GeoData; key: string; noAk: boolean; path: Path2D } | null = null;
/**
 * State lines under edited borders: drawn wherever two counties belong to different states (or one
 * to no state). `stateOf` is per global county index; `key` names the edit, for the cache.
 */
/** The lines between states under an edit: the county mesh, and where precincts split a county between
 *  states, lines drawn from the precincts (`split`; the county mesh leaves those counties out). */
export function editedStateLines(geo: GeoData, stateOf: readonly (string | null)[], key: string, noAk = false, split?: SplitLineData | null): Path2D {
  const k = `${key}|${split ? split.segs.length : -1}`;
  if (borderLineCache && borderLineCache.geo === geo && borderLineCache.key === k && borderLineCache.noAk === noAk) return borderLineCache.path;
  const topo = geo.topo as { objects: { counties: unknown } };
  const idx = new Map(geo.counties.map((c, i) => [c.fips, i]));
  const owner = (a: { id: string }) => stateOf[idx.get(a.id) ?? -1] ?? "";
  const cut = (a: { id: string }) => !!split?.split.has(idx.get(a.id) ?? -1);
  const ak = (a: { id: string }) => noAk && (a.id.startsWith("02") || a.id.startsWith("15"));
  const path = linesPath(mesh(topo, topo.objects.counties, (a: { id: string }, b: { id: string }) => a !== b && owner(a) !== owner(b) && !ak(a) && !ak(b) && !cut(a) && !cut(b)) as { coordinates: number[][][] });
  for (const [x1, y1, x2, y2] of split?.segs ?? []) {
    path.moveTo(x1, y1);
    path.lineTo(x2, y2);
  }
  borderLineCache = { geo, key: k, noAk, path };
  return path;
}

let seaCache: { geo: GeoData; key: string; noAk: boolean; out: { borders: Path2D; coast: Path2D } } | null = null;
/** With land in no state drawn as water: the lines between states, and the coast, which runs round
 *  the land that is in a state (its edge with no-state land included). */
export function seaLines(geo: GeoData, stateOf: readonly (string | null)[], key: string, noAk = false, split?: SplitLineData | null): { borders: Path2D; coast: Path2D } {
  const k = `${key}|${split ? split.segs.length : -1}`;
  if (seaCache && seaCache.geo === geo && seaCache.key === k && seaCache.noAk === noAk) return seaCache.out;
  const topo = geo.topo as { objects: { counties: unknown } };
  const idx = new Map(geo.counties.map((c, i) => [c.fips, i]));
  const owner = (a: { id: string }) => stateOf[idx.get(a.id) ?? -1] ?? "";
  const cut = (a: { id: string }) => !!split?.split.has(idx.get(a.id) ?? -1);
  const ak = (a: { id: string }) => noAk && (a.id.startsWith("02") || a.id.startsWith("15"));
  type A = { id: string };
  const borders = linesPath(mesh(topo, topo.objects.counties, (a: A, b: A) => a !== b && !!owner(a) && !!owner(b) && owner(a) !== owner(b) && !ak(a) && !ak(b) && !cut(a) && !cut(b)) as { coordinates: number[][][] });
  const coast = linesPath(mesh(topo, topo.objects.counties, (a: A, b: A) => (a === b ? !!owner(a) && !ak(a) && !cut(a) : !owner(a) !== !owner(b) && !ak(a) && !ak(b) && !cut(a) && !cut(b))) as { coordinates: number[][][] });
  split?.segs.forEach(([x1, y1, x2, y2], i) => {
    const [s1, s2] = split.sides[i];
    if (!s1 && !s2) return;
    const p = s1 && s2 ? borders : coast;
    p.moveTo(x1, y1);
    p.lineTo(x2, y2);
  });
  const out = { borders, coast };
  seaCache = { geo, key: k, noAk, out };
  return out;
}

const ownedCache = new Map<string, { outline: Path2D; inner: Path2D }>();
/** One state's outline and its inner county lines under edited borders (county level). */
export function ownedLines(geo: GeoData, stateOf: readonly (string | null)[], key: string, id: string, split?: SplitLineData | null): { outline: Path2D; inner: Path2D } {
  const ck = `${key}|${id}|${split ? split.segs.length : -1}`;
  const hit = ownedCache.get(ck);
  if (hit) return hit;
  const topo = geo.topo as { objects: { counties: unknown } };
  const idx = new Map(geo.counties.map((c, i) => [c.fips, i]));
  const mine = (a: { id: string }) => stateOf[idx.get(a.id) ?? -1] === id;
  // counties split between states by moved precincts: their part of the outline comes from the precincts
  const cut = (a: { id: string }) => !!split?.split.has(idx.get(a.id) ?? -1);
  const outline = linesPath(mesh(topo, topo.objects.counties, (a: { id: string }, b: { id: string }) => (a === b ? mine(a) && !cut(a) : mine(a) !== mine(b) && !cut(a) && !cut(b))) as { coordinates: number[][][] });
  if (split) split.segs.forEach(([x1, y1, x2, y2], i) => {
    const [s1, s2] = split.sides[i];
    if (s1 !== id && s2 !== id) return;
    outline.moveTo(x1, y1);
    outline.lineTo(x2, y2);
  });
  const inner = linesPath(mesh(topo, topo.objects.counties, (a: { id: string }, b: { id: string }) => a !== b && mine(a) && mine(b) && !cut(a) && !cut(b)) as { coordinates: number[][][] });
  if (ownedCache.size > 40) ownedCache.clear();
  const out = { outline, inner };
  ownedCache.set(ck, out);
  return out;
}
