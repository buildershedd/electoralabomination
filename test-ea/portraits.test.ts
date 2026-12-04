// Historic candidate portraits: a free photograph from around that election, or none.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { CANDIDATE_PORTRAITS, candidatePortrait } from "../src/data/portraits.ts";
import { PRES_TEMPLATES } from "../src/data/eras.ts";

test("every listed portrait is a file we actually have", () => {
  assert.ok(CANDIDATE_PORTRAITS.length >= 78);
  for (const p of CANDIDATE_PORTRAITS) assert.ok(existsSync(`public${p.src}`), p.src);
});

test("the same person at two elections can have two pictures", () => {
  assert.notEqual(candidatePortrait("Franklin D. Roosevelt", 1932), candidatePortrait("Franklin D. Roosevelt", 1940));
  assert.notEqual(candidatePortrait("Donald Trump", 2016), candidatePortrait("Donald Trump", 2024));
  assert.notEqual(candidatePortrait("Richard Nixon", 1952), candidatePortrait("Richard Nixon", 1968));
  assert.notEqual(candidatePortrait("Richard Nixon", 1960), candidatePortrait("Richard Nixon", 1968));
});

test("a renamed candidate gets no historic portrait", () => {
  assert.equal(candidatePortrait("Someone Else", 1960), undefined);
  assert.equal(candidatePortrait(""), undefined);
});

test("most of the historic tickets have a portrait", () => {
  let have = 0;
  let total = 0;
  for (const t of PRES_TEMPLATES) for (const tk of Object.values(t.tickets)) for (const c of [tk.pres, tk.vp]) {
    total++;
    if (candidatePortrait(c.name, t.year)) have++;
  }
  assert.ok(have >= 78, `${have} of ${total}`);
  assert.ok(candidatePortrait("John F. Kennedy", 1960));
  assert.ok(candidatePortrait("Herbert Hoover", 1932));
  assert.ok(candidatePortrait("Andre Marrou", 1992));
  assert.ok(candidatePortrait("Henning Blomen", 1968));
  assert.ok(candidatePortrait("Butch Ware", 2024));
});
