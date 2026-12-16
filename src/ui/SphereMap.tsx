// The election map: a globe you can spin, or the same land laid flat.
// Land is real longitude and latitude. A line is drawn only where two different
// states meet. The coast is just where the land meets the water.
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { geoContains, geoEquirectangular, geoGraticule, geoOrthographic, geoPath, type GeoProjection } from "d3-geo";
import type { Feature } from "geojson";
import countriesTopo from "../data/countries110m.json";
import expandedGeo from "../data/expandedGeo.json";
import statesJson from "us-atlas/states-10m.json";
import { expandedOwner } from "../engine/borders.ts";
import { t } from "../i18n/core.ts";
import { useTheme } from "../state/prefs.ts";
import { select } from "../state/store.ts";
import { setUi } from "../state/hover.ts";
import { RunCtx } from "./context.ts";
import { entityFill } from "./GeoMap.tsx";
import { uiSound } from "./uiSound.ts";
import { buildSphereLand, type SphereEdge, type SphereLand, type SpherePlace } from "./sphereLand.ts";

const LAND: SphereLand = buildSphereLand(statesJson, expandedGeo, countriesTopo);
const GRATICULE = geoGraticule().step([15, 15])();

type Mode = "globe" | "flat";

interface View {
  mode: Mode;
  lon: number;
  lat: number;
  k: number;
}

const HOME: View = { mode: "globe", lon: -96, lat: 38, k: 1 };

function oceanOf(dark: boolean) {
  return dark
    ? { hi: "#1a5278", mid: "#0c334d", lo: "#061018" }
    : { hi: "#d7eef8", mid: "#5aa0c8", lo: "#1d5680" };
}

