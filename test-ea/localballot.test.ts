// State ballot access, one-state parties, independent presidential tickets, and precinct divergence.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { Simulator } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { divergeFromState } from "../src/engine/diverge.ts";
import type { PartyDef, Settings } from "../src/engine/types.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const S = (o: Partial<Settings>): Settings => ({ ...DEFAULT_SETTINGS, ...o });
const party = (over: Partial<PartyDef>): PartyDef => ({ id: "X", name: "Local", short: "LOC", color: "#e0610e", pos: [2, 2, 2], imp: [2, 2, 2], custom: true, ...over });

test("a +5 precinct divergence is five points above the state's share", () => {
  const parties = DEFAULT_SETTINGS.parties.slice(0, 3);
  const state = [52, 45, 3];
  const got = divergeFromState(state, parties, { [parties[0].id]: 5 }, undefined);
  assert.ok(Math.abs(got[0] - 57) < 1e-9, `leader ${got[0]}`);
  assert.ok(Math.abs(got.reduce((a, b) => a + b, 0) - 100) < 1e-6);
  assert.ok(got[1] < 45 && got[2] < 3);
});

test("a preference shift moves the precinct off the state before the points are added", () => {
  const parties = DEFAULT_SETTINGS.parties.slice(0, 3);
  const got = divergeFromState([50, 40, 10], parties, { [parties[0].id]: 5 }, [10, -10, 0]);
  // preference first: 60 / 30 / 10, then +5 on the first party
  assert.ok(Math.abs(got[0] - 65) < 1e-9, `leader ${got[0]}`);
});

test("a party that runs only in Texas is off the ballot everywhere else", () => {
  const p = party({ onlyIn: "TX" });
  const r = sim.run(S({ parties: [...DEFAULT_SETTINGS.parties, p] }), { count: false });
  const j = r.parties.findIndex((x) => x.id === "X");
  const tx = r.entities.find((e) => e.id === "TX")!.shares[j];
  const ca = r.entities.find((e) => e.id === "CA")!.shares[j];
  assert.equal(ca, 0);
  assert.ok(tx > 0, `Texas ${tx}`);
});

test("taking a party off one state's ballot leaves the others alone", () => {
  const open = sim.run(S({}), { count: false });
  const shut = sim.run(S({ ballotOff: { G: ["CA"] } }), { count: false });
  const j = DEFAULT_SETTINGS.parties.findIndex((p) => p.id === "G");
  assert.equal(shut.entities.find((e) => e.id === "CA")!.shares[j], 0);
  assert.ok(shut.entities.find((e) => e.id === "NY")!.shares[j] > 0);
  assert.ok(Math.abs(open.entities.find((e) => e.id === "NY")!.shares[j] - shut.entities.find((e) => e.id === "NY")!.shares[j]) < 1e-9);
});

test("an independent ticket is a presidential candidate, not a party", () => {
  const p = party({ id: "IND1", name: "Jane Roe", short: "Roe", independent: true, pos: [0, 0, 0] });
  const s = S({ parties: [...DEFAULT_SETTINGS.parties, p], tickets: { IND1: { pres: { name: "Jane Roe", home: "VT", div: [0, 0, 0] }, vp: { name: "Jon Doe", home: null, div: [0, 0, 0] } } } });
  const house = sim.run(s, { count: false });
  const j = house.parties.findIndex((x) => x.id === "IND1");
  assert.ok(house.entities.every((e) => e.shares[j] === 0));
  assert.equal(house.totals[j], 0);
  const pres = sim.run({ ...s, chamber: "president", system: "wta" }, { count: false });
  const votes = pres.entities.reduce((a, e) => a + e.shares[j], 0);
  assert.ok(votes > 0, `presidential share sum ${votes}`);
});
