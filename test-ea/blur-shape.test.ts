// The part of the window KDE blurs behind (src/ui/blurShape.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { blurShape } from "../src/ui/blurShape.ts";

/** how many of the shape's rectangles hold each pixel */
function painted([w, h, ...r]: number[]): Uint8Array {
  const on = new Uint8Array(w * h);
  for (let i = 0; i < r.length; i += 4)
    for (let y = r[i + 1]; y < r[i + 1] + r[i + 3]; y++) for (let x = r[i]; x < r[i] + r[i + 2]; x++) on[y * w + x]++;
  return on;
}

test("without a rounded title bar the whole window is blurred behind", () => {
  assert.deepEqual(blurShape(800, 600, null), [800, 600, 0, 0, 800, 600]);
  assert.deepEqual(blurShape(800, 600, { left: 0, right: 800, top: 0, radii: [0, 0] }), [800, 600, 0, 0, 800, 600]);
});

test("rounded corners are left out, the scroll bar beside the title bar isn't", () => {
  const w = 100, h = 40, shape = blurShape(w, h, { left: 0, right: 83, top: 0, radii: [7, 7] }), on = painted(shape);
  assert.equal(shape.length % 4, 2);
  assert.ok(on.every((n) => n <= 1), "no pixel twice");
  const at = (x: number, y: number) => on[y * w + x];
  assert.equal(at(0, 0), 0);
  assert.equal(at(82, 0), 0);
  assert.equal(at(83, 0), 1);
  assert.equal(at(40, 0), 1);
  assert.equal(at(0, 7), 1);
  // about what a quarter circle leaves of its square, twice
  const missing = on.reduce((n, v) => n + (v ? 0 : 1), 0);
  assert.ok(Math.abs(missing - 2 * 49 * (1 - Math.PI / 4)) < 5, `${missing}`);
  for (let y = 0; y < 7; y++) for (let x = 0; x < 83; x++) assert.equal(at(x, y), at(82 - x, y));
});
