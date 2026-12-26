// 3.6: the flat and globe views of the election map. Every place is drawn in longitude and
// latitude (public/w/geo.json: the world places, the 50 states and the 3.5 places): flat as Mercator
// or on a globe that turns when dragged. Places on the map are coloured by their result;
// the rest of the land is grey. Clicking a place opens it (its page draws its districts).
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { geoArea, geoBounds, geoCentroid, geoDistance, geoGraticule10, geoMercator, geoOrthographic, geoPath, type GeoProjection } from "d3-geo";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { ENTITIES } from "../data/base.ts";
import { hasUS, regionOf, regionPlaces, setCustomPlaces } from "../data/regions.ts";
import { WORLD_BY_ID, WORLD_PLACES } from "../data/world.ts";
import { carryPreset } from "../engine/defaults.ts";
import { expandedOwner, type BorderMap } from "../engine/borders.ts";
import { placeName, t } from "../i18n/core.ts";
import { getShapePolys, getShapes, getUnits, getWorldGeo, getWorldPlaces, getWorldRoads, useGeo, type WorldGeoFeature } from "../state/geostore.ts";
import { update, useApp } from "../state/store.ts";
import type { GeoData } from "../engine/geo.ts";
import { holderLandFrom, type HolderLand } from "./holderLand.ts";
import { gapAt, paintHolders, solidLand } from "./holderPaint.ts";

// an edited US map's land (holderLand.ts), with the precincts from the web's store
export type { HolderLand } from "./holderLand.ts";
// The same counties and precincts give the same shapes, whatever else changed (places being counted, a
// step taken back): the map keeps what it has projected and traced of them.
const lands = new Map<string, HolderLand>();
export function holderLand(geo: GeoData, bm: BorderMap): HolderLand {
  let key = bm.stateOf.map((x) => x ?? "").join();
  for (const [home, moved] of bm.pmoves) {
    key += `|${home}`;
    for (const [k, own] of moved) key += `,${k}${own ?? ""}`;
  }
  const hit = lands.get(key);
  if (hit) return hit;
  const land = holderLandOf(geo, bm);
  if (!land.pending) {
    if (lands.size >= 4) lands.delete(lands.keys().next().value!);
    lands.set(key, land);
  }
  return land;
}
function holderLandOf(geo: GeoData, bm: BorderMap): HolderLand {
  return holderLandFrom(geo, bm, {
    units: getUnits,
    polys: (home) => {
      getShapes(home);
      return getShapePolys(home);
    },
  });
}
import { usePrefs, useTheme } from "../state/prefs.ts";
import { decadeOf } from "../data/decades.ts";
import { statusOf } from "../data/expandedDecades.ts";
import { ResultTable } from "./ResultTable.tsx";
import { Makeup } from "./Issues.tsx";
import { NCAT } from "../data/issues.ts";
import type { Key } from "../i18n/core.ts";
import { select } from "../state/store.ts";
import { leadIn } from "../engine/ballots.ts";
import { canSeeThrough, fadeColor, fadeTo, inkA, seaColor } from "../theme/themes.ts";
import { RunCtx, sim } from "./context.ts";
import { geo as geoData } from "../state/geostore.ts";
import { entityFill, areaSeats, byMargin, districtShade } from "./GeoMap.tsx";
import type { EntityResult } from "../engine/types.ts";
import { decodeId, encodeId } from "./mapdraw.ts";
import { colorOf, fmt, num, pct } from "./util.ts";
import { uiSound } from "./uiSound.ts";
import { drawOverlay, textureTile } from "./MapView.tsx";
import { useMapRef } from "./mapref.tsx";
import { boundsOf, wrongWay } from "./rings.ts";
import { joinedPlaces, useJoinedLand } from "./joinedLand.ts";
import { openDistrict, setUi, useUi } from "../state/hover.ts";
import { drawWorldRoads, gridChains, openRings, Thin, webZoom, worldMarks, type Cull } from "./worldRef.ts";
import { PHONE, useLoadPlaces } from "./loadPlaces.ts";
import { planOf, shownParts, useDistrictLand, useOpenPlace } from "./openPlace.ts";
import { seatLand, type SeatLand } from "./seatLand.ts";
import { seatName } from "./seatNames.ts";
import { Ico } from "./Ico.tsx";

export type WorldMode = "flat" | "globe";

/** The states' colours on the line-finding canvas: seven levels a channel, so a pixel blended from
 *  two of them lands between levels and is known for a blend, not taken for a third state. */
const LV = [0, 42, 85, 127, 170, 212, 255];
const rasterColor = (i: number) => `rgb(${LV[i % 7]},${LV[Math.floor(i / 7) % 7]},${LV[Math.floor(i / 49) % 7]})`;
const LEVEL = (() => {
  const a = new Int8Array(256).fill(-1);
  LV.forEach((v, i) => {
    for (let c = Math.max(0, v - 5); c <= Math.min(255, v + 5); c++) a[c] = i;
  });
  return a;
})();

/** The lines between shapes as drawn by a projection on a w×h picture: each shape drawn in its own
 *  colour at `r` pixels a point, a line traced where two shapes' pixels meet (smoothed). Polylines in
 *  points. */
export function borderLines(of: readonly Feature<Geometry>[] | HolderLand, proj: GeoProjection, w: number, h: number, r = 2): number[][] {
  const W = Math.round(w * r), H = Math.round(h * r);
  const oc = document.createElement("canvas");
  oc.width = W;
  oc.height = H;
  const o = oc.getContext("2d", { willReadFrequently: true });
  if (!o) return [];
  o.setTransform(r, 0, 0, r, 0, 0);
  if ("ids" in of) {
    const kept = new Map<object, Path2D>();
    const path = (f: Feature<Geometry>) => {
      let p = kept.get(f);
      if (!p) {
        geoPath(proj, openRings((p = new Path2D())))(f);
        kept.set(f, p);
      }
      return p;
    };
    paintHolders(o, of, path, rasterColor, { gap: gapAt((proj.scale() * Math.PI) / 180), edge: 1.5 / r });
  } else {
    const op = geoPath(proj, openRings(o));
    o.lineWidth = 1.5 / r;
    o.lineJoin = "round";
    of.forEach((f, i) => {
      o.beginPath();
      op(f);
      o.fillStyle = o.strokeStyle = rasterColor(i);
      o.fill();
      o.stroke();
    });
  }
  const d = o.getImageData(0, 0, W, H).data;
  const ids = new Int32Array(W * H);
  for (let p = 0, q = 0; p < ids.length; p++, q += 4) {
    if (d[q + 3] !== 255) {
      ids[p] = -1;
      continue;
    }
    const r0 = LEVEL[d[q]], g0 = LEVEL[d[q + 1]], b0 = LEVEL[d[q + 2]];
    ids[p] = r0 < 0 || g0 < 0 || b0 < 0 ? -2 : r0 + 7 * g0 + 49 * b0;
  }
  for (let p = 0; p < ids.length; p++) {
    if (ids[p] !== -2) continue;
    const x = p % W;
    const near = [x > 0 ? ids[p - 1] : -1, p >= W ? ids[p - W] : -1, x + 1 < W ? ids[p + 1] : -1, p + W < ids.length ? ids[p + W] : -1];
    ids[p] = near.find((n) => n >= 0) ?? -1;
  }
  return gridChains(W, H, (p, q) => {
    const a = ids[p], b = ids[q];
    return a !== b && a >= 0 && b >= 0;
  }).map((c) => c.map((v) => v / r));
}

const STATE_IDS = new Set(ENTITIES.filter((e) => e.kind === "state" || e.kind === "district").map((e) => e.id));
const NAMES = new Map(ENTITIES.map((e) => [e.id, e.name]));
const ENT = new Map(ENTITIES.map((e) => [e.id, e]));

/** Rings wound the way d3 wants them (clockwise outside): a ring the wrong way round would fill the whole sphere. */
function rewind(f: WorldGeoFeature): Feature<Geometry> {
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  const fixed = polys.map((poly) => (wrongWay(poly[0]) ? poly.map((r) => r.slice().reverse()) : poly));
  const geometry: Geometry = fixed.length === 1 ? { type: "Polygon", coordinates: fixed[0] } : { type: "MultiPolygon", coordinates: fixed };
  return { type: "Feature", properties: { abbr: f.properties.abbr }, geometry };
}
let cache: { src: WorldGeoFeature[]; feats: Feature<Geometry>[] } | null = null;
/** the world's outlines, wound for d3 */
export function features(src: WorldGeoFeature[]): Feature<Geometry>[] {
  if (cache?.src !== src) cache = { src, feats: src.map(rewind) };
  return cache.feats;
}

/** A shape with every third point of its long rings, for a globe that's turning (every point is
 *  projected again each frame; the full shape comes back when it stops). */
const lites = new WeakMap<object, Feature<Geometry>>();
function lite(f: Feature<Geometry>): Feature<Geometry> {
  let l = lites.get(f);
  if (l) return l;
  const thin = (r: number[][]) => (r.length < 40 ? r : [...r.filter((_, i) => i % 3 === 0), r[r.length - 1]]);
  const g = f.geometry;
  l =
    g.type === "Polygon" ? { ...f, geometry: { type: "Polygon", coordinates: g.coordinates.map(thin) } }
    : g.type === "MultiPolygon" ? { ...f, geometry: { type: "MultiPolygon", coordinates: g.coordinates.map((p) => p.map(thin)) } }
    : f;
  lites.set(f, l);
  return l;
}

/** Each shape's extent, for leaving out what's out of view: its box of longitude and latitude, and a
 *  cap round its middle that holds it (for the globe). */
