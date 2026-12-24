// 3.6: world places on the classic map. Their counties and precincts are in Equal Earth map units
// (d3.geoEqualEarth().scale(2000).translate([12000, 4000])); their outlines come in longitude and
// latitude (public/w/geo.json) and are projected here the same way, without clipping at the date
// line (Chukotka's eastern end runs past 180°, as its precincts do).
import { geoEqualEarthRaw } from "d3-geo";

export const EE_SCALE = 2000;
export const EE_X = 12000;
export const EE_Y = 4000;
const R = Math.PI / 180;

export function eeXY(lon: number, lat: number): [number, number] {
  const [x, y] = geoEqualEarthRaw(lon * R, lat * R);
  return [EE_X + EE_SCALE * x, EE_Y - EE_SCALE * y];
}
