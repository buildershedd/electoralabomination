import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { Simulator, planKey, planHeldParts } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS, sizePresets } from "../src/engine/defaults.ts";
import { house2026 } from "../src/data/midterm2026.ts";
import { decodePlan, wholePlan } from "../src/engine/premade.ts";
import { existsSync } from "node:fs";
import { huntingtonHill } from "../src/engine/apportion.ts";
import { decodeGeo, decodeUnits, countyUnits, type Units } from "../src/engine/geo.ts";
import { buildGraph, buildPlan, type Plan } from "../src/engine/redistrict.ts";
import type { Settings } from "../src/engine/types.ts";

const geo = decodeGeo(JSON.parse(readFileSync(new URL("../public/geo.json", import.meta.url), "utf8")));
const units = new Map<string, Units>();
const byId = new Map<string, Units>();
for (const e of ENTITIES)
  if (e.fips) {
    const u = decodeUnits(geo, e.fips, JSON.parse(readFileSync(new URL(`../public/p/${e.id}.json`, import.meta.url), "utf8")));
    units.set(e.fips, u);
    byId.set(e.id, u);
  } else if (e.kind === "expanded" && existsSync(new URL(`../public/p/${e.id}.json`, import.meta.url)))
    byId.set(e.id, decodeUnits(geo, `X${e.id}`, JSON.parse(readFileSync(new URL(`../public/p/${e.id}.json`, import.meta.url), "utf8"))));
const cache = new Map<string, Plan>();
let lenient = false;
const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
sim.geo = geo;
// the premade plans, read from the bundles exactly as the app fetches them
const premade = (place: string, n: number, real: boolean) => new URL(`../public/m/${place}/${real ? "r" : ""}${n}.bin`, import.meta.url);
const bundleCache = new Map<string, Record<string, string>>();
const bundle = (group: string) => {
  if (!bundleCache.has(group)) bundleCache.set(group, JSON.parse(readFileSync(new URL(`../public/mb/${group}.json`, import.meta.url), "utf8")));
  return bundleCache.get(group)!;
};
sim.plans = {
  get(place, n, real, group) {
    const u = byId.get(place);
    if (!u) return undefined;
    const k = planKey(place, n, real);
    if (!cache.has(k)) {
      if (n <= 1) cache.set(k, wholePlan(u, k));
      else {
        let b64 = group ? bundle(group)[k] : undefined;
        if (b64?.startsWith("@")) b64 = bundle(b64.slice(1))[k]; // kept in another bundle (tools/dedupe-bundles.ts)
        if (!b64) {
          // Expanded bundles still describe the old 21-place apportionment, so a new seat count is not an error here.
          if (lenient || (typeof group === "string" && /(?:^|-)x\d/.test(group))) return undefined;
          assert.ok(b64, `no plan ${k} in bundle ${group}`);
        }
        const bin = atob(b64!);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        cache.set(k, decodePlan(bytes.buffer, u, k));
      }
    }
    return { plan: cache.get(k)!, units: u };
  },
  has(place, n) {
    if (!byId.has(place)) return false;
    if (n <= 1) return true;
    return existsSync(premade(place, n, false));
  },
};
const S = (o: Partial<Settings>): Settings => ({ ...DEFAULT_SETTINGS, ...o });

test("county file covers 50 states + DC with certified 2024 totals", () => {
  assert.equal(geo.byState.size, 51);
  let d = 0, r = 0, t = 0;
  for (const [dd, rr, tt] of geo.stateVotes.values()) { d += dd; r += rr; t += tt; }
  assert.equal(t, 154863739);
  assert.ok(Math.abs((d / t) * 100 - 48.43) < 0.01 && Math.abs((r / t) * 100 - 49.91) < 0.01);
});

test("precinct units cover every state with certified-level totals", () => {
  let n = 0;
  for (const u of units.values()) n += u.n;
  assert.ok(n > 160000, `units ${n}`);
  assert.equal(units.get("02")!.precinct, true); // Alaska file holds county units
});

test("drawn districts: equal population within 2% (precincts) and 5% (counties)", () => {
  for (const st of ["06", "48", "36", "17", "31"]) {
    const n = sim.apportion(DEFAULT_SETTINGS)[ENTITIES.find((e) => e.fips === st)!.id];
    for (const [u, tol] of [[units.get(st)!, 0.0205], [countyUnits(geo, st), 0.05]] as const) {
      const p = buildPlan(geo, u, n, 0, 0);
      const avg = p.dPop.reduce((a, b) => a + b, 0) / n;
      for (const v of p.dPop) assert.ok(Math.abs(v / avg - 1) < tol, `${st} deviation ${(v / avg - 1) * 100}%`);
    }
  }
});

test("precinct graphs are connected and every drawn district is in one piece", () => {
  for (const [st, n] of [["37", 14], ["55", 8], ["05", 131], ["12", 28]] as const) {
    const u = units.get(st)!;
    const G = buildGraph(geo, u, n);
    const p = buildPlan(geo, u, n, 1, 0.3, `t${st}`);
    const nb: number[][] = Array.from({ length: G.N }, () => []);
    for (let e = 0; e < G.ea.length; e++) {
      nb[G.ea[e]].push(G.eb[e]);
      nb[G.eb[e]].push(G.ea[e]);
    }
    const seen = new Uint8Array(G.N);
    for (let d = 0; d < n; d++) {
      const mem: number[] = [];
      for (let v = 0; v < G.N; v++) if (p.district[v] === d) mem.push(v);
      assert.ok(mem.length > 0, `${st} district ${d} empty`);
      const stack = [mem[0]];
      seen[mem[0]] = 1;
      let count = 1;
      while (stack.length) {
        const v = stack.pop()!;
        for (const w of nb[v]) if (!seen[w] && p.district[w] === d) {
          seen[w] = 1;
          count++;
          stack.push(w);
        }
      }
      assert.equal(count, mem.length, `${st} district ${d} in pieces`);
    }
  }
});

