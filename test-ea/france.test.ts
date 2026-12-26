import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AU_PLACES, deSeats, FR_PLACES } from "../src/engine/realSeats.ts";
import { migrateMap, MAP_VERSION } from "../src/engine/legacyMap.ts";
import australia from "../src/data/auLegacy.ts";
import france from "../src/data/frLegacy.ts";

const read = (f: string) => JSON.parse(readFileSync(new URL(`../public/w/${f}.json`, import.meta.url), "utf8"));

test("every voting unit of France is in one of its 558 constituencies", () => {
  const seats = deSeats(read("frwk"));
  const world = read("fra");
  assert.equal(seats.count.size, FR_PLACES.size);
  let total = 0;
  for (const [id, n] of seats.count) {
    assert.ok(FR_PLACES.has(id), id);
    assert.equal(seats.assign.get(id)!.length, world[id].p.u.length, id);
    assert.equal(world[id].p.u.length, france[id].units + france[id].parent.length, id);
    total += n;
  }
  assert.equal(total, 558);
});

test("every voting unit of Australia is in one of its 150 divisions", () => {
  const seats = deSeats(read("auwk"));
  const world = read("aus");
  assert.equal(seats.count.size, AU_PLACES.size);
  for (const [id] of seats.count) {
    assert.equal(seats.assign.get(id)!.length, world[id].p.u.length, id);
    assert.equal(world[id].p.u.length, australia[id].units + australia[id].parent.length, id);
  }
  assert.equal([...seats.count.values()].reduce((a, n) => a + n, 0), 150);
});

test("edits saved before the units were cut reach the new pieces", () => {
  const { units, parent } = france.FRIF;
  const s = { mapVersion: MAP_VERSION - 1, precinctDiv: { FRIF: { [parent[0]]: { D: 3 } } } } as never as Parameters<typeof migrateMap>[0];
  migrateMap(s);
  assert.deepEqual(s.precinctDiv!.FRIF[String(units)], { D: 3 });
});
