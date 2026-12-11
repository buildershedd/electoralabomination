// The lines between states where a county is split between them by moved precincts. The county
// mesh can't draw these (it only knows whole counties), so they are worked out from the precincts:
// a precinct edge with a different state on its two sides is a state line. Inside a state's own
// precinct file, shared edges have the same coordinates on both sides; an edge with nothing on the
// other side runs along the county's edge, and the state over there is found by looking just past it.
import type { GeoData, Polygon, Units } from "./geo.ts";
import { unitOwner, type BorderMap } from "./borders.ts";

export interface SplitLineData {
  /** counties split between states (leave them out of the county mesh's state lines) */
  split: Set<number>;
  /** state-line segments round and through them: [x1, y1, x2, y2] */
  segs: number[][];
  /** the states on the two sides of each segment */
  sides: [string | null, string | null][];
}

/** Precinct-level state lines for the counties an edit splits, or null while units or shapes load. */
export function splitStateLines(
  geo: GeoData,
  bm: BorderMap,
  homeOf: (ci: number) => string | undefined,
  unitsOf: (home: string) => Units | undefined,
  polysOf: (home: string) => readonly Polygon[][] | null,
): SplitLineData | null {
  const split = new Set<number>();
  const homes = new Set<string>();
  for (const [home, moved] of bm.pmoves) {
    const u = unitsOf(home);
    if (!u) return null;
    for (const [k, to] of moved)
      if (k < u.n && to !== (bm.stateOf[u.county[k]] ?? null)) {
        split.add(u.county[k]);
        homes.add(home);
      }
  }
  if (!split.size) return { split, segs: [], sides: [] };
  // each split county's precincts: owner and shape
  const byCounty = new Map<number, { home: string; k: number; owner: string | null; polys: Polygon[] }[]>();
  for (const home of homes) {
    const u = unitsOf(home);
    const po = polysOf(home);
    if (!u || !po) return null;
    for (let k = 0; k < u.n; k++) {
      const ci = u.county[k];
      if (!split.has(ci)) continue;
      const g = u.geom[k];
      const polys = g >= 0 ? po[g] : null;
      if (!polys) continue;
      (byCounty.get(ci) ?? byCounty.set(ci, []).get(ci)!).push({ home, k, owner: unitOwner(bm, home, k, ci), polys });
    }
  }
  // edges by their end points (either direction): who is on each side
  const edges = new Map<string, { a: [number, number]; b: [number, number]; owners: (string | null)[]; ci: number }>();
  for (const [ci, list] of byCounty)
    for (const p of list)
      for (const poly of p.polys)
        for (const ring of poly)
          for (let i = 0; i + 1 < ring.length; i++) {
            const a = ring[i], b = ring[i + 1];
            if (a[0] === b[0] && a[1] === b[1]) continue;
            const ka = `${a[0]},${a[1]}`, kb = `${b[0]},${b[1]}`;
            const key = ka < kb ? `${p.home}|${ka}|${kb}` : `${p.home}|${kb}|${ka}`;
            const e = edges.get(key);
            if (e) e.owners.push(p.owner);
            else edges.set(key, { a: a as [number, number], b: b as [number, number], owners: [p.owner], ci });
          }
  const segs: number[][] = [];
  const sides: [string | null, string | null][] = [];
  const ownerAt = (x: number, y: number, from: number): string | null | undefined => {
    for (const nb of [...(geo.countyNb[from] ?? []), from]) {
      const c = geo.counties[nb];
      if (!c || x < c.bbox[0] || x > c.bbox[2] || y < c.bbox[1] || y > c.bbox[3] || !inPolys(c.polys, x, y)) continue;
      if (!split.has(nb)) return bm.stateOf[nb] ?? null;
      // a split county: the precinct there holding the point (or the nearest)
      let best: string | null | undefined = undefined, bd = Infinity;
      for (const p of byCounty.get(nb) ?? []) {
        if (inPolys(p.polys, x, y)) return p.owner;
        const u = unitsOf(p.home)!;
        const d = (u.x[p.k] - x) ** 2 + (u.y[p.k] - y) ** 2;
        if (d < bd) {
          bd = d;
          best = p.owner;
        }
      }
      return best;
    }
    return undefined; // off the land: the coast, drawn already
  };
  for (const e of edges.values()) {
    if (e.owners.length >= 2) {
      if (e.owners[0] !== e.owners[1]) {
        segs.push([e.a[0], e.a[1], e.b[0], e.b[1]]);
        sides.push([e.owners[0], e.owners[1]]);
      }
      continue;
    }
    // an edge along the county's edge: look a little way past it on both sides
    const mx = (e.a[0] + e.b[0]) / 2, my = (e.a[1] + e.b[1]) / 2;
    const dx = e.b[0] - e.a[0], dy = e.b[1] - e.a[1];
    const len = Math.hypot(dx, dy) || 1;
    const off = 0.5;
    const nx = (-dy / len) * off, ny = (dx / len) * off;
    const s1 = ownerAt(mx + nx, my + ny, e.ci), s2 = ownerAt(mx - nx, my - ny, e.ci);
    const mine = e.owners[0];
    const other = s1 !== undefined && s1 !== mine ? s1 : s2 !== undefined && s2 !== mine ? s2 : mine;
    if (other !== mine) {
      segs.push([e.a[0], e.a[1], e.b[0], e.b[1]]);
      sides.push([mine, other ?? null]);
    }
  }
  return { split, segs, sides };
}

function inPolys(polys: readonly Polygon[], x: number, y: number): boolean {
  for (const poly of polys) {
    let inside = false;
    for (const ring of poly)
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i], [xj, yj] = ring[j];
        if (yi > y !== yj > y && x < xi + ((y - yi) / (yj - yi)) * (xj - xi)) inside = !inside;
      }
    if (inside) return true;
  }
  return false;
}