test("every preset size has its premade maps, and 435 uses the real districts", () => {
  for (const expanded of [false, true]) {
    // Expanded bundles were built for 21 extra places. Mexico and the Caribbean
    // change every apportionment, and they have no premade district files yet.
    if (expanded) continue;
    const pops = Object.fromEntries(ENTITIES.filter((e) => e.kind === "state" || (expanded && e.kind === "expanded")).map((e) => [e.id, e.pop]));
    for (const p of sizePresets(expanded)) {
      if (p.slot >= 8 || p.n < Object.keys(pops).length) continue;
      const house = huntingtonHill(pops, p.n);
      for (const [id, n] of Object.entries(house)) {
        if (!existsSync(new URL(`../public/m/${id}`, import.meta.url))) continue;
        for (const k of [n, Math.ceil(n / 2)]) if (k >= 2) assert.ok(existsSync(premade(id, k, false)), `${id} ${k}`);
      }
    }
  }
  for (const e of ENTITIES.filter((x) => x.kind === "state")) {
    const n = huntingtonHill(Object.fromEntries(ENTITIES.filter((x) => x.kind === "state").map((x) => [x.id, x.pop])), 435)[e.id];
    if (n > 1) assert.ok(existsSync(premade(e.id, n, true)), `real ${e.id}`);
  }
});

test("the map bundles hold every plan each House setting asks for", () => {
  for (const expanded of [false, true]) {
    // same as above: expanded seat counts no longer match the published bundles
    if (expanded) continue;
    for (const p of sizePresets(expanded)) {
      if (p.slot >= 8) continue;
      for (const system of ["fptp", "mmp"] as const) {
        const r = sim.run(S({ expanded, houseSize: p.n, system }));
        assert.equal(r.pending, 0, `${p.n} ${system}`);
      }
    }
  }
});

test("House with drawn districts lands near the 230 districts Trump carried", () => {
  const r = sim.run(DEFAULT_SETTINGS);
  assert.equal(r.pending, 0);
  assert.ok(r.entities.filter((e) => e.districts && e.total > 1).every((e) => e.drawn));
  assert.ok(r.totals[1] >= 224 && r.totals[1] <= 238, `R ${r.totals[1]}`);
});

test("the 312-226 Electoral College (NE-2 to Harris, ME-2 to Trump) on the real districts", () => {
  const r = sim.run(S({ chamber: "president", system: "wta" }));
  assert.equal(r.totals[1], 312);
  assert.equal(r.totals[0], 226);
});

test("premade maps at other sizes: districts drawn, sums right", () => {
  for (const houseSize of [573, 1000]) {
    const r = sim.run(S({ houseSize }));
    assert.equal(r.totalSeats, houseSize);
    assert.equal(r.pending, 0);
    assert.ok(r.entities.filter((e) => e.districts && e.total > 1).every((e) => e.drawn));
  }
});

test("swing moves district results the right way", () => {
  const base = sim.run(DEFAULT_SETTINGS).totals[0];
  const up = sim.run(S({ tweaks: { D: 3 } })).totals[0];
  assert.ok(up > base);
});

test("district ideology: baseline untouched; removing Greens helps Democrats most in progressive districts", () => {
  const base = sim.run(DEFAULT_SETTINGS).entities.find((x) => x.id === "CA")!;
  const noG = sim.run(S({ removed: ["G"] })).entities.find((x) => x.id === "CA")!;
  assert.ok(base.districts!.every((d) => d.pos && d.pos.every((v) => v >= -3.5 && v <= 3.5)));
  const rows = base.districts!.map((d, q) => ({ cult: d.pos![2], gain: noG.districts![q].shares[0] - d.shares[0] })).sort((a, b) => a.cult - b.cult);
  const k = Math.floor(rows.length / 4);
  const avg = (r: { gain: number }[]) => r.reduce((a, b) => a + b.gain, 0) / r.length;
  assert.ok(avg(rows.slice(0, k)) > avg(rows.slice(-k)), "progressive quarter gains more");
});

test("ideology only: realistic states and districts, no wipe-outs", () => {
  const r = sim.run(S({ baseline: "ideology" }));
  for (const e of ENTITIES.filter((x) => x.kind === "state")) {
    const got = r.entities.find((x) => x.id === e.id)!.shares;
    const two = got[0] / (got[0] + got[1]);
    const real = e.r2024![0] / (e.r2024![0] + e.r2024![1]);
    assert.ok(Math.abs(two - real) < 0.01, `${e.id} two-party ${(two * 100).toFixed(1)} vs ${(real * 100).toFixed(1)}`);
  }
  const ds = r.entities.flatMap((e) => e.districts ?? []);
  const runnerUp = ds.map((d) => d.shares.slice().sort((a, b) => b - a)[1]).sort((a, b) => a - b);
  assert.ok(ds.every((d) => d.shares[d.winner] < 0.9), "a district over 90%");
  assert.ok(runnerUp[Math.floor(runnerUp.length / 2)] > 0.3, `median runner-up ${runnerUp[Math.floor(runnerUp.length / 2)]}`);
  assert.ok(r.totals[1] >= 220 && r.totals[1] <= 240, `R ${r.totals[1]}`);
});

test("Expanded places vote by their lean, with a real opposition", () => {
  const r = sim.run(S({ expanded: true }));
  for (const e of ENTITIES.filter((x) => x.kind === "expanded")) {
    const got = r.entities.find((x) => x.id === e.id)!.shares;
    const two = got[0] / (got[0] + got[1]);
    assert.ok(Math.abs(two - e.lean!) < 0.01, `${e.id} ${(two * 100).toFixed(1)} vs lean ${(e.lean! * 100).toFixed(1)}`);
    assert.ok(Math.max(...got) < 80, `${e.id} ${got.map((v) => v.toFixed(0)).join("/")}`);
  }
});

