// 3.6: world places on the classic map. Their counties and precincts are in Equal Earth map units
// (d3.geoEqualEarth().scale(2000).translate([12000, 4000])); their outlines come in longitude and
// latitude (public/w/geo.json) and are projected here the same way, without clipping at the date
// line (Chukotka's eastern end runs past 180°, as its precincts do).
import { geoEqualEarthRaw } from "d3-geo";
import type { WorldGeoFeature } from "../state/geostore.ts";

export const EE_SCALE = 2000;
export const EE_X = 12000;
export const EE_Y = 4000;
const R = Math.PI / 180;

export function eeXY(lon: number, lat: number): [number, number] {
  const [x, y] = geoEqualEarthRaw(lon * R, lat * R);
  return [EE_X + EE_SCALE * x, EE_Y - EE_SCALE * y];
}

/** A world place's outline as a path in map units, with its box. */
export function outlinePath(f: WorldGeoFeature): { path: Path2D; bbox: [number, number, number, number] } {
  const path = new Path2D();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const poly of polys)
    for (const ring of poly) {
      // the ring ends with a line back to its start, not closePath (slow on a path of many rings)
      let sx = 0, sy = 0;
      ring.forEach(([lon, lat], i) => {
        const [x, y] = eeXY(lon, lat);
        if (i) path.lineTo(x, y);
        else {
          path.moveTo(x, y);
          sx = x;
          sy = y;
        }
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
      });
      if (ring.length) path.lineTo(sx, sy);
    }
  return { path, bbox: [x0, y0, x1, y1] };
}
