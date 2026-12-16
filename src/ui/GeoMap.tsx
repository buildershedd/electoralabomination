import { Makeup } from "./Issues.tsx";
import { countyComposition } from "../data/demography.ts";
import { NCAT } from "../data/issues.ts";
import { decadeOf } from "../data/decades.ts";
import { statusOf } from "../data/expandedDecades.ts";
import { useContext, useMemo } from "react";
import { Delaunay } from "d3-delaunay";
import type { EntityResult, PartyDef, RunResult, Settings } from "../engine/types.ts";
import type { GeoData, Polygon } from "../engine/geo.ts";
import { unitDistricts, type Plan } from "../engine/redistrict.ts";
import { planHeldParts } from "../engine/simulate.ts";
import { withTickets } from "../engine/tickets.ts";
import { ENTITIES } from "../data/base.ts";
import EXPANDED_MAP from "../data/expandedMap.json";
import { getAdmin, getMapRef, getPlan, getShapePolys, getShapes, getUnits, adminFailed, ensurePlace, geo as geoRef, settlement, useGeo, MAPPED_PLACES } from "../state/geostore.ts";
import { select, useApp } from "../state/store.ts";
import { setUi, useUi } from "../state/hover.ts";
import { RunCtx, sim } from "./context.ts";
import MapView, { type MapItem, type MapOverlay, type Rect } from "./MapView.tsx";
import { addSmooth, cityTier, roadStrokes } from "./maproads.ts";
import { editedShapes } from "./editedShapes.ts";
import { clipRing, countyPaths, editedStateLines, expandedBridges, expandedLines, ownedLines, seaLines, meshes, meshesWithoutAlaska, planPieces, mix, polysPath, stripes } from "./mapdraw.ts";
import { setExpandedPlaces } from "../engine/xmesh.ts";
import { colorOf, fmt, num, pct } from "./util.ts";
import { featureName } from "../i18n/gazetteer.ts";
import { placeShort, t, type Key } from "../i18n/core.ts";
import { usePrefs, useTheme } from "../state/prefs.ts";
import { useMapRef } from "./mapref.tsx";
import { uiSound } from "./uiSound.ts";
import { ResultTable } from "./ResultTable.tsx";
import { fadeColor, inkA, vgaPair, type Theme } from "../theme/themes.ts";
import { mesh } from "../engine/topojson.ts";
import { unitOwner, expandedOwner, type BorderMap } from "../engine/borders.ts";
import { splitStateLines } from "../engine/splitlines.ts";

export type Layer = "states" | "counties" | "districts";
/** Canada's provinces and territories: their units carry real poll results (2021) */
export const CANADA = new Set(["AB", "BC", "MB", "NB", "NL", "NS", "ON", "PE", "QC", "SK", "NT"]);
export const FRAME: Rect = [0, 0, 975, 610];
const FIPS_TO_ID = new Map(ENTITIES.filter((e) => e.fips).map((e) => [e.fips!, e.id]));
const ID_TO_FIPS = new Map(ENTITIES.filter((e) => e.fips).map((e) => [e.id, e.fips!]));

// id spaces on the map (all below 32,767)
const EXP0 = 3500; // Expanded-US places
const XCO0 = 3600; // an expanded place's counties (checked before EXP0: 3600 is past 3500)
const GROUP0 = 5000; // whole states, while a state is open
const DETAIL0 = 8192; // the open state's districts or precincts

export const bgTile = (th: Theme) => th.c.tile;
export const inkRGB = (th: Theme) => th.c.ink;

/** Main two-party axis (same rule as the simulator). */
export function axisFor(shares: number[], s: Settings): [number, number] {
  const ids = s.parties.map((p) => p.id);
  const removed = new Set(s.removed);
  let a = ids.indexOf("D");
  let b = ids.indexOf("R");
  if (a < 0 || b < 0 || removed.has("D") || removed.has("R")) {
    const order = shares.map((v, j) => [v, j]).sort((x, y) => y[0] - x[0]);
    a = order[0][1];
    b = order[1]?.[1] ?? a;
    if (s.parties[a].pos[0] > s.parties[b].pos[0]) [a, b] = [b, a];
  }
  return [a, b];
}

export function marginShade(p: PartyDef, margin: number, th: Theme) {
  // the console palette has two shades per colour: bright for a clear lead, dim for a close one
  if (th.vga) return vgaPair(p.color)[margin >= 0.12 ? 0 : 1];
  return mix(colorOf(p, th.dark), bgTile(th), 0.3 + 0.7 * Math.min(1, margin / 0.35));
}

/** Colour a rolled-up share vector the same way a precinct is coloured. */
function shadeShares(s: ArrayLike<number>, parties: PartyDef[], th: Theme): MapItem["fill"] {
  let win = 0;
  let top = -1;
  let second = 0;
  for (let j = 0; j < s.length; j++) {
    const x = s[j];
    if (x > top) {
      second = Math.max(second, top);
      top = x;
      win = j;
    } else if (x > second) second = x;
  }
  if (top <= 0) return bgTile(th);
  return marginShade(parties[win], Math.max(0, top - second), th);
}

/** Population-weighted (turnout, else people) mean of member units' shares. */
export function rollShares(votes: ArrayLike<number>, pop: ArrayLike<number>, src: Float64Array, members: number[], P: number): Float64Array {
  const out = new Float64Array(P);
  let w = 0;
  const n = P > 0 ? src.length / P : 0;
  for (const i of members) {
    if (i < 0 || i >= n) continue;
    const wt = votes[i] || pop[i] || 1;
    w += wt;
    const o = i * P;
    for (let j = 0; j < P; j++) out[j] += src[o + j] * wt;
  }
  if (w > 0) for (let j = 0; j < P; j++) out[j] /= w;
  return out;
}

/** People in these units, and their ballots once the precinct count is in (not the historical turnout weight). */
export function rollAbs(
  us: { s: Float64Array; w: Float64Array; counted: boolean },
  pop: ArrayLike<number>,
  members: number[],
  P: number,
): { pop: number; cast: number; votes: Float64Array | null } {
  let people = 0;
  let cast = 0;
  const votes = us.counted ? new Float64Array(P) : null;
  const n = us.w.length;
  for (const i of members) {
    if (i < 0 || i >= n) continue;
    people += pop[i] || 0;
    if (!votes) continue;
    const w = us.w[i] || 0;
    cast += w;
    const o = i * P;
    for (let j = 0; j < P; j++) votes[j] += us.s[o + j] * w;
  }
  return { pop: people, cast, votes };
}

function settleLabel(id: string, i: number): string | null {
  const k = settlement(id, i);
  if (k === "u") return t("gm.urban");
  if (k === "s") return t("gm.suburban");
  if (k === "r") return t("gm.rural");
  return null;
}

export function kindLabel(k: "r" | "s" | "u"): string {
  return t(k === "u" ? "gm.urban" : k === "s" ? "gm.suburban" : "gm.rural");
}

export function entityFill(r: EntityResult | undefined, parties: PartyDef[], th: Theme) {
  if (!r || r.total === 0 || r.live === "open") return bgTile(th);
  if (r.plurality < 0) {
    const cols = r.tiedParties.map((j) => colorOf(parties[j], th.dark));
    return (g: CanvasRenderingContext2D) => stripes(g, cols.length ? cols : ["#999"], 3);
  }
  const share = r.seats[r.plurality] / r.total;
  if (th.vga) return vgaPair(parties[r.plurality].color)[share >= 0.75 ? 0 : 1];
  return mix(colorOf(parties[r.plurality], th.dark), bgTile(th), 0.38 + 0.62 * Math.min(1, Math.max(0, (share - 0.5) / 0.5)));
}

/** A colour pushed toward the page background (for states that aren't open). */
function faded(f: MapItem["fill"], th: Theme): MapItem["fill"] {
  return typeof f !== "string" ? th.map.fadedTile : fadeColor(f, th);
}

/** Current-scenario shares for every county (fractions), plus plurality index and margin, by each county's own ideology. */
type CountyResult = { s: number[]; w: number; win: number; margin: number; ballots?: number };
/** A county's results, and for counties split between states by moved precincts, each state's part. */
export function allCountyResults(geo: GeoData, run: RunResult, s: Settings): Map<number, CountyResult> & { split?: Map<number, { state: string; r: CountyResult }[]> } {
  const out: Map<number, CountyResult> & { split?: Map<number, { state: string; r: CountyResult }[]> } = new Map();
  const parts = new Map<number, { state: string; r: CountyResult }[]>();
  const eff = withTickets(s);
  const bm = sim.borderMapFor(eff);
  for (const e of run.entities) {
    const fips = ID_TO_FIPS.get(e.id);
    const def = sim.defFor(e.id);
    const edited = !!bm?.changed.has(e.id);
    if (!def || e.live === "open" || (!edited && (!fips || !geo.byState.has(fips)))) continue;
    const cs = sim.countyShares(def, eff, e.shares, geo);
    for (const [ci, v] of cs) {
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
      const r = { ...v, win, margin: top - second };
      (parts.get(ci) ?? parts.set(ci, []).get(ci)!).push({ state: e.id, r });
      // the county as a whole goes to the state that holds it
      if (!out.has(ci) || (bm?.stateOf[ci] ?? null) === e.id) out.set(ci, r);
    }
  }
  for (const [ci, list] of parts) if (list.length > 1) (out.split ??= new Map()).set(ci, list);
  return out;
}