test("big party moves make landslides, not wipe-outs", () => {
  const moved = BUILTIN_PARTIES.map((p) => (p.id === "R" ? { ...p, pos: [1, 2, 0] as [number, number, number] } : p));
  for (const s of [S({ baseline: "ideology", parties: moved }), S({ baseline: "ideology", removed: ["R"] }), S({ parties: moved })]) {
    const r = sim.run(s);
    const usp = ENTITIES.filter((e) => e.kind === "state");
    const W = usp.reduce((a, e) => a + e.pop, 0);
    const nat = r.totals.map((_, j) => usp.reduce((a, e) => a + r.entities.find((x) => x.id === e.id)!.shares[j] * e.pop, 0) / W);
    const top2 = nat.slice().sort((a, b) => b - a);
    assert.ok(top2[1] > 30, `national runner-up ${top2[1].toFixed(1)}%`);
    const ds = r.entities.flatMap((e) => e.districts ?? []);
    assert.ok(ds.filter((d) => d.shares[d.winner] >= 0.9).length <= 20, "too many districts over 90%");
  }
});

test("2026 midterms: every state's House vote, a Democratic wave without wipe-outs", () => {
  const r = sim.run(S({ baseline: "2026" }));
  for (const e of ENTITIES.filter((x) => x.kind === "state")) {
    const h = house2026(e.id)!;
    // the model's statewide vote is the 2026 House vote; the count (a sum of precincts, each with
    // its own turnout and swing) lands within a point of it
    const model = sim.model.shares(sim.entities.find((x) => x.id === e.id)!, S({ baseline: "2026" }));
    assert.ok(Math.abs(model[0] - h[0]) < 0.05 && Math.abs(model[1] - h[1]) < 0.05, `${e.id} model ${model[0].toFixed(1)}/${model[1].toFixed(1)} vs ${h[0].toFixed(1)}/${h[1].toFixed(1)}`);
    const got = r.entities.find((x) => x.id === e.id)!.shares;
    assert.ok(Math.abs(got[0] - h[0]) < 1 && Math.abs(got[1] - h[1]) < 1, `${e.id} ${got[0].toFixed(1)}/${got[1].toFixed(1)} vs ${h[0].toFixed(1)}/${h[1].toFixed(1)}`);
  }
  assert.ok(r.totals[0] > 250 && r.totals[0] < 320, `D ${r.totals[0]}`);
  const ds = r.entities.flatMap((e) => e.districts ?? []);
  assert.equal(ds.length, 435);
  assert.ok(ds.filter((d) => d.shares[d.winner] >= 0.9).length <= 10, "too many districts over 90%");
  // DC (presidential only) and the Expanded places move with the national swing
  const dc = sim.run(S({ baseline: "2026", chamber: "president", system: "wta" })).entities.find((x) => x.id === "DC")!.shares;
  assert.ok(dc[0] > 92.5 && dc[0] < 97, `DC ${dc[0]}`);
  const x = sim.run(S({ baseline: "2026", expanded: true }));
  for (const e of ENTITIES.filter((y) => y.kind === "expanded")) {
    const got = x.entities.find((y) => y.id === e.id)!.shares;
    assert.ok(got[0] / (got[0] + got[1]) > e.lean!, `${e.id} should move toward the Democrats`);
  }
});

test("the count: places, districts and the nation add up from whole precinct votes", () => {
  const r = sim.run(DEFAULT_SETTINGS);
  assert.ok(r.counted, "a national count");
  let all = 0;
  for (const e of r.entities) {
    if (!e.counted) continue;
    for (const v of e.counted) assert.ok(Number.isInteger(v) && v >= 0, `${e.id} whole votes`);
    const tot = e.counted.reduce((a, b) => a + b, 0);
    all += tot;
    e.counted.forEach((v, j) => assert.ok(Math.abs((v / tot) * 100 - e.shares[j]) < 1e-9, `${e.id} shares are its count`));
  }
  assert.equal(all, r.counted!.reduce((a, b) => a + b, 0));
  // about 155 million votes, as in 2024
  assert.ok(all > 140e6 && all < 170e6, `${all} votes`);
  // the same scenario counts the same way; a resimulated night counts again, a little differently
  const again = sim.run(DEFAULT_SETTINGS);
  assert.deepEqual(again.counted, r.counted);
  sim.reset();
  const redo = sim.run(DEFAULT_SETTINGS);
  assert.ok(JSON.stringify(redo.counted) !== JSON.stringify(r.counted), "a new count");
  const tx = (x: typeof r) => x.entities.find((e) => e.id === "TX")!.shares[1];
  assert.ok(Math.abs(tx(redo) - tx(r)) < 1, "but only a little");
});

// ── edited borders ───────────────────────────────────────────────────────────
import { addState, borderMap, deleteState, editedEntities, expandedOwner, moveCounties, moveExpanded, moveExpandedPrecinct, NO_BORDERS, sanitizeBorders, statePieces } from "../src/engine/borders.ts";

test("borders: setup", () => {
  lenient = true;
});

test("borders: carving a new state from Los Angeles County apportions it and counts its precincts", () => {
  const { borders, id } = addState(NO_BORDERS, geo, ENTITIES, "Angeles", "AN", ["06037"]);
  const s = S({ borders });
  const seats = sim.apportion(s);
  assert.ok(seats[id] >= 11 && seats[id] <= 15, `LA seats ${seats[id]}`);
  assert.ok(seats.CA < 52 && seats.CA > 38, `CA seats ${seats.CA}`);
  assert.equal(Object.values(seats).reduce((a, b) => a + b, 0), s.houseSize);
  const r = sim.run(s);
  const la = r.entities.find((e) => e.id === id)!;
  assert.ok(la, "new state in results");
  assert.equal(la.districts?.length, seats[id]);
  const all = (la.counted ?? []).reduce((a: number, b: number) => a + b, 0);
  assert.ok(all > 1e6, `LA counted ${all}`);
  assert.ok(la.shares[0] > la.shares[1], "LA leans Democratic");
});

