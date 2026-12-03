// Real-time election night: the page's results follow the count, with electors only where a place is called.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { Simulator } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { nightAt, NIGHT_END } from "../src/engine/night.ts";
import type { Settings } from "../src/engine/types.ts";
import { liveNight, liveRun, nextUpdateAt, updatesOf } from "../src/ui/live/live.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const pres: Settings = { ...DEFAULT_SETTINGS, chamber: "president", system: "wta" };
const run = sim.run(pres);
const night = liveNight(run, pres, 7, 0);

test("before the polls close the page has no results", () => {
  const r = liveRun(run, nightAt(night, 0));
  assert.equal(r.totals.reduce((a, b) => a + b, 0), 0);
  assert.ok(r.entities.every((e) => e.live === "open" && e.plurality === -1 && e.seats.every((v) => v === 0)));
});

test("mid-count, electors come only from called places and still-counting places show their leader", () => {
  const now = nightAt(night, 150);
  const r = liveRun(run, now);
  assert.deepEqual(r.totals, now.ev);
  for (const e of r.entities) {
    if (e.live === "called") assert.equal(e.seats.reduce((a, b) => a + b, 0), e.total, e.id);
    if (e.live === "open") assert.equal(e.seats.reduce((a, b) => a + b, 0), 0, e.id);
    if (e.live === "counting" && e.liveIn) assert.ok(e.plurality >= 0, e.id);
  }
  assert.ok(Math.abs(r.votes.reduce((a, b) => a + b, 0) - 100) < 1e-6);
});

test("at the end of the night the page shows the night's own result", () => {
  const r = liveRun(run, nightAt(night, NIGHT_END));
  assert.deepEqual(r.totals, night.finalEV);
  assert.ok(r.entities.every((e) => !e.live || e.live === "called"));
});

test("skipping walks through every update and then to the end", () => {
  let m = 0;
  let steps = 0;
  for (;;) {
    const at = nextUpdateAt(night, m);
    if (at === null) break;
    assert.ok(at > m);
    m = at;
    steps++;
  }
  assert.equal(m, NIGHT_END);
  assert.ok(steps >= updatesOf(night).length / 2);
});
