// 3.6: from a place's own map units back to longitude and latitude, so the flat and globe views
// can draw its counties, precincts and districts. Each place's coordinates come from the
// projection its data was built with:
//   world places: Equal Earth, scale 2000, centred 12000,4000 (tools/gen-world)
//   the 50 states: the Albers USA of us-atlas (scale 1300, 487.5,305), before any inset moves
//   Britain and Ireland: an Albers fitted onto the classic map (tools/gen-bi-parishes)
//   Canada, Mexico, Central America and the Caribbean: the classic map's Albers
// Places drawn in the classic map's other insets (Japan, the Pacific…) have none: null.
import { geoAlbers, geoAlbersUsa, geoEqualEarth } from "d3-geo";
import { ENTITIES } from "../data/base.ts";
import { isoOf } from "../data/regions.ts";

const EE = geoEqualEarth().scale(2000).translate([12000, 4000]);
const USA = geoAlbersUsa().scale(1300).translate([487.5, 305]);
const NA = geoAlbers().scale(1300).translate([487.5, 305]);
const UK = geoAlbers().parallels([50, 59]).rotate([5, 0]).center([0, 54.2]).scale(4000).translate([0, 0]);
const FIT = { k: 0.5064869083243492, tx: 1567.0319123007728, ty: -705.527549953751 };
const BI = new Set(["EN", "SL", "WL", "NI", "CW", "IE"]);
const NA_ISO = new Set(["CAN", "MEX", "BLZ", "GTM", "SLV", "HND", "NIC", "CRI", "PAN", "CUB", "DOM", "HTI", "JAM", "BHS", "ATG", "BRB", "DMA", "GRD", "KNA", "LCA", "VCT", "TTO"]);
const BY_ID = new Map(ENTITIES.map((e) => [e.id, e]));

export type ToLonLat = (x: number, y: number) => [number, number] | null;
/** A function from a place's map units to [lon, lat], or null when its projection isn't known. */
export function toLonLat(id: string): ToLonLat | null {
  const e = BY_ID.get(id);
  if (!e) return null;
  if (e.world) return (x, y) => EE.invert!([x, y]) as [number, number] | null;
  if (e.kind === "state" && e.fips) return (x, y) => USA.invert!([x, y]) as [number, number] | null;
  if (BI.has(id)) return (x, y) => UK.invert!([(x - FIT.tx) / FIT.k, (y - FIT.ty) / FIT.k]) as [number, number] | null;
  if (NA_ISO.has(isoOf(id)) || id === "PR") return (x, y) => NA.invert!([x, y]) as [number, number] | null;
  return null;
}
