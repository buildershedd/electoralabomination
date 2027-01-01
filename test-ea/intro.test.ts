// When the intro plays, and that its film is there at the shape the apps show it in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { INTRO_LINES, INTRO_STILL, INTRO_VERSION, introKind } from "../src/state/intro.ts";
import { en } from "../src/i18n/en.ts";

const at = (f: string) => new URL(`../${f}`, import.meta.url);

test("the film plays on the first start, once more to someone who saw an earlier one, and never again", () => {
  assert.equal(introKind(null), "new");
  assert.equal(introKind("4.0"), "new");
  assert.equal(introKind(INTRO_VERSION), "none");
});

test("any words laid over the film are in order and are messages the app has", () => {
  let last = 0;
  for (const [from, to, key] of INTRO_LINES) {
    assert.ok(from >= last && to > from, key);
    assert.ok(en[key], key);
    last = to;
  }
  assert.ok(INTRO_STILL > 0);
});

test("the film is there, in both formats, at a size a phone can load", () => {
  for (const f of ["trailer.webm", "trailer.mp4", "poster.jpg"]) {
    const u = at(`public/intro/${f}`);
    assert.ok(existsSync(u), f);
    assert.ok(statSync(u).size < 25e6, f);
  }
});

test("the Linux and Windows apps expect the film's own size, and every app its shape", () => {
  // the MP4's picture size, from its video track's header (the last eight bytes of the first tkhd with a width)
  const b = readFileSync(at("public/intro/trailer.mp4"));
  let w = 0, h = 0;
  for (let i = b.indexOf("tkhd"); i > 0 && !w; i = b.indexOf("tkhd", i + 4)) {
    const end = i - 4 + b.readUInt32BE(i - 4);
    w = b.readUInt32BE(end - 8) >>> 16;
    h = b.readUInt32BE(end - 4) >>> 16;
  }
  assert.ok(w > 0 && w * 5 === h * 4, `${w} × ${h}`);
  const has = (f: string, text: string) => assert.ok(readFileSync(at(f), "utf8").includes(text), `${f}: ${text}`);
  has("native/linux/src/intro.h", `#define INTRO_W ${w}`);
  has("native/linux/src/intro.h", `#define INTRO_H ${h}`);
  has("native/windows/src/intro.cpp", `constexpr int W = ${w}, H = ${h};`);
  has("mac/ElectoralAbomination/Sources/ElectoralAbomination/IntroView.swift", ".aspectRatio(4 / 5,");
  has("native/android/app/src/main/kotlin/app/electoralabomination/Intro.kt", ".aspectRatio(4f / 5f)");
  has("src/intro.css", "aspect-ratio: 4 / 5;");
});
