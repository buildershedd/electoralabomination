// The broadcast's map of every area but the US: Germany, the EU, China, North America, the whole
// world, or a map of one's own (the US and Canada, say). The places are drawn from the world map's
// outlines, each area on a projection centred on it (equal-area, so Canada isn't stretched), the whole
// world on Natural Earth; far-off places (Réunion on a map of the EU) go in boxes at the side. US
// states count county by county, as on the US map; the places of a small map district by district.
import { geoAzimuthalEqualArea, geoNaturalEarth1, geoPath, type GeoProjection } from "d3-geo";
import type { Feature, Geometry } from "geojson";
import { ENTITIES } from "../../data/base.ts";
import { customPlaces, hasUS, regionOf, regionPlaces } from "../../data/regions.ts";
import { expandedOwner } from "../../engine/borders.ts";
import type { Contest, ContestNow, Night, NightNow } from "../../engine/night.ts";
import { withTickets } from "../../engine/tickets.ts";
import { mesh } from "../../engine/topojson.ts";
import type { Settings } from "../../engine/types.ts";
import { ensurePlace, geo, getAdmin, getWorldGeo, type WorldGeoFeature } from "../../state/geostore.ts";
import { sim } from "../context.ts";
import { rollShares } from "../GeoMap.tsx";
import { countyPolys } from "../holderLand.ts";
import { mix } from "../mapdraw.ts";
import type { Rect } from "../MapView.tsx";
import { toLonLat } from "../placeSpace.ts";
import { boundsOf } from "../rings.ts";
import { colorOf } from "../util.ts";
import { borderLines, features } from "../WorldCanvas.tsx";
import { Thin } from "../worldRef.ts";
import { placeCounties, type Counties, type MapPal } from "./maps.ts";

type Poly = number[][][];
type LL = [number, number];
const STATES = new Set(ENTITIES.filter((e) => e.kind === "state" || e.kind === "district").map((e) => e.id));
const ENT = new Map(ENTITIES.map((e) => [e.id, e]));
const RAD = Math.PI / 180;

/** Is the night's map drawn here (not the US's own, nor the 3.5 Expanded map with its boxes)? */
export function usesRegion(s: Settings): boolean {
  const r = regionOf(s);
  return r !== "usa" && r !== "legacy";
}

const polysOf = (f: Feature<Geometry>): Poly[] => (f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : f.geometry.type === "Polygon" ? [f.geometry.coordinates] : []);
const featOf = (coordinates: Poly[]): Feature<Geometry> => ({ type: "Feature", properties: {}, geometry: { type: "MultiPolygon", coordinates } });
/** degrees between two points */
function apart(a: LL, b: LL): number {
  const c = Math.sin(a[1] * RAD) * Math.sin(b[1] * RAD) + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.cos((a[0] - b[0]) * RAD);
  return Math.acos(Math.max(-1, Math.min(1, c))) / RAD;
}
/** a polygon's middle and its size (square degrees, narrowed toward the poles) */
function partOf(p: Poly): { mid: LL; size: number } {
  const [[w, s], [e, n]] = boundsOf([p]);
  const east = e >= w ? e : e + 360;
  const lon = (w + east) / 2, lat = (s + n) / 2;
  let a = 0;
  const r = p[0];
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if (Math.abs(r[i][0] - r[j][0]) > 180) continue;
    a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  }
  return { mid: [lon > 180 ? lon - 360 : lon, lat], size: Math.abs(a / 2) * Math.cos(lat * RAD) };
}
/** a place's main land: its biggest piece and what lies near it (a country's far islands left out) */
function mainland(ps: Poly[]): { polys: Poly[]; mid: LL; rad: number } {
  if (!ps.length) return { polys: [], mid: [0, 0], rad: 0 };
  const parts = ps.map(partOf);
  const top = parts.reduce((a, b) => (b.size > a.size ? b : a));
  const polys = ps.filter((_, i) => parts[i] === top || (apart(parts[i].mid, top.mid) < 24 && (parts[i].size > top.size * 0.002 || apart(parts[i].mid, top.mid) < 4)));
  const [[w, so], [e, n]] = boundsOf(polys);
  return { polys, mid: top.mid, rad: apart([w, so], [e, n]) / 2 };
}
const mains = new WeakMap<object, ReturnType<typeof mainland>>();
function mainOf(f: Feature<Geometry>) {
  let m = mains.get(f);
  if (!m) mains.set(f, (m = mainland(polysOf(f))));
  return m;
}

