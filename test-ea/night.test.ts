// Election night: the count only rises, ends on the night's own result, follows the scenario at 0, and never projects wrongly.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { Simulator } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { buildNight, leader, nightAt, reported, sharesAt, NIGHT_END, type Night } from "../src/engine/night.ts";
import type { Settings } from "../src/engine/types.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const pres: Settings = { ...DEFAULT_SETTINGS, chamber: "president", system: "wta" };
const run = sim.run(pres);
// the old 0-1 randomizer scale maps onto 0-10 points of polling miss
const night = (random: number, seed = 7, s = pres, r = run) => buildNight({ run: r, settings: s, entities: ENTITIES, seed, miss: random * 10 });

test("the count only rises and reaches everything by the end of the night", () => {
  for (const n of [night(0), night(1, 3)]) {
    for (const c of n.contests) {
      let prev = 0;
      for (let t = 0; t <= NIGHT_END; t++) {
        const r = reported(c, t);
        assert.ok(r >= prev - 1e-12, `${c.id} fell at ${t}`);
        prev = r;
      }
      assert.equal(reported(c, NIGHT_END), 1, c.id);
      assert.deepEqual(sharesAt(c, 1), c.final, c.id);
    }
  }
});

test("no polling miss: every contest ends exactly on the scenario", () => {
  const n = night(0);
  for (const c of n.contests) assert.deepEqual(c.final, c.base, c.id);
  assert.deepEqual(n.finalEV, run.totals);
  const end = nightAt(n, NIGHT_END);
  assert.deepEqual(end.ev, run.totals);
});

test("the same seed gives the same night; another seed a different one", () => {
  const a = night(0.8, 42);
  const b = night(0.8, 42);
  const strip = (n: Night) => n.contests.map((c) => [c.id, c.final, c.callAt, c.batches.length, reported(c, 200)]);
  assert.deepEqual(strip(a), strip(b));
  assert.notDeepEqual(strip(a), strip(night(0.8, 43)));
});

test("projections are never wrong and never taken back (unless the broadcast asks for errors)", () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const n = night(seed / 6, seed);
    for (const c of n.contests) {
      if (c.callAt === null) continue;
      assert.ok(c.callAt >= c.callAfter, `${c.id} projected before its polls closed`);
      for (let t = c.callAt; t <= NIGHT_END; t++) {
        const r = reported(c, t);
        if (r <= 0) continue;
        assert.equal(leader(sharesAt(c, r)), c.winner, `${c.id} (seed ${seed}) lead changed after the projection at ${c.callAt}`);
      }
    }
    // everything decided is projected by the end; the winner is projected only with a majority
    const end = nightAt(n, NIGHT_END);
    if (n.winner >= 0) {
      assert.ok(n.winAt !== null);
      assert.ok(nightAt(n, n.winAt!).ev[n.winner] >= n.majority);
      assert.ok(nightAt(n, n.winAt! - 1).ev[n.winner] < n.majority);
    } else assert.equal(n.winAt, null);
    assert.ok(end.ev.reduce((a, b) => a + b, 0) <= n.total);
  }
});

test("a big polling miss can move the result, but the count still lands on the night's own numbers", () => {
  let moved = false;
  for (let seed = 1; seed <= 12; seed++) {
    const n = night(1, seed);
    if (n.contests.some((c) => c.final.some((v, j) => Math.abs(v - c.base[j]) > 0.02))) moved = true;
    const end = nightAt(n, NIGHT_END);
    for (const x of end.contests) assert.deepEqual(x.shares, x.c.final);
  }
  assert.ok(moved);
});

test("polls close at their real times: nothing counted before 7 PM Eastern in the 50 states", () => {
  const n = night(0.5, 9);
  const early = nightAt(n, 59).contests.filter((x) => x.r > 0 && !["JP", "KR", "KP", "PH", "GU"].includes(x.c.place));
  assert.deepEqual(early.map((x) => x.c.id), []);
  const at7 = nightAt(n, 61).contests.filter((x) => x.c.close === 60).map((x) => x.c.place).sort();
  assert.ok(at7.includes("GA") && at7.includes("VA"));
  // Maine and Nebraska split their electors by district
  assert.ok(n.contests.some((c) => c.id === "NE-2") && n.contests.some((c) => c.id === "ME-1"));
});

