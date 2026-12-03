// Maps for election night: each county's final result and reporting time, the national map, a state's
// map for the magic wall, and state silhouettes for the effects.
import { useContext, useMemo } from "react";
import type { Night, NightNow } from "../../engine/night.ts";
import { withTickets } from "../../engine/tickets.ts";
import { ENTITIES } from "../../data/base.ts";
import { geo, useGeo } from "../../state/geostore.ts";
import { mesh } from "../../engine/topojson.ts";
import { RunCtx, sim } from "../context.ts";
import { colorOf } from "../util.ts";
import { countyPaths, meshes, meshesWithoutAlaska, mix } from "../mapdraw.ts";
import { akMove, EXP_ALL, EXP_BY_ID, EXP_WORLD, FRAME, movePath, moveRect, SPECKS } from "../GeoMap.tsx";
import type { Rect } from "../MapView.tsx";

export const ID_TO_FIPS = new Map(ENTITIES.filter((e) => e.fips).map((e) => [e.id, e.fips!]));
export const MAP_W = 1250;
export const MAP_H = 720;
const BG = "#141b2c";
const GREY = "#3b4459";
const OPEN = "#1d2538";
export const LEGEND = { open: OPEN, counting: GREY };

export type Counties = Map<number, { win: number; margin: number; at: number }>;

/** each county's own result at the end of the night, and the share of its state's count at which it reports */
export function useCounties(night: Night): Counties {
  const { settings } = useContext(RunCtx);
  const g = useGeo();
  return useMemo(() => {
    const out: Counties = new Map();
    if (!geo) return out;
    const eff = withTickets(settings);
    for (const c of night.contests) {
      if (!c.major) continue;
      const fips = ID_TO_FIPS.get(c.place);
      const def = sim.entities.find((e) => e.id === c.place) ?? ENTITIES.find((e) => e.id === c.place);
      if (!fips || !def || !geo.byState.has(fips)) continue;
      const ids = geo.byState.get(fips)!;
      const order = [...ids].sort((a, b) => geo!.counties[a].pop - geo!.counties[b].pop);
      const rank = new Map(order.map((ci, i) => [ci, ids.length > 1 ? i / (ids.length - 1) : 0.5]));
      let seed = (night.seed * 7919 + fips.charCodeAt(0) * 31 + fips.charCodeAt(1)) >>> 0;
      const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
      const late = c.shiftKind === 1;
      for (const [ci, v] of sim.countyShares(def, eff, c.final.map((x) => x * 100), geo)) {
        let win = 0;
        let top = -1;
        let second = 0;
        v.s.forEach((x, j) => {
          if (x > top) {
            second = Math.max(second, top);
            top = x;
            win = j;
          } else if (x > second) second = x;
        });
        const r = rank.get(ci) ?? 0.5;
        out.set(ci, { win, margin: top - second, at: Math.min(0.97, 0.03 + 0.55 * rnd() + 0.4 * (late ? r : 1 - r) * rnd()) });
      }
    }
    return out;
  }, [night, settings, g]);
}

const statePathCache = new Map<string, Path2D>();
export function statePath(fips: string): Path2D | null {
  if (!geo) return null;
  let p = statePathCache.get(fips);
  if (!p) {
    const cp = countyPaths(geo);
    p = new Path2D();
    for (const ci of geo.byState.get(fips) ?? []) p.addPath(cp[ci]);
    statePathCache.set(fips, p);
  }
  return p;
}
const outlineCache = new Map<string, Path2D>();
/** a state's own outline (no county lines inside) */
export function stateOutline(fips: string): Path2D | null {
  if (!geo) return null;
  let p = outlineCache.get(fips);
  if (!p) {
    const topo = geo.topo as { objects: { counties: unknown } };
    const inS = (a: { id: string }) => a.id.slice(0, 2) === fips;
    const ml = mesh(topo, topo.objects.counties, (a: { id: string }, b: { id: string }) => (a === b ? inS(a) : inS(a) !== inS(b))) as { coordinates: number[][][] };
    p = new Path2D();
    for (const line of ml.coordinates) {
      if (line.length < 2) continue;
      p.moveTo(line[0][0], line[0][1]);
      for (let i = 1; i < line.length; i++) p.lineTo(line[i][0], line[i][1]);
    }
    outlineCache.set(fips, p);
  }
  return p;
}

/** With the expanded map on, the night's maps show the same extra places as the main map
 *  (Canada, the territories and the rest), with Alaska moved into its box as there. */
