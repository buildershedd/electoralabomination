// The globe and the flat map are longitude and latitude. County shapes, precincts,
// cities and roads are stored in the old map's Albers USA units. This turns
// those units back into longitude and latitude, so an edited save lands on the
// same coast it always did.
import { geoAlbersUsa, geoCentroid, geoContains, geoMercator, geoOrthographic, type GeoProjection } from "d3-geo";
import { mesh } from "../engine/topojson.ts";
import type { GeoData, Polygon } from "../engine/geo.ts";
import type { Feature, Geometry, Position } from "geojson";
import expandedGeo from "../data/expandedGeo.json" with { type: "json" };
import expandedMap from "../data/expandedMap.json" with { type: "json" };

export type Mode = "globe" | "flat";

export interface View {
  mode: Mode;
  lon: number;
  lat: number;
  k: number;
}

export const HOME: View = { mode: "globe", lon: -96, lat: 38, k: 1 };

/** The county map's projection: one map unit is one pixel at this scale. */
export const albersUsa = geoAlbersUsa().scale(1300).translate([487.5, 305]);

export function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

export function globeRadius(v: View, W: number, H: number) {
  return Math.min(W, H) * 0.46 * v.k;
}

export function flatScale(v: View, W: number, H: number) {
  const y80 = Math.log(Math.tan(Math.PI / 4 + (80 * Math.PI) / 360));
  const fit = Math.min(W / (2 * Math.PI), H / (2 * y80)) * 0.96;
  return fit * v.k;
}

export function projectionFor(v: View, W: number, H: number): GeoProjection {
  if (v.mode === "globe") {
    return geoOrthographic().rotate([-v.lon, -v.lat]).scale(globeRadius(v, W, H)).translate([W / 2, H / 2]).clipAngle(90).precision(0.4);
  }
  return geoMercator().center([v.lon, v.lat]).scale(flatScale(v, W, H)).translate([W / 2, H / 2]).clipExtent([[0, 0], [W, H]]).precision(0.4);
}

/** Screen pixels per old map unit, so cities come in as you zoom the way they used to. */
export function pxPerUnit(proj: GeoProjection) {
  return proj.scale() / 1300;
}

/** Fit the camera to one place. */
export function fitView(mode: Mode, feature: Feature | { type: "FeatureCollection"; features: Feature[] }, W: number, H: number): View {
  const pad = 36;
  if (mode === "globe") {
    const c = geoCentroid(feature);
    const proj = geoOrthographic().rotate([-c[0], -c[1]]).fitExtent([[pad, pad], [W - pad, H - pad]], feature).clipAngle(90);
    const base = Math.min(W, H) * 0.46;
    return { mode, lon: c[0], lat: clamp(c[1], -90, 90), k: clamp(proj.scale() / base, 0.55, 48) };
  }
  const c = geoCentroid(feature);
  const proj = geoMercator().center([c[0], c[1]]);
  proj.clipExtent(null);
  proj.fitExtent([[pad, pad], [W - pad, H - pad]], feature);
  const y80 = Math.log(Math.tan(Math.PI / 4 + (80 * Math.PI) / 360));
  const base = Math.min(W / (2 * Math.PI), H / (2 * y80)) * 0.96;
  const center = proj.center();
  return { mode, lon: center[0], lat: clamp(center[1], -80, 80), k: clamp(proj.scale() / base, 0.55, 80) };
}

/** A map-unit point, back on the Earth. Null when it falls outside the projection. */
export function mapToLl(x: number, y: number): [number, number] | null {
  const p = albersUsa.invert?.([x, y]);
  if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return null;
  if (Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90) return null;
  return [p[0], p[1]];
}