/** a projection centred on some land and fitted to a box; how the land measures on it */
function centred(polys: Poly[], box: Rect): { proj: GeoProjection; k: number; at: Rect; wide: boolean } {
  const [[w, s], [e, n]] = boundsOf(polys);
  const east = e >= w ? e : e + 360;
  const wide = east - w > 150;
  const lon = (w + east) / 2;
  const proj = wide ? geoNaturalEarth1().rotate([w <= -170 && east >= 170 ? -11 : -lon, 0]) : geoAzimuthalEqualArea().rotate([-lon, -(s + n) / 2]).clipAngle(120);
  proj.scale(1000).translate([0, 0]).precision(0.4);
  // (thinned: only the extent is wanted)
  const thin = polys.map((p) => [p[0].length < 60 ? p[0] : [...p[0].filter((_, i) => i % 4 === 0), p[0][p[0].length - 1]]]);
  const [[x0, y0], [x1, y1]] = geoPath(proj).bounds(featOf(thin));
  const W = box[2] - box[0], H = box[3] - box[1];
  const k = Math.min(W / Math.max(1, x1 - x0), H / Math.max(1, y1 - y0));
  const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
  proj.scale(1000 * k).translate([cx - (k * (x0 + x1)) / 2, cy - (k * (y0 + y1)) / 2]);
  return { proj, k, at: [cx - (k * (x1 - x0)) / 2, cy - (k * (y1 - y0)) / 2, cx + (k * (x1 - x0)) / 2, cy + (k * (y1 - y0)) / 2], wide };
}

interface Shape {
  path: Path2D;
  box: Rect;
}
/** a place of the count: the world map's places and the US counties it holds */
interface Holding {
  ids: string[];
  cs: number[];
}
export interface RegionMap {
  /** what's framed, in map units (about 1250 × 720) */
  box: Rect;
  /** the world map's places on it, by their ids */
  shapes: Map<string, Shape>;
  holds: Map<string, Holding>;
  county: (ci: number) => Shape;
  /** the land that isn't on the map, the lines between places, the edge of the world */
  land: Path2D;
  lines: Path2D;
  sphere: Path2D | null;
  boxes: Rect[];
  /** the projection a place is drawn on */
  projOf: (id: string) => GeoProjection;
}

const box0 = (): Rect => [Infinity, Infinity, -Infinity, -Infinity];
const grow = (a: Rect, b: Rect) => {
  if (b[0] < a[0]) a[0] = b[0];
  if (b[1] < a[1]) a[1] = b[1];
  if (b[2] > a[2]) a[2] = b[2];
  if (b[3] > a[3]) a[3] = b[3];
};
/** a path that also keeps its box */
class Boxed extends Thin {
  box = box0();
  override moveTo(x: number, y: number) {
    super.moveTo(x, y);
    grow(this.box, [x, y, x, y]);
  }
  override lineTo(x: number, y: number) {
    super.lineTo(x, y);
    grow(this.box, [x, y, x, y]);
  }
}
const drawn = (proj: GeoProjection, f: Parameters<ReturnType<typeof geoPath>>[0]): Shape => {
  const b = new Boxed();
  geoPath(proj, b as unknown as CanvasRenderingContext2D)(f);
  return { path: b.p, box: b.box };
};

const AREA: Rect = [24, 24, 1226, 696];
let kept: { key: string; src: WorldGeoFeature[]; geo: unknown; map: RegionMap } | null = null;