export default function SphereMap() {
  const { run, settings } = useContext(RunCtx);
  const th = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ ...HOME });
  const [mode, setMode] = useState<Mode>("globe");
  const [size, setSize] = useState({ W: 800, H: 520 });
  const [tip, setTip] = useState<{ id: string; x: number; y: number } | null>(null);
  const drag = useRef<{ x: number; y: number; lon: number; lat: number; moved: boolean; id: number } | null>(null);
  const drawRef = useRef<() => void>(() => {});
  const hitRef = useRef<(x: number, y: number) => string | null>(() => null);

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
    const shown = (p: SpherePlace) => {
      if (p.kind === "exp" && !expanded) return false;
      return !!holderOf(p.id);
    };

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    if (v.mode === "globe") {
      const r = globeRadius(v, W, H);
      const g = ctx.createRadialGradient(W / 2 - r * 0.32, H / 2 - r * 0.36, r * 0.15, W / 2, H / 2, r);
      g.addColorStop(0, ocean.hi);
      g.addColorStop(0.55, ocean.mid);
      g.addColorStop(1, ocean.lo);
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, r + 0.5, 0, Math.PI * 2);
      ctx.clip();
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, ocean.mid);
      g.addColorStop(0.5, ocean.hi);
      g.addColorStop(1, ocean.mid);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.beginPath();
    path(GRATICULE);
    ctx.strokeStyle = th.dark ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.35)";
    ctx.lineWidth = 0.6;
    ctx.stroke();

    // the rest of the world, one colour, only while land in no state is still land
    if (!borders?.sea) {
      ctx.fillStyle = th.c.tile;
      for (const country of LAND.countries) {
        ctx.beginPath();
        path(country);
        ctx.fill("evenodd");
      }
      ctx.strokeStyle = th.map.soft;
      ctx.lineWidth = 0.7;
      for (const country of LAND.countries) {
        ctx.beginPath();
        path(country);
        ctx.stroke();
      }
    }

    const fillOf = (p: SpherePlace) => {
      const h = holderOf(p.id);
      const raw = entityFill(h ? byId.get(h) : undefined, run.parties, th);
      return typeof raw === "function" ? raw(ctx) : raw;
    };
    for (const p of LAND.places) {
      if (!shown(p)) continue;
      const fill = fillOf(p);
      ctx.beginPath();
      path(p.feature);
      ctx.fillStyle = fill;
      ctx.fill("evenodd");
      // the same colour across a shared edge, so a merged country does not keep a crack
      ctx.strokeStyle = fill;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    strokeBorders(ctx, proj, LAND.edges, holderOf, th.map.gap, th.map.look?.border ?? 1.15);

    if (v.mode === "globe") {
      const r = globeRadius(v, W, H);
      const shade = ctx.createRadialGradient(W / 2 - r * 0.2, H / 2 - r * 0.25, r * 0.45, W / 2, H / 2, r);
      shade.addColorStop(0, "rgba(0,0,0,0)");
      shade.addColorStop(0.72, "rgba(0,0,0,0)");
      shade.addColorStop(1, "rgba(0,0,0,0.38)");
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2);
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
    for (let i = LAND.places.length - 1; i >= 0; i--) {
      const p = LAND.places[i];
      if (p.kind === "exp" && !expanded) continue;
      const h = holderOf(p.id);
      if (!h) continue;
      if (geoContains(p.feature as Feature, pt)) return h;
    }
    return null;
  };

  useLayoutEffect(() => {
    drawRef.current();
  }, [size, mode, th, run, settings, expanded, borders, byId]);

  useEffect(() => {
    const el = cv.current;
    if (!el) return;
    const zoomAt = (factor: number) => {
      view.current.k = clamp(view.current.k * factor, 0.55, 14);
      drawRef.current();
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(Math.exp(-e.deltaY * 0.0012));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const zoomBtn = (factor: number) => {
    view.current.k = clamp(view.current.k * factor, 0.55, 14);
    drawRef.current();
  };
  const reset = () => {
    const modeNow = view.current.mode;
    view.current = { ...HOME, mode: modeNow };
    setTip(null);
    drawRef.current();
  };
  const useMode = (next: Mode) => {
    view.current.mode = next;
    view.current.k = 1;
    setMode(next);
    setTip(null);
  };

  const local = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const r = cv.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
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
        const scale = flatScale(v, size.W, size.H);
        const deg = 180 / Math.PI / scale;
        v.lon = d.lon - dx * deg;
        v.lat = clamp(d.lat + dy * deg, -72, 72);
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
    <div className="mapview" ref={box} style={{ height: size.H }}>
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
        <div className="seg" role="radiogroup" aria-label={`${t("map.globe")} / ${t("map.flat")}`}>
          <button type="button" role="radio" aria-checked={mode === "globe"} onClick={() => useMode("globe")}>{t("map.globe")}</button>
          <button type="button" role="radio" aria-checked={mode === "flat"} onClick={() => useMode("flat")}>{t("map.flat")}</button>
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

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

function globeRadius(v: View, W: number, H: number) {
  return Math.min(W, H) * 0.46 * v.k;
}

function flatScale(v: View, W: number, H: number) {
  const fit = Math.min(W / (2 * Math.PI), H / Math.PI) * 0.96;
  return fit * v.k;
}

function projectionFor(v: View, W: number, H: number): GeoProjection {
  if (v.mode === "globe") {
    return geoOrthographic().rotate([-v.lon, -v.lat]).scale(globeRadius(v, W, H)).translate([W / 2, H / 2]).clipAngle(90).precision(0.5);
  }
  return geoEquirectangular().center([v.lon, v.lat]).scale(flatScale(v, W, H)).translate([W / 2, H / 2]).precision(0.5);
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
    if (!oa || !ob || oa === ob) continue;
    const p = proj([e.ax, e.ay]);
    const q = proj([e.bx, e.by]);
    if (!p || !q) continue;
    const mid = proj([(e.ax + e.bx) / 2, (e.ay + e.by) / 2]);
    if (!mid) continue;
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 700) continue;
    ctx.moveTo(p[0], p[1]);
    ctx.lineTo(q[0], q[1]);
  }
  ctx.stroke();
}