interface Fit {
  lon0: number;
  lat0: number;
  lon1: number;
  lat1: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function walkBBox(c: unknown, b: number[]) {
  if (Array.isArray(c) && typeof c[0] === "number") {
    b[0] = Math.min(b[0], c[0]);
    b[1] = Math.min(b[1], c[1]);
    b[2] = Math.max(b[2], c[0]);
    b[3] = Math.max(b[3], c[1]);
    return;
  }
  if (Array.isArray(c)) for (const k of c) walkBBox(k, b);
}

const FITS: Map<string, Fit> = (() => {
  const geo = expandedGeo as { features: { properties?: { abbr?: string }; geometry: Geometry }[] };
  const map = expandedMap as { places: { id: string; rings: number[][] }[] };
  const byId = new Map(geo.features.map((f) => [f.properties?.abbr ?? "", f]));
  const out = new Map<string, Fit>();
  for (const p of map.places) {
    const f = byId.get(p.id);
    if (!f?.geometry) continue;
    const lb = [Infinity, Infinity, -Infinity, -Infinity];
    walkBBox(f.geometry.type === "GeometryCollection" ? [] : (f.geometry as { coordinates: unknown }).coordinates, lb);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const ring of p.rings) {
      for (let i = 0; i < ring.length; i += 2) {
        const x = ring[i] / 10;
        const y = ring[i + 1] / 10;
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
      }
    }
    if (!Number.isFinite(lb[0]) || x0 === Infinity) continue;
    out.set(p.id, { lon0: lb[0], lat0: lb[1], lon1: lb[2], lat1: lb[3], x0, y0, x1, y1 });
  }
  return out;
})();

/** An expanded place's map point, back to longitude and latitude (the fit used when the reference was built). */
export function placeToLl(id: string, x: number, y: number): [number, number] | null {
  const f = FITS.get(id);
  if (!f) return mapToLl(x, y);
  const lon = f.lon0 + ((x - f.x0) / (f.x1 - f.x0 || 1)) * (f.lon1 - f.lon0);
  const lat = f.lat1 - ((y - f.y0) / (f.y1 - f.y0 || 1)) * (f.lat1 - f.lat0);
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
  return [lon, lat];
}

/** Longitude and latitude into that place's map units, for hitting its admin counties. */
export function llToPlace(id: string, lon: number, lat: number): [number, number] | null {
  const f = FITS.get(id);
  if (!f) return null;
  return [
    ((lon - f.lon0) / (f.lon1 - f.lon0 || 1)) * (f.x1 - f.x0) + f.x0,
    ((f.lat1 - lat) / (f.lat1 - f.lat0 || 1)) * (f.y1 - f.y0) + f.y0,
  ];
}

function ringLl(ring: [number, number][], at: (x: number, y: number) => [number, number] | null): Position[] | null {
  const out: Position[] = [];
  for (const [x, y] of ring) {
    const p = at(x, y);
    if (p) out.push(p);
  }
  if (out.length < 4) return null;
  const a = out[0];
  const b = out[out.length - 1];
  if (a[0] !== b[0] || a[1] !== b[1]) out.push([a[0], a[1]]);
  return out;
}

/** One feature per county, in longitude and latitude. Built once. */
const countyCache = new WeakMap<GeoData, { features: Feature[]; boxes: [number, number, number, number][] }>();

export function countyFeatures(geo: GeoData): { features: Feature[]; boxes: [number, number, number, number][] } {
  const hit = countyCache.get(geo);
  if (hit) return hit;
  const features: Feature[] = [];
  const boxes: [number, number, number, number][] = [];
  geo.counties.forEach((c, i) => {
    const coordinates = c.polys
      .map((poly) => poly.map((ring) => ringLl(ring, mapToLl)).filter((r): r is Position[] => !!r))
      .filter((poly) => poly.length > 0);
    const feature: Feature = {
      type: "Feature",
      id: i,
      properties: { fips: c.fips },
      geometry: { type: "MultiPolygon", coordinates },
    };
    features.push(feature);
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    walkBBox(coordinates, b);
    boxes.push(b as [number, number, number, number]);
  });
  const out = { features, boxes };
  countyCache.set(geo, out);
  return out;
}