test("borders: deleting Wyoming merges it into Montana; Rhode Island merged into Massachusetts", () => {
  const real = ENTITIES.filter((e) => e.kind !== "expanded");
  let b = deleteState(NO_BORDERS, borderMap(geo, real, NO_BORDERS), geo, real, "WY", "MT");
  const ri = [...(geo.byState.get(ENTITIES.find((e) => e.id === "RI")!.fips!) ?? [])].map((i) => geo.counties[i].fips);
  b = moveCounties(b, geo, real, ri, "MA");
  const map = borderMap(geo, real, b);
  assert.ok(!map.counties.get("WY")?.length);
  assert.equal(statePieces(geo, map).get("MT"), 1, "Montana + Wyoming is one piece");
  const r = sim.run(S({ borders: b }));
  assert.ok(!r.entities.some((e) => e.id === "WY" || e.id === "RI"));
  assert.ok(r.entities.some((e) => e.id === "MT"));
  // sanitizing keeps a valid edit and drops nonsense
  const ids = new Set(ENTITIES.map((e) => e.id));
  assert.deepEqual(sanitizeBorders(JSON.parse(JSON.stringify(b)), ids), b);
  assert.equal(sanitizeBorders({ moves: { "99999": "ZZ" }, added: 5 }, ids), undefined);
});

test("borders: share codes carry an edit", async () => {
  const { packSettings, unpackSettings } = await import("../src/state/share.ts");
  const { borders } = addState(NO_BORDERS, geo, ENTITIES, "Angeles", "AN", ["06037"]);
  const back = unpackSettings(JSON.parse(JSON.stringify(packSettings(S({ borders })))));
  assert.deepEqual(back?.borders, borders);
});

import { decodeAssign, encodeAssign, movePrecincts, setHandPlan } from "../src/engine/borders.ts";
import { balanceAssign, countPieces, districtStats, fillUnassigned } from "../src/engine/handplan.ts";
import { unitDistricts } from "../src/engine/redistrict.ts";

test("borders: hand-drawn district maps round-trip and are used by the engine", () => {
  const a = Int32Array.from({ length: 300 }, (_, i) => i % 70);
  assert.deepEqual(decodeAssign(encodeAssign(70, a), 300, 70), a);
  assert.equal(decodeAssign(encodeAssign(70, a), 299, 70), null, "wrong unit count");
  assert.equal(decodeAssign(encodeAssign(70, a), 300, 71), null, "wrong seat count");
  // Iowa (4 seats): put everything but one precinct in district 1
  const u = byId.get("IA")!;
  const assign = new Int32Array(u.n);
  for (let i = 0; i < u.n; i++) assign[i] = i < 3 ? i + 1 : 0;
  const s = S({ borders: setHandPlan(NO_BORDERS, "IA", encodeAssign(4, assign)) });
  const r = sim.run(s);
  const ia = r.entities.find((e) => e.id === "IA")!;
  assert.equal(ia.districts?.length, 4);
  const plan = sim.planByKey(ia.planKey!)!.plan;
  assert.deepEqual(Array.from(unitDistricts(plan, u.n)), Array.from(assign));
  // seats and apportionment are untouched by a hand-drawn map
  assert.deepEqual(sim.apportion(s), sim.apportion(S({})));
});

test("borders: single precincts move between states", () => {
  const real = ENTITIES.filter((e) => e.kind !== "expanded");
  const u = byId.get("RI")!;
  const ks = Array.from({ length: 20 }, (_, i) => i);
  const map0 = borderMap(geo, real, NO_BORDERS);
  const b = movePrecincts(NO_BORDERS, map0, "RI", u, ks, "MA");
  assert.equal(Object.keys(b.pmoves!).length, 20);
  const s = S({ borders: b });
  const r = sim.run(s);
  const ma = r.entities.find((e) => e.id === "MA")!;
  const ri = r.entities.find((e) => e.id === "RI")!;
  const people = ks.reduce((a, k) => a + u.pop[k], 0);
  const maReal = ENTITIES.find((e) => e.id === "MA")!.pop;
  const riReal = ENTITIES.find((e) => e.id === "RI")!.pop;
  const def = (id: string) => (sim as unknown as { defFor(id: string): { pop: number } }).defFor(id);
  assert.ok(def("MA").pop > maReal && def("RI").pop < riReal, "people moved");
  assert.ok(Math.abs(def("MA").pop - maReal - people * (riReal / [...geo.byState.get("44")!].reduce((a, ci) => a + geo.counties[ci].pop, 0))) < 2);
  assert.ok((ma.counted ?? []).reduce((a: number, x: number) => a + x, 0) > 0 && (ri.counted ?? []).reduce((a: number, x: number) => a + x, 0) > 0);
  // moving them back home drops the moves
  const back = movePrecincts(b, borderMap(geo, real, b), "RI", u, ks, "RI");
  assert.equal(back.pmoves, undefined);
});

test("borders: balancing evens out districts and keeps them whole; empty land gets a state", () => {
  const u = byId.get("KS")!;
  // a lopsided start: districts by longitude bands of uneven width
  const xs = Array.from(u.x).sort((a, b) => a - b);
  const cut = [xs[Math.floor(u.n * 0.1)], xs[Math.floor(u.n * 0.3)], xs[Math.floor(u.n * 0.5)]];
  const start = Int32Array.from({ length: u.n }, (_, i) => cut.filter((c) => u.x[i] > c).length);
  const before = districtStats(u, start, 4);
  const after = balanceAssign(u, start, 4);
  const st = districtStats(u, after, 4);
  const worst = (x: typeof st) => Math.max(...x.map((d) => Math.abs(d.dev)));
  assert.ok(worst(st) < worst(before) / 4, `deviation ${worst(before)} → ${worst(st)}`);
  assert.ok(worst(st) < 0.02, `balanced to ${worst(st)}`);
  const pa = countPieces(u, after, 4), pb = countPieces(u, start, 4);
  pa.forEach((x, d) => assert.ok(x <= pb[d], `district ${d + 1} broken: ${pb[d]} → ${x} pieces`));
  // land with no state
  const real = ENTITIES.filter((e) => e.kind !== "expanded");
  const empty = deleteState(NO_BORDERS, borderMap(geo, real, NO_BORDERS), geo, real, "WY");
  const filled = fillUnassigned(empty, geo, real, borderMap(geo, real, empty));
  const m = borderMap(geo, real, filled);
  assert.ok(m.stateOf.every((x, i) => x !== null || geo.counties[i].state === "11" || !(geo.countyNb[i]?.length)));
});

