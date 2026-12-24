// The real House districts of 2008 and 2012 (public/h/<year>-cd.json, tools/decades/cd-lean.ts): every state's
// precincts and districts are there, a county's votes stay its votes, and a district gets its real result.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ENTITIES } from "../src/data/base.ts";
import { realDistricts, decadeSeats } from "../src/data/decades.ts";
import { decodeGeo, decodeUnits } from "../src/engine/geo.ts";
import { decodePlan } from "../src/engine/premade.ts";
import { pastUnits, readLean, type RawLean } from "../src/engine/pastUnits.ts";

const url = (f: string) => new URL(`../public/${f}`, import.meta.url);
const J = (f: string) => JSON.parse(readFileSync(url(f), "utf8"));
const geo = decodeGeo(J("geo.json"));

test("2008 and 2012: each state's districts and precincts are in the file", () => {
  for (const [year, decade] of [[2008, "2000"], [2012, "2010"]] as const) {
    const all = J(`h/${year}-cd.json`) as Record<string, RawLean>;
    for (const e of ENTITIES) {
      const n = e.fips ? realDistricts(decade, e.id, decadeSeats(decade)?.[e.id] ?? 0) : 0;
      if (n < 2) continue;
      const l = readLean(all[e.fips!]);
      assert.equal(l.shift.length, n, `${year} ${e.id}`);
      assert.equal(l.district.length, J(`p/${e.id}.json`).u.length, `${year} ${e.id}`);
    }
  }
});

test("2008: Dallas and Houston's districts vote as they did, and their counties too", () => {
  const u = decodeUnits(geo, "48", J("p/TX.json"));
  const past = new Map(Object.entries(J("h/2008.json") as Record<string, [number, number, number]>));
  const lean = readLean((J("h/2008-cd.json") as Record<string, RawLean>)["48"]);
  const got = pastUnits(geo, u, past, 2008, lean);
  const buf = readFileSync(url("m/TX/r32-c111.bin"));
  const plan = decodePlan(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, u, "");
  const d = new Float64Array(32), r = new Float64Array(32);
  for (let j = 0; j < plan.pDist.length; j++) {
    d[plan.pDist[j]] += got.d[plan.pUnit[j]] * plan.pFrac[j];
    r[plan.pDist[j]] += got.r[plan.pUnit[j]] * plan.pFrac[j];
  }
  // Obama against McCain: the 7th (west Houston) 41-58, the 18th 77-22, the 32nd (north Dallas) 46-53
  for (const [k, want] of [[7, 41], [18, 77.5], [32, 46.4]]) assert.ok(Math.abs((100 * d[k - 1]) / (d[k - 1] + r[k - 1]) - want) < 1, `TX-${k}: ${(100 * d[k - 1]) / (d[k - 1] + r[k - 1])}`);
  let dem = 0;
  for (let i = 0; i < u.n; i++) if (geo.counties[u.county[i]].fips === "48201") dem += got.d[i];
  assert.ok(Math.abs(dem - past.get("48201")![0]) < 2);
});
