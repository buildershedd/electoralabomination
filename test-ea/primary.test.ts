// A primary opens on the real result, hands delegates out by the party's rules, and moves voters when
// the field changes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Simulator } from "../src/engine/simulate.ts";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { newCandidate, primarySettings, primaryShares } from "../src/engine/primary.ts";
import { delegates } from "../src/engine/delegates.ts";
import { PRIMARY_FIELDS } from "../src/data/primaries.ts";
import { PRIMARY_RESULTS } from "../src/data/primaryResults.ts";
import { currentScenario, getState, loadScenario, packedSettings, readScenario, update } from "../src/state/store.ts";
import { stable } from "../src/state/parts.ts";
import type { RunResult, Settings } from "../src/engine/types.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const open = (field: string, x: Partial<Settings> = {}) => ({ ...DEFAULT_SETTINGS, ...primarySettings(field), ...x }) as Settings;
const of = (r: RunResult, id: string) => r.totals[r.parties.findIndex((p) => p.id === id)] ?? 0;

test("every real field opens on each state's real shares", () => {
  for (const f of PRIMARY_FIELDS) {
    const s = open(f.id);
    for (const [st, x] of Object.entries(PRIMARY_RESULTS[f.id])) {
      if (!x.sh) continue;
      const total = x.sh.reduce((a, b) => a + b, 0);
      primaryShares(s, st).forEach((v, j) => assert.ok(Math.abs(v - (x.sh![j] / total) * 100) < 0.01, `${f.id} ${st} ${f.candidates[j].id}: ${v} against ${x.sh![j]}`));
    }
  }
});

test("the one who really won the nomination wins it, on delegates near the real ones", () => {
  const winners: Record<string, string> = { "2020D": "biden", "2016D": "clinton", "2016R": "trump", "2008D": "obama", "2008R": "mccain" };
  for (const f of PRIMARY_FIELDS) {
    const r = sim.run(open(f.id));
    const top = r.parties[r.totals.indexOf(Math.max(...r.totals))].id;
    assert.equal(top, winners[f.id], `${f.id}: ${r.parties.map((p, j) => `${p.id} ${r.totals[j]}`).join(", ")} of ${r.totalSeats}`);
    assert.equal(r.majority, Math.floor(r.totalSeats / 2) + 1);
  }
});

test("delegates by rule", () => {
  assert.deepEqual(delegates([60, 30, 10], 10, ["pr", 15]), [7, 3, 0]);
  assert.deepEqual(delegates([40, 35, 25], 10, ["wta", 0]), [10, 0, 0]);
  assert.deepEqual(delegates([55, 45], 9, ["most", 20]), [9, 0]);
  assert.deepEqual(delegates([40, 60], 9, ["district", 0], [], [0, 0]), [6, 3]);
  // the line of small candidates wins nothing
  assert.deepEqual(delegates([30, 70], 5, ["pr", 0], [false, true]), [5, 0]);
});

test("a candidate who drops out hands their voters mostly to whoever stood nearest", () => {
  const all = open("2020D");
  const out = open("2020D", { removed: ["sanders"] });
  const at = (s: Settings, id: string) => primaryShares(s, "NH")[s.parties.findIndex((p) => p.id === id)];
  assert.equal(at(out, "sanders"), 0);
  const gain = (id: string) => at(out, id) / at(all, id);
  assert.ok(gain("warren") > gain("bloomberg"), `Warren ×${gain("warren")}, Bloomberg ×${gain("bloomberg")}`);
  assert.ok(Math.abs(primaryShares(out, "NH").reduce((a, b) => a + b, 0) - 100) < 0.01);
});

test("a new candidate takes from the rest, and a field of your own works", () => {
  const s = open("2016D");
  const more = { ...s, parties: [...s.parties, newCandidate(s, "New")] };
  const before = primaryShares(s, "OH");
  const after = primaryShares(more, "OH");
  assert.ok(after[after.length - 1] > 3 && after[0] < before[0]);
  const own = sim.run(open("customR"));
  assert.ok(own.totalSeats > 2000 && own.totals.reduce((a, b) => a + b, 0) === own.totalSeats);
});

test("the rules can be switched for the whole country", () => {
  const pr = sim.run(open("2016R", { primary: { field: "2016R", rules: "pr" } }));
  const wta = sim.run(open("2016R", { primary: { field: "2016R", rules: "wta" } }));
  assert.ok(of(wta, "trump") > of(pr, "trump"));
  assert.ok(of(pr, "cruz") > of(wta, "cruz"));
});

