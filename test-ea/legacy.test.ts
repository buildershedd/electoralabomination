import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { packSettings, unpackSettings } from "../src/state/share.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { JAPAN_BEFORE, MAP_VERSION, migrateMap, oldUnitCount, precinctCounty, RENUMBERED, successors } from "../src/engine/legacyMap.ts";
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

test("legacy: Japan's cut cities keep what was set on them, by precinct, on the map and in a drawn plan", () => {
  const now = units("JP") as unknown as { c: string[]; n: string[]; u: number[][] };
  assert.ok(now.u.length > JAPAN_BEFORE);
  const whole = now.n.findIndex((n) => n.startsWith("Yokohama ("));
  const pieces = now.n.map((n, i) => (n.startsWith("Yokohama (") ? i : -1)).filter((i) => i >= 0);
  assert.ok(whole >= 0 && whole < JAPAN_BEFORE && pieces.length > 5, "Yokohama is several constituencies");
  const old = Array.from({ length: JAPAN_BEFORE }, (_, i) => (i === whole ? 1 : 0));
  const s: Partial<Settings> = { mapVersion: 3, precinctDiv: { JP: { [whole]: { D: 4 } } }, borders: { moves: {}, added: [], removed: [], plans: { JP: encodeAssign(2, old) } } };
  migrateMap(s);
  assert.deepEqual(Object.keys(s.precinctDiv!.JP).map(Number).sort((a, b) => a - b), pieces);
  const plan = decodeAssign(s.borders!.plans!.JP, now.u.length, 2)!;
  assert.deepEqual(Array.from(plan).flatMap((d, i) => (d === 1 ? [i] : [])), pieces);
});

test("legacy: South Korea's old provinces and districts become the counties and neighbourhoods inside", () => {
  const now = units("KR");
  const s: Partial<Settings> = { mapVersion: 3, countyDiv: { KR: { 11: { D: 2 } } }, borders: { moves: {}, added: [], removed: [], xmoves: { "KR:10": "JP", "KR:0.0": "KP", "KR:*": "KR", "ON:2": "QC" } } };
  migrateMap(s);
  // Seoul (the 12th province in the old file) is 25 districts
  const seoul = Object.keys(s.countyDiv!.KR).map(Number);
  assert.equal(seoul.length, 25);
  assert.ok(seoul.some((c) => now.c[c] === "Jongno-gu"));
  const x = s.borders!.xmoves!;
  assert.equal(x["ON:2"], "QC");
  assert.equal(x["KR:*"], "KR");
  // Jeju: two cities
  assert.deepEqual(Object.keys(x).filter((k) => x[k] === "JP").map((k) => now.c[Number(k.slice(3))]).sort(), ["Jeju-si", "Seogwipo-si"]);
  // Sokcho: its neighbourhoods, each under its county
  const sokcho = Object.keys(x).filter((k) => x[k] === "KP");
  assert.ok(sokcho.length > 3);
  for (const k of sokcho) {
    const [c, i] = k.slice(3).split(".").map(Number);
    assert.equal(now.u[i][7], c);
  }
  // a county lean on today's map says so in a link, so it isn't taken for a province
  const packed = packSettings({ ...DEFAULT_SETTINGS, mapVersion: MAP_VERSION, countyDiv: { KR: { 11: { D: 2 } } } } as Settings);
  const back = unpackSettings(packed);
  migrateMap(back);
  assert.deepEqual(back.countyDiv, { KR: { 11: { D: 2 } } });
});

test("Japan's and South Korea's map files agree with their units", () => {
  for (const id of ["JP", "KR"]) {
    const p = units(id);
    const x = JSON.parse(readFileSync(new URL(`../public/xd/${id}.json`, import.meta.url), "utf8")) as { c: [string, number[][]][]; p: [string, number, string, number[][], number[]][] };
    const wk = JSON.parse(readFileSync(new URL(`../public/w/${id.toLowerCase()}wk.json`, import.meta.url), "utf8")) as { names: string[]; assign: Record<string, number[]> };
    assert.deepEqual(x.c.map((c) => c[0]), p.c);
    assert.ok(x.c.every((c) => c[1].length > 0));
    assert.equal(x.p.length, p.u.length);
    x.p.forEach((r, i) => assert.ok(r[4].length === 1 && r[4][0] === i && r[1] === p.u[i][7] && r[3].length > 0, `${id} ${r[0]}`));
    assert.equal(wk.assign[id].length, p.u.length);
    // every constituency has land, and near enough the people it should
    const people = wk.names.map(() => 0);
    wk.assign[id].forEach((c, i) => (people[c] += p.u[i][3]));
    const mean = people.reduce((a, b) => a + b, 0) / people.length;
    assert.ok(people.every((v) => v > mean * 0.55 && v < mean * 1.5), `${id}: ${Math.min(...people)}–${Math.max(...people)} round ${Math.round(mean)}`);
  }
});
