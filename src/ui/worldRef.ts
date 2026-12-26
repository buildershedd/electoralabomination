// Drawing helpers for the flat and globe views: shapes projected once into paths (thinned to the
// pixel), lines traced along the edges between the colours of a canvas, and Natural Earth's cities,
// towns and roads (public/w/places.json, roads.json) picked for the zoom.
import { geoDistance, type GeoProjection, type GeoStream } from "d3-geo";
import { featureName } from "../i18n/gazetteer.ts";
import type { WorldPlace, WorldRoad } from "../state/geostore.ts";
import { withAlpha, type MapMark } from "./MapView.tsx";

/** A path recorder for d3's geoPath and projection streams. Points are snapped to a quarter of a pixel
 *  and a point that lands where the last one did is dropped: a whole country at a small scale is a
 *  few hundred points, not thousands on top of each other. The snapping goes by the point alone, not
 *  by the one before it, so a border two shapes share comes out the same in both and leaves no seam. */
export class Thin {
  p = new Path2D();
  private x = NaN;
  private y = NaN;
  private x0 = NaN;
  private y0 = NaN;
  moveTo(x: number, y: number) {
    this.x = this.x0 = Math.round(x * 4) / 4;
    this.y = this.y0 = Math.round(y * 4) / 4;
    this.p.moveTo(this.x, this.y);
  }
  lineTo(x: number, y: number) {
    const sx = Math.round(x * 4) / 4, sy = Math.round(y * 4) / 4;
    if (sx === this.x && sy === this.y) return;
    this.p.lineTo(sx, sy);
    this.x = sx;
    this.y = sy;
  }
  // a line back to the ring's start, not closePath (see openRings)
  closePath() {
    this.lineTo(this.x0, this.y0);
  }
  arc(x: number, y: number, r: number, a0: number, a1: number) {
    this.p.moveTo(x + r, y);
    this.p.arc(x, y, r, a0, a1);
  }
}

/** A canvas (or Path2D) for d3's geoPath that ends each ring with a line back to its start, not
 *  closePath: in Chromium closePath takes longer the more the path already holds, so a map drawn as
 *  one path of thousands of rings took seconds (the main menu's thumbnails, a whole world each,
 *  froze the app for many seconds at start). Filling closes each ring all the same. */
export function openRings(c: CanvasPath): CanvasRenderingContext2D {
  let x0 = 0, y0 = 0;
  const ctx = {
    moveTo(x: number, y: number) {
      x0 = x;
      y0 = y;
      c.moveTo(x, y);
    },
    lineTo(x: number, y: number) {
      c.lineTo(x, y);
    },
    closePath() {
      c.lineTo(x0, y0);
    },
    arc(x: number, y: number, r: number, a0: number, a1: number, ccw?: boolean) {
      c.arc(x, y, r, a0, a1, ccw);
    },
  };
  return ctx as unknown as CanvasRenderingContext2D;
}

/** A projection stream's end that draws lines into a Thin path. */
function lineSink(t: Thin): GeoStream {
  let first = true;
  return {
    point(x: number, y: number) {
      if (first) t.moveTo(x, y);
      else t.lineTo(x, y);
      first = false;
    },
    lineStart() {
      first = true;
    },
    lineEnd() {},
    polygonStart() {},
    polygonEnd() {},
    sphere() {},
  };
}

/** The web map's zoom level for a projection scale (pixels per radian): Natural Earth's min_zoom is on it. */
export const webZoom = (scale: number) => Math.log2((2 * Math.PI * scale) / 256);

/** What's in view: a box of longitude and latitude on a flat map, a cap round the centre on a globe. */
export interface Cull {
  box: [number, number, number, number] | null;
  center: [number, number];
  /** the cap's radius, radians */
  radius: number;
}

