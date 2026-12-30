// A House election the app starts from holds each state to the split it really elected.
import { test } from "node:test";
import assert from "node:assert/strict";
import { holdToSeats } from "../src/engine/districts.ts";
import { HOUSE_D_SEATS } from "../src/data/houseSeats.ts";
import { houseVote } from "../src/data/houseVotes.ts";
import type { DistrictResult } from "../src/engine/types.ts";

const district = (d: number, r: number): DistrictResult => ({ shares: [], votes: [d, r], winner: d > r ? 0 : 1, margin: Math.abs(d - r) / (d + r) });
const won = (list: DistrictResult[]) => list.filter((d) => d.winner === 0).length;

test("the real splits add up to the House that was elected, and every state has its vote", () => {
  for (const [year, want] of [[2006, 233], [2010, 193], [2026, 260]]) {
    const states = Object.entries(HOUSE_D_SEATS[year]);
    assert.equal(states.length, 50);
    assert.equal(states.reduce((a, [, k]) => a + k, 0), want);
    for (const [id] of states) assert.ok(houseVote(year, id), `${year} ${id}`);
  }
});

test("districts are held to the split, keep their order, and still move with the vote", () => {
  const drawn = [district(700, 300), district(650, 350), district(520, 480), district(510, 490), district(300, 700)];
  // the state voted 53.6% Democratic, and elected two of five
  const two0 = 2680 / 5000;
  const held = holdToSeats(drawn, 0, 1, two0, 2);
  assert.equal(won(held), 2);
  assert.deepEqual(held.map((d) => d.winner), [0, 0, 1, 1, 1]);
  // a wave the other way takes them; one this way takes more
  const swung = (x: number) => holdToSeats(drawn.map((d) => district(d.votes![0] + x, d.votes![1] - x)), 0, 1, two0, 2);
  assert.ok(won(swung(150)) > 2);
  assert.ok(won(swung(-250)) < 2);
  // two level districts still give exactly k
  assert.equal(won(holdToSeats([district(510, 490), district(510, 490), district(490, 510)], 0, 1, 0.503, 1)), 1);
});