/** The map for these settings (null while its outlines load). */
export function regionMap(settings: Settings): RegionMap | null {
  const src = getWorldGeo();
  const region = regionOf(settings);
  const us = hasUS(region);
  if (!src || (us && !geo)) return null;
  const s = withTickets(settings);
  const bm = sim.borderMapFor(s);
  const eff = sim.effectiveBorders(s);
  const key = `${region}|${region === "custom" ? [...customPlaces()].join() : ""}|${bm?.key ?? ""}`;
  if (kept?.key === key && kept.src === src && kept.geo === geo) return kept.map;

  const feats = features(src);
  const ids = regionPlaces(region);
  const mine = feats.filter((f) => ids.has(String(f.properties?.abbr)) || (us && STATES.has(String(f.properties?.abbr)) && (region !== "custom" || customPlaces().has(String(f.properties?.abbr)) || f.properties?.abbr === "DC")));
  const idOf = (f: Feature<Geometry>) => String(f.properties?.abbr);

  // everything in one frame, unless a few far-off places would shrink the rest: those get boxes
  // (the high Arctic's islands are drawn, not framed)
  const land = (fs: readonly Feature<Geometry>[]) => fs.flatMap((f) => {
    const { polys, mid } = mainOf(f);
    return polys.length > 1 && mid[1] < 71 ? polys.filter((p) => partOf(p).mid[1] < 71) : polys;
  });
  const list = mine.length ? mine : feats;
  let view = centred(land(list), AREA);
  let far: Feature<Geometry>[] = [];
  if (mine.length > 2) {
    const mids = mine.map((f) => mainOf(f).mid);
    const median = (i: 0 | 1) => mids.map((c) => c[i]).sort((a, b) => a - b)[mids.length >> 1];
    const c: LL = [median(0), median(1)];
    const near = mine.filter((_, i) => apart(mids[i], c) < 42);
    if (near.length < mine.length && near.length >= mine.length * 0.62) {
      const core = centred(land(near), AREA);
      if (view.wide || view.k < core.k * 0.62) {
        view = core;
        far = mine.filter((f) => !near.includes(f));
      }
    }
  }
  // the far places in groups of neighbours, a box each, beside the map or under it
  const groups: Feature<Geometry>[][] = [];
  for (const f of far) {
    const at = groups.find((g) => g.some((q) => apart(mainOf(q).mid, mainOf(f).mid) < 3 + mainOf(q).rad + mainOf(f).rad));
    if (at) at.push(f);
    else groups.push([f]);
  }
  const boxes: Rect[] = [];
  const box: Rect = [...view.at];
  const own = new Map<string, GeoProjection>();
  if (groups.length) {
    const tall = (box[2] - box[0]) / (box[3] - box[1]) < 1.5;
    const L = tall ? box[3] - box[1] : box[2] - box[0];
    const lanes = Math.ceil(groups.length / 6);
    const each = Math.ceil(groups.length / lanes);
    const size = Math.min(tall ? 190 : 230, (L - 10 * (each - 1)) / each);
    groups.forEach((g, i) => {
      const lane = Math.floor(i / each), k = i % each;
      const a = k * (size + 10), b = 22 + lane * (size + 10);
      const r: Rect = tall ? [view.at[0] - b - size, view.at[3] - a - size, view.at[0] - b, view.at[3] - a] : [view.at[0] + a, view.at[3] + b, view.at[0] + a + size, view.at[3] + b + size * 0.8];
      const v = centred(land(g), [r[0] + 10, r[1] + 10, r[2] - 10, r[3] - 10]);
      for (const f of g) own.set(idOf(f), v.proj);
      boxes.push(r);
      grow(box, r);
    });
  }
  const main = view.proj;
  main.clipExtent([[-900, -900], [2150, 1620]]);
  const projOf = (id: string) => own.get(id) ?? main;

  const shapes = new Map<string, Shape>();
  for (const f of mine) shapes.set(idOf(f), drawn(projOf(idOf(f)), f));
  const on = new Set(mine);
  const other = drawn(main, { type: "FeatureCollection", features: feats.filter((f) => !on.has(f)) } as never).path;

  // who holds what, under any edit
  const holds = new Map<string, Holding>();
  const hold = (p: string) => holds.get(p) ?? holds.set(p, { ids: [], cs: [] }).get(p)!;
  for (const f of mine) {
    const id = idOf(f);
    if (STATES.has(id)) continue;
    const to = eff ? expandedOwner(eff, id, "*") : id;
    if (to) hold(to).ids.push(id);
  }

  // the US: its counties, and the lines between its states as the counties lie
  const cs = new Map<number, Shape>();
  const stateOf = (ci: number) => (bm ? bm.stateOf[ci] : FIPS.get(geo!.counties[ci].fips.slice(0, 2))) ?? null;
  const homeOf = (ci: number) => FIPS.get(geo!.counties[ci].fips.slice(0, 2)) ?? "";
  const county = (ci: number): Shape => {
    let c = cs.get(ci);
    if (!c) cs.set(ci, (c = drawn(projOf(homeOf(ci)), featOf(countyPolys(geo!)[ci]))));
    return c;
  };
  const lines = new Path2D();
  if (us && geo) {
    const g = geo;
    const seen = new Set<string>();
    g.counties.forEach((_, ci) => {
      const p = stateOf(ci);
      if (p) seen.add(p);
    });
    for (const p of seen) hold(p).cs = placeCounties(p);
    const idx = new Map(g.counties.map((c, i) => [c.fips, i]));
    const topo = g.topo as { objects: { counties: unknown } };
    const of = (a: { id: string }) => stateOf(idx.get(a.id) ?? -1);
    const ml = mesh(topo, topo.objects.counties, (a: { id: string }, b: { id: string }) => (a === b ? !!of(a) : of(a) !== of(b))) as { coordinates: number[][][] };
    const back = toLonLat("KS")!;
    for (const l of ml.coordinates) {
      // (which box or map a line is on goes by where it starts: Hawaii's are all in Hawaii)
      const pts = l.map(([x, y]) => back(x, y)).filter((p): p is LL => !!p);
      if (pts.length < 2) continue;
      const st = own.size ? near(pts[0], own) : "";
      lines.addPath(drawn(projOf(st), { type: "LineString", coordinates: pts }).path);
    }
  }
  // the others: each place's own outline; where places are joined, only the lines between the joined ones
  const joined = [...holds.values()].some((x) => x.ids.length > 1);
  if (!joined) for (const [id, x] of shapes) {
    if (!STATES.has(id)) lines.addPath(x.path);
  }
  else {
    const by = [...holds.values()].filter((x) => x.ids.length);
    const fs = by.map((x) => featOf(x.ids.filter((id) => !own.has(id)).flatMap((id) => polysOf(mine.find((f) => idOf(f) === id)!))));
    for (const l of borderLines(fs, main, 1250, 720)) {
      lines.moveTo(l[0], l[1]);
      for (let i = 2; i < l.length; i += 2) lines.lineTo(l[i], l[i + 1]);
    }
    for (const id of own.keys()) if (!STATES.has(id)) lines.addPath(shapes.get(id)!.path);
  }

  const pad = 16;
  const map: RegionMap = {
    box: [box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad],
    shapes, holds, county, land: other, lines, boxes, projOf,
    sphere: view.wide ? drawn(main, { type: "Sphere" }).path : null,
  };
  kept = { key, src, geo, map };
  return map;
}
const FIPS = new Map(ENTITIES.filter((e) => e.fips).map((e) => [e.fips!, e.id]));
/** the boxed state a point is in (Hawaii or Alaska), "" for the mainland */
function near(p: LL, own: Map<string, GeoProjection>): string {
  if (own.has("HI") && p[0] < -154 && p[1] < 30) return "HI";
  if (own.has("AK") && p[1] > 50) return "AK";
  return "";
}

