// Real ballots: ranked, two rounds, approval, score, and several seats from one ranked ballot.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { TEMPLATES } from "../src/data/templates.ts";
import { BALLOT_RULES, countRace, countStv, leadIn, viewsOf } from "../src/engine/ballots.ts";
import { areaGroups, Simulator } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { OddsRunner } from "../src/engine/odds.ts";
import { buildNight, nightAt, NIGHT_END } from "../src/engine/night.ts";
import { packSettings, unpackSettings } from "../src/state/share.ts";
import { sanitize } from "../src/state/store.ts";
import type { Settings } from "../src/engine/types.ts";

const us = (...ids: string[]) => ids.map((id) => BUILTIN_PARTIES.find((p) => p.id === id)!);
const sum = (v: ArrayLike<number>) => Array.from(v).reduce((a, b) => a + b, 0);
const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const D = DEFAULT_SETTINGS;

test("ranked: Greens help the Democrats, Libertarians lean Republican, and some voters rank nobody", () => {
  for (const [third, helped] of [["G", 0], ["L", 1]] as const) {
    const c = countRace("rank", [42, 46, 12], viewsOf(us("D", "R", third)), true);
    const [a, b] = [c.rounds[0], c.rounds.at(-1)!];
    const gain = [b.votes[0] - a.votes[0], b.votes[1] - a.votes[1]];
    assert.ok(gain[helped] > gain[1 - helped], `${third}: ${gain}`);
    // a fifth to a third of them stop, as in Maine's and Alaska's counts
    assert.ok(b.spent > 0.12 * 0.2 && b.spent < 0.12 * 0.35, `${third}: ${b.spent}`);
  }
  assert.equal(countRace("rank", [42, 46, 12], viewsOf(us("D", "R", "G"))).winner, 0);
});

test("every ballot is somewhere in every round, and whoever has over half at the start wins", () => {
  const v = viewsOf(BUILTIN_PARTIES);
  for (const rule of ["rank", "tworound"] as const) {
    const c = countRace(rule, [38, 37, 9, 7, 4, 3, 2], v, true);
    for (const r of c.rounds) assert.ok(Math.abs(sum(r.votes) + r.spent - 1) < 1e-9);
    assert.deepEqual(countRace(rule, [51, 40, 9, 0, 0, 0, 0], v), { winner: 0, margin: 0.11, rounds: [] });
  }
  assert.equal(countRace("tworound", [38, 37, 9, 7, 4, 3, 2], v, true).rounds.length, 2);
});

test("leaving out the rounds changes nothing", () => {
  const v = viewsOf(BUILTIN_PARTIES);
  let seed = 7;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let k = 0; k < 300; k++) {
    const sh = BUILTIN_PARTIES.map(() => rnd() ** 3);
    for (const rule of BALLOT_RULES) {
      const [a, b] = [countRace(rule, sh, v), countRace(rule, sh, v, true)];
      assert.equal(a.winner, b.winner);
      assert.ok(Math.abs(a.margin - b.margin) < 1e-9 || a.margin > 0, rule);
      assert.ok(a.margin >= 0 && a.margin <= 1);
    }
    const n = 2 + (k % 8);
    assert.equal(sum(countStv(sh, n, v).seats), n);
  }
});

test("single transferable vote: two sides share an area about as they voted", () => {
  assert.deepEqual(countStv([60, 40], 5, viewsOf(us("D", "R"))).seats, [3, 2]);
  // a small party between quotas gets a seat its first choices alone would just miss
  const de = TEMPLATES.find((t) => t.id === "de")!.parties.filter((p) => ["de-cdu", "de-spd", "de-gru", "de-lin"].includes(p.id));
  assert.ok(countStv([40, 25, 15, 20], 5, viewsOf(de)).seats.filter((n) => n > 0).length >= 3);
});

test("areas: every district in one, of about the size asked for", () => {
  for (const [n, size] of [[1, 5], [7, 5], [8, 5], [38, 5], [52, 3]] as const) {
    const g = areaGroups(n, size);
    assert.deepEqual(g.flat().sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i));
    for (const a of g) assert.ok(a.length <= Math.ceil(size * 1.5), `${n}/${size}: ${a.length}`);
  }
});

const S = (p: Partial<Settings>): Settings => ({ ...D, ...p });
test("in an election: a House by STV fills every seat, and small parties do better than under one vote", () => {
  const one = sim.run(S({ system: "fptp" }));
  const stv = sim.run(S({ system: "stv" }));
  assert.equal(stv.totalSeats, 435);
  for (const e of stv.entities) {
    assert.deepEqual(e.areas!.reduce((a, x) => a.map((v, j) => v + x.seats[j]), e.seats.map(() => 0)), e.seats, e.id);
    e.seats.forEach((v, j) => assert.equal(e.districts!.filter((d) => d.winner === j).length, v, e.id));
  }
  const minor = (r: typeof one) => sum(r.votes.slice(2));
  assert.ok(minor(stv) > minor(one));
  assert.ok(minor(sim.run(S({ system: "fptp", ballot: "rank" }))) > minor(one));
  assert.equal(sim.run(S({ chamber: "senate", system: "stv" })).totalSeats, 100);
});

test("each ballot gives every presidential state one winner, the one its count names", () => {
  for (const ballot of BALLOT_RULES) {
    const s = S({ chamber: "president", system: "wta", splitMeNe: false, ballot });
    const r = sim.run(s);
    assert.equal(r.totalSeats, 538);
    for (const e of r.entities) {
      assert.equal(e.race!.winner, e.plurality, e.id);
      assert.deepEqual(leadIn(e), e.race);
      assert.equal(countRace(ballot, e.shares, viewsOf(r.parties)).winner, e.plurality);
    }
  }
});

test("Simulate without a miss, and election night without one, give the same result", () => {
  for (const s of [S({ system: "stv" }), S({ system: "fptp", ballot: "rank" }), S({ system: "mmp", ballot: "tworound" }), S({ chamber: "senate", system: "stv" }), S({ chamber: "president", system: "wta", ballot: "approval" })]) {
    const run = sim.run(s);
    const o = new OddsRunner(run, s, { size: 0, runs: 2 });
    while (!o.step(1000));
    assert.deepEqual(o.result().seats.map((x) => x.lo), run.totals, `${s.system} ${s.ballot}`);
    assert.equal(sum(o.average().totals), run.totalSeats);
    if (s.chamber !== "president") continue;
    const night = buildNight({ run, settings: s, entities: sim.nightEntities(s), seed: 3, miss: 0 });
    assert.deepEqual(night.finalEV, run.totals);
    assert.ok(nightAt(night, NIGHT_END).ev.every((v, j) => v <= run.totals[j]));
  }
});

test("links keep the ballot and the size of the areas, and nonsense is dropped", () => {
  const got = sanitize({ ...D, ...unpackSettings(JSON.parse(JSON.stringify(packSettings(S({ system: "stv", stvSeats: 7, ballot: "rank" }))))) });
  assert.equal(got.system, "stv");
  assert.equal(got.stvSeats, 7);
  assert.equal(got.ballot, "rank");
  const bad = sanitize({ ...D, ballot: "coin toss", stvSeats: 40 } as unknown as Settings);
  assert.ok(!("ballot" in bad) && !("stvSeats" in bad));
});
