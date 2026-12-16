// The Expanded map per decade: decade populations, Alaska and Hawaii as territories before 1959,
// and every decade and chamber running with the extra places.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { Simulator } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { eraParties } from "../src/data/eras.ts";
import { DECADE_IDS, entitiesFor } from "../src/data/decades.ts";
import { statusOf } from "../src/data/expandedDecades.ts";
import type { Settings } from "../src/engine/types.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);

test("Alaska and Hawaii are territories (Expanded places) before 1959 and states after", () => {
  const e30 = entitiesFor("1930");
  assert.equal(e30.find((e) => e.id === "AK")?.kind, "expanded");
  assert.equal(e30.find((e) => e.id === "HI")?.pop, 368336);
  assert.equal(entitiesFor("1960").find((e) => e.id === "AK")?.kind, "state");
  assert.equal(statusOf("AK", "1950"), "usTerritory");
  assert.equal(statusOf("AK", "1960"), null);
  assert.equal(statusOf("PH", "1930"), "phCommonwealth");
  assert.equal(statusOf("PH", "1960"), "independent");
  assert.equal(statusOf("NL", "1940"), "nlDominion");
});

test("Expanded places take their decade's population", () => {
  assert.equal(entitiesFor("1930").find((e) => e.id === "JP")?.pop, 64450000);
  assert.equal(entitiesFor("1960").find((e) => e.id === "ON")?.pop, 6236092);
  assert.equal(entitiesFor("2020").find((e) => e.id === "JP")?.pop, ENTITIES.find((e) => e.id === "JP")?.pop);
});

test("every decade and chamber runs with the Expanded map", () => {
  for (const d of DECADE_IDS)
    for (const chamber of ["house", "senate", "president"] as const) {
      const s: Settings = { ...DEFAULT_SETTINGS, decade: d === "2020" ? undefined : d, expanded: true, chamber, system: chamber === "president" ? "wta" : "fptp", parties: eraParties(d) };
      const r = sim.run(s);
      assert.ok(r.totalSeats > 0, `${d} ${chamber}`);
      if (chamber === "house") assert.equal(r.totalSeats, 435, d);
      if (chamber === "senate") assert.equal(r.totalSeats, 2 * (ENTITIES.filter((e) => e.kind === "state" || (e.kind === "expanded" && !e.world)).length), `${d} senate`);
      const ak = r.entities.find((e) => e.id === "AK");
      assert.ok(ak && ak.total >= 1, `${d} ${chamber}: Alaska is on the map`);
    }
  // without the Expanded map the territories are not in play
  const plain = sim.run({ ...DEFAULT_SETTINGS, decade: "1930", parties: eraParties("1930") });
  assert.ok(!plain.entities.some((e) => e.id === "AK"));
});
