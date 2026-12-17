// New and edited parties: results must follow ideology and geography, not leftovers of the 2024 third-party vote.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { Simulator } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { decodeGeo, decodeUnits } from "../src/engine/geo.ts";
import type { PartyDef, Settings, Vec3 } from "../src/engine/types.ts";

const geo = decodeGeo(JSON.parse(readFileSync(new URL("../public/geo.json", import.meta.url), "utf8")));
const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
sim.geo = geo;
const byId = (id: string) => ENTITIES.find((e) => e.id === id)!;
const units = (id: string) => decodeUnits(geo, byId(id).fips!, JSON.parse(readFileSync(new URL(`../public/p/${id}.json`, import.meta.url), "utf8")));

const withNew = (pos: Vec3, extra: Partial<Settings> = {}): Settings => {
  const p: PartyDef = { id: "U1", name: "New", short: "NEW", color: "#e0610e", pos, imp: [2, 2, 2], custom: true };
  return { ...DEFAULT_SETTINGS, parties: [...DEFAULT_SETTINGS.parties, p], ...extra };
};

/** every US county: its 2024 two-party Democratic share and the scenario's shares */
function counties(s: Settings) {
  const run = sim.run(s);
  const out: { lean: number; s: number[]; name: string }[] = [];
  for (const r of run.entities) {
    const e = byId(r.id);
    if (!e.fips) continue;
    for (const [ci, v] of sim.countyShares(e, s, r.shares)) {
      const c = geo.counties[ci];
      if (c.d + c.r > 0) out.push({ lean: c.d / (c.d + c.r), s: v.s, name: `${c.name}, ${e.id}` });
    }
  }
  return out;
}
const top = (s: number[]) => s.indexOf(Math.max(...s));
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);

test("a far-right new party wins no county that voted Democratic, and is strongest where Republicans are", () => {
  const cs = counties(withNew([3, 3, 3]));
  const j = DEFAULT_SETTINGS.parties.length;
  const wrong = cs.filter((c) => c.lean > 0.5 && top(c.s) === j);
  assert.deepEqual(wrong.map((c) => c.name), []);
  const red = mean(cs.filter((c) => c.lean < 0.3).map((c) => c.s[j]));
  const blue = mean(cs.filter((c) => c.lean > 0.6).map((c) => c.s[j]));
  assert.ok(red > 4 * blue, `red ${red} vs blue ${blue}`);
  // and nowhere in a Democratic county does it pass a fifth of the vote
  const high = cs.filter((c) => c.lean > 0.5 && c.s[j] > 0.2);
  assert.deepEqual(high.map((c) => c.name), []);
});

test("a far-left new party wins no county that voted Republican", () => {
  const cs = counties(withNew([-3, -3, -3]));
  const j = DEFAULT_SETTINGS.parties.length;
  assert.deepEqual(cs.filter((c) => c.lean < 0.5 && top(c.s) === j).map((c) => c.name), []);
});

test("precincts follow the same rule (Mississippi, Texas, Vermont)", () => {
  for (const [id, pos] of [["MS", [3, 3, 3]], ["TX", [3, 3, 3]], ["VT", [-3, -3, -3]]] as const) {
    const s = withNew(pos as unknown as Vec3);
    const r = sim.run(s).entities.find((x) => x.id === id)!;
    const u = units(id);
    const us = sim.unitShares(byId(id), u, s, r.shares);
    const P = s.parties.length;
    let wrong = 0;
    for (let i = 0; i < u.n; i++) {
      if (u.d[i] + u.r[i] <= 0) continue;
      const row = Array.from(us.s.subarray(i * P, i * P + P));
      const lean = u.d[i] / (u.d[i] + u.r[i]);
      if (top(row) === P - 1 && (pos[0] > 0 ? lean > 0.5 : lean < 0.5)) wrong++;
    }
    assert.equal(wrong, 0, `${id}: ${wrong} precincts won on the wrong side`);
  }
});

test("a new party isn't shut out of a state just because its 2024 third-party vote was nil", () => {
  const s = withNew([0, 0, 0]);
  const run = sim.run(s);
  const j = s.parties.length - 1;
  const share = (id: string) => run.entities.find((e) => e.id === id)!.shares[j];
  // New York reports no third-party vote in the 2024 data
  assert.ok(share("NY") > share("NJ") / 10, `NY ${share("NY")} vs NJ ${share("NJ")}`);
});

test("one state's unusual third-party year doesn't hand a new party a landslide (2026 Wyoming)", () => {
  const s = withNew([3, 3, 3], { baseline: "2026" });
  const wy = sim.run(s).entities.find((e) => e.id === "WY")!;
  assert.ok(wy.shares[s.parties.length - 1] < 25, `WY ${wy.shares[s.parties.length - 1]}`);
  assert.equal(wy.plurality, DEFAULT_SETTINGS.parties.findIndex((p) => p.id === "R"));
});

test("editing a party and changing it back gives the original result; resimulating changes nothing", () => {
  const a = sim.run(DEFAULT_SETTINGS);
  const moved = { ...DEFAULT_SETTINGS, parties: DEFAULT_SETTINGS.parties.map((p) => (p.id === "R" ? { ...p, pos: [3, 3, 3] as Vec3 } : p)) };
  const b = sim.run(moved);
  assert.notDeepEqual(b.totals, a.totals);
  assert.deepEqual(sim.run(DEFAULT_SETTINGS), a);
  sim.reset();
  assert.deepEqual(sim.run(DEFAULT_SETTINGS), a);
  // adding then deleting a party
  sim.run(withNew([2, 2, 2]));
  assert.deepEqual(sim.run(DEFAULT_SETTINGS), a);
});

test("the default parties land on 2024 state by state", () => {
  // 3.6: the votes start from the ideology model, which places each state by its 2024 vote; only the
  // smaller parties' shares (set by ideology, not by their real 2024 vote) move it off
  const run = sim.run(DEFAULT_SETTINGS);
  let sum = 0;
  let n = 0;
  for (const r of run.entities) {
    const e = byId(r.id);
    if (!e.r2024) continue;
    const miss = Math.max(Math.abs(r.shares[0] - e.r2024[0]), Math.abs(r.shares[1] - e.r2024[1]));
    assert.ok(miss < (e.id === "DC" ? 5 : 2), `${e.id} off by ${miss.toFixed(2)}`);
    sum += miss;
    n++;
  }
  assert.ok(sum / n < 0.6, `mean miss ${(sum / n).toFixed(2)}`);
});
