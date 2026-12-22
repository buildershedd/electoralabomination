// The lines between a plan's districts, and only those. A plan's shapes are its counties and the parts
// of the counties it splits, so stroking them draws every county line as well; here a county line is
// kept only where it's also a district line, and a split county gives just the lines between its parts.
// Points are in the map's units. No React here: the Mac engine (mac/core) uses it.
import { Delaunay } from "d3-delaunay";
import type { GeoData, Polygon } from "../engine/geo.ts";
import type { Plan } from "../engine/redistrict.ts";

type Pt = readonly number[];
/** the district just inside a county's border at a point; -1 where the plan holds none of it */
type Side = number | ((x: number, y: number) => number);

/** numbers for points, so a line's two ends make one key whichever way round it's drawn */
class Points {
  private ids = new Map<number, number>();
  id(p: Pt): number {
    const k = (Math.round(p[0] * 1000) + 1e7) * 1e8 + Math.round(p[1] * 1000) + 1e7;
    let v = this.ids.get(k);
    if (v === undefined) this.ids.set(k, (v = this.ids.size));
    return v;
  }
  seg(p: Pt, q: Pt): number {
    const a = this.id(p), b = this.id(q);
    return a < b ? a * 67108864 + b : b * 67108864 + a;
  }
}
function eachSide(polys: readonly Polygon[], f: (p: Pt, q: Pt) => void): void {
  for (const poly of polys)
    for (const r of poly)
      for (let i = 0, n = r.length; i < n; i++) {
        const p = r[i], q = r[(i + 1) % n];
        if (p[0] !== q[0] || p[1] !== q[1]) f(p, q);
      }
}

/** per county, which county is over each side of its outline, in the outline's order (-1: none) */
const overCache = new WeakMap<GeoData, Int32Array[]>();
function countiesOver(geo: GeoData): Int32Array[] {
  const hit = overCache.get(geo);
  if (hit) return hit;
  const pts = new Points();
  const first = new Map<number, [number, number]>();
  const out: number[][] = geo.counties.map(() => []);
  geo.counties.forEach((c, ci) =>
    eachSide(c.polys, (p, q) => {
      const k = pts.seg(p, q);
      const at = first.get(k);
      const i = out[ci].push(-1) - 1;
      if (!at) first.set(k, [ci, i]);
      else if (at[0] !== ci) {
        out[ci][i] = at[0];
        out[at[0]][at[1]] = ci;
      }
    }),
  );
  const res = out.map((x) => Int32Array.from(x));
  overCache.set(geo, res);
  return res;
}

/** The lines between a place's districts, as runs of points [x0, y0, x1, y1, …]. For an edited place,
 *  its precincts' shapes (`unitPolys`, by unit) and the counties it shares with another (`parted`):
 *  a split county is drawn from those instead of round its precincts' centres. */
export function districtLines(geo: GeoData, plan: Plan, unitPolys: readonly Polygon[][] | null = null, parted?: ReadonlySet<number>): number[][] {
  const out: number[][] = [];
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const add = (ax: number, ay: number, bx: number, by: number) => {
    const a = r2(ax), b = r2(ay), c = r2(bx), d = r2(by);
    if (a === c && b === d) return;
    const run = out[out.length - 1];
    if (run && run[run.length - 2] === a && run[run.length - 1] === b) run.push(c, d);
    else out.push([a, b, c, d]);
  };
  const shapes = unitPolys && unitPolys.length > 0 && plan.unit.every((u) => u < unitPolys.length) ? unitPolys : null;
  const nodes = new Map<number, number[]>();
  for (let i = 0; i < plan.county.length; i++) {
    const l = nodes.get(plan.county[i]);
    if (l) l.push(i);
    else nodes.set(plan.county[i], [i]);
  }
  // inside each split county, and what its border has inside it
  const sides = new Map<number, Side>();
  for (const [c, idx] of nodes) {
    const k = geo.counties[c];
    if (!k) continue;
    const d0 = plan.district[idx[0]];
    if (idx.every((i) => plan.district[i] === d0) && !(shapes && parted?.has(c))) sides.set(c, d0);
    else if (shapes) sides.set(c, insideShapes(plan, idx, shapes, add, !!parted?.has(c)));
    else sides.set(c, insideCells(k.polys, k.bbox, plan, idx, add));
  }
  // the counties' borders with each other
  const over = countiesOver(geo);
  for (const [c, a] of sides) {
    let i = 0;
    eachSide(geo.counties[c].polys, (p, q) => {
      const o = over[c][i++];
      const b = o > c ? sides.get(o) : undefined;
      if (b === undefined) return;
      if (typeof a === "number" && typeof b === "number") {
        if (a !== b) add(p[0], p[1], q[0], q[1]);
        return;
      }
      // a side of a split county: only the stretches of it with two districts across it
      const at = (t: number) => {
        const x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t;
        const u = typeof a === "number" ? a : a(x, y), v = typeof b === "number" ? b : b(x, y);
        return u >= 0 && v >= 0 && u !== v;
      };
      const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.5));
      let on = at(0), from = 0;
      const upTo = (t: number) => {
        if (on) add(p[0] + (q[0] - p[0]) * from, p[1] + (q[1] - p[1]) * from, p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t);
      };
      for (let j = 1; j <= n; j++) {
        if (at(j / n) === on) continue;
        let lo = (j - 1) / n, hi = j / n;
        for (let s = 0; s < 5; s++) {
          const m = (lo + hi) / 2;
          if (at(m) === on) lo = m;
          else hi = m;
        }
        upTo(hi);
        from = hi;
        on = !on;
      }
      upTo(1);
    });
  }
  return out;
}