const PIECE0 = 6500; // the parts of counties split between states
/** each state's part of a split county (null until its precincts' shapes load) */
function splitParts(geo: GeoData, bm: BorderMap, ci: number): { state: string; path: Path2D }[] | null {
  const home = FIPS_TO_ID.get(geo.counties[ci]?.state ?? "");
  const u = home ? getUnits(home) : undefined;
  if (!u || !home) return null;
  const owners = new Set<string>();
  // "" is no state: its part stays empty rather than going to a state
  for (let k = 0; k < u.n; k++) if (u.county[k] === ci) owners.add(unitOwner(bm, home, k, ci) ?? "");
  // every precinct moved to one other state: the whole county is that state's
  if (owners.size === 1) {
    const [only] = owners;
    return only !== (bm.stateOf[ci] ?? "") ? [{ state: only, path: countyPaths(geo)[ci] }] : null;
  }
  const out: { state: string; path: Path2D }[] = [];
  for (const state of owners) {
    const path = countyPiece(geo, bm, ci, state);
    if (!path) return null;
    out.push({ state, path });
  }
  return out.length > 1 ? out : null;
}
const splitCache = new Map<string, Set<number>>();
/** counties whose precincts moved states are split: some of them belong to another state */
function splitCounties(bm: BorderMap): Set<number> {
  const hit = splitCache.get(bm.key);
  if (hit) return hit;
  const out = new Set<number>();
  let complete = true;
  for (const [home, moved] of bm.pmoves) {
    const u = getUnits(home);
    if (!u) {
      complete = false;
      continue;
    }
    for (const [k, to] of moved) if (k < u.n && to !== (bm.stateOf[u.county[k]] ?? null)) out.add(u.county[k]);
  }
  if (complete) {
    if (splitCache.size > 20) splitCache.clear();
    splitCache.set(bm.key, out);
  }
  return out;
}
const pieceCache = new Map<string, Path2D | null>();
/** The part of a county a state holds, drawn from the precincts it holds there (null until they load). */
function countyPiece(geo: GeoData, bm: BorderMap, ci: number, state: string): Path2D | null {
  const home = FIPS_TO_ID.get(geo.counties[ci]?.state ?? "");
  if (!home) return null;
  const key = `${bm.key}|${ci}|${state}`;
  if (pieceCache.has(key)) return pieceCache.get(key)!;
  const u = getUnits(home);
  const shapes = getShapes(home);
  if (!u || !shapes) return null;
  const p = new Path2D();
  let any = false;
  for (let k = 0; k < u.n; k++) {
    if (u.county[k] !== ci || (unitOwner(bm, home, k, ci) ?? "") !== state) continue;
    const gi = u.geom[k];
    if (gi < 0 || !shapes[gi]) continue;
    p.addPath(shapes[gi]);
    any = true;
  }
  if (pieceCache.size > 400) pieceCache.clear();
  pieceCache.set(key, any ? p : null);
  return any ? p : null;
}

const outlineCache = new Map<string, Path2D>();
export function stateOutline(geo: GeoData, fips: string): Path2D {
  const hit = outlineCache.get(fips);
  if (hit) return hit;
  const topo = geo.topo as { objects: { counties: unknown } };
  const ml = mesh(topo, topo.objects.counties, (a: { id: string }, b: { id: string }) => (a === b ? a.id.startsWith(fips) : a.id.startsWith(fips) !== b.id.startsWith(fips))) as { coordinates: number[][][] };
  const p = new Path2D();
  for (const line of ml.coordinates) {
    p.moveTo(line[0][0], line[0][1]);
    for (let i = 1; i < line.length; i++) p.lineTo(line[i][0], line[i][1]);
  }
  outlineCache.set(fips, p);
  return p;
}

const countyLineCache = new Map<string, Path2D>();
/** County lines inside one state. */
function countyLines(geo: GeoData, fips: string): Path2D {
  const hit = countyLineCache.get(fips);
  if (hit) return hit;
  const topo = geo.topo as { objects: { counties: unknown } };
  const ml = mesh(topo, topo.objects.counties, (a: { id: string }, b: { id: string }) => a !== b && a.id.startsWith(fips) && b.id.startsWith(fips)) as { coordinates: number[][][] };
  const p = new Path2D();
  for (const line of ml.coordinates) {
    p.moveTo(line[0][0], line[0][1]);
    for (let i = 1; i < line.length; i++) p.lineTo(line[i][0], line[i][1]);
  }
  countyLineCache.set(fips, p);
  return p;
}

export function districtsAvailable(run: RunResult): boolean {
  const withD = run.entities.filter((e) => e.districts && ID_TO_FIPS.has(e.id));
  if (!withD.length || run.pending > 0) return false;
  const total = withD.reduce((a, e) => a + (e.districts?.length ?? 0), 0);
  return total <= 5000 && withD.every((e) => e.drawn);
}

// ── Expanded US ───────────────────────────────────────────────────────────────
const XMAP = EXPANDED_MAP as unknown as { places: { id: string; rings: number[][] }[]; boxes: [number, number, number, number, string][] };
const HAS_PATH = typeof Path2D !== "undefined";
export const EXP = XMAP.places.map((p) => {
  const path = HAS_PATH ? new Path2D() : (null as unknown as Path2D);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const r of p.rings) {
    for (let i = 0; i < r.length; i += 2) {
      const x = r[i] / 10;
      const y = r[i + 1] / 10;
      if (HAS_PATH) {
        if (i) path.lineTo(x, y);
        else path.moveTo(x, y);
      }
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
    if (HAS_PATH) path.closePath();
  }
  return { id: p.id, path, bbox: [x0, y0, x1, y1] as Rect };
});
const EXP_BOXES = XMAP.boxes.map((b) => ({ rect: [b[0], b[1], b[2], b[3]] as Rect, label: b[4] }));
export const EXP_WORLD: Rect = (() => {
  let [x0, y0, x1, y1] = FRAME;
  for (const p of EXP) {
    x0 = Math.min(x0, p.bbox[0]);
    y0 = Math.min(y0, p.bbox[1]);
    x1 = Math.max(x1, p.bbox[2]);
    y1 = Math.max(y1, p.bbox[3]);
  }
  for (const b of EXP_BOXES) {
    x0 = Math.min(x0, b.rect[0]);
    y0 = Math.min(y0, b.rect[1]);
    x1 = Math.max(x1, b.rect[2]);
    y1 = Math.max(y1, b.rect[3]);
  }
  return [x0 - 6, y0 - 6, x1 + 6, y1 + 6];
})();
export const EXP_BY_ID = new Map(EXP.map((p) => [p.id, p]));
setExpandedPlaces(XMAP.places);
/**
 * Expanded places whose precinct units run far out over the sea: Elections
 * Canada's Arctic polling divisions take in whole channels between the islands,
 * Prince Edward Island's reach across the Gulf, and American Samoa's census
 * districts include its territorial waters (13 times its land). Their detail is
 * clipped to the land outline instead.
 */
const CLIP_TO_LAND = new Set(["NT", "PE", "AS"]);
/** islands too small for a border line: drawn with a stroke of their own colour instead */
export const SPECKS = new Set(["GU","AS","AN","BB","DM","GD","KN","LC","VC"]);
/** every other Expanded place's outline, for the borders between provinces */
export const EXP_ALL = (() => {
  if (!HAS_PATH) return null as unknown as Path2D;
  const p = new Path2D();
  for (const e of EXP) if (!SPECKS.has(e.id)) p.addPath(e.path);
  return p;
})();
/** the 50 states' own extent (Alaska's westernmost islands reach past the 975 × 610 frame) */
const usWorldCache = new WeakMap<GeoData, Rect>();
export function usWorld(geo: GeoData): Rect {
  let r = usWorldCache.get(geo);
  if (!r) {
    let [x0, y0, x1, y1] = FRAME;
    for (const b of geo.stateBBox.values()) {
      x0 = Math.min(x0, b[0]);
      y0 = Math.min(y0, b[1]);
      x1 = Math.max(x1, b[2]);
      y1 = Math.max(y1, b[3]);
    }
    r = [x0 - 4, y0 - 4, x1 + 4, y1 + 4];
    usWorldCache.set(geo, r);
  }
  return r;
}

// Alaska on the Expanded map: in its true place it would dwarf everything (and
// cross the date line), so its usual inset moves into a box at the top left,
// beside the Yukon. Hawaii's usual inset now lies on top of Mexico, so it moves
// into a box under the other Pacific insets. A scale and a shift, applied to every shape.
const AK_BOX = EXP_BOXES.find((b) => b.label === "Alaska")?.rect;
const HI_BOX = EXP_BOXES.find((b) => b.label === "Hawaii")?.rect;
/** room for a box's label, in map units (as in tools/prep-expanded.ts) */
const BOX_LABEL = 64;
type Move = { k: number; tx: number; ty: number };
function fitBox(geo: GeoData, fips: string, box: Rect | undefined): Move | null {
  if (!box) return null;
  const b = geo.stateBBox.get(fips);
  if (!b) return null;
  const [x0, y0, x1, y1] = [box[0] + 8, box[1] + BOX_LABEL, box[2] - 8, box[3] - 8];
  const k = Math.min((x1 - x0) / (b[2] - b[0]), (y1 - y0) / (b[3] - b[1]));
  return { k, tx: (x0 + x1) / 2 - (k * (b[0] + b[2])) / 2, ty: (y0 + y1) / 2 - (k * (b[1] + b[3])) / 2 };
}
let akMoveCache: { geo: GeoData; m: Move } | null = null;
let hiMoveCache: { geo: GeoData; m: Move } | null = null;
/** Alaska on the Expanded map, moved into its box at the top left. */
export function akMove(geo: GeoData): Move | null {
  if (akMoveCache?.geo === geo) return akMoveCache.m;
  const m = fitBox(geo, "02", AK_BOX);
  if (!m) return null;
  akMoveCache = { geo, m };
  return m;
}
/** Hawaii on the Expanded map. Its usual inset sits on top of Mexico, so it moves
 *  into a box of its own under the other Pacific insets. */
export function hiMove(geo: GeoData): Move | null {
  if (hiMoveCache?.geo === geo) return hiMoveCache.m;
  const m = fitBox(geo, "15", HI_BOX);
  if (!m) return null;
  hiMoveCache = { geo, m };
  return m;
}
const movedPaths = new WeakMap<Path2D, Path2D>();
export function movePath(p: Path2D, m: Move): Path2D {
  let q = movedPaths.get(p);
  if (!q) {
    q = new Path2D();
    q.addPath(p, new DOMMatrix([m.k, 0, 0, m.k, m.tx, m.ty]));
    movedPaths.set(p, q);
  }
  return q;
}
export const moveRect = (r: Rect, m: Move): Rect => [r[0] * m.k + m.tx, r[1] * m.k + m.ty, r[2] * m.k + m.tx, r[3] * m.k + m.ty];

