// The election map: a globe you can spin, or the same land laid flat.
// Land is real longitude and latitude. A line is drawn only where two different
// states meet. The coast is just where the land meets the water.
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { geoContains, geoGraticule, geoPath, type GeoProjection } from "d3-geo";
import type { Feature, FeatureCollection } from "geojson";
import countriesTopo from "../data/countries110m.json";
import expandedGeo from "../data/expandedGeo.json";
import statesJson from "us-atlas/states-10m.json";
import { ENTITIES } from "../data/base.ts";
import { expandedOwner, unitOwner } from "../engine/borders.ts";
import type { RunResult, Settings } from "../engine/types.ts";
import type { Theme } from "../theme/themes.ts";
import { withTickets } from "../engine/tickets.ts";
import { unitDistricts } from "../engine/redistrict.ts";
import { t } from "../i18n/core.ts";
import { featureName } from "../i18n/gazetteer.ts";
import { useTheme } from "../state/prefs.ts";
import { select, useApp } from "../state/store.ts";
import { setUi, useUi } from "../state/hover.ts";
import { geo as geoLive, getAdmin, getMapRef, getPlan, getShapePolys, getShapes, getUnits, useGeo } from "../state/geostore.ts";
import { RunCtx, sim } from "./context.ts";
import { allCountyResults, entityFill, marginShade, rollShares } from "./GeoMap.tsx";
import { fadeColor } from "../theme/themes.ts";
import { uiSound } from "./uiSound.ts";
import { buildSphereLand, type SphereEdge, type SphereLand, type SpherePlace } from "./sphereLand.ts";
import { cityTier, roadStrokes } from "./maproads.ts";
import { useMapRef } from "./mapref.tsx";
import {
  HOME,
  borderKey,
  countyAtLl,
  countyFeatures,
  drawEdge,
  fitView,
  globeRadius,
  mapPolysFeature,
  mapToLl,
  ownerBorders,
  placeToLl,
  projectionFor,
  pxPerUnit,
  tenthsFeature,
  clamp,
  type LandRole,
  type Mode,
  type View,
} from "./sphereLocate.ts";
import type { Layer } from "./GeoMap.tsx";

const LAND: SphereLand = buildSphereLand(statesJson, expandedGeo, countriesTopo);
const GRATICULE = geoGraticule().step([15, 15])();
const PLACE = new Map(LAND.places.map((p) => [p.id, p]));
const FIPS_TO_ID = new Map(ENTITIES.filter((e) => e.fips).map((e) => [e.fips!, e.id]));

function oceanOf(dark: boolean) {
  return dark
    ? { hi: "#1a5278", mid: "#0c334d", lo: "#061018" }
    : { hi: "#d7eef8", mid: "#5aa0c8", lo: "#1d5680" };
}