/** a split county drawn as cells round its precincts' centres: the cell sides between districts */
function insideCells(polys: readonly Polygon[], [x0, y0, x1, y1]: readonly number[], plan: Plan, idx: number[], add: (ax: number, ay: number, bx: number, by: number) => void): Side {
  const del = Delaunay.from(idx.map((i) => [plan.x[i], plan.y[i]] as [number, number]));
  const vor = del.voronoi([x0 - 1, y0 - 1, x1 + 1, y1 + 1]);
  const dist = (j: number, x: number, y: number) => (plan.x[idx[j]] - x) ** 2 + (plan.y[idx[j]] - y) ** 2;
  for (let i = 0; i < idx.length; i++) {
    const d = plan.district[idx[i]];
    const nbs = [...del.neighbors(i)].filter((j) => j > i && plan.district[idx[j]] !== d);
    if (!nbs.length) continue;
    const cell = vor.cellPolygon(i) as Pt[] | null;
    if (!cell) continue;
    for (let e = 0; e + 1 < cell.length; e++) {
      const p = cell[e], q = cell[e + 1];
      const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      // the cell over this side is the one whose centre is as near its middle
      const own = dist(i, mx, my);
      if (nbs.some((j) => Math.abs(dist(j, mx, my) - own) <= 1e-6 * (1 + own))) clip(polys, p, q, add);
    }
  }
  return (x, y) => plan.district[idx[del.find(x, y)]];
}
/** the parts of a line that are inside some polygons */
function clip(polys: readonly Polygon[], p: Pt, q: Pt, add: (ax: number, ay: number, bx: number, by: number) => void): void {
  const dx = q[0] - p[0], dy = q[1] - p[1];
  const cuts = [0, 1];
  eachSide(polys, (a, b) => {
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const den = dx * ey - dy * ex;
    if (!den) return;
    const t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / den;
    const u = ((a[0] - p[0]) * dy - (a[1] - p[1]) * dx) / den;
    if (t > 0 && t < 1 && u >= 0 && u <= 1) cuts.push(t);
  });
  cuts.sort((a, b) => a - b);
  for (let i = 1; i < cuts.length; i++) {
    const m = (cuts[i - 1] + cuts[i]) / 2;
    const x = p[0] + dx * m, y = p[1] + dy * m;
    let inside = false;
    eachSide(polys, (a, b) => {
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
    });
    if (inside) add(p[0] + dx * cuts[i - 1], p[1] + dy * cuts[i - 1], p[0] + dx * cuts[i], p[1] + dy * cuts[i]);
  }
}

/** a split county drawn from its precincts' own shapes: the sides between two districts' precincts */
function insideShapes(plan: Plan, idx: number[], shapes: readonly Polygon[][], add: (ax: number, ay: number, bx: number, by: number) => void, parted: boolean): Side {
  const pts = new Points();
  const sides = new Map<number, { p: Pt; q: Pt; d: number; two: boolean }>();
  const seen = new Set<number>();
  for (const i of idx) {
    const u = plan.unit[i], d = plan.district[i];
    if (seen.has(u)) continue;
    seen.add(u);
    eachSide(shapes[u] ?? [], (p, q) => {
      const k = pts.seg(p, q);
      const s = sides.get(k);
      if (!s) sides.set(k, { p, q, d, two: false });
      else if (!s.two) {
        s.two = true;
        if (s.d !== d) add(p[0], p[1], q[0], q[1]);
      }
    });
  }
  // the outside of the county's precincts: the nearest one's district is what's inside the border
  const outer = [...sides.values()].filter((s) => !s.two);
  if (!outer.length) return -1;
  const mid = outer.map((s) => [(s.p[0] + s.q[0]) / 2, (s.p[1] + s.q[1]) / 2] as [number, number]);
  const del = Delaunay.from(mid);
  return (x, y) => {
    const j = del.find(x, y);
    // a county shared with another place: too far from any precinct here is the other place's part
    if (parted && Math.hypot(mid[j][0] - x, mid[j][1] - y) > Math.max(1, Math.hypot(outer[j].q[0] - outer[j].p[0], outer[j].q[1] - outer[j].p[1]))) return -1;
    return outer[j].d;
  };
}
