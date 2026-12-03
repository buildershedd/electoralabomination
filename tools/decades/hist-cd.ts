// Historic congressional districts as premade plans for the 435-seat House of a decade:
// m/<ID>/r<n>-c<congress>.bin, n = the numbered districts (members elected at large are
// counted by the app from the seat table; see src/data/decades.ts).
// Source: Jeffrey B. Lewis, Brandon DeVine, Lincoln Pitcher and Kenneth C. Martis, "Digital
// Boundary Definitions of United States Congressional Districts, 1789-2012" (UCLA), GeoJSON at
//   https://github.com/JeffreyBLewis/congressional-district-boundaries
// Method as in tools/real-cd.ts: each unit is sampled at points inside its shape and shared
// out by the districts the points fall in.
// Usage: node --max-old-space-size=6000 --experimental-strip-types tools/decades/hist-cd.ts <GeoJson dir> <congress> [public]
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
// @ts-ignore -- ESM source without types
import { geoAlbersUsa } from "d3-geo";
import { ENTITIES } from "../../src/data/base.ts";
import { decodeGeo, decodeUnits, insidePolys, type Polygon } from "../../src/engine/geo.ts";
import { feature } from "../../src/engine/topojson.ts";
import { halton } from "../../src/engine/math.ts";
import { encodePlan, type PlanParts } from "../../src/engine/premade.ts";

const [dir, congressArg, pub = "public"] = process.argv.slice(2);
const congress = Number(congressArg);
const proj = geoAlbersUsa().scale(1300).translate([487.5, 305]);
const geo = decodeGeo(JSON.parse(readFileSync(join(pub, "geo.json"), "utf8")));

// districts per state for this congress, projected
const byState = new Map<string, { cd: string; rings: number[][][] }[]>();
const files = readdirSync(dir).filter((f) => f.endsWith(".geojson"));
for (const f of files) {
  const m = /^(.+)_(\d+)_to_(\d+)\.geojson$/.exec(f);
  if (!m || Number(m[2]) > congress || Number(m[3]) < congress) continue;
  const e = ENTITIES.find((x) => x.name.toLowerCase() === m[1].toLowerCase() && x.kind === "state");
  if (!e) continue;
  const fc = JSON.parse(readFileSync(join(dir, f), "utf8")) as { features: { properties: Record<string, number>; geometry: { type: string; coordinates: number[][][] | number[][][][] } | null }[] };
  for (const ft of fc.features) {
    const p = ft.properties;
    const d = Math.round(Number(p.district) || 0);
    if (d <= 0 || p.startcong > congress || p.endcong < congress || !ft.geometry) continue;
    const polys = (ft.geometry.type === "Polygon" ? [ft.geometry.coordinates] : ft.geometry.coordinates) as number[][][][];
    const rings = polys
      .flat()
      .map((ring) => ring.map((pt) => proj(pt as [number, number])).filter((pt: unknown): pt is [number, number] => !!pt))
      .filter((ring) => ring.length >= 3);
    const list = byState.get(e.fips!) ?? [];
    const have = list.find((x) => x.cd === String(d).padStart(2, "0"));
    if (have) have.rings.push(...rings);
    else list.push({ cd: String(d).padStart(2, "0"), rings });
    byState.set(e.fips!, list);
  }
}

/** Even-odd scanline fill of polygons into a grid. */
function rasterize(polys: { rings: number[][][]; v: number }[], x0: number, y0: number, h: number, W: number, H: number) {
  const g = new Uint16Array(W * H);
  for (const { rings, v } of polys) {
    const edges: number[][] = [];
    let ymin = Infinity;
    let ymax = -Infinity;
    for (const r of rings)
      for (let i = 0; i < r.length; i++) {
        const a = r[i];
        const b = r[(i + 1) % r.length];
        if (a[1] === b[1]) continue;
        edges.push([a[0], a[1], b[0], b[1]]);
        ymin = Math.min(ymin, a[1], b[1]);
        ymax = Math.max(ymax, a[1], b[1]);
      }
    // bucket edges by row
    const r0 = Math.max(0, Math.floor((ymin - y0) / h));
    const r1 = Math.min(H - 1, Math.ceil((ymax - y0) / h));
    const buckets: number[][] = Array.from({ length: r1 - r0 + 1 }, () => []);
    edges.forEach((e, ei) => {
      const a = Math.max(r0, Math.floor((Math.min(e[1], e[3]) - y0) / h));
      const b = Math.min(r1, Math.ceil((Math.max(e[1], e[3]) - y0) / h));
      for (let row = a; row <= b; row++) buckets[row - r0].push(ei);
    });
    const xs: number[] = [];
    for (let row = r0; row <= r1; row++) {
      const yc = y0 + (row + 0.5) * h;
      xs.length = 0;
      for (const ei of buckets[row - r0]) {
        const [ax, ay, bx, by] = edges[ei];
        if ((ay <= yc && by > yc) || (by <= yc && ay > yc)) xs.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const c0 = Math.max(0, Math.ceil((xs[k] - x0) / h - 0.5));
        const c1 = Math.min(W - 1, Math.floor((xs[k + 1] - x0) / h - 0.5));
        for (let c = c0; c <= c1; c++) g[row * W + c] = v;
      }
    }
  }
  return g;
}


