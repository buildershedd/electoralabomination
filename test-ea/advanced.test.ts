// Advanced mode: untouched it votes as Simple mode; stances and issue weights move the vote; the
// makeup tables are proper shares; exit polls add back up to the place's result.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { Simulator } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { exitPoll } from "../src/engine/issues.ts";
import { countyComposition, stateComposition } from "../src/data/demography.ts";
import { CATEGORIES, DIMENSIONS, NCAT } from "../src/data/issues.ts";
import { DECADE_IDS } from "../src/data/decades.ts";
import type { Settings } from "../src/engine/types.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const pres: Settings = { ...DEFAULT_SETTINGS, chamber: "president", system: "wta" };
const totals = (s: Settings) => {
  const r = sim.run(s);
  return { ev: r.totals.slice(0, 2), vote: r.votes.slice(0, 2) };
};

test("Advanced mode with nothing changed gives the Simple result", () => {
  assert.deepEqual(totals({ ...pres, advanced: true }), totals(pres));
  const house = sim.run({ ...DEFAULT_SETTINGS, advanced: true });
  assert.deepEqual(house.totals, sim.run(DEFAULT_SETTINGS).totals);
});

test("a stance or an issue weight moves the vote", () => {
  const base = totals(pres).vote;
  const harder = totals({ ...pres, advanced: true, parties: pres.parties.map((p) => (p.id === "R" ? { ...p, stances: { immigration: 3 } } : p)) }).vote;
  assert.ok(harder[1] < base[1] - 0.3, `Republicans lose ground moving to the edge on immigration (${base[1]} -> ${harder[1]})`);
  const softer = totals({ ...pres, advanced: true, parties: pres.parties.map((p) => (p.id === "R" ? { ...p, stances: { morality: 0 } } : p)) }).vote;
  assert.ok(softer[1] > base[1] + 0.3, `and gain moving to the middle on morality (${softer[1]})`);
  const moved = totals({ ...pres, advanced: true, issueWeight: { immigration: 2 } }).vote;
  assert.notDeepEqual(moved, base);
});

test("every decade's makeup is a proper split of the vote in each dimension", () => {
  for (const d of DECADE_IDS)
    for (const st of ["AL", "CA", "NY", "UT", "DC"]) {
      const c = stateComposition(st, d)!;
      assert.equal(c.length, NCAT);
      for (const dim of DIMENSIONS) {
        const sum = CATEGORIES.reduce((a, [, dd], k) => a + (dd === dim ? c[k] : 0), 0);
        assert.ok(Math.abs(sum - 1) < 0.01, `${st} ${d} ${dim} ${sum}`);
      }
    }
  // counties differ from their state: Jefferson County AL (Birmingham) has more Black voters than the state
  assert.ok(countyComposition("01073", "2020")![1] > stateComposition("AL", "2020")![1]);
  assert.ok(stateComposition("MS", "1930")![1] < 0.1, "the Jim Crow South's vote was nearly all white");
});

test("exit polls add back up to the place's result", () => {
  const r = sim.run(pres);
  const pa = r.entities.find((e) => e.id === "PA")!;
  const ep = exitPoll(stateComposition("PA", "2020")!, pa.shares, pres, "2024");
  for (const dim of DIMENSIONS) {
    const d = ep[dim].reduce((a, row) => a + row.shares[0] * row.weight, 0);
    assert.ok(Math.abs(d - pa.shares[0]) < 0.5, `${dim}: ${d} vs ${pa.shares[0]}`);
  }
  const black = ep.race.find((x) => x.cat === "black")!.shares;
  assert.ok(black[0] > 70, "Black voters lean Democratic in 2024");
});
