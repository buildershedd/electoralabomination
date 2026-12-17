// 3.6: the flat and globe views of the election map. Every place is drawn in longitude and
// latitude (public/w/geo.json: the world places, the 50 states and the 3.5 places): flat as Mercator
// or on a globe that turns when dragged. Places on the map are coloured by their result;
// the rest of the land is grey. Clicking a place opens it (its page draws its districts).
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { geoArea, geoBounds, geoCentroid, geoGraticule10, geoMercator, geoOrthographic, geoPath, type GeoProjection } from "d3-geo";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { ENTITIES } from "../data/base.ts";
import { hasUS, regionOf, regionPlaces } from "../data/regions.ts";
import { expandedOwner, unitOwner, type BorderMap } from "../engine/borders.ts";
import { placeName, t } from "../i18n/core.ts";
import { getAdmin, getPlan, getShapePolys, getShapes, getUnits, getWorldGeo, useGeo, type WorldGeoFeature } from "../state/geostore.ts";
import { useApp } from "../state/store.ts";
import { toLonLat } from "./placeSpace.ts";
import { geoAlbersUsa } from "d3-geo";
import type { GeoData } from "../engine/geo.ts";

// ── an edited US map: each state's land in longitude and latitude, as the classic map draws it ──
// whole counties, and where precincts moved a county is split, the precincts each state holds
const USA_PROJ = geoAlbersUsa().scale(1300).translate([487.5, 305]);
const usInv = (x: number, y: number) => USA_PROJ.invert!([x, y]) as [number, number] | null;
/** A polygon in map units to longitude and latitude, wound for d3 (outside clockwise, holes the other way). */
function llPoly(poly: readonly (readonly number[])[][]): number[][][] | null {
  const out: number[][][] = [];
  for (let j = 0; j < poly.length; j++) {
    const pts: number[][] = [];
    for (const [x, y] of poly[j]) {
      const ll = usInv(x, y);
      if (ll) pts.push(ll);
    }
    if (pts.length < 3) {
      if (j === 0) return null;
      continue;
    }
    const [f, l] = [pts[0], pts[pts.length - 1]];
    if (f[0] !== l[0] || f[1] !== l[1]) pts.push(f);
    const big = geoArea({ type: "Polygon", coordinates: [pts] }) > 2 * Math.PI;
    if (j === 0 ? big : !big) pts.reverse();
    out.push(pts);
  }
  return out;
}
let countyCache: { geo: GeoData; polys: number[][][][][] } | null = null;
function countyPolys(geo: GeoData): number[][][][][] {
  if (countyCache?.geo === geo) return countyCache.polys;
  const polys = geo.counties.map((c) => c.polys.map((p) => llPoly(p as number[][][])).filter((p): p is number[][][] => !!p));
  countyCache = { geo, polys };
  return polys;
}
const precinctLL = new Map<string, Map<number, number[][][][]>>();
function precinctPolys(home: string, gi: number, all: readonly (readonly (readonly (readonly number[])[])[])[][]): number[][][][] {
  const m = precinctLL.get(home) ?? precinctLL.set(home, new Map()).get(home)!;
  const hit = m.get(gi);
  if (hit) return hit;
  const out = (all[gi] ?? []).map((p) => llPoly(p as number[][][])).filter((p): p is number[][][] => !!p);
  m.set(gi, out);
  return out;
}
interface HolderLand {
  /** the states on the map, and each one's land (one feature, so it fills without seams) */
  ids: string[];
  feats: Feature<Geometry>[];
  byId: Map<string, Feature<Geometry>>;
  /** some precincts' shapes are still loading (their counties go whole to the county's state) */
  pending: boolean;
}
function holderLand(geo: GeoData, bm: BorderMap): HolderLand {
  const cp = countyPolys(geo);
  const land = new Map<string, number[][][][]>();
  const add = (id: string, ps: number[][][][]) => {
    const l = land.get(id) ?? land.set(id, []).get(id)!;
    for (const p of ps) l.push(p);
  };
  const split = new Set<number>();
  let pending = false;
  for (const [home, moved] of bm.pmoves) {
    const u = getUnits(home);
    getShapes(home);
    const all = getShapePolys(home);
    if (!u || !all) {
      pending = true;
      continue;
    }
    const touched = new Set<number>();
    for (const k of moved.keys()) if (k < u.n) touched.add(u.county[k]);
    const unitsOf = new Map<number, number[]>();
    for (let k = 0; k < u.n; k++) if (touched.has(u.county[k])) (unitsOf.get(u.county[k]) ?? unitsOf.set(u.county[k], []).get(u.county[k])!).push(k);
    for (const [ci, ks] of unitsOf) {
      const owners = new Set(ks.map((k) => unitOwner(bm, home, k, ci) ?? ""));
      if (owners.size === 1 && owners.has(bm.stateOf[ci] ?? "")) continue;
      split.add(ci);
      for (const k of ks) {
        const own = unitOwner(bm, home, k, ci);
        if (own && u.geom[k] >= 0) add(own, precinctPolys(home, u.geom[k], all));
      }
    }
  }
  bm.stateOf.forEach((own, ci) => {
    if (own && !split.has(ci)) add(own, cp[ci]);
  });
  const ids = [...land.keys()];
  const feats = ids.map((id) => ({ type: "Feature", properties: { abbr: id }, geometry: { type: "MultiPolygon", coordinates: land.get(id)! } }) as Feature<Geometry>);
  return { ids, feats, byId: new Map(ids.map((id, i) => [id, feats[i]])), pending };
}
import { usePrefs, useTheme } from "../state/prefs.ts";
import { decadeOf } from "../data/decades.ts";
import { statusOf } from "../data/expandedDecades.ts";
import { ResultTable } from "./ResultTable.tsx";
import type { Key } from "../i18n/core.ts";
import { select } from "../state/store.ts";
import { inkA, seaColor } from "../theme/themes.ts";
import { RunCtx, sim } from "./context.ts";
import { geo as geoData } from "../state/geostore.ts";
import { entityFill } from "./GeoMap.tsx";
import { decodeId, encodeId } from "./mapdraw.ts";
import { colorOf, fmt, pct } from "./util.ts";
import { uiSound } from "./uiSound.ts";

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

