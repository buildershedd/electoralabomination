import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { Simulator, planKey } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { decodeGeo, decodeUnits, countyUnits, type Units } from "../src/engine/geo.ts";
import { buildPlan, type Plan } from "../src/engine/redistrict.ts";
import type { Settings } from "../src/engine/types.ts";

const geo = decodeGeo(JSON.parse(readFileSync(new URL("../public/geo.json", import.meta.url), "utf8")));
const units = new Map<string, Units>();
for (const e of ENTITIES) if (e.fips) units.set(e.fips, decodeUnits(geo, e.fips, JSON.parse(readFileSync(new URL(`../public/p/${e.id}.json`, import.meta.url), "utf8"))));
const cache = new Map<string, Plan>();
const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
sim.geo = geo;
sim.plans = {
  get(st, n, sign, g) {
    const u = units.get(st)!;
    const k = planKey(st, n, sign, g, u.precinct);
    if (!cache.has(k)) cache.set(k, buildPlan(geo, u, n, sign, sign ? g : 0, k));
    return { plan: cache.get(k)!, units: u };
  },
};
const S = (o: Partial<Settings>): Settings => ({ ...DEFAULT_SETTINGS, ...o });

test("county file covers 50 states + DC with certified 2024 totals", () => {
  assert.equal(geo.byState.size, 51);
  let d = 0, r = 0, t = 0;
  for (const [dd, rr, tt] of geo.stateVotes.values()) { d += dd; r += rr; t += tt; }
  assert.equal(t, 154863739);
  assert.ok(Math.abs((d / t) * 100 - 48.43) < 0.01 && Math.abs((r / t) * 100 - 49.91) < 0.01);
});

test("precinct units cover every state with certified-level totals", () => {
  let n = 0;
  for (const u of units.values()) n += u.n;
  assert.ok(n > 160000, `units ${n}`);
  assert.equal(units.get("02")!.precinct, true); // Alaska file holds county units
});

test("drawn districts: equal population within 1.5% (precincts) and 5% (counties)", () => {
  for (const st of ["06", "48", "36", "17", "31"]) {
    const n = sim.apportion(DEFAULT_SETTINGS)[ENTITIES.find((e) => e.fips === st)!.id];
    for (const [u, tol] of [[units.get(st)!, 0.015], [countyUnits(geo, st), 0.05]] as const) {
      const p = buildPlan(geo, u, n, 0, 0);
      const avg = p.dPop.reduce((a, b) => a + b, 0) / n;
      for (const v of p.dPop) assert.ok(Math.abs(v / avg - 1) < tol, `${st} deviation ${(v / avg - 1) * 100}%`);
    }
  }
});

test("House with drawn districts lands near the 230 districts Trump carried", () => {
  const r = sim.run(DEFAULT_SETTINGS);
  assert.equal(r.pending, 0);
  assert.ok(r.entities.filter((e) => e.districts && e.total > 1).every((e) => e.drawn));
  assert.ok(r.totals[1] >= 224 && r.totals[1] <= 238, `R ${r.totals[1]}`);
});

test("the 312-226 Electoral College (NE-2 to Harris, ME-2 to Trump), fair or slightly gerrymandered", () => {
  for (const gerrymander of [0, 0.3]) {
    const r = sim.run(S({ chamber: "president", system: "wta", gerrymander }));
    assert.equal(r.totals[1], 312);
    assert.equal(r.totals[0], 226);
  }
});

test("swing moves district results the right way", () => {
  const base = sim.run(DEFAULT_SETTINGS).totals[0];
  const up = sim.run(S({ tweaks: { D: 3 } })).totals[0];
  assert.ok(up > base);
});

test("district ideology: baseline untouched; removing Greens helps Democrats most in progressive districts", () => {
  const base = sim.run(DEFAULT_SETTINGS).entities.find((x) => x.id === "CA")!;
  const noG = sim.run(S({ removed: ["G"] })).entities.find((x) => x.id === "CA")!;
  assert.ok(base.districts!.every((d) => d.pos && d.pos.every((v) => v >= -3.5 && v <= 3.5)));
  const rows = base.districts!.map((d, q) => ({ cult: d.pos![2], gain: noG.districts![q].shares[0] - d.shares[0] })).sort((a, b) => a.cult - b.cult);
  const k = Math.floor(rows.length / 4);
  const avg = (r: { gain: number }[]) => r.reduce((a, b) => a + b.gain, 0) / r.length;
  assert.ok(avg(rows.slice(0, k)) > avg(rows.slice(-k)), "progressive quarter gains more");
});