type Extent = { box: [number, number, number, number] | null; bounds: [[number, number], [number, number]]; mid: [number, number]; rad: number; /** how many points it has, and its largest polygon's longer side in degrees */ n: number; part: number };
const extents = new WeakMap<object, Extent>();
function sizeOf(g: Geometry): { n: number; part: number } {
  let n = 0, part = 0;
  for (const p of g.type === "MultiPolygon" ? g.coordinates : g.type === "Polygon" ? [g.coordinates] : []) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of p[0] ?? []) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    if (x1 >= x0) part = Math.max(part, x1 - x0, y1 - y0);
    for (const r of p) n += r.length;
  }
  return { n, part };
}
function extentOf(f: Feature<Geometry>): Extent {
  let e = extents.get(f);
  if (!e) {
    const g = f.geometry;
    const bounds = g.type === "MultiPolygon" ? boundsOf(g.coordinates) : g.type === "Polygon" ? boundsOf([g.coordinates]) : (geoBounds(f) as [[number, number], [number, number]]);
    const [[x0, y0], [x1, y1]] = bounds;
    const mid: [number, number] = [x1 >= x0 ? (x0 + x1) / 2 : ((x0 + x1 + 540) % 360) - 180, (y0 + y1) / 2];
    let rad = 0;
    const corners: [number, number][] = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]];
    for (const p of corners) rad = Math.max(rad, geoDistance(mid, p));
    // a shape across the date line has its box the other way round: always drawn on a flat map
    const wide = x1 < x0 || x1 - x0 > 170 || !Number.isFinite(rad);
    e = { box: x1 >= x0 ? [x0, y0, x1, y1] : null, bounds, mid, rad: wide ? Math.PI : rad * 1.1 + 0.02, ...sizeOf(f.geometry) };
    extents.set(f, e);
  }
  return e;
}
/** a shape's longitudes as one or two spans (two when its box runs across the date line) */
function lonSpans(e: Extent): [number, number][] {
  const [[x0], [x1]] = e.bounds;
  return x1 >= x0 ? [[x0, x1]] : [[x0, 180], [-180, x1]];
}
/** the shapes of `others` that come within `m` degrees of any of `of` (by their boxes) */
function nearShapes(others: readonly Feature<Geometry>[], of: readonly Feature<Geometry>[], m: number): Feature<Geometry>[] {
  const boxes = of.map(extentOf).filter((e) => Number.isFinite(e.bounds[0][0]));
  return others.filter((f) => {
    const e = extentOf(f);
    if (!Number.isFinite(e.bounds[0][0])) return true;
    return boxes.some((o) => {
      if (e.bounds[1][1] < o.bounds[0][1] - m || e.bounds[0][1] > o.bounds[1][1] + m) return false;
      return lonSpans(e).some(([a, b]) => lonSpans(o).some(([c, d]) => b >= c - m && a <= d + m));
    });
  });
}
function inCull(f: Feature<Geometry>, cull: Cull): boolean {
  const e = extentOf(f);
  if (cull.box) {
    if (!e.box) return true;
    const [a, b, c, d] = cull.box;
    return e.box[2] >= a && e.box[0] <= c && e.box[3] >= b && e.box[1] <= d;
  }
  return geoDistance(e.mid, cull.center) <= cull.radius + e.rad;
}

/** what a joined-up place's districts are picked by */
const DISTRICT = "district:";
/** an open place's counties or precincts, by where they come in its list (openPlace.ts) */
const PART = "part:";
/** what the real constituencies on a country's map are picked by: "seat:<place>:<number>" */
const SEAT = "seat:";
const seatAt = (id: string): [string, number] | null => {
  const m = /^seat:(.+):(\d+)$/.exec(id);
  return m ? [m[1], Number(m[2])] : null;
};
const GRAT = geoGraticule10();
const SPHERE = { type: "Sphere" } as const;

/** Picking places for a map of one's own (the main menu): chosen places are filled, a click toggles one. */
export interface WorldPick {
  chosen: ReadonlySet<string>;
  toggle: (id: string, whole: boolean) => void;
}

/** Put a place (or, `whole`, every place of its country) on the map: the map becomes a custom one
 *  with what it had plus the new land. */
function addLand(id: string, whole: boolean) {
  const iso = WORLD_BY_ID.get(id)?.iso;
  const add = whole && iso ? WORLD_PLACES.filter((p) => p.iso === iso).map((p) => p.id) : [id];
  update((st) => {
    const r = regionOf(st);
    const had = r === "custom" ? (st.customPlaces ?? []) : [...(hasUS(r) ? STATE_IDS : []), ...regionPlaces(r)];
    const next = [...new Set([...had, ...add])];
    setCustomPlaces(next);
    return { region: "custom", expanded: true, customPlaces: next, houseSize: carryPreset(st.houseSize, r, "custom", st.decade, st.decade) };
  });
}

/** something the pointer can find; `within`: only where it's inside these */
interface PickItem {
  id: string;
  f: Feature<Geometry>;
  within?: Feature<Geometry>[];
}


