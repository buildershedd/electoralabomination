// The editors' fill bucket: fill what the chosen state's (or district's) own land closes in, the way a
// paint program's bucket does. The land is drawn into a grid (the chosen land, plus everything off the
// map, is the wall; it is thickened by a cell so corner-to-corner gaps between shapes don't leak), the
// grid is flooded from the click, and every unit whose centre the flood reaches is filled. A flood that
// runs off the grid means the lines leave a gap.
import type { GeoData, Polygon, Units } from "./geo.ts";
import { unitOwner, type BorderMap } from "./borders.ts";

export interface FillInput {
  /** each unit's shape (a list of polygons) */
  polys: readonly (readonly Polygon[] | undefined)[];
  /** the units that make the wall (the chosen state's or district's) */
  wall: (i: number) => boolean;
  /** each unit's centre */
  cx: ArrayLike<number>;
  cy: ArrayLike<number>;
  /** where the click landed */
  at: [number, number];
  /** grid cells along the longer side */
  res?: number;
}

/** The units (not in the wall) inside the area closed in round `at`, or null when the lines leave a gap. */
export function fillInside(f: FillInput): number[] | null {
  const n = f.polys.length;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const ps of f.polys)
    for (const p of ps ?? [])
      for (const r of p)
        for (const [x, y] of r) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
  if (!(x1 > x0 && y1 > y0)) return null;
  const res = f.res ?? 900;
  const cell = Math.max(x1 - x0, y1 - y0) / res;
  // a margin of two cells all round: the outside, which is wall
  x0 -= 2 * cell;
  y0 -= 2 * cell;
  const W = Math.ceil((x1 - x0) / cell) + 3;
  const H = Math.ceil((y1 - y0) / cell) + 3;
  const land = new Uint8Array(W * H);
  const wallG = new Uint8Array(W * H);
  for (let i = 0; i < n; i++) {
    const ps = f.polys[i];
    if (!ps) continue;
    const isWall = f.wall(i);
    for (const p of ps) {
      scan(p, land, W, H, x0, y0, cell);
      if (isWall) scan(p, wallG, W, H, x0, y0, cell);
    }
  }
  // units smaller than a cell still count: their centres are land (and wall, for the wall's)
  const cxy = (x: number, y: number) => [Math.floor((x - x0) / cell), Math.floor((y - y0) / cell)] as const;
  for (let i = 0; i < n; i++) {
    if (!f.polys[i]) continue;
    const [x, y] = cxy(f.cx[i], f.cy[i]);
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    land[y * W + x] = 1;
    if (f.wall(i)) wallG[y * W + x] = 1;
  }
  // land closes its hairline gaps (one cell), and the wall thickens by one cell
  const landD = grow(land, W, H);
  const wallD = grow(wallG, W, H);
  const blocked = new Uint8Array(W * H);
  for (let k = 0; k < W * H; k++) blocked[k] = wallD[k] || !landD[k] ? 1 : 0;
  // start from the click (or the nearest open cell to it)
  let [sx, sy] = cxy(f.at[0], f.at[1]);
  if (sx < 0 || sy < 0 || sx >= W || sy >= H) return null;
  if (blocked[sy * W + sx]) {
    let found = false;
    for (let r = 1; r <= 3 && !found; r++)
      for (let dy = -r; dy <= r && !found; dy++)
        for (let dx = -r; dx <= r && !found; dx++) {
          const xx = sx + dx, yy = sy + dy;
          if (xx >= 0 && yy >= 0 && xx < W && yy < H && !blocked[yy * W + xx]) {
            sx = xx;
            sy = yy;
            found = true;
          }
        }
    if (!found) return null;
  }
  const inside = new Uint8Array(W * H);
  const stack = [sy * W + sx];
  inside[stack[0]] = 1;
  while (stack.length) {
    const k = stack.pop()!;
    const x = k % W, y = (k - x) / W;
    // reaching the grid's edge means the flood got out
    if (x <= 0 || y <= 0 || x >= W - 1 || y >= H - 1) return null;
    for (const j of [k - 1, k + 1, k - W, k + W])
      if (!inside[j] && !blocked[j]) {
        inside[j] = 1;
        stack.push(j);
      }
  }
  // spread back over the thickening, so small units along the lines are filled too
  const reach = Uint8Array.from(inside);
  for (let k = 0; k < W * H; k++) {
    if (!inside[k]) continue;
    for (const j of [k - 1, k + 1, k - W, k + W, k - W - 1, k - W + 1, k + W - 1, k + W + 1]) if (j >= 0 && j < W * H && !wallG[j] && landD[j]) reach[j] = 1;
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    if (f.wall(i) || !f.polys[i]) continue;
    const [x, y] = cxy(f.cx[i], f.cy[i]);
    if (x >= 0 && y >= 0 && x < W && y < H && reach[y * W + x]) out.push(i);
  }
  return out;
}

