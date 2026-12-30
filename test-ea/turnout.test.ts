// Turnout: extra voters vote as their group does, and a midterm draws a midterm electorate.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyGroupTurnout, exitPoll } from "../src/engine/issues.ts";
import { stateComposition } from "../src/data/demography.ts";
import { Simulator } from "../src/engine/simulate.ts";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { templateSettings } from "../src/data/eras.ts";
import type { Settings } from "../src/engine/types.ts";

test("group turnout adds that group's own voters, no more and no fewer", () => {
  const s: Settings = { ...DEFAULT_SETTINGS, advanced: true, groupTurnout: { black: 1.5 } };
  const comp = stateComposition("GA", "2020")!;
  const shares = s.parties.map((p) => (p.id === "D" ? 49 : p.id === "R" ? 50 : p.id === "L" ? 1 : 0));
  const black = exitPoll(comp, shares, { ...s, groupTurnout: undefined }, "2024").race.find((r) => r.cat === "black")!;
  const got = applyGroupTurnout(shares, comp, s, "2024");
  assert.ok(Math.abs(got.factor - (1 + 0.5 * black.weight)) < 1e-9);
  shares.forEach((v, j) => {
    const want = (v + 0.5 * black.weight * black.shares[j]) / got.factor;
    assert.ok(Math.abs(got.shares[j] - want) < 0.01, `${s.parties[j].id}: ${got.shares[j]} against ${want}`);
  });
});

test("a midterm casts the ballots that were cast, far fewer than a presidential year's", () => {
  const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
  const cast = (year: number) => {
    const r = sim.run({ ...DEFAULT_SETTINGS, ...templateSettings(year) } as Settings);
    return r.entities.reduce((a, e) => a + (e.id === "DC" ? 0 : (e.cast ?? 0)), 0);
  };
  for (const [year, real] of [[2006, 80_264_180], [2010, 86_914_093]]) assert.ok(Math.abs(cast(year) / real - 1) < 0.01, `${year}: ${cast(year)}`);
  assert.ok(cast(2008) > 1.4 * cast(2010));
});
