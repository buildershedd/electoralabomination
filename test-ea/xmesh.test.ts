import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classifyMesh, meshFromPlaces, outlineMesh, rebuildPlaces } from "../src/engine/xmesh.ts";

const places = JSON.parse(readFileSync(new URL("../src/data/expandedMap.json", import.meta.url), "utf8")).places as { id: string; rings: number[][] }[];
const skip = new Set(["GU", "AS", "AN", "BB", "DM", "GD", "KN", "LC", "VC"]);
const built = rebuildPlaces(places);
const edges = meshFromPlaces(built, skip);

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

test("a border traced twice is one state line, and a strait stays water", () => {
  const own = classifyMesh(edges, (id) => id, false);
  const between = (a: string, b: string, list: { places: string[] }[]) => list.filter((s) => s.places.includes(a) && s.places.includes(b)).length;
  assert.ok(between("HN", "NG", own.borders) > 100, `Honduras–Nicaragua ${between("HN", "NG", own.borders)}`);
  assert.equal(between("HN", "NG", own.coast), 0);
  assert.ok(between("NG", "SV", own.borders) < 30, `gulf of Fonseca ${between("NG", "SV", own.borders)}`);
  assert.equal(between("NB", "PE", own.borders), 0);
  assert.equal(between("NS", "PE", own.borders), 0);
  assert.equal(between("JP", "KR", own.borders), 0);
  const span = (a: string, b: string) => own.borders.filter((s) => s.places.includes(a) && s.places.includes(b)).reduce((n, s) => n + Math.hypot(s.x2 - s.x1, s.y2 - s.y1), 0);
  assert.ok(span("AB", "SK") > 100, `Alberta–Saskatchewan ${span("AB", "SK").toFixed(0)}`);
  assert.ok(span("SK", "MB") > 100, `Saskatchewan–Manitoba ${span("SK", "MB").toFixed(0)}`);
  const beside = (a: string, b: string) => edges.filter((s) => (s.places[0] === a && s.beside === b) || (s.places[0] === b && s.beside === a)).length;
  assert.equal(beside("NB", "PE"), 0);
  assert.equal(beside("NS", "PE"), 0);
  assert.equal(beside("JP", "KR"), 0);
});

test("a merged country has no coast down the gap between its parts", () => {
  const uk = new Set(["EN", "SL", "WL", "NI", "CW"]);
  const merged = classifyMesh(edges, (id) => (uk.has(id) ? "EN" : id), true);
  const gapCoast = merged.coast.filter((s) => s.places[0] === "EN" && (s.beside === "SL" || s.beside === "WL" || s.beside === "CW"));
  assert.equal(gapCoast.length, 0);
  const shared = edges.filter((s) => s.places.includes("EN") && s.places.includes("SL")).length;
  assert.ok(shared > 10, `England and Scotland share the border (${shared})`);
  // Northern Ireland is an island: the Irish Sea is not a land border
  assert.equal(edges.filter((s) => s.places[0] === "EN" && s.beside === "NI").length, 0);
});
