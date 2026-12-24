// A place's precincts with an earlier election's votes: each county's votes that year, shared among them.
import type { GeoData, Units } from "./geo.ts";

/** How much of 2024's precinct pattern inside a county a past election still has (none before 1992). With these the
 *  real House districts of 2020 split 224 to 211, as they did, and 2000's 210 to 225 (207 to 228). */
const PATTERN: Record<number, number> = { 2020: 1, 2016: 0.95, 2012: 0.9, 2008: 0.85, 2000: 0.7, 1992: 0.5 };

/** A state's real House districts in an earlier election: which each of its precincts was in, and how far each
 *  district voted from what 2024's precincts would have it (added to the log-odds of a precinct's two-party
 *  vote; h/<year>-cd.json, tools/decades/cd-lean.ts). */
export interface DistrictLean {
  district: ArrayLike<number>;
  shift: readonly number[];
}
/** The file's form: each district's shift in thousandths, and each precinct's district as runs, "3.12,4.1"
 *  (district 3 twelve times, then district 4 once; numbers in base 36, "-" a county all in one district). */
export type RawLean = [shift: number[], district: string];
export function readLean([shift, runs]: RawLean): DistrictLean {
  const district: number[] = [];
  for (const run of runs.split(",")) {
    const [d, n] = run.split(".");
    for (let k = n === undefined ? 1 : parseInt(n, 36); k > 0; k--) district.push(d === "-" ? -1 : parseInt(d, 36));
  }
  return { district, shift: shift.map((x) => x / 1000) };
}

export function pastUnits(geo: GeoData, u: Units, past: ReadonlyMap<string, readonly [number, number, number]>, year: number, lean?: DistrictLean): Units {
  const keep = PATTERN[year] ?? 0;
  const known = lean && lean.district.length === u.n ? lean : null;
  // each county's units, with its people and its 2024 votes
  const by = new Map<number, { at: number[]; pop: number; d: number; r: number; t: number }>();
  for (let i = 0; i < u.n; i++) {
    let c = by.get(u.county[i]);
    if (!c) by.set(u.county[i], (c = { at: [], pop: 0, d: 0, r: 0, t: 0 }));
    c.at.push(i);
    c.pop += Math.max(u.pop[i], 1);
    c.d += u.d[i];
    c.r += u.r[i];
    c.t += u.t[i];
  }
  const d = new Float64Array(u.n);
  const r = new Float64Array(u.n);
  const t = new Float64Array(u.n);
  const logit = (x: number) => Math.log(x / (1 - x));
  const share = (x: number, y: number) => Math.min(0.98, Math.max(0.02, x / (x + y)));
  for (const [ci, c] of by) {
    const cty = geo.counties[ci];
    const v = cty ? past.get(cty.fips) : undefined;
    if (!v) {
      for (const i of c.at) {
        d[i] = u.d[i];
        r[i] = u.r[i];
        t[i] = u.t[i];
      }
      continue;
    }
    const local = keep > 0 && c.d > 0 && c.r > 0 && v[0] > 0 && v[1] > 0;
    const k = local ? keep : 0;
    const mean = local ? logit(share(c.d, c.r)) : 0;
    const now = local ? logit(share(v[0], v[1])) : 0;
    const two = v[0] + v[1] > 0 ? v[0] / (v[0] + v[1]) : 0;
    const p = new Float64Array(c.at.length).fill(two);
    const f = new Float64Array(c.at.length);
    let got = 0;
    c.at.forEach((i, q) => {
      f[q] = k * (u.t[i] / Math.max(c.t, 1)) + (1 - k) * (Math.max(u.pop[i], 1) / c.pop);
      if (k > 0 && u.d[i] + u.r[i] > 0) p[q] = 1 / (1 + Math.exp(-now - k * (logit(share(u.d[i], u.r[i])) - mean) - (known ? (known.shift[known.district[i]] ?? 0) : 0)));
      got += f[q] * p[q];
    });
    // the units add up to the county again: its Democrats and Republicans each scaled to their number
    const fd = got > 0 ? two / got : 1;
    const fr = got < 1 ? (1 - two) / (1 - got) : 1;
    c.at.forEach((i, q) => {
      const x = p[q] * fd;
      const y = (1 - p[q]) * fr;
      d[i] = (v[0] + v[1]) * f[q] * x;
      r[i] = (v[0] + v[1]) * f[q] * y;
      t[i] = d[i] + r[i] + (v[2] - v[0] - v[1]) * f[q];
    });
  }
  return { ...u, d, r, t };
}
