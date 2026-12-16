import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classifyMesh, meshFromPlaces, outlineMesh } from "../src/engine/xmesh.ts";

const places = JSON.parse(readFileSync(new URL("../src/data/expandedMap.json", import.meta.url), "utf8")).places as { id: string; rings: number[][] }[];
const skip = new Set(["GU", "AS", "AN", "BB", "DM", "GD", "KN", "LC", "VC"]);
const edges = meshFromPlaces(places, skip);

test("expanded borders follow shared edges, like the US state mesh", () => {
  const own = classifyMesh(edges, (id) => id, false);
  const between = own.borders.filter((s) => s.places.includes("EN") && s.places.includes("SL"));
  assert.ok(between.length > 10, `England–Scotland border ${between.length}`);
  assert.ok(own.coast.length > own.borders.length / 4);
  const one = classifyMesh(edges, () => "ALL", false);
  assert.equal(one.borders.length, 0);
  assert.ok(one.coast.length > 0);
});

test("a merged country drops the borders between its parts", () => {
  const uk = new Set(["EN", "SL", "WL", "NI", "CW"]);
  const merged = classifyMesh(edges, (id) => (uk.has(id) ? "EN" : id), false);
  assert.equal(merged.borders.filter((s) => s.places.includes("EN") && (s.places.includes("SL") || s.places.includes("WL"))).length, 0);
  const rim = outlineMesh(edges, (id) => (uk.has(id) ? "EN" : id), "EN");
  assert.ok(rim.length > 100);
  assert.equal(rim.filter((s) => s.places.includes("SL") && s.places.includes("EN")).length, 0);
});

test("land in no state is coast when it is drawn as water", () => {
  const sea = classifyMesh(edges, (id) => (id === "SL" ? "" : id), true);
  const dry = classifyMesh(edges, (id) => (id === "SL" ? "" : id), false);
  const touch = (list: { places: string[] }[]) => list.filter((s) => s.places.includes("EN") && s.places.includes("SL")).length;
  assert.equal(touch(sea.borders), 0);
  assert.ok(touch(sea.coast) > 10);
  assert.ok(touch(dry.borders) > 10);
});
