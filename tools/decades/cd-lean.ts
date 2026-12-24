// How the real House districts of 2008 and 2012 voted for President, against what 2024's precincts say:
// public/h/<year>-cd.json, { state FIPS: [each district's shift, each precinct's district] } (engine/pastUnits.ts reads
// it). Cities voted less Democratic, against their suburbs, than their precincts do now: without this the 2008
// House came out 252 to 183 (it was 242 to 193) and 2012's 218 to 217 (209 to 226).
// Source: the presidential vote by congressional district, ext/data/pres_results_by_cd.csv in
//   https://github.com/elliottmorris/politicaldata (MIT), from the Almanac of American Politics.
// Some of its districts have two rows for a year, one on the lines of the time and one on later ones, in no
// order: the row nearest what the precincts say is the one taken (they then add up to the real totals).
// Usage: node --experimental-strip-types tools/decades/cd-lean.ts <pres_results_by_cd.csv> [public]
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ENTITIES } from "../../src/data/base.ts";
import { decodeGeo, decodeUnits } from "../../src/engine/geo.ts";
import { decodePlan } from "../../src/engine/premade.ts";
import { pastUnits, type DistrictLean, type RawLean } from "../../src/engine/pastUnits.ts";
import { realDistricts, decadeSeats, type DecadeId } from "../../src/data/decades.ts";

const [csv, pub = "public"] = process.argv.slice(2);
const J = (f: string) => JSON.parse(readFileSync(join(pub, f), "utf8"));
const geo = decodeGeo(J("geo.json"));
const rows = readFileSync(csv, "utf8").trim().split("\n").slice(1).map((l) => l.replace(/"/g, "").split(","));
const logit = (x: number) => Math.log(x / (1 - x));
for (const [year, decade, congress] of [[2008, "2000", 111], [2012, "2010", 113]] as [number, DecadeId, number][]) {
  const past = new Map(Object.entries(J(`h/${year}.json`) as Record<string, [number, number, number]>));
  const out: Record<string, RawLean> = {};
  let won = 0, before = 0, after = 0, n = 0, off = 0;
  for (const e of ENTITIES) {
    const seats = decadeSeats(decade)?.[e.id] ?? 0;
    if (!e.fips || !seats) continue;
    const nd = realDistricts(decade, e.id, seats);
    if (nd < 2) {
      const [d, r] = [...past].filter(([f]) => f.startsWith(e.fips!)).reduce((a, [, v]) => [a[0] + v[0], a[1] + v[1]], [0, 0]);
      for (const k of [0, 1, 2]) if (d > r) k === 0 ? won++ : k === 1 ? before++ : after++;
      n++;
      continue;
    }
    const u = decodeUnits(geo, e.fips, J(`p/${e.id}.json`));
    const buf = readFileSync(join(pub, `m/${e.id}/r${nd}-c${congress}.bin`));
    const plan = decodePlan(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, u, "");
    // each precinct's district: the one with most of it
    const at = new Int32Array(u.n).fill(-1), most = new Float64Array(u.n);
    for (let j = 0; j < plan.pDist.length; j++) if (plan.pFrac[j] > most[plan.pUnit[j]]) {
      most[plan.pUnit[j]] = plan.pFrac[j];
      at[plan.pUnit[j]] = plan.pDist[j];
    }
    // none for a county that's all in one: its votes are known
    const one = new Map<number, number>();
    at.forEach((d, i) => one.set(u.county[i], !one.has(u.county[i]) || one.get(u.county[i]) === d ? d : -2));
    const district = Array.from(at, (d, i) => (one.get(u.county[i]) === -2 ? d : -1));
    const shares = (lean?: DistrictLean) => {
      const v = pastUnits(geo, u, past, year, lean);
      const d = new Float64Array(nd), r = new Float64Array(nd);
      for (let j = 0; j < plan.pDist.length; j++) {
        d[plan.pDist[j]] += v.d[plan.pUnit[j]] * plan.pFrac[j];
        r[plan.pDist[j]] += v.r[plan.pUnit[j]] * plan.pFrac[j];
      }
      return Array.from(d, (x, i) => x / (x + r[i]));
    };
    const start = shares();
    const real = start.map((x, i) => {
      const c = rows.filter((r) => r[0] === e.id && Number(r[1]) === i + 1 && Number(r[2]) === year).map((r) => Number(r[4]) / (Number(r[4]) + Number(r[6])));
      if (!c.length) throw new Error(`${e.id} ${i + 1}: no result`);
      return c.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
    });
    const shift = new Array<number>(nd).fill(0);
    for (let k = 0; k < 250; k++) {
      const now = shares({ district, shift });
      now.forEach((x, i) => (shift[i] = Math.max(-2.5, Math.min(2.5, shift[i] + (logit(real[i]) - logit(x))))));
    }
    const end = shares({ district, shift });
    real.forEach((x, i) => {
      n++;
      if (x > 0.5) won++;
      if (start[i] > 0.5) before++;
      if (end[i] > 0.5) after++;
      off += (end[i] - x) ** 2;
    });
    const runs: string[] = [];
    for (let i = 0; i < district.length; ) {
      let j = i;
      while (j < district.length && district[j] === district[i]) j++;
      runs.push((district[i] < 0 ? "-" : district[i].toString(36)) + (j - i > 1 ? `.${(j - i).toString(36)}` : ""));
      i = j;
    }
    out[e.fips] = [shift.map((x) => Math.round(x * 1000)), runs.join(",")];
  }
  const text = JSON.stringify(out);
  writeFileSync(join(pub, `h/${year}-cd.json`), text);
  console.log(year, `${n} districts; Democratic: real ${won}, from 2024's precincts ${before}, now ${after}; off by ${(100 * Math.sqrt(off / n)).toFixed(2)} points; ${Math.round(text.length / 1024)} KB`);
}
