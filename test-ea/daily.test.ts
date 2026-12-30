// The daily challenge: the same puzzles for a date, a par that really is the fewest points, and goals
// that can be met.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Simulator } from "../src/engine/simulate.ts";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { applyChanges, changesFor, electorsAfter, goalMet, guessPuzzle, MAX_CHANGES, par, pastElection, runStates, settingsPuzzle, spendPuzzle, type Buyable } from "../src/engine/daily.ts";
import { DAILY_GOALS } from "../src/data/daily.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const days = ["2026-12-30", "2026-12-31", "2027-01-01", "2027-03-15", "2027-07-04"];

test("a date gives the same puzzles, and other dates others", () => {
  for (const d of days) {
    assert.deepEqual(spendPuzzle(sim, d).sale, spendPuzzle(sim, d).sale);
    assert.deepEqual(guessPuzzle(sim, d), guessPuzzle(sim, d));
    assert.equal(settingsPuzzle(d), settingsPuzzle(d));
    assert.equal(guessPuzzle(sim, d).states.length, 5);
  }
  assert.ok(new Set(days.map((d) => JSON.stringify(guessPuzzle(sim, d)))).size > 2);
});

test("par is the fewest points that can win", () => {
  const sale = [[10, 4], [20, 9], [5, 1], [8, 3], [15, 7], [3, 1]].map(([electors, cost], i) => ({ id: `${i}`, name: "", electors, cost, behind: 0 })) as Buyable[];
  for (let need = 1; need <= 61; need++) {
    let best = Infinity;
    for (let m = 0; m < 1 << sale.length; m++) {
      const got = sale.filter((_, i) => m & (1 << i));
      if (got.reduce((a, x) => a + x.electors, 0) >= need) best = Math.min(best, got.reduce((a, x) => a + x.cost, 0));
    }
    assert.equal(par(sale, need), best, `need ${need}`);
  }
});

test("buying the cheapest states at par wins, and one point less does not", () => {
  for (const d of days) {
    const p = spendPuzzle(sim, d);
    assert.ok(p.par >= 1 && electorsAfter(p.run, p.party, {}) < p.run.majority);
    // one cheapest set, found the same way
    let sets: { e: number; c: number; of: Record<string, number> }[] = [{ e: 0, c: 0, of: {} }];
    for (const x of p.sale) sets = sets.flatMap((s) => (s.c + x.cost > p.par ? [s] : [s, { e: s.e + x.electors, c: s.c + x.cost, of: { ...s.of, [x.id]: x.cost } }])).sort((a, b) => b.e - a.e || a.c - b.c).filter((s, i, all) => all.findIndex((o) => o.e >= s.e && o.c <= s.c) === i);
    const win = sets.find((s) => s.e >= p.need)!;
    assert.ok(win && win.c === p.par, `${d}: no set at par ${p.par}`);
    assert.ok(electorsAfter(p.run, p.party, win.of) >= p.run.majority);
  }
});

test("every goal on the list can be met as listed, and not by one change", () => {
  assert.ok(DAILY_GOALS.length >= 20);
  for (const g of DAILY_GOALS) {
    const base = pastElection(g.year);
    const what = `${g.year} ${g.party} ${g.state ?? "win"}`;
    assert.ok(g.solution.length >= 2 && g.solution.length <= MAX_CHANGES && g.solution.every((c) => changesFor(g.year).includes(c)), what);
    assert.ok(!goalMet(runStates(sim, base), g), `${what} is met already`);
    assert.ok(goalMet(runStates(sim, applyChanges(base, g.solution)), g), what);
    for (const c of changesFor(g.year)) assert.ok(!goalMet(runStates(sim, applyChanges(base, [c])), g), `${what} falls to ${c}`);
  }
});
