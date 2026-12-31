// How each of the app's precincts voted for president in 2008, 2012, 2016 and 2020, from Dave's Redistricting's
// 2020 voting districts (github.com/dra2020/vtd_data, CC BY-SA 4.0, not to be sold; 2008 Ansolabehere and
// Rodden and others, 2012 Ryne Rohla, 2016 the Voting and Election Science Team):
// public/pre/<year>/<ST>.json, in the form of precincts-2020.ts. A state's year is written only where
// its districts add up to the certified county results (h/<year>.json). 2020 comes first from
// precincts-2020.ts (The New York Times); this fills only the states and precincts that map lacks.
//   node --max-old-space-size=6000 --experimental-strip-types tools/results/precincts-past.ts <vtd_data clone> [ST …]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
// @ts-ignore -- ESM source without types
import { geoAlbersUsa } from "d3-geo";
import { ENTITIES } from "../../src/data/base.ts";
import { decodeGeo, decodeUnits, insidePolys, type Polygon } from "../../src/engine/geo.ts";
import { feature } from "../../src/engine/topojson.ts";
import { halton } from "../../src/engine/math.ts";

const [dir, ...only] = process.argv.slice(2);
const YEARS = [2008, 2012, 2016, 2020];
const proj = geoAlbersUsa().scale(1300).translate([487.5, 305]);
const geo = decodeGeo(JSON.parse(readFileSync("public/geo.json", "utf8")));
for (const y of YEARS) mkdirSync(`public/pre/${y}`, { recursive: true });
const county = Object.fromEntries(YEARS.map((y) => [y, JSON.parse(readFileSync(`public/h/${y}.json`, "utf8")) as Record<string, [number, number, number]>]));

interface Old { votes: (0 | [number, number, number])[]; polys: Polygon[]; x0: number; y0: number; x1: number; y1: number }
const box = (polys: Polygon[]) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const poly of polys) for (const ring of poly) for (const [x, y] of ring) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1 };
};

