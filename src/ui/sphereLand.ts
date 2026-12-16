// Real longitude and latitude for the globe. US states come from the Census (us-atlas),
// every other place on the ballot from expandedGeo, and the quiet rest of the
// world from a 110m country set. A border is an edge two places already share,
// or the same line traced twice (a nation border from two different maps).
// A strait is not a border: the two shores do not share an edge.
import { feature } from "topojson-client";
import type { GeometryCollection } from "topojson-specification";
import { geoArea, geoCentroid, geoContains } from "d3-geo";
import { ENTITIES } from "../data/base.ts";
import type { Feature, Geometry, Position } from "geojson";

export interface SpherePlace {
  id: string;
  kind: "us" | "exp";
  feature: Feature;
}

export interface SphereEdge {
  a: string;
  b: string;
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

export interface SphereLand {
  places: SpherePlace[];
  edges: SphereEdge[];
  /** shared borders between countries the election does not already draw */
  nationEdges: SphereEdge[];
  countries: Feature[];
  /** country ids whose land is already a place, so the crude outline is not drawn */
  covered: Set<string>;
  /** which country a place sits in, so quiet land keeps country borders and drops provincial ones */
  placeCountry: Map<string, string>;
}

const FIPS_TO_ID = new Map(ENTITIES.filter((e) => e.fips).map((e) => [e.fips!, e.id]));

/** How close two traces of the same border can be, in degrees. A strait is wider. */
const NEAR = 0.035;

interface Half {
  id: string;
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

function ringsOf(geom: Geometry): Position[][] {
  if (geom.type === "Polygon") return geom.coordinates;
  if (geom.type === "MultiPolygon") return geom.coordinates.flat();
  return [];
}

/** A ring traced the wrong way round is the whole ocean with a hole. Turn it back into the island. */
function wind(rings: Position[][]): Position[][] {
  if (geoArea({ type: "Polygon", coordinates: rings }) <= 2 * Math.PI) return rings;
  return rings.map((r) => r.slice().reverse());
}

function oriented(geom: Geometry): Geometry {
  if (geom.type === "Polygon") {
    const coordinates = wind(geom.coordinates);
    return coordinates === geom.coordinates ? geom : { type: "Polygon", coordinates };
  }
  if (geom.type === "MultiPolygon") {
    let changed = false;
    const coordinates = geom.coordinates.map((rings) => {
      const next = wind(rings);
      if (next !== rings) changed = true;
      return next;
    });
    return changed ? { type: "MultiPolygon", coordinates } : geom;
  }
  return geom;
}

function keyOf(x: number, y: number): string {
  return `${x.toFixed(4)},${y.toFixed(4)}`;
}

function share(parts: { id: string; geom: Geometry }[]): { edges: SphereEdge[]; exterior: Half[] } {
  const half = new Map<string, Half>();
  const edges: SphereEdge[] = [];
  for (const part of parts) {
    for (const ring of ringsOf(part.geom)) {
      for (let i = 0; i < ring.length - 1; i++) {
        const a = ring[i];
        const b = ring[i + 1];
        const ka = keyOf(a[0], a[1]);
        const kb = keyOf(b[0], b[1]);
        if (ka === kb) continue;
        const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
        const prev = half.get(key);
        if (!prev) half.set(key, { id: part.id, ax: a[0], ay: a[1], bx: b[0], by: b[1] });
        else if (prev.id !== part.id) {
          edges.push({ a: prev.id, b: part.id, ax: prev.ax, ay: prev.ay, bx: prev.bx, by: prev.by });
          half.delete(key);
        }
      }
    }
  }
  return { edges, exterior: [...half.values()] };
}

function distPointSeg(px: number, py: number, e: Half): number {
  const vx = e.bx - e.ax;
  const vy = e.by - e.ay;
  const l2 = vx * vx + vy * vy || 1;
  let t = ((px - e.ax) * vx + (py - e.ay) * vy) / l2;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return Math.hypot(px - (e.ax + t * vx), py - (e.ay + t * vy));
}

/** Two maps of the same border do not share vertices. Keep one trace, as a state line. */
function nearBorders(exterior: Half[]): SphereEdge[] {
  const CELL = 0.04;
  const grid = new Map<string, number[]>();
  const put = (i: number, x: number, y: number) => {
    const k = `${Math.round(x / CELL)},${Math.round(y / CELL)}`;
    const bucket = grid.get(k);
    if (bucket) {
      if (bucket[bucket.length - 1] !== i) bucket.push(i);
    } else grid.set(k, [i]);
  };
  exterior.forEach((e, i) => {
    const dx = e.bx - e.ax;
    const dy = e.by - e.ay;
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / CELL));
    for (let s = 0; s <= n; s++) put(i, e.ax + (dx * s) / n, e.ay + (dy * s) / n);
  });
  const out: SphereEdge[] = [];
  const seen = new Int32Array(exterior.length);
  let mark = 1;
  for (let i = 0; i < exterior.length; i++) {
    const e = exterior[i];
    const dx = e.bx - e.ax;
    const dy = e.by - e.ay;
    if (Math.abs(dx) > 40) continue;
    const len = Math.hypot(dx, dy);
    if (len < 1e-8) continue;
    const ux = dx / len;
    const uy = dy / len;
    const x = (e.ax + e.bx) / 2;
    const y = (e.ay + e.by) / 2;
    const gx = Math.round(x / CELL);
    const gy = Math.round(y / CELL);
    let hit: string | null = null;
    mark++;
    for (let oy = -1; oy <= 1 && !hit; oy++) {
      for (let ox = -1; ox <= 1 && !hit; ox++) {
        const bucket = grid.get(`${gx + ox},${gy + oy}`);
        if (!bucket) continue;
        for (const j of bucket) {
          if (j === i || seen[j] === mark) continue;
          seen[j] = mark;
          const o = exterior[j];
          if (o.id === e.id) continue;
          if (e.id >= o.id) continue;
          const odx = o.bx - o.ax;
          const ody = o.by - o.ay;
          const ol = Math.hypot(odx, ody) || 1;
          if (Math.abs((ux * odx + uy * ody) / ol) < 0.65) continue;
          if (distPointSeg(x, y, o) <= NEAR) {
            hit = o.id;
            break;
          }
        }
      }
    }
    if (hit) out.push({ a: e.id, b: hit, ax: e.ax, ay: e.ay, bx: e.bx, by: e.by });
  }
  return out;
}

