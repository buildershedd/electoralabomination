// Big joined-up maps and first counts, done a piece at a time between frames (ui/background.ts), and
// the quick geometry behind them: the answers must be the ones the slow way gives.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { geoArea, geoBounds } from "d3-geo";
import { Simulator, type PlanJob, type PlanProvider } from "../src/engine/simulate.ts";
import { wholePlan } from "../src/engine/premade.ts";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { connectAll, decodeGeo, decodeUnits, Links, type Units } from "../src/engine/geo.ts";
import { addState, moveExpanded, NO_BORDERS } from "../src/engine/borders.ts";
import { buildPlan, finishSteps, planSteps } from "../src/engine/redistrict.ts";
import { countyUnits } from "../src/engine/geo.ts";
import { boundsOf, wrongWay } from "../src/ui/rings.ts";
import { placeName, setLang } from "../src/i18n/core.ts";
import type { Settings } from "../src/engine/types.ts";

const read = (p: string) => JSON.parse(readFileSync(new URL(`../public/${p}`, import.meta.url), "utf8"));
const geo = decodeGeo(read("geo.json"));
const units = new Map<string, Units>();
const provider: PlanProvider = {
  get(place, n) {
    if (!units.has(place)) {
      const e = ENTITIES.find((x) => x.id === place);
      if (!e || !existsSync(new URL(`../public/p/${place}.json`, import.meta.url))) return undefined;
      units.set(place, decodeUnits(geo, e.fips ?? `X${place}`, read(`p/${place}.json`)));
    }
    return n <= 1 ? { plan: wholePlan(units.get(place)!, `${place}|1`), units: units.get(place)! } : undefined;
  },
  has: (_place, n) => n <= 1,
  loaded: (place) => units.get(place),
};
const fresh = () => {
  const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
  sim.geo = geo;
  sim.plans = provider;
  return sim;
};
const S = (o: Partial<Settings>): Settings => ({ ...DEFAULT_SETTINGS, ...o });

test("stray groups of units are joined as the slow search joined them", () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let round = 0; round < 40; round++) {
    const n = 2 + Math.floor(rnd() * 60);
    // a coarse grid of points, so there are ties
    const x = Array.from({ length: n }, () => Math.floor(rnd() * 12));
    const y = Array.from({ length: n }, () => Math.floor(rnd() * 12));
    const pairs = Array.from({ length: Math.floor(n * rnd()) }, () => [Math.floor(rnd() * n), Math.floor(rnd() * n)]).filter(([a, b]) => a !== b);
    // the plain way: the smallest group (the one with the lowest unit) to its nearest unit outside it
    const slow = Array.from({ length: n }, () => new Set<number>());
    for (const [a, b] of pairs) slow[a].add(b), slow[b].add(a);
    for (;;) {
      const group = new Int32Array(n).fill(-1);
      const groups: number[][] = [];
      for (let i = 0; i < n; i++) {
        if (group[i] >= 0) continue;
        const g = [i];
        group[i] = groups.length;
        for (let q = 0; q < g.length; q++) for (const j of slow[g[q]]) if (group[j] < 0) (group[j] = groups.length), g.push(j);
        groups.push(g.sort((a, b) => a - b));
      }
      if (groups.length < 2) break;
      const small = groups.reduce((a, b) => (b.length < a.length ? b : a));
      let best = [-1, -1], bd = Infinity;
      for (const i of small) for (let j = 0; j < n; j++) {
        if (group[j] === group[small[0]]) continue;
        const d = (x[i] - x[j]) ** 2 + (y[i] - y[j]) ** 2;
        if (d < bd) (bd = d), (best = [i, j]);
      }
      slow[best[0]].add(best[1]);
      slow[best[1]].add(best[0]);
    }
    const nb = new Links(n);
    for (const [a, b] of pairs) nb.add(a, b);
    connectAll(x, y, nb);
    const { adj0, adj } = nb.rows();
    for (let i = 0; i < n; i++) assert.deepEqual([...adj.slice(adj0[i], adj0[i + 1])], [...slow[i]], `round ${round}, unit ${i}`);
  }
});

test("a district map drawn a step at a time is the one drawn at once", () => {
  const u = countyUnits(geo, "48");
  const a = buildPlan(geo, u, 8, 0, 0, "tx", 2);
  const steps = planSteps(geo, u, 8, 0, 0, "tx", 2);
  let n = 0;
  for (;;) {
    const r = steps.next();
    n++;
    if (!r.done) continue;
    assert.deepEqual([...r.value.pDist], [...a.pDist]);
    break;
  }
  assert.ok(n > 5, `${n} steps`);
  // each region cut once: still eight whole districts
  const once = finishSteps(planSteps(geo, u, 8, 0, 0, "tx", 1, true));
  assert.equal(new Set(once.pDist).size, 8);
});

