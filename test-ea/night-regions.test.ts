// Election night on maps other than the US: when the polls close there, whose clock it is, and that a
// map of hundreds of places doesn't queue hours of projection cards.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { setCustomPlaces } from "../src/data/regions.ts";
import { WORLD_BY_ID } from "../src/data/world.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { buildNight, firstOf, NIGHT_END, type Contest, type Night } from "../src/engine/night.ts";
import { Simulator } from "../src/engine/simulate.ts";
import type { Settings } from "../src/engine/types.ts";
import { buildScript } from "../src/ui/nightScript.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const nightOf = (o: Partial<Settings>): Night => {
  const settings: Settings = { ...DEFAULT_SETTINGS, chamber: "president", system: "wta", ...o };
  setCustomPlaces(settings.customPlaces);
  return buildNight({ run: sim.run(settings), settings, entities: sim.nightEntities(settings), seed: 3, miss: 0 });
};
const closeOf = (n: Night, id: string) => n.contests.find((c) => c.place === id)!.close;

test("the US keeps its real closing times, on its own map and with Canada", () => {
  const us = nightOf({ region: "usa" });
  assert.equal(us.local, false);
  assert.equal(closeOf(us, "PA"), 120);
  assert.equal(closeOf(us, "CA"), 300);
  const states = ENTITIES.filter((e) => e.kind === "state").map((e) => e.id);
  const both = nightOf({ region: "custom", expanded: true, customPlaces: [...states, "ON", "QC", "BC"] });
  assert.equal(both.local, false);
  assert.equal(closeOf(both, "PA"), 120);
  assert.equal(closeOf(both, "BC"), 300);
});

test("a map without the US runs on its own clock, its polls closing in waves early in the evening", () => {
  for (const region of ["de", "uk", "eu", "cn"] as const) {
    const n = nightOf({ region, expanded: true });
    assert.equal(n.local, true, region);
    const cs = n.contests.map((c) => c.close);
    assert.ok(Math.min(...cs) >= 60 && Math.max(...cs) <= 270, `${region}: ${Math.min(...cs)}–${Math.max(...cs)}`);
    assert.equal(firstOf(n), Math.min(...cs));
    assert.ok(n.contests.every((c) => c.winner < 0 || c.callAt !== null), region);
  }
});

test("the world's polls close from east to west, and its cards keep up with the clock", () => {
  const n = nightOf({ region: "world", expanded: true });
  const lon = (c: Contest) => WORLD_BY_ID.get(c.place)?.ll[0];
  const far = n.contests.filter((c) => (lon(c) ?? 0) > 100), west = n.contests.filter((c) => (lon(c) ?? 0) < 20 && (lon(c) ?? 0) > -20 && lon(c) !== undefined);
  const mean = (l: Contest[]) => l.reduce((a, c) => a + c.close, 0) / l.length;
  assert.ok(far.length > 20 && west.length > 20 && mean(far) + 30 < mean(west));
  const name = (c: Contest) => c.place;
  const script = buildScript(n, { place: name, who: String, anchor: "A", clock: String, pct: String, pts: String, list: (x) => x.join(), prior: () => -1 });
  for (const c of script.cards) if (c.kind === "calls") assert.ok(c.start - c.t <= 12, `a card ${c.start - c.t} minutes late`);
  assert.ok(script.cards.some((c) => c.more) && script.cards.every((c) => c.start < NIGHT_END + 30));
});