// ── split precincts: Voronoi slices of the precinct shape ─────────────────────
const sliceCache = new WeakMap<Plan, Map<number, { path: Path2D; district: number }[]>>();
function precinctSlices(plan: Plan, unit: number, polys: Polygon[]): { path: Path2D; district: number }[] {
  let m = sliceCache.get(plan);
  if (!m) sliceCache.set(plan, (m = new Map()));
  const hit = m.get(unit);
  if (hit) return hit;
  const idx: number[] = [];
  for (let i = 0; i < plan.unit.length; i++) if (plan.unit[i] === unit) idx.push(i);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const poly of polys)
    for (const r of poly)
      for (const [x, y] of r) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  for (const i of idx) {
    x0 = Math.min(x0, plan.x[i]);
    y0 = Math.min(y0, plan.y[i]);
    x1 = Math.max(x1, plan.x[i]);
    y1 = Math.max(y1, plan.y[i]);
  }
  const vor = Delaunay.from(idx.map((i) => [plan.x[i], plan.y[i]] as [number, number])).voronoi([x0 - 1, y0 - 1, x1 + 1, y1 + 1]);
  const merged = new Map<number, Path2D>();
  idx.forEach((pi, j) => {
    const cell = vor.cellPolygon(j) as [number, number][] | null;
    if (!cell) return;
    const clipped: Polygon[] = polys.map((poly) => poly.map((r) => clipRing(r, cell)).filter((r) => r.length >= 3)).filter((p) => p.length);
    const d = plan.district[pi];
    merged.set(d, polysPath(clipped, merged.get(d)));
  });
  const out = [...merged].map(([district, path]) => ({ path, district }));
  m.set(unit, out);
  return out;
}

/** District bounding boxes from the plan's nodes. */
const boxCache = new WeakMap<Plan, Rect[]>();
export function districtBoxes(plan: Plan): Rect[] {
  const hit = boxCache.get(plan);
  if (hit) return hit;
  const b: Rect[] = Array.from({ length: plan.n }, () => [Infinity, Infinity, -Infinity, -Infinity]);
  for (let i = 0; i < plan.district.length; i++) {
    const r = b[plan.district[i]];
    if (plan.x[i] < r[0]) r[0] = plan.x[i];
    if (plan.y[i] < r[1]) r[1] = plan.y[i];
    if (plan.x[i] > r[2]) r[2] = plan.x[i];
    if (plan.y[i] > r[3]) r[3] = plan.y[i];
  }
  for (const r of b) {
    // node points sit inside their precincts: pad so the whole district shows
    const pad = Math.max(2, 0.15 * Math.max(r[2] - r[0], r[3] - r[1]));
    r[0] -= pad;
    r[1] -= pad;
    r[2] += pad;
    r[3] += pad;
  }
  boxCache.set(plan, b);
  return b;
}

/**
 * District shapes from each place's real precincts, coloured by the district that holds
 * most of the people in that precinct. Voronoi cells left holes in the Arctic and cut
 * provinces along lines that are not borders.
 * Null while a place's precinct file is still loading.
 */
function heldDistrictPaths(plan: Plan): { d: number; path: Path2D; clip?: Path2D }[] | null {
  const parts = planHeldParts(plan);
  if (!parts?.length) return null;
  let nUnits = plan.district.length;
  for (const part of parts) {
    for (let i = 0; i < part.unitOfRaw.length; i++) if (part.unitOfRaw[i] >= nUnits) nUnits = part.unitOfRaw[i] + 1;
  }
  const ud = unitDistricts(plan, nUnits);
  const merged = new Map<string, Path2D>();
  let painted = 0;
  let waiting = false;
  const snap = plan.x.length > 0 && plan.x.length <= 8000 ? (cx: number, cy: number) => {
    let bd = Infinity;
    let bi = 0;
    for (let i = 0; i < plan.x.length; i++) {
      const dx = plan.x[i] - cx;
      const dy = plan.y[i] - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bd) {
        bd = d2;
        bi = i;
      }
    }
    return plan.district[bi] ?? -1;
  } : null;
  for (const part of parts) {
    ensurePlace(part.place);
    const ad = getAdmin(part.place);
    if (!ad) {
      if (!adminFailed(part.place)) waiting = true;
      continue;
    }
    const clipTo = CLIP_TO_LAND.has(part.place) ? part.place : "";
    for (const pr of ad.precincts) {
      let best = -1;
      let bn = 0;
      const tally = new Map<number, number>();
      for (const k of pr.units) {
        if (k < 0 || k >= part.unitOfRaw.length) continue;
        const u = part.unitOfRaw[k];
        if (u < 0 || u >= ud.length) continue;
        const d = ud[u];
        if (d < 0) continue;
        const w = part.raw.pop[k] > 0 ? part.raw.pop[k] : 1;
        const n = (tally.get(d) ?? 0) + w;
        tally.set(d, n);
        if (n > bn) {
          bn = n;
          best = d;
        }
      }
      if (best < 0 && snap) {
        const cx = (pr.bbox[0] + pr.bbox[2]) / 2;
        const cy = (pr.bbox[1] + pr.bbox[3]) / 2;
        const d = snap(cx, cy);
        if (d >= 0) best = d;
      }
      if (best < 0) continue;
      const key = `${clipTo}|${best}`;
      let path = merged.get(key);
      if (!path) {
        path = new Path2D();
        merged.set(key, path);
      }
      path.addPath(pr.path);
      painted++;
    }
  }
  if (!painted) return waiting ? null : [];
  return [...merged].map(([key, path]) => {
    const bar = key.lastIndexOf("|");
    const place = key.slice(0, bar);
    const d = Number(key.slice(bar + 1));
    const clip = place ? EXP_BY_ID.get(place)?.path : undefined;
    return { d, path, clip };
  });
}

