// When the intro plays, and that its words keep the film's times.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { INTRO_LINES, INTRO_SEAM, INTRO_VERSION, introKind } from "../src/state/intro.ts";
import { en } from "../src/i18n/en.ts";

test("the first start plays the trailer, an update the rename before it, and a second start nothing", () => {
  assert.equal(introKind(null, null), "new");
  assert.equal(introKind(null, "3.8.1_3"), "updated");
  assert.equal(introKind(INTRO_VERSION, "3.8.1_3"), "none");
  assert.equal(introKind(INTRO_VERSION, null), "none");
});

test("the words over the film say what the film was cut to, when it was cut to it", () => {
  const stage = readFileSync(new URL("../tools/intro/stage.js", import.meta.url), "utf8");
  const block = /export const CAPS = \[([\s\S]*?)\n\];/.exec(stage)![1];
  const cut = [...block.matchAll(/\[([\d.]+), ([\d.]+), "([^"]+)"\]/g)].map((m) => [Number(m[1]), Number(m[2]), m[3]]);
  assert.deepEqual(INTRO_LINES.map(([a, b, k]) => [a, b, en[k]]), cut);
  assert.equal(Number(/SEAM = ([\d.]+)/.exec(stage)![1]), INTRO_SEAM);
});

test("the films are there, in both formats, at a size a phone can load", () => {
  for (const f of ["trailer.webm", "trailer.mp4", "rename.webm", "rename.mp4", "poster.jpg"]) {
    const u = new URL(`../public/intro/${f}`, import.meta.url);
    assert.ok(existsSync(u), f);
    assert.ok(statSync(u).size < 25e6, f);
  }
});