/** map units → a canvas, the whole frame in view */
export function regionFit(rm: RegionMap, w: number, h0: number, low = 0): { s: number; ox: number; oy: number } {
  const [x0, y0, x1, y1] = rm.box;
  const h = h0 * (1 - low);
  const s = Math.min(w / (x1 - x0), h / (y1 - y0));
  return { s, ox: (w - (x1 - x0) * s) / 2 - x0 * s, oy: (h - (y1 - y0) * s) / 2 - y0 * s };
}
/** a place's box in map units */
export function regionBox(rm: RegionMap, place: string): Rect | null {
  const x = rm.holds.get(place);
  if (!x) return null;
  const b = box0();
  for (const id of x.ids) if (rm.shapes.has(id)) grow(b, rm.shapes.get(id)!.box);
  for (const ci of x.cs) grow(b, rm.county(ci).box);
  return b[0] < Infinity ? b : null;
}

/** a place's land on the map, joined or not (null: not on it) */
export function regionPath(rm: RegionMap, place: string): Path2D | null {
  const x = rm.holds.get(place);
  if (!x) return null;
  const p = new Path2D();
  for (const id of x.ids) if (rm.shapes.has(id)) p.addPath(rm.shapes.get(id)!.path);
  for (const ci of x.cs) p.addPath(rm.county(ci).path);
  return p;
}

