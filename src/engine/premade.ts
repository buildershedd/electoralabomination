/**
 * Premade district plans: drawn once offline (tools/premake.ts, tools/real-cd.ts)
 * and shipped as small binary files, one per place and district count:
 *   m/<ID>/<n>.bin   generated (spanning-tree method, slight lean)
 *   m/<ID>/r<n>.bin  the real 2024 congressional districts (435-seat House)
 *
 * Layout (little-endian):
 *   "EAP1"  n:u32  units:u32  splitUnits:u32  flags:u32 (1 = real)
 *   maxDev:f32  countiesSplit:u32  maps:u32
 *   district per unit: u16 × units (0xFFFF = the unit is split)
 *   for each split unit, in unit order: parts:u16, then parts × (district:u16, share:u16 of 65535, x:f32, y:f32)
 */
import type { Units } from "./geo.ts";
import type { Plan } from "./redistrict.ts";

const SPLIT = 0xffff;

export interface PlanParts {
  n: number;
  /** per unit: [district, share, x, y][] (shares add to 1) */
  parts: [number, number, number, number][][];
  real?: boolean;
  maxDev?: number;
  countiesSplit?: number;
  maps?: number;
}

/** Collapse a drawn plan's nodes into per-unit parts. */
export function partsFromPlan(plan: Plan, units: Units): PlanParts {
  const acc: Map<number, { w: number; x: number; y: number; c: number }>[] = Array.from({ length: units.n }, () => new Map());
  for (let i = 0; i < plan.unit.length; i++) {
    const u = plan.unit[i];
    const m = acc[u];
    const d = plan.district[i];
    const a = m.get(d) ?? { w: 0, x: 0, y: 0, c: 0 };
    a.w += plan.pop[i];
    a.x += plan.x[i];
    a.y += plan.y[i];
    a.c++;
    m.set(d, a);
  }
  const parts = acc.map((m, u) => {
    const tot = [...m.values()].reduce((s, a) => s + a.w, 0);
    const cnt = [...m.values()].reduce((s, a) => s + a.c, 0);
    return [...m].map(([d, a]) => [d, tot > 0 ? a.w / tot : a.c / cnt, m.size > 1 ? a.x / a.c : units.x[u], m.size > 1 ? a.y / a.c : units.y[u]] as [number, number, number, number]);
  });
  return { n: plan.n, parts, maxDev: plan.stats?.maxDev, countiesSplit: plan.stats?.countiesSplit, maps: plan.stats?.maps };
}

export function encodePlan(p: PlanParts): Uint8Array {
  const U = p.parts.length;
  let split = 0;
  let extra = 0;
  for (const ps of p.parts)
    if (ps.length > 1) {
      split++;
      extra += 2 + 12 * ps.length;
    }
  const buf = new ArrayBuffer(32 + 2 * U + extra);
  const dv = new DataView(buf);
  [0x45, 0x41, 0x50, 0x31].forEach((c, i) => dv.setUint8(i, c));
  dv.setUint32(4, p.n, true);
  dv.setUint32(8, U, true);
  dv.setUint32(12, split, true);
  dv.setUint32(16, p.real ? 1 : 0, true);
  dv.setFloat32(20, p.maxDev ?? 0, true);
  dv.setUint32(24, p.countiesSplit ?? 0, true);
  dv.setUint32(28, p.maps ?? 1, true);
  let o = 32;
  for (const ps of p.parts) {
    dv.setUint16(o, ps.length > 1 ? SPLIT : (ps[0]?.[0] ?? 0), true);
    o += 2;
  }
  for (const ps of p.parts) {
    if (ps.length <= 1) continue;
    dv.setUint16(o, ps.length, true);
    o += 2;
    for (const [d, s, x, y] of ps) {
      dv.setUint16(o, d, true);
      dv.setUint16(o + 2, Math.round(Math.max(0, Math.min(1, s)) * 65535), true);
      dv.setFloat32(o + 4, x, true);
      dv.setFloat32(o + 8, y, true);
      o += 12;
    }
  }
  return new Uint8Array(buf);
}

