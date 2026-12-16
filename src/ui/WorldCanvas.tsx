// 3.6: the flat and globe views of the election map. Every place is drawn in longitude and
// latitude (public/w/geo.json: the world places, the 50 states and the 3.5 places): flat as Mercator
// or on a globe that turns when dragged. Places on the map are coloured by their result;
// the rest of the land is grey. Clicking a place opens it (its page draws its districts).
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { geoArea, geoBounds, geoCentroid, geoGraticule10, geoMercator, geoOrthographic, geoPath, type GeoProjection } from "d3-geo";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { ENTITIES } from "../data/base.ts";
import { hasUS, regionOf, regionPlaces } from "../data/regions.ts";
import { expandedOwner } from "../engine/borders.ts";
import { placeName, t } from "../i18n/core.ts";
import { getAdmin, getPlan, getWorldGeo, useGeo, type WorldGeoFeature } from "../state/geostore.ts";
import { useApp } from "../state/store.ts";
import { toLonLat } from "./placeSpace.ts";
import { mesh } from "../engine/topojson.ts";
import { geoAlbersUsa } from "d3-geo";
import type { GeoData } from "../engine/geo.ts";

// ── an edited US map: the counties (in longitude and latitude) and the lines between edited states ──
const USA_PROJ = geoAlbersUsa().scale(1300).translate([487.5, 305]);
const usInv = (x: number, y: number) => USA_PROJ.invert!([x, y]) as [number, number] | null;
let countyCache: { geo: GeoData; feats: (Feature<Geometry> | null)[] } | null = null;
function countyFeatures(geo: GeoData): (Feature<Geometry> | null)[] {
  if (countyCache?.geo === geo) return countyCache.feats;
  const feats = geo.counties.map((c) => {
    const polys: number[][][][] = [];
    for (const poly of c.polys) {
      const ring = poly[0];
      const pts: number[][] = [];
      for (const [x, y] of ring as number[][]) {
        const ll = usInv(x, y);
        if (ll) pts.push(ll);
      }
      if (pts.length < 3) continue;
      pts.push(pts[0]);
      let r = pts;
      if (geoArea({ type: "Polygon", coordinates: [r] }) > 2 * Math.PI) r = pts.slice().reverse();
      polys.push([r]);
    }
    return polys.length ? ({ type: "Feature", properties: {}, geometry: { type: "MultiPolygon", coordinates: polys } } as Feature<Geometry>) : null;
  });
  countyCache = { geo, feats };
  return feats;
}
function editedLines(geo: GeoData, stateOf: readonly (string | null)[]): Feature<Geometry> {
  const topo = geo.topo as { objects: { counties: unknown } };
  const idx = new Map(geo.counties.map((c, i) => [c.fips, i]));
  const owner = (a: { id: string }) => stateOf[idx.get(a.id) ?? -1] ?? "";
  const m = mesh(topo, topo.objects.counties, (a: { id: string }, b: { id: string }) => a !== b && owner(a) !== owner(b)) as { coordinates: number[][][] };
  const lines = m.coordinates.map((l) => l.map(([x, y]) => usInv(x, y)).filter((p): p is [number, number] => !!p)).filter((l) => l.length > 1);
  return { type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: lines } };
}
import { useTheme } from "../state/prefs.ts";
import { select } from "../state/store.ts";
import { inkA } from "../theme/themes.ts";
import { RunCtx, sim } from "./context.ts";
import { geo as geoData } from "../state/geostore.ts";
import { entityFill } from "./GeoMap.tsx";
import { decodeId, encodeId } from "./mapdraw.ts";
import { colorOf, pct } from "./util.ts";
import { uiSound } from "./uiSound.ts";

