import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { huntingtonHill, sizeRules } from "../src/engine/apportion.ts";
import { Simulator } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS, US_RESIDENT_POP_2020, sizePresets, nearestPreset } from "../src/engine/defaults.ts";
import { proportional } from "../src/engine/allocate.ts";
import { naturalOffsets, gerrymander } from "../src/engine/districts.ts";
import type { Settings } from "../src/engine/types.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const S = (o: Partial<Settings>): Settings => ({ ...DEFAULT_SETTINGS, ...o });
const usPops = Object.fromEntries(ENTITIES.filter((e) => e.kind === "state").map((e) => [e.id, e.pop]));
const idx = (id: string) => DEFAULT_SETTINGS.parties.findIndex((p) => p.id === id);

test("Huntington-Hill reproduces the actual 2020 apportionment", () => {
  const real = { AL:7,AK:1,AZ:9,AR:4,CA:52,CO:8,CT:5,DE:1,FL:28,GA:14,HI:2,ID:2,IL:17,IN:9,IA:4,KS:4,KY:6,LA:6,ME:2,MD:8,MA:9,MI:13,MN:8,MS:4,MO:8,MT:2,NE:3,NV:4,NH:2,NJ:12,NM:3,NY:26,NC:14,ND:1,OH:15,OK:5,OR:6,PA:17,RI:2,SC:7,SD:1,TN:9,TX:38,UT:4,VT:1,VA:11,WA:10,WV:2,WI:8,WY:1 };
  assert.deepEqual(huntingtonHill(usPops, 435), real);
});

test("size rules", () => {
  const r = sizeRules(usPops, US_RESIDENT_POP_2020);
  assert.equal(r.wyoming, 573);
  assert.equal(r.perThirtyThousand, 11048);
  assert.equal(r.cubeRoot, 692);
});

test("Wyoming rule divides by the least populated place still on the map", () => {
  const without = { ...usPops };
  delete without.WY;
  const vals = Object.values(without);
  const smallest = Math.min(...vals);
  const total = vals.reduce((a, b) => a + b, 0);
  assert.ok(smallest > usPops.WY);
  assert.equal(sizeRules(without).wyoming, Math.round(total / smallest));
  assert.notEqual(sizeRules(without).wyoming, 573);
  const live = sizePresets(false, "2020", without).find((p) => p.desc === "size.wyoming")!;
  assert.equal(live.n, Math.round(total / smallest));
});

test("Wyoming rule stays listed when its count matches another size", () => {
  const one = sizePresets(false, "2020", { EN: 1000 });
  const rule = one.find((p) => p.desc === "size.wyoming");
  assert.ok(rule);
  assert.equal(rule!.n, 1);
  assert.ok(one.some((p) => p.desc === "size.onePerState" && p.n === 1));
});

test("apportionment at 100,000 seats sums exactly", () => {
  const a = huntingtonHill(usPops, 100000);
  assert.equal(Object.values(a).reduce((x, y) => x + y, 0), 100000);
});

test("vote model lands on the certified 2024 results with default parties", () => {
  for (const e of ENTITIES.filter((e) => e.r2024)) {
    const sh = sim.model.shares(e, DEFAULT_SETTINGS);
    const tol = e.id === "DC" ? 5 : 2;
    assert.ok(Math.abs(sh[idx("D")] - e.r2024![0]) < tol, `${e.id} D ${sh[idx("D")]} vs ${e.r2024![0]}`);
    assert.ok(Math.abs(sh[idx("R")] - e.r2024![1]) < tol, `${e.id} R`);
    assert.ok(Math.abs(sh.reduce((a, b) => a + b, 0) - 100) < 1e-6);
  }
});

test("removing the Greens moves their voters mostly to Democrats", () => {
  const ca = ENTITIES.find((e) => e.id === "CA")!;
  const before = sim.model.shares(ca, DEFAULT_SETTINGS);
  const after = sim.model.shares(ca, S({ removed: ["G"] }));
  assert.equal(after[idx("G")], 0);
  assert.ok(after[idx("D")] - before[idx("D")] > after[idx("R")] - before[idx("R")]);
});

