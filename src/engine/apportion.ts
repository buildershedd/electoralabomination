/**
 * Huntington–Hill apportionment (the method Congress has used since 1941):
 * every unit gets 1 seat, then seats go by priority pop / sqrt(n(n+1)).
 * Implemented as a divisor method with geometric-mean rounding and a
 * bisection search on the divisor, so 100,000 seats costs the same as 435.
 */
export function huntingtonHill(pops: Record<string, number>, seats: number): Record<string, number> {
  const ids = Object.keys(pops);
  const out: Record<string, number> = {};
  if (seats < ids.length) throw new Error(`Need at least ${ids.length} seats (one per unit)`);
  const roundGeo = (q: number) => {
    const f = Math.floor(q);
    if (f < 1) return 1;
    return q >= Math.sqrt(f * (f + 1)) ? f + 1 : f;
  };
  const count = (d: number) => {
    let s = 0;
    for (const id of ids) s += roundGeo(pops[id] / d);
    return s;
  };
  const total = ids.reduce((a, id) => a + pops[id], 0);
  let lo = total / (seats * 4);
  let hi = (total / seats) * 4;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const c = count(mid);
    if (c === seats) {
      for (const id of ids) out[id] = roundGeo(pops[id] / mid);
      return out;
    }
    if (c > seats) lo = mid;
    else hi = mid;
  }
  // Exact ties at the boundary: fall back to the priority-list method.
  for (const id of ids) out[id] = 1;
  let assigned = ids.length;
  while (assigned < seats) {
    let best = ids[0];
    let bestP = -1;
    for (const id of ids) {
      const n = out[id];
      const p = pops[id] / Math.sqrt(n * (n + 1));
      if (p > bestP) {
        bestP = p;
        best = id;
      }
    }
    out[best]++;
    assigned++;
  }
  return out;
}

/** Notable house-size rules computed from the populations in use. */
export function sizeRules(pops: Record<string, number>, residentTotal?: number) {
  const vals = Object.values(pops).filter((v) => v > 0);
  const total = vals.reduce((a, b) => a + b, 0);
  const smallest = vals.length ? Math.min(...vals) : 1;
  return {
    // One seat per the population of the least populated place still on the map
    // (Wyoming, when Wyoming is that place). Not Wyoming's population specifically.
    wyoming: Math.max(1, Math.round(total / smallest)),
    cubeRoot: Math.round(Math.cbrt(residentTotal ?? total)),
    perThirtyThousand: Math.floor((residentTotal ?? total) / 30000),
  };
}