export type WorldMode = "flat" | "globe";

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
      // fill the box a theme gives the map (some set its height), else a height from the width
      const H = Math.max(Math.round(Math.max(320, Math.min(window.innerHeight * 0.7, W * (mode === "globe" ? 0.78 : 0.56)))), el.clientHeight > 40 ? el.clientHeight - 2 : 0);
      setSize((s) => (s.W === W && s.H === H ? s : { W, H }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);

  // a new region or mode starts framed on the region's places
  const selFeat = !pickMode && !onPlace && selected ? feats.find((f) => f.properties?.abbr === selected) : undefined;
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

  // an edited map (or the UK template) moves land between places: each place is shown in the colour
  // of the place that holds most of it now, so merged and renamed states don't go grey
  const eff = useMemo(() => sim.effectiveBorders(settings), [settings, run]);
  const bmap = useMemo(() => sim.borderMapFor(settings), [settings, run]);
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

  const linesRef = useRef<{ key: unknown; f: Feature<Geometry> } | null>(null);
  const editedLinesCached = () => {
    if (linesRef.current?.key !== bmap) linesRef.current = { key: bmap, f: editedLines(geoData!, bmap!.stateOf) };
    return linesRef.current.f;
  };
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
    const sea = th.dark ? "#0f2a3d" : "#d8e9f3";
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
    // land that isn't on this map
    const grey = th.map.fadedTile;
    ctx.fillStyle = grey;
    for (const f of feats) {
      if (onMap(String(f.properties?.abbr))) continue;
      ctx.beginPath();
      path(f);
      ctx.fill();
    }
    // an edited US map: its counties by the state holding them, and the edited states' lines
    const usEdit = !pickMode && !fill && bmap && geoData && bmap.changed.size > 0 && [...bmap.changed].some((id) => !ENT.get(id) || ENT.get(id)!.kind !== "expanded");
    if (usEdit) {
      const cf = countyFeatures(geoData!);
      cf.forEach((f, ci) => {
        const own = bmap!.stateOf[ci];
        if (!f || !own) return;
        ctx.beginPath();
        path(f);
        const c = entityFill(byId.get(own), run.parties, th) as string;
        ctx.fillStyle = c;
        ctx.fill();
        // the same colour round each county closes the hairline seams between them
        ctx.strokeStyle = c;
        ctx.lineWidth = 0.6;
        ctx.stroke();
      });
    }
    // the places on it, by result
    for (const f of mine) {
      if (usEdit && STATE_IDS.has(String(f.properties?.abbr))) continue;
      const id = String(f.properties?.abbr);
      ctx.beginPath();
      path(f);
      const fill = fillOf(id);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.beginPath();
    for (const f of mine) if (!(usEdit && STATE_IDS.has(String(f.properties?.abbr)))) path(f);
    ctx.strokeStyle = th.map.gap;
    ctx.lineWidth = 0.6;
    ctx.stroke();
    if (usEdit) {
      ctx.beginPath();
      path(editedLinesCached());
      ctx.strokeStyle = th.map.gap;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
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
    if (tip) {
      const f = mine.find((x) => x.properties?.abbr === tip.id);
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
    mine.forEach((f, i) => {
      pctx.beginPath();
      pp(f);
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
    return i >= 0 && i < mine.length ? String(mine[i].properties?.abbr) : null;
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

  const tipBody = (id: string): ReactNode => {
    const e = byId.get(holderOf(id));
    const name = placeName(id, NAMES.get(id) ?? id);
    if (!e || pickMode) return <b>{name}</b>;
    const order = e.shares.map((v, j) => [v, j]).sort((a, b) => b[0] - a[0]).slice(0, 3);
    return (
      <>
        <b>{name}</b>
        {e.id !== id && <div className="tip-sub">{placeName(e.id, e.name)}</div>}
        {order.map(([v, j]) => (
          <div key={j} className="tip-row">
            <i style={{ background: colorOf(run.parties[j], th.dark) }} /> {run.parties[j].short} {pct(v, 1)}
            {e.seats[j] ? ` · ${e.seats[j]}` : ""}
          </div>
        ))}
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
        style={{ touchAction: "none", cursor: drag.current?.moved ? "grabbing" : tip ? "pointer" : "grab" }}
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

