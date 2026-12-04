// Decades: each census's seats and electors, the right places in play, and starting points that
// reproduce that decade's election.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { Simulator } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS, sizePresets } from "../src/engine/defaults.ts";
import { DECADE_IDS, atLargeSeats, decadeSeats, entitiesFor, realDistricts, senateSize } from "../src/data/decades.ts";
import type { Settings } from "../src/engine/types.ts";
import { eraParties } from "../src/data/eras.ts";
import type { DecadeId } from "../src/data/decades.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const pres = (decade: string): Settings => ({ ...DEFAULT_SETTINGS, decade, chamber: "president", system: "wta", parties: eraParties(decade as DecadeId) });
const ev = (decade: string) => {
  const r = sim.run(pres(decade));
  return Object.fromEntries(r.parties.map((p, j) => [p.id, r.totals[j]]));
};

test("every decade apportions exactly 435 seats", () => {
  for (const d of DECADE_IDS) {
    const h = sim.apportion({ ...DEFAULT_SETTINGS, decade: d });
    assert.equal(Object.values(h).reduce((a, b) => a + b, 0), 435, d);
  }
  assert.equal(decadeSeats("1930")!.NY, 45);
  assert.equal(decadeSeats("1960")!.CA, 38);
  assert.equal(decadeSeats("2030")!.TX, 42);
  assert.equal(decadeSeats("2030")!.CA, 48);
});

test("the 1930s-50s have 48 states, no electors for DC, and the Electoral College to match", () => {
  const e30 = entitiesFor("1930");
  assert.equal(e30.filter((e) => e.kind === "state").length, 48);
  assert.ok(!e30.some((e) => ((e.id === "AK" || e.id === "HI") && e.kind === "state") || e.id === "DC"));
  assert.equal(senateSize({ decade: "1930", expanded: false }), 96);
  const t = sim.run(pres("1930"));
  assert.equal(t.totalSeats, 531);
  assert.equal(sim.run(pres("1960")).totalSeats, 538);
});

test("starting points reproduce each decade's election", () => {
  // 1932: Roosevelt 472, Hoover 59 (winner take all, real results)
  const a = ev("1930");
  assert.ok(Math.abs(a.D - 472) <= 6, `1932 D ${a.D}`);
  // 1952: Eisenhower 442, Stevenson 89
  const b = ev("1950");
  assert.ok(Math.abs(b.R - 442) <= 6, `1952 R ${b.R}`);
  // 2016: Trump 304-306 pledged, Clinton 227-232
  const c = ev("2010");
  assert.ok(c.R >= 300 && c.R <= 312, `2016 R ${c.R}`);
});

test("real maps: members elected at large are counted with the districts", () => {
  assert.equal(atLargeSeats("1930", "NY"), 2);
  assert.equal(realDistricts("1930", "NY", 45), 43);
  assert.equal(atLargeSeats("1960", "AL"), 8);
  assert.equal(atLargeSeats("2020", "NY"), 0);
  const r = sim.run({ ...DEFAULT_SETTINGS, decade: "1930" });
  const ny = r.entities.find((e) => e.id === "NY")!;
  assert.equal(ny.total, 45);
  assert.equal(r.totalSeats, 435);
});

test("each decade offers its own House sizes", () => {
  const c30 = sizePresets(false, "1930").find((p) => p.desc === "size.cubeRoot")!.n;
  const c20 = sizePresets(false, "2020").find((p) => p.desc === "size.cubeRoot")!.n;
  assert.ok(c30 < c20, `${c30} < ${c20}`);
  assert.equal(sizePresets(false, "1930")[0].n, 48);
});
