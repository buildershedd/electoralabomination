// Precinct shapes for an edited state's voting units. Its units come from real states
// (engine/borders.ts mergeUnits) and keep the shapes they have in their own state's files, so the
// shapes are borrowed through `from`; merged unit i draws shapes[i] (its geom is i). Units with no
// precinct shape draw as their county.
import type { GeoData, Polygon, Units } from "../engine/geo.ts";
import type { UnitPart } from "../engine/borders.ts";
import { getShapePolys, getShapes } from "../state/geostore.ts";
import { countyPaths } from "./mapdraw.ts";

export interface EditedShapes {
  shapes: Path2D[];
  polys: Polygon[][];
}

const cache = new WeakMap<Units, EditedShapes>();

/** Shapes for merged units, indexed by unit; null until every donor state's shapes have loaded. */
export function editedShapes(geo: GeoData, info: { units: Units; from?: { part: number; unit: number }[]; parts?: UnitPart[] }): EditedShapes | null {
  const hit = cache.get(info.units);
  if (hit) return hit;
  const { units, from, parts } = info;
  if (!from || !parts) return null;
  const donorShapes = parts.map((p) => (p.units.precinct ? getShapes(p.state) : []));
  const donorPolys = parts.map((p) => (p.units.precinct ? getShapePolys(p.state) : []));
  if (donorShapes.some((x) => !x) || donorPolys.some((x) => !x)) return null;
  const cp = countyPaths(geo);
  const shapes: Path2D[] = new Array(units.n);
  const polys: Polygon[][] = new Array(units.n);
  from.forEach((f, i) => {
    const p = parts[f.part];
    const g = p.units.geom[f.unit];
    const sh = donorShapes[f.part]!;
    const po = donorPolys[f.part]!;
    if (g >= 0 && sh[g] && po[g]) {
      shapes[i] = sh[g];
      polys[i] = po[g];
    } else {
      const ci = units.county[i];
      shapes[i] = cp[ci];
      polys[i] = geo.counties[ci]?.polys ?? [];
    }
  });
  const out: EditedShapes = { shapes, polys };
  cache.set(info.units, out);
  return out;
}
