import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Simulator } from "../src/engine/simulate.ts";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { decodeGeo } from "../src/engine/geo.ts";
import type { Settings } from "../src/engine/types.ts";

const geo = decodeGeo(JSON.parse(readFileSync(new URL("../public/geo.json", import.meta.url), "utf8")));
const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
sim.geo = geo;
const S = (p: Partial<Settings>): Settings => ({ ...DEFAULT_SETTINGS, ...p }) as Settings;

test("UK template: the 50 states are one place, every seat in it", () => {
  const t0 = Date.now();
  const r = sim.run(S({ gov: "uk" }));
  const house = r.entities.filter((e) => e.seats.some((x) => x > 0));
  assert.equal(house.length, 1);
  assert.equal(house[0].name, "United States");
  assert.equal(house[0].seats.reduce((a, b) => a + b, 0), 435);
  assert.ok(Date.now() - t0 < 20000, `took ${Date.now() - t0} ms`);
});

test("UK template in the UK: Britain's four nations stay apart, Cornwall joins England", () => {
  const r = sim.run(S({ gov: "uk", region: "uk", expanded: true, houseSize: 650 }));
  const names = r.entities.filter((e) => e.seats.some((x) => x > 0)).map((e) => e.id).sort();
  assert.deepEqual(names, ["EN", "NI", "SL", "WL"]);
});