export default function GeoMap({ layer }: { layer: Layer }) {
  const { run, settings } = useContext(RunCtx);
  const selected = useApp((s) => s.selected);
  const view = useUi((u) => u.view);
  const hoverD = useUi((u) => u.hover);
  const zoomed = useUi((u) => u.zoomed);
  const selecting = useUi((u) => u.selecting);
  const picked = useUi((u) => u.focus);
  const g = useGeo();
  const th = useTheme();
  const refs = useMapRef();
  const { lang, pinyin, inscription } = usePrefs();
  const geo = geoRef!;
  const byId = useMemo(() => new Map(run.entities.map((e) => [e.id, e])), [run]);
  const sel = selected ? byId.get(selected) : undefined;
  // edited borders: who holds each county, and an id for every state on the map (new ones too)
  const bm = useMemo(() => sim.borderMapFor(withTickets(settings)), [settings, run]);
  /** land in no state drawn as water (an option of the border editor) */
  const sea = !!bm && !!settings.borders?.sea;
  const ownerOf = (ci: number) => (bm ? (bm.stateOf[ci] ?? "") : (FIPS_TO_ID.get(geo.counties[ci]?.state ?? "") ?? ""));
  const groupIds = useMemo(() => [...ENTITIES.map((e) => e.id), ...(settings.borders?.added ?? []).map((a) => a.id)], [settings.borders]);
  const planOf = (k: string | null) => getPlan(k) ?? (k ? sim.planByKey(k)?.plan : undefined);
  /** an open state whose land the edit changed (or a new one): drawn from its own merged units */
  const edSel = !!selected && !!bm?.changed.has(selected);
  const selFips = selected && !edSel ? ID_TO_FIPS.get(selected) : undefined;
  const isUS = !!selFips && geo.byState.has(selFips);
  // an Expanded-US place with its own precinct-equivalent units
  const xPlace = !!selected && !isUS && !edSel && settings.expanded && MAPPED_PLACES.has(selected);
  const mapped = isUS || xPlace || edSel;
  // voting units and precinct shapes for the open place, and for every country merged into it
  if (settings.expanded && selected && (xPlace || (edSel && !isUS))) {
    ensurePlace(selected);
    getAdmin(selected);
    const xm = settings.borders?.xmoves;
    if (xm) {
      for (const [k, to] of Object.entries(xm)) {
        if (to !== selected) continue;
        const id = k.split(":")[0];
        if (!id || id === selected) continue;
        ensurePlace(id);
        getAdmin(id);
      }
    }
  }
  const edInfo = useMemo(() => (edSel ? sim.unitsFor(selected!, withTickets(settings)) : null), [edSel, selected, settings, run, g.version]);
  const edCounties = useMemo(() => (edSel && bm ? [...(bm.counties.get(selected!) ?? []), ...(bm.partial.get(selected!) ?? [])] : null), [edSel, bm, selected]);
  const edShapes = useMemo(() => (edInfo ? editedShapes(geo, edInfo) : null), [edInfo, geo, g.version]);
  const expanded = settings.expanded;
  /** Alaska's move into its box (Expanded map only) */
  const akM = expanded ? akMove(geo) : null;
  const hiM = expanded ? hiMove(geo) : null;
  const atAK = (fips: string | undefined, p: Path2D) => {
    const m = fips === "02" ? akM : fips === "15" ? hiM : null;
    return m ? movePath(p, m) : p;
  };
  // with most of the world hidden, open on the land that is still there
  const world = useMemo(() => {
    const full = expanded ? EXP_WORLD : usWorld(geo);
    if (!sea) return full;
    const grow = (r: Rect | null, b: readonly number[]): Rect => (r ? [Math.min(r[0], b[0]), Math.min(r[1], b[1]), Math.max(r[2], b[2]), Math.max(r[3], b[3])] : [b[0], b[1], b[2], b[3]]);
    const borders = settings.borders;
    const placeOwned = (id: string) => {
      if (!borders) return true;
      if (expandedOwner(borders, id, "*")) return true;
      const prefix = `${id}:`;
      return Object.entries(borders.xmoves ?? {}).some(([k, to]) => k.startsWith(prefix) && !!to && !borders.removed.includes(to));
    };
    let hidden = false;
    let r: Rect | null = null;
    geo.counties.forEach((c, ci) => {
      const st = ownerOf(ci);
      if (!st && !splitCounties(bm!).has(ci)) {
        hidden = true;
        return;
      }
      let b: readonly number[] = c.bbox;
      const m = c.state === "02" ? akM : c.state === "15" ? hiM : null;
      if (m) b = moveRect(b as Rect, m);
      r = grow(r, b);
    });
    if (expanded) {
      for (const p of EXP) {
        if (!placeOwned(p.id)) {
          hidden = true;
          continue;
        }
        r = grow(r, p.bbox);
      }
    }
    if (!hidden || !r) return full;
    const box: Rect = r;
    const span = Math.max(box[2] - box[0], box[3] - box[1], 1);
    const pad = Math.max(4, span * 0.06);
    return [box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad] as Rect;
  }, [expanded, geo, sea, bm, settings.borders, akM, hiM]);
  const counties = useMemo(() => (layer === "counties" && !selected ? allCountyResults(geo, run, settings) : null), [layer, geo, run, settings, selected]);
  const plan = sel ? planOf(sel.planKey) : undefined;
  const units = edSel ? edInfo?.units : selected && mapped ? getUnits(selected) : undefined;
  // Expanded mode draws districts from the automatic plan, not from g/ precinct shape files.
  const shapes = edSel ? (edShapes?.shapes ?? null) : settings.expanded ? null : mapped && units?.precinct ? getShapes(sel!.id) : null;
  const polys = edSel ? (edShapes?.polys ?? null) : shapes ? getShapePolys(sel!.id) : null;
  // every mapped place can be coloured by its counties or its precincts
  const hasResults = isUS || xPlace || edSel;
  const effView = view === "counties" && hasResults ? "counties" : sel?.districts && (view === "districts" || !hasResults) ? "districts" : "precincts";

  // ── base layer ──
  const baseLayer = useMemo(() => {
    const paths = countyPaths(geo);
    const items: MapItem[] = [];
    const index: { e: EntityResult; d: number }[] = [];
    const pieces: { ci: number; state: string; r?: CountyResult }[] = [];
    const openNational = !selected;
    if (openNational && layer === "districts" && districtsAvailable(run)) {
      for (const e of run.entities) {
        const p = planOf(e.planKey);
        if (!p || !e.districts || !(ID_TO_FIPS.has(e.id) || bm?.changed.has(e.id))) continue;
        const b = index.length;
        e.districts.forEach((_, d) => index.push({ e, d }));
        // an edited state: its own precinct shapes where a county is split
        const edInfoHere = bm?.changed.has(e.id) ? sim.unitsFor(e.id, withTickets(settings)) : null;
        const edShapesHere = edInfoHere ? editedShapes(geo, edInfoHere) : null;
        for (const pc of planPieces(geo, p, edShapesHere?.shapes, bm ? splitCounties(bm) : undefined)) {
          const dr = e.districts[pc.district];
          items.push({ path: atAK(bm?.changed.has(e.id) ? undefined : ID_TO_FIPS.get(e.id), pc.path), id: b + pc.district, fill: dr && dr.winner >= 0 ? marginShade(run.parties[dr.winner], dr.margin, th) : bgTile(th) });
        }
      }
    } else {
      geo.counties.forEach((c, ci) => {
        const st = ownerOf(ci);
        const e = byId.get(st);
        // water: a county wholly in no state isn't drawn
        if (sea && !st && !splitCounties(bm!).has(ci)) return;
        const path = atAK(c.state, paths[ci]);
        if (!openNational) {
          // a county split between states: each state's part in that state's colour
          const parts = bm && splitCounties(bm).has(ci) ? splitParts(geo, bm, ci) : null;
          for (const { state, path: pp } of parts ?? [{ state: st, path }]) {
            if (parts && !state && sea) continue;
            const f = entityFill(byId.get(state), run.parties, th);
            items.push({ path: parts ? atAK(c.state, pp) : pp, id: GROUP0 + Math.max(0, groupIds.indexOf(state)), fill: state === selected ? f : faded(f, th) });
          }
          return;
        }
        if (layer === "counties" && counties) {
          // a county split between states: one county per state's part, drawn from its precincts
          const parts = bm && splitCounties(bm).has(ci) ? splitParts(geo, bm, ci) : null;
          if (parts) {
            const res = counties.split?.get(ci);
            for (const d of parts) {
              if (!d.state) {
                // the part in no state: grey like a county in none, or water
                if (!sea) items.push({ path: atAK(c.state, d.path), id: ci, fill: bgTile(th) });
                continue;
              }
              const r = res?.find((x) => x.state === d.state)?.r ?? (parts.length === 1 ? counties.get(ci) : undefined);
              pieces.push({ ci, state: d.state, r });
              items.push({ path: atAK(c.state, d.path), id: PIECE0 + pieces.length - 1, fill: r ? marginShade(run.parties[r.win], r.margin, th) : bgTile(th) });
            }
            return;
          }
          const r = counties.get(ci);
          items.push({ path, id: ci, fill: r ? marginShade(run.parties[r.win], r.margin, th) : bgTile(th) });
          return;
        }
        // the states map: a split county shows each state's part in that state's colour
        const parts = bm && splitCounties(bm).has(ci) ? splitParts(geo, bm, ci) : null;
        if (parts) {
          for (const d of parts) {
            if (!d.state) {
              // the part in no state: grey like a county in none, or water
              if (!sea) items.push({ path: atAK(c.state, d.path), id: ci, fill: entityFill(undefined, run.parties, th) });
              continue;
            }
            pieces.push({ ci, state: d.state });
            items.push({ path: atAK(c.state, d.path), id: PIECE0 + pieces.length - 1, fill: entityFill(byId.get(d.state), run.parties, th) });
          }
          return;
        }
        items.push({ path, id: ci, fill: entityFill(e, run.parties, th) });
      });
    }
    if (expanded) {
      let xn = 0;
      const xCounties: { place: string; name: string; shares: Float64Array | null; pop: number; cast: number; votes: Float64Array | null }[] = [];
      const countyLayer = openNational && layer === "counties";
      const rolled = new Map<string, { s: Float64Array; w: Float64Array; counted: boolean; t: ArrayLike<number>; pop: ArrayLike<number> } | null>();
      const placeRoll = (id: string, stateShares: number[]) => {
        if (rolled.has(id)) return rolled.get(id) ?? null;
        ensurePlace(id);
        const u = getUnits(id);
        const def = u ? sim.entities.find((x) => x.id === id) : undefined;
        const us = u && def ? sim.unitShares(def, u, withTickets(settings), stateShares) : null;
        const hit = us && u ? { s: us.s, w: us.w, counted: us.counted, t: u.t, pop: u.pop } : null;
        rolled.set(id, hit);
        return hit;
      };
      const expAt = new Map(EXP.map((q, i) => [q.id, i]));
      // districts go on last, so a country merged into this state cannot paint over them
      const districtItems: MapItem[] = [];
      EXP.forEach((p, j) => {
        const borders = settings.borders;
        const own = (region: number | "*", precinct?: number) => (borders ? expandedOwner(borders, p.id, region, precinct) : p.id);
        const split = !!borders?.xmoves && Object.keys(borders.xmoves).some((k) => k.startsWith(`${p.id}:`) && !k.endsWith(":*"));
        if (split) {
          const ad = getAdmin(p.id);
          if (ad?.counties.length) {
            const keys = Object.keys(borders?.xmoves ?? {});
            ad.counties.forEach((c, ci) => {
              const members = keys.some((k) => k.startsWith(`${p.id}:${ci}.`))
                ? ad.precincts.map((pr, pi) => ({ pr, pi })).filter((x) => x.pr.county === ci)
                : [];
              if (members.length && xn + members.length < 1390) {
                for (const x of members) {
                  const id = own(ci, x.pi);
                  if (sea && !id) continue;
                  const ee = id ? byId.get(id) : undefined;
                  const f = entityFill(ee, run.parties, th);
                  items.push({ path: x.pr.path, id: XCO0 + xn, fill: !selected || selected === id ? f : faded(f, th) });
                  xCounties.push({ place: id, name: x.pr.name, shares: null, pop: 0, cast: 0, votes: null });
                  xn++;
                }
                return;
              }
              const id = own(ci);
              if (sea && !id) return;
              const ee = id ? byId.get(id) : undefined;
              const f = entityFill(ee, run.parties, th);
              items.push({ path: c.path, id: XCO0 + xn, fill: !selected || selected === id ? f : faded(f, th) });
              xCounties.push({ place: id, name: c.name, shares: null, pop: 0, cast: 0, votes: null });
              xn++;
            });
            return;
          }
        }
        const holder = own("*");
        // one pick id per state, so a merged country is not a border between its parts
        const pick = holder && expAt.has(holder) ? EXP0 + expAt.get(holder)! : EXP0 + j;
        if (holder !== p.id) {
          if (sea && !holder) return;
          const ee = holder ? byId.get(holder) : undefined;
          const f = entityFill(ee, run.parties, th);
          items.push({ path: p.path, id: pick, fill: !selected || selected === holder ? f : faded(f, th) });
          return;
        }
        const e = byId.get(p.id);
        if (openNational && layer === "districts" && districtsAvailable(run) && e?.districts && e.drawn && e.districts.length > 1) {
          const dp = planOf(e.planKey);
          if (dp && dp.n > 1 && dp.n <= e.districts.length && planHeldParts(dp)) {
            const cells = heldDistrictPaths(dp);
            if (cells && cells.length) {
              const b = index.length;
              e.districts.forEach((_, d) => index.push({ e, d }));
              // land under the precincts, so a gap is grey instead of a hole in the ocean
              const under = holder ? byId.get(holder) : e;
              items.push({ path: p.path, id: b, fill: entityFill(under, run.parties, th) });
              for (const it of cells) {
                const dr = e.districts![it.d];
                districtItems.push({ path: it.path, id: b + it.d, fill: dr && dr.winner >= 0 ? marginShade(run.parties[dr.winner], dr.margin, th) : bgTile(th), clip: it.clip });
              }
              return;
            }
          }
        }
        if (countyLayer) {
          const ad = getAdmin(p.id);
          if (ad && ad.counties.length) {
            const hit = e ? placeRoll(p.id, e.shares) : null;
            const P = run.parties.length;
            ad.counties.forEach((c, ci) => {
              let shares: Float64Array | null = null;
              let pop = 0;
              let cast = 0;
              let votes: Float64Array | null = null;
              let fill: MapItem["fill"] = entityFill(e, run.parties, th);
              if (hit) {
                const members: number[] = [];
                for (const pr of ad.precincts) if (pr.county === ci) for (const i of pr.units) members.push(i);
                shares = rollShares(hit.t, hit.pop, hit.s, members, P);
                const abs = rollAbs(hit, hit.pop, members, P);
                pop = abs.pop;
                cast = abs.cast;
                votes = abs.votes;
                fill = shadeShares(shares, run.parties, th);
              }
              items.push({ path: c.path, id: XCO0 + xn, fill });
              xCounties.push({ place: p.id, name: c.name, shares, pop, cast, votes });
              xn++;
            });
            return;
          }
        }
        const f = entityFill(e, run.parties, th);
        items.push({ path: p.path, id: pick, fill: !selected || selected === p.id ? f : faded(f, th) });
      });
      // close the crack where one land border was traced twice, when one state holds both sides
      const hold = (id: string) => (settings.borders ? expandedOwner(settings.borders, id, "*") || "" : id);
      for (const br of expandedBridges(hold)) {
        const ee = byId.get(br.owner);
        const f = entityFill(ee, run.parties, th);
        items.push({ path: br.path, id: -1, fill: !selected || selected === br.owner ? f : faded(f, th), grow: 18 });
      }
      items.push(...districtItems);
      return { items, index, xCounties, pieces };
    }
    return { items, index, pieces, xCounties: [] as { place: string; name: string; shares: Float64Array | null; pop: number; cast: number; votes: Float64Array | null }[] };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo, layer, run, th, byId, counties, selected, expanded, akM, hiM, g.version, bm, sea]);

  /** the open state's part of a split county: its precincts there, the whole county when it holds them
   *  all, nothing when it holds none (the shapes still loading: the whole county) */
  const ownPart = (ci: number): Path2D | null => {
    const parts = bm ? splitParts(geo, bm, ci) : null;
    if (parts) return parts.find((p) => p.state === selected)?.path ?? null;
    const home = FIPS_TO_ID.get(geo.counties[ci]?.state ?? "");
    const u = home ? getUnits(home) : undefined;
    if (u && home && bm) {
      let mine = false;
      for (let k = 0; k < u.n && !mine; k++) if (u.county[k] === ci && unitOwner(bm, home, k, ci) === selected) mine = true;
      if (!mine) return null;
    }
    return countyPaths(geo)[ci];
  };
  // ── the open state's detail ──
  const detailRaw = useMemo(() => {
    if (!sel || !mapped) return null;
    const P = run.parties.length;
    if (effView === "districts" && sel.districts && plan) {
      const fill = (d: number) => {
        const dr = sel.districts![d];
        return dr && dr.winner >= 0 ? marginShade(run.parties[dr.winner], dr.margin, th) : bgTile(th);
      };
      const items: MapItem[] = [];
      // an edited state: every unit has a shape of its own (its precinct, or its county when it has
      // none), so its districts follow the land it really holds, not whole counties
      const byUnit = !!(edSel && shapes && polys && units && shapes.length === units.n);
      if ((plan.precinct && shapes && polys && units?.precinct) || byUnit) {
        const ud = unitDistricts(plan, units!.n);
        // split precincts: units in more than one district
        const parts = new Uint16Array(units!.n);
        for (let j = 0; j < plan.pDist.length; j++) parts[plan.pUnit[j]]++;
        const fallback = new Set<number>();
        for (let i = 0; i < units!.n; i++) {
          const g = byUnit ? i : units!.geom[i];
          if (g < 0) {
            fallback.add(units!.county[i]);
            continue;
          }
          if (parts[i] > 1) {
            for (const sl of precinctSlices(plan, i, polys![g])) items.push({ path: sl.path, id: DETAIL0 + sl.district, fill: fill(sl.district) });
          } else {
            const d = ud[i] >= 0 ? ud[i] : 0;
            items.push({ path: shapes![g], id: DETAIL0 + d, fill: fill(d) });
          }
        }
        if (fallback.size) for (const pc of planPieces(geo, plan)) if (fallback.has(pc.county)) items.push({ path: pc.path, id: DETAIL0 + pc.district, fill: fill(pc.district) });
        return { items, kind: "districts" as const, level: "precincts" as const };
      }
      if (planHeldParts(plan)) {
        const cells = heldDistrictPaths(plan);
        if (cells && cells.length) {
          return { items: cells.map((it) => ({ path: it.path, id: DETAIL0 + it.d, fill: fill(it.d), clip: it.clip })), kind: "districts" as const, level: "counties" as const };
        }
        return null;
      }
      if (!isUS && !edSel) {
        return null; // shapes still loading
      }
      for (const pc of planPieces(geo, plan)) items.push({ path: pc.path, id: DETAIL0 + pc.district, fill: fill(pc.district) });
      return { items, kind: "districts" as const, level: "counties" as const };
    }
    if (effView === "districts" && sel.districts) return null; // still drawing
    // county results: the state's own counties, or an expanded place's level-1 divisions
    if (effView === "counties") {
      if (edSel && edCounties) {
        const cres = allCountyResults(geo, { ...run, entities: [sel] }, settings);
        const cPaths = countyPaths(geo);
        // a county split with another state: only this state's part of it
        const split = bm ? splitCounties(bm) : null;
        const items: MapItem[] = [];
        for (const ci of edCounties) {
          const r = cres.get(ci);
          const path = split?.has(ci) ? ownPart(ci) : cPaths[ci];
          if (path) items.push({ path, id: DETAIL0 + ci, fill: r ? marginShade(run.parties[r.win], r.margin, th) : bgTile(th) });
        }
        return { items, kind: "counties" as const, cres };
      }
      if (isUS && selFips) {
        const cres = allCountyResults(geo, { ...run, entities: [sel] }, settings);
        const cPaths = countyPaths(geo);
        const items: MapItem[] = (geo.byState.get(selFips) ?? []).map((ci) => {
          const r = cres.get(ci);
          return { path: cPaths[ci], id: DETAIL0 + ci, fill: r ? marginShade(run.parties[r.win], r.margin, th) : bgTile(th) };
        });
        return { items, kind: "counties" as const, cres };
      }
      if (xPlace && selected) {
        ensurePlace(selected);
        const ad = getAdmin(selected);
        if (ad && units) {
          const selDef = sim.entities.find((x) => x.id === sel.id);
          if (selDef) {
            const us = sim.unitShares(selDef, units, withTickets(settings), sel.shares);
            const shares: Float64Array[] = [];
            const stats: { pop: number; cast: number; votes: Float64Array | null }[] = [];
            const items: MapItem[] = ad.counties.map((c, ci) => {
              const members: number[] = [];
              for (const pr of ad.precincts) if (pr.county === ci) for (const i of pr.units) members.push(i);
              const sh = rollShares(units.t, units.pop, us.s, members, P);
              shares.push(sh);
              stats.push(rollAbs(us, units.pop, members, P));
              return { path: c.path, id: DETAIL0 + ci, fill: shadeShares(sh, run.parties, th) };
            });
            return { items, kind: "xcounties" as const, shares, stats, admin: ad };
          }
        }
        if (!adminFailed(selected)) return null;
      }
    }
    // an expanded place's level-2 divisions, coloured from the units inside them
    if (xPlace && selected) {
      ensurePlace(selected);
      const ad = getAdmin(selected);
      if (ad && units) {
        const selDef = sim.entities.find((x) => x.id === sel.id);
        if (selDef) {
          const us = sim.unitShares(selDef, units, withTickets(settings), sel.shares);
          const shares: Float64Array[] = [];
          const stats: { pop: number; cast: number; votes: Float64Array | null }[] = [];
          const items: MapItem[] = ad.precincts.map((pr) => {
            const sh = rollShares(units.t, units.pop, us.s, pr.units, P);
            shares.push(sh);
            stats.push(rollAbs(us, units.pop, pr.units, P));
            return { path: pr.path, id: DETAIL0 + shares.length - 1, fill: shadeShares(sh, run.parties, th) };
          });
          return { items, kind: "admins" as const, shares, P, admin: ad, stats };
        }
      }
      if (!adminFailed(selected)) return null;
    }
    // precinct (or county) results
    const selDef = sim.defFor(sel.id);
    if (units?.precinct && shapes && selDef) {
      const us = sim.unitShares(selDef, units, withTickets(settings), sel.shares);
      const cPaths = countyPaths(geo);
      const items: MapItem[] = [];
      for (let i = 0; i < units.n; i++) {
        let win = 0;
        let top = -1;
        let second = 0;
        for (let j = 0; j < P; j++) {
          const x = us.s[i * P + j];
          if (x > top) {
            second = Math.max(second, top);
            top = x;
            win = j;
          } else if (x > second) second = x;
        }
        items.push({ path: units.geom[i] >= 0 ? shapes[units.geom[i]] : cPaths[units.county[i]], id: DETAIL0 + i, fill: marginShade(run.parties[win], top - second, th) });
      }
      return { items, kind: "precincts" as const, us, P };
    }
    if ((!selFips || !isUS) && !edCounties) return null;
    const cres = allCountyResults(geo, { ...run, entities: [sel] }, settings);
    const cPaths = countyPaths(geo);
    // a county split with another state: only this state's part of it
    const split = edCounties && bm ? splitCounties(bm) : null;
    const items: MapItem[] = [];
    for (const ci of edCounties ?? geo.byState.get(selFips!) ?? []) {
      const r = cres.get(ci);
      const path = split?.has(ci) ? ownPart(ci) : cPaths[ci];
      if (path) items.push({ path, id: DETAIL0 + ci, fill: r ? marginShade(run.parties[r.win], r.margin, th) : bgTile(th) });
    }
    return { items, kind: "counties" as const, cres };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, isUS, mapped, selFips, effView, plan, shapes, polys, units, run, settings, th, geo, g.version, edSel, edCounties, bm]);
  const insetM = selFips === "02" ? akM : selFips === "15" ? hiM : null;
  const detailLayer = useMemo(
    () => (detailRaw && insetM ? { ...detailRaw, items: detailRaw.items.map((it) => ({ ...it, path: movePath(it.path, insetM) })) } : detailRaw),
    [detailRaw, insetM],
  );

  const m = akM ? meshesWithoutAlaska(geo) : meshes(geo);
  /** precincts moved between states: an open state drawn from its precincts is outlined round them
   *  (a halo), since its county outline no longer follows its edge */
  const pHalo = false; // the open edited state's outline comes from its precincts (ownedLines with splitLines)
  /** where precincts split counties between states: the state lines through and round them */
  const splitLines = useMemo(() => {
    if (!bm || !bm.pmoves.size) return null;
    return splitStateLines(geo, bm, (ci) => FIPS_TO_ID.get(geo.counties[ci]?.state ?? ""), getUnits, (h) => {
      getShapes(h);
      return getShapePolys(h);
    });
  }, [bm, geo, g.version]);
  const lines = useMemo(() => {
    const look = th.map.look;
    const border = { color: !selected && layer === "states" ? th.map.gap : inkA(th, 0.45), width: !selected && layer === "states" ? (look?.border ?? 1.2) : 0.7 };
    const coast = look?.coast ?? { color: inkA(th, 0.45), width: 0.7 };
    const wet = sea ? seaLines(geo, bm!.stateOf, bm!.key, !!akM, splitLines) : null;
    const l = [
      { path: wet ? wet.borders : bm ? editedStateLines(geo, bm.stateOf, bm.key, !!akM, splitLines) : m.states, ...border },
      { path: wet ? wet.coast : m.nation, ...coast },
    ];
    if (expanded) {
      const placeOwned = (id: string) => {
        if (!settings.borders) return true;
        if (expandedOwner(settings.borders, id, "*")) return true;
        const prefix = `${id}:`;
        return Object.entries(settings.borders.xmoves ?? {}).some(([k, to]) => k.startsWith(prefix) && !!to && !settings.borders!.removed.includes(to));
      };
      // same rule as the US: a line where the owner changes, a coast on the outside.
      // A merged country is one owner, so the old borders between its parts are not drawn.
      const hold = (id: string) => (settings.borders ? expandedOwner(settings.borders, id, "*") || "" : id);
      const xl = expandedLines(hold, sea, selected && !xPlace ? selected : null);
      l.push({ path: xl.borders, ...border });
      l.push({ path: xl.coast, ...coast });
      if (xl.outline && !(plan && (planHeldParts(plan)?.length ?? 0) > 1)) l.push({ path: xl.outline, color: inkRGB(th), width: 1.6 });
      const akOwned = !sea || geo.counties.some((c, i) => c.state === "02" && !!ownerOf(i));
      const hiOwned = !sea || geo.counties.some((c, i) => c.state === "15" && !!ownerOf(i));
      for (const id of SPECKS) {
        if (sea && !placeOwned(id)) continue;
        const f = entityFill(byId.get(id), run.parties, th);
        const p = EXP_BY_ID.get(id);
        if (p && typeof f === "string") l.push({ path: p.path, color: !selected || selected === id ? f : faded(f, th) as string, width: 2.5 });
      }
      if (akM && akOwned) l.push({ path: movePath(stateOutline(geo, "02"), akM), ...coast });
      if (hiM && hiOwned) l.push({ path: movePath(stateOutline(geo, "15"), hiM), ...coast });
    } else {
      if (akM) l.push({ path: movePath(stateOutline(geo, "02"), akM), ...coast });
      if (hiM) l.push({ path: movePath(stateOutline(geo, "15"), hiM), ...coast });
    }
    if (selFips && isUS && !pHalo) l.push({ path: atAK(selFips, stateOutline(geo, selFips)), color: inkRGB(th), width: 2 });
    if (edSel && bm && isUS) l.push({ path: ownedLines(geo, bm.stateOf, bm.key, selected!, splitLines).outline, color: inkRGB(th), width: 2 });
    return l;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m, layer, th, selFips, isUS, geo, selected, expanded, akM, hiM, byId, run, xPlace, pHalo, splitLines, sea, bm]);
  /** an open Expanded place drawn from its own precincts: outlined by a halo round them */
  const xDetail = xPlace && !!detailLayer?.items.length;
  /** …or, for a place clipped to its land, by that land outline */
  const xClip = xDetail && CLIP_TO_LAND.has(selected!) ? (EXP_BY_ID.get(selected!)?.path ?? null) : null;
  const landClip = xClip ?? (settings.expanded && xPlace && effView === "districts" && plan ? (EXP_BY_ID.get(selected!)?.path ?? null) : null);
  const detailLines = useMemo(() => {
    if (selFips && isUS) return pHalo ? [] : [{ path: atAK(selFips, countyLines(geo, selFips)), color: th.map.soft, width: 0.6 }, { path: atAK(selFips, stateOutline(geo, selFips)), color: inkRGB(th), width: 1.6 }];
    if (edSel && bm && !(plan && planHeldParts(plan))) {
      const o = ownedLines(geo, bm.stateOf, bm.key, selected!, splitLines);
      return [{ path: o.inner, color: th.map.soft, width: 0.6 }, { path: o.outline, color: inkRGB(th), width: 1.6 }];
    }
    if (xPlace && selected && effView !== "districts") {
      const ad = getAdmin(selected);
      if (ad) {
        const counties = new Path2D();
        for (const c of ad.counties) counties.addPath(c.path);
        const lines = [{ path: counties, color: th.map.soft, width: 1.15 }];
        if (CLIP_TO_LAND.has(selected)) {
          const land = EXP_BY_ID.get(selected);
          if (land) lines.push({ path: land.path, color: inkRGB(th), width: 1.2 });
        }
        return lines;
      }
    }
    // the simple outline only while the precincts load (it is coarser than they are)
    const ex = xPlace && (!xDetail || landClip) && selected ? EXP_BY_ID.get(selected) : undefined;
    return ex ? [{ path: ex.path, color: inkRGB(th), width: 1.2 }] : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo, selFips, isUS, xPlace, xDetail, xClip, selected, th, akM, hiM, effView, g.version, edSel, bm, pHalo, splitLines]);

  const focus: Rect | null = useMemo(() => {
    if (!selected) return null;
    if (edSel && edCounties?.length) {
      if (effView === "districts" && zoomed !== null && plan && zoomed < plan.n) return districtBoxes(plan)[zoomed];
      let r: Rect = [Infinity, Infinity, -Infinity, -Infinity];
      for (const ci of edCounties) {
        const b = geo.counties[ci]?.bbox;
        if (!b) continue;
        r = [Math.min(r[0], b[0]), Math.min(r[1], b[1]), Math.max(r[2], b[2]), Math.max(r[3], b[3])];
      }
      if (r[0] === Infinity) return null;
      return r;
    }
    if (isUS && selFips) {
      const zoomDistrict = effView === "districts" && zoomed !== null && plan && zoomed < plan.n;
      const r: Rect = zoomDistrict ? districtBoxes(plan!)[zoomed!] : (geo.stateBBox.get(selFips)!.slice(0, 4) as Rect);
      const m = selFips === "02" ? akM : selFips === "15" ? hiM : null;
      return m ? moveRect(r, m) : r;
    }
    if (xPlace && effView === "districts" && zoomed !== null && plan && zoomed < plan.n) return districtBoxes(plan)[zoomed];
    if (expanded && selected && !isUS) {
      if (effView === "districts" && zoomed !== null && plan && zoomed < plan.n) return districtBoxes(plan)[zoomed];
      const borders = settings.borders;
      const holds = (id: string) => {
        if (!borders) return id === selected;
        if (expandedOwner(borders, id, "*") === selected) return true;
        const prefix = `${id}:`;
        return id === selected || Object.entries(borders.xmoves ?? {}).some(([k, to]) => k.startsWith(prefix) && to === selected);
      };
      let r: Rect | null = null;
      for (const p of EXP) {
        if (!holds(p.id)) continue;
        const b = p.bbox;
        r = r ? [Math.min(r[0], b[0]), Math.min(r[1], b[1]), Math.max(r[2], b[2]), Math.max(r[3], b[3])] : [b[0], b[1], b[2], b[3]];
      }
      if (r) return r;
    }
    const ex = EXP_BY_ID.get(selected);
    return ex && expanded ? ex.bbox : null;
  }, [selected, isUS, xPlace, selFips, geo, expanded, zoomed, plan, akM, hiM, effView, edSel, edCounties, settings.borders]);

  const hlD = hoverD ?? zoomed;
  const focusId = (() => {
    if (!picked || !selected || !detailLayer) return null;
    if (picked.kind === "district" && detailLayer.kind === "districts") return DETAIL0 + picked.n;
    if (picked.kind === "county" && (detailLayer.kind === "counties" || detailLayer.kind === "xcounties")) return DETAIL0 + picked.n;
    if (picked.kind === "precinct" && detailLayer.kind === "precincts" && picked.n >= 0) return DETAIL0 + picked.n;
    // an expanded place's precinct is a group of voting units; its focus index is -(group + 2)
    if (picked.kind === "precinct" && detailLayer.kind === "admins" && picked.n <= -2) return DETAIL0 + (-picked.n - 2);
    return null;
  })();
  const highlight = useMemo(() => {
    const ids = new Set<number>();
    if (hlD !== null && detailLayer?.kind === "districts") ids.add(DETAIL0 + hlD);
    if (focusId !== null) ids.add(focusId);
    return ids.size ? { ids, color: inkRGB(th) } : null;
  }, [hlD, focusId, detailLayer, th]);
  const borders = (detailLayer?.kind === "districts" || detailLayer?.kind === "admins" || detailLayer?.kind === "xcounties" || (!selected && layer === "districts" && districtsAvailable(run))) ? { color: th.map.gap } : null;

  /** Decision Maker: a results table per state (candidates or parties, votes, share, seats). */
  const stateTable = (e: EntityResult) => {
    const fips = ID_TO_FIPS.get(e.id);
    return (
      <div className="dtip">
        <b className="dtip-head">
          {e.name} · {t(settings.chamber === "president" ? "n.ev" : "n.seats", { n: e.total })}
        </b>
        <ResultTable shares={e.shares} seats={e.seats} votes={e.counted} turnout={!e.counted && fips ? geo.stateVotes.get(fips)?.[2] : undefined} parties={run.parties} settings={settings} winner={e.plurality} />
      </div>
    );
  };

  const stateTip = (e: EntityResult) => th.id === "ddhq" ? stateTable(e) : (
    <>
      <b>{e.name}</b>
      <span>
        {t(settings.chamber === "president" ? "n.ev" : "n.seats", { n: e.total })}
      </span>
      {e.seats
        .map((v, j) => [v, j])
        .filter(([v]) => v > 0)
        .sort((x, y) => y[0] - x[0])
        .slice(0, 4)
        .map(([v, j]) => (
          <span key={j} className="tip-row">
            <i style={{ background: colorOf(run.parties[j], th.dark) }} />
            {run.parties[j].short} {fmt(v)}{e.counted ? ` · ${fmt(e.counted[j])}` : ""} <em>{pct(e.shares[j])}</em>
          </span>
        ))}
      {(() => {
        const st = settings.expanded ? statusOf(e.id, decadeOf(settings.decade).id) : null;
        return st ? <span className="tip-status">{t("exp.then", { status: t(`exp.st.${st}` as Key) })}</span> : null;
      })()}
      {!selected && <span className="tip-hint">{t("gm.clickOpen")}</span>}
    </>
  );
  const rows = (s: ArrayLike<number>, off: number, P: number, ballots?: ArrayLike<number> | null) =>
    Array.from({ length: P }, (_, j) => [s[off + j], j] as [number, number])
      .filter(([x]) => x > 0.005)
      .sort((a, b) => b[0] - a[0])
      .slice(0, 3)
      .map(([x, j]) => (
        <span key={j} className="tip-row">
          <i style={{ background: colorOf(run.parties[j], th.dark) }} />
          {run.parties[j].short}
          {ballots ? ` ${fmt(ballots[j])}` : ""} <em>{pct(x * 100)}</em>
        </span>
      ));

  const tip = (id: number) => {
    if (id >= DETAIL0 && sel && detailLayer) {
      const k = id - DETAIL0;
      if (detailLayer.kind === "districts") {
        const dr = sel.districts?.[k];
        const comps = settings.advanced && plan && units ? sim.planComps(plan, units) : null;
        return dr ? (
          <>
            <DistrictTip name={`${sel.name} ${fmt(k + 1)}`} dr={dr} parties={run.parties} pop={plan?.dPop[k]} />
            {comps && <Makeup comp={comps.subarray(k * NCAT, k * NCAT + NCAT)} />}
          </>
        ) : null;
      }
      if (detailLayer.kind === "admins") {
        const pr = detailLayer.admin.precincts[k];
        if (!pr) return null;
        const county = detailLayer.admin.counties[pr.county]?.name ?? "";
        const sh = detailLayer.shares[k];
        const st = detailLayer.stats[k];
        return (
          <>
            <b>{featureName(pr.name)}</b>
            {county ? <span>{featureName(county)}</span> : null}
            <span>{kindLabel(pr.kind)}</span>
            {st && st.pop > 0 ? <span>{t("gm.people", { n: st.pop })}</span> : null}
            {st?.votes ? <span>{t("gm.ballots", { n: st.cast })}</span> : null}
            {sh && rows(sh, 0, sh.length, st?.votes)}
          </>
        );
      }
      if (detailLayer.kind === "precincts" && units) {
        const c = geo.counties[units.county[k]];
        const cname = featureName(c?.name ?? "?");
        const uname = units.names?.[k];
        const region = units.regions ? units.regions[-2 - units.county[k]] : "";
        const title = units.names
          ? `${featureName(uname || t("gm.unit"))}${region ? `, ${featureName(region)}` : ""}`
          : units.geom[k] >= 0
            ? t("gm.precinctIn", { county: cname })
            : t("gm.countyResult", { county: cname });
        const cls = settleLabel(sel.id, k);
        const cast = detailLayer.us.counted ? detailLayer.us.w[k] : 0;
        const ballots = detailLayer.us.counted
          ? Array.from({ length: detailLayer.P }, (_, j) => detailLayer.us.s[k * detailLayer.P + j] * cast)
          : null;
        return (
          <>
            <b>{title}</b>
            {cls ? <span>{cls}</span> : null}
            <span>{t("gm.people", { n: units.pop[k] })}</span>
            <span>
              {t("gm.votesIn", { n: units.t[k], year: fmt(units.names ? 2021 : 2024) })}
            </span>
            {ballots ? <span>{t("gm.ballots", { n: cast })}</span> : null}
            {rows(detailLayer.us.s, k * detailLayer.P, detailLayer.P, ballots)}
            {c && <Makeup comp={countyComposition(c.fips, decadeOf(settings.decade).id)} />}
          </>
        );
      }
      if (detailLayer.kind === "counties") {
        const c = geo.counties[k];
        const r = detailLayer.cres.get(k);
        return c && r ? (
          <>
            <b>{featureName(c.name)}</b>
            <span>{t("gm.people2020", { n: c.pop })}</span>
            {r.ballots != null ? <span>{t("gm.ballots", { n: r.ballots })}</span> : null}
            {rows(r.s, 0, r.s.length, r.ballots != null ? r.s.map((x) => x * r.ballots!) : null)}
            <Makeup comp={countyComposition(c.fips, decadeOf(settings.decade).id)} />
          </>
        ) : null;
      }
      if (detailLayer.kind === "xcounties") {
        const c = detailLayer.admin.counties[k];
        const sh = detailLayer.shares[k];
        const st = detailLayer.stats[k];
        return c ? (
          <>
            <b>{featureName(c.name)}</b>
            {st && st.pop > 0 ? <span>{t("gm.people", { n: st.pop })}</span> : null}
            {st?.votes ? <span>{t("gm.ballots", { n: st.cast })}</span> : null}
            {sh && rows(sh, 0, sh.length, st?.votes)}
          </>
        ) : null;
      }
      return null;
    }
    if (id >= PIECE0 && id < DETAIL0 && !selected) {
      const pc = baseLayer.pieces[id - PIECE0];
      const c = pc && geo.counties[pc.ci];
      if (!pc || !c) return null;
      const r = pc.r;
      if (!r) {
        const e = byId.get(pc.state);
        return e ? stateTip(e) : null;
      }
      return (
        <>
          <b>
            {featureName(c.name)}, {placeShort(pc.state)}
          </b>
          {r.ballots != null ? <span>{t("gm.ballots", { n: r.ballots })}</span> : null}
          {rows(r.s, 0, r.s.length, r.ballots != null ? r.s.map((x) => x * r.ballots!) : null)}
        </>
      );
    }
    if (id >= GROUP0) {
      const e = byId.get(ENTITIES[id - GROUP0]?.id ?? "");
      return e ? stateTip(e) : null;
    }
    if (id >= XCO0) {
      const xc = baseLayer.xCounties[id - XCO0];
      if (!xc) return null;
      const e = byId.get(xc.place);
      return (
        <>
          <b>
            {featureName(xc.name)}
            {e ? `, ${placeShort(e.id)}` : ""}
          </b>
          {xc.pop > 0 ? <span>{t("gm.people", { n: xc.pop })}</span> : null}
          {xc.votes ? <span>{t("gm.ballots", { n: xc.cast })}</span> : null}
          {xc.shares && rows(xc.shares, 0, xc.shares.length, xc.votes)}
          <span className="tip-hint">{t("gm.clickOpen")}</span>
        </>
      );
    }
    if (id >= EXP0) {
      const pid = EXP[id - EXP0]?.id ?? "";
      const own = pid && settings.borders ? expandedOwner(settings.borders, pid, "*") : pid;
      const e = byId.get(own || "");
      return e ? stateTip(e) : null;
    }
    if (!selected && layer === "districts" && districtsAvailable(run)) {
      const it = baseLayer.index[id];
      if (!it) return null;
      return <DistrictTip name={`${it.e.name} ${fmt(it.d + 1)}`} dr={it.e.districts![it.d]} parties={run.parties} />;
    }
    const c = geo.counties[id];
    const e = c && byId.get(ownerOf(id));
    if (!e) return null;
    if (layer === "counties" && counties) {
      const r = counties.get(id);
      return r ? (
        <>
          <b>
            {featureName(c.name)}, {placeShort(e.id)}
          </b>
          <span>{t("gm.people2020", { n: c.pop })}</span>
          {r.ballots != null ? <span>{t("gm.ballots", { n: r.ballots })}</span> : null}
          {rows(r.s, 0, r.s.length, r.ballots != null ? r.s.map((x) => x * r.ballots!) : null)}
          <Makeup comp={countyComposition(c.fips, decadeOf(settings.decade).id)} />
        </>
      ) : null;
    }
    return stateTip(e);
  };

  const onPick = (id: number) => {
    if (settings.advanced && selecting) {
      // same id ranges as the ordinary click below, highest first
      if (selecting === "state" && id < DETAIL0) {
        let st: string | undefined;
        if (id >= PIECE0) st = baseLayer.pieces[id - PIECE0]?.state;
        else if (id >= GROUP0) st = groupIds[id - GROUP0];
        else if (id >= XCO0) st = baseLayer.xCounties[id - XCO0]?.place;
        else if (id >= EXP0) {
          const pid = EXP[id - EXP0]?.id;
          st = pid && settings.borders ? expandedOwner(settings.borders, pid, "*") || undefined : pid;
        }
        else if (!selected) st = ownerOf(id) || undefined;
        if (st && byId.has(st)) {
          uiSound("click");
          setUi({ zoomed: null, hover: null, focus: { kind: "state", n: 0 }, selecting: null });
          select(st);
          return;
        }
      }
      if (id >= DETAIL0 && selected) {
        const n = id - DETAIL0;
        const kind = detailLayer?.kind;
        const hit =
          (selecting === "district" && kind === "districts") ||
          (selecting === "county" && (kind === "counties" || kind === "xcounties")) ||
          (selecting === "precinct" && (kind === "precincts" || kind === "admins"));
        if (hit) {
          uiSound("click");
          // an expanded precinct shape covers several voting units; remember the shape, not one unit
          const pickedN = kind === "admins" ? -(n + 2) : n;
          setUi({ focus: { kind: selecting, n: pickedN }, hover: selecting === "district" ? n : null });
          return;
        }
      }
      if (!selected && selecting === "county" && layer === "counties") {
        let st: string | undefined;
        let ci: number | undefined;
        if (id >= PIECE0 && id < DETAIL0) {
          const pc = baseLayer.pieces[id - PIECE0];
          st = pc?.state;
          ci = pc?.ci;
        } else if (id >= XCO0 && id < GROUP0) {
          const xc = baseLayer.xCounties[id - XCO0];
          st = xc?.place;
          ci = id - XCO0;
        } else if (id < EXP0) {
          st = ownerOf(id) || undefined;
          ci = id;
        }
        if (st && ci !== undefined && byId.has(st)) {
          uiSound("click");
          setUi({ focus: { kind: "county", n: ci }, view: "counties", zoomed: null, hover: null });
          select(st);
          return;
        }
      }
      if (!selected && selecting === "district" && layer === "districts" && districtsAvailable(run) && id < EXP0) {
        const it = baseLayer.index[id];
        if (it) {
          uiSound("click");
          setUi({ focus: { kind: "district", n: it.d }, view: "districts", zoomed: null, hover: it.d });
          select(it.e.id);
          return;
        }
      }
    }
    if (id >= DETAIL0) {
      if (detailLayer?.kind === "districts") {
        uiSound(id - DETAIL0 === zoomed ? "back" : "click");
        setUi({ zoomed: id - DETAIL0 === zoomed ? null : id - DETAIL0 });
      }
      return;
    }
    let st: string | undefined;
    if (id >= PIECE0 && !selected) st = baseLayer.pieces[id - PIECE0]?.state;
    else if (id >= GROUP0) st = groupIds[id - GROUP0];
    else if (id >= XCO0) st = baseLayer.xCounties[id - XCO0]?.place;
    else if (id >= EXP0) {
      const pid = EXP[id - EXP0]?.id;
      st = pid && settings.borders ? expandedOwner(settings.borders, pid, "*") || undefined : pid;
    }
    else if (!selected && layer === "districts" && districtsAvailable(run)) st = baseLayer.index[id]?.e.id;
    else st = ownerOf(id) || undefined;
    if (st && byId.has(st)) {
      uiSound(st === selected ? "back" : "click");
      setUi({ zoomed: null, hover: null });
      select(st === selected ? null : st);
    }
  };

  const adminView = xPlace && effView !== "districts";
  const heldWaiting = !!(settings.expanded && selected && effView === "districts" && plan && planHeldParts(plan)?.some((p) => !getAdmin(p.place) && !adminFailed(p.place)));
  const note = settings.expanded
    ? heldWaiting
      ? t("gm.loadingShapes")
      : sel && mapped && effView === "districts" && sel.districts && !plan
        ? t("gm.loadingDistricts")
        : null
    : sel && mapped && !units
      ? t("gm.loadingUnits")
      : adminView && selected && !getAdmin(selected) && !adminFailed(selected)
        ? t("gm.loadingShapes")
        : sel && mapped && effView === "districts" && sel.districts && !plan
          ? t("gm.loadingDistricts")
          : sel && mapped && effView !== "counties" && !adminView && units?.precinct && !shapes
            ? t("gm.loadingShapes")
            : null;

  const showDistricts = !!sel?.districts;
  const showCounties = isUS || xPlace || edSel;
  const showPrecincts = xPlace || !!units?.precinct || (isUS && !units);
  const modeCount = (showDistricts ? 1 : 0) + (showCounties ? 1 : 0) + (showPrecincts ? 1 : 0);
  const controls = selected ? (
    <div className="map-mode">
      <button type="button" className="back" onClick={() => (zoomed !== null ? setUi({ zoomed: null }) : (setUi({ hover: null }), select(null)))}>
        {zoomed !== null ? t("gm.backTo", { name: sel?.name ?? "" }) : t(expanded ? "gm.backWhole" : "gm.backUS")}
      </button>
      {modeCount >= 2 && (
        <div className="seg" role="radiogroup" aria-label={t("gm.colourBy")}>
          {showDistricts && (
            <button type="button" role="radio" aria-checked={effView === "districts"} onClick={() => setUi({ view: "districts" })}>
              {t("map.districts")}
            </button>
          )}
          {showCounties && (
            <button type="button" role="radio" aria-checked={effView === "counties"} onClick={() => setUi({ view: "counties", zoomed: null })}>
              {t("gm.countyResults")}
            </button>
          )}
          {showPrecincts && (
            <button type="button" role="radio" aria-checked={effView === "precincts"} onClick={() => setUi({ view: "precincts", zoomed: null })}>
              {t("gm.precincts")}
            </button>
          )}
        </div>
      )}
      {settings.advanced && (
        <button
          type="button"
          className={selecting === (effView === "districts" ? "district" : effView === "counties" ? "county" : "precinct") ? "px-select on" : "px-select"}
          aria-pressed={selecting === (effView === "districts" ? "district" : effView === "counties" ? "county" : "precinct")}
          onClick={() => {
            const kind = effView === "districts" ? "district" : effView === "counties" ? "county" : "precinct";
            setUi({ selecting: selecting === kind ? null : kind });
          }}
        >
          {t("px.select")}
        </button>
      )}
    </div>
  ) : null;

  const overlay = useMemo((): MapOverlay | null => {
    if (!refs.cities && !refs.towns && !refs.roads) return null;
    if (typeof Path2D === "undefined") return null;
    const ref = getMapRef();
    if (!ref) return null;
    const akBox = geo.stateBBox.get("02");
    const hiBox = geo.stateBBox.get("15");
    const roads: [Path2D, Path2D, Path2D] | null = refs.roads ? [new Path2D(), new Path2D(), new Path2D()] : null;
    const cities: MapOverlay["cities"] = [];
    const towns: MapOverlay["towns"] = [];
    const placePt = (x: number, y: number): [number, number, boolean] => {
      const ak = !!(akM && akBox && x >= akBox[0] && x <= akBox[2] && y >= akBox[1] && y <= akBox[3]);
      if (ak && akM) return [x * akM.k + akM.tx, y * akM.k + akM.ty, true];
      const hi = !!(hiM && hiBox && x >= hiBox[0] && x <= hiBox[2] && y >= hiBox[1] && y <= hiBox[3]);
      if (hi && hiM) return [x * hiM.k + hiM.tx, y * hiM.k + hiM.ty, true];
      return [x, y, false];
    };
    for (const [id, place] of Object.entries(ref)) {
      if (id !== "us" && !expanded) continue;
      // the lists run from the least to the most important place
      if (refs.cities)
        place.c.forEach(([x10, y10, name], i) => {
          const [x, y] = placePt(x10 / 10, y10 / 10);
          const rank = place.c.length - 1 - i;
          cities.push({ x, y, name: featureName(name), tier: cityTier(rank, place.c.length, place.cp?.[i]), rank });
        });
      if (refs.towns)
        place.t.forEach(([x10, y10, name], i) => {
          const [x, y] = placePt(x10 / 10, y10 / 10);
          towns.push({ x, y, name: featureName(name), tier: 3, rank: place.t.length - 1 - i });
        });
      if (roads) for (const st of roadStrokes(place.r, place.rt)) addSmooth(roads[st.cls], st.pts, placePt);
    }
    return { roads, cities, towns, ink: th.c.ink, halo: th.map.halo, dark: th.dark };
    // lang: featureName reads the current language, which is not otherwise a dependency
  }, [refs, expanded, akM, hiM, g.version, lang, pinyin, inscription, geo, th]);

  const boxes = useMemo(() => {
    if (!expanded) return undefined;
    if (!sea) return EXP_BOXES;
    const akOwned = geo.counties.some((c, i) => c.state === "02" && !!ownerOf(i));
    const hiOwned = geo.counties.some((c, i) => c.state === "15" && !!ownerOf(i));
    const overlap = (a: Rect, b: Rect) => a[2] > b[0] && a[0] < b[2] && a[3] > b[1] && a[1] < b[3];
    return EXP_BOXES.filter((box) => {
      if (box.label === "Alaska" && akOwned) return true;
      if (box.label === "Hawaii" && hiOwned) return true;
      return EXP.some((p) => {
        if (!overlap(box.rect, p.bbox)) return false;
        if (!settings.borders) return true;
        if (expandedOwner(settings.borders, p.id, "*")) return true;
        const prefix = `${p.id}:`;
        return Object.entries(settings.borders.xmoves ?? {}).some(([k, to]) => k.startsWith(prefix) && !!to);
      });
    });
  }, [expanded, sea, geo, settings.borders, bm]);

  return (
    <MapView
      base={baseLayer.items}
      detail={detailLayer?.items ?? null}
      world={world}
      focus={focus}
      lines={lines}
      detailLines={detailLines}
      detailHalo={(xDetail && !landClip) || pHalo ? { color: inkRGB(th), width: 1.3 } : null}
      detailClip={landClip}
      borders={borders}
      highlight={highlight}
      boxes={boxes}
      tip={tip}
      onPick={onPick}
      onHover={(id) => setUi({ hover: id !== null && id >= DETAIL0 && detailLayer?.kind === "districts" ? id - DETAIL0 : null })}
      label={selected ? t("gm.mapOf", { name: sel?.name ?? selected }) : t("gm.mapAll")}
      note={note}
      controls={controls}
      look={th.map.look}
      overlay={overlay}
    />
  );
}