/** A CSS colour as a pixel word for ImageData (little-endian RGBA). */
const words = new Map<string, number>();
function rgbaWord(css: string): number {
  const hit = words.get(css);
  if (hit !== undefined) return hit;
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const x = c.getContext("2d", { willReadFrequently: true });
  let v = 0xff000000;
  if (x) {
    x.fillStyle = css;
    x.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = x.getImageData(0, 0, 1, 1).data;
    v = ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
  }
  words.set(css, v);
  return v;
}

const STATE_IDS = new Set(ENTITIES.filter((e) => e.kind === "state" || e.kind === "district").map((e) => e.id));
const NAMES = new Map(ENTITIES.map((e) => [e.id, e.name]));
const ENT = new Map(ENTITIES.map((e) => [e.id, e]));

/** Rings wound the way d3 wants them (clockwise outside): a ring the wrong way round would fill the whole sphere. */
function rewind(f: WorldGeoFeature): Feature<Geometry> {
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  const fixed = polys.map((poly) => {
    const g = { type: "Polygon" as const, coordinates: poly };
    return geoArea(g) > 2 * Math.PI ? poly.map((r) => r.slice().reverse()) : poly;
  });
  const geometry: Geometry = fixed.length === 1 ? { type: "Polygon", coordinates: fixed[0] } : { type: "MultiPolygon", coordinates: fixed };
  return { type: "Feature", properties: { abbr: f.properties.abbr }, geometry };
}
let cache: { src: WorldGeoFeature[]; feats: Feature<Geometry>[] } | null = null;
function features(src: WorldGeoFeature[]): Feature<Geometry>[] {
  if (cache?.src !== src) cache = { src, feats: src.map(rewind) };
  return cache.feats;
}

const GRAT = geoGraticule10();
const SPHERE = { type: "Sphere" } as const;

/** Picking places for a map of one's own (the main menu): chosen places are filled, a click toggles one. */
export interface WorldPick {
  chosen: ReadonlySet<string>;
  toggle: (id: string, whole: boolean) => void;
}

