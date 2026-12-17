import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { packSettings, unpackSettings } from "../src/state/share.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { MAP_VERSION, migrateMap, oldUnitCount, precinctCounty, RENUMBERED, successors } from "../src/engine/legacyMap.ts";
import { decodeAssign, encodeAssign } from "../src/engine/borders.ts";
import type { Settings } from "../src/engine/types.ts";

const units = (id: string) => JSON.parse(readFileSync(new URL(`../public/p/${id}.json`, import.meta.url), "utf8")) as { c: string[]; u: number[][] };

test("legacy: every old British Isles precinct has parishes, and every parish one old precinct", () => {
  for (const place of RENUMBERED) {
    const now = units(place);
    const before = oldUnitCount(place) ?? 0;
    const seen = new Set<number>();
    for (let j = 0; j < before; j++) {
      const list = successors(place, j);
      for (const i of list) {
        assert.ok(!seen.has(i), `${place} parish ${i} in two old precincts`);
        seen.add(i);
      }
    }
    assert.equal(seen.size, now.u.length, `${place}: every parish came from somewhere`);
    // the parish lists are stored county by county
    now.u.forEach((row, i) => assert.equal(precinctCounty(place, i), row[7], `${place} parish ${i}`));
  }
});

test("legacy: an old save's precinct divergences land on the parishes inside", () => {
  const before = oldUnitCount("SL")!;
  const j = before - 1;
  const s: Partial<Settings> = { precinctDiv: { SL: { [j]: { D: 4 } }, TX: { 7: { R: 2 } } }, precinctPref: { IE: { 3: [1, 0, -1] } } };
  migrateMap(s);
  const got = Object.keys(s.precinctDiv!.SL).map(Number).sort((a, b) => a - b);
  assert.deepEqual(got, successors("SL", j));
  assert.ok(got.length > 1, "a council is several parishes now");
  for (const i of got) assert.deepEqual(s.precinctDiv!.SL[i], { D: 4 });
  // a US state's precincts were never renumbered
  assert.deepEqual(s.precinctDiv!.TX, { 7: { R: 2 } });
  assert.deepEqual(Object.keys(s.precinctPref!.IE).map(Number).sort((a, b) => a - b), successors("IE", 3));
});

test("legacy: old precinct moves become the parishes' moves; county and place moves are untouched", () => {
  const s: Partial<Settings> = {
    borders: { moves: {}, added: [], removed: [], xmoves: { "EN:*": "WL", "IE:4": "NI", "IE:4.20": "CW", "SL:0.0": "EN", "ON:2.5": "QC" } },
  };
  migrateMap(s);
  const x = s.borders!.xmoves!;
  assert.equal(x["EN:*"], "WL");
  assert.equal(x["IE:4"], "NI");
  assert.equal(x["ON:2.5"], "QC");
  assert.equal(x["IE:4.20"], undefined, "the old number is gone");
  const ie = successors("IE", 20);
  assert.ok(ie.length > 0);
  for (const i of ie) assert.equal(x[`IE:${precinctCounty("IE", i)}.${i}`], "CW");
  for (const i of successors("SL", 0)) assert.equal(x[`SL:${precinctCounty("SL", i)}.${i}`], "EN");
});

test("legacy: an old hand-drawn plan is spread onto the parishes", () => {
  const before = oldUnitCount("WL")!;
  const old = Array.from({ length: before }, (_, i) => i % 3);
  const s: Partial<Settings> = { borders: { moves: {}, added: [], removed: [], plans: { WL: encodeAssign(3, old) } } };
  migrateMap(s);
  const now = units("WL").u.length;
  const back = decodeAssign(s.borders!.plans!.WL, now, 3);
  assert.ok(back, "the plan fits today's units");
  for (let j = 0; j < before; j++) for (const i of successors("WL", j)) assert.equal(back![i], old[j]);
});

test("legacy: settings already on the new numbering are left alone", () => {
  const s: Partial<Settings> = { mapVersion: MAP_VERSION, precinctDiv: { SL: { 5: { D: 1 } } } };
  migrateMap(s);
  assert.deepEqual(s.precinctDiv, { SL: { 5: { D: 1 } } });
});

test("legacy: a share link keeps its numbering, and an old link without one is migrated", async () => {
  const { getState, loadScenario } = await import("../src/state/store.ts");
  // new link: written with the map version, read back unchanged
  const fresh = { ...DEFAULT_SETTINGS, mapVersion: MAP_VERSION, precinctDiv: { SL: { 5: { D: 1 } } } } as Settings;
  const packed = packSettings(fresh);
  assert.equal((packed as Record<string, unknown>).mv, MAP_VERSION);
  assert.ok(loadScenario(packed));
  assert.deepEqual(getState().settings.precinctDiv, { SL: { 5: { D: 1 } } });
  // old link: no version, the same precinct number meant a whole council
  const old = { ...packed } as Record<string, unknown>;
  delete old.mv;
  assert.ok(loadScenario(old));
  const got = getState().settings;
  assert.equal(got.mapVersion, MAP_VERSION);
  assert.deepEqual(Object.keys(got.precinctDiv!.SL).map(Number).sort((a, b) => a - b), successors("SL", 5));
  // and once migrated it stays put
  assert.ok(loadScenario(packSettings(got)));
  assert.deepEqual(Object.keys(getState().settings.precinctDiv!.SL).map(Number).sort((a, b) => a - b), successors("SL", 5));
  assert.ok(unpackSettings(packSettings(got)).mapVersion === MAP_VERSION);
});

test("legacy: an early-3.6 save's parish divergences land on the pieces the parish was cut into", () => {
  // a parish cut along a constituency line
  const before = oldUnitCount("EN", "v2")!;
  let j = -1;
  for (let k = 0; k < before && j < 0; k++) if (successors("EN", k, "v2").length > 1) j = k;
  assert.ok(j >= 0, "some English parish straddled a constituency");
  const s: Partial<Settings> = { mapVersion: 2, precinctDiv: { EN: { [j]: { D: 3 } } }, borders: { moves: {}, added: [], removed: [], xmoves: { [`EN:${precinctCounty("EN", successors("EN", j, "v2")[0])}.${j}`]: "SL" } } };
  migrateMap(s);
  const got = Object.keys(s.precinctDiv!.EN).map(Number).sort((a, b) => a - b);
  assert.deepEqual(got, successors("EN", j, "v2"));
  for (const i of got) assert.equal(s.borders!.xmoves![`EN:${precinctCounty("EN", i)}.${i}`], "SL");
});

test("UK constituencies: every one of the 650 holds precincts, and each precinct has one", () => {
  const uk = JSON.parse(readFileSync(new URL("../public/w/ukwk.json", import.meta.url), "utf8")) as { names: Record<string, string[]>; assign: Record<string, number[]> };
  const nation: Record<string, string> = { EN: "EN", CW: "EN", SL: "SL", WL: "WL", NI: "NI" };
  const held: Record<string, Set<number>> = {};
  for (const [place, a] of Object.entries(uk.assign)) {
    assert.equal(a.length, units(place).u.length, `${place}: one constituency per precinct`);
    for (const c of a) (held[nation[place]] ??= new Set()).add(c);
  }
  const total = Object.entries(held).reduce((n, [k, set]) => (assert.equal(set.size, uk.names[k].length, k), n + set.size), 0);
  assert.equal(total, 650);
});