const ax = (v: number) => `${v > 0.05 ? "+" : v < -0.05 ? "−" : ""}${num(Math.abs(v))}`;

export function DistrictTip({ name, dr, parties, pop }: { name: string; dr: { winner: number; margin: number; shares: number[]; votes?: number[]; pos?: number[] }; parties: PartyDef[]; pop?: number }) {
  const th = useTheme();
  return (
    <>
      <b>{t("gm.district", { name })}</b>
      <span>{dr.winner >= 0 ? t("gm.by", { party: parties[dr.winner].short, m: num(dr.margin * 100) }) : t("gm.noWinner")}</span>
      {pop !== undefined && <span>{t("gm.people", { n: pop })}</span>}
      {dr.votes && <span>{t("gm.ballots", { n: dr.votes.reduce((a, b) => a + b, 0) })}</span>}
      {dr.pos && (
        <span className="tip-axes">
          {t("gm.axes", { a: ax(dr.pos[0]), b: ax(dr.pos[1]), c: ax(dr.pos[2]) })}
        </span>
      )}
      {dr.shares.length > 0 &&
        dr.shares
          .map((v, j) => [v, j] as [number, number])
          .filter(([v]) => v > 0.005)
          .sort((a, b) => b[0] - a[0])
          .slice(0, 3)
          .map(([v, j]) => (
            <span key={j} className="tip-row">
              <i style={{ background: colorOf(parties[j], th.dark) }} />
              {parties[j].short}
              {dr.votes ? ` ${fmt(dr.votes[j])}` : ""} <em>{pct(v * 100)}</em>
            </span>
          ))}
    </>
  );
}
