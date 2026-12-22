import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decodeGeo, decodeUnits } from "../src/engine/geo.ts";
import { buildPlan } from "../src/engine/redistrict.ts";
import { districtLines } from "../src/ui/districtLines.ts";

const read = (p: string) => JSON.parse(readFileSync(new URL(`../public/${p}`, import.meta.url), "utf8"));
const geo = decodeGeo(read("geo.json"));
const plan = (st: string, fips: string, n: number) => buildPlan(geo, decodeUnits(geo, fips, read(`p/${st}.json`)), n, 0, 0, `${st}${n}`, 1);
const near = (a: number, b: number) => Math.abs(a - b) < 0.02;

test("a state with one district has no district lines, whatever its counties", () => {
  assert.deepEqual(districtLines(geo, plan("IA", "19", 1)), []);
});

test("the lines between districts have a different district on each side", () => {
  const p = plan("IA", "19", 4);
  const lines = districtLines(geo, p);
  assert.ok(lines.length > 0);
  // the counties held whole, and which district has each
  const held = new Map<number, number>();
  for (let i = 0; i < p.county.length; i++) held.set(p.county[i], held.has(p.county[i]) && held.get(p.county[i]) !== p.district[i] ? -1 : p.district[i]);
  // every side of every county: which counties have it
  const sides = new Map<string, Set<number>>();
  const key = (a: readonly number[], b: readonly number[]) => [a, b].map((q) => `${q[0].toFixed(2)},${q[1].toFixed(2)}`).sort().join(" ");
  for (const c of held.keys())
    for (const poly of geo.counties[c].polys)
      for (const r of poly) for (let i = 0; i < r.length; i++) { const k = key(r[i], r[(i + 1) % r.length]); sides.set(k, (sides.get(k) ?? new Set()).add(c)); }
  const drawn = new Set<string>();
  for (const l of lines) for (let i = 0; i + 3 < l.length; i += 2) drawn.add(key([l[i], l[i + 1]], [l[i + 2], l[i + 3]]));
  let same = 0, apart = 0;
  for (const [k, cs] of sides) {
    const [a, b] = [...cs];
    if (b === undefined || held.get(a)! < 0 || held.get(b)! < 0) continue;
    const [p0, p1] = k.split(" ");
    if (p0 === p1) continue;
    if (held.get(a) === held.get(b)) { same++; assert.ok(!drawn.has(k), "a county line inside a district"); }
    else { apart++; assert.ok(drawn.has(k), "a district line left out"); }
  }
  assert.ok(same > 100 && apart > 10, `${same} and ${apart}`);
  assert.ok(lines.every((l) => l.length >= 4 && l.length % 2 === 0 && !(l.length === 4 && near(l[0], l[2]) && near(l[1], l[3]) && l[0] === l[2] && l[1] === l[3])));
});