// ── lines between colours: a canvas's pixels carry labels; a line runs wherever two neighbouring
// pixels differ, traced as polylines through the middles of the pixel edges (so a stair of pixels
// becomes a slope) and straightened (Douglas-Peucker); a corner stays a corner ──
/** Polylines, in pixels, along the edges between pixels p and q (p left of or above q) where diff says so. */
export function gridChains(w: number, h: number, diff: (p: number, q: number) => boolean, tol = 0.7, speck = 13): number[][] {
  const W1 = w + 1;
  const n = W1 * (h + 1);
  // eR[c]: an edge from corner c to the corner right of it; eD[c]: to the corner below
  const eR = new Uint8Array(n);
  const eD = new Uint8Array(n);
  let any = false;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const p = row + x;
      if (x + 1 < w && diff(p, p + 1)) {
        eD[y * W1 + x + 1] = 1;
        any = true;
      }
      if (y + 1 < h && diff(p, p + w)) {
        eR[(y + 1) * W1 + x] = 1;
        any = true;
      }
    }
  }
  if (!any) return [];
  const deg = new Uint8Array(n);
  for (let c = 0; c < n; c++) {
    if (eR[c]) {
      deg[c]++;
      deg[c + 1]++;
    }
    if (eD[c]) {
      deg[c]++;
      deg[c + W1]++;
    }
  }
  const take = (c: number): number => {
    if (eR[c]) return (eR[c] = 0), c + 1;
    if (eD[c]) return (eD[c] = 0), c + W1;
    if (c % W1 > 0 && eR[c - 1]) return (eR[c - 1] = 0), c - 1;
    if (c >= W1 && eD[c - W1]) return (eD[c - W1] = 0), c - W1;
    return -1;
  };
  const out: number[][] = [];
  const walk = (c0: number) => {
    const cs = [c0];
    let c = c0;
    for (;;) {
      const nx = take(c);
      if (nx < 0) break;
      cs.push(nx);
      c = nx;
      if (deg[c] !== 2) break;
    }
    const closed = cs.length > 2 && cs[0] === cs[cs.length - 1];
    // a speck (a pixel or two of a stray colour) is no line
    if (closed && cs.length < speck) return;
    if (cs.length < 2) return;
    const pts: number[] = [];
    const at = (i: number) => [cs[i] % W1, Math.floor(cs[i] / W1)];
    if (!closed) pts.push(...at(0));
    for (let i = 0; i + 1 < cs.length; i++) {
      const [ax, ay] = at(i);
      const [bx, by] = at(i + 1);
      pts.push((ax + bx) / 2, (ay + by) / 2);
    }
    if (closed) pts.push(pts[0], pts[1]);
    else pts.push(...at(cs.length - 1));
    out.push(simplify(pts, tol));
  };
  // lines between junctions (and from loose ends) first, then the loops that are left
  const open = (c: number) => eR[c] || eD[c] || (c % W1 > 0 && eR[c - 1]) || (c >= W1 && eD[c - W1]);
  for (let c = 0; c < n; c++) if (deg[c] && deg[c] !== 2) while (open(c)) walk(c);
  for (let c = 0; c < n; c++) if (eR[c] || eD[c]) walk(c);
  return out;
}

/** Douglas-Peucker on a flat x y list. */
function simplify(pts: number[], tol: number): number[] {
  const m = pts.length / 2;
  if (m < 3) return pts;
  const keep = new Uint8Array(m);
  keep[0] = keep[m - 1] = 1;
  const stack = [0, m - 1];
  const t2 = tol * tol;
  while (stack.length) {
    const b = stack.pop()!;
    const a = stack.pop()!;
    const ax = pts[2 * a], ay = pts[2 * a + 1];
    const dx = pts[2 * b] - ax, dy = pts[2 * b + 1] - ay;
    const L2 = dx * dx + dy * dy;
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const px = pts[2 * i] - ax, py = pts[2 * i + 1] - ay;
      const cr = px * dy - py * dx;
      const d = L2 > 0 ? (cr * cr) / L2 : px * px + py * py;
      if (d > best) [best, bi] = [d, i];
    }
    if (best > t2) {
      keep[bi] = 1;
      stack.push(a, bi, bi, b);
    }
  }
  const o: number[] = [];
  for (let i = 0; i < m; i++) if (keep[i]) o.push(pts[2 * i], pts[2 * i + 1]);
  return o;
}

// ── roads ──
interface Run {
  cls: 0 | 1 | 2;
  mz: number;
  ll: Float64Array;
  box: [number, number, number, number];
  mid: [number, number];
  /** half the box's diagonal, radians */
  rad: number;
}
const decoded = new WeakMap<WorldRoad[], Run[]>();
function runsOf(src: WorldRoad[]): Run[] {
  const hit = decoded.get(src);
  if (hit) return hit;
  const runs: Run[] = [];
  for (const r of src) {
    const ll = new Float64Array(r.length - 2);
    let x = r[2], y = r[3];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 2, j = 0; i < r.length; i += 2, j += 2) {
      if (i > 2) {
        x += r[i];
        y += r[i + 1];
      }
      const lon = x / 1000, lat = y / 1000;
      ll[j] = lon;
      ll[j + 1] = lat;
      if (lon < x0) x0 = lon;
      if (lon > x1) x1 = lon;
      if (lat < y0) y0 = lat;
      if (lat > y1) y1 = lat;
    }
    const c = Math.cos((((y0 + y1) / 2) * Math.PI) / 180);
    runs.push({ cls: r[0] as 0 | 1 | 2, mz: r[1] / 10, ll, box: [x0, y0, x1, y1], mid: [(x0 + x1) / 2, (y0 + y1) / 2], rad: (Math.hypot((x1 - x0) * c, y1 - y0) / 2) * (Math.PI / 180) });
  }
  decoded.set(src, runs);
  return runs;
}

const inView = (cull: Cull, box: [number, number, number, number], mid: [number, number], rad: number) => {
  if (cull.box) {
    const [a, b, c, d] = cull.box;
    return box[2] >= a && box[0] <= c && box[3] >= b && box[1] <= d;
  }
  return geoDistance(mid, cull.center) <= cull.radius + rad;
};

/** When each class of road comes in (web zoom) and is fully drawn, and its width in screen px. */
const ROADS = [
  { from: 3, full: 3.8, w: 0.95 },
  { from: 4.4, full: 5.4, w: 0.7 },
  { from: 6, full: 7, w: 0.5 },
] as const;

