// Real longitude/latitude for the globe. US states come from the Census (us-atlas),
// every other place on the ballot from expandedGeo, and the quiet rest of the
// world from a 110m country set. A border is an edge two places already share.
// A strait is not a border: the two shores do not share an edge.
import { feature } from "topojson-client";
import type { GeometryCollection } from "topojson-specification";
import { geoArea } from "d3-geo";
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
  countries: Feature[];
}

const FIPS_TO_ID = new Map(ENTITIES.filter((e) => e.fips).map((e) => [e.fips!, e.id]));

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

/** Places the election can colour, and the edges two of them already share. */
export function buildSphereLand(statesTopo: unknown, expanded: unknown, countriesTopo: unknown): SphereLand {
  const places: SpherePlace[] = [];
  const half = new Map<string, { id: string; ax: number; ay: number; bx: number; by: number }>();
  const edges: SphereEdge[] = [];

  const addGeom = (id: string, geom: Geometry) => {
    for (const ring of ringsOf(geom)) {
      for (let i = 0; i < ring.length - 1; i++) {
        const a = ring[i];
        const b = ring[i + 1];
        const ka = keyOf(a[0], a[1]);
        const kb = keyOf(b[0], b[1]);
        if (ka === kb) continue;
        const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
        const prev = half.get(key);
        if (!prev) half.set(key, { id, ax: a[0], ay: a[1], bx: b[0], by: b[1] });
        else if (prev.id !== id) {
          edges.push({ a: prev.id, b: id, ax: prev.ax, ay: prev.ay, bx: prev.bx, by: prev.by });
          half.delete(key);
        }
      }
    }
  };

  const statesObj = (statesTopo as { objects: { states: GeometryCollection } }).objects.states;
  const states = feature(statesTopo as never, statesObj);
  for (const f of states.features) {
    const fips = String(f.id ?? "").padStart(2, "0");
    const id = FIPS_TO_ID.get(fips);
    if (!id || !f.geometry) continue;
    const geometry = oriented(f.geometry);
    const feat: Feature = { ...f, geometry };
    places.push({ id, kind: "us", feature: feat });
    addGeom(id, geometry);
  }

  const exp = expanded as { features: { properties?: { abbr?: string }; geometry: Geometry }[] };
  for (const f of exp.features) {
    const id = f.properties?.abbr;
    if (!id || !f.geometry) continue;
    const geometry = oriented(f.geometry);
    const feat: Feature = { type: "Feature", id, properties: { id }, geometry };
    places.push({ id, kind: "exp", feature: feat });
    addGeom(id, geometry);
  }

  const worldObj = (countriesTopo as { objects: { countries: GeometryCollection } }).objects.countries;
  const world = feature(countriesTopo as never, worldObj);
  const countries = world.features.filter((f) => !!f.geometry).map((f) => {
    const geometry = oriented(f.geometry!);
    return geometry === f.geometry ? f : { ...f, geometry };
  });
  return { places, edges, countries };
}