/** Rebuild a Plan on its units from a premade file. */
export function decodePlan(bytes: ArrayBuffer, units: Units, key: string): Plan {
  const dv = new DataView(bytes);
  if (dv.getUint32(0, false) !== 0x45415031) throw new Error("not a premade plan");
  const n = dv.getUint32(4, true);
  const U = dv.getUint32(8, true);
  if (U !== units.n) throw new Error(`plan has ${U} units, data has ${units.n}`);
  const real = (dv.getUint32(16, true) & 1) === 1;
  const maxDev = dv.getFloat32(20, true);
  const countiesSplit = dv.getUint32(24, true);
  const maps = dv.getUint32(28, true);
  const dist = new Uint16Array(U);
  let o = 32;
  let nodes = 0;
  for (let i = 0; i < U; i++, o += 2) dist[i] = dv.getUint16(o, true);
  // first pass: count nodes
  let q = o;
  for (let i = 0; i < U; i++) {
    if (dist[i] !== SPLIT) {
      nodes++;
      continue;
    }
    const c = dv.getUint16(q, true);
    nodes += c;
    q += 2 + 12 * c;
  }
  const x = new Float32Array(nodes);
  const y = new Float32Array(nodes);
  const pop = new Float64Array(nodes);
  const unit = new Int32Array(nodes);
  const county = new Int32Array(nodes);
  const district = new Int32Array(nodes);
  const frac = new Float64Array(nodes);
  let k = 0;
  for (let i = 0; i < U; i++) {
    if (dist[i] !== SPLIT) {
      x[k] = units.x[i];
      y[k] = units.y[i];
      pop[k] = units.pop[i];
      unit[k] = i;
      county[k] = units.county[i];
      district[k] = Math.min(n - 1, dist[i]);
      frac[k] = 1;
      k++;
      continue;
    }
    const c = dv.getUint16(o, true);
    o += 2;
    for (let j = 0; j < c; j++, o += 12) {
      const s = dv.getUint16(o + 2, true) / 65535;
      district[k] = Math.min(n - 1, dv.getUint16(o, true));
      frac[k] = s;
      pop[k] = units.pop[i] * s;
      x[k] = dv.getFloat32(o + 4, true);
      y[k] = dv.getFloat32(o + 8, true);
      unit[k] = i;
      county[k] = units.county[i];
      k++;
    }
  }
  const dPop = new Float64Array(n);
  for (let i = 0; i < nodes; i++) dPop[district[i]] += pop[i];
  if (real) {
    // real districts are equal in population by law; the precinct estimates (votes-based) aren't
    const tot = dPop.reduce((a, b) => a + b, 0);
    dPop.fill(tot / n);
  }
  return {
    key,
    state: units.state,
    n,
    precinct: units.precinct,
    x,
    y,
    pop,
    unit,
    county,
    district,
    dPop,
    pDist: Int32Array.from(district),
    pUnit: Int32Array.from(unit),
    pFrac: frac,
    stats: { maps, maxDev, countiesSplit, cutEdges: 0, real },
  };
}

/** One district holding everything (at-large seats). */
export function wholePlan(units: Units, key: string): Plan {
  const N = units.n;
  const dPop = new Float64Array(1);
  for (let i = 0; i < N; i++) dPop[0] += units.pop[i];
  return {
    key,
    state: units.state,
    n: 1,
    precinct: units.precinct,
    x: Float32Array.from(units.x),
    y: Float32Array.from(units.y),
    pop: Float64Array.from(units.pop),
    unit: Int32Array.from({ length: N }, (_, i) => i),
    county: Int32Array.from(units.county),
    district: new Int32Array(N),
    dPop,
    pDist: new Int32Array(N),
    pUnit: Int32Array.from({ length: N }, (_, i) => i),
    pFrac: new Float64Array(N).fill(1),
    stats: { maps: 1, maxDev: 0, countiesSplit: 0, cutEdges: 0 },
  };
}
