// Who makes up the vote: a state's or county's share of the vote in each category (data/issues.ts
// CATEGORIES), in any decade. States come from data/demogTables.ts. A county is its state's makeup
// moved by how the county's own census profile differs from the state's (more Black residents,
// more Black Protestants; more Hispanic residents, more Catholics; and so on).
import { STATE_BASE, STATE_COMP, COUNTY_BASE } from "./demogTables.ts";
import { CATEGORIES, DIMENSIONS, NCAT } from "./issues.ts";

const FIPS_ST: Record<string, string> = { "01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA", "08": "CO", "09": "CT", "10": "DE", "11": "DC", "12": "FL", "13": "GA", "15": "HI", "16": "ID", "17": "IL", "18": "IN", "19": "IA", "20": "KS", "21": "KY", "22": "LA", "23": "ME", "24": "MD", "25": "MA", "26": "MI", "27": "MN", "28": "MS", "29": "MO", "30": "MT", "31": "NE", "32": "NV", "33": "NH", "34": "NJ", "35": "NM", "36": "NY", "37": "NC", "38": "ND", "39": "OH", "40": "OK", "41": "OR", "42": "PA", "44": "RI", "45": "SC", "46": "SD", "47": "TN", "48": "TX", "49": "UT", "50": "VT", "51": "VA", "53": "WA", "54": "WV", "55": "WI", "56": "WY" };

/** a state's (or DC's) vote makeup in a decade; null for places without census data (the Expanded places) */
export function stateComposition(id: string, decade: string): Float64Array | null {
  const row = STATE_COMP[decade]?.[id] ?? STATE_COMP["2020"]?.[id];
  return row ? Float64Array.from(row) : null;
}

/**
 * A place outside the United States: its voters by age, sex and schooling, in the shares the American
 * electorate has them (no table covers the world). Race and religion divide American votes in a way
 * they don't elsewhere, so those two dimensions are left out and the other three carry the vote.
 */
export function plainComposition(nat: ArrayLike<number>): Float64Array {
  const kept = new Set(["age", "gender", "education"]);
  return Float64Array.from(CATEGORIES, ([, dim], c) => (kept.has(dim) ? (nat[c] * DIMENSIONS.length) / kept.size : 0));
}

const countyCache = new Map<string, Float64Array | null>();
/** a county's vote makeup in a decade, from its census profile against its state's */
export function countyComposition(fips: string, decade: string): Float64Array | null {
  const key = `${fips}@${decade}`;
  if (countyCache.has(key)) return countyCache.get(key)!;
  const st = FIPS_ST[fips.slice(0, 2)];
  const base = st ? stateComposition(st, decade) : null;
  const c = COUNTY_BASE[fips];
  const s = st ? STATE_BASE[st] : undefined;
  if (!base || !c || !s) {
    countyCache.set(key, base);
    return base;
  }
  const out = Float64Array.from(base);
  const ratio = (a: number, b: number) => Math.max(0.02, a + 0.3) / Math.max(0.3, b + 0.3);
  // race: each group's share moves by the county's census share against the state's
  const otherC = Math.max(0, 100 - c[0] - c[1] - c[2] - c[3]);
  const otherS = Math.max(0, 100 - s[0] - s[1] - s[2] - s[3]);
  const r = [ratio(c[0], s[0]), ratio(c[1], s[1]), ratio(c[2], s[2]), ratio(c[3], s[3]), ratio(otherC, otherS)];
  let t = 0;
  for (let k = 0; k < 5; k++) t += (out[k] *= r[k]);
  for (let k = 0; k < 5; k++) out[k] /= t || 1;
  // age: the 65+ share by the county's own, the rest split as in the state
  const senior = Math.min(0.6, base[7] * ratio(c[4], s[4]));
  const rest = (1 - senior) / Math.max(1e-6, base[5] + base[6]);
  out[5] = base[5] * rest;
  out[6] = base[6] * rest;
  out[7] = senior;
  // education
  const col = Math.min(0.85, base[10] * ratio(c[5], s[5]));
  out[10] = col;
  out[11] = 1 - col;
  // religion: Black Protestants follow Black residents, Catholics lean with Hispanic residents
  out[14] = base[14] * r[1];
  out[15] = base[15] * (1 + (c[2] - s[2]) / 100);
  let rt = 0;
  for (let k = 12; k < NCAT; k++) rt += out[k];
  for (let k = 12; k < NCAT; k++) out[k] /= rt || 1;
  countyCache.set(key, out);
  return out;
}

/** the census profile behind a county's makeup: % white, Black, Hispanic, Asian, % of adults 65+, % with a degree */
export const countyProfile = (fips: string): number[] | null => COUNTY_BASE[fips] ?? null;