export default function SphereMap({ layer = "states" }: { layer?: Layer }) {
  const { run, settings } = useContext(RunCtx);
  const th = useTheme();
  const g = useGeo();
  const refs = useMapRef();
  const selected = useApp((s) => s.selected);
  const viewUi = useUi((u) => u.view);
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ ...HOME });
  const [mode, setMode] = useState<Mode>("globe");
  const [size, setSize] = useState({ W: 800, H: 520 });
  const [tip, setTip] = useState<{ id: string; x: number; y: number } | null>(null);
  const drag = useRef<{ x: number; y: number; lon: number; lat: number; moved: boolean; id: number } | null>(null);
  const drawRef = useRef<() => void>(() => {});
  const hitRef = useRef<(x: number, y: number) => string | null>(() => null);
  const flyRef = useRef(0);

  const byId = useMemo(() => new Map(run.entities.map((e) => [e.id, e])), [run]);
  const borders = settings.borders;
  const expanded = !!settings.expanded;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const W = el.clientWidth || 800;
      const maxH = Math.max(340, Math.min(window.innerHeight * 0.72, 820));
      const H = Math.round(Math.min(maxH, Math.max(340, W * 0.62)));
      setSize((s) => (s.W === W && s.H === H ? s : { W, H }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  drawRef.current = () => {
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
    const v = view.current;
    const proj = projectionFor(v, W, H);
    const path = geoPath(proj, ctx);
    const ocean = oceanOf(th.dark);
    const holderOf = (id: string) => (borders ? expandedOwner(borders, id, "*") : id);
    const sea = !!borders?.sea;
    const editCounties = !!borders && (Object.keys(borders.moves).length > 0 || Object.keys(borders.pmoves ?? {}).length > 0);
    const bm = borders ? sim.borderMapFor(settings) : null;
    const paintUS = !!geoLive && (editCounties || (!selected && (layer === "counties" || layer === "districts")));
    const stateOf = paintUS && geoLive ? (bm?.stateOf ?? geoLive.counties.map((c) => FIPS_TO_ID.get(c.state) ?? null)) : null;
    const splitPlace = (id: string) => {
      if (!expanded || !borders?.xmoves) return false;
      const ad = getAdmin(id);
      if (!ad?.counties.length) return false;
      return Object.keys(borders.xmoves).some((k) => k.startsWith(`${id}:`) && !k.endsWith(":*"));
    };
    const roleOf = (p: SpherePlace): LandRole => {
      if (splitPlace(p.id)) return "water";
      if (p.kind === "us" && paintUS) return "water";
      if (p.kind === "exp" && !expanded) return sea ? "water" : "quiet";
      if (!holderOf(p.id)) return sea ? "water" : "quiet";
      return "paint";
    };
    const keyOf = (id: string) => {
      const p = PLACE.get(id);
      if (!p) return id;
      const role = roleOf(p);
      if (role === "quiet") return borderKey("quiet", LAND.placeCountry.get(id) ?? id);
      return borderKey(role, holderOf(id));
    };

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    let globeR = 0;
    if (v.mode === "globe") {
      globeR = globeRadius(v, W, H);
      const g = ctx.createRadialGradient(W / 2 - globeR * 0.32, H / 2 - globeR * 0.36, globeR * 0.15, W / 2, H / 2, globeR);
      g.addColorStop(0, ocean.hi);
      g.addColorStop(0.55, ocean.mid);
      g.addColorStop(1, ocean.lo);
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, globeR, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, globeR + 0.5, 0, Math.PI * 2);
      ctx.clip();
    }

    if (v.mode === "globe") {
      ctx.beginPath();
      path(GRATICULE);
      ctx.strokeStyle = th.dark ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.35)";
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }

    // the rest of the world, one colour. A country the election draws itself is left out.
    if (!sea) {
      ctx.fillStyle = th.c.tile;
      for (const country of LAND.countries) {
        if (LAND.covered.has(String(country.id ?? ""))) continue;
        ctx.beginPath();
        path(country);
        ctx.fill("evenodd");
      }
    }

    const colorFor = (holder: string): string | CanvasPattern => {
      const raw = entityFill(holder ? byId.get(holder) : undefined, run.parties, th);
      const fill = typeof raw === "function" ? raw(ctx) || th.c.tie : raw;
      if (typeof fill !== "string") return selected && holder !== selected ? th.map.fadedTile : fill;
      if (selected && holder !== selected) return fadeColor(fill, th);
      return fill;
    };
    const paintFeat = (feature: Feature, fill: string | CanvasPattern) => {
      ctx.beginPath();
      path(feature);
      ctx.fillStyle = fill;
      ctx.fill("evenodd");
      if (typeof fill === "string") {
        ctx.strokeStyle = fill;
        ctx.lineWidth = 1.15;
        ctx.stroke();
      }
    };
    // quiet countries first, then the election, so a sloppy outline cannot cover a state
    for (const kind of ["exp", "us"] as const) {
      for (const p of LAND.places) {
        if (p.kind !== kind) continue;
        const role = roleOf(p);
        if (role === "water") continue;
        paintFeat(p.feature, role === "quiet" ? th.c.tile : colorFor(holderOf(p.id)));
      }
    }
    if (expanded && borders) {
      for (const p of LAND.places) {
        if (!splitPlace(p.id)) continue;
        const ad = getAdmin(p.id);
        if (!ad) continue;
        const prec = Object.keys(borders.xmoves ?? {}).some((k) => k.startsWith(`${p.id}:`) && k.includes("."));
        ad.counties.forEach((c, i) => {
          if (prec) return;
          const id = expandedOwner(borders, p.id, i);
          if (sea && !id) return;
          const feat = tenthsFeature(p.id, c.rings, `${p.id}:c${i}`);
          if (feat) paintFeat(feat, id ? colorFor(id) : th.c.tile);
        });
        if (prec) {
          ad.precincts.forEach((pr, pi) => {
            const id = expandedOwner(borders, p.id, pr.county, pi);
            if (sea && !id) return;
            const feat = tenthsFeature(p.id, pr.rings, `${p.id}:p${pi}`);
            if (feat) paintFeat(feat, id ? colorFor(id) : th.c.tile);
          });
        }
      }
    }
    if (paintUS && geoLive && stateOf) drawUsLand(ctx, path, geoLive, stateOf, bm?.key ?? "base", sea, layer, run, settings, th, selected, colorFor);
    if (selected && geoLive && layer === "states") drawOpenDetail(ctx, path, selected, viewUi, geoLive, run, settings, th, colorFor);

    const width = th.map.look?.border ?? 1.15;
    const usPainted = paintUS;
    strokeBorders(ctx, proj, LAND.edges, (id) => {
      const p = PLACE.get(id);
      if (usPainted && p?.kind === "us") return "";
      return keyOf(id);
    }, th.map.gap, width);
    if (!sea) strokeBorders(ctx, proj, LAND.nationEdges, (id) => id, th.map.gap, width);
    if (paintUS && geoLive && stateOf) {
      ctx.beginPath();
      ctx.strokeStyle = th.map.gap;
      ctx.lineWidth = width;
      for (const line of ownerBorders(geoLive, stateOf, bm?.key ?? "base", sea)) strokeLine(ctx, proj, line);
      ctx.stroke();
    }
    drawReference(ctx, proj, pxPerUnit(proj), refs, expanded, sea, holderOf, th.c.ink, th.map.halo, th.dark);

    if (v.mode === "globe") {
      ctx.restore();
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, globeR, 0, Math.PI * 2);
      ctx.strokeStyle = th.dark ? "rgba(255,255,255,0.28)" : "rgba(8,40,64,0.45)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  };

  hitRef.current = (x, y) => {
    const proj = projectionFor(view.current, size.W, size.H);
    const ll = proj.invert?.([x, y]);
    if (!ll || !Number.isFinite(ll[0]) || !Number.isFinite(ll[1])) return null;
    const holderOf = (id: string) => (borders ? expandedOwner(borders, id, "*") : id);
    const pt: [number, number] = [ll[0], ll[1]];
    if (geoLive && (Object.keys(borders?.moves ?? {}).length > 0 || Object.keys(borders?.pmoves ?? {}).length > 0 || (!selected && layer !== "states"))) {
      const ci = countyAtLl(geoLive, pt);
      if (ci !== null) {
        const owned = borders ? sim.borderMapFor(settings) : null;
        const id = owned ? owned.stateOf[ci] : (FIPS_TO_ID.get(geoLive.counties[ci].state) ?? null);
        if (id) return id;
        if (borders?.sea) return null;
      }
    }
    for (let i = LAND.places.length - 1; i >= 0; i--) {
      const p = LAND.places[i];
      if (p.kind === "exp" && !expanded) continue;
      const h = holderOf(p.id);
      if (!h) continue;
      if (geoContains(p.feature, pt)) return h;
    }
    return null;
  };

  useLayoutEffect(() => {
    drawRef.current();
  }, [size, mode, th, run, settings, expanded, borders, byId, layer, viewUi, refs, g.version]);

  useEffect(() => {
    const el = cv.current;
    if (!el) return;
    const zoomAt = (factor: number) => {
      view.current.k = clamp(view.current.k * factor, 0.55, 80);
      drawRef.current();
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(Math.exp(-e.deltaY * 0.0012));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const focusOf = (id: string): Feature | FeatureCollection | null => {
    const features: Feature[] = [];
    for (const p of LAND.places) {
      if (p.kind === "exp" && !expanded) continue;
      const h = borders ? expandedOwner(borders, p.id, "*") : p.id;
      if (h === id) features.push(p.feature);
    }
    if (!features.length) return null;
    return features.length === 1 ? features[0] : { type: "FeatureCollection", features };
  };

  // open a state by framing it on this map. Themes that don't zoom just cut to the frame.
  useEffect(() => {
    const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const modeNow = view.current.mode;
    let target: View = { ...HOME, mode: modeNow };
    if (selected) {
      const feat = focusOf(selected);
      if (!feat || size.W < 20) return;
      target = fitView(modeNow, feat, size.W, size.H);
    }
    cancelAnimationFrame(flyRef.current);
    const from = { ...view.current };
    const close = Math.abs(from.lon - target.lon) < 0.05 && Math.abs(from.lat - target.lat) < 0.05 && Math.abs(from.k - target.k) < 0.02 && from.mode === target.mode;
    if (reduce || th.open !== "zoom" || close) {
      view.current = target;
      drawRef.current();
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / 480);
      const e = u < 0.5 ? 2 * u * u : 1 - ((-2 * u + 2) ** 2) / 2;
      let dlon = target.lon - from.lon;
      if (dlon > 180) dlon -= 360;
      if (dlon < -180) dlon += 360;
      view.current = {
        mode: modeNow,
        lon: from.lon + dlon * e,
        lat: from.lat + (target.lat - from.lat) * e,
        k: from.k + (target.k - from.k) * e,
      };
      drawRef.current();
      if (u < 1) flyRef.current = requestAnimationFrame(step);
    };
    flyRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(flyRef.current);
    // borders is read when the selection changes; a later paint edit should not yank the camera
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, expanded, mode, size.W, size.H, th.open]);

  const zoomBtn = (factor: number) => {
    cancelAnimationFrame(flyRef.current);
    view.current.k = clamp(view.current.k * factor, 0.55, 80);
    drawRef.current();
  };
  const reset = () => {
    cancelAnimationFrame(flyRef.current);
    const modeNow = view.current.mode;
    if (selected) {
      const feat = focusOf(selected);
      if (feat) view.current = fitView(modeNow, feat, size.W, size.H);
    } else view.current = { ...HOME, mode: modeNow };
    setTip(null);
    drawRef.current();
  };
  const useMode = (next: Mode) => {
    view.current.mode = next;
    if (!selected) view.current = { ...HOME, mode: next };
    setMode(next);
    setTip(null);
  };

  const local = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const r = cv.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    cancelAnimationFrame(flyRef.current);
    const p = local(e);
    drag.current = { x: p.x, y: p.y, lon: view.current.lon, lat: view.current.lat, moved: false, id: e.pointerId };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* the drag still follows the pointer */
    }
  };
  const onMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const p = local(e);
    const d = drag.current;
    if (d && d.id === e.pointerId) {
      const dx = p.x - d.x;
      const dy = p.y - d.y;
      if (dx * dx + dy * dy > 16) d.moved = true;
      const v = view.current;
      if (v.mode === "globe") {
        const r = globeRadius(v, size.W, size.H);
        v.lon = d.lon - (dx / r) * (180 / Math.PI);
        v.lat = clamp(d.lat + (dy / r) * (180 / Math.PI), -90, 90);
      } else {
        const proj = projectionFor({ ...v, lon: d.lon, lat: d.lat }, size.W, size.H);
        const moved = proj.invert?.([size.W / 2 - dx, size.H / 2 - dy]);
        if (moved && Number.isFinite(moved[0]) && Number.isFinite(moved[1])) {
          v.lon = moved[0];
          v.lat = clamp(moved[1], -78, 78);
        }
      }
      setTip(null);
      drawRef.current();
      return;
    }
    if (drag.current) return;
    const id = hitRef.current(p.x, p.y);
    setTip(id ? { id, x: p.x, y: p.y } : null);
  };
  const onUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved) return;
    const p = local(e);
    const id = hitRef.current(p.x, p.y);
    if (!id || !byId.has(id)) return;
    uiSound("click");
    setUi({ zoomed: null, hover: null });
    select(id);
  };

  const tipEnt = tip ? byId.get(tip.id) : undefined;

  return (
    <div className={`mapview${selected && th.open !== "zoom" ? " masked" : ""}`} data-proj={mode} ref={box} style={{ height: size.H }}>
      <canvas
        ref={cv}
        className="globe"
        aria-label={t(expanded ? "key.places" : "key.states")}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={() => {
          if (!drag.current) setTip(null);
        }}
      />
      <div className="map-ctl">
        <div className="map-mode">
          {selected && (
            <button type="button" className="back" onClick={() => (setUi({ zoomed: null, hover: null }), select(null))}>
              {t(expanded ? "gm.backWhole" : "gm.backUS")}
            </button>
          )}
          <div className="seg" role="radiogroup" aria-label={`${t("map.globe")} / ${t("map.flat")}`}>
            <button type="button" role="radio" aria-checked={mode === "globe"} onClick={() => useMode("globe")}>{t("map.globe")}</button>
            <button type="button" role="radio" aria-checked={mode === "flat"} onClick={() => useMode("flat")}>{t("map.flat")}</button>
          </div>
          {selected && (
            <div className="seg" role="radiogroup" aria-label={t("gm.colourBy")}>
              {!!byId.get(selected)?.districts?.length && (
                <button type="button" role="radio" aria-checked={viewUi === "districts"} onClick={() => setUi({ view: "districts" })}>{t("map.districts")}</button>
              )}
              <button type="button" role="radio" aria-checked={viewUi === "counties"} onClick={() => setUi({ view: "counties", zoomed: null })}>{t("gm.countyResults")}</button>
              <button type="button" role="radio" aria-checked={viewUi === "precincts"} onClick={() => setUi({ view: "precincts", zoomed: null })}>{t("gm.precincts")}</button>
            </div>
          )}
        </div>
        <div className="zoom-btns">
          <button type="button" onClick={() => zoomBtn(1.45)} aria-label={t("mv.zoomIn")}>+</button>
          <button type="button" onClick={() => zoomBtn(1 / 1.45)} aria-label={t("mv.zoomOut")}>−</button>
          <button type="button" onClick={reset} aria-label={t("mv.fit")}>⤢</button>
        </div>
      </div>
      {tip && tipEnt && (
        <div className="tip" style={{ left: Math.max(4, Math.min(tip.x + 14, size.W - 220)), top: tip.y + 16 > size.H - 110 ? Math.max(4, tip.y - 120) : tip.y + 16 }}>
          <b>{tipEnt.name}</b>
          <span>{t(settings.chamber === "president" ? "n.ev" : "n.seats", { n: tipEnt.total })}</span>
          <span className="tip-hint">{t("gm.clickOpen")}</span>
        </div>
      )}
    </div>
  );
}