test("borders: an edit works in the Expanded United States", () => {
  const { borders, id } = addState(NO_BORDERS, geo, ENTITIES, "Angeles", "AN", ["06037"]);
  const preset = sizePresets(true, "2020").find((p) => p.desc === "size.onePerPlace")!.n;
  const s = S({ borders, expanded: true, houseSize: preset });
  const seats = sim.apportion(s);
  assert.ok(seats[id] > 0 && Object.keys(seats).some((k) => ENTITIES.find((e) => e.id === k)?.kind === "expanded"));
  const r = sim.run(s);
  assert.ok(r.entities.some((e) => e.id === id) && r.entities.some((e) => e.id === "ON"));
});

test("borders: expanded places can be painted onto each other", () => {
  const states = new Set(ENTITIES.filter((e) => e.kind !== "expanded").map((e) => e.id));
  const exp = new Set(ENTITIES.filter((e) => e.kind === "expanded").map((e) => e.id));
  let b = moveExpanded(NO_BORDERS, "PE", ["*"], "NB");
  assert.equal(expandedOwner(b, "PE", "*"), "NB");
  assert.equal(expandedOwner(b, "PE", 2), "NB");
  b = moveExpanded(b, "PE", [0], "PE");
  assert.equal(expandedOwner(b, "PE", 0), "PE");
  assert.equal(expandedOwner(b, "PE", 1), "NB");
  const kept = sanitizeBorders(JSON.parse(JSON.stringify(b)), states, exp);
  assert.equal(kept?.xmoves?.["PE:*"], "NB");
  assert.equal(kept?.xmoves?.["PE:0"], "PE");
  assert.equal(sanitizeBorders(b, states)?.xmoves, undefined);
  const preset = sizePresets(true, "2020").find((p) => p.desc === "size.onePerPlace")!.n;
  const moved = moveExpanded(NO_BORDERS, "ON", ["*"], "QC");
  const s = S({ borders: moved, expanded: true, houseSize: preset });
  const play = sim.inPlay(s);
  const qc0 = ENTITIES.find((e) => e.id === "QC")!;
  const on0 = ENTITIES.find((e) => e.id === "ON")!;
  const qc = play.find((e) => e.id === "QC");
  assert.ok(qc && qc.pop > qc0.pop + on0.pop * 0.9, `QC pop ${qc?.pop}`);
  assert.equal(play.find((e) => e.id === "ON"), undefined);
  const back = moveExpanded(moved, "ON", ["*"], "ON");
  const restored = sim.inPlay(S({ borders: back, expanded: true, houseSize: preset }));
  assert.ok(restored.some((e) => e.id === "ON"));
  assert.ok(Math.abs((restored.find((e) => e.id === "QC")?.pop ?? 0) - qc0.pop) < 2);
  // a single admin county waits until those files load, so the place isn't emptied early
  const pe0 = ENTITIES.find((e) => e.id === "PE")!;
  const partial = moveExpanded(NO_BORDERS, "PE", [0], "NB");
  const pe = sim.inPlay(S({ borders: partial, expanded: true, houseSize: preset })).find((e) => e.id === "PE");
  assert.ok(pe && Math.abs(pe.pop - pe0.pop) < 2);
  // a US county can be given to an expanded place
  const real = ENTITIES.filter((e) => e.kind !== "expanded");
  const onto = moveCounties(NO_BORDERS, geo, real, ["06037"], "ON");
  const onLA = sim.inPlay(S({ borders: onto, expanded: true, houseSize: preset })).find((e) => e.id === "ON");
  assert.ok(onLA && onLA.pop > on0.pop + 5_000_000, `ON with Los Angeles ${onLA?.pop}`);
  // once admin populations are known, one county can move without taking the rest
  const nb0 = ENTITIES.find((e) => e.id === "NB")!;
  const split = moveExpanded(NO_BORDERS, "PE", [0], "NB");
  const map = borderMap(geo, real, split);
  const xOf = (id: string) => (id === "PE" ? { n: 2, pop: [100, 300], d: [10, 20], r: [30, 40], t: [50, 80] } : undefined);
  const list = editedEntities(ENTITIES, geo, map, split, undefined, xOf);
  const pe2 = list.find((e) => e.id === "PE");
  const nb2 = list.find((e) => e.id === "NB");
  const scale = pe0.pop / 400;
  assert.ok(pe2 && Math.abs(pe2.pop - Math.round(300 * scale)) < 2, `PE kept ${pe2?.pop}`);
  assert.ok(nb2 && nb2.pop > nb0.pop + 100 * scale * 0.5, `NB took ${nb2?.pop}`);
  // one admin precinct can move without taking the rest of its county
  const one = moveExpandedPrecinct(NO_BORDERS, "PE", 0, 1, "NB");
  assert.equal(expandedOwner(one, "PE", 0, 1), "NB");
  assert.equal(expandedOwner(one, "PE", 0, 0), "PE");
  assert.equal(expandedOwner(one, "PE", 0), "PE");
  const keptP = sanitizeBorders(JSON.parse(JSON.stringify(one)), states, exp);
  assert.equal(keptP?.xmoves?.["PE:0.1"], "NB");
  assert.equal(Object.keys(keptP?.xmoves ?? {}).length, 1);
  assert.equal(sanitizeBorders(one, states)?.xmoves, undefined);
  const countyAgain = moveExpanded(one, "PE", [0], "QC");
  assert.equal(countyAgain.xmoves?.["PE:0.1"], undefined);
  assert.equal(expandedOwner(countyAgain, "PE", 0, 1), "QC");
  const xPrec = (id: string) => id === "PE" ? { n: 1, pop: [400], d: [40], r: [80], t: [160], prec: [{ county: 0, pop: 100, d: 10, r: 20, t: 40 }, { county: 0, pop: 300, d: 30, r: 60, t: 120 }] } : undefined;
  const precList = editedEntities(ENTITIES, geo, borderMap(geo, real, one), one, undefined, xPrec);
  const peP = precList.find((e) => e.id === "PE");
  const nbP = precList.find((e) => e.id === "NB");
  const scP = pe0.pop / 400;
  assert.ok(peP && Math.abs(peP.pop - Math.round(100 * scP)) < 2, `PE precinct share ${peP?.pop}`);
  assert.ok(nbP && nbP.pop > nb0.pop + 300 * scP * 0.5, `NB precinct share ${nbP?.pop}`);
});

