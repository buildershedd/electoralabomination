// The real constituencies' outlines (public/w/seats-*.json, tools/gen-seats): one for every constituency of the
// tables the results use, in the same order, each with land where its own precincts are.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { geoContains } from "d3-geo";
import { toLonLat } from "../src/ui/placeSpace.ts";

const J = (f: string) => JSON.parse(readFileSync(new URL(`../public/w/${f}`, import.meta.url), "utf8"));
interface Place { n: number; a: number[][]; s: number[][][][] }
const landOf = (p: Place) => {
  const arcs = p.a.map((a) => {
    const out: [number, number][] = [];
    let x = 0, y = 0;
    for (let i = 0; i < a.length; i += 2) out.push([(x += a[i]) / 1000, (y += a[i + 1]) / 1000]);
    return out;
  });
  const ring = (r: number[]) => r.flatMap((k, i) => (k < 0 ? arcs[~k].slice().reverse() : arcs[k]).slice(i ? 1 : 0));
  return p.s.map((polys) => polys.map((q) => q.map(ring)));
};

test("every real constituency has its land, in the order the results have them", () => {
  const counts: Record<string, number> = { uk: 650, de: 299, ca: 343, fr: 558, au: 150, jp: 289, kr: 254 };
  for (const [c, total] of Object.entries(counts)) {
    const seats = J(`seats-${c}.json`) as Record<string, Place>;
    const table = J(`${c}wk.json`) as { assign: Record<string, number[]> };
    let sum = 0;
    for (const [id, p] of Object.entries(seats)) {
      const land = landOf(p);
      sum += land.length;
      land.forEach((polys, i) => {
        assert.ok(polys.length > 0, `${id} constituency ${i} has no land`);
        for (const poly of polys) for (const r of poly) {
          assert.ok(r.length >= 4, `${id} ${i}: a ring of ${r.length} points`);
          assert.deepEqual(r[0], r[r.length - 1], `${id} ${i}: a ring that doesn't close`);
        }
      });
      // (England's has Cornwall's six at the end)
      const own = new Set(table.assign[id]).size;
      assert.ok(id === "EN" ? land.length >= own : land.length === own, `${id}: ${land.length} for ${own}`);
    }
    assert.equal(sum, total, c);
  }
});

test("a constituency's precincts are inside its outline", () => {
  const p = (J("seats-uk.json") as Record<string, Place>).WL;
  const assign = (J("ukwk.json") as { assign: Record<string, number[]> }).assign.WL;
  const xd = JSON.parse(readFileSync(new URL("../public/xd/WL.json", import.meta.url), "utf8")) as { p: [string, number, string, number[][], number[]][] };
  const seats = landOf(p).map((coordinates) => ({ type: "MultiPolygon" as const, coordinates }));
  const order = new Map<number, number>();
  const at = assign.map((k) => order.get(k) ?? order.set(k, order.size).get(k)!);
  const xf = toLonLat("WL")!;
  let n = 0, ok = 0;
  xd.p.forEach((pr, i) => {
    if (i % 5) return;
    const r = pr[3][0];
    let x = 0, y = 0;
    for (let j = 0; j < r.length; j += 2) {
      x += r[j];
      y += r[j + 1];
    }
    const ll = xf((x / r.length) * 0.2, (y / r.length) * 0.2)!;
    n++;
    if (geoContains(seats[at[pr[4][0]]], ll)) ok++;
  });
  assert.ok(ok / n > 0.93, `${ok} of ${n}`);
});
