// Real constituencies on the maps of a whole country (Britain, Germany, Japan and South Korea, under their own
// templates): each one's land, and the lines between them. The outlines run a little out over the sea and the
// next place, so a map clips them to the place as it draws it.
import type { Feature, Geometry } from "geojson";
import type { EntityResult } from "../engine/types.ts";
import { getSeatFile, type SeatFile } from "../state/geostore.ts";
import { realSeats } from "./seatNames.ts";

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
  const arcs = p.a.map((a) => {
    const out: [number, number][] = [];
    let x = 0, y = 0;
    for (let i = 0; i + 1 < a.length; i += 2) out.push([(x += a[i]) / 1000, (y += a[i + 1]) / 1000]);
    return out;
  });
  const ring = (r: number[]) => {
    const pts: [number, number][] = [];
    for (const k of r) {
      const a = k < 0 ? arcs[~k].slice().reverse() : arcs[k];
      for (let i = pts.length ? 1 : 0; i < a.length; i++) pts.push(a[i]);
    }
    return pts;
  };
  const out: SeatLand = {
    feats: p.s.map((polys) => ({ type: "Feature", properties: {}, geometry: { type: "MultiPolygon", coordinates: polys.map((q) => q.map(ring)) } })),
    lines: { type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: arcs.slice(0, p.n) } },
  };
  made.set(p, out);
  return out;
}
const countryOf = (id: string) => (id === "JP" ? "jp" : id === "KR" ? "kr" : id.startsWith("DE") ? "de" : "uk");

/** A place's constituencies as land, or null when its districts aren't the real ones (or while they load). */
export function seatLand(e: EntityResult | undefined): SeatLand | null {
  if (!e?.districts || !realSeats(e)) return null;
  const p = getSeatFile(countryOf(e.id))?.[e.id];
  return p && p.s.length === e.districts.length ? read(p) : null;
}