/** Which county contains this point, or null. */
export function countyAtLl(geo: GeoData, ll: [number, number]): number | null {
  const { features, boxes } = countyFeatures(geo);
  for (let i = features.length - 1; i >= 0; i--) {
    const b = boxes[i];
    if (!b || ll[0] < b[0] || ll[0] > b[2] || ll[1] < b[1] || ll[1] > b[3]) continue;
    if (geoContains(features[i], ll)) return i;
  }
  return null;
}

const polyCache = new Map<string, Feature | null>();

/** Precinct or district polygons (map units) as one longitude/latitude feature. */
export function mapPolysFeature(key: string, polys: Polygon[]): Feature | null {
  if (polyCache.has(key)) return polyCache.get(key) ?? null;
  const coordinates = polys
    .map((poly) => poly.map((ring) => ringLl(ring, mapToLl)).filter((r): r is Position[] => !!r))
    .filter((poly) => poly.length > 0);
  const feature: Feature | null = coordinates.length
    ? { type: "Feature", properties: {}, geometry: { type: "MultiPolygon", coordinates } }
    : null;
  polyCache.set(key, feature);
  return feature;
}

/** Admin rings stored in tenths of an expanded place's map. `key` must be unique per shape. */
export function tenthsFeature(place: string, rings: number[][], key: string): Feature | null {
  const ck = `th|${key}`;
  if (polyCache.has(ck)) return polyCache.get(ck) ?? null;
  const coordinates = rings
    .map((flat) => {
      const ring: [number, number][] = [];
      for (let i = 0; i + 1 < flat.length; i += 2) ring.push([flat[i] / 10, flat[i + 1] / 10]);
      return ringLl(ring, (x, y) => placeToLl(place, x, y));
    })
    .filter((r): r is Position[] => !!r);
  const feature: Feature | null = coordinates.length
    ? { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates } }
    : null;
  polyCache.set(ck, feature);
  return feature;
}

const lineCache = new Map<string, [number, number][][]>();

/**
 * State borders under an edited county map: a line only where the owner changes,
 * and never a line between two pieces of water.
 */
export function ownerBorders(geo: GeoData, stateOf: readonly (string | null)[], key: string, sea: boolean): [number, number][][] {
  const k = `${key}|${sea ? "s" : "d"}`;
  const hit = lineCache.get(k);
  if (hit) return hit;
  const idx = new Map(geo.counties.map((c, i) => [c.fips, i]));
  const owner = (a: { id: string }) => stateOf[idx.get(String(a.id)) ?? -1] ?? "";
  const topo = geo.topo as { objects: { counties: unknown } };
  const raw = mesh(topo, topo.objects.counties, (a: { id: string }, b: { id: string }) => {
    if (a === b) return false;
    const oa = owner(a);
    const ob = owner(b);
    if (oa === ob) return false;
    if (!oa || !ob) return false;
    if (sea && (!oa || !ob)) return false;
    return true;
  }) as { coordinates?: number[][][] };
  const lines: [number, number][][] = [];
  for (const line of raw.coordinates ?? []) {
    let run: [number, number][] = [];
    const flush = () => {
      if (run.length > 1) lines.push(run);
      run = [];
    };
    for (const pt of line) {
      const ll = mapToLl(pt[0], pt[1]);
      if (!ll) flush();
      else run.push(ll);
    }
    flush();
  }
  lineCache.set(k, lines);
  return lines;
}

/** Quiet land shares a key per country, so provincial lines vanish but a country border stays. Water has no key. */
export type LandRole = "paint" | "quiet" | "water";

export function borderKey(role: LandRole, holder: string): string {
  if (role === "water") return "";
  if (role === "quiet") return `\0${holder}`;
  return holder;
}

/** A white gap line only where two drawn lands have different owners. A line never crosses water. */
export function drawEdge(a: string, b: string): boolean {
  return !!a && !!b && a !== b;
}