for (const e of ENTITIES.filter((x) => (x.kind === "state" || x.id === "DC") && (!only.length || only.includes(x.id)))) {
  const base = join(dir, "2020_VTD", e.id);
  const latest = (kind: string) => existsSync(base) ? readdirSync(base).filter((f) => f.startsWith(`${kind}_${e.id}.v`) && f.endsWith(".zip")).sort().pop() : undefined;
  const ez = latest("Election_Data"), gz = latest("Geojson");
  if (!ez || !gz) { console.log(`${e.id}: no files`); continue; }
  const unzip = (z: string, name: string) => execFileSync("unzip", ["-p", join(base, z), name], { encoding: "utf8", maxBuffer: 1 << 29 });
  // the votes by voting district: [Democratic, Republican, all] for each year it has
  const rows = unzip(ez, "*.csv").trim().split(/\r?\n/).map((l) => l.split(","));
  const col = (name: string) => rows[0].indexOf(name);
  const at = YEARS.map((y) => ["Dem", "Rep", "Total"].map((f) => col(`E_${String(y).slice(2)}_PRES_${f}`)));
  const votes = new Map(rows.slice(1).map((r) => [r[0], at.map(([d, rr, t]) => (d >= 0 && Number(r[t]) > 0 ? [Number(r[d]), Number(r[rr]), Number(r[t])] : 0) as 0 | [number, number, number])]));
  // does each year's file add up to the counties' certified votes? (mean gap in the two-party share, by votes)
  const good = YEARS.map((y, n) => {
    if (at[n][0] < 0) return false;
    const by = new Map<string, [number, number]>();
    for (const [id, v] of votes) {
      const x = v[n];
      if (!x) continue;
      const a = by.get(id.slice(0, 5)) ?? [0, 0];
      a[0] += x[0]; a[1] += x[1];
      by.set(id.slice(0, 5), a);
    }
    let off = 0, weight = 0, have = 0, all = 0;
    for (const [fips, h] of Object.entries(county[y])) {
      if (!fips.startsWith(e.fips!)) continue;
      all += h[2];
      const a = by.get(fips);
      if (!a || !(a[0] + a[1])) continue;
      have += h[2];
      off += Math.abs(a[0] / (a[0] + a[1]) - h[0] / (h[0] + h[1])) * h[2];
      weight += h[2];
    }
    // (Alaska has no counties, and Connecticut's history is kept by planning region: the whole state is checked)
    if (e.id === "AK" || e.id === "CT") {
      const sum = (rows: number[][]) => rows.reduce((a, v) => [a[0] + v[0], a[1] + v[1]], [0, 0]);
      const got = sum([...by.values()]), real = sum(Object.entries(county[y]).filter(([f]) => f.startsWith(e.fips!)).map(([, v]) => v));
      const gap = Math.abs(got[0] / (got[0] + got[1]) - real[0] / (real[0] + real[1]));
      console.log(`${e.id} ${y}: state off by ${(100 * gap).toFixed(2)} points${gap < 0.02 ? "" : " — left out"}`);
      return gap < 0.02;
    }
    const ok = weight > 0 && off / weight < 0.02 && have / all > 0.9;
    console.log(`${e.id} ${y}: counties off by ${((100 * off) / (weight || 1)).toFixed(2)} points, ${((100 * have) / (all || 1)).toFixed(0)}% covered${ok ? "" : " — left out"}`);
    return ok;
  });
  if (!good.some(Boolean)) continue;

  const shapesIn = JSON.parse(unzip(gz, "*.geojson")) as { features: { properties: { id: string }; geometry: { type: string; coordinates: unknown } | null }[] };
  const olds: Old[] = [];
  for (const ft of shapesIn.features) {
    const v = votes.get(ft.properties.id);
    if (!v || !ft.geometry) continue;
    const raw = (ft.geometry.type === "Polygon" ? [ft.geometry.coordinates] : ft.geometry.coordinates) as number[][][][];
    const polys = raw.map((poly) => poly.map((ring) => ring.map((p) => proj(p as [number, number])).filter(Boolean))) as unknown as Polygon[];
    const b = box(polys);
    if (isFinite(b.x0)) olds.push({ votes: v, polys, ...b });
  }
  // the voting districts by the grid cells their boxes touch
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
  const out = YEARS.map(() => new Array<0 | [number, number]>(units.n).fill(0));
  const found = YEARS.map(() => 0);
  for (let i = 0; i < units.n; i++) {
    const polys: Polygon[] = units.geom[i] >= 0 ? shapes[units.geom[i]] ?? [] : geo.counties[units.county[i]]?.polys ?? [];
    const b = box(polys);
    const hits: Old[] = [];
    const take = (x: number, y: number) => {
      const o = find(x, y);
      if (o) hits.push(o);
    };
    if (isFinite(b.x0)) {
      const want = units.geom[i] >= 0 ? 24 : 400;
      for (let k = 0, got = 0; got < want && k < want * 25; k++) {
        const x = b.x0 + (b.x1 - b.x0) * halton(k + 1, 2);
        const y = b.y0 + (b.y1 - b.y0) * halton(k + 1, 3);
        if (insidePolys(x, y, polys)) { take(x, y); got++; }
      }
    }
    if (!hits.length) take(units.x[i], units.y[i]);
    YEARS.forEach((_, n) => {
      if (!good[n]) return;
      let d = 0, r = 0, t = 0;
      for (const o of hits) {
        const v = o.votes[n];
        if (v) { d += v[0] / v[2]; r += v[1] / v[2]; t++; }
      }
      if (t) { out[n][i] = [Math.round((1e4 * d) / t), Math.round((1e4 * r) / t)]; found[n]++; }
    });
  }
  YEARS.forEach((y, n) => {
    if (!good[n]) return;
    const file = `public/pre/${y}/${e.id}.json`;
    if (y === 2020 && existsSync(file)) {
      const had = JSON.parse(readFileSync(file, "utf8")) as (0 | [number, number])[];
      const gaps = had.filter((v) => !v).length;
      // a map that is all but complete is left as The New York Times drew it
      if (gaps < had.length * 0.05) return console.log(`${e.id} ${y}: kept (${gaps} precincts without)`);
      const filled = had.map((v, i) => v || out[n][i]);
      writeFileSync(file, JSON.stringify(filled));
      return console.log(`${e.id} ${y}: filled ${gaps - filled.filter((v) => !v).length} of ${gaps} missing`);
    }
    writeFileSync(file, JSON.stringify(out[n]));
    console.log(`${e.id} ${y}: ${found[n]}/${units.n} precincts`);
  });
}