function boxOf(f: Feature): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const walk = (c: unknown) => {
    if (Array.isArray(c) && typeof c[0] === "number") {
      x0 = Math.min(x0, c[0]);
      y0 = Math.min(y0, c[1]);
      x1 = Math.max(x1, c[0]);
      y1 = Math.max(y1, c[1]);
      return;
    }
    if (Array.isArray(c)) for (const k of c) walk(k);
  };
  const g = f.geometry;
  if (g && "coordinates" in g) walk(g.coordinates);
  return [x0, y0, x1, y1];
}

/** Places the election can colour, and the edges two of them already share. */
export function buildSphereLand(statesTopo: unknown, expanded: unknown, countriesTopo: unknown): SphereLand {
  const places: SpherePlace[] = [];
  const parts: { id: string; geom: Geometry }[] = [];

  const statesObj = (statesTopo as { objects: { states: GeometryCollection } }).objects.states;
  const states = feature(statesTopo as never, statesObj);
  for (const f of states.features) {
    const fips = String(f.id ?? "").padStart(2, "0");
    const id = FIPS_TO_ID.get(fips);
    if (!id || !f.geometry) continue;
    const geometry = oriented(f.geometry);
    places.push({ id, kind: "us", feature: { ...f, geometry } });
    parts.push({ id, geom: geometry });
  }

  const exp = expanded as { features: { properties?: { abbr?: string }; geometry: Geometry }[] };
  for (const f of exp.features) {
    const id = f.properties?.abbr;
    if (!id || !f.geometry) continue;
    const geometry = oriented(f.geometry);
    places.push({ id, kind: "exp", feature: { type: "Feature", id, properties: { id }, geometry } });
    parts.push({ id, geom: geometry });
  }

  const worldObj = (countriesTopo as { objects: { countries: GeometryCollection } }).objects.countries;
  const world = feature(countriesTopo as never, worldObj);
  const countries = world.features.filter((f) => !!f.geometry).map((f) => {
    const geometry = oriented(f.geometry!);
    return geometry === f.geometry ? f : { ...f, geometry };
  });

  const cents = places.map((p) => geoCentroid(p.feature));
  const covered = new Set<string>();
  const placeCountry = new Map<string, string>();
  for (const country of countries) {
    const id = String(country.id ?? "");
    if (!id) continue;
    const [x0, y0, x1, y1] = boxOf(country);
    let any = false;
    for (let i = 0; i < places.length; i++) {
      if (placeCountry.has(places[i].id)) continue;
      const c = cents[i];
      if (c[0] < x0 || c[0] > x1 || c[1] < y0 || c[1] > y1) continue;
      if (geoContains(country, c)) {
        placeCountry.set(places[i].id, id);
        any = true;
      }
    }
    if (any) covered.add(id);
  }

  const shared = share(parts);
  const countryParts = countries
    .filter((f) => f.geometry && !covered.has(String(f.id ?? "")))
    .map((f) => ({ id: String(f.id ?? ""), geom: f.geometry! }));
  const nations = share(countryParts);
  const edges = shared.edges.concat(nearBorders(shared.exterior));
  return { places, edges, nationEdges: nations.edges, countries, covered, placeCountry };
}