function strokeBorders(
  ctx: CanvasRenderingContext2D,
  proj: GeoProjection,
  edges: SphereEdge[],
  holderOf: (id: string) => string,
  color: string,
  width: number,
) {
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  for (const e of edges) {
    const oa = holderOf(e.a);
    const ob = holderOf(e.b);
    if (!drawEdge(oa, ob)) continue;
    const p = proj([e.ax, e.ay]);
    const q = proj([e.bx, e.by]);
    if (!p || !q) continue;
    if (Math.abs(e.ax - e.bx) > 120) continue;
    const mid = proj([(e.ax + e.bx) / 2, (e.ay + e.by) / 2]);
    if (!mid) continue;
    ctx.moveTo(p[0], p[1]);
    ctx.lineTo(q[0], q[1]);
  }
  ctx.stroke();
}

function paintPath(ctx: CanvasRenderingContext2D, path: ReturnType<typeof geoPath>, feature: Feature, fill: string | CanvasPattern) {
  ctx.beginPath();
  path(feature);
  ctx.fillStyle = fill;
  ctx.fill("evenodd");
  if (typeof fill !== "string") return;
  ctx.strokeStyle = fill;
  ctx.lineWidth = 1.05;
  ctx.stroke();
}

function strokeLine(ctx: CanvasRenderingContext2D, proj: GeoProjection, line: [number, number][]) {
  let on = false;
  for (let i = 0; i < line.length; i++) {
    const p = proj(line[i]);
    if (!p) {
      on = false;
      continue;
    }
    if (!on) {
      ctx.moveTo(p[0], p[1]);
      on = true;
      continue;
    }
    if (Math.abs(line[i][0] - line[i - 1][0]) > 40) {
      ctx.moveTo(p[0], p[1]);
      continue;
    }
    ctx.lineTo(p[0], p[1]);
  }
}

