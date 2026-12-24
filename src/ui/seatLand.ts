// Real constituencies on the maps of a whole country (Britain, Germany, Japan and South Korea, under their own
// templates): each one's land, and the lines between them. The outlines run a little out over the sea and the
// next place, so a map clips them to the place as it draws it.
import type { Feature, Geometry } from "geojson";
import type { EntityResult } from "../engine/types.ts";
import { realSeats, seatCountry, seatOutlines, type SeatFile } from "../engine/realSeats.ts";
import { getSeatFile } from "../state/geostore.ts";

export interface SeatLand {
  /** each constituency, in the place's own order */
  feats: Feature<Geometry>[];
  /** the lines between them */
  lines: Feature<Geometry>;
}
const made = new WeakMap<object, SeatLand>();
function read(p: SeatFile[string]): SeatLand {
  const hit = made.get(p);
  if (hit) return hit;
  const { seats, lines } = seatOutlines(p);
  const out: SeatLand = {
    feats: seats.map((coordinates) => ({ type: "Feature", properties: {}, geometry: { type: "MultiPolygon", coordinates } })),
    lines: { type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: lines } },
  };
  made.set(p, out);
  return out;
}

/** A place's constituencies as land, or null when its districts aren't the real ones (or while they load). */
export function seatLand(e: EntityResult | undefined): SeatLand | null {
  if (!e?.districts || !realSeats(e)) return null;
  const p = getSeatFile(seatCountry(e.id))?.[e.id];
  return p && p.s.length === e.districts.length ? read(p) : null;
}
