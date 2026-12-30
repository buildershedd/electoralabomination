// The election night feed: the same night gives the same posts, and nothing is said before it happens.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Simulator } from "../src/engine/simulate.ts";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { templateSettings } from "../src/data/eras.ts";
import { withTickets } from "../src/engine/tickets.ts";
import { buildNight } from "../src/engine/night.ts";
import { buildScript, type Namer } from "../src/ui/nightScript.ts";
import { buildFeed, POST_KEYS, reactions, trending } from "../src/ui/feed/script.ts";
import { ACCOUNT } from "../src/ui/feed/accounts.ts";
import type { Settings } from "../src/engine/types.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const namer: Namer = { place: (c) => c.place, who: String, anchor: "", clock: String, pct: String, pts: String, list: (x) => x.join(", ") };
function make(year: number, seed: number, miss = 0) {
  const s = { ...DEFAULT_SETTINGS, ...templateSettings(year) } as Settings;
  const eff = withTickets(s);
  const run = sim.run(eff);
  const night = buildNight({ run, settings: eff, entities: sim.nightEntities(s), homeOf: (id) => sim.homeOf(id), seed, miss, errors: true });
  return { night, posts: buildFeed(night, buildScript(night, namer)) };
}

test("the same night gives the same posts, and another night others", () => {
  assert.deepEqual(make(2008, 3).posts, make(2008, 3).posts);
  assert.notDeepEqual(make(2008, 3).posts, make(2008, 4).posts);
});

test("posts keep to what has happened: no call before it's made, no state before its polls close", () => {
  for (const [year, seed, miss] of [[2008, 1, 0], [2016, 2, 3], [2000, 5, -4], [2020, 7, 0]]) {
    const { night, posts } = make(year, seed, miss);
    const by = new Map(night.contests.map((c) => [c.id, c]));
    assert.ok(posts.length > 100, `${year}: ${posts.length} posts`);
    for (const p of posts) {
      const c = p.contest ? by.get(p.contest) : undefined;
      assert.ok(POST_KEYS.includes(p.key) && ACCOUNT.has(p.who), p.key);
      if (p.key === "desk.call") assert.ok(c && c.callAt !== null && p.at >= c.callAt && p.party === c.winner, `${year} ${c?.id} called at ${p.at}, really ${c?.callAt}`);
      if (p.key === "desk.win") assert.ok(night.winAt !== null && p.at >= night.winAt && p.party === night.winner);
      // ("polls have closed" and the opening lines name a state at its closing or before anything)
      if (c && !["desk.close", "local.close", "local.open"].includes(p.key)) assert.ok(p.at >= c.close - 0.05, `${year} ${p.key} names ${c.id} at ${p.at}, closing ${c.close}`);
      if (p.to !== undefined) assert.ok(posts.find((x) => x.id === p.to)!.at <= p.at);
    }
    assert.deepEqual(posts.map((p) => p.at), posts.map((p) => p.at).slice().sort((a, b) => a - b));
  }
});

test("the results account posts every state's call", () => {
  const { night, posts } = make(2008, 1);
  const called = new Set(posts.filter((p) => p.key === "desk.call").map((p) => p.contest));
  const states = night.contests.filter((c) => c.major && c.callAt !== null);
  assert.ok(states.filter((c) => called.has(c.id)).length >= states.length * 0.9, `${called.size} of ${states.length}`);
});

test("no account says the same line twice running, and likes only grow", () => {
  const { night, posts } = make(2012, 9);
  const last = new Map<string, string>();
  for (const p of [...posts].sort((a, b) => a.id - b.id)) {
    if (p.who !== "desk") assert.notEqual(last.get(p.who), p.key, `${p.who} repeats ${p.key}`);
    last.set(p.who, p.key);
  }
  const p = posts[5];
  assert.ok(reactions(p, p.at + 60).likes >= reactions(p, p.at + 5).likes && reactions(p, p.at).likes === 0);
  assert.ok(trending(night, 200).every((c) => c.close <= 200 && (c.callAt === null || c.callAt > 200)));
});