/**
 * The roads in view at this zoom, as the classic map draws its roads: muted, thin at a small scale,
 * cased (a pale line edged with the ink) once zoomed in, the widest class last so junctions join.
 * `clip`: the land, so a simplified road never runs out over the sea.
 */
export function drawWorldRoads(g: CanvasRenderingContext2D, src: WorldRoad[], proj: GeoProjection, z: number, cull: Cull, col: { ink: string; halo: string; dark: boolean }, clip: Path2D | null) {
  if (z < ROADS[0].from) return;
  const runs = runsOf(src);
  const thins = [new Thin(), new Thin(), new Thin()];
  const streams = thins.map((t) => proj.stream(lineSink(t)));
  for (const r of runs) {
    if (r.mz > z + 0.5 || z < ROADS[r.cls].from || !inView(cull, r.box, r.mid, r.rad)) continue;
    const s = streams[r.cls];
    s.lineStart();
    for (let i = 0; i < r.ll.length; i += 2) s.point(r.ll[i], r.ll[i + 1]);
    s.lineEnd();
  }
  const grow = Math.max(1, Math.min(2.4, 1 + (z - 5) * 0.35));
  const cased = z >= 7.5;
  const core = col.dark ? withAlpha(col.ink, 0.62) : withAlpha(col.halo, 0.95);
  const edge = col.dark ? withAlpha(col.halo, 0.75) : withAlpha(col.ink, 0.3);
  const thin = withAlpha(col.ink, col.dark ? 0.42 : 0.36);
  g.save();
  if (clip) g.clip(clip);
  g.lineJoin = "round";
  g.lineCap = "round";
  for (const c of [2, 1, 0] as const) {
    const r = ROADS[c];
    if (z < r.from) continue;
    g.globalAlpha = Math.min(1, (z - r.from) / (r.full - r.from));
    const w = r.w * grow;
    const p = thins[c].p;
    if (cased && c < 2) {
      g.strokeStyle = edge;
      g.lineWidth = w + 1.6;
      g.stroke(p);
      g.strokeStyle = core;
      g.lineWidth = w;
      g.stroke(p);
    } else {
      g.strokeStyle = cased ? withAlpha(col.ink, col.dark ? 0.5 : 0.42) : thin;
      g.lineWidth = w;
      g.stroke(p);
    }
  }
  g.restore();
}

/**
 * The cities and towns to show at this zoom, in screen px (the classic map's marks): a city is in
 * once the zoom is within a level of Natural Earth's min_zoom for it, a town within half a level.
 * Cities: a national capital, or 100,000 people or more; the rest are towns. The most important
 * come first, and a place too close to one already in is left out, so the names have room.
 */
export function worldMarks(src: WorldPlace[], proj: GeoProjection, z: number, cull: Cull, refs: { cities: boolean; towns: boolean }, view: [number, number, number, number], onLand?: (x: number, y: number) => boolean): MapMark[] {
  const marks: MapMark[] = [];
  const [x0, y0, x1, y1] = view;
  const cap = Math.min(cull.radius, Math.PI / 2 - 0.03);
  // a grid of the marks taken, a cell as wide as the room a mark needs
  const CELL = 24;
  const grid = new Map<number, [number, number][]>();
  const near = (x: number, y: number, d: number) => {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let i = cx - 1; i <= cx + 1; i++)
      for (let j = cy - 1; j <= cy + 1; j++)
        for (const [px, py] of grid.get(i * 100003 + j) ?? []) if (Math.abs(px - x) < d && Math.abs(py - y) < d * 0.7) return true;
    return false;
  };
  for (let i = 0; i < src.length; i++) {
    const [lx, ly, name, pop, mz, capital] = src[i];
    const city = capital === 1 || pop >= 100;
    if (mz / 10 > z + (city ? 1 : 0.5)) continue;
    if (city ? !refs.cities : !refs.towns) continue;
    const ll: [number, number] = [lx / 100, ly / 100];
    if (cull.box ? ll[0] < cull.box[0] || ll[0] > cull.box[2] || ll[1] < cull.box[1] || ll[1] > cull.box[3] : geoDistance(ll, cull.center) > cap) continue;
    const p = proj(ll);
    if (!p || p[0] < x0 || p[0] > x1 || p[1] < y0 || p[1] > y1) continue;
    const tier = !city ? 3 : capital === 1 || pop >= 1500 ? 0 : pop >= 500 ? 1 : 2;
    if (near(p[0], p[1], tier === 3 ? 18 : 24)) continue;
    if (onLand && !onLand(p[0], p[1])) continue;
    marks.push({ x: p[0], y: p[1], name: featureName(name), tier, rank: i });
    const key = Math.floor(p[0] / CELL) * 100003 + Math.floor(p[1] / CELL);
    (grid.get(key) ?? grid.set(key, []).get(key)!).push([p[0], p[1]]);
    if (marks.length >= 400) break;
  }
  return marks;
}
