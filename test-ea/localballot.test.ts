// State ballot access, one-state parties, and precinct divergence.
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

test("a state's +5 is five points above the country, and a county's +5 is five points above the state", () => {
  const open = sim.run(S({ advanced: true }), { count: false });
  const country = open.national!;
  const moved = sim.run(S({ advanced: true, stateDiv: { CA: { D: 5 } } }), { count: false });
  const j = DEFAULT_SETTINGS.parties.findIndex((p) => p.id === "D");
  const ca = moved.entities.find((e) => e.id === "CA")!.shares[j];
  assert.ok(Math.abs(ca - (country[j] + 5)) < 0.2, `California ${ca}, country ${country[j]}`);
  const tx = moved.entities.find((e) => e.id === "TX")!.shares[j];
  const tx0 = open.entities.find((e) => e.id === "TX")!.shares[j];
  assert.ok(Math.abs(tx - tx0) < 0.05, `Texas moved ${tx} from ${tx0}`);
  const parent = [52, 45, 3];
  const county = divergeFromState(parent, DEFAULT_SETTINGS.parties.slice(0, 3), { D: 5 }, undefined);
  assert.ok(Math.abs(county[0] - 57) < 1e-9);
});