/** a grid grown by one cell in every direction */
function grow(g: Uint8Array, W: number, H: number): Uint8Array {
  const out = Uint8Array.from(g);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!g[y * W + x]) continue;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < W && yy < H) out[yy * W + xx] = 1;
        }
    }
  return out;
}

/** Fill one polygon (outer ring and holes, even-odd) into a grid, by cell centres. */
function scan(p: Polygon, g: Uint8Array, W: number, H: number, x0: number, y0: number, cell: number) {
  let ya = Infinity, yb = -Infinity;
  for (const r of p) for (const [, y] of r) {
    if (y < ya) ya = y;
    if (y > yb) yb = y;
  }
  const r0 = Math.max(0, Math.floor((ya - y0) / cell)), r1 = Math.min(H - 1, Math.ceil((yb - y0) / cell));
  const xs: number[] = [];
  for (let row = r0; row <= r1; row++) {
    const y = y0 + (row + 0.5) * cell;
    xs.length = 0;
    for (const r of p) {
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [xi, yi] = r[i], [xj, yj] = r[j];
        if (yi > y !== yj > y) xs.push(xi + ((y - yi) / (yj - yi)) * (xj - xi));
      }
    }
    if (xs.length < 2) continue;
    xs.sort((a, b) => a - b);
    for (let q = 0; q + 1 < xs.length; q += 2) {
      const a = Math.max(0, Math.ceil((xs[q] - x0) / cell - 0.5)), b = Math.min(W - 1, Math.floor((xs[q + 1] - x0) / cell - 0.5));
      for (let x = a; x <= b; x++) g[row * W + x] = 1;
    }
  }
}

// ── the three buckets ───────────────────────────────────────────────────────────

const centres = new WeakMap<GeoData, { cx: Float64Array; cy: Float64Array; polys: Polygon[][] }>();
function countyCentres(geo: GeoData) {
  let c = centres.get(geo);
  if (!c) centres.set(geo, (c = { cx: Float64Array.from(geo.counties, (k) => k.cx), cy: Float64Array.from(geo.counties, (k) => k.cy), polys: geo.counties.map((k) => k.polys) }));
  return c;
}

/** States, by county: the counties `wall`'s counties (and the coast) close in round `at`. Null when
 *  the lines leave a gap, or the area holds more than half the people not already in `wall`. */
export function fillCounties(geo: GeoData, map: BorderMap, at: [number, number], wall: string | null): number[] | null {
  const c = countyCentres(geo);
  const isWall = (i: number) => (map.stateOf[i] ?? null) === wall;
  const got = fillInside({ polys: c.polys, wall: isWall, cx: c.cx, cy: c.cy, at, res: 1400 });
  if (!got) return null;
  let rest = 0, mine = 0;
  map.stateOf.forEach((s, i) => {
    if ((s ?? null) !== wall) rest += geo.counties[i].pop;
  });
  for (const i of got) mine += geo.counties[i].pop;
  return rest > 0 && mine > rest / 2 ? null : got;
}

/** States, by precinct, inside one real state: the precincts `wall`'s precincts (and the state's edge)
 *  close in round `at`. `shapes` are the state's precinct shapes (by unit geom). */
export function fillPrecincts(geo: GeoData, map: BorderMap, home: string, u: Units, shapes: readonly Polygon[][] | null, at: [number, number], wall: string | null): number[] | null {
  const polys = Array.from({ length: u.n }, (_, k) => (shapes && u.geom[k] >= 0 && shapes[u.geom[k]] ? shapes[u.geom[k]] : (geo.counties[u.county[k]]?.polys ?? [])));
  const isWall = (k: number) => unitOwner(map, home, k, u.county[k]) === wall;
  return notTooMuch(u, fillInside({ polys, wall: isWall, cx: u.x, cy: u.y, at }), isWall);
}

/** Districts: the units district `wall`'s units (and the state's edge) close in round `at`; with
 *  `county`, only that county's. */
export function fillDistrict(u: Units, polys: readonly (readonly Polygon[] | undefined)[], assign: ArrayLike<number>, wall: number, at: [number, number], county?: number): number[] | null {
  const isWall = (i: number) => assign[i] === wall;
  const got = notTooMuch(u, fillInside({ polys, wall: isWall, cx: u.x, cy: u.y, at }), isWall);
  return got && county !== undefined ? got.filter((i) => u.county[i] === county) : got;
}

/** an area holding more than half the people not already in the wall is a leak, not a gap filled */
function notTooMuch(u: Units, got: number[] | null, isWall: (i: number) => boolean): number[] | null {
  if (!got) return null;
  let rest = 0, mine = 0;
  for (let i = 0; i < u.n; i++) if (!isWall(i)) rest += u.pop[i];
  for (const i of got) mine += u.pop[i];
  return rest > 0 && mine > rest / 2 ? null : got;
}
