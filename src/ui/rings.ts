// Quick answers about shapes in longitude and latitude. d3's own (geoArea, geoBounds) work on the
// sphere point by point, which took a phone over a second for the world's 5,000 outlines each time a
// map was opened; the shapes here never run round a pole, so plain sums say the same.
import { geoArea } from "d3-geo";

/** Whether a ring is wound against d3's way (clockwise outside): d3 would fill the whole globe but it. */
export function wrongWay(ring: readonly number[][]): boolean {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const p = ring[j], q = ring[i];
    // a step across the date line, or a sliver of no area: d3's own answer
    if (Math.abs(p[0] - q[0]) > 180) return onSphere(ring);
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(a) < 1e-9 ? onSphere(ring) : a > 0;
}
const onSphere = (ring: readonly number[][]) => geoArea({ type: "Polygon", coordinates: [ring as number[][]] }) > 2 * Math.PI;

/** The box round some polygons: [[west, south], [east, north]], west greater than east when the
 *  narrowest box runs across the date line (as d3's geoBounds has it). */
export function boundsOf(polys: readonly (readonly number[][][])[]): [[number, number], [number, number]] {
  let y0 = Infinity, y1 = -Infinity;
  const spans: [number, number][] = [];
  for (const poly of polys) {
    const ring = poly[0];
    if (!ring?.length) continue;
    // (a ring that steps across the date line is followed past ±180)
    let a = Infinity, b = -Infinity, off = 0, last = ring[0][0];
    for (const [x, y] of ring) {
      if (x - last > 180) off -= 360;
      else if (last - x > 180) off += 360;
      last = x;
      const lx = x + off;
      if (lx < a) a = lx;
      if (lx > b) b = lx;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    if (b - a >= 360) spans.push([-180, 180]);
    else if (a < -180) spans.push([a + 360, 180], [-180, b]);
    else if (b > 180) spans.push([a, 180], [-180, b - 360]);
    else spans.push([a, b]);
  }
  if (!spans.length) return [[NaN, NaN], [NaN, NaN]];
  spans.sort((p, q) => p[0] - q[0]);
  const merged: [number, number][] = [[...spans[0]]];
  for (const s of spans) {
    const m = merged[merged.length - 1];
    if (s[0] <= m[1]) m[1] = Math.max(m[1], s[1]);
    else merged.push([...s]);
  }
  // the box is what's left of the circle without its widest gap
  let x0 = merged[0][0], x1 = merged[merged.length - 1][1];
  let gap = x0 + 360 - x1;
  for (let i = 1; i < merged.length; i++) {
    const g = merged[i][0] - merged[i - 1][1];
    if (g > gap) [gap, x0, x1] = [g, merged[i][0], merged[i - 1][1]];
  }
  return [[x0, y0], [x1, y1]];
}