// ── a place's districts (Germany's Kreise, Canada's divisions) with their own results ──
interface Area {
  /** its outlines in longitude and latitude, or the place of the world map it is */
  rings: LL[][];
  id?: string;
  win: number;
  margin: number;
  at: number;
}
const areas = new WeakMap<Night, Map<string, Area[]>>();
/** A place's districts and when each reports; null while its files load, or when it has none. */
function areasOf(night: Night, c: Contest, x: Holding, settings: Settings): Area[] | null {
  const m = areas.get(night) ?? areas.set(night, new Map()).get(night)!;
  const hit = m.get(c.place);
  if (hit) return hit.length ? hit : null;
  if (!x.ids.length || x.cs.length || x.ids.length > 400) return null;
  const s = withTickets(settings);
  const one = x.ids.length === 1;
  const xf = one ? toLonLat(x.ids[0]) : null;
  if (one && !xf) return null;
  const adm = one ? getAdmin(x.ids[0]) : null;
  if (one && !adm) return null;
  const got = sim.unitsFor(c.place, s);
  if (!got) {
    for (const id of x.ids) ensurePlace(id);
    return null;
  }
  const def = sim.defFor(c.place) ?? ENT.get(c.place);
  if (!def || (!one && (!got.from || !got.parts))) return null;
  const { units } = got;
  const us = sim.unitShares(def, units, s, c.final.map((v) => v * 100));
  const P = night.parties.length;
  const raw = one
    ? adm!.counties.map((k, i) => ({ units: adm!.countyUnits[i], id: undefined as string | undefined, rings: k.rings }))
    : got.parts!.map((p, i) => ({ units: [] as number[], id: p.state, rings: [] as number[][], i }));
  if (!one) got.from!.forEach((f, k) => raw[f.part].units.push(k));
  let seed = (night.seed * 7919 + c.place.charCodeAt(0) * 31 + (c.place.charCodeAt(1) || 0) * 7 + (c.place.charCodeAt(3) || 0)) >>> 0;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const people = raw.map((r) => r.units.reduce((a, k) => a + (units.pop[k] || 0), 0));
  const order = people.map((_, i) => i).sort((a, b) => people[a] - people[b]);
  const rank = new Map(order.map((i, k) => [i, raw.length > 1 ? k / (raw.length - 1) : 0.5]));
  const out: Area[] = raw.map((r, i) => {
    const v = rollShares(units.t, units.pop, us.s, r.units, P);
    let win = 0, top = -1, second = 0;
    v.forEach((z, j) => {
      if (z > top) {
        second = Math.max(second, top);
        top = z;
        win = j;
      } else if (z > second) second = z;
    });
    const rings: LL[][] = [];
    if (xf) for (const ring of r.rings) {
      const pts: LL[] = [];
      let lx = NaN, ly = NaN;
      for (let k = 0; k + 1 < ring.length; k += 2) {
        if (ring[k] === lx && ring[k + 1] === ly) continue;
        lx = ring[k];
        ly = ring[k + 1];
        const ll = xf(lx / 10, ly / 10);
        if (ll) pts.push(ll);
      }
      if (pts.length > 2) rings.push(pts);
    }
    return { rings, id: r.id, win, margin: top - second, at: Math.min(0.97, 0.03 + 0.55 * rnd() + 0.4 * (c.shiftKind === 1 ? rank.get(i)! : 1 - rank.get(i)!) * rnd()) };
  });
  // (one district is the place itself: it leans as a whole)
  if (out.length < 2) out.length = 0;
  m.set(c.place, out);
  return out.length ? out : null;
}
/** a district on a projection (its holes left open) */
const areaPaths = new WeakMap<GeoProjection, WeakMap<LL[][], Path2D>>();
function areaPath(proj: GeoProjection, a: Area): Path2D {
  const m = areaPaths.get(proj) ?? areaPaths.set(proj, new WeakMap()).get(proj)!;
  let p = m.get(a.rings);
  if (!p) {
    const t = new Thin();
    for (const r of a.rings) {
      let first = true;
      for (const ll of r) {
        const q = proj(ll);
        if (!q) continue;
        if (first) t.moveTo(q[0], q[1]);
        else t.lineTo(q[0], q[1]);
        first = false;
      }
      if (!first) t.closePath();
    }
    m.set(a.rings, (p = t.p));
  }
  return p;
}

