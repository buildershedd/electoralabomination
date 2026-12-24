// The second half of build.py: each country's traced constituencies from map units into longitude and
// latitude, and each one's rings grouped into polygons (outside, then its holes) wound the way d3 wants.
// → public/w/seats-<country>.json: { <place>: { n, a: arcs, s: constituencies } }
//   a: each line, thousandths of a degree: x, y, then a step to each next point; the first n are lines
//      between two constituencies, the rest run out over the sea or along the place's border
//   s: each constituency's polygons, each a list of rings, each a list of arcs (~i: arc i backwards)
import { readFileSync, writeFileSync } from "node:fs";
import { geoArea } from "d3-geo";
import { toLonLat } from "../../src/ui/placeSpace.ts";

const dir = process.argv[2];
const Q = 1000;
for (const c of ["uk", "de", "jp", "kr"]) {
  const src = JSON.parse(readFileSync(`${dir}/${c}.json`, "utf8")) as Record<string, { inner: number; arcs: [number, number][][]; seats: number[][][] }>;
  const out: Record<string, { n: number; a: number[][]; s: number[][][][] }> = {};
  for (const [id, p] of Object.entries(src)) {
    const xf = toLonLat(id)!;
    const arcs = p.arcs.map((a) => a.map(([x, y]) => xf(x, y)!.map((v) => Math.round(v * Q)) as [number, number]).filter((q, i, l) => !i || i === l.length - 1 || q[0] !== l[i - 1][0] || q[1] !== l[i - 1][1]));
    const ring = (r: number[]) => {
      const pts: [number, number][] = [];
      for (const k of r) {
        const a = k < 0 ? arcs[~k].slice().reverse() : arcs[k];
        pts.push(...(pts.length ? a.slice(1) : a));
      }
      return pts;
    };
    const flat = (r: [number, number][]) => r.reduce((a, q, i) => a + (i ? r[i - 1][0] * q[1] - q[0] * r[i - 1][1] : 0), 0);
    const inside = ([x, y]: [number, number], r: [number, number][]) => {
      let on = false;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on;
      return on;
    };
    const seats = p.seats.map((rings) => {
      const all = rings.map((r) => ({ r, pts: ring(r) })).map((x) => ({ ...x, a: flat(x.pts) })).filter((x) => x.a !== 0);
      // the longest way round is outside; a hole is wound the other way
      const sign = Math.sign(all.reduce((m, x) => (Math.abs(x.a) > Math.abs(m) ? x.a : m), 0));
      const outer = all.filter((x) => Math.sign(x.a) === sign);
      const polys = outer.map((x) => [x]);
      for (const h of all.filter((x) => Math.sign(x.a) !== sign)) (polys.filter((q) => inside(h.pts[0], q[0].pts)).sort((q, w) => Math.abs(q[0].a) - Math.abs(w[0].a))[0] ?? polys[0]).push(h);
      return polys.map((q) => {
        const wrong = geoArea({ type: "Polygon", coordinates: [q[0].pts.map(([x, y]) => [x / Q, y / Q])] }) > 2 * Math.PI;
        return q.map(({ r }) => (wrong ? r.slice().reverse().map((k) => ~k) : r));
      });
    });
    if (seats.some((s) => !s.length)) throw new Error(`${id}: a constituency with no land`);
    out[id] = { n: p.inner, a: arcs.map((a) => a.flatMap(([x, y], i) => (i ? [x - a[i - 1][0], y - a[i - 1][1]] : [x, y]))), s: seats };
  }
  const json = JSON.stringify(out);
  writeFileSync(new URL(`../../public/w/seats-${c}.json`, import.meta.url), json);
  console.log(c, Object.keys(out).length, "places", Object.values(out).reduce((a, p) => a + p.s.length, 0), "constituencies", (json.length / 1024).toFixed(0), "KB");
}