test("work left between frames ends in the same result as a run that does it all", () => {
  const { borders, id } = addState(NO_BORDERS, geo, ENTITIES, "Angeles", "AN", ["06037"]);
  const s = S({ borders, houseSize: 435 });
  const whole = fresh().run(s);
  const sim = fresh();
  const jobs: PlanJob[] = [];
  sim.later = (j) => jobs.push(j);
  sim.budget = 5;
  let r = sim.run(s);
  assert.ok(sim.unfinished > 0, "the first run leaves places uncounted");
  let turns = 0;
  while (sim.unfinished || jobs.length) {
    assert.ok(++turns < 500, "it ends");
    while (sim.countMore(s));
    for (const j of jobs.splice(0)) if (sim.wanted(j)) sim.finish(j, finishSteps(j.steps));
    r = sim.run(s);
  }
  assert.equal(r.pending, whole.pending);
  assert.deepEqual(r.entities.map((e) => [e.id, e.shares, e.seats, e.counted]), whole.entities.map((e) => [e.id, e.shares, e.seats, e.counted]));
  assert.ok(r.entities.find((e) => e.id === id)?.drawn, "the new state has its districts");
});

test("a map no longer asked for isn't gone on with", () => {
  const { borders } = addState(NO_BORDERS, geo, ENTITIES, "Angeles", "AN", ["06037"]);
  const sim = fresh();
  const jobs: PlanJob[] = [];
  sim.later = (j) => jobs.push(j);
  sim.run(S({ borders }));
  assert.ok(jobs.length > 0 && jobs.every((j) => sim.wanted(j)));
  sim.run(S({}));
  sim.run(S({}));
  assert.ok(jobs.every((j) => !sim.wanted(j)));
});

test("a new state made only of land from other countries gets its districts", () => {
  let { borders, id } = addState(NO_BORDERS, geo, ENTITIES, "Maritimes", "MT2", []);
  for (const p of ["NB", "NS", "PE"]) borders = moveExpanded(borders, p, ["*"], id);
  const sim = fresh();
  const r = sim.run(S({ borders, expanded: true, region: "legacy", houseSize: 1500 }));
  const e = r.entities.find((x) => x.id === id);
  assert.ok(e && e.total > 1, `${e?.total} seats`);
  assert.ok(e.drawn && e.districts?.length === e.total, "drawn");
  assert.deepEqual(sim.joinedFrom(id, S({ borders, expanded: true, region: "legacy", houseSize: 1500 }))?.places, ["NB", "NS", "PE"]);
});

test("quick answers about rings and boxes are d3's", () => {
  const fc = read("w/geo.json") as { features: { properties: { abbr: string }; geometry: { type: string; coordinates: unknown } }[] };
  let rings = 0;
  for (const f of fc.features) {
    const polys = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as number[][][][];
    for (const p of polys) {
      assert.equal(wrongWay(p[0]), geoArea({ type: "Polygon", coordinates: [p[0]] }) > 2 * Math.PI, f.properties.abbr);
      rings++;
    }
    const wound = polys.map((p) => (wrongWay(p[0]) ? p.map((r) => r.slice().reverse()) : p));
    const a = geoBounds({ type: "MultiPolygon", coordinates: wound }).flat();
    const b = boundsOf(wound).flat();
    a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 0.01, `${f.properties.abbr}: ${a} against ${b}`));
  }
  assert.ok(rings > 5000);
});

test("a country joined by a government template goes by its own name in every language", () => {
  const sim = fresh();
  const r = sim.run(S({ gov: "uk", region: "na", expanded: true }));
  const name = (id: string) => r.entities.find((e) => e.id === id)?.name;
  const canada = r.entities.find((e) => e.name === "Canada");
  assert.ok(canada && r.entities.some((e) => e.name === "Mexico"), "not Ontario and the State of Mexico");
  assert.equal(name("CA"), "United States");
  try {
    setLang("es");
    assert.equal(placeName("CA", "United States"), "Estados Unidos");
    assert.equal(placeName(canada.id, "Canada"), "Canadá");
    assert.equal(placeName("NH", "New Hampshire"), "Nuevo Hampshire");
    setLang("oe");
    assert.equal(placeName("CA", "World"), "Middangeard");
  } finally {
    setLang("en");
  }
});