/** the colour of a place whose count is under way: a pale lean to the leader, stronger as it goes in */
function leaning(night: Night, x: { r: number; shares: number[] }, grey: string): string {
  const j = x.r > 0 ? x.shares.indexOf(Math.max(...x.shares)) : -1;
  return j >= 0 ? mix(colorOf(night.parties[j], true), grey, 0.35 + 0.4 * x.r) : grey;
}
const areaFill = (night: Night, a: { win: number; margin: number; at: number }, r: number, pal: MapPal) =>
  r < a.at ? pal.grey : mix(colorOf(night.parties[a.win], true), pal.bg, 0.35 + 0.65 * Math.min(1, a.margin / 0.4));

/** The map in layers, one set per picture size: the land round it, the places' colours (only the ones
 *  that changed are painted again), and the lines. A world of 600 places redrawn several times a second
 *  was most of a frame. */
interface Layers {
  s: number;
  under: HTMLCanvasElement;
  fills: HTMLCanvasElement;
  lines: HTMLCanvasElement;
  drawn: Map<string, string>;
  dots: [string, number, number][];
}
const layerSets = new WeakMap<RegionMap, Map<string, Layers>>();
const sheet = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
};
function layersOf(rm: RegionMap, w: number, h: number, low: number, pal: MapPal, many: boolean): Layers {
  const m = layerSets.get(rm) ?? layerSets.set(rm, new Map()).get(rm)!;
  const key = `${w}|${h}|${low}|${pal.bg}|${pal.grey}`;
  const hit = m.get(key);
  if (hit) return hit;
  const { s, ox, oy } = regionFit(rm, w, h, low);
  const [under, u] = sheet(w, h);
  u.setTransform(s, 0, 0, s, ox, oy);
  u.fillStyle = pal.land ?? "rgba(140,155,195,0.13)";
  u.fill(rm.land);
  // the land round about fades out before the picture's edges
  u.setTransform(1, 0, 0, 1, 0, 0);
  u.globalCompositeOperation = "destination-out";
  for (const [x0, y0, x1, y1] of [[0, 0, w * 0.13, 0], [w, 0, w * 0.87, 0], [0, 0, 0, h * 0.13], [0, h, 0, h * 0.87]]) {
    const f = u.createLinearGradient(x0, y0, x1, y1);
    f.addColorStop(0, "#000");
    f.addColorStop(1, "rgba(0,0,0,0)");
    u.fillStyle = f;
    u.fillRect(0, 0, w, h);
  }
  u.setTransform(s, 0, 0, s, ox, oy);
  u.globalCompositeOperation = "destination-over";
  if (rm.sphere) {
    u.fillStyle = pal.sea ?? "rgba(110,150,230,0.07)";
    u.fill(rm.sphere);
  }
  u.globalCompositeOperation = "source-over";
  for (const b of rm.boxes) {
    u.clearRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
    u.strokeStyle = pal.line2;
    u.lineWidth = 1.2;
    u.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
  }
  const [fills, f] = sheet(w, h);
  f.setTransform(s, 0, 0, s, ox, oy);
  const [lines, l] = sheet(w, h);
  l.setTransform(s, 0, 0, s, ox, oy);
  l.lineJoin = "round";
  l.strokeStyle = pal.line;
  l.globalAlpha = many ? 0.7 : 1;
  l.lineWidth = (many ? 0.45 : 1.1) / Math.min(1.4, Math.max(0.7, s));
  l.stroke(rm.lines);
  const dots: [string, number, number][] = [];
  for (const [p, k] of rm.holds) {
    const sh = k.ids.length === 1 && !k.cs.length ? rm.shapes.get(k.ids[0]) : undefined;
    if (sh && Math.max(sh.box[2] - sh.box[0], sh.box[3] - sh.box[1]) < 5) dots.push([p, (sh.box[0] + sh.box[2]) / 2, (sh.box[1] + sh.box[3]) / 2]);
  }
  const out = { s, under, fills, lines, drawn: new Map<string, string>(), dots };
  if (m.size > 4) m.clear();
  m.set(key, out);
  return out;
}

