// The results map in longitude and latitude, for the fronts that draw it flat or as a globe (native/common/geo.h
// does the projecting). As the web app's map: places filled whole by their result, constituencies where a
// country has its real ones, and the rest of the world's land, which can be added.
import { shade, type MapDeps } from "./map-shapes.ts";

export interface WorldDeps extends MapDeps {
  mapPlaces: () => [string, string][];
  placeLand: (id: string) => number[][] | null;
  allLand: () => string[];
  refPlaces: () => [number, number, string, number, number, number][];
  refRoads: () => number[][];
}

/** 0 land that isn't on the map, 1 a place on it, 2 one of a place's constituencies */
export type Kind = 0 | 1 | 2;

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const round = (rings: number[][]) => rings.map((r) => r.map(r3));

/** A ring's middle and its box's size, for framing. */
function middle(ring: number[]) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (let i = 0; i < ring.length; i += 2) {
    a = Math.min(a, ring[i]); c = Math.max(c, ring[i]);
    b = Math.min(b, ring[i + 1]); d = Math.max(d, ring[i + 1]);
  }
  return { x: (a + c) / 2, y: (b + d) / 2, size: (c - a) * (d - b), box: [a, b, c, d] };
}

/** a tie for the lead, where the web map draws stripes: the tied parties' colours, mixed */
function tie(parties: any[], tied: number[]): string {
  const rgb = tied.map((j) => parseInt(String(parties[j]?.color ?? "#888888").slice(1), 16));
  return "#" + [16, 8, 0].map((at) => Math.round(rgb.reduce((s, v) => s + ((v >> at) & 255), 0) / rgb.length).toString(16).padStart(2, "0")).join("");
}

/** The box to open on, [west, south, east, north]: the places' main body, not far-off islands. */
function frame(places: number[][][]): number[] {
  const main = places.map((rings) => rings.map(middle).sort((p, q) => q.size - p.size)[0]).filter(Boolean);
  if (!main.length) return [-180, -60, 180, 75];
  const median = (v: number[]) => v.sort((p, q) => p - q)[v.length >> 1];
  const cx = median(main.map((m) => m.x)), cy = median(main.map((m) => m.y));
  const near = (x: number) => ((x - cx + 540) % 360) - 180;
  const big = places.flatMap((rings) => {
    const parts = rings.map(middle);
    const most = Math.max(...parts.map((p) => p.size));
    return parts.filter((p) => p.size >= most * 0.02);
  });
  const close = big.filter((p) => Math.hypot(near(p.x), p.y - cy) < 45);
  // a map that's mostly in one part of the world is framed there; the whole world is framed whole
  if (close.length < big.length * 0.6) return [-170, -56, 190, 78];
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of close.length ? close : main) {
    const shift = cx + near(p.x) - p.x;
    box[0] = Math.min(box[0], p.box[0] + shift); box[2] = Math.max(box[2], p.box[2] + shift);
    box[1] = Math.min(box[1], p.box[1]); box[3] = Math.max(box[3], p.box[3]);
  }
  // a small map is framed no closer than about 12° across
  for (const [lo, hi] of [[0, 2], [1, 3]]) {
    if (box[hi] - box[lo] < 12) {
      const mid = (box[lo] + box[hi]) / 2;
      box[lo] = mid - 6; box[hi] = mid + 6;
    }
  }
  return box.map(r3);
}

export function mapWorld(d: WorldDeps, have: string) {
  const results = d.results();
  const parties = results.parties;
  const byId = new Map<string, any>(results.entities.map((e: any) => [e.id, e]));
  const places: string[] = [], kinds: Kind[] = [], colors: (string | null)[] = [], rings: number[][][] = [], inside: number[] = [];
  const within: number[][][] = [], lines: number[][] = [];
  const add = (place: string, kind: Kind, color: string | null, land: number[][], w = -1) => {
    places.push(place); kinds.push(kind); colors.push(color); rings.push(land); inside.push(w);
  };
  const shown = new Map(d.mapPlaces());
  for (const id of d.allLand()) {
    const land = !shown.has(id) && d.placeLand(id);
    if (land) add(id, 0, null, land);
  }
  const real = new Map(d.seatResults().map((p) => [p.place, p]));
  const framed: number[][][] = [];
  for (const [id, holder] of shown) {
    const land = d.placeLand(id);
    if (!land) continue;
    framed.push(land);
    if (real.has(holder)) continue;
    const e = byId.get(holder) ?? byId.get(id);
    const w = e ? e.plurality : -1;
    const second = e ? Math.max(0, ...e.shares.filter((_: number, j: number) => j !== w)) : 0;
    const most = e?.seats ? Math.max(...e.seats) : 0;
    const tied: number[] = w < 0 && most > 0 ? e.seats.flatMap((n: number, j: number) => (n === most ? [j] : [])) : [];
    add(holder, 1, tied.length > 1 ? tie(parties, tied) : shade(parties, w, w >= 0 ? (e.shares[w] - second) / 100 : 0), land);
  }
  for (const [id, p] of real) {
    const land = d.seatLand(id);
    if (!land) continue;
    const w = land.within ? within.push(round(land.within)) - 1 : -1;
    (land.seats as number[][][]).forEach((seat, i) => add(id, 2, shade(parties, p.results[2 * i], p.results[2 * i + 1]), round(seat), w));
    lines.push(...round(land.lines));
  }
  const key = [kinds.length, lines.length, places[0], places[places.length - 1], [...shown.keys()].join()].join("|");
  if (key === have) return { key, colors };
  return { key, colors, places, kinds, rings, inside, within, lines, frame: frame(framed) };
}

/** Natural Earth's cities, towns and roads: places as [lon, lat, name, zoom they show from, capital], most
 *  important first; roads as [class 0 trunk 1 major 2 minor, zoom, lon, lat, lon, lat, …]. */
export function mapWorldRefs(d: WorldDeps, name: (s: string) => string) {
  const places = d.refPlaces().map(([x, y, n, pop, z, cap]) => [x / 100, y / 100, name(n), z / 10, cap, pop]);
  const roads = d.refRoads().map((r) => {
    const out = [r[0], r[1] / 10];
    let x = 0, y = 0;
    for (let i = 2; i + 1 < r.length; i += 2) {
      x += r[i]; y += r[i + 1];
      out.push(x / 1000, y / 1000);
    }
    return out;
  });
  return { places, roads };
}