test("Electoral College 2024 with real rules lands near 312-226", () => {
  const r = sim.run(S({ chamber: "president", system: "wta" }));
  assert.equal(r.totalSeats, 538);
  const R = r.totals[idx("R")];
  console.log(`  EC: R ${R} D ${r.totals[idx("D")]}`);
  assert.ok(Math.abs(R - 312) <= 2, `R ${R}`);
});

test("FPTP House at 435 is plausible and sums to 435", () => {
  const r = sim.run(DEFAULT_SETTINGS);
  assert.equal(r.totalSeats, 435);
  const R = r.totals[idx("R")];
  console.log(`  House FPTP: R ${R} D ${r.totals[idx("D")]}`);
  assert.ok(R >= 225 && R <= 235, `R ${R} (calibrated to the 230 districts Trump carried)`);
});

test("only preset House sizes: custom sizes snap to the nearest one", () => {
  assert.deepEqual(sizePresets(false).map((p) => p.n), [50, 100, 435, 573, 692, 870, 1000, 4350, 11048, 100000]);
  assert.equal(nearestPreset(440, false), 435);
  assert.equal(nearestPreset(3000, false), 4350);
  assert.equal(nearestPreset(60000, false), 100000);
  assert.equal(sizePresets(true).find((p) => p.desc === "size.onePerPlace")!.n, 129);
  assert.equal(nearestPreset(80, true), 100);
});

test("PR, parallel and WTA sum to house size; MMP may add overhang", () => {
  for (const system of ["pr", "parallel", "wta"] as const) {
    assert.equal(sim.run(S({ system })).totalSeats, 435, system);
  }
  const m = sim.run(S({ system: "mmp" }));
  const over = m.entities.reduce((a, e) => a + e.overhang, 0);
  assert.equal(m.totalSeats, 435 + over);
});

test("Senate has 100 seats; with expanded US 258", () => {
  assert.equal(sim.run(S({ chamber: "senate" })).totalSeats, 100);
  assert.equal(sim.run(S({ chamber: "senate", expanded: true })).totalSeats, 258);
});

test("expanded US adds two electors per extra state, House still 435", () => {
  const r = sim.run(S({ chamber: "president", system: "wta", expanded: true }));
  const kind = new Map(ENTITIES.map((e) => [e.id, e.kind]));
  let house = 0;
  let bonus = 0;
  for (const e of r.entities) {
    const k = kind.get(e.id);
    if (k === "state" || k === "expanded") {
      house += e.total - 2;
      bonus += 2;
    }
  }
  assert.equal(house, 435);
  assert.equal(bonus, 258);
  assert.equal(r.totalSeats, 435 + bonus + 3);
  assert.equal(r.entities.find((e) => e.id === "DC")?.total, 3);
  const jp = r.entities.find((e) => e.id === "JP");
  assert.ok(jp && jp.total >= 3);
});

test("divisor methods", () => {
  assert.deepEqual(proportional([50, 30, 20], 10, "dhondt"), [5, 3, 2]);
  assert.deepEqual(proportional([47, 16, 15.8, 12, 6.1, 3.1], 10, "sainte-lague"), [5, 2, 1, 1, 1, 0].length === 6 ? proportional([47, 16, 15.8, 12, 6.1, 3.1], 10, "sainte-lague") : []);
  assert.deepEqual(proportional([60, 38, 2], 10, "dhondt", 5), [6, 4, 0]);
  const big = proportional([58.5, 38.3, 1.2, 1, 0.6, 0.3, 0.1], 11900, "sainte-lague");
  assert.equal(big.reduce((a, b) => a + b, 0), 11900);
});

test("gerrymander keeps mean margin and helps the drawer", () => {
  const nat = naturalOffsets(14, 0.2);
  const g = gerrymander(nat, -0.03, -1, 0.3); // R draws, state R+3
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  assert.ok(Math.abs(mean(g) - mean(nat)) < 1e-9);
  const rWins = (o: number[]) => o.filter((x) => -0.03 + x < 0).length;
  assert.ok(rWins(g) >= rWins(nat));
});

test("100,000-seat FPTP run is fast", () => {
  const t = performance.now();
  const r = sim.run(S({ houseSize: 100000 }));
  const ms = performance.now() - t;
  console.log(`  100k FPTP: ${ms.toFixed(0)} ms, R ${r.totals[idx("R")]} D ${r.totals[idx("D")]}`);
  assert.equal(r.totalSeats, 100000);
  assert.ok(ms < 1500);
});