/** The whole map at a minute of the night. `low`: how much of the picture's foot to leave free. */
export function drawRegion(g: CanvasRenderingContext2D, w: number, h: number, night: Night, now: NightNow, counties: Counties, settings: Settings, pal: MapPal, low = 0) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  const rm = regionMap(settings);
  if (!rm) return;
  const major = now.contests.filter((x) => x.c.major);
  const small = major.length <= 70, many = major.length > 150;
  const L = layersOf(rm, w, h, low, pal, many);
  const f = L.fills.getContext("2d")!;
  const paint = (c: CanvasRenderingContext2D, x: ContestNow, k: Holding, flat: string | null, as: Area[] | null) => {
    c.fillStyle = flat ?? leaning(night, x, pal.grey);
    if (!as || as.some((a) => !a.id)) for (const id of k.ids) if (rm.shapes.has(id)) c.fill(rm.shapes.get(id)!.path);
    for (const ci of k.cs) {
      const v = counties.get(ci);
      c.fillStyle = flat ?? (v ? areaFill(night, v, x.r, pal) : pal.grey);
      c.fill(rm.county(ci).path);
    }
    if (as) for (const a of as) {
      c.fillStyle = areaFill(night, a, x.r, pal);
      if (a.id) {
        const sh = rm.shapes.get(a.id);
        if (sh) c.fill(sh.path);
      } else c.fill(areaPath(rm.projOf(k.ids[0]), a), "evenodd");
    }
  };
  const close: [ContestNow, Holding, Area[] | null][] = [];
  const colour = new Map<string, string>();
  for (const x of major) {
    const k = rm.holds.get(x.c.place);
    if (!k) continue;
    // (the districts' files are asked for before the count starts)
    const as = small ? areasOf(night, x.c, k, settings) : null;
    const flat = x.status === "called" && x.c.winner >= 0 ? colorOf(night.parties[x.c.winner], true) : x.status === "open" ? pal.open : null;
    const key = flat ?? `${night.seed}|${night.miss}|${x.c.left}|${x.c.right}|${x.r}|${as?.length ?? 0}|${counties.size}|${x.shares.indexOf(Math.max(...x.shares))}`;
    colour.set(x.c.place, flat ?? leaning(night, x, pal.grey));
    if (L.drawn.get(x.c.place) !== key) {
      L.drawn.set(x.c.place, key);
      paint(f, x, k, flat, flat ? null : as);
    }
    if (x.status === "close") close.push([x, k, as]);
  }
  g.drawImage(L.under, 0, 0);
  g.drawImage(L.fills, 0, 0);
  g.drawImage(L.lines, 0, 0);
  const { s, ox, oy } = regionFit(rm, w, h, low);
  g.setTransform(s, 0, 0, s, ox, oy);
  g.lineJoin = "round";
  for (const [p, x, y] of L.dots) {
    g.beginPath();
    g.arc(x, y, 3.4, 0, Math.PI * 2);
    g.fillStyle = colour.get(p) ?? pal.grey;
    g.fill();
    g.strokeStyle = pal.line;
    g.lineWidth = 0.8;
    g.stroke();
  }
  // too close to call: ringed (the ring drawn thick, then the place again over its inner half)
  for (const [x, k, as] of close) {
    g.strokeStyle = pal.close;
    g.lineWidth = many ? 3 : 6;
    for (const id of k.ids) if (rm.shapes.has(id)) g.stroke(rm.shapes.get(id)!.path);
    for (const ci of k.cs) g.stroke(rm.county(ci).path);
    paint(g, x, k, null, as);
  }
}

