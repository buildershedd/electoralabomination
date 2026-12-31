// With the precincts loaded, they add up to what really happened: a district's to its result.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { HOUSE_RACES } from "../src/data/congress.ts";
import { US_RESULTS } from "../src/data/usResults.ts";
import { templateSettings } from "../src/data/eras.ts";
import { PAST_YEARS, Simulator, planKey, type PlanProvider } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { decodePlan, wholePlan } from "../src/engine/premade.ts";
import { delegations, racedHouse } from "../src/engine/raced.ts";
import { unitDistricts } from "../src/engine/redistrict.ts";
import { withTickets } from "../src/engine/tickets.ts";
import { decodeGeo, decodeUnits, type Units } from "../src/engine/geo.ts";
import type { Settings } from "../src/engine/types.ts";

const read = (p: string) => JSON.parse(readFileSync(new URL(`../public/${p}`, import.meta.url), "utf8"));
const geo = decodeGeo(read("geo.json"));
const units = new Map<string, Units>();
const unitsOf = (id: string) => {
  let u = units.get(id);
  if (!u) units.set(id, (u = decodeUnits(geo, ENTITIES.find((e) => e.id === id)!.fips!, read(`p/${id}.json`))));
  return u;
};
const provider: PlanProvider = {
  get(place, n, real) {
    const u = unitsOf(place);
    const key = planKey(place, n, real);
    if (n <= 1) return { plan: wholePlan(u, key), units: u };
    const c = typeof real === "string" ? real : "";
    const file = real === true ? `m/${place}/r${n}.bin` : `m/${place}/r${n}-${c}.bin`;
    const b = readFileSync(new URL(`../public/${file}`, import.meta.url));
    return { plan: decodePlan(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), u, key), units: u };
  },
  has: () => true,
  past: (year, place) => (PAST_YEARS.has(year) && existsSync(new URL(`../public/pre/${year}/${place}.json`, import.meta.url)) ? read(`pre/${year}/${place}.json`) : null),
};
const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
sim.geo = geo;
sim.plans = provider;
sim.budget = Infinity;

/** a state's precinct votes, added up by group */
function sums(s: Settings, id: string, of: ArrayLike<number>, groups: number) {
  const run = sim.run(s);
  const e = run.entities.find((x) => x.id === id)!;
  const got = sim.unitShares(ENTITIES.find((x) => x.id === id)!, unitsOf(id), s, e.shares);
  assert.ok(got.counted, `${id} not counted`);
  const P = s.parties.length;
  const out = Array.from({ length: groups }, () => new Array<number>(P).fill(0));
  for (let k = 0; k < of.length; k++) for (let j = 0; j < P; j++) if (of[k] >= 0) out[of[k]][j] += got.s[k * P + j] * got.w[k];
  return out.map((v) => { const t = v.reduce((a, b) => a + b, 0) || 1; return v.map((x) => (100 * x) / t); });
}

test("a House district's precincts add up to its result", () => {
  for (const [year, id] of [[2026, "OH"], [2026, "TX"], [2008, "PA"], [1968, "OH"]] as const) {
    const s = withTickets({ ...DEFAULT_SETTINGS, ...templateSettings(year), chamber: "house", system: "fptp" } as Settings);
    const n = delegations(year)[id].numbered;
    const drawn = provider.get(id, n, racedHouse(s)!.lines, null)!;
    const of = unitDistricts(drawn.plan, unitsOf(id).n);
    const got = sums(s, id, of, n);
    const iD = s.parties.findIndex((p) => p.id === "D");
    for (let k = 0; k < n; k++) {
      const race = HOUSE_RACES[year][`${id}-${k + 1}`][0];
      if (race.length > 1) assert.ok(Math.abs(got[k][iD] - race[1]!) < 1.5, `${year} ${id}-${k + 1}: ${got[k][iD].toFixed(1)} not ${race[1]}`);
    }
  }
});

test("a 2024 county's precincts add up to its real vote, with no luck of the night", () => {
  const s = withTickets({ ...DEFAULT_SETTINGS, ...templateSettings(2024) } as Settings);
  const u = unitsOf("MI");
  const counties = [...new Set(u.county)];
  const got = sums(s, "MI", Array.from(u.county, (c) => counties.indexOf(c)), counties.length);
  const iD = s.parties.findIndex((p) => p.id === "D");
  let worst = 0;
  counties.forEach((c, i) => {
    const real = geo.counties[c];
    if (real && real.d + real.r > 5000) worst = Math.max(worst, Math.abs(got[i][iD] - (100 * real.d) / (real.t || real.d + real.r)));
  });
  assert.ok(worst < 1.5, `worst county off by ${worst.toFixed(2)}`);
  assert.ok(US_RESULTS["2024"].MI);
});

test("each earlier year's precinct files lean as each county really voted", () => {
  for (const year of PAST_YEARS) for (const id of ["GA", "PA", "WI"]) {
    const h = read(`h/${year}.json`) as Record<string, [number, number, number]>;
    const u = unitsOf(id);
    const past = read(`pre/${year}/${id}.json`) as (0 | [number, number])[];
    assert.equal(past.length, u.n);
    const by = new Map<number, [number, number]>();
    past.forEach((p, k) => {
      if (!p) return;
      const a = by.get(u.county[k]) ?? [0, 0];
      a[0] += (p[0] / 1e4) * u.t[k];
      a[1] += (p[1] / 1e4) * u.t[k];
      by.set(u.county[k], a);
    });
    const off: number[] = [];
    for (const [c, [d, r]] of by) {
      const real = h[geo.counties[c]?.fips ?? ""];
      if (real) off.push(Math.abs(d / (d + r) - real[0] / (real[0] + real[1])));
    }
    off.sort((a, b) => a - b);
    assert.ok(off.length > 50 && off[off.length >> 1] < 0.015, `${year} ${id}: median ${off[off.length >> 1]} of ${off.length}`);
  }
});
