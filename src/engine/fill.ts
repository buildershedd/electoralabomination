// The editors' fill bucket, the way a paint program's works: it fills the patch of one colour round the
// click, and any other colour (and the coast, and the edge of the map) is a border. The land is drawn
// into a grid (the wall is thickened by a cell so corner-to-corner gaps between shapes don't leak), the
// grid is flooded from the click, and every unit whose centre the flood reaches is filled.
import type { GeoData, Polygon, Units } from "./geo.ts";
import { unitOwner, type BorderMap } from "./borders.ts";

export interface FillInput {
  /** each unit's shape (a list of polygons) */
  polys: readonly (readonly Polygon[] | undefined)[];
  /** the units that make the wall; or, with `group`, leave it out */
  wall?: (i: number) => boolean;
  /** each unit's colour: the wall is every unit not the colour of the one clicked */
  group?: (i: number) => unknown;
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
  // which unit each cell is in (-1: none)
  const id = new Int32Array(W * H).fill(-1);
  for (let i = 0; i < n; i++) {
    const ps = f.polys[i];
    if (!ps) continue;
    for (const p of ps) scan(p, id, W, H, x0, y0, cell, i);
  }
  // units smaller than a cell still count: their centres are theirs
  const cxy = (x: number, y: number) => [Math.floor((x - x0) / cell), Math.floor((y - y0) / cell)] as const;
  for (let i = 0; i < n; i++) {
    if (!f.polys[i]) continue;
    const [x, y] = cxy(f.cx[i], f.cy[i]);
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    id[y * W + x] = i;
  }
  let wallOf = f.wall ?? (() => false);
  if (f.group) {
    // the colour clicked: the unit under the click, or the nearest one
    let [qx, qy] = cxy(f.at[0], f.at[1]);
    let hit = qx >= 0 && qy >= 0 && qx < W && qy < H ? id[qy * W + qx] : -1;
    for (let r = 1; r <= 4 && hit < 0; r++)
      for (let dy = -r; dy <= r && hit < 0; dy++)
        for (let dx = -r; dx <= r && hit < 0; dx++) {
          const xx = qx + dx, yy = qy + dy;
          if (xx >= 0 && yy >= 0 && xx < W && yy < H) hit = id[yy * W + xx];
        }
    if (hit < 0) return null;
    const g = f.group, want = g(hit);
    wallOf = (i) => g(i) !== want;
  }
  const isWall = new Uint8Array(n);
  for (let i = 0; i < n; i++) isWall[i] = wallOf(i) ? 1 : 0;
  const land = new Uint8Array(W * H);
  const wallG = new Uint8Array(W * H);
  for (let k = 0; k < W * H; k++) {
    if (id[k] < 0) continue;
    land[k] = 1;
    if (isWall[id[k]]) wallG[k] = 1;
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
    if (isWall[i] || !f.polys[i]) continue;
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
function scan(p: Polygon, g: Int32Array, W: number, H: number, x0: number, y0: number, cell: number, v: number) {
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
      for (let x = a; x <= b; x++) g[row * W + x] = v;
    }
  }
}

// ── the three buckets ───────────────────────────────────────────────────────────

/** A real state's precincts, for counties drawn (and filled) precinct by precinct. */
export interface PrecinctLayer {
  home: string;
  u: Units;
  /** its precinct shapes, by unit geom */
  polys: readonly Polygon[][] | null;
}

/**
 * States: the patch of one state (or of no state) round `at`, up to any other state's line, the coast
 * and the edge of the map. Counties in `fine` (split between states, or the whole of a state while
 * painting by precinct) take part precinct by precinct, so a line drawn through them with precincts is
 * a border too.
 * Returns the whole counties and the precincts (by real state) to move, or null with nothing to fill.
 */
export function fillStates(geo: GeoData, map: BorderMap, at: [number, number], wall: string | null, fine: ReadonlySet<number>, layers: readonly PrecinctLayer[]): { counties: number[]; precincts: Map<string, number[]> } | null {
  const polys: (readonly Polygon[])[] = [];
  const cx: number[] = [], cy: number[] = [];
  const own: (string | null)[] = [];
  const what: { ci: number; home?: string; k?: number }[] = [];
  const done = new Set<number>();
  for (const l of layers) {
    if (!l.polys) continue;
    for (let k = 0; k < l.u.n; k++) {
      const ci = l.u.county[k];
      if (!fine.has(ci)) continue;
      const g = l.u.geom[k];
      polys.push(g >= 0 && l.polys[g] ? l.polys[g] : geo.counties[ci].polys);
      cx.push(l.u.x[k]);
      cy.push(l.u.y[k]);
      own.push(unitOwner(map, l.home, k, ci));
      what.push({ ci, home: l.home, k });
      done.add(ci);
    }
  }
  geo.counties.forEach((c, ci) => {
    if (done.has(ci)) return;
    polys.push(c.polys);
    cx.push(c.cx);
    cy.push(c.cy);
    own.push(map.stateOf[ci] ?? null);
    what.push({ ci });
  });
  const got = fillInside({ polys, group: (i) => own[i], cx, cy, at, res: 1600 });
  if (!got || (got.length && own[got[0]] === wall)) return null;
  const counties: number[] = [];
  const precincts = new Map<string, number[]>();
  for (const i of got) {
    const w = what[i];
    if (w.home === undefined) counties.push(w.ci);
    else (precincts.get(w.home) ?? precincts.set(w.home, []).get(w.home)!).push(w.k!);
  }
  return counties.length || precincts.size ? { counties, precincts } : null;
}

/** Districts: the patch of one district (or of no district) round `at`, up to any other district's
 *  line and the state's edge; with `county`, only that county's. Null when it's district `to` already. */
export function fillDistrict(u: Units, polys: readonly (readonly Polygon[] | undefined)[], assign: ArrayLike<number>, to: number, at: [number, number], county?: number): number[] | null {
  const got = fillInside({ polys, group: (i) => assign[i], cx: u.x, cy: u.y, at });
  if (got?.length && assign[got[0]] === to) return null;
  return got && county !== undefined ? got.filter((i) => u.county[i] === county) : got;
}