test("reactions match what happened in the state", async () => {
  const { reactionFor } = await import("../src/ui/nightScript.ts");
  const n = night(0);
  const c = (final: number[], base: number[], ev = 10) => ({ final, base, winner: final.indexOf(Math.max(...final)), ev }) as unknown as Parameters<typeof reactionFor>[1];
  assert.equal(reactionFor(n, c([0.2, 0.3, 0.5], [0.3, 0.4, 0.3]), 0, 1, -1), "third");
  assert.equal(reactionFor(n, c([0.52, 0.48], [0.45, 0.55]), 0, 1, -1), "shock");
  assert.equal(reactionFor(n, c([0.505, 0.495], [0.51, 0.49]), 0, 1, -1), "nail");
  assert.equal(reactionFor(n, c([0.55, 0.45], [0.56, 0.44]), 0, 1, 1), "flip24");
  assert.equal(reactionFor(n, c([0.55, 0.45], [0.56, 0.44], 30), 0, 1, 0), "mega");
  assert.equal(reactionFor(n, c([0.7, 0.3], [0.7, 0.3]), 0, 1, 0), "landslide");
  assert.equal(reactionFor(n, c([0.58, 0.42], [0.58, 0.42]), 0, 1, 0), "safe");
});

test("lines vary: every version exists, none repeats before all have been used, nights differ", async () => {
  const { buildScript, VARIANTS, BANTER } = await import("../src/ui/nightScript.ts");
  const { en } = await import("../src/i18n/en.ts");
  const cat = en as Record<string, unknown>;
  for (const [k, n] of Object.entries(VARIANTS)) {
    assert.ok(k in cat, k);
    for (let v = 2; v <= n; v++) assert.ok(`${k}.${v}` in cat, `${k}.${v}`);
  }
  for (let q = 1; q <= BANTER; q++) assert.ok(`nd.bq.${q}` in cat && `nd.ba.${q}` in cat, `banter ${q}`);
  const namer = { place: (c: { id: string }) => c.id, who: (j: number) => `T${j}`, anchor: "M", clock: (t: number) => String(t), pct: (f: number) => `${Math.round(f * 100)}%`, pts: (f: number) => (f * 100).toFixed(1), list: (xs: string[]) => xs.join(", ") };
  const keysOf = (seed: number) => {
    const s = buildScript(night(0.3, seed), namer as never);
    return [...s.desks.flatMap((d) => d.lines.map((l) => [l.at, l.line.key] as const)), ...s.moments.filter((m) => m.line).map((m) => [m.start, m.line!.key] as const)].sort((a, b) => a[0] - b[0]).map((x) => x[1] as string);
  };
  const a = keysOf(3);
  const seen = new Map<string, string[]>();
  for (const k of a) {
    const base = k.replace(/\.\d+$/, "");
    const n = VARIANTS[base] ?? 1;
    const list = seen.get(base) ?? [];
    if (n > 1 && list.length < n) assert.ok(!list.includes(k), `${k} repeated before every version of ${base} was used`);
    seen.set(base, [...list, k]);
  }
  assert.ok(a.some((k) => k.startsWith("nd.bq.")), "some small talk");
  assert.notDeepEqual(keysOf(3), keysOf(4));
  assert.deepEqual(keysOf(3), keysOf(3));
});

test("the polling miss is correlated: most states move the same way as the national miss", () => {
  for (const seed of [2, 5, 11]) {
    const n = night(0.5, seed);
    if (Math.abs(n.natMiss) < 1.5) continue;
    const [A, B] = n.pair;
    const moves = n.contests.filter((c) => c.major && c.rule === "wta").map((c) => (c.final[A] - c.final[B]) - (c.base[A] - c.base[B]));
    const same = moves.filter((m) => Math.sign(m) === Math.sign(n.natMiss)).length;
    assert.ok(same / moves.length > 0.6, `seed ${seed}: ${same}/${moves.length} states moved with the national miss`);
  }
});