function lead(shares: ArrayLike<number>, n: number) {
  let win = 0;
  let top = -1;
  let second = 0;
  for (let j = 0; j < n; j++) {
    const x = shares[j] || 0;
    if (x > top) {
      second = Math.max(second, top);
      top = x;
      win = j;
    } else if (x > second) second = x;
  }
  return { win, margin: Math.max(0, top - second) };
}

function drawUsLand(
  ctx: CanvasRenderingContext2D,
  path: ReturnType<typeof geoPath>,
  geo: NonNullable<typeof geoLive>,
  stateOf: readonly (string | null)[],
  _key: string,
  sea: boolean,
  layer: Layer,
  run: RunResult,
  settings: Settings,
  th: Theme,
  selected: string | null,
  colorFor: (holder: string) => string | CanvasPattern,
) {
  const { features } = countyFeatures(geo);
  if (!selected && layer === "districts") {
    const painted = new Uint8Array(features.length);
    for (const e of run.entities) {
      if (!e.districts || !e.planKey) continue;
      const plan = getPlan(e.planKey) ?? sim.planByKey(e.planKey)?.plan;
      if (!plan) continue;
      const byC = new Map<number, number[]>();
      for (let i = 0; i < plan.county.length; i++) {
        const list = byC.get(plan.county[i]);
        if (list) list.push(i);
        else byC.set(plan.county[i], [i]);
      }
      for (const [ci, idx] of byC) {
        const d0 = plan.district[idx[0]];
        if (!idx.every((i) => plan.district[i] === d0)) continue;
        const dr = e.districts[d0];
        const fill = dr && dr.winner >= 0 ? marginShade(run.parties[dr.winner], dr.margin, th) : th.c.tile;
        if (features[ci]) {
          paintPath(ctx, path, features[ci], fill);
          painted[ci] = 1;
        }
      }
    }
    features.forEach((f, ci) => {
      if (painted[ci]) return;
      const id = stateOf[ci];
      if (sea && !id) return;
      paintPath(ctx, path, f, id ? colorFor(id) : th.c.tile);
    });
    return;
  }
  if (!selected && layer === "counties") {
    const res = allCountyResults(geo, run, settings);
    features.forEach((f, ci) => {
      const id = stateOf[ci];
      if (sea && !id) return;
      const r = res.get(ci);
      paintPath(ctx, path, f, r ? marginShade(run.parties[r.win], r.margin, th) : id ? colorFor(id) : th.c.tile);
    });
    return;
  }
  const split = new Set<number>();
  const homes = new Set<string>();
  for (const key of Object.keys(settings.borders?.pmoves ?? {})) {
    const [home, ks] = key.split(":");
    homes.add(home);
    const u = getUnits(home);
    if (u) split.add(u.county[Number(ks)]);
    else getUnits(home);
  }
  features.forEach((f, ci) => {
    if (split.has(ci)) return;
    const id = stateOf[ci];
    if (sea && !id) return;
    paintPath(ctx, path, f, id ? colorFor(id) : th.c.tile);
  });
  const owned = settings.borders ? sim.borderMapFor(settings) : null;
  if (!owned) return;
  for (const home of homes) {
    const u = getUnits(home);
    const polys = getShapePolys(home);
    if (!u || !polys) {
      getShapes(home);
      continue;
    }
    for (let k = 0; k < u.n; k++) {
      if (!split.has(u.county[k])) continue;
      const id = unitOwner(owned, home, k, u.county[k]);
      if (sea && !id) continue;
      const g = u.geom[k];
      const feat = g >= 0 ? mapPolysFeature(`${home}:${g}`, polys[g] ?? []) : features[u.county[k]];
      if (feat) paintPath(ctx, path, feat, id ? colorFor(id) : th.c.tile);
    }
  }
}

