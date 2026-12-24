import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeElabs, ElabsError, elabsName, encodeElabs } from "../src/state/elabs.ts";
import { packSettings, unpackSettings } from "../src/state/share.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { templateSettings } from "../src/data/eras.ts";

// a 1x1 PNG and a made-up WebP payload
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const WEBP = "data:image/webp;base64," + Buffer.from(new Uint8Array(3000).map((_, i) => (i * 7) % 256)).toString("base64");

test("elabs: settings, pictures and election night survive a round trip", async () => {
  const s = { ...DEFAULT_SETTINGS, ...templateSettings(1968), chamber: "president" as const, threshold: 7 };
  const settings = packSettings(s as typeof DEFAULT_SETTINGS);
  const night = { look: "stream", seed: 42, pmiss: -3.5, hosts: { studio: [{ name: "Pat", gender: "f" }] } };
  const bytes = await encodeElabs({ settings, pictures: { "D:pres": PNG, "nb:logo": WEBP }, night });
  assert.equal(new TextDecoder().decode(bytes.subarray(0, 5)), "ELABS");
  const back = await decodeElabs(bytes);
  assert.deepEqual(back.settings, settings);
  assert.equal(back.pictures["D:pres"], PNG);
  assert.equal(back.pictures["nb:logo"], WEBP);
  assert.deepEqual(back.night, night);
  const restored = unpackSettings(back.settings);
  assert.equal(restored.year, 1968);
  assert.equal(restored.threshold, 7);
});

test("elabs: compressed, and smaller than the same pictures as base64 text", async () => {
  const pics = { a: WEBP, b: WEBP.replace("webp", "png") };
  const bytes = await encodeElabs({ settings: {}, pictures: pics });
  assert.equal(bytes[6] & 1, 1);
  assert.ok(bytes.length < JSON.stringify(pics).length / 2, `${bytes.length} bytes`);
});

test("elabs: a default scenario is a tiny file", async () => {
  const bytes = await encodeElabs({ settings: packSettings(DEFAULT_SETTINGS), pictures: {} });
  assert.ok(bytes.length < 120, `${bytes.length} bytes`);
  assert.deepEqual((await decodeElabs(bytes)).settings, {});
});

test("elabs: other files and damaged files are refused with a reason", async () => {
  const reason = async (b: Uint8Array) => {
    try {
      await decodeElabs(b);
      return "opened";
    } catch (e) {
      return e instanceof ElabsError ? e.reason : "threw";
    }
  };
  assert.equal(await reason(new TextEncoder().encode("{\"hello\":1}")), "notElabs");
  const good = await encodeElabs({ settings: { c: "p" }, pictures: { x: PNG } });
  const cut = good.slice(0, good.length - 10);
  assert.equal(await reason(cut), "broken");
  const newer = good.slice();
  newer[5] = 9;
  assert.equal(await reason(newer), "newer");
});

test("elabs: pictures that aren't images are dropped on opening", async () => {
  const bytes = await encodeElabs({ settings: {}, pictures: { ok: PNG, bad: "data:text/html;base64,PGI+aGk8L2I+" } });
  const back = await decodeElabs(bytes);
  assert.deepEqual(Object.keys(back.pictures), ["ok"]);
});

test("elabs: file names end in .elabs", () => {
  assert.match(elabsName(new Date(2026, 11, 3, 22, 51)), /^Electoral Abomination 2026-12-03 2251\.elabs$/);
});

test("elabs: a file with no map edits clears a previous edited map", async () => {
  const { getState, loadScenario, undo, update } = await import("../src/state/store.ts");
  const before = getState().settings;
  update({ borders: { moves: { "06037": "NV" }, added: [], removed: [] } });
  assert.equal(getState().settings.borders?.moves["06037"], "NV");
  assert.ok(loadScenario(packSettings(DEFAULT_SETTINGS)));
  assert.equal(getState().settings.borders, undefined);
  undo();
  assert.equal(getState().settings.borders?.moves["06037"], "NV");
  undo();
  assert.equal(getState().settings, before);
});

test("elabs: opening a scenario replaces the settings in one undo step", async () => {
  const { getState, loadScenario, undo } = await import("../src/state/store.ts");
  const before = getState().settings;
  const s = { ...DEFAULT_SETTINGS, ...templateSettings(1960), chamber: "president" as const };
  assert.ok(loadScenario(packSettings(s as typeof DEFAULT_SETTINGS)));
  assert.equal(getState().settings.year, 1960);
  assert.equal(getState().settings.decade, "1960");
  undo();
  assert.equal(getState().settings, before);
});

test("reset all clears the pictures too, and undo brings them back", async () => {
  const { resetAll, undo, update, getState } = await import("../src/state/store.ts");
  const { getPictures, setPicture } = await import("../src/state/pictures.ts");
  update({ threshold: 9 });
  setPicture("D:pres", PNG);
  resetAll();
  assert.deepEqual(getPictures(), {});
  assert.equal(getState().settings.threshold, DEFAULT_SETTINGS.threshold);
  undo();
  assert.equal(getPictures()["D:pres"], PNG);
  assert.equal(getState().settings.threshold, 9);
});

test("reset all leaves nothing of the scenario behind: map, borders, template, year, mood", async () => {
  const { resetAll, undo, update, getState } = await import("../src/state/store.ts");
  const { packSettings } = await import("../src/state/share.ts");
  update({ region: "uk", expanded: true, template: "uk", gov: "uk", decade: "1990", advanced: true, borders: { moves: { "56001": "MT" } } as never });
  update({ mood: 20 });
  resetAll();
  assert.deepEqual(packSettings(getState().settings), packSettings(DEFAULT_SETTINGS));
  undo();
  assert.equal(getState().settings.region, "uk");
  assert.equal(getState().settings.mood, 20);
  undo();
  undo();
});

test("elabs: edited borders (moved counties and precincts, new states, hand-drawn districts) survive", async () => {
  const { encodeAssign, sanitizeBorders } = await import("../src/engine/borders.ts");
  const { ENTITIES } = await import("../src/data/base.ts");
  const borders = {
    moves: { "06037": "N1", "56001": "MT" },
    added: [{ id: "N1", name: "Angeles", short: "AN", color: "#12ab34" }],
    removed: ["WY"],
    pmoves: { "RI:3": "MA", "RI:4": "" },
    plans: { IA: encodeAssign(4, Array.from({ length: 1700 }, (_, i) => i % 4)) },
  };
  const settings = packSettings({ ...DEFAULT_SETTINGS, borders });
  const bytes = await encodeElabs({ settings, pictures: {}, night: null });
  const back = unpackSettings((await decodeElabs(bytes)).settings);
  const ids = new Set(ENTITIES.map((e) => e.id));
  assert.deepEqual(sanitizeBorders(back.borders, ids), sanitizeBorders(borders, ids));
  assert.equal(sanitizeBorders(back.borders, ids)?.added[0].color, "#12ab34");
  assert.ok(bytes.length < 4000, `file is ${bytes.length} bytes`);
});
