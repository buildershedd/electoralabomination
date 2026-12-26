// Canada's ridings (tools/gen-ca): every voting unit in one, and each riding's real result adding up to 2025's.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ABROAD, SEATS } from "../src/data/abroad.ts";
import { CA_PLACES, deSeats, seatCountry } from "../src/engine/realSeats.ts";

const J = (f: string) => JSON.parse(readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8"));
const table = J("w/cawk.json") as { names: string[]; assign: Record<string, number[]> };

test("every voting unit of every province has its riding", () => {
  const seats = deSeats(table);
  let total = 0;
  for (const id of CA_PLACES) {
    assert.equal(seatCountry(id), "ca");
    assert.equal(seats.assign.get(id)!.length, J(`p/${id}.json`).u.length, id);
    total += seats.count.get(id)!;
  }
  assert.equal(total, 343);
  assert.equal(seats.count.get("NT"), 3);
  assert.equal(seats.count.get("ON"), 122);
  assert.equal(seats.count.get("QC"), 78);
});

test("the ridings' winners are 2025's", () => {
  const { ids, votes } = SEATS.ca;
  const won: Record<string, number> = {};
  for (const row of votes.CA) {
    const top = ids[ids.reduce((a, _, i) => (row[i] > row[a] ? i : a), 0)];
    won[top] = (won[top] ?? 0) + 1;
  }
  assert.deepEqual(won, { "ca-lpc": 169, "ca-cpc": 144, "ca-bq": 22, "ca-ndp": 7, "ca-gpc": 1 });
  assert.ok(ABROAD.ca.national["ca-lpc"] > ABROAD.ca.national["ca-cpc"]);
});