export default function WorldCanvas({ mode, pickMode, onPlace, fill }: { mode: WorldMode; pickMode?: WorldPick; onPlace?: (id: string, whole: boolean) => void; fill?: (id: string) => string | null }) {
  const { run, settings } = useContext(RunCtx);
  const th = useTheme();
  const g = useGeo();
  const selected = useApp((a) => a.selected);
  const src = getWorldGeo();
  const region = regionOf(settings);
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const pick = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ W: 800, H: 500 });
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
      const W = el.clientWidth || 800;
      // fill the box a theme gives the map (some set its height), else a height from the width; the
      // canvas lies over the box, so its own size never feeds back into the box's
      const base = Math.round(Math.max(320, Math.min(window.innerHeight * 0.7, W * (mode === "globe" ? 0.78 : 0.56))));
      el.style.minHeight = `${base}px`;
      const H = Math.max(base, el.clientHeight);
      setSize((s) => (s.W === W && s.H === H ? s : { W, H }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);

  // an edited map (or the UK template) moves land between places: each place is shown in the colour
  // of the place that holds most of it now, so merged and renamed states don't go grey
  const eff = useMemo(() => sim.effectiveBorders(settings), [settings, run]);
  const bmap = useMemo(() => sim.borderMapFor(settings), [settings, run]);
  // an edited US map: the states' land as the classic map draws it (counties, and precincts where
  // they moved), each state filled once; the lines between them are found on the drawn map
  const usEdit = !pickMode && !fill && !!bmap && !!geoData && bmap.changed.size > 0 && [...bmap.changed].some((id) => !ENT.get(id) || ENT.get(id)!.kind !== "expanded");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const land = useMemo(() => (usEdit ? holderLand(geoData!, bmap!) : null), [usEdit, bmap, g.version]);
  const otherLand = usePrefs().otherLand !== false || !!pickMode || !!onPlace;
  // what the pointer can find: the places on the map (the edited US as its states)
  const pickItems = useMemo(() => {
    const out = mine.filter((f) => !(land && STATE_IDS.has(String(f.properties?.abbr)))).map((f) => ({ id: String(f.properties?.abbr), f }));
    if (land) land.ids.forEach((id, i) => out.push({ id, f: land.feats[i] }));
    return out;
  }, [mine, land]);

  // a new region or mode starts framed on the region's places
  const selFeat = !pickMode && !onPlace && selected ? (land?.byId.get(selected) ?? feats.find((f) => f.properties?.abbr === selected)) : undefined;
  const fitKey = pickMode ? `pick|${mode}|${feats.length}` : `${region}|${mode}|${mine.length}|${selFeat ? selected : ""}`;
  const lastFit = useRef("");
  if (lastFit.current !== fitKey && mine.length) {
    lastFit.current = fitKey;
    view.current = null;
  }

  /** the projection for the current view (made once per draw) */
  const projection = (): GeoProjection => {
    const { W, H } = size;
    // frame the region's main body: an overseas place far from the rest (French Guiana for the EU)
    // is still drawn but not framed; and a small map is framed no closer than about 12° across
    let core = selFeat ? [selFeat] : mine.length ? mine : feats;
    if (core.length > 3) {
      const cs = core.map((f) => geoCentroid(f));
      const mx = [...cs].map((c) => c[0]).sort((a, b) => a - b)[cs.length >> 1];
      const my = [...cs].map((c) => c[1]).sort((a, b) => a - b)[cs.length >> 1];
      const near = core.filter((_, i) => Math.hypot(cs[i][0] - mx, cs[i][1] - my) < 45);
      if (near.length >= core.length * 0.6) core = near;
    }
    const [[bx0, by0], [bx1, by1]] = geoBounds({ type: "FeatureCollection", features: core });
    const minSpan = selFeat ? 1.5 : 12;
    const pad = (a: number, b: number) => (b - a < minSpan ? [(a + b) / 2 - minSpan / 2, (a + b) / 2 + minSpan / 2] : [a, b]);
    const [px0, px1] = bx1 >= bx0 ? pad(bx0, bx1) : [bx0, bx1];
    const [py0, py1] = pad(by0, by1);
    const frame: Feature<Geometry> = { type: "Feature", properties: {}, geometry: { type: "MultiPoint", coordinates: [[px0, py0], [px1, py1]] } };
    const fc: FeatureCollection = { type: "FeatureCollection", features: [...core, frame] };
    if (mode === "globe") {
      if (!view.current) {
        const c = selFeat ? geoCentroid(selFeat) : mine.length ? geoCentroid(fc) : [0, 20];
        const [[x0, y0], [x1, y1]] = geoBounds(fc);
        const span = Math.max(x1 >= x0 ? x1 - x0 : x1 + 360 - x0, (y1 - y0) * 1.6, selFeat ? 6 : 0);
        view.current = { k: Math.max(1, Math.min(8, 140 / Math.max(span, 1))), rot: [-c[0], -c[1]], dx: 0, dy: 0 };
      }
      const v = view.current;
      return geoOrthographic().rotate([v.rot[0], v.rot[1]]).translate([W / 2, H / 2]).scale((Math.min(W, H) / 2 - 8) * v.k).clipAngle(90);
    }
    const p = geoMercator();
    if (!view.current) {
      p.fitExtent([[12, 12], [W - 12, H - 12]], fc);
      view.current = { k: p.scale(), rot: [0, 0], dx: p.translate()[0], dy: p.translate()[1] };
    }
    const v = view.current;
    return p.scale(v.k).translate([v.dx, v.dy]);
  };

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

  const fillOf = (id: string): string | CanvasPattern => {
    if (pickMode) return pickMode.chosen.has(id) ? th.c.focus : th.map.fadedTile;
    if (fill) return fill(id) ?? th.map.fadedTile;
    const holder = holderOf(id);
    const f = entityFill(holder ? byId.get(holder) : undefined, run.parties, th);
    return f as string | CanvasPattern;
  };

  // ── the open place's counties and precincts, in longitude and latitude ──
  const ringFeat = (ring: number[][], xf: (x: number, y: number) => [number, number] | null): Feature<Geometry> | null => {
    const pts: number[][] = [];
    for (const [x, y] of ring) {
      const ll = xf(x, y);
      if (ll) pts.push(ll);
    }
    if (pts.length < 3) return null;
    pts.push(pts[0]);
    let poly = [pts];
    if (geoArea({ type: "Polygon", coordinates: poly }) > 2 * Math.PI) poly = [pts.slice().reverse()];
    return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: poly } };
  };
  const flatRings = (rings: number[][]) => rings.map((r) => { const o: number[][] = []; for (let i = 0; i + 1 < r.length; i += 2) o.push([r[i] / 10, r[i + 1] / 10]); return o; });
  const detail = useMemo(() => {
    if (!selected || pickMode || onPlace) return null;
    const xf = toLonLat(selected);
    if (!xf) return null;
    const e = byId.get(selected);
    const plan = e?.planKey ? (getPlan(e.planKey) ?? sim.planByKey(e.planKey)?.plan) : undefined;
    const colorFor = (u: number | undefined): string | null => {
      if (!plan || !e || u === undefined || u >= plan.district.length) return null;
      const w = e.districts?.[plan.district[u]]?.winner ?? -1;
      return w >= 0 ? colorOf(run.parties[w], th.dark) : null;
    };
    const base = fillOf(selected) as string;
    const cells: { f: Feature<Geometry>; fill: string }[] = [];
    const lines: Feature<Geometry>[] = [];
    const ent = ENT.get(selected);
    if (ent?.kind === "state" && ent.fips && geoData) {
      // the 50 states: counties, each in the colour of the district holding most of its people
      const units = plan ? sim.unitsFor(selected, settings)?.units : undefined;
      const byCounty = new Map<number, number[]>();
      if (units && plan) for (let k = 0; k < units.n; k++) {
        const ci = units.county[k];
        const v = byCounty.get(ci) ?? byCounty.set(ci, new Array(plan.n).fill(0)).get(ci)!;
        v[plan.district[k]] += units.pop[k];
      }
      for (const ci of geoData.byState.get(ent.fips) ?? []) {
        const c = geoData.counties[ci];
        const v = byCounty.get(ci);
        const d = v ? v.indexOf(Math.max(...v)) : -1;
        const w = d >= 0 ? (e?.districts?.[d]?.winner ?? -1) : -1;
        const fill = w >= 0 ? colorOf(run.parties[w], th.dark) : base;
        for (const poly of c.polys) for (const ring of poly.slice(0, 1)) {
          const f = ringFeat(ring as number[][], xf);
          if (f) {
            cells.push({ f, fill });
            lines.push(f);
          }
        }
      }
      return { cells, lines };
    }
    const adm = getAdmin(selected);
    if (!adm) return null;
    for (const pr of adm.precincts) {
      const fill = colorFor(pr.units[0]) ?? base;
      for (const ring of flatRings(pr.rings)) {
        const f = ringFeat(ring, xf);
        if (f) cells.push({ f, fill });
      }
    }
    for (const c of adm.counties) for (const ring of flatRings(c.rings)) {
      const f = ringFeat(ring, xf);
      if (f) lines.push(f);
    }
    return { cells, lines };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, run, g.version, th, eff]);

  // ── the lines between an edited map's states: its states are drawn, each in its own colour, on a
  // canvas of their own, and a line goes wherever two neighbouring pixels belong to different states
  // (so the lines follow precincts where precincts moved, as on the classic map) ──
  const raster = useRef<{ key: string; land: HolderLand; ids: Int32Array; w: number; h: number } | null>(null);
  const layer = useRef<{ cv: HTMLCanvasElement | null; img: ImageData | null }>({ cv: null, img: null });
  const holderLines = (ctx: CanvasRenderingContext2D, proj: GeoProjection, dpr: number, hover: string | null) => {
    if (!land || !view.current) return;
    const w = Math.round(size.W * dpr);
    const h = Math.round(size.H * dpr);
    const v = view.current;
    const key = `${w}x${h}|${mode}|${v.k}|${v.rot.join()}|${v.dx}|${v.dy}`;
    let r = raster.current;
    if (!r || r.key !== key || r.land !== land) {
      const oc = document.createElement("canvas");
      oc.width = w;
      oc.height = h;
      const o = oc.getContext("2d", { willReadFrequently: true });
      if (!o) return;
      o.setTransform(dpr, 0, 0, dpr, 0, 0);
      const op = geoPath(proj, o);
      // each state is drawn a little fat (filled, then edged in its own colour), so a pixel on the line
      // between two states is covered by one of them, not left half-empty by the smoothing
      o.lineWidth = 1.5 / dpr;
      o.lineJoin = "round";
      land.feats.forEach((f, i) => {
        o.beginPath();
        op(f);
        o.fillStyle = o.strokeStyle = rasterColor(i);
        o.fill();
        o.stroke();
      });
      const d = o.getImageData(0, 0, w, h).data;
      const ids = new Int32Array(w * h);
      // -1: no state here; -2: a blend of two states' colours (a pixel on the line between them)
      for (let p = 0, q = 0; p < ids.length; p++, q += 4) {
        if (d[q + 3] !== 255) {
          ids[p] = -1;
          continue;
        }
        const r0 = LEVEL[d[q]], g0 = LEVEL[d[q + 1]], b0 = LEVEL[d[q + 2]];
        ids[p] = r0 < 0 || g0 < 0 || b0 < 0 ? -2 : r0 + 7 * g0 + 49 * b0;
      }
      r = raster.current = { key, land, ids, w, h };
    }
    const L = layer.current;
    L.cv ??= document.createElement("canvas");
    if (L.cv.width !== w || L.cv.height !== h || !L.img) {
      L.cv.width = w;
      L.cv.height = h;
      L.img = new ImageData(w, h);
    }
    const px = new Uint32Array(L.img.data.buffer);
    px.fill(0);
    const gap = rgbaWord(th.map.gap);
    const ids = r.ids;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const p = row + x;
        const a = ids[p];
        if (a === -1) continue;
        if (x + 1 < w) {
          const b = ids[p + 1];
          if (b !== -1 && b !== a) px[p] = px[p + 1] = gap;
        }
        if (y + 1 < h) {
          const b = ids[p + w];
          if (b !== -1 && b !== a) px[p] = px[p + w] = gap;
        }
      }
    }
    // the hovered state: its outline in ink, two pixels wide
    const hi = hover ? land.ids.indexOf(hover) : -1;
    if (hi >= 0) {
      // the state's own pixels: a blend along another line can read as this state by chance, but it
      // makes a line one pixel thin, and a pixel of the state has more of the state round it
      const own = new Uint8Array(w * h);
      for (let y = 1; y < h - 1; y++) {
        const row = y * w;
        for (let x = 1; x < w - 1; x++) {
          const p = row + x;
          if (ids[p] !== hi) continue;
          let n = 0;
          for (let dy = -w; dy <= w; dy += w) for (let dx = -1; dx <= 1; dx++) if (ids[p + dy + dx] === hi) n++;
          if (n >= 4) own[p] = 1;
        }
      }
      const ink = rgbaWord(th.c.ink);
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const p = row + x;
          const a = own[p];
          if (x + 1 < w && a !== own[p + 1]) px[p] = px[p + 1] = ink;
          if (y + 1 < h && a !== own[p + w]) px[p] = px[p + w] = ink;
        }
      }
    }
    const lc = L.cv.getContext("2d");
    if (!lc) return;
    lc.putImageData(L.img, 0, 0);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(L.cv, 0, 0);
    ctx.restore();
  };

  const draw = () => {
    frame.current = 0;
    const c = cv.current;
    if (!c) return;
    const { W, H } = size;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
      c.style.width = `${W}px`;
      c.style.height = `${H}px`;
    }
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const proj = projection();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const path = geoPath(proj, ctx);
    const sea = seaColor(th);
    // the sea, the graticule
    ctx.beginPath();
    path(SPHERE);
    ctx.fillStyle = sea;
    ctx.fill();
    ctx.beginPath();
    path(GRAT);
    ctx.strokeStyle = th.dark ? "rgba(255,255,255,0.07)" : "rgba(0,40,80,0.08)";
    ctx.lineWidth = 0.6;
    ctx.stroke();
    // land that isn't on this map (unless it's switched off)
    if (otherLand) {
      ctx.fillStyle = th.map.fadedTile;
      for (const f of feats) {
        if (onMap(String(f.properties?.abbr))) continue;
        ctx.beginPath();
        path(f);
        ctx.fill();
      }
    }
    // an edited US map: each state's land, filled once
    if (land)
      land.ids.forEach((id, i) => {
        ctx.beginPath();
        path(land.feats[i]);
        ctx.fillStyle = entityFill(byId.get(id), run.parties, th) as string;
        ctx.fill();
      });
    // the places on it, by result
    for (const f of mine) {
      if (land && STATE_IDS.has(String(f.properties?.abbr))) continue;
      const id = String(f.properties?.abbr);
      ctx.beginPath();
      path(f);
      const fill = fillOf(id);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.beginPath();
    for (const f of mine) if (!(land && STATE_IDS.has(String(f.properties?.abbr)))) path(f);
    ctx.strokeStyle = th.map.gap;
    ctx.lineWidth = 0.6;
    ctx.stroke();
    // the edited states' lines (and the hovered one's outline), found where the colours meet
    const hoverHolder = tip && land?.byId.has(tip.id) ? tip.id : null;
    if (land && !drag.current?.moved) holderLines(ctx, proj, dpr, hoverHolder);
    // the open place's precincts (coloured by their district's winner) and its county lines
    if (detail) {
      for (const d of detail.cells) {
        ctx.beginPath();
        path(d.f);
        ctx.fillStyle = d.fill;
        ctx.fill();
      }
      ctx.beginPath();
      for (const d of detail.cells) path(d.f);
      ctx.strokeStyle = th.map.gap;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 0.25;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.stroke();
      ctx.beginPath();
      for (const f of detail.lines) path(f);
      ctx.strokeStyle = inkA(th, 0.35);
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
    if (tip && !hoverHolder) {
      const f = pickItems.find((x) => x.id === tip.id)?.f;
      if (f) {
        ctx.beginPath();
        path(f);
        ctx.strokeStyle = th.c.ink;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    if (mode === "globe") {
      ctx.beginPath();
      path(SPHERE);
      ctx.strokeStyle = inkA(th, 0.35);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // the picking canvas: each place in its own colour
    let pc = pick.current;
    if (!pc) pc = pick.current = document.createElement("canvas");
    if (pc.width !== W || pc.height !== H) {
      pc.width = W;
      pc.height = H;
    }
    const pctx = pc.getContext("2d", { willReadFrequently: true });
    if (!pctx) return;
    pctx.setTransform(1, 0, 0, 1, 0, 0);
    pctx.clearRect(0, 0, W, H);
    pctx.imageSmoothingEnabled = false;
    const pp = geoPath(proj, pctx);
    pickItems.forEach((it, i) => {
      pctx.beginPath();
      pp(it.f);
      pctx.fillStyle = encodeId(i);
      pctx.fill();
    });
  };
  const schedule = () => {
    if (!frame.current) frame.current = requestAnimationFrame(draw);
  };
  useEffect(() => {
    schedule();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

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
  const onDown = (e: RPointerEvent) => {
    if (!view.current) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, moved: false, rot: [...view.current.rot] as [number, number], dx: view.current.dx, dy: view.current.dy };
  };
  const onMove = (e: RPointerEvent) => {
    const d = drag.current;
    const v = view.current;
    if (d && v) {
      const mx = e.clientX - d.x;
      const my = e.clientY - d.y;
      if (Math.abs(mx) + Math.abs(my) > 3) d.moved = true;
      if (d.moved) {
        if (mode === "globe") {
          const k = 90 / ((Math.min(size.W, size.H) / 2) * v.k);
          v.rot = [d.rot[0] + mx * k, Math.max(-85, Math.min(85, d.rot[1] - my * k))];
        } else {
          v.dx = d.dx + mx;
          v.dy = d.dy + my;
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
    const d = drag.current;
    drag.current = null;
    // the edited states' lines are left out while the map moves
    if (d?.moved) schedule();
    if (d && !d.moved) {
      const [x, y] = local(e);
      const id = idAt(x, y);
      if (id) {
        uiSound("click");
        if (pickMode) pickMode.toggle(id, e.shiftKey || e.altKey);
        else if (onPlace) onPlace(id, e.shiftKey || e.altKey);
        else select(id);
      }
    }
  };
  const zoomAt = (f: number, x: number, y: number) => {
    const v = view.current;
    if (!v) return;
    if (mode === "globe") v.k = Math.max(0.6, Math.min(60, v.k * f));
    else {
      const k = Math.max(20, Math.min(400000, v.k * f));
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
      zoomAt(Math.exp(-e.deltaY * 0.0015), x, y);
    };
    c.addEventListener("wheel", wheel, { passive: false });
    return () => c.removeEventListener("wheel", wheel);
  });

  // the tooltip says what the classic map's does: the seats or electoral votes and who won them
  const tipBody = (id: string): ReactNode => {
    const e = byId.get(holderOf(id));
    const name = placeName(id, NAMES.get(id) ?? id);
    if (!e || pickMode) return <b>{name}</b>;
    const total = t(settings.chamber === "president" ? "n.ev" : "n.seats", { n: e.total });
    if (th.id === "ddhq")
      return (
        <div className="dtip">
          <b className="dtip-head">{e.id === id ? name : placeName(e.id, e.name)} · {total}</b>
          <ResultTable shares={e.shares} seats={e.seats} votes={e.counted} parties={run.parties} settings={settings} winner={e.plurality} />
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

  return (
    <div className="mapview worldview" ref={box} dir="ltr">
      <canvas
        ref={cv}
        role="img"
        aria-label={t(mode === "globe" ? "view.globeAria" : "view.flatAria")}
        className="pick"
        style={{ position: "absolute", left: 0, top: 0, touchAction: "none", cursor: drag.current?.moved ? "grabbing" : tip ? "pointer" : "grab" }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => (drag.current = null)}
        onPointerLeave={() => setTip(null)}
        onDoubleClick={(e) => {
          const [x, y] = local(e as unknown as RPointerEvent);
          zoomAt(2, x, y);
        }}
      />
      <div className="map-ctl">
        <div className="zoom-btns">
          <button type="button" onClick={() => zoomAt(1.6, size.W / 2, size.H / 2)} aria-label={t("mv.zoomIn")}>+</button>
          <button type="button" onClick={() => zoomAt(1 / 1.6, size.W / 2, size.H / 2)} aria-label={t("mv.zoomOut")}>−</button>
          <button type="button" onClick={() => { view.current = null; schedule(); }} aria-label={t("mv.fit")}>⤢</button>
        </div>
      </div>
      {!src && <div className="map-note">{t("view.loading")}</div>}
      {tip && (
        <div className="tip" style={{ left: Math.max(4, Math.min(tip.x + 14, size.W - 236)), top: tip.y + 16 > size.H - 120 ? Math.max(4, tip.y - 110) : tip.y + 16 }}>
          {tipBody(tip.id)}
        </div>
      )}
      <span hidden>{g.version}</span>
    </div>
  );
}

