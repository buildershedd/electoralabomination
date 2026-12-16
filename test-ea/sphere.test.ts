import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { geoArea, geoContains } from "d3-geo";
import { buildSphereLand } from "../src/ui/sphereLand.ts";
import { albersUsa, borderKey, drawEdge, mapToLl } from "../src/ui/sphereLocate.ts";

const land = buildSphereLand(
  JSON.parse(readFileSync(new URL("../node_modules/us-atlas/states-10m.json", import.meta.url), "utf8")),
  JSON.parse(readFileSync(new URL("../src/data/expandedGeo.json", import.meta.url), "utf8")),
  JSON.parse(readFileSync(new URL("../src/data/countries110m.json", import.meta.url), "utf8")),
);

const between = (a: string, b: string) => land.edges.filter((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a)).length;

test("the globe is the states, the added places, and a world behind them", () => {
  assert.equal(land.places.filter((p) => p.kind === "us").length, 51);
  assert.equal(land.places.filter((p) => p.kind === "exp").length, 79);
  assert.ok(land.countries.length > 100);
});

test("a land border is a shared edge, and a strait is not", () => {
  assert.ok(between("AB", "SK") > 10, "Alberta and Saskatchewan");
  assert.ok(between("SK", "MB") > 10, "Saskatchewan and Manitoba");
  assert.ok(between("EN", "SL") > 10, "England and Scotland");
  assert.ok(between("EN", "WL") > 10, "England and Wales");
  assert.equal(between("NS", "PE"), 0, "Northumberland Strait");
  assert.equal(between("NB", "PE"), 0, "Northumberland Strait");
  assert.equal(between("JP", "KR"), 0, "Korea Strait");
  assert.ok(between("NI", "IE") > 10, "Ireland and Northern Ireland share a land border");
  assert.equal(between("EN", "NI"), 0, "Irish Sea");
});

test("an island is the island, not the ocean around it", () => {
  for (const p of land.places) assert.ok(geoArea(p.feature) < 2 * Math.PI, p.id);
  const ie = land.places.find((p) => p.id === "IE")!;
  const en = land.places.find((p) => p.id === "EN")!;
  assert.ok(geoArea(ie.feature) < 0.2, "Ireland");
  assert.ok(geoArea(en.feature) < 1, "England");
  assert.equal(geoContains(ie.feature, [-8, 53]), true);
  assert.equal(geoContains(en.feature, [-8, 53]), false);
});

test("a nation border is the same kind of line as a state border", () => {
  assert.ok(between("BC", "WA") > 5, "British Columbia and Washington");
  assert.ok(between("AB", "MT") > 5, "Alberta and Montana");
  assert.ok(between("CH", "TX") > 5 || between("CH", "NM") > 5, "Chihuahua and the US");
  assert.equal(between("NS", "PE"), 0, "the strait stays open");
  assert.ok(land.nationEdges.length > 20, "countries that are not places still share borders");
  const canada = land.countries.find((c) => c.properties && (c.properties as { name?: string }).name === "Canada");
  assert.ok(canada && land.covered.has(String(canada.id)), "Canada is drawn as provinces, not the crude country");
});

test("a place contains its own land and not the neighbour across a border", () => {
  const ab = land.places.find((p) => p.id === "AB")!;
  const sk = land.places.find((p) => p.id === "SK")!;
  const tx = land.places.find((p) => p.id === "TX")!;
  assert.equal(geoContains(ab.feature, [-113.5, 53.9]), true);
  assert.equal(geoContains(sk.feature, [-113.5, 53.9]), false);
  assert.equal(geoContains(tx.feature, [-99.5, 31.5]), true);
});

test("a provincial border follows the shore instead of cutting through a great lake", () => {
  const on = land.places.find((p) => p.id === "ON")!;
  assert.equal(geoContains(on.feature, [-82.25, 44.97]), false, "Lake Huron");
  assert.equal(geoContains(on.feature, [-80.4, 45.4]), false, "Georgian Bay");
  assert.equal(geoContains(on.feature, [-81.25, 42.16]), false, "Lake Erie");
  assert.equal(geoContains(on.feature, [-77.85, 43.65]), false, "Lake Ontario");
  assert.equal(geoContains(on.feature, [-86.8, 48.35]), false, "Lake Superior");
  assert.equal(geoContains(on.feature, [-79.383, 43.653]), true, "Toronto");
  assert.equal(geoContains(on.feature, [-75.697, 45.421]), true, "Ottawa");
  assert.equal(geoContains(on.feature, [-89.247, 48.38]), true, "Thunder Bay");
  assert.equal(geoContains(on.feature, [-82.15, 45.78]), true, "Manitoulin stays land");
  assert.ok(between("ON", "QC") > 10, "Ontario still meets Quebec on land");
  assert.ok(geoArea(on.feature) > 0.02 && geoArea(on.feature) < 0.027, "Ontario is still Ontario");
});

test("water has no border, and a country kept off the ballot does not keep its internal lines", () => {
  assert.equal(drawEdge(borderKey("water", "ON"), borderKey("water", "QC")), false);
  const canada = land.placeCountry.get("ON");
  const quebec = land.placeCountry.get("QC");
  const mexico = land.placeCountry.get("AG");
  assert.ok(canada && quebec && canada === quebec, "Ontario and Quebec are one country");
  assert.ok(mexico && mexico !== canada, "Mexico is not Canada");
  assert.equal(drawEdge(borderKey("quiet", canada), borderKey("quiet", quebec)), false);
  assert.equal(drawEdge(borderKey("quiet", canada), borderKey("quiet", mexico!)), true);
  assert.equal(drawEdge(borderKey("paint", "TX"), borderKey("water", "OK")), false);
  assert.equal(drawEdge(borderKey("paint", "TX"), borderKey("quiet", canada)), true);
  assert.equal(drawEdge(borderKey("paint", "TX"), borderKey("paint", "OK")), true);
  assert.equal(drawEdge(borderKey("paint", "TX"), borderKey("paint", "TX")), false);
  const austin = albersUsa([-97.74, 30.27]);
  assert.ok(austin);
  const back = mapToLl(austin[0], austin[1]);
  assert.ok(back);
  assert.ok(Math.abs(back[0] + 97.74) < 0.05 && Math.abs(back[1] - 30.27) < 0.05);
});