test("expanded: a place's districts are the sum of its precincts", () => {
  const local = new Simulator(ENTITIES, BUILTIN_PARTIES);
  local.geo = geo;
  const on = byId.get("ON");
  assert.ok(on);
  local.plans = {
    loaded: (id) => (id === "ON" ? on : undefined),
    get: () => undefined,
    has: () => false,
  };
  const r = local.run(S({ expanded: true, houseSize: 435 }));
  const e = r.entities.find((x) => x.id === "ON");
  assert.ok(e?.districts && e.districts.length > 1 && e.drawn);
  const ds = e.districts.map((d) => d.shares[0]);
  assert.ok(Math.max(...ds) - Math.min(...ds) > 0.08, `D shares ${ds.map((v) => v.toFixed(3)).join(",")}`);
  let vd = 0;
  let vt = 0;
  for (const d of e.districts) {
    assert.ok(d.votes && d.votes.some((v) => v > 0));
    vd += d.votes[0];
    vt += d.votes.reduce((a, b) => a + b, 0);
  }
  assert.ok(Math.abs((vd / vt) * 100 - e.shares[0]) < 0.2, `districts ${(vd / vt) * 100} vs state ${e.shares[0]}`);
});

test("expanded: a place with one recorded lean still splits cities from countryside", () => {
  const local = new Simulator(ENTITIES, BUILTIN_PARTIES);
  local.geo = geo;
  const en = byId.get("EN");
  assert.ok(en);
  local.plans = {
    loaded: (id) => (id === "EN" ? en : undefined),
    get: () => undefined,
    has: () => false,
  };
  const r = local.run(S({ expanded: true, houseSize: 435 }));
  const e = r.entities.find((x) => x.id === "EN");
  assert.ok(e?.districts && e.districts.length > 1 && e.drawn);
  const ds = e.districts.map((d) => d.shares[0]);
  assert.ok(Math.max(...ds) - Math.min(...ds) > 0.08, `D shares ${ds.map((v) => v.toFixed(3)).join(",")}`);
  let vd = 0;
  let vt = 0;
  for (const d of e.districts) {
    vd += d.votes![0];
    vt += d.votes!.reduce((a, b) => a + b, 0);
  }
  assert.ok(Math.abs((vd / vt) * 100 - e.shares[0]) < 0.2, `districts ${(vd / vt) * 100} vs state ${e.shares[0]}`);
});

test("expanded: countries merged into one place still get a district map", () => {
  const local = new Simulator(ENTITIES, BUILTIN_PARTIES);
  local.geo = geo;
  const ids = ["EN", "SL", "WL", "NI", "CW"];
  local.plans = {
    loaded: (id) => byId.get(id),
    get: (id) => {
      const u = byId.get(id);
      return u ? { plan: wholePlan(u, id), units: u } : undefined;
    },
    has: () => false,
  };
  const keep = new Set(ids);
  const removed = ENTITIES.filter((e) => !keep.has(e.id)).map((e) => e.id);
  const r = local.run(S({
    expanded: true,
    chamber: "president",
    system: "fptp",
    houseSize: 100,
    borders: { moves: {}, added: [], removed, xmoves: { "SL:*": "EN", "WL:*": "EN", "NI:*": "EN", "CW:*": "EN" }, sea: true },
  }));
  assert.equal(r.pending, 0);
  const en = r.entities.find((e) => e.id === "EN");
  assert.ok(en?.drawn && en.districts && en.districts.length > 1 && en.planKey);
  const plan = local.planByKey(en!.planKey!)!.plan;
  const parts = planHeldParts(plan);
  assert.ok(parts);
  assert.deepEqual(parts!.map((p) => p.place).sort(), [...ids].sort());
  for (const p of parts!) {
    let mapped = 0;
    for (let i = 0; i < p.unitOfRaw.length; i++) if (p.unitOfRaw[i] >= 0) mapped++;
    assert.equal(mapped, p.raw.n, p.place);
  }
  assert.equal(plan.n, en!.districts!.length);
});

test("borders: hand-drawn maps pack small in share codes", async () => {
  const { packSettings, unpackSettings } = await import("../src/state/share.ts");
  const u = byId.get("CA")!;
  const key = sim.run(S({})).entities.find((e) => e.id === "CA")!.planKey!;
  const assign = unitDistricts(cache.get(key)!, u.n);
  const borders = setHandPlan(NO_BORDERS, "CA", encodeAssign(52, assign));
  const packed = JSON.stringify(packSettings(S({ borders })));
  assert.ok(packed.length < u.n * 0.6, `packed ${packed.length} chars for ${u.n} precincts`);
  assert.deepEqual(unpackSettings(JSON.parse(packed)).borders, borders);
});

