import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitize } from "../src/state/store.ts";
import { packSettings, unpackSettings } from "../src/state/share.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { LEGACY_PLACES, inRegion } from "../src/data/regions.ts";
import { ENTITIES } from "../src/data/base.ts";

test("3.6: an old Expanded save opens as a 3.6 map of the same places", () => {
  const s = sanitize({ ...DEFAULT_SETTINGS, expanded: true })!;
  assert.equal(s.region, "custom");
  assert.deepEqual([...s.customPlaces!].sort(), [...LEGACY_PLACES].sort());
  const on = ENTITIES.filter((e) => (e.kind === "state" || e.kind === "expanded") && inRegion("custom", e)).length;
  assert.equal(on, LEGACY_PLACES.length);
});

test("3.6: an old 50-state save stays the United States", () => {
  const s = sanitize({ ...DEFAULT_SETTINGS, expanded: false })!;
  assert.equal(s.region, "usa");
  assert.equal(s.expanded, false);
});

test("3.6: an old share link with the Expanded flag converts too, and a 3.6 link keeps its region", () => {
  const old = sanitize({ ...DEFAULT_SETTINGS, ...unpackSettings({ x: 1 }) })!;
  assert.equal(old.region, "custom");
  const de = sanitize({ ...DEFAULT_SETTINGS, ...unpackSettings(packSettings({ ...DEFAULT_SETTINGS, region: "de", expanded: true, gov: "de" })) })!;
  assert.equal(de.region, "de");
  assert.equal(de.gov, "de");
});