test("a primary survives a share link, and leaving it brings the parties back", () => {
  const s = readScenario(packedSettings(open("2008R", { removed: ["romney"], primary: { field: "2008R", rules: "wta" } })))!;
  assert.deepEqual(s.primary, { field: "2008R", rules: "wta" });
  assert.deepEqual(s.removed, ["romney"]);
  assert.equal(s.tickets.mccain.pres.name, "John McCain");
  loadScenario(packedSettings(s));
  assert.equal(stable(currentScenario().primary), stable(s.primary));
  update({ chamber: "house" });
  assert.equal(getState().settings.primary, undefined);
  assert.ok(getState().settings.parties.some((p) => p.id === "D"));
});

test("Simulate runs a primary many times and hands out delegates each time", async () => {
  const { PrimaryOdds } = await import("../src/engine/primary.ts");
  const s = open("2008D");
  const run = sim.run(s);
  const odds = new PrimaryOdds(run, s, { runs: 200 });
  while (!odds.step(1000));
  const r = odds.result();
  assert.equal(r.wins.reduce((a, b) => a + b, 0) + r.hung, 200);
  // the closest race of the five: neither side is certain
  assert.ok(r.wins[0] > 20 && r.wins[1] > 2, `${r.wins}`);
  assert.equal(odds.average().totals.reduce((a, b) => a + b, 0), run.totalSeats);
});

test("a primary and the general-election parties never mix", async () => {
  const { mergeParts } = await import("../src/state/parts.ts");
  const general = readScenario(packedSettings(DEFAULT_SETTINGS as Settings))!;
  const primary = readScenario(packedSettings(open("2008D")))!;
  for (const [file, mine] of [[primary, general], [general, primary]]) {
    const got = mergeParts(file, mine, new Set(["election"]));
    assert.equal(stable(got.primary), stable(file.primary));
    assert.equal(stable(got.parties), stable(file.parties));
  }
  const odd = readScenario({ pm: "2008D" })!;
  assert.ok(odd.parties.some((p) => p.id === "obama") && !odd.parties.some((p) => p.id === "D"));
});

test("the groups vote as the exit polls reported, with the states on their real results", async () => {
  const { PRIMARY_EXITS } = await import("../src/data/primaryExits.ts");
  const { fitRun } = await import("../src/engine/primaryFitRun.ts");
  for (const [field, exit] of Object.entries(PRIMARY_EXITS)) {
    const got = fitRun(field, PRIMARY_RESULTS[field], 0);
    for (const [cat, want] of Object.entries(exit.groups))
      for (const [id, v] of Object.entries(want!)) assert.ok(Math.abs(got.groups[cat][id] * 100 - v) < 3, `${field} ${cat} ${id}: ${(got.groups[cat][id] * 100).toFixed(1)} against ${v}`);
  }
});

test("each party's electorate is its own, and independents join only where they may", async () => {
  const { electorate } = await import("../src/engine/primaryVote.ts");
  const { CATEGORIES } = await import("../src/data/issues.ts");
  const at = (cat: string) => CATEGORIES.findIndex(([c]) => c === cat);
  const d = open("2016D");
  const r = open("2016R");
  assert.ok(electorate(d, "SC").party[at("black")] > 0.5, "South Carolina's Democrats are mostly Black");
  assert.ok(electorate(r, "SC").party[at("black")] < 0.1);
  assert.ok(electorate(r, "UT").party[at("lds")] > 0.5);
  assert.equal(electorate(d, "NY").share, 0);
  assert.ok(electorate(d, "VT").share > 0.2);
});

test("a group that turns out more moves the result toward its candidate", async () => {
  const { primaryVote } = await import("../src/engine/primaryVote.ts");
  const s = open("2016D", { advanced: true });
  const base = primaryVote(s, "MI");
  const more = primaryVote({ ...s, groupTurnout: { young: 2 } }, "MI");
  const sanders = s.parties.findIndex((p) => p.id === "sanders");
  assert.ok(more.shares[sanders] > base.shares[sanders] + 1, `${base.shares[sanders]} then ${more.shares[sanders]}`);
  assert.ok(more.factor > 1.05);
});

test("counties differ by who lives there and add up to the state", async () => {
  const { primaryShares } = await import("../src/engine/primary.ts");
  const { countyComposition } = await import("../src/data/demography.ts");
  const s = open("2008D");
  const clinton = s.parties.findIndex((p) => p.id === "clinton");
  // Fulton County (Atlanta) and a mostly white one in north Georgia
  const city = primaryShares(s, "GA", countyComposition("13121", "2000"))[clinton];
  const hills = primaryShares(s, "GA", countyComposition("13111", "2000"))[clinton];
  assert.ok(hills > city + 5, `Fulton ${city.toFixed(1)}, Fannin ${hills.toFixed(1)}`);
});

test("a state moved by hand moves in a primary too", () => {
  const s = open("2016D");
  const at = (x: RunResult) => x.entities.find((e) => e.id === "OH")!.shares[x.parties.findIndex((p) => p.id === "sanders")];
  const moved = sim.run({ ...s, stateDiv: { OH: { sanders: 10 } } });
  assert.ok(at(moved) > at(sim.run(s)) + 6);
});