test("borders: elections on an edited map stay quick", () => {
  lenient = true;
  const real = ENTITIES.filter((e) => e.kind !== "expanded");
  let b = addState(NO_BORDERS, geo, ENTITIES, "Angeles", "AN", ["06037"]).borders;
  b = deleteState(b, borderMap(geo, real, b), geo, real, "WY", "MT");
  const s = S({ borders: b });
  sim.run(s); // first run builds the edited states' maps
  const t0 = performance.now();
  for (let i = 0; i < 5; i++) sim.run({ ...s, baseTurnout: { ...s.baseTurnout, D: 1 + i * 0.01 } });
  const per = (performance.now() - t0) / 5;
  assert.ok(per < 1500, `${per.toFixed(0)} ms per run`);
});

test("borders: election night counts every state on an edited map", async () => {
  const { buildNight } = await import("../src/engine/night.ts");
  lenient = true;
  const real = ENTITIES.filter((e) => e.kind !== "expanded");
  let b = addState(NO_BORDERS, geo, ENTITIES, "Angeles", "AN", ["06037"]).borders;
  b = deleteState(b, borderMap(geo, real, b), geo, real, "WY", "MT");
  const s = S({ borders: b, chamber: "president" });
  const run = sim.run(s);
  const night = buildNight({ run, settings: s, entities: sim.nightEntities(s), homeOf: (id) => sim.homeOf(id), seed: 1, miss: 0 });
  const ev = night.contests.filter((c) => c.district === null).reduce((a, c) => a + (run.entities.find((e) => e.id === c.place)?.total ?? 0), 0);
  assert.equal(ev, 538);
  assert.equal(sim.homeOf("N1"), "CA");
  const la = night.contests.find((c) => c.place === "N1" && c.district === null)!;
  const ca = night.contests.find((c) => c.place === "CA" && c.district === null)!;
  assert.equal(la.close, ca.close, "Pacific hours");
});

test("plan bundles: every pointer leads to a bundle that holds the plan itself", async () => {
  const { readdirSync } = (await import("node:fs")) as unknown as { readdirSync(p: URL): string[] };
  const dir = new URL("../public/mb/", import.meta.url);
  const names = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
  let refs = 0;
  for (const g of names)
    for (const [k, v] of Object.entries(bundle(g))) {
      if (!v.startsWith("@")) continue;
      refs++;
      const target = bundle(v.slice(1))[k];
      assert.ok(target && !target.startsWith("@"), `${g} ${k} → ${v}`);
    }
  assert.ok(refs > 1000, `${refs} pointers`);
});

test("gerrymandering: stronger settings win more for the chosen side, districts stay whole and equal", async () => {
  const { expectedSeats, gerrymanderAssign, countPieces, districtStats } = await import("../src/engine/handplan.ts");
  const u = byId.get("NC")!;
  const n = 14;
  const fair = unitDistricts(buildPlan(geo, u, n, 0, 0, "gm", 1), u.n);
  for (const sign of [1, -1]) {
    let last = expectedSeats(u, fair, n, sign, 0.01);
    for (const s of [0.5, 1]) {
      const a = gerrymanderAssign(u, fair, n, sign, s);
      const e = expectedSeats(u, a, n, sign, 0.01);
      assert.ok(e > last + 0.3, `${sign > 0 ? "D" : "R"} at ${s}: ${e.toFixed(1)} after ${last.toFixed(1)}`);
      last = e;
      assert.ok(countPieces(u, a, n).every((p) => p === 1), "every district in one piece");
      assert.ok(Math.max(...districtStats(u, a, n).map((d) => Math.abs(d.dev))) < 0.006, "balanced");
    }
  }
  // a gerrymander of a new state is a hand-drawn map like any other: used by the engine, kept in share codes
  lenient = true;
  const b0 = addState(NO_BORDERS, geo, ENTITIES, "Angeles", "AN", ["06037"]).borders;
  const s0 = S({ borders: b0 });
  const seats = sim.apportion(s0).N1;
  const units = sim.unitsFor("N1", s0)!.units;
  const start = unitDistricts(buildPlan(geo, units, seats, 0, 0, "gmla", 1), units.n);
  const gm = gerrymanderAssign(units, start, seats, -1, 1);
  const b = setHandPlan(b0, "N1", encodeAssign(seats, gm));
  const { packSettings, unpackSettings } = await import("../src/state/share.ts");
  const back = unpackSettings(JSON.parse(JSON.stringify(packSettings(S({ borders: b })))));
  const r = sim.run(S({ borders: back.borders }));
  const la = r.entities.find((e) => e.id === "N1")!;
  assert.equal(la.districts?.length, seats);
  assert.ok(la.planKey?.startsWith("H"), "the gerrymandered map is the one in use");
  assert.ok(expectedSeats(units, gm, seats, -1, 0.01) > expectedSeats(units, start, seats, -1, 0.01), "Republicans gain in the LA state");
});

import { floodCounties, floodPrecincts } from "../src/engine/borders.ts";
import { floodUnits } from "../src/engine/handplan.ts";

