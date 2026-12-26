// Simulate: without a miss it is the scenario's own result; with one, both sides get their share of luck.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { Simulator } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { OddsRunner } from "../src/engine/odds.ts";
import type { Settings } from "../src/engine/types.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const all = (s: Settings, opt: { size?: number; runs?: number; seed?: number } = {}) => {
  const run = sim.run(s);
  const o = new OddsRunner(run, s, opt);
  while (!o.step(1000));
  return { run, odds: o.result() };
};
const D = DEFAULT_SETTINGS;
const CASES: [string, Settings][] = [
  ["House, districts", { ...D, chamber: "house", system: "fptp" }],
  ["House, lists", { ...D, chamber: "house", system: "pr" }],
  ["House, MMP", { ...D, chamber: "house", system: "mmp" }],
  ["House, parallel", { ...D, chamber: "house", system: "parallel" }],
  ["House, winner take all", { ...D, chamber: "house", system: "wta" }],
  ["a House of 30,000", { ...D, chamber: "house", system: "fptp", houseSize: 30000 }],
  ["Senate", { ...D, chamber: "senate", system: "fptp" }],
  ["Senate, MMP", { ...D, chamber: "senate", system: "mmp" }],
  ["President", { ...D, chamber: "president", system: "wta" }],
  ["President, Maine and Nebraska split", { ...D, chamber: "president", system: "wta", splitMeNe: true }],
  ["President, lists", { ...D, chamber: "president", system: "pr" }],
];
for (const [name, s] of CASES)
  test(`${name}: no miss gives the scenario's own result every time`, () => {
    const { run, odds } = all(s, { size: 0, runs: 3 });
    run.totals.forEach((v, j) => {
      assert.equal(odds.seats[j].lo, v, run.parties[j].id);
      assert.equal(odds.seats[j].hi, v, run.parties[j].id);
      assert.ok(Math.abs(odds.votes[j].mean - run.votes[j]) < 0.6, `${run.parties[j].id} ${odds.votes[j].mean} ${run.votes[j]}`);
    });
  });

test("the miss goes both ways, and every run ends somewhere", () => {
  for (const chamber of ["president", "house"] as const) {
    const { run, odds } = all({ ...D, chamber, system: chamber === "president" ? "wta" : "fptp" });
    assert.equal(odds.runs, 1000);
    assert.equal(odds.wins.reduce((a, b) => a + b, 0) + odds.hung, 1000);
    const top = run.totals.indexOf(Math.max(...run.totals));
    assert.ok(odds.seats[top].lo < run.totals[top] && odds.seats[top].hi > run.totals[top], `${chamber}: ${JSON.stringify(odds.seats[top])} around ${run.totals[top]}`);
    if (chamber === "house") assert.equal(odds.governs.reduce((a, b) => a + b, 0) + odds.nobody, 1000);
    else assert.ok(Math.abs(odds.tipping.reduce((a, b) => a + b.share, 0) - 1) < 1e-9);
  }
});

test("the average on the page: whole seats that add up, and the odds in each district", () => {
  for (const [name, s] of CASES) {
    const run = sim.run(s);
    const o = new OddsRunner(run, s, { runs: 200 });
    while (!o.step(1000));
    const a = o.average();
    const sum = (v: number[]) => v.reduce((x, y) => x + y, 0);
    assert.equal(sum(a.totals), run.totalSeats, name);
    a.entities.forEach((e, i) => {
      assert.equal(sum(e.seats), sum(run.entities[i].seats), `${name} ${e.id}`);
      for (const d of e.districts ?? []) if (d.odds !== undefined) assert.ok(d.odds > 0 && d.odds <= 1 && d.margin >= 0, `${name} ${e.id}`);
    });
  }
  // winner take all stays that way: a state's electors all go to one party, however close it was
  const s: Settings = { ...D, chamber: "president", system: "wta", splitMeNe: false };
  const run = sim.run(s);
  const o = new OddsRunner(run, s);
  while (!o.step(1000));
  const a = o.average();
  for (const e of a.entities) assert.equal(e.seats.filter((v) => v > 0).length, e.total ? 1 : 0, e.id);
  a.totals.forEach((v, j) => assert.equal(v, a.entities.reduce((x, e) => x + e.seats[j], 0)));
  // and the map can tell which could have gone either way
  const at = (id: string) => a.entities.find((e) => e.id === id)!.odds!;
  assert.ok(at("PA") < 0.95 && at("CA") > 0.99);
});

test("the average keeps to the rules in districts and with other ballots", () => {
  for (const s of [{ ...D, chamber: "house", system: "fptp" }, { ...D, chamber: "senate", system: "fptp" }, { ...D, chamber: "president", system: "wta", ballot: "rank" }, { ...D, chamber: "president", system: "wta", splitMeNe: true }] as Settings[]) {
    const run = sim.run(s);
    const o = new OddsRunner(run, s, { runs: 100 });
    while (!o.step(1000));
    const a = o.average();
    a.totals.forEach((v, j) => assert.equal(v, a.entities.reduce((x, e) => x + e.seats[j], 0), s.chamber));
    for (const e of a.entities) if (e.districts && s.chamber === "house") e.seats.forEach((v, j) => assert.equal(v, e.districts!.filter((d) => d.winner === j).length, e.id));
    if (s.chamber === "senate") for (const e of a.entities) assert.ok(e.seats.filter((v) => v > 0).length <= 1, e.id);
  }
});

test("the same seed gives the same odds", () => {
  const s: Settings = { ...D, chamber: "president", system: "wta" };
  assert.deepEqual(all(s, { runs: 50 }).odds, all(s, { runs: 50 }).odds);
  assert.notDeepEqual(all(s, { runs: 50 }).odds, all(s, { runs: 50, seed: 2 }).odds);
});