export const isExp = (place: string) => EXP_BY_ID.has(place);
/** the map's extent in map units */
export const worldOf = (expanded: boolean): Rect => (expanded ? EXP_WORLD : FRAME);
/** a state's outline path as drawn (Alaska moved on the expanded map) */
const moved = (fips: string, p: Path2D, expanded: boolean) => {
  const m = expanded && fips === "02" && geo ? akMove(geo) : null;
  return m ? movePath(p, m) : p;
};
/** a place's bounding box in map units, wherever it's drawn */
export function placeBox(place: string, expanded: boolean): Rect | null {
  const ex = EXP_BY_ID.get(place);
  if (ex) return expanded ? ex.bbox : null;
  const fips = ID_TO_FIPS.get(place);
  const b = fips && geo?.stateBBox.get(fips);
  if (!b || !fips) return null;
  const m = expanded && fips === "02" && geo ? akMove(geo) : null;
  return m ? moveRect(b as Rect, m) : (b as Rect);
}
/** frame (map units) → canvas transform */
export function fitFrame(w: number, h: number, expanded = false) {
  const [x0, y0, x1, y1] = worldOf(expanded);
  const s = Math.min(w / (x1 - x0), h / (y1 - y0));
  return { s, ox: (w - (x1 - x0) * s) / 2 - x0 * s, oy: (h - (y1 - y0) * s) / 2 - y0 * s };
}

/** The national map at minute t: projected states solid, counting states county by county as they report. */
/** colours for a national map: the studio's dark ones, or a light page's */
export interface MapPal { bg: string; grey: string; open: string; line: string; line2: string; close: string }
export const DARK_MAP: MapPal = { bg: BG, grey: GREY, open: OPEN, line: "rgba(255,255,255,0.8)", line2: "rgba(255,255,255,0.4)", close: "#ffd23f" };
export const LIGHT_MAP: MapPal = { bg: "#ffffff", grey: "#dcdcdc", open: "#ececec", line: "#ffffff", line2: "rgba(0,0,0,0.25)", close: "#222222" };

export function drawNation(g: CanvasRenderingContext2D, w: number, h: number, night: Night, now: NightNow, counties: Counties, expanded = false, pal: MapPal = DARK_MAP) {
  const BG = pal.bg, GREY = pal.grey, OPEN = pal.open;
  if (!geo) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  const { s, ox, oy } = fitFrame(w, h, expanded);
  g.setTransform(s, 0, 0, s, ox, oy);
  const cp = countyPaths(geo);
  for (const x of now.contests) {
    if (!x.c.major) continue;
    const ex = expanded ? EXP_BY_ID.get(x.c.place) : undefined;
    if (ex) {
      // the extra places have no counties here: one colour, leaning to the leader as the count goes in
      const lead = x.shares.indexOf(Math.max(...x.shares));
      g.fillStyle = x.status === "called" && x.c.winner >= 0 ? colorOf(night.parties[x.c.winner], true) : x.status === "open" ? OPEN : x.r > 0 && lead >= 0 ? mix(colorOf(night.parties[lead], true), GREY, 0.35 + 0.4 * x.r) : GREY;
      if (SPECKS.has(ex.id)) {
        g.strokeStyle = g.fillStyle;
        g.lineWidth = 2.5;
        g.stroke(ex.path);
      }
      g.fill(ex.path);
      continue;
    }
    const fips = ID_TO_FIPS.get(x.c.place);
    const path = fips && statePath(fips);
    if (!path || !fips) continue;
    if (x.status === "called" && x.c.winner >= 0) {
      g.fillStyle = colorOf(night.parties[x.c.winner], true);
      g.fill(moved(fips, path, expanded));
    } else if (x.status === "open") {
      g.fillStyle = OPEN;
      g.fill(moved(fips, path, expanded));
    } else
      for (const ci of geo.byState.get(fips)!) {
        const v = counties.get(ci);
        g.fillStyle = !v || x.r < v.at ? GREY : mix(colorOf(night.parties[v.win], true), BG, 0.35 + 0.65 * Math.min(1, v.margin / 0.4));
        g.fill(moved(fips, cp[ci], expanded));
      }
  }
  const m = expanded ? meshesWithoutAlaska(geo) : meshes(geo);
  if (expanded) {
    g.strokeStyle = "rgba(255,255,255,0.6)";
    g.lineWidth = 0.9;
    g.stroke(EXP_ALL);
    const ak = stateOutline("02");
    if (ak) {
      g.strokeStyle = "rgba(255,255,255,0.8)";
      g.lineWidth = 1.1;
      g.stroke(moved("02", ak, true));
    }
  }
  g.lineJoin = "round";
  g.strokeStyle = pal.line;
  g.lineWidth = 1.1;
  g.stroke(m.states);
  g.strokeStyle = pal.line2;
  g.lineWidth = 0.6;
  g.stroke(m.nation);
  g.strokeStyle = pal.close;
  g.lineWidth = 3;
  for (const x of now.contests) {
    if (!x.c.major || x.status !== "close") continue;
    const ex = expanded ? EXP_BY_ID.get(x.c.place) : undefined;
    if (ex) {
      g.stroke(ex.path);
      continue;
    }
    const fips = ID_TO_FIPS.get(x.c.place);
    const o = fips && stateOutline(fips);
    if (o && fips) g.stroke(moved(fips, o, expanded));
  }
}