const report: string[] = [];
for (const e of ENTITIES.filter((x) => x.kind === "state")) {
  const fips = e.fips!;
  const cds = (byState.get(fips) ?? []).sort((a, b) => a.cd.localeCompare(b.cd));
  const n = cds.length;
  if (n <= 1) {
    report.push(`${e.id} ${n ? "one district" : "no districts (at large)"}`);
    continue;
  }
  const pf = join(pub, "p", `${e.id}.json`);
  const units = decodeUnits(geo, fips, JSON.parse(readFileSync(pf, "utf8")));
  // raster of the state's districts
  let bx0 = Infinity;
  let by0 = Infinity;
  let bx1 = -Infinity;
  let by1 = -Infinity;
  for (const c of cds)
    for (const r of c.rings)
      for (const [x, y] of r) {
        bx0 = Math.min(bx0, x);
        by0 = Math.min(by0, y);
        bx1 = Math.max(bx1, x);
        by1 = Math.max(by1, y);
      }
  const pad = 1;
  bx0 -= pad;
  by0 -= pad;
  bx1 += pad;
  by1 += pad;
  const h = Math.max(0.015, Math.sqrt(((bx1 - bx0) * (by1 - by0)) / 4e7));
  const W = Math.ceil((bx1 - bx0) / h);
  const H = Math.ceil((by1 - by0) / h);
  const grid = rasterize(cds.map((c, i) => ({ rings: c.rings, v: i + 1 })), bx0, by0, h, W, H);
  const look = (x: number, y: number) => {
    const cx = Math.floor((x - bx0) / h);
    const cy = Math.floor((y - by0) / h);
    for (let rad = 0; rad <= 60; rad++) {
      // nearest filled cell in a growing square ring (coast and water edges)
      for (let dy = -rad; dy <= rad; dy++)
        for (let dx = -rad; dx <= rad; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          const xx = cx + dx;
          const yy = cy + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const v = grid[yy * W + xx];
          if (v) return v - 1;
        }
    }
    return -1;
  };
  // precinct shapes
  const gf = join(pub, "g", `${e.id}.json`);
  let shapes: Polygon[][] = [];
  if (existsSync(gf)) {
    const topo = JSON.parse(readFileSync(gf, "utf8"));
    const fc = feature(topo, topo.objects.p) as { features: { geometry: { type: string; coordinates: unknown } | null }[] };
    shapes = fc.features.map((f) => (!f.geometry ? [] : ((f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as Polygon[])));
  }
  const parts: PlanParts["parts"] = [];
  const dD = new Float64Array(n);
  const dR = new Float64Array(n);
  const dP = new Float64Array(n);
  let splitUnits = 0;
  for (let i = 0; i < units.n; i++) {
    const polys: Polygon[] = units.geom[i] >= 0 ? shapes[units.geom[i]] ?? [] : geo.counties[units.county[i]]?.polys ?? [];
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const poly of polys)
      for (const r of poly)
        for (const [x, y] of r) {
          x0 = Math.min(x0, x);
          y0 = Math.min(y0, y);
          x1 = Math.max(x1, x);
          y1 = Math.max(y1, y);
        }
    const counts = new Map<number, { c: number; x: number; y: number }>();
    const add = (x: number, y: number) => {
      const d = look(x, y);
      if (d < 0) return;
      const a = counts.get(d) ?? { c: 0, x: 0, y: 0 };
      a.c++;
      a.x += x;
      a.y += y;
      counts.set(d, a);
    };
    if (polys.length && isFinite(x0)) {
      const want = units.geom[i] >= 0 ? 40 : 400;
      let got = 0;
      for (let k = 0; got < want && k < want * 25; k++) {
        const x = x0 + (x1 - x0) * halton(k + 1, 2);
        const y = y0 + (y1 - y0) * halton(k + 1, 3);
        if (insidePolys(x, y, polys)) {
          add(x, y);
          got++;
        }
      }
    }
    if (!counts.size) add(units.x[i], units.y[i]);
    if (!counts.size) counts.set(0, { c: 1, x: units.x[i], y: units.y[i] });
    const tot = [...counts.values()].reduce((s, a) => s + a.c, 0);
    // drop slivers under 2% (shape mismatch at the edges), then renormalise
    let list = [...counts].filter(([, a]) => a.c / tot >= 0.02);
    if (!list.length) list = [...counts];
    const t2 = list.reduce((s, [, a]) => s + a.c, 0);
    const ps = list.map(([d, a]) => [d, a.c / t2, a.x / a.c, a.y / a.c] as [number, number, number, number]);
    if (ps.length === 1) ps[0] = [ps[0][0], 1, units.x[i], units.y[i]];
    else splitUnits++;
    parts.push(ps);
    for (const [d, s] of ps) {
      dD[d] += units.d[i] * s;
      dR[d] += units.r[i] * s;
      dP[d] += units.pop[i] * s;
    }
  }
  const ideal = dP.reduce((a, b) => a + b, 0) / n;
  const maxDev = Math.max(...Array.from(dP, (p) => Math.abs(p / ideal - 1)));
  mkdirSync(join(pub, "m", e.id), { recursive: true });
  writeFileSync(join(pub, "m", e.id, `r${n}-c${congress}.bin`), encodePlan({ n, parts, real: true, maxDev, maps: 1 }));
  const empty = Array.from(dP).filter((p) => p <= 0).length;
  report.push(`${e.id} ${n} districts; ${splitUnits} split units${empty ? `; ${empty} EMPTY` : ""}`);
}
console.log(`congress ${congress}\n` + report.join("\n"));