function drawOpenDetail(
  ctx: CanvasRenderingContext2D,
  path: ReturnType<typeof geoPath>,
  id: string,
  viewUi: "districts" | "counties" | "precincts",
  geo: NonNullable<typeof geoLive>,
  run: RunResult,
  settings: Settings,
  th: Theme,
  colorFor: (holder: string) => string | CanvasPattern,
) {
  const ent = run.entities.find((e) => e.id === id);
  if (!ent) return;
  const place = PLACE.get(id);
  const fips = ENTITIES.find((e) => e.id === id)?.fips;
  const expandedPlace = place?.kind === "exp";
  const hasResults = !!fips || !!expandedPlace;
  const eff = viewUi === "counties" && hasResults ? "counties" : ent.districts?.length && (viewUi === "districts" || !hasResults) ? "districts" : "precincts";
  const { features } = countyFeatures(geo);
  if (eff === "counties" && fips) {
    const res = allCountyResults(geo, { ...run, entities: [ent] }, settings);
    for (const ci of geo.byState.get(fips) ?? []) {
      const r = res.get(ci);
      if (features[ci]) paintPath(ctx, path, features[ci], r ? marginShade(run.parties[r.win], r.margin, th) : th.c.tile);
    }
    return;
  }
  if (eff === "counties" && expandedPlace) {
    const ad = getAdmin(id);
    const units = getUnits(id);
    const def = sim.defFor(id);
    if (!ad || !units || !def) return;
    const us = sim.unitShares(def, units, withTickets(settings), ent.shares);
    const P = run.parties.length;
    ad.counties.forEach((c, ci) => {
      const members: number[] = [];
      for (const pr of ad.precincts) if (pr.county === ci) for (const i of pr.units) members.push(i);
      const sh = rollShares(units.t, units.pop, us.s, members, P);
      const { win, margin } = lead(sh, P);
      const feat = tenthsFeature(id, c.rings, `${id}:open:${ci}`);
      if (feat) paintPath(ctx, path, feat, marginShade(run.parties[win], margin, th));
    });
    return;
  }
  if (expandedPlace && eff === "precincts") {
    const ad = getAdmin(id);
    const units = getUnits(id);
    const def = sim.defFor(id);
    if (!ad || !units || !def) return;
    const us = sim.unitShares(def, units, withTickets(settings), ent.shares);
    const P = run.parties.length;
    ad.precincts.forEach((pr, pi) => {
      const sh = rollShares(units.t, units.pop, us.s, pr.units, P);
      const { win, margin } = lead(sh, P);
      const feat = tenthsFeature(id, pr.rings, `${id}:op:${pi}`);
      if (feat) paintPath(ctx, path, feat, marginShade(run.parties[win], margin, th));
    });
    return;
  }
  const units = getUnits(id);
  if (!units) return;
  if (eff === "districts" && ent.districts && ent.planKey) {
    const plan = getPlan(ent.planKey) ?? sim.planByKey(ent.planKey)?.plan;
    if (!plan) return;
    const ud = unitDistricts(plan, units.n);
    const polys = units.precinct ? getShapePolys(id) : null;
    if (units.precinct && !polys) getShapes(id);
    for (let i = 0; i < units.n; i++) {
      const d = ud[i] >= 0 ? ud[i] : 0;
      const dr = ent.districts[d];
      const fill = dr && dr.winner >= 0 ? marginShade(run.parties[dr.winner], dr.margin, th) : colorFor(id);
      const g = units.geom[i];
      const feat = polys && g >= 0 ? mapPolysFeature(`${id}:${g}`, polys[g] ?? []) : features[units.county[i]];
      if (feat) paintPath(ctx, path, feat, fill);
    }
    return;
  }
  const def = sim.defFor(id);
  const polys = units.precinct ? getShapePolys(id) : null;
  if (units.precinct && !polys) {
    getShapes(id);
    return;
  }
  if (!def || !polys) {
    if (fips) {
      for (const ci of geo.byState.get(fips) ?? []) if (features[ci]) paintPath(ctx, path, features[ci], colorFor(id));
    }
    return;
  }
  const us = sim.unitShares(def, units, withTickets(settings), ent.shares);
  const P = run.parties.length;
  for (let i = 0; i < units.n; i++) {
    const { win, margin } = lead(us.s.subarray(i * P, i * P + P), P);
    const g = units.geom[i];
    const feat = g >= 0 ? mapPolysFeature(`${id}:${g}`, polys[g] ?? []) : features[units.county[i]];
    if (feat) paintPath(ctx, path, feat, marginShade(run.parties[win], margin, th));
  }
}