// ── one place by itself (the wall, and the silhouettes) ──
/** a place's land in longitude and latitude, its far pieces left out */
function landOf(rm: RegionMap, place: string): Poly[] {
  const k = rm.holds.get(place);
  if (!k || !kept) return [];
  const out: Poly[] = [];
  const want = new Set(k.ids);
  for (const f of features(kept.src)) if (want.has(String(f.properties?.abbr))) out.push(...polysOf(f));
  if (geo) for (const ci of k.cs) out.push(...countyPolys(geo)[ci]);
  return mainland(out).polys;
}
/** one place drawn as large as it will go */
export function drawRegionPlace(g: CanvasRenderingContext2D, w: number, h: number, place: string, night: Night, r: number, called: number, counties: Counties, settings: Settings, pal: MapPal) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  const rm = regionMap(settings);
  const k = rm?.holds.get(place);
  const now = night.contests.find((c) => c.place === place && c.district === null);
  if (!rm || !k || !now) return;
  const polys = landOf(rm, place);
  if (!polys.length) return;
  const { proj, at } = single(rm, place, polys, w, h);
  g.lineJoin = "round";
  const whole = drawn(proj, featOf(polys)).path;
  const lead = r > 0 ? now.final.indexOf(Math.max(...now.final)) : -1;
  g.fillStyle = called >= 0 ? colorOf(night.parties[called], true) : lead >= 0 ? mix(colorOf(night.parties[lead], true), pal.grey, 0.35 + 0.4 * r) : pal.grey;
  if (!k.ids.length || k.ids.length === 1) g.fill(whole);
  else for (const id of k.ids) g.fill(placePath(rm, id, proj));
  const as = areasOf(night, now, k, settings);
  const lw = Math.max(0.6, Math.min(1.6, 260 / Math.sqrt((at[2] - at[0]) * (at[3] - at[1])))) * (w / 820);
  if (as) {
    const ps = as.map((a) => (a.id ? placePath(rm, a.id, proj) : areaPath(proj, a)));
    as.forEach((a, i) => {
      g.fillStyle = areaFill(night, a, r, pal);
      g.fill(ps[i], "evenodd");
    });
    g.strokeStyle = "rgba(255,255,255,0.5)";
    g.lineWidth = lw * (as.length > 120 ? 0.6 : 0.9);
    for (const p of ps) g.stroke(p);
  }
  for (const ci of k.cs) {
    const v = counties.get(ci);
    const p = drawn(proj, featOf(countyPolys(geo!)[ci])).path;
    g.fillStyle = v ? areaFill(night, v, r, pal) : pal.grey;
    g.fill(p);
    g.strokeStyle = "rgba(255,255,255,0.5)";
    g.lineWidth = lw * 0.6;
    g.stroke(p);
  }
  if (k.cs.length || k.ids.length > 1) return;
  g.strokeStyle = called >= 0 ? colorOf(night.parties[called], true) : "#ffffff";
  g.lineWidth = 3.4 * (w / 820);
  g.stroke(whole);
}
const singles = new Map<string, { rm: RegionMap; proj: GeoProjection; at: Rect }>();
/** the projection for a place by itself in a w × h picture */
function single(rm: RegionMap, place: string, polys: Poly[], w: number, h: number) {
  const key = `${place}|${w}|${h}`;
  let x = singles.get(key);
  if (!x || x.rm !== rm) {
    const p = 20 * (w / 820);
    const v = centred(polys, [p, p, w - p, h - p]);
    if (singles.size > 60) singles.clear();
    singles.set(key, (x = { rm, proj: v.proj, at: v.at }));
  }
  return x;
}
const placePaths = new WeakMap<GeoProjection, Map<string, Path2D>>();
function placePath(rm: RegionMap, id: string, proj: GeoProjection): Path2D {
  const m = placePaths.get(proj) ?? placePaths.set(proj, new Map()).get(proj)!;
  let p = m.get(id);
  if (!p) {
    const f = features(kept!.src).find((x) => x.properties?.abbr === id);
    m.set(id, (p = f ? drawn(proj, f).path : new Path2D()));
  }
  void rm;
  return p;
}

/** A place in one colour on its own canvas (null: not on the map, or still loading). */
export function regionSilhouette(place: string, color: string, size: number, settings: Settings): HTMLCanvasElement | null {
  const rm = regionMap(settings);
  if (!rm) return null;
  const polys = landOf(rm, place);
  if (!polys.length) return null;
  const { proj, at } = centred(polys, [8, 8, size - 8, size - 8]);
  const c = document.createElement("canvas");
  c.width = Math.max(17, Math.ceil(at[2] - at[0] + 16));
  c.height = Math.max(17, Math.ceil(at[3] - at[1] + 16));
  const g = c.getContext("2d")!;
  g.translate(8 - at[0], 8 - at[1]);
  const p = drawn(proj, featOf(polys)).path;
  g.lineJoin = "round";
  // joined from several: the outer edge only (stroked first, then filled over the lines inside)
  g.strokeStyle = "rgba(255,255,255,0.9)";
  g.lineWidth = 4;
  g.stroke(p);
  g.fillStyle = color;
  g.strokeStyle = color;
  g.lineWidth = 0.7;
  g.fill(p);
  if (polys.length > 1) g.stroke(p);
  return c;
}