/** `adding`: a click on land that isn't on the map adds it (shift: its whole country). */
export default function WorldCanvas({ mode, pickMode, onPlace, fill, editMap, holderFill, adding, hidden, note }: { mode: WorldMode; pickMode?: WorldPick; onPlace?: (id: string, whole: boolean) => void; fill?: (id: string) => string | null; editMap?: BorderMap | null; holderFill?: (holder: string) => string | null; adding?: boolean; hidden?: boolean; /** what the page is still loading; the corner says one thing at a time */ note?: string }) {
  const { run, settings } = useContext(RunCtx);
  const th = useTheme();
  const g = useGeo();
  const selected = useApp((a) => a.selected);
  const src = getWorldGeo();
  const region = regionOf(settings);
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const pick = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ W: 800, H: 500, top: 0, side: 0, end: 0 });
  const [tip, setTip] = useState<{ id: string; x: number; y: number } | null>(null);
  const view = useRef<{ k: number; rot: [number, number]; dx: number; dy: number } | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean; rot: [number, number]; dx: number; dy: number } | null>(null);
  const frame = useRef(0);
  const byId = useMemo(() => new Map(run.entities.map((e) => [e.id, e])), [run]);
  const feats = useMemo(() => (src ? features(src) : []), [src]);
  const onMap = useMemo(() => {
    const ids = regionPlaces(region);
    const us = hasUS(region);
    return (id: string) => (us && STATE_IDS.has(id)) || ids.has(id);
  }, [region]);
  const mine = useMemo(() => (pickMode ? feats : feats.filter((f) => onMap(String(f.properties?.abbr)))), [feats, onMap, pickMode]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      // a hidden map (the borders editor's, while it shows districts) keeps its size and its picture:
      // shown again, it is there at once, drawn again only if something changed meanwhile
      if (!el.clientWidth && el.closest("[hidden]")) return;
      const W = el.clientWidth || 800;
      // fill the box a theme gives the map (some set its height), else a height from the width; the
      // canvas lies over the box, so its own size never feeds back into the box's
      const base = Math.round(Math.max(320, Math.min(window.innerHeight * 0.7, W * (mode === "globe" ? 0.78 : 0.56))));
      el.style.minHeight = `${base}px`;
      // a layout that gives the map a shape of its own (Neo's, under its arch) says which part of the box to frame it in
      const css = getComputedStyle(el);
      const part = (k: string) => Number.parseFloat(css.getPropertyValue(k)) || 0;
      const [top, side, end] = el.classList.contains("wv-full") ? [0, 0, 0] : [part("--map-top"), part("--map-side"), part("--map-end")];
      const H = top ? el.clientHeight : Math.max(base, el.clientHeight);
      setSize((s) => (s.W === W && s.H === H && s.top === top && s.side === side && s.end === end ? s : { W, H, top, side, end }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
    // (a place opened or closed can change the part without changing the box)
  }, [mode, !!selected]);

  // an edited map (or the UK template) moves land between places: each place is shown in the colour
  // of the place that holds most of it now, so merged and renamed states don't go grey
  const eff = useMemo(() => sim.effectiveBorders(settings), [settings, run]);
  const bmap = useMemo(() => sim.borderMapFor(settings), [settings, run]);
  // an edited US map: the states' land as the classic map draws it (counties, and precincts where
  // they moved), each state filled once; the lines between them are found on the drawn map
  // (the borders editor passes its draft's map, so its states show as they stand now)
  const landMap = editMap ?? bmap;
  const usEdit = !pickMode && (editMap ? !!geoData : !fill && !!bmap && !!geoData && bmap.changed.size > 0 && [...bmap.changed].some((id) => !ENT.get(id) || ENT.get(id)!.kind !== "expanded"));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const land = useMemo(() => (usEdit && landMap ? holderLand(geoData!, landMap) : null), [usEdit, landMap, g.version]);
  const otherLand = usePrefs().otherLand !== false || !!pickMode || !!onPlace || !!adding;
  // an open place that's joined from others (joinedLand.ts): all of them together, and its districts
  const sel = !pickMode && !onPlace ? selected : null;
  const joined = useMemo(() => (sel ? joinedPlaces(sel, settings) : null), [sel, settings, run]);
  const zoomed = useUi((u) => u.zoomed);
  const hoverN = useUi((u) => u.hover);
  const picked = useUi((u) => u.focus);
  const selecting = useUi((u) => (pickMode || onPlace || editMap ? null : u.selecting));
  // what an open place shows of itself: its districts, or its counties or precincts in their own results
  const opened = sel ? byId.get(sel) : undefined;
  const wanted = useUi((u) => u.view);
  const parts = joined ? "districts" : shownParts(opened, wanted, settings);
  const joinedDistricts = useJoinedLand(sel, joined, opened, settings, g.version);
  const ownDistricts = useDistrictLand(!joined && parts === "districts" ? opened : undefined, settings, g.version);
  const districts = joinedDistricts ?? ownDistricts;
  const open = useOpenPlace(joined ? undefined : opened, parts, settings, run, th, g.version);
  const holderOf = useMemo(() => {
    const bm = sim.borderMapFor(settings);
    const g = geoData;
    const fips = new Map(ENTITIES.filter((e) => e.fips).map((e) => [e.id, e.fips!]));
    return (id: string): string => {
      if (eff && !fips.has(id)) return expandedOwner(eff, id, "*") || id;
      const f = fips.get(id);
      if (!bm || !g || !f) return id;
      const tally = new Map<string, number>();
      for (const ci of g.byState.get(f) ?? []) {
        const own = bm.stateOf[ci];
        if (own) tally.set(own, (tally.get(own) ?? 0) + g.counties[ci].pop);
      }
      let best = id, bp = -1;
      for (const [k, v] of tally) if (v > bp) [best, bp] = [k, v];
      return best;
    };
  }, [settings, run, eff]);
  // the real constituencies of the places that have them (an open place's when it shows its districts)
  const showSeats = usePrefs().seats !== false;
  const seats = useMemo(() => {
    const out: { e: EntityResult; land: SeatLand; within: Feature<Geometry>[] }[] = [];
    if (pickMode || onPlace || fill) return out;
    for (const e of run.entities) {
      const l = (e.id === sel ? parts === "districts" : showSeats) ? seatLand(e) : null;
      if (l) out.push({ e, land: l, within: mine.filter((f) => holderOf(String(f.properties?.abbr)) === e.id) });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showSeats, run, sel, parts, mine, holderOf, g.version]);
  // what the pointer can find: the places on the map (the edited US as its states)
  const pickItems = useMemo((): PickItem[] => {
    // the border editor picks the places themselves (a click gives the place under it, whoever holds
    // it now, or nobody); elsewhere an edited map's states are picked as they're drawn
    if (editMap) return mine.map((f) => ({ id: String(f.properties?.abbr), f }));
    const out: PickItem[] = mine.filter((f) => !(land && STATE_IDS.has(String(f.properties?.abbr)))).map((f) => ({ id: String(f.properties?.abbr), f }));
    for (const x of seats) x.land.feats.forEach((f, i) => out.push({ id: `${SEAT}${x.e.id}:${i}`, f, within: x.within }));
    if (land) {
      land.ids.forEach((id, i) => out.push({ id, f: (land.whole ?? land.feats)[i] }));
      for (const s of land.splits ?? []) {
        const within = s.under >= 0 ? [s.county] : undefined;
        if (within) out.push({ id: land.ids[s.under], f: s.county });
        for (const p of s.parts) out.push({ id: land.ids[p.i], f: p.f, within });
      }
    }
    // an open place's districts, counties or precincts, over it
    if (open) open.feats.forEach((f, i) => out.push({ id: `${PART}${i}`, f }));
    if (districts) districts.ids.forEach((id, i) => out.push({ id: `${DISTRICT}${id}`, f: districts.feats[i] }));
    // adding land: the land that isn't on the map can be picked too
    if (adding) for (const f of feats) if (!onMap(String(f.properties?.abbr))) out.push({ id: String(f.properties?.abbr), f });
    return out;
  }, [mine, land, editMap, adding, feats, onMap, districts, seats, open?.feats]);

  // a new region or mode starts framed on the region's places
  const allOf = useMemo<Feature<Geometry> | undefined>(() => {
    if (!joined) return undefined;
    const of = new Set(joined);
    const coordinates: number[][][][] = [];
    for (const f of feats) {
      if (!of.has(String(f.properties?.abbr))) continue;
      const gm = f.geometry;
      if (gm.type === "MultiPolygon") coordinates.push(...gm.coordinates);
      else if (gm.type === "Polygon") coordinates.push(gm.coordinates);
    }
    return coordinates.length ? { type: "Feature", properties: { abbr: sel }, geometry: { type: "MultiPolygon", coordinates } } : undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joined?.join(), feats, sel]);
  // (one that takes in nearly the whole map is framed as the map is)
  const placeFeat = sel && !(joined && joined.length > mine.length * 0.8) ? (allOf ?? land?.byId.get(sel) ?? feats.find((f) => f.properties?.abbr === sel)) : undefined;
  // the district the page is zoomed to, once its land is in
  const zoomFeat = sel && zoomed !== null ? (districts?.byId.get(String(zoomed)) ?? seats.find((x) => x.e.id === sel)?.land.feats[zoomed]) : undefined;
  const selFeat = zoomFeat ?? placeFeat;
  const fitKey = pickMode ? `pick|${mode}|${feats.length}` : `${region}|${mode}|${mine.length}|${placeFeat ? selected : ""}|${zoomFeat ? zoomed : ""}`;
  const lastFit = useRef("");
  const autoFit = useRef<{ W: number; H: number } | null>(null);
  if (lastFit.current !== fitKey && mine.length) {
    // land added by a click keeps the view where it is
    if (!adding) view.current = null;
    lastFit.current = fitKey;
  }

  /** the projection for the current view (made once per draw) */
  const projection = (): GeoProjection => {
    const { W, H, top, side, end } = size;
    // a view framed by the map itself is framed again when the map's size changes (full screen, a
    // resized window): going full screen framed it before the new size was in, small in a corner.
    // Once the map has been dragged or zoomed it stays where it was put
    if (view.current && autoFit.current && (autoFit.current.W !== W || autoFit.current.H !== H)) view.current = null;
    if (!view.current) autoFit.current = { W, H };
    // the framing is worked out only when a view starts (not every frame: centroids are slow)
    const framing = () => {
      // frame the region's main body: an overseas place far from the rest (French Guiana for the EU)
      // is still drawn but not framed; and a small map is framed no closer than about 12° across
      let core = selFeat ? [selFeat] : mine.length ? mine : feats;
      if (core.length > 3) {
        const cs = core.map((f) => extentOf(f).mid);
        const mx = [...cs].map((c) => c[0]).sort((a, b) => a - b)[cs.length >> 1];
        const my = [...cs].map((c) => c[1]).sort((a, b) => a - b)[cs.length >> 1];
        const near = core.filter((_, i) => Math.hypot(cs[i][0] - mx, cs[i][1] - my) < 45);
        if (near.length >= core.length * 0.6) core = near;
      }
      // a few big places (a joined-up country, the whole map as one): frame their main land, not every
      // island (the Aleutians across the date line would frame the whole world)
      if (core.length <= 3) {
        const parts: Feature<Geometry>[] = [];
        for (const f of core) {
          const g = f.geometry;
          const polys = g.type === "MultiPolygon" ? g.coordinates : g.type === "Polygon" ? [g.coordinates] : [];
          for (const c of polys) parts.push({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: c } });
        }
        if (parts.length > 1) {
          const areas = parts.map((f) => geoArea(f));
          const most = Math.max(...areas);
          const bc = geoCentroid(parts[areas.indexOf(most)]);
          const keep = parts.filter((f, i) => areas[i] >= most * 0.002 && geoDistance(geoCentroid(f), bc) < (45 * Math.PI) / 180);
          if (keep.length) core = keep;
        }
      }
      const [[bx0, by0], [bx1, by1]] = boundsOf(core.flatMap((f) => (f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : f.geometry.type === "Polygon" ? [f.geometry.coordinates] : [])));
      const minSpan = zoomFeat ? 0.05 : selFeat ? 1.5 : 12;
      // (a district with some of what's round it)
      const room = zoomFeat ? 0.25 : 0;
      const pad = (a: number, b: number) => (b - a < minSpan ? [(a + b) / 2 - minSpan / 2, (a + b) / 2 + minSpan / 2] : [a - (b - a) * room, b + (b - a) * room]);
      const [px0, px1] = bx1 >= bx0 ? pad(bx0, bx1) : [bx0, bx1];
      const [py0, py1] = pad(by0, by1);
      const frame: Feature<Geometry> = { type: "Feature", properties: {}, geometry: { type: "MultiPoint", coordinates: [[px0, py0], [px1, py1]] } };
      const fc: FeatureCollection = { type: "FeatureCollection", features: [...core, frame] };
      return { core, fc, box: [[Math.min(px0, bx0), Math.min(py0, by0)], [Math.max(px1, bx1), Math.max(py1, by1)]] as [[number, number], [number, number]] };
    };
    if (mode === "globe") {
      if (!view.current) {
        const { fc, box } = framing();
        const c = selFeat ? geoCentroid(selFeat) : mine.length ? geoCentroid(fc) : [0, 20];
        const [[x0, y0], [x1, y1]] = box;
        const span = Math.max(x1 >= x0 ? x1 - x0 : x1 + 360 - x0, (y1 - y0) * 1.6, zoomFeat ? 0 : selFeat ? 6 : 1);
        view.current = { k: Math.max(1, Math.min(zoomFeat ? 60 : 8, 140 / span)), rot: [-c[0], -c[1]], dx: 0, dy: 0 };
      }
      const v = view.current;
      return geoOrthographic().rotate([v.rot[0], v.rot[1]]).translate([W / 2, (H * (1 + top)) / 2]).scale((Math.min(W, H * (1 - top)) / 2 - 8) * v.k).clipAngle(90);
    }
    const p = geoMercator();
    if (!view.current) {
      // (a box in longitude and latitude is its own box on this map: no need to project every point)
      const fr = framing();
      const [[x0, y0], [x1, y1]] = fr.box;
      p.fitExtent([[12 + W * side, 12 + H * top], [W - 12 - W * (end || side), H - 12]], x1 >= x0 ? { type: "MultiPoint", coordinates: [[x0, y0], [x1, y1]] } : fr.fc);
      view.current = { k: p.scale(), rot: [0, 0], dx: p.translate()[0], dy: p.translate()[1] };
    }
    const v = view.current;
    return p.scale(v.k).translate([v.dx, v.dy]);
  };

  /** a place's fill: a colour, or (a tie) stripes made for the canvas they're drawn on */
  type Fill = string | ((g: CanvasRenderingContext2D) => string | CanvasPattern);
  const fillOf = (id: string): Fill => {
    if (pickMode) return pickMode.chosen.has(id) ? th.c.focus : th.map.fadedTile;
    if (fill) return fill(id) ?? th.map.fadedTile;
    const holder = holderOf(id);
    return entityFill(holder ? byId.get(holder) : undefined, run.parties, th) as Fill;
  };
  const paint = (f: Fill, g: CanvasRenderingContext2D) => (typeof f === "function" ? f(g) : f);
  // what the results give the map to draw: a run that changes no colour (precincts coming in, a
  // world being counted a few places at a time) leaves the picture as it is
  const colours = useMemo(
    () => JSON.stringify([run.parties.map((p) => [p.color, p.colorDark]), run.entities.map((e) => [e.id, e.live, e.total, e.plurality, e.plurality < 0 ? e.tiedParties : e.seats[e.plurality], byMargin(th) ? Math.round(leadIn(e).margin * 100) : 0])]),
    [run, th],
  );

  const ids = useMemo(() => (pickMode ? null : mine.map((f) => String(f.properties?.abbr))), [mine, pickMode]);
  useLoadPlaces(ids, () => !!drag.current || performance.now() - movedAt.current < 1000);

  // ── the lines between an edited map's states: its states are drawn, each in its own colour, on a
  // canvas of their own, and a line is traced wherever two neighbouring pixels belong to different
  // states (so the lines follow precincts where precincts moved, as on the classic map). The lines
  // are kept in longitude and latitude, so they move with the map; they're traced again once it
  // settles. The hovered state's outline is traced the same way. ──
  type Traced = { key: string; land: HolderLand; ids: Int32Array; w: number; h: number; inv: (x: number, y: number) => [number, number] | null; lines: Feature<Geometry>; hover: Map<string, Feature<Geometry>> };
  const hl = useRef<Traced | null>(null);
  /** the open joined-up place's district lines, traced the same way */
  const dl = useRef<Traced | null>(null);
  const toFeature = (chains: number[][], inv: (x: number, y: number) => [number, number] | null): Feature<Geometry> => {
    const coords: number[][][] = [];
    for (const c of chains) {
      let line: number[][] = [];
      for (let i = 0; i < c.length; i += 2) {
        const ll = inv(c[i], c[i + 1]);
        if (ll) line.push(ll);
        else if (line.length) {
          if (line.length > 1) coords.push(line);
          line = [];
        }
      }
      if (line.length > 1) coords.push(line);
    }
    return { type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: coords } };
  };
  const traceHolders = (lnd: HolderLand, proj: GeoProjection, pathOf: (f: Feature<Geometry>) => Path2D, ox: number, oy: number, key: string, dpr: number, ppd: number, bridge = 0): Traced | null => {
    // a pixel and a half per screen pixel: the lines are smoothed after
    const rr = PHONE ? Math.min(dpr, 1.5) : 1.5;
    const w = Math.round(size.W * rr);
    const h = Math.round(size.H * rr);
    const oc = document.createElement("canvas");
    oc.width = w;
    oc.height = h;
    const o = oc.getContext("2d", { willReadFrequently: true });
    if (!o) return null;
    // the states' paths as the map already has them (not projected again), where the map draws them
    o.setTransform(rr, 0, 0, rr, rr * ox, rr * oy);
    // each state is drawn a little fat (filled, then edged in its own colour), so a pixel on the line
    // between two states is covered by one of them, not left half-empty by the smoothing
    // (an edited map's states as the map paints them, so the lines run along the colours' edges)
    if (lnd.whole) paintHolders(o, lnd, pathOf, rasterColor, { gap: gapAt(ppd), edge: 1.5 / rr });
    else {
      o.lineWidth = 1.5 / rr;
      o.lineJoin = "round";
      lnd.feats.forEach((f, i) => {
        const p = pathOf(f);
        o.fillStyle = o.strokeStyle = rasterColor(i);
        o.fill(p);
        o.stroke(p);
      });
    }
    const d = o.getImageData(0, 0, w, h).data;
    const ids = new Int32Array(w * h);
    // -1: no state here; a blend of two states' colours (a pixel on the line between them) goes to
    // a neighbour's state
    for (let p = 0, q = 0; p < ids.length; p++, q += 4) {
      if (d[q + 3] !== 255) {
        ids[p] = -1;
        continue;
      }
      const r0 = LEVEL[d[q]], g0 = LEVEL[d[q + 1]], b0 = LEVEL[d[q + 2]];
      ids[p] = r0 < 0 || g0 < 0 || b0 < 0 ? -2 : r0 + 7 * g0 + 49 * b0;
    }
    for (let p = 0; p < ids.length; p++) {
      if (ids[p] !== -2) continue;
      const x = p % w;
      const near = [x > 0 ? ids[p - 1] : -1, p >= w ? ids[p - w] : -1, x + 1 < w ? ids[p + 1] : -1, p + w < ids.length ? ids[p + w] : -1];
      ids[p] = near.find((n) => n >= 0) ?? -1;
    }
    // close in, two regions' outlines can leave a sliver between them: it goes half to each, so the line
    // between their districts doesn't break up
    if (bridge)
      for (const [n, m, along, across] of [[h, w, 1, w], [w, h, w, 1]])
        for (let i = 0; i < n; i++)
          for (let j = 0, last = -1; j < m; j++) {
            const p = i * across + j * along;
            if (ids[p] < 0) continue;
            const gap = j - last - 1;
            if (last >= 0 && gap > 0 && gap <= bridge) for (let k = 1; k <= gap; k++) ids[p - k * along] = ids[k <= gap / 2 ? p : p - (gap + 1) * along];
            last = j;
          }
    const inv = (x: number, y: number) => (proj.invert?.([x / rr, y / rr]) as [number, number] | null) ?? null;
    // (a precinct's far-off scrap, four points across, is smaller than the line round it would be)
    const chains = gridChains(w, h, (p, q) => {
      const a = ids[p], b = ids[q];
      return a !== b && a >= 0 && b >= 0;
    }, 0.7, lnd.whole ? 26 : 13);
    return { key, land: lnd, ids, w, h, inv, lines: toFeature(chains, inv), hover: new Map() };
  };
  const holderOutline = (id: string, H = hl.current, of = land): Feature<Geometry> | null => {
    if (!H || !of || H.land !== of) return null;
    const hit = H.hover.get(id);
    if (hit) return hit;
    const hi = of.ids.indexOf(id) % 343;
    if (hi < 0) return null;
    const { ids } = H;
    const f = toFeature(gridChains(H.w, H.h, (p, q) => (ids[p] === hi) !== (ids[q] === hi)), H.inv);
    H.hover.set(id, f);
    return f;
  };

  // ── drawing. Each shape is projected once per view into a path (a flat map's paths are kept for its
  // zoom and only shifted when it's dragged); the map under the pointer's outline is kept as a
  // picture, so hovering only draws the outline; the picking canvas is drawn only when the view
  // changes. Lines between edited states, roads on a globe and the picking canvas wait while the
  // map moves. ──
  const refs = useMapRef();
  const { lang, pinyin, inscription } = usePrefs();
  const places = !pickMode && (refs.cities || refs.towns) ? getWorldPlaces() : null;
  const roads = !pickMode && refs.roads ? getWorldRoads() : null;
  // the open joined-up place's districts' colours
  const districtFills = useMemo(() => (districts && opened ? JSON.stringify(opened.districts?.map((d) => [d.winner, Math.round((d.odds ?? d.margin) * 500)])) : ""), [districts, opened]);
  const partFills = open?.fills.join();
  // with the issues model on, a district's tip says who lives in it
  const comps = useMemo(() => {
    const got = settings.advanced && ownDistricts && opened?.planKey ? sim.planByKey(opened.planKey) : null;
    const plan = planOf(opened), units = got?.units ?? (sel ? getUnits(sel) : undefined);
    return settings.advanced && ownDistricts && plan && units && plan.unit.every((u) => u < units.n) ? sim.planComps(plan, units) : null;
  }, [settings.advanced, ownDistricts, opened, sel]);
  const seatFills = useMemo(() => JSON.stringify(seats.map((x) => x.e.districts!.map((d) => [d.winner, Math.round((d.odds ?? d.margin) * 500)]))), [seats]);
  const otherList = useMemo(() => ({ list: feats.filter((f) => !onMap(String(f.properties?.abbr))) }), [feats, onMap]);
  const shown = useMemo(() => ({ list: mine.filter((f) => !(land && STATE_IDS.has(String(f.properties?.abbr)))) }), [mine, land]);
  // the land, for the coasts: what is drawn (an edited map's states as their counties and precincts
  // lie, so the coast follows them wherever land was taken away)
  const solid = useMemo(() => (land ? solidLand(land) : []), [land]);
  const landList = useMemo(() => ({ list: [...(otherLand ? otherList.list : []), ...shown.list, ...solid] }), [otherLand, otherList, solid, shown]);
  // a new object whenever anything drawn changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  // see-through: the page shows through the sea and the globe (not in the editor or a picker)
  // (under Neo's arch it always does: the arch is its frame)
  const seeThrough = usePrefs().clearMap === true && canSeeThrough(th);
  const clear = (seeThrough || size.top > 0) && !pickMode && !editMap;
  const content = useMemo(() => ({}), [clear, colours, th, settings, eff, otherLand, otherList, shown, land, open?.feats, partFills, districts, districtFills, seats, seatFills, pickMode?.chosen, fill, editMap, holderFill, refs, places, roads, lang, pinyin, inscription]);
  const paths = useRef<{ key: string; proj: GeoProjection; map: Map<object, Path2D> } | null>(null);
  const base = useRef<{ key: string; content: object | null }>({ key: "", content: null });
  const growCanvas = useRef<HTMLCanvasElement | null>(null);
  const maskCanvas = useRef<HTMLCanvasElement | null>(null);
  const nearCache = useRef<{ land: unknown; other: unknown; list: Feature<Geometry>[] }>({ land: null, other: null, list: [] });
  const over = useRef<HTMLCanvasElement>(null);
  const pickState = useRef<{ key: string; items: unknown; img: ImageData | null }>({ key: "", items: null, img: null });
  const movedAt = useRef(0);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const draw = () => {
    frame.current = 0;
    const c = cv.current;
    if (!c || (!mine.length && !feats.length)) return;
    if (hidden) return;
    const { W, H } = size;
    const proj = projection();
    const v = view.current!;
    const flat = mode !== "globe";
    const moving = !!drag.current?.moved || performance.now() - movedAt.current < 240;
    const look = th.map.look;
    // a pixel theme (the terminal) is drawn a canvas pixel a point and shown unsmoothed
    // a phone (touch first) draws at 1.5 canvas pixels a point at most: its screen is 3× and the
    // map's fills, at 2× or 3×, are most of each frame
    const full = look?.pixel ? 1 : Math.min(PHONE ? 1.5 : 2, window.devicePixelRatio || 1);
    // a moving map is drawn at one pixel a point (four times fewer to fill), and sharp once it stops
    const dpr = moving ? Math.min(full, 1) : full;
    const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
    if (c.width !== cw || c.height !== ch) {
      c.width = cw;
      c.height = ch;
    }
    c.style.width = `${W}px`;
    c.style.height = `${H}px`;
    c.style.imageRendering = look?.pixel ? "pixelated" : "";
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const liteNow = !flat && moving;
    // the flat map goes round: past the date line on either side the world is drawn again (each
    // shape's path carries its copy a world's width over), so it loops as it's dragged
    const wW = 2 * Math.PI * v.k;
    const wrapL = flat && -v.dx < -wW / 2;
    const wrapR = flat && W - v.dx > wW / 2;
    const pk = flat ? `f|${v.k}|${wrapL}|${wrapR}` : `g|${v.k}|${v.rot[0]}|${v.rot[1]}|${W}|${H}|${liteNow}`;
    if (paths.current?.key !== pk) paths.current = { key: pk, proj: flat ? geoMercator().scale(v.k).translate([0, 0]) : proj, map: new Map() };
    const PP = paths.current;
    const P = (f: object): Path2D => {
      let p = PP.map.get(f);
      if (!p) {
        const t = new Thin();
        geoPath(PP.proj, t as unknown as CanvasRenderingContext2D)(liteNow && (f as Feature).type === "Feature" ? lite(f as Feature<Geometry>) : (f as Feature<Geometry>));
        p = t.p;
        if (wrapL || wrapR) {
          const loop = new Path2D();
          loop.addPath(p);
          if (wrapL) loop.addPath(p, new DOMMatrix([1, 0, 0, 1, -wW, 0]));
          if (wrapR) loop.addPath(p, new DOMMatrix([1, 0, 0, 1, wW, 0]));
          p = loop;
        }
        PP.map.set(f, p);
      }
      return p;
    };
    const ox = flat ? v.dx : 0, oy = flat ? v.dy : 0;
    const scale = flat ? v.k : (Math.min(W, H) / 2 - 8) * v.k;
    const z = webZoom(scale);
    const ppd = (scale * Math.PI) / 180;
    // what's in view: shapes outside it aren't projected at all
    const cull: Cull = flat
      ? (() => {
          // worked out directly, not by proj.invert: that wraps a longitude past the date line round
          // to the other side, which turned the box inside out when zoomed out past the world's edge
          const deg = 180 / Math.PI;
          const lon = (sx: number) => Math.max(-180, Math.min(180, ((sx - ox) / v.k) * deg));
          const lat = (sy: number) => Math.max(-90, Math.min(90, Math.atan(Math.sinh(-(sy - oy) / v.k)) * deg));
          return { box: [lon(0), lat(H), lon(W), lat(0)] as [number, number, number, number], center: [0, 0] as [number, number], radius: Math.PI };
        })()
      : { box: null, center: [-v.rot[0], -v.rot[1]], radius: Math.hypot(W, H) / 2 >= scale ? Math.PI / 2 : Math.asin(Math.hypot(W, H) / 2 / scale) };
    // past the date line the view also takes in the far side of the world (where the copies come from)
    const deg = 180 / Math.PI;
    const farCull: Cull | null =
      flat && cull.box && (wrapL || wrapR)
        ? { ...cull, box: wrapL ? [((-v.dx + wW) / v.k) * deg, cull.box[1], 180, cull.box[3]] : [-180, cull.box[1], ((W - v.dx - wW) / v.k) * deg, cull.box[3]] }
        : null;
    const seen = (f: Feature<Geometry>) => inCull(f, cull) || (!!farCull && inCull(f, farCull));
    /** the shapes in view as one path */
    const all = (list: readonly Feature<Geometry>[]): Path2D => {
      const p = new Path2D();
      for (const f of list) if (seen(f)) p.addPath(P(f));
      return p;
    };
    const vkey = `${mode}|${v.k}|${v.rot[0]}|${v.rot[1]}|${v.dx}|${v.dy}|${W}x${H}`;
    if (land && !moving && (hl.current?.key !== vkey || hl.current.land !== land)) hl.current = traceHolders(land, proj, P, ox, oy, vkey, full, ppd);
    if (districts && !moving && (dl.current?.key !== vkey || dl.current.land !== districts)) dl.current = traceHolders(districts, proj, P, ox, oy, vkey, full, ppd, 6);
    const dlines = districts && dl.current?.land === districts ? dl.current.lines : null;
    const lines = hl.current && hl.current.land === land ? hl.current.lines : null;

    // the picking canvas: each place in its own colour (drawn once the map stops)
    let pc = pick.current;
    if (!pc) pc = pick.current = document.createElement("canvas");
    const PS = pickState.current;
    const pkey = `${pk}|${ox}|${oy}|${W}x${H}`;
    if (!moving && (PS.key !== pkey || PS.items !== pickItems)) {
      if (pc.width !== W || pc.height !== H) {
        pc.width = W;
        pc.height = H;
      }
      const pctx = pc.getContext("2d", { willReadFrequently: true });
      if (pctx) {
        pctx.setTransform(1, 0, 0, 1, 0, 0);
        pctx.clearRect(0, 0, W, H);
        pctx.setTransform(1, 0, 0, 1, ox, oy);
        let held: PickItem["within"];
        pickItems.forEach((it, i) => {
          if (!seen(it.f)) return;
          pctx.fillStyle = encodeId(i);
          if (it.within !== held) {
            if (held) pctx.restore();
            if (it.within) {
              pctx.save();
              pctx.clip(all(it.within));
            }
            held = it.within;
          }
          pctx.fill(P(it.f));
        });
        if (held) pctx.restore();
        PS.key = pkey;
        PS.items = pickItems;
        PS.img = null;
      }
    }

    // the map: the canvas keeps it, and it's drawn again only when the view or what's on it changes
    const B = base.current;
    const bkey = `${pk}|${ox}|${oy}|${cw}x${ch}|${lines ? hl.current!.key : ""}|${dlines ? dl.current!.key : ""}|${moving ? 1 : 0}`;
    if (B.key !== bkey || B.content !== content) {
      B.key = bkey;
      B.content = content;
      const b = ctx;
      b.setTransform(1, 0, 0, 1, 0, 0);
      b.clearRect(0, 0, cw, ch);
      b.setTransform(dpr, 0, 0, dpr, dpr * ox, dpr * oy);
      b.lineJoin = "bevel";
      const sea = seaColor(th);
      // the sea, the graticule
      b.fillStyle = sea;
      if (clear) {
        // no sea on the flat map; the globe is a clear ball, tinted toward its rim, with the far
        // side of the world showing faintly through it
        if (!flat) {
          const cx = W / 2, cy = (H * (1 + size.top)) / 2;
          if (!moving) {
            const far = geoOrthographic().rotate([v.rot[0] + 180, -v.rot[1]]).reflectX(true).scale(scale).translate([cx, cy]).clipAngle(90);
            const t = new Thin();
            const line = geoPath(far, t as unknown as CanvasRenderingContext2D);
            for (const f of landList.list) if (extentOf(f).part > 2) line(lite(f));
            b.fillStyle = inkA(th, th.dark ? 0.2 : 0.14);
            b.fill(t.p);
            const m = new Thin();
            geoPath(far, m as unknown as CanvasRenderingContext2D)(GRAT);
            b.globalAlpha = 0.25;
            b.strokeStyle = th.map.grid;
            b.lineWidth = 0.5;
            b.stroke(m.p);
          }
          b.globalAlpha = 1;
          const rim = b.createRadialGradient(cx, cy, scale * 0.55, cx, cy, scale);
          rim.addColorStop(0, fadeTo(sea, 0.1));
          rim.addColorStop(1, fadeTo(sea, 0.62));
          b.fillStyle = rim;
          b.fill(P(SPHERE));
        }
      } else if (flat) b.fillRect(-ox, -oy, cw / dpr, ch / dpr);
      else b.fill(P(SPHERE));
      // the graticule in the theme's grid colour, fainter than its map grid
      b.globalAlpha = clear ? 0.4 : 0.55;
      b.strokeStyle = th.map.grid;
      b.lineWidth = 0.6;
      b.stroke(P(GRAT));
      b.globalAlpha = 1;
      // a shape's silhouette grown by r points, in a colour (`hollow`: only what it grew by), made by
      // laying its fill over itself a little to each side. A line round the whole world's 200,000
      // points takes longer than all the rest of the map together; this looks the same
      const spread = (path: Path2D, color: string, r: number, hollow: boolean) => {
        const [m, g] = [(growCanvas.current ??= document.createElement("canvas")), (maskCanvas.current ??= document.createElement("canvas"))];
        for (const c of [m, g])
          if (c.width !== cw || c.height !== ch) {
            c.width = cw;
            c.height = ch;
          }
        const mx = m.getContext("2d")!, gx = g.getContext("2d")!;
        mx.setTransform(1, 0, 0, 1, 0, 0);
        mx.globalCompositeOperation = "source-over";
        mx.clearRect(0, 0, cw, ch);
        mx.setTransform(dpr, 0, 0, dpr, dpr * ox, dpr * oy);
        mx.fillStyle = "#000";
        mx.fill(path);
        gx.setTransform(1, 0, 0, 1, 0, 0);
        gx.globalCompositeOperation = "source-over";
        gx.clearRect(0, 0, cw, ch);
        for (const d of r * dpr > 1.5 ? [r * dpr, (r * dpr) / 2] : [r * dpr])
          for (let k = 0; k < 8; k++) gx.drawImage(m, d * Math.cos((k * Math.PI) / 4), d * Math.sin((k * Math.PI) / 4));
        if (hollow) {
          gx.globalCompositeOperation = "destination-out";
          gx.drawImage(m, 0, 0);
        }
        gx.globalCompositeOperation = "source-in";
        gx.fillStyle = color;
        gx.fillRect(0, 0, cw, ch);
        gx.globalCompositeOperation = "source-over";
        b.setTransform(1, 0, 0, 1, 0, 0);
        b.drawImage(g, 0, 0);
        b.setTransform(dpr, 0, 0, dpr, dpr * ox, dpr * oy);
      };
      let points = 0;
      for (const f of landList.list) if (seen(f)) points += extentOf(f).n;
      const heavy = points > 60000;
      // the coasts in black: the land's outline stroked, then the land as one shape in the sea's colour
      // over it, so only the half of the line out over the water shows (and none runs between two
      // places, or along a seam between them)
      const landPath = all(landList.list);
      // the theme's coast: its colour, and its width against the classic default (0.7)
      const coastC = look?.coast?.color ?? "#000";
      const coastW = 2 * Math.max(0.6, Math.min(1.4, 0.34 * Math.sqrt(ppd))) * Math.max(0.6, Math.min(2, (look?.coast?.width ?? 0.7) / 0.7));
      // an edited map's counties and the next country's outline come from different maps and don't
      // quite meet: next to the edited map (only there, so a narrow strait elsewhere stays open) the
      // other land is grown by a pixel and a half all round, its coast drawn as far out, so the
      // hairline between them closes
      const grow = land && otherLand && otherList.list.length ? 1.5 : 0;
      const otherPath = otherLand && otherList.list.length ? all(otherList.list) : null;
      // only the other land near the edited map can meet it (the US: Canada, Mexico, Cuba and the
      // like), so only that is grown, not every country in the world
      let near: Feature<Geometry>[] = [];
      if (grow && land) {
        const NC = nearCache.current;
        if (NC.land !== land || NC.other !== otherList) nearCache.current = { land, other: otherList, list: nearShapes(otherList.list, land.feats, 3) };
        near = nearCache.current.list;
      }
      // the theme's shadow or glow under the land (not while moving: blur is slow)
      if (look?.shadow && !moving) {
        b.save();
        b.shadowColor = look.shadow.color;
        b.shadowBlur = look.shadow.blur * dpr;
        b.shadowOffsetX = (look.shadow.dx ?? 0) * dpr;
        b.shadowOffsetY = (look.shadow.dy ?? 0) * dpr;
        b.fillStyle = sea;
        b.fill(landPath);
        b.restore();
      }
      if (heavy) spread(landPath, coastC, coastW / 2, false);
      // (islets smaller than a few pixels have no silhouette to speak of: those are lined either way)
      b.strokeStyle = coastC;
      b.lineWidth = coastW;
      b.stroke(heavy ? all(landList.list.filter((f) => extentOf(f).part * ppd < 3)) : landPath);
      b.fillStyle = sea;
      b.fill(landPath);
      // land that isn't on this map (unless it's switched off), as one shape
      if (otherPath) {
        b.fillStyle = th.map.fadedTile;
        b.fill(otherPath);
      }
      const nearPath = near.length ? all(near) : null;
      if (grow && nearPath && land) {
        // the grown edge, drawn on a canvas of its own and kept only within a few pixels of the map
        const g = (growCanvas.current ??= document.createElement("canvas"));
        const mk = (maskCanvas.current ??= document.createElement("canvas"));
        for (const c of [g, mk])
          if (c.width !== cw || c.height !== ch) {
            c.width = cw;
            c.height = ch;
          }
        const gx = g.getContext("2d")!;
        gx.setTransform(1, 0, 0, 1, 0, 0);
        gx.globalCompositeOperation = "source-over";
        gx.clearRect(0, 0, cw, ch);
        gx.setTransform(dpr, 0, 0, dpr, dpr * ox, dpr * oy);
        gx.lineJoin = "bevel";
        gx.strokeStyle = coastC;
        gx.lineWidth = coastW + 2 * grow;
        gx.stroke(nearPath);
        gx.strokeStyle = th.map.fadedTile;
        gx.lineWidth = 2 * grow;
        gx.stroke(nearPath);
        gx.fillStyle = th.map.fadedTile;
        gx.fill(nearPath);
        // the edited map's own land in the sea's colour, as on the map, so the grown coast doesn't
        // run over it
        const landAll = all(solid);
        gx.fillStyle = sea;
        gx.fill(landAll);
        // what's kept: the edited land spread out by the grown width and the coast. It is spread by
        // drawing its fill over itself shifted by 1, 2, 4… pixels each way (a stroke of every county's
        // edge took far longer); its own inside is filled over by the states just after
        const mx = mk.getContext("2d")!;
        mx.setTransform(1, 0, 0, 1, 0, 0);
        mx.globalCompositeOperation = "source-over";
        mx.clearRect(0, 0, cw, ch);
        mx.setTransform(dpr, 0, 0, dpr, dpr * ox, dpr * oy);
        mx.fillStyle = "#000";
        mx.fill(landAll);
        mx.setTransform(1, 0, 0, 1, 0, 0);
        const R = Math.ceil((grow + coastW + 1) * dpr);
        for (const [sx, sy] of [[1, 0], [0, 1]] as const)
          for (let done = 0, step = 1; done < R; step *= 2) {
            const d = Math.min(step, R - done);
            mx.drawImage(mk, d * sx, d * sy);
            mx.drawImage(mk, -d * sx, -d * sy);
            done += d;
          }
        gx.setTransform(1, 0, 0, 1, 0, 0);
        gx.globalCompositeOperation = "destination-in";
        gx.drawImage(mk, 0, 0);
        gx.globalCompositeOperation = "source-over";
        b.setTransform(1, 0, 0, 1, 0, 0);
        b.drawImage(g, 0, 0);
        b.setTransform(dpr, 0, 0, dpr, dpr * ox, dpr * oy);
      }
      // an edited US map: each state's land, filled once
      if (land)
        paintHolders(b, land, P, (i) => paint(holderFill ? (holderFill(land.ids[i]) ?? th.map.fadedTile) : (entityFill(byId.get(land.ids[i]), run.parties, th) as Fill), b), { seen, gap: gapAt(ppd), quick: moving });
      // the editor: every county's line, faint, as the classic editor shows them
      if (land && editMap) {
        b.strokeStyle = "rgba(255,255,255,0.55)";
        b.lineWidth = Math.max(0.25, Math.min(0.7, 0.08 * Math.sqrt(ppd)));
        b.stroke(all(land.feats));
      }
      // the places on it, by result
      // a colour's places filled as one shape: filled one by one, neighbours of one colour (a world
      // government's states) left a faint seam of the sea between them
      const byColour = new Map<Fill, Path2D>();
      for (const f of shown.list) {
        if (!seen(f)) continue;
        const id = String(f.properties?.abbr);
        let c = fillOf(id);
        // round an open joined-up place, the rest fade back, as on the state map
        if (joined && holderOf(id) !== sel) c = typeof c === "string" ? fadeColor(c, th) : th.map.fadedTile;
        (byColour.get(c) ?? byColour.set(c, new Path2D()).get(c)!).addPath(P(f));
      }
      for (const [c, p] of byColour) {
        b.fillStyle = paint(c, b);
        b.fill(p);
      }
      // the real constituencies, each by its winner and margin
      for (const x of seats) {
        if (!x.within.some(seen)) continue;
        const byFill = new Map<string, Path2D>();
        x.land.feats.forEach((f, i) => {
          const d = x.e.districts![i];
          if (!seen(f)) return;
          let c = d.winner >= 0 ? (districtShade(d, run.parties, th) as string) : th.map.fadedTile;
          if (joined && x.e.id !== sel) c = fadeColor(c, th);
          (byFill.get(c) ?? byFill.set(c, new Path2D()).get(c)!).addPath(P(f));
        });
        b.save();
        b.clip(all(x.within));
        for (const [c, p] of byFill) {
          b.fillStyle = c;
          b.fill(p);
        }
        // the lines between them come in as the map gets closer: from far off they'd be all there was to see
        const seen1 = Math.min(1, (ppd - 5) / 25);
        if (seen1 > 0) {
          b.strokeStyle = th.map.gap;
          b.globalAlpha = 0.85 * seen1;
          b.lineWidth = Math.max(0.35, Math.min(0.9, 0.1 * Math.sqrt(ppd)));
          b.stroke(P(x.land.lines));
          b.globalAlpha = 1;
        }
        b.restore();
      }
      // the open place's counties or precincts, a path a colour
      if (open) {
        const byFill = new Map<string, Path2D>();
        open.feats.forEach((f, i) => {
          if (!seen(f)) return;
          const c = open.fills[i];
          (byFill.get(c) ?? byFill.set(c, new Path2D()).get(c)!).addPath(P(f));
        });
        for (const [fillC, p] of byFill) {
          b.fillStyle = fillC;
          b.fill(p);
        }
      }
      // the open place's districts, each by its winner and margin
      const drawn = districts ? opened?.districts : null;
      if (districts && drawn)
        districts.ids.forEach((id, i) => {
          const d = drawn[Number(id)];
          if (!d || !seen(districts.feats[i])) return;
          b.fillStyle = d.winner >= 0 ? (districtShade(d, run.parties, th) as string) : th.map.fadedTile;
          b.fill(P(districts.feats[i]));
        });
      // over the land, as the theme prints it: a colour multiplied in, a texture, a sheen
      if (look && (look.tint || look.texture || look.gloss)) {
        b.save();
        b.clip(landPath);
        b.setTransform(1, 0, 0, 1, 0, 0);
        if (look.tint) {
          b.globalCompositeOperation = "multiply";
          b.fillStyle = look.tint;
          b.fillRect(0, 0, cw, ch);
          b.globalCompositeOperation = "source-over";
        }
        if (look.texture) {
          const pat = b.createPattern(textureTile(look.texture, dpr), "repeat");
          if (pat) {
            b.fillStyle = pat;
            b.fillRect(0, 0, cw, ch);
          }
        }
        if (look.gloss) {
          const gr = b.createLinearGradient(0, 0, 0, ch);
          for (const [at, cl] of look.gloss) gr.addColorStop(at, cl);
          b.fillStyle = gr;
          b.fillRect(0, 0, cw, ch);
        }
        b.restore();
      }
      // the lines between places: thin when the whole world is in view, firmer close in, as wide
      // against the default as the theme's borders are
      const lw = Math.max(0.45, Math.min(1.3, 0.28 * Math.sqrt(ppd))) * ((look?.border ?? 1.2) / 1.2);
      // only where the holder changes: the places a world government or an edited map joins into
      // one state are stroked outside their own outline (clipped with the canvas even-odd), so no
      // line shows between them
      b.strokeStyle = th.map.gap;
      b.lineWidth = lw;
      const groups = new Map<string, Feature<Geometry>[]>();
      for (const f of shown.list) {
        const h = holderOf(String(f.properties?.abbr));
        (groups.get(h) ?? groups.set(h, []).get(h)!).push(f);
      }
      const singles: Feature<Geometry>[] = [];
      for (const fs of groups.values()) if (fs.length === 1) singles.push(fs[0]);
      b.stroke(all(singles));
      for (const fs of groups.values()) {
        if (fs.length < 2) continue;
        const g = all(fs);
        if (heavy && fs.length > 60) {
          spread(g, th.map.gap, lw, true);
          continue;
        }
        const out = new Path2D();
        out.rect(-ox - 10, -oy - 10, cw / dpr + 20, ch / dpr + 20);
        out.addPath(g);
        b.save();
        b.clip(out, "evenodd");
        b.lineWidth = 2 * lw;
        b.stroke(g);
        b.restore();
      }
      // the edited states' lines, traced where their colours meet
      if (lines) {
        b.lineJoin = "miter";
        b.miterLimit = 4;
        b.lineCap = "butt";
        // the editor draws the states' own lines in ink, as the classic editor did
        if (editMap) {
          b.strokeStyle = th.c.ink;
          b.lineWidth = Math.max(1, lw * 1.4);
        }
        b.stroke(P(lines));
        b.lineJoin = "bevel";
        b.lineCap = "butt";
      }
      if (districts) {
        // its districts' lines, under them a hairline round each county or region (none from far off:
        // the whole world's 20,000 would turn it black)
        const faint = ownDistricts ? 0 : Math.min(0.35, (ppd - 4) / 20);
        if (faint > 0 && !moving) {
          b.strokeStyle = th.map.gap;
          b.globalAlpha = faint;
          b.lineWidth = 0.3;
          b.stroke(all(districts.feats));
          b.globalAlpha = 1;
        }
        if (dlines) {
          b.strokeStyle = th.c.ink;
          b.lineWidth = Math.max(0.6, Math.min(1.6, lw * 1.3));
          b.lineJoin = "round";
          b.stroke(P(dlines));
          b.lineJoin = "bevel";
        }
      }
      // the open place's precinct and county lines
      if (open) {
        if (open.kind === "precinct") {
          b.globalAlpha = 0.5;
          b.lineWidth = 0.25;
          b.stroke(all(open.feats));
          b.globalAlpha = 1;
        }
        b.strokeStyle = inkA(th, 0.35);
        b.lineWidth = 0.7;
        b.stroke(all(open.lines));
      }
      // roads and places, from Natural Earth (the roads wait while a globe turns)
      const col = { ink: th.c.ink, halo: th.map.halo, dark: th.dark };
      if (roads && !(moving && !flat)) drawWorldRoads(b, roads, PP.proj, z, cull, col, landPath);
      if (places) {
        let onLand: ((x: number, y: number) => boolean) | undefined;
        if (!otherLand) {
          const pctx = pc.getContext("2d", { willReadFrequently: true });
          if (pctx && PS.key === pkey) {
            PS.img ??= pctx.getImageData(0, 0, W, H);
            const img = PS.img;
            onLand = (x, y) => {
              const px = Math.round(x + ox), py = Math.round(y + oy);
              return px >= 0 && py >= 0 && px < img.width && py < img.height && img.data[(py * img.width + px) * 4 + 3] >= 250;
            };
          }
        }
        const vr: [number, number, number, number] = [-ox, -oy, W - ox, H - oy];
        const marks = worldMarks(places, PP.proj, z, cull, refs, vr, onLand);
        drawOverlay(b, { roads: null, cities: marks, towns: [], ink: th.c.ink, halo: th.map.halo, dark: th.dark }, 1, vr, undefined, false);
      }
      if (mode === "globe") {
        b.strokeStyle = inkA(th, 0.35);
        b.lineWidth = 1;
        b.stroke(P(SPHERE));
      }
    }

    // the place under the pointer, outlined in ink on a canvas of its own over the map
    const oc = over.current;
    if (!oc) return;
    const ow = Math.round(W * full), oh = Math.round(H * full);
    if (oc.width !== ow || oc.height !== oh) {
      oc.width = ow;
      oc.height = oh;
      oc.style.width = `${W}px`;
      oc.style.height = `${H}px`;
    }
    const octx = oc.getContext("2d");
    if (!octx) return;
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.clearRect(0, 0, ow, oh);
    // the place or part under the pointer (or in the panel's list), or the district zoomed to; and the
    // part picked to be edited
    const itemAt = (id: string) => {
      const it = pickItems.find((x) => x.id === id);
      return it && { f: it.f, within: it.within };
    };
    const districtLine = (n: number) => {
      const f = districts && holderOutline(String(n), dl.current, districts);
      return f ? { f, within: undefined } : itemAt(`${SEAT}${sel}:${n}`);
    };
    const line = (id: string) => {
      if (id.startsWith(DISTRICT)) return districtLine(Number(id.slice(DISTRICT.length)));
      const f = land?.byId.has(id) ? holderOutline(id) : null;
      return f ? { f, within: undefined } : itemAt(id);
    };
    const partAt = (kind: string, n: number) => (open?.kind === kind ? open.ns.indexOf(n) : -1);
    const pickedPart = picked && picked.kind !== "state" ? partAt(picked.kind, picked.n) : -1;
    for (const l of [
      tip ? line(tip.id) : hoverN !== null ? districtLine(hoverN) : zoomed !== null ? districtLine(zoomed) : undefined,
      pickedPart >= 0 ? itemAt(`${PART}${pickedPart}`) : picked?.kind === "district" && parts === "districts" ? districtLine(picked.n) : undefined,
    ]) {
      if (!l) continue;
      octx.save();
      octx.setTransform(full, 0, 0, full, full * ox, full * oy);
      octx.lineJoin = "miter";
      octx.strokeStyle = th.c.ink;
      octx.lineWidth = 2;
      // (a constituency's outline runs out over the sea: only its part on land is drawn)
      if (l.within) octx.clip(all(l.within));
      octx.stroke(P(l.f));
      octx.restore();
    }
  };
  // the frame draws with this render's values, even when it was asked for by an earlier render (a
  // frame already waiting when the map went full screen drew the old size, and nothing asked again)
  const drawNow = useRef(draw);
  drawNow.current = draw;
  const schedule = () => {
    if (!frame.current) frame.current = requestAnimationFrame(() => drawNow.current());
  };
  useEffect(() => {
    schedule();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      // (React's development mode cleans up and mounts again: a cancelled frame left here would stop every later one)
      frame.current = 0;
      clearTimeout(settleTimer.current);
    },
    [],
  );

  const idAt = (x: number, y: number): string | null => {
    const pctx = pick.current?.getContext("2d", { willReadFrequently: true });
    if (!pctx) return null;
    const d = pctx.getImageData(Math.round(x), Math.round(y), 1, 1).data;
    if (d[3] < 250) return null;
    const i = decodeId(d[0], d[1], d[2]);
    return i >= 0 && i < pickItems.length ? pickItems[i].id : null;
  };
  const local = (e: RPointerEvent | WheelEvent) => {
    const b = cv.current!.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top] as const;
  };
  /** the open place's district picked by an id, or null */
  const districtOf = (id: string | undefined): number | null => {
    if (!id) return null;
    if (id.startsWith(DISTRICT)) return Number(id.slice(DISTRICT.length));
    const seat = seatAt(id);
    return seat && seat[0] === sel ? seat[1] : null;
  };
  // the district under the pointer is marked in the panel's list too
  const under = districtOf(tip?.id);
  const marked = useRef(false);
  useEffect(() => {
    if (under === null && !marked.current) return;
    marked.current = under !== null;
    setUi({ hover: under });
  }, [under]);
  // two fingers: the map zooms by how far apart they are, and moves with the point between them
  const fingers = useRef(new Map<number, [number, number]>());
  const pinch = useRef<{ d: number; x: number; y: number } | null>(null);
  const spread = () => {
    const [a, b] = [...fingers.current.values()];
    return { d: Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1])), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
  };
  const onDown = (e: RPointerEvent) => {
    if (!view.current) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.current.size === 2) {
      pinch.current = spread();
      drag.current = null;
      setTip(null);
      return;
    }
    if (fingers.current.size > 2) return;
    drag.current = { x: e.clientX, y: e.clientY, moved: false, rot: [...view.current.rot] as [number, number], dx: view.current.dx, dy: view.current.dy };
  };
  const onMove = (e: RPointerEvent) => {
    const d = drag.current;
    const v = view.current;
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch.current && v) {
      const was = pinch.current, now = spread();
      pinch.current = now;
      if (mode !== "globe") {
        v.dx += now.x - was.x;
        v.dy += now.y - was.y;
      }
      const b = cv.current!.getBoundingClientRect();
      zoomAt(now.d / was.d, now.x - b.left, now.y - b.top, true);
      return;
    }
    if (d && v) {
      const mx = e.clientX - d.x;
      const my = e.clientY - d.y;
      if (Math.abs(mx) + Math.abs(my) > 3) {
        d.moved = true;
        autoFit.current = null;
      }
      if (d.moved) {
        if (mode === "globe") {
          const k = 90 / ((Math.min(size.W, size.H) / 2) * v.k);
          v.rot = [d.rot[0] + mx * k, Math.max(-85, Math.min(85, d.rot[1] - my * k))];
        } else {
          v.dx = d.dx + mx;
          v.dy = d.dy + my;
          // round the world: keep the middle of the view within one world's width
          const ww = 2 * Math.PI * v.k, mid = size.W / 2 - v.dx;
          if (mid > ww / 2) { v.dx += ww; d.dx += ww; }
          else if (mid < -ww / 2) { v.dx -= ww; d.dx -= ww; }
        }
        setTip(null);
        schedule();
        return;
      }
    }
    const [x, y] = local(e);
    const id = idAt(x, y);
    setTip((cur) => (id ? (cur?.id === id && Math.abs(cur.x - x) < 2 && Math.abs(cur.y - y) < 2 ? cur : { id, x, y }) : null));
  };
  const onUp = (e: RPointerEvent) => {
    fingers.current.delete(e.pointerId);
    if (pinch.current) {
      // (the finger still down doesn't drag the map on: the next touch does)
      if (fingers.current.size < 2) pinch.current = null;
      schedule();
      return;
    }
    const d = drag.current;
    drag.current = null;
    // the edited states' lines are left out while the map moves
    if (d?.moved) schedule();
    if (d && !d.moved) {
      const [x, y] = local(e);
      const id = idAt(x, y);
      if (id) {
        uiSound("click");
        // (what's under the pointer changes as the map moves to the place)
        if (!pickMode && !onPlace && !adding && !selecting) setTip(null);
        const n = districtOf(id);
        const part = id.startsWith(PART) && open ? open.ns[Number(id.slice(PART.length))] : null;
        if (n !== null || part !== null) {
          // the open place's own parts: picked to be edited, or a district zoomed to (and back)
          const kind = n !== null ? "district" : open!.kind;
          if (selecting === kind) setUi({ focus: { kind, n: n ?? part! } });
          else if (n !== null) setUi({ zoomed: zoomed === n ? null : n });
        } else if (selecting === "state" && !adding) {
          const place = seatAt(id)?.[0] ?? (byId.has(id) ? id : holderOf(id));
          setUi({ zoomed: null, hover: null, focus: { kind: "state", n: 0 }, selecting: null });
          if (place) select(place);
        } else if (seatAt(id)) {
          // its place's page, zoomed to it
          const [place, seat] = seatAt(id)!;
          openDistrict(place, seat);
          select(place);
        } else if (pickMode) pickMode.toggle(id, e.shiftKey || e.altKey);
        else if (adding && !onMap(id)) addLand(id, e.shiftKey || e.altKey);
        else if (onPlace) onPlace(id, e.shiftKey || e.altKey);
        // a place joined into another one (a government template, an edited map) opens the one that holds it
        else select(byId.has(id) ? id : holderOf(id) || null);
      }
    }
  };
  const zoomAt = (f: number, x: number, y: number, live = false) => {
    autoFit.current = null;
    const v = view.current;
    if (!v) return;
    // a wheel turning: the slow parts wait until it stops
    if (live) {
      movedAt.current = performance.now();
      clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(schedule, 260);
    }
    if (mode === "globe") v.k = Math.max(0.6, Math.min(60, v.k * f));
    else {
      // no further out than the whole world across the map
      const k = Math.max(size.W / (2 * Math.PI), 20, Math.min(400000, v.k * f));
      const r = k / v.k;
      v.dx = x - (x - v.dx) * r;
      v.dy = y - (y - v.dy) * r;
      v.k = k;
    }
    schedule();
  };
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const [x, y] = local(e);
      zoomAt(Math.exp(-e.deltaY * 0.0015), x, y, true);
    };
    c.addEventListener("wheel", wheel, { passive: false });
    return () => c.removeEventListener("wheel", wheel);
  });

  // the tooltip says what the classic map's does: the seats or electoral votes and who won them
  // full screen: the map alone, hovering shows each place's result; the browser's own full screen
  // where it has one, otherwise the map fills the window
  const [full, setFull] = useState(false);
  const toggleFull = () => {
    const el = box.current;
    if (!el) return;
    if (full) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => setFull(false));
      else setFull(false);
      return;
    }
    if (el.requestFullscreen && document.fullscreenEnabled) void el.requestFullscreen().then(() => setFull(true)).catch(() => setFull(true));
    else setFull(true);
  };
  useEffect(() => {
    const on = () => {
      if (!document.fullscreenElement) setFull(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !document.fullscreenElement && setFull(false);
    document.addEventListener("fullscreenchange", on);
    window.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("fullscreenchange", on);
      window.removeEventListener("keydown", esc);
    };
  }, []);
  useEffect(() => {
    view.current = null;
    schedule();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full]);

  /** a county's, precinct's or district's first three parties (with their votes, once counted) */
  const topThree = (shares: ArrayLike<number>, votes?: ArrayLike<number> | null) =>
    Array.from(shares, (v, j) => [v, j])
      .sort((x, y) => y[0] - x[0])
      .slice(0, 3)
      .filter(([v]) => v > 0)
      .map(([v, j]) => (
        <span key={j} className="tip-row">
          <i style={{ background: colorOf(run.parties[j], th.dark) }} />
          {run.parties[j].short}
          {votes ? ` ${fmt(votes[j])}` : ""} <em>{pct(v * 100)}</em>
        </span>
      ));
  const tipBody = (id: string): ReactNode => {
    const own = districtOf(id);
    const seat: [string, number] | null = own !== null && sel ? [sel, own] : seatAt(id);
    if (seat) {
      const of = byId.get(seat[0]);
      const d = of?.districts?.[seat[1]];
      if (!of || !d) return null;
      return (
        <>
          <b>{seatName(of, seat[1]) ?? t("sp.districtOf", { n: seat[1] + 1, m: of.districts!.length })}</b>
          <span className="tip-sub">{placeName(of.id, of.name)}</span>
          {d.area ? <span>{t("rb.elects", { list: areaSeats(d.area, run.parties) })}</span> : settings.ballot && d.winner >= 0 && <span>{t("gm.by", { party: run.parties[d.winner].short, m: num(d.margin * 100) })}</span>}
          {topThree(d.shares, d.votes)}
          {own !== null && comps && <Makeup comp={comps.subarray(own * NCAT, own * NCAT + NCAT)} />}
          {!selected && <span className="tip-hint">{t("gm.clickOpen")}</span>}
        </>
      );
    }
    if (id.startsWith(PART)) {
      const x = open?.info(Number(id.slice(PART.length)));
      return x ? (
        <>
          <b>{x.name}</b>
          {x.sub && <span className="tip-sub">{x.sub}</span>}
          {x.place && <span>{x.place}</span>}
          {x.pop > 0 && <span>{t("gm.people", { n: x.pop })}</span>}
          {x.cast !== null && <span>{t("gm.ballots", { n: Math.round(x.cast) })}</span>}
          {topThree(x.shares, x.cast !== null ? Array.from(x.shares, (v) => Math.round(v * x.cast!)) : null)}
          {x.people && <Makeup comp={x.people} />}
        </>
      ) : null;
    }
    const e = byId.get(holderOf(id));
    const name = placeName(id, NAMES.get(id) ?? id);
    if (adding && !onMap(id))
      return (
        <>
          <b>{name}</b>
          <span className="tip-sub">{t("mv.addTip")}</span>
        </>
      );
    if (!e || pickMode) return <b>{name}</b>;
    const total = t(settings.chamber === "president" ? "n.ev" : "n.seats", { n: e.total });
    if (th.id === "ddhq")
      return (
        <div className="dtip">
          <b className="dtip-head">{e.id === id ? name : placeName(e.id, e.name)} · {total}</b>
          <ResultTable shares={e.shares} seats={e.seats} votes={e.counted} parties={run.parties} settings={settings} winner={e.plurality} margin={e.race?.margin} />
        </div>
      );
    const st = settings.expanded ? statusOf(e.id, decadeOf(settings.decade).id) : null;
    return (
      <>
        <b>{e.id === id ? (NAMES.has(id) ? name : e.name) : placeName(e.id, e.name)}</b>
        {e.id !== id && <span className="tip-sub">{name}</span>}
        <span>{total}</span>
        {e.seats
          .map((v, j) => [v, j])
          .filter(([v]) => v > 0)
          .sort((x, y) => y[0] - x[0])
          .slice(0, 4)
          .map(([v, j]) => (
            <span key={j} className="tip-row">
              <i style={{ background: colorOf(run.parties[j], th.dark) }} />
              {run.parties[j].short} {fmt(v)}
              {e.counted ? ` · ${fmt(e.counted[j])}` : ""} <em>{pct(e.shares[j])}</em>
            </span>
          ))}
        {st ? <span className="tip-status">{t("exp.then", { status: t(`exp.st.${st}` as Key) })}</span> : null}
        {!selected && <span className="tip-hint">{t("gm.clickOpen")}</span>}
      </>
    );
  };

  const busy = !src ? t("view.loading") : opened && !joined && parts === "precincts" && open?.kind !== "precinct" ? t("gm.loadingShapes") : note;
  return (
    <div className={`mapview worldview${full ? " wv-full" : ""}${clear ? " see-through" : ""}`} ref={box} dir="ltr" hidden={hidden}>
      <canvas
        ref={cv}
        role="img"
        aria-label={t(mode === "globe" ? "view.globeAria" : "view.flatAria")}
        className="pick"
        style={{ position: "absolute", left: 0, top: 0, touchAction: "none", cursor: drag.current?.moved ? "grabbing" : tip ? "pointer" : "grab" }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={(e) => {
          fingers.current.delete(e.pointerId);
          pinch.current = null;
          drag.current = null;
        }}
        onPointerLeave={() => setTip(null)}
        onDoubleClick={(e) => {
          const [x, y] = local(e as unknown as RPointerEvent);
          zoomAt(2, x, y);
        }}
      />
      <canvas ref={over} aria-hidden="true" style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }} />
      <div className="map-ctl">
        <div className="zoom-btns">
          <button type="button" onClick={() => zoomAt(1.6, size.W / 2, size.H / 2)} aria-label={t("mv.zoomIn")}><Ico n="zin" /><span className="gl">+</span></button>
          <button type="button" onClick={() => zoomAt(1 / 1.6, size.W / 2, size.H / 2)} aria-label={t("mv.zoomOut")}><Ico n="zout" /><span className="gl">−</span></button>
          <button type="button" onClick={() => { view.current = null; schedule(); }} aria-label={t("mv.fit")}><Ico n="fit" /><span className="gl">⤢</span></button>
          {!pickMode && (
            <button type="button" onClick={toggleFull} aria-pressed={full} aria-label={t(full ? "mv.fullOff" : "mv.fullOn")} title={t(full ? "mv.fullOff" : "mv.fullOn")}>
              <Ico n="full" /><span className="gl">{full ? "⤡" : "⛶"}</span>
            </button>
          )}
        </div>
      </div>
      {full && (
        <div className="wv-totals" aria-live="polite">
          {run.parties
            .map((p, j) => ({ p, j }))
            .filter(({ j }) => run.totals[j] > 0)
            .sort((a, b) => run.totals[b.j] - run.totals[a.j])
            .slice(0, 6)
            .map(({ p, j }) => (
              <span key={p.id}>
                <i style={{ background: colorOf(p, th.dark) }} />
                <b>{p.short}</b> {fmt(run.totals[j])} <em>{pct(run.votes[j])}</em>
              </span>
            ))}
          <span className="wv-hint">{t("mv.fullHint")}</span>
        </div>
      )}
      {busy && <div className="map-note" role="status">{busy}</div>}
      {tip && (
        <div className="tip" style={{ left: Math.max(4, Math.min(tip.x + 14, size.W - 236)), top: tip.y + 16 > size.H - 120 ? Math.max(4, tip.y - 110) : tip.y + 16 }}>
          {tipBody(tip.id)}
        </div>
      )}
      <span hidden>{g.version}</span>
    </div>
  );
}