function drawReference(
  ctx: CanvasRenderingContext2D,
  proj: GeoProjection,
  s: number,
  refs: { cities: boolean; towns: boolean; roads: boolean },
  expanded: boolean,
  sea: boolean,
  holderOf: (id: string) => string,
  ink: string,
  halo: string,
  dark: boolean,
) {
  if (!refs.cities && !refs.towns && !refs.roads) return;
  if (s < 0.12 && !refs.cities) return;
  const ref = getMapRef();
  if (!ref) return;
  const at = (id: string, x10: number, y10: number): [number, number] | null => {
    const ll = id === "us" ? mapToLl(x10 / 10, y10 / 10) : placeToLl(id, x10 / 10, y10 / 10);
    if (!ll) return null;
    const p = proj(ll);
    return p ?? null;
  };
  if (refs.roads && s >= 0.16) {
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = dark ? "rgba(255,255,255,0.55)" : "rgba(40,40,40,0.45)";
    for (const [id, place] of Object.entries(ref)) {
      if (id !== "us" && !expanded) continue;
      if (id !== "us" && sea && !holderOf(id)) continue;
      for (const st of roadStrokes(place.r, place.rt)) {
        const min = st.cls === 0 ? 0.16 : st.cls === 1 ? 0.7 : 1.35;
        if (s < min) continue;
        ctx.lineWidth = (st.cls === 0 ? 2.1 : st.cls === 1 ? 1.35 : 0.8) * Math.min(1.8, Math.max(0.65, s));
        ctx.beginPath();
        let on = false;
        let prev: [number, number] | null = null;
        for (let i = 0; i + 1 < st.pts.length; i += 2) {
          const p = at(id, st.pts[i], st.pts[i + 1]);
          if (!p || (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 48)) {
            on = false;
            prev = p;
            continue;
          }
          if (!on) ctx.moveTo(p[0], p[1]);
          else ctx.lineTo(p[0], p[1]);
          on = true;
          prev = p;
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  type Mark = { x: number; y: number; name: string; tier: 0 | 1 | 2 | 3; rank: number };
  const marks: Mark[] = [];
  const cityMin = [0, 0.35, 0.7];
  for (const [id, place] of Object.entries(ref)) {
    if (id !== "us" && !expanded) continue;
    if (id !== "us" && sea && !holderOf(id)) continue;
    if (refs.cities) {
      place.c.forEach(([x, y, name], i) => {
        const tier = cityTier(place.c.length - 1 - i, place.c.length, place.cp?.[i]);
        if (s < cityMin[tier]) return;
        const p = at(id, x, y);
        if (p) marks.push({ x: p[0], y: p[1], name: featureName(name), tier, rank: place.c.length - 1 - i });
      });
    }
    if (refs.towns && s >= 1.15) {
      place.t.forEach(([x, y, name], i) => {
        const p = at(id, x, y);
        if (p) marks.push({ x: p[0], y: p[1], name: featureName(name), tier: 3, rank: place.t.length - 1 - i });
      });
    }
  }
  marks.sort((a, b) => a.tier - b.tier || a.rank - b.rank);
  const keep = marks.slice(0, 80);
  ctx.save();
  ctx.textBaseline = "middle";
  ctx.font = `600 12px ${typeof document !== "undefined" ? getComputedStyle(document.body).fontFamily || "sans-serif" : "sans-serif"}`;
  for (const m of keep) {
    const r = m.tier === 0 ? 3.4 : m.tier === 3 ? 1.7 : 2.4;
    ctx.beginPath();
    ctx.arc(m.x, m.y, r + 1.2, 0, Math.PI * 2);
    ctx.fillStyle = halo;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(m.x, m.y, r, 0, Math.PI * 2);
    ctx.fillStyle = ink;
    ctx.fill();
    if (m.tier <= 1 && s >= 0.35) {
      ctx.strokeStyle = halo;
      ctx.lineWidth = 3;
      ctx.strokeText(m.name, m.x + r + 3, m.y);
      ctx.fillStyle = ink;
      ctx.fillText(m.name, m.x + r + 3, m.y);
    }
  }
  ctx.restore();
}