/** One state's counties, filling in as they report (for the magic wall). */
export function drawState(g: CanvasRenderingContext2D, w: number, h: number, place: string, night: Night, r: number, called: number, counties: Counties) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  const ex = EXP_BY_ID.get(place);
  if (ex) {
    const [x0, y0, x1, y1] = ex.bbox;
    const pad = 20;
    const s = Math.min((w - 2 * pad) / Math.max(1, x1 - x0), (h - 2 * pad) / Math.max(1, y1 - y0));
    g.setTransform(s, 0, 0, s, (w - s * (x0 + x1)) / 2, (h - s * (y0 + y1)) / 2);
    const x = night.contests.find((c) => c.place === place && c.district === null);
    const lead = x ? x.final.indexOf(Math.max(...x.final)) : -1;
    g.fillStyle = called >= 0 ? colorOf(night.parties[called], true) : r > 0 && lead >= 0 ? mix(colorOf(night.parties[lead], true), GREY, 0.35 + 0.4 * r) : GREY;
    g.fill(ex.path);
    g.strokeStyle = called >= 0 ? "#ffffff" : "rgba(255,255,255,0.7)";
    g.lineWidth = 3 / s;
    g.stroke(ex.path);
    return;
  }
  const fips = ID_TO_FIPS.get(place);
  if (!geo || !fips) return;
  const b = geo.stateBBox.get(fips);
  if (!b) return;
  const pad = 20;
  const s = Math.min((w - 2 * pad) / (b[2] - b[0]), (h - 2 * pad) / (b[3] - b[1]));
  g.setTransform(s, 0, 0, s, (w - s * (b[0] + b[2])) / 2, (h - s * (b[1] + b[3])) / 2);
  const cp = countyPaths(geo);
  for (const ci of geo.byState.get(fips) ?? []) {
    const v = counties.get(ci);
    g.fillStyle = !v || r < v.at ? GREY : mix(colorOf(night.parties[v.win], true), BG, 0.3 + 0.7 * Math.min(1, v.margin / 0.4));
    g.fill(cp[ci]);
  }
  g.strokeStyle = "rgba(255,255,255,0.55)";
  g.lineWidth = 0.6 / s * 1.4;
  for (const ci of geo.byState.get(fips) ?? []) g.stroke(cp[ci]);
  const o = stateOutline(fips);
  if (o) {
    g.strokeStyle = called >= 0 ? colorOf(night.parties[called], true) : "#ffffff";
    g.lineWidth = 3.5 / s * 1.4;
    g.stroke(o);
  }
}

/** A state's silhouette in one colour, on its own canvas (for flying states and rising states). */
export function silhouette(place: string, color: string, size = 360): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const ex = EXP_BY_ID.get(place);
  if (ex) {
    const [x0, y0, x1, y1] = ex.bbox;
    const c = document.createElement("canvas");
    const s = Math.min((size - 16) / Math.max(1, x1 - x0), (size - 16) / Math.max(1, y1 - y0));
    c.width = Math.ceil((x1 - x0) * s + 16);
    c.height = Math.ceil((y1 - y0) * s + 16);
    const g = c.getContext("2d")!;
    g.setTransform(s, 0, 0, s, 8 - x0 * s, 8 - y0 * s);
    g.fillStyle = color;
    g.fill(ex.path);
    g.strokeStyle = "rgba(255,255,255,0.9)";
    g.lineWidth = 2 / s;
    g.stroke(ex.path);
    return c;
  }
  const fips = ID_TO_FIPS.get(place);
  if (!geo || !fips) return null;
  const b = geo.stateBBox.get(fips);
  const p = statePath(fips);
  if (!b || !p) return null;
  const c = document.createElement("canvas");
  const bw = b[2] - b[0];
  const bh = b[3] - b[1];
  const s = Math.min((size - 16) / bw, (size - 16) / bh);
  c.width = Math.ceil(bw * s + 16);
  c.height = Math.ceil(bh * s + 16);
  const g = c.getContext("2d")!;
  g.setTransform(s, 0, 0, s, 8 - b[0] * s, 8 - b[1] * s);
  g.fillStyle = color;
  g.fill(p);
  g.strokeStyle = "rgba(255,255,255,0.9)";
  g.lineWidth = 2 / s;
  const o = stateOutline(fips);
  if (o) g.stroke(o);
  return c;
}