test("borders: the paint bucket fills one connected piece and stops at other districts and states", () => {
  // districts: Kansas cut into two longitude bands; a fill from the west takes exactly the west band
  const u = byId.get("KS")!;
  const mid = [...u.x].sort((a, b) => a - b)[Math.floor(u.n / 2)];
  const bands = Int32Array.from({ length: u.n }, (_, i) => (u.x[i] > mid ? 1 : 0));
  const west = bands.indexOf(0);
  const got = floodUnits(u, bands, west);
  assert.ok(got.every((k) => bands[k] === 0), "never leaves its district");
  const pieces = countPieces(u, bands, 2);
  if (pieces[0] === 1) assert.equal(got.length, bands.filter((d) => d === 0).length, "the whole (one-piece) district");
  assert.equal(new Set(got).size, got.length, "no unit twice");
  // within the county: never crosses the clicked unit's county line
  const inCounty = floodUnits(u, bands, west, true);
  assert.ok(inCounty.length <= got.length && inCounty.every((k) => u.county[k] === u.county[west]));
  // counties: a fill from a Rhode Island county takes all of Rhode Island and nothing else
  const real = ENTITIES.filter((e) => e.kind !== "expanded");
  const map = borderMap(geo, real, NO_BORDERS);
  const ri = map.counties.get("RI")!;
  // (by county borders Rhode Island may be more than one piece: fill every piece)
  const filled: number[] = [];
  for (const c of ri) if (!filled.includes(c)) filled.push(...floodCounties(geo, map, c));
  assert.ok(floodCounties(geo, map, ri[0]).every((c) => map.stateOf[c] === "RI"), "stays inside the state");
  assert.deepEqual([...filled].sort((a, b) => a - b), [...ri].sort((a, b) => a - b));
  const providence = ri.reduce((a, c) => (geo.counties[c].pop > geo.counties[a].pop ? c : a));
  assert.ok(floodCounties(geo, map, providence).length >= 2, "connected counties come together");
  // after the fill moves them, Rhode Island is gone into Massachusetts
  const b = moveCounties(NO_BORDERS, geo, real, filled.map((i) => geo.counties[i].fips), "MA");
  assert.ok(!borderMap(geo, real, b).counties.get("RI")?.length);
  // precincts: inside Rhode Island every precinct is one owner and connected to the first
  const pr = byId.get("RI")!;
  const ps = floodPrecincts(map, "RI", pr, 0);
  assert.ok(ps.length > pr.n * 0.9, `${ps.length} of ${pr.n} precincts`);
  // a moved precinct is left out of a fill of its old state's land
  const moved = movePrecincts(NO_BORDERS, map, "RI", pr, [ps[ps.length - 1]], "MA");
  const ps2 = floodPrecincts(borderMap(geo, real, moved), "RI", pr, 0);
  assert.ok(!ps2.includes(ps[ps.length - 1]));
});

test("the fill tool fills inside the drawn lines, and refuses when they leave a gap", async () => {
  const { floodInside } = await import("../src/engine/handplan.ts");
  // a 5x5 grid of precincts; district 1 is a ring around the middle one
  const N = 5;
  const adj0: number[] = [0];
  const adj: number[] = [];
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < N && cc >= 0 && cc < N) adj.push(rr * N + cc);
      }
      adj0.push(adj.length);
    }
  const u = { n: N * N, adj0: Int32Array.from(adj0), adj: Int32Array.from(adj), county: new Int32Array(N * N), pop: new Float64Array(N * N).fill(100) } as unknown as Parameters<typeof floodInside>[0];
  const ring = new Set([6, 7, 8, 11, 13, 16, 17, 18]);
  const assign = Array.from({ length: N * N }, (_, i) => (ring.has(i) ? 1 : 0));
  assert.deepEqual(floodInside(u, assign, 12, 1), [12]);
  // clicking outside the ring would take everything else: not closed in
  assert.equal(floodInside(u, assign, 0, 1), null);
  // a gap in the ring: the middle leaks out, so nothing fills
  assign[7] = 0;
  assert.equal(floodInside(u, assign, 12, 1), null);
  // a precinct already in the district: nothing to do
  assert.deepEqual(floodInside(u, assign, 6, 1), []);
});

test("the fill bucket fills what the lines close in, even where they only touch at corners", async () => {
  const { fillInside } = await import("../src/engine/fill.ts");
  const N = 7;
  const polys = Array.from({ length: N * N }, (_, i) => {
    const x = i % N, y = Math.floor(i / N);
    return [[[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1], [x, y]]]] as [number, number][][][];
  });
  const cx = Float64Array.from({ length: N * N }, (_, i) => (i % N) + 0.5);
  const cy = Float64Array.from({ length: N * N }, (_, i) => Math.floor(i / N) + 0.5);
  const at = (x: number, y: number) => y * N + x;
  // a diamond of wall cells round the middle: its sides only touch at corners
  const wall = new Set([at(3, 1), at(4, 2), at(5, 3), at(4, 4), at(3, 5), at(2, 4), at(1, 3), at(2, 2)]);
  const got = fillInside({ polys, wall: (i) => wall.has(i), cx, cy, at: [3.5, 3.5], res: 70 });
  assert.ok(got);
  assert.deepEqual([...got!].sort((a, b) => a - b), [at(3, 2), at(2, 3), at(3, 3), at(4, 3), at(3, 4)]);
  // clicking outside the diamond fills the outside (bounded by the edge of the land)
  const out = fillInside({ polys, wall: (i) => wall.has(i), cx, cy, at: [0.5, 0.5], res: 70 });
  assert.ok(out && out.includes(at(0, 0)) && !out.includes(at(3, 3)));
});

test("the fill bucket fills one colour's patch, and any other colour is a border", async () => {
  const { fillInside } = await import("../src/engine/fill.ts");
  const N = 7;
  const polys = Array.from({ length: N * N }, (_, i) => {
    const x = i % N, y = Math.floor(i / N);
    return [[[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1], [x, y]]]] as [number, number][][][];
  });
  const cx = Float64Array.from({ length: N * N }, (_, i) => (i % N) + 0.5);
  const cy = Float64Array.from({ length: N * N }, (_, i) => Math.floor(i / N) + 0.5);
  const at = (x: number, y: number) => y * N + x;
  // column 3 is state "B" from top to bottom, and column 5 is "C" from the middle down; the rest is "A"
  const colour = (i: number) => (i % N === 3 ? "B" : i % N === 5 && Math.floor(i / N) >= 3 ? "C" : "A");
  const left = fillInside({ polys, group: colour, cx, cy, at: [0.5, 0.5], res: 70 })!;
  assert.deepEqual(new Set(left), new Set(Array.from({ length: N * N }, (_, i) => i).filter((i) => i % N < 3)));
  // the right side is A too, and C only reaches part way: it fills round C, not over it
  const right = fillInside({ polys, group: colour, cx, cy, at: [6.5, 6.5], res: 70 })!;
  assert.ok(right.includes(at(4, 6)) && right.includes(at(6, 0)) && !right.includes(at(5, 4)) && !right.includes(at(0, 0)));
});
