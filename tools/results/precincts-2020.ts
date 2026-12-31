// How each of the app's precincts voted in 2020, from The New York Times' 2020 precinct map:
// public/pre/2020/<ST>.json = [[Democratic, Republican share in 1/10000] | 0, …] in the units'
// order (p/<ST>.json). The app's precincts are 2024's, so each is sampled at points inside its
// shape and takes the 2020 precincts those points fall in; 0 where 2020 has nothing there.
//   node --max-old-space-size=6000 --experimental-strip-types tools/results/precincts-2020.ts <split folder> [ST …]
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { join } from "node:path";
// @ts-ignore -- ESM source without types
import { geoAlbersUsa } from "d3-geo";
import { ENTITIES } from "../../src/data/base.ts";
import { decodeGeo, decodeUnits, insidePolys, type Polygon } from "../../src/engine/geo.ts";
import { feature } from "../../src/engine/topojson.ts";
import { halton } from "../../src/engine/math.ts";

const [dir, ...only] = process.argv.slice(2);
const proj = geoAlbersUsa().scale(1300).translate([487.5, 305]);
const geo = decodeGeo(JSON.parse(readFileSync("public/geo.json", "utf8")));
mkdirSync("public/pre/2020", { recursive: true });

interface Old { d: number; r: number; t: number; polys: Polygon[]; x0: number; y0: number; x1: number; y1: number }
const box = (polys: Polygon[]) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const poly of polys) for (const ring of poly) for (const [x, y] of ring) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1 };
};

for (const e of ENTITIES.filter((x) => x.kind === "state" && (!only.length || only.includes(x.id)))) {
  const file = join(dir, `${e.fips}.jsonl`);
  if (!existsSync(file)) { console.log(`${e.id}: no 2020 precincts`); continue; }
  const olds: Old[] = [];
  for await (const line of createInterface({ input: createReadStream(file) })) {
    const [d, r, t, raw] = JSON.parse(line) as [number, number, number, number[][][][]];
    const polys = raw.map((poly) => poly.map((ring) => ring.map((p) => proj(p as [number, number])).filter(Boolean))) as unknown as Polygon[];
    const b = box(polys);
    if (isFinite(b.x0)) olds.push({ d, r, t, polys, ...b });
  }
  // the 2020 precincts by the grid cells their boxes touch
  const all = olds.reduce((a, o) => ({ x0: Math.min(a.x0, o.x0), y0: Math.min(a.y0, o.y0), x1: Math.max(a.x1, o.x1), y1: Math.max(a.y1, o.y1) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
  const G = 128;
  const w = (all.x1 - all.x0) / G || 1, h = (all.y1 - all.y0) / G || 1;
  const cell = (x: number, y: number) => Math.max(0, Math.min(G - 1, Math.floor((y - all.y0) / h))) * G + Math.max(0, Math.min(G - 1, Math.floor((x - all.x0) / w)));
  const grid: Old[][] = Array.from({ length: G * G }, () => []);
  for (const o of olds)
    for (let gy = Math.floor((o.y0 - all.y0) / h); gy <= Math.floor((o.y1 - all.y0) / h) && gy < G; gy++)
      for (let gx = Math.floor((o.x0 - all.x0) / w); gx <= Math.floor((o.x1 - all.x0) / w) && gx < G; gx++) grid[gy * G + gx].push(o);
  const find = (x: number, y: number) => grid[cell(x, y)].find((o) => x >= o.x0 && x <= o.x1 && y >= o.y0 && y <= o.y1 && insidePolys(x, y, o.polys));

  const units = decodeUnits(geo, e.fips!, JSON.parse(readFileSync(`public/p/${e.id}.json`, "utf8")));
  const gf = `public/g/${e.id}.json`;
  let shapes: Polygon[][] = [];
  if (existsSync(gf)) {
    const topo = JSON.parse(readFileSync(gf, "utf8"));
    const fc = feature(topo, topo.objects.p) as { features: { geometry: { type: string; coordinates: unknown } | null }[] };
    shapes = fc.features.map((f) => (!f.geometry ? [] : ((f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as Polygon[])));
  }
  let found = 0;
  const out: (0 | [number, number])[] = new Array(units.n);
  for (let i = 0; i < units.n; i++) {
    const polys: Polygon[] = units.geom[i] >= 0 ? shapes[units.geom[i]] ?? [] : geo.counties[units.county[i]]?.polys ?? [];
    const b = box(polys);
    let d = 0, r = 0, t = 0;
    const take = (x: number, y: number) => {
      const o = find(x, y);
      if (!o) return;
      d += o.d / o.t;
      r += o.r / o.t;
      t += 1;
    };
    if (isFinite(b.x0)) {
      const want = units.geom[i] >= 0 ? 24 : 400;
      for (let k = 0, got = 0; got < want && k < want * 25; k++) {
        const x = b.x0 + (b.x1 - b.x0) * halton(k + 1, 2);
        const y = b.y0 + (b.y1 - b.y0) * halton(k + 1, 3);
        if (insidePolys(x, y, polys)) { take(x, y); got++; }
      }
    }
    if (!t) take(units.x[i], units.y[i]);
    out[i] = t ? [Math.round((1e4 * d) / t), Math.round((1e4 * r) / t)] : 0;
    if (t) found++;
  }
  writeFileSync(`public/pre/2020/${e.id}.json`, JSON.stringify(out));
  console.log(`${e.id}: ${found}/${units.n} precincts from ${olds.length} of 2020`);
}
