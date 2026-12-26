// ── an edited US map: each state's land in longitude and latitude, as the classic map draws it ──
// whole counties, and where precincts moved a county is split, the precincts each state holds.
// No React here: the Mac engine (mac/core) uses it too, with its own data.
import { geoAlbersUsa } from "d3-geo";
import type { Feature, Geometry } from "geojson";
import { unitOwner, type BorderMap } from "../engine/borders.ts";
import type { GeoData } from "../engine/geo.ts";
import type { Units } from "../engine/geo.ts";
import { wrongWay } from "./rings.ts";

/** where a place's precincts come from: its units and its shapes (loading them if need be) */
export interface PrecinctSource {
  units: (home: string) => Units | undefined;
  polys: (home: string) => readonly (readonly (readonly (readonly number[])[])[])[][] | null | undefined;
}

const USA_PROJ = geoAlbersUsa().scale(1300).translate([487.5, 305]);
const usInv = (x: number, y: number) => USA_PROJ.invert!([x, y]) as [number, number] | null;
/** A polygon in map units to longitude and latitude, wound for d3 (outside clockwise, holes the other way). */
export function llPoly(poly: readonly (readonly number[])[][]): number[][][] | null {
  const out: number[][][] = [];
  for (let j = 0; j < poly.length; j++) {
    const pts: number[][] = [];
    for (const [x, y] of poly[j]) {
      const ll = usInv(x, y);
      if (ll) pts.push(ll);
    }
    if (pts.length < 3) {
      if (j === 0) return null;
      continue;
    }
    const [f, l] = [pts[0], pts[pts.length - 1]];
    if (f[0] !== l[0] || f[1] !== l[1]) pts.push(f);
    if (wrongWay(pts) === (j === 0)) pts.reverse();
    out.push(pts);
  }
  return out;
}
let countyCache: { geo: GeoData; polys: number[][][][][] } | null = null;
/** every US county's polygons in longitude and latitude, wound for d3 */
export function countyPolys(geo: GeoData): number[][][][][] {
  if (countyCache?.geo === geo) return countyCache.polys;
  const polys = geo.counties.map((c) => c.polys.map((p) => llPoly(p as number[][][])).filter((p): p is number[][][] => !!p));
  countyCache = { geo, polys };
  return polys;
}
const precinctLL = new Map<string, Map<number, number[][][][]>>();
/** a US precinct shape's polygons in longitude and latitude (`gi` in its state's shapes, `all`) */
export function precinctPolys(home: string, gi: number, all: readonly (readonly (readonly (readonly number[])[])[])[][]): number[][][][] {
  const m = precinctLL.get(home) ?? precinctLL.set(home, new Map()).get(home)!;
  const hit = m.get(gi);
  if (hit) return hit;
  const out = (all[gi] ?? []).map((p) => llPoly(p as number[][][])).filter((p): p is number[][][] => !!p);
  m.set(gi, out);
  return out;
}
/** a county whose precincts are in more than one state */
export interface SplitCounty {
  /** the county's own outline, which meets its neighbours' (its precincts' outlines nearly do) */
  county: Feature<Geometry>;
  /** the state that has whatever its precincts' shapes leave open; -1 when some of it is in no state */
  under: number;
  /** each state's precincts in it */
  parts: { i: number; f: Feature<Geometry> }[];
}
export interface HolderLand {
  /** the states on the map, and each one's land (one feature, so it fills without seams) */
  ids: string[];
  feats: Feature<Geometry>[];
  byId: Map<string, Feature<Geometry>>;
  /** an edited US map's land for painting (holderPaint.ts): each state's whole counties, and the split ones */
  whole?: Feature<Geometry>[];
  splits?: SplitCounty[];
  /** some precincts' shapes are still loading (their counties go whole to the county's state) */
  pending: boolean;
}
export function holderLandFrom(geo: GeoData, bm: BorderMap, src: PrecinctSource): HolderLand {
  const cp = countyPolys(geo);
  const land = new Map<string, number[][][][]>();
  const whole = new Map<string, number[][][][]>();
  const put = (to: Map<string, number[][][][]>, id: string, ps: number[][][][]) => {
    const l = to.get(id) ?? to.set(id, []).get(id)!;
    for (const p of ps) l.push(p);
  };
  const add = (id: string, ps: number[][][][]) => put(land, id, ps);
  const pieces: { ci: number; under: string | null; parts: Map<string, number[][][][]> }[] = [];
  const split = new Set<number>();
  let pending = false;
  for (const [home, moved] of bm.pmoves) {
    const u = src.units(home);
    const all = src.polys(home);
    if (!u || !all) {
      pending = true;
      continue;
    }
    const touched = new Set<number>();
    for (const k of moved.keys()) if (k < u.n) touched.add(u.county[k]);
    const unitsOf = new Map<number, number[]>();
    for (let k = 0; k < u.n; k++) if (touched.has(u.county[k])) (unitsOf.get(u.county[k]) ?? unitsOf.set(u.county[k], []).get(u.county[k])!).push(k);
    for (const [ci, ks] of unitsOf) {
      const owners = new Set(ks.map((k) => unitOwner(bm, home, k, ci) ?? ""));
      if (owners.size === 1 && owners.has(bm.stateOf[ci] ?? "")) continue;
      split.add(ci);
      const parts = new Map<string, number[][][][]>();
      // what no precinct's shape covers goes to the owner of the precincts without one, or of the most land
      const has = new Map<string, number>();
      for (const k of ks) {
        const own = unitOwner(bm, home, k, ci);
        if (!own) continue;
        const drawn = u.geom[k] >= 0;
        has.set(own, (has.get(own) ?? 0) + (drawn ? u.area[k] : 1e9));
        if (!drawn) continue;
        const ps = precinctPolys(home, u.geom[k], all);
        add(own, ps);
        put(parts, own, ps);
      }
      pieces.push({ ci, under: owners.has("") ? null : [...has].reduce((a, b) => (b[1] > a[1] ? b : a))[0], parts });
    }
  }
  bm.stateOf.forEach((own, ci) => {
    if (!own || split.has(ci)) return;
    add(own, cp[ci]);
    put(whole, own, cp[ci]);
  });
  const ids = [...new Set([...land.keys(), ...pieces.flatMap((p) => (p.under ? [p.under] : []))])];
  const at = new Map(ids.map((id, i) => [id, i]));
  const feature = (id: string, coordinates: number[][][][] | undefined) => ({ type: "Feature", properties: { abbr: id }, geometry: { type: "MultiPolygon", coordinates: coordinates ?? [] } }) as Feature<Geometry>;
  const feats = ids.map((id) => feature(id, land.get(id)));
  return {
    ids,
    feats,
    byId: new Map(ids.map((id, i) => [id, feats[i]])),
    whole: ids.map((id) => feature(id, whole.get(id))),
    splits: pieces.map((p) => ({ county: feature("", cp[p.ci]), under: p.under ? at.get(p.under)! : -1, parts: [...p.parts].map(([id, ps]) => ({ i: at.get(id)!, f: feature(id, ps) })) })),
    pending,
  };
}
