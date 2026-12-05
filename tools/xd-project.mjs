#!/usr/bin/env node
// Projects geoBoundaries admin divisions onto the Expanded map, for tools/prep-admin.py.
//
// The Expanded places in src/data/expandedMap.json were drawn with d3's geoAlbers (Canada, Cuba,
// Puerto Rico, beside the US map) or geoMercator (the inset boxes), each followed by a scale and
// offset. This fits that projection and transform for every place against its own outline in
// src/data/expandedGeo.json, so the divisions land exactly on the land they belong to.
// (The first version stretched longitude and latitude into each place's box, which bent and
// shifted everything.)
//
// Simplification is mapshaper's, done before projecting and topology-aware, so neighbouring
// divisions keep one shared border instead of two independently simplified ones.
//
// Usage: node tools/xd-project.mjs [gb folder, default /tmp/gb]
//   needs d3-geo (in node_modules) and the mapshaper command (npx mapshaper, or MAPSHAPER=path)
//   reads <gb>/<ISO>-<ADM>.geojson, writes <gb>/proj/<ISO>-<ADM>.json:
//   [{ name, place, cen: [lon, lat], polys: [[[x, y], …], …] }] in map units.
import * as d3 from "d3-geo";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const GB = process.argv[2] ?? "/tmp/gb";
const MAPSHAPER = process.env.MAPSHAPER ?? "mapshaper";
const geo = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/expandedGeo.json"), "utf8"));
const map = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/expandedMap.json"), "utf8"));

// source files → the places they cover, and how finely to keep them (metres between kept points,
// about a tenth of a map unit at that place's scale)
const GROUPS = [
  { files: ["CAN-ADM2", "CAN-ADM3"], places: ["AB", "BC", "MB", "NB", "NL", "NS", "ON", "PE", "QC", "SK", "NT"], interval: 500 },
  { files: ["JPN-ADM1", "JPN-ADM2"], places: ["JP"], interval: 700 },
  { files: ["KOR-ADM1", "KOR-ADM2"], places: ["KR"], interval: 500 },
  { files: ["PRK-ADM1", "PRK-ADM2"], places: ["KP"], interval: 700 },
  { files: ["PHL-ADM1", "PHL-ADM2"], places: ["PH"], interval: 700 },
  { files: ["CUB-ADM1", "CUB-ADM2"], places: ["CU"], interval: 400 },
  { files: ["VEN-ADM1", "VEN-ADM2"], places: ["VE"], interval: 800 },
  { files: ["GRL-ADM1"], places: ["GL"], interval: 2000 },
  { files: ["GUM-ADM2", "MNP-ADM2"], places: ["GU"], interval: 120 },
  { files: ["PRI-ADM2", "PRI-ADM3"], places: ["PR"], interval: 150 },
];

// ── fitting each place's projection ─────────────────────────────────────────────
const xyRings = Object.fromEntries(map.places.map((p) => [p.id, p.rings.map((r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i] / 10, r[i + 1] / 10]); return o; })]));
const feature = Object.fromEntries(geo.features.map((f) => [f.properties.abbr, f]));
const ringsOf = (f) => (f.geometry.type === "MultiPolygon" ? f.geometry.coordinates.flat() : f.geometry.coordinates);

function solve3(M, b) {
  const a = M.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let j = i + 1; j < 3; j++) if (Math.abs(a[j][i]) > Math.abs(a[p][i])) p = j;
    [a[i], a[p]] = [a[p], a[i]];
    for (let j = 0; j < 3; j++) if (j !== i) { const f = a[j][i] / a[i][i]; for (let k = i; k < 4; k++) a[j][k] -= f * a[i][k]; }
  }
  return a.map((r, i) => r[3] / r[i]);
}
/** least-squares affine taking points P to X */
function affine(P, X) {
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], bx = [0, 0, 0], by = [0, 0, 0];
  for (let i = 0; i < P.length; i++) {
    const v = [P[i][0], P[i][1], 1];
    for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) A[a][b] += v[a] * v[b]; bx[a] += v[a] * X[i][0]; by[a] += v[a] * X[i][1]; }
  }
  return [solve3(A, bx), solve3(A, by)];
}
const apply = (T, p) => [T[0][0] * p[0] + T[0][1] * p[1] + T[0][2], T[1][0] * p[0] + T[1][1] * p[1] + T[1][2]];
const PROJECTIONS = { albers: () => d3.geoAlbers(), mercator: () => d3.geoMercator() };

/** iterative closest point: the affine that lays the projected outline onto the drawn one */
function fitPlace(pid, projName, seed) {
  const pr = PROJECTIONS[projName]();
  const geoRings = ringsOf(feature[pid]).map((r) => r.map((p) => pr(p)));
  const drawn = xyRings[pid];
  const paired = geoRings.length === drawn.length;
  const allGeo = geoRings.flat();
  let T = seed;
  if (!T) {
    // start from the bounding boxes
    const bb = (pts) => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
    const a = bb(allGeo), b = bb(drawn.flat());
    const sx = (b[2] - b[0]) / (a[2] - a[0] || 1), sy = (b[3] - b[1]) / (a[3] - a[1] || 1);
    T = [[sx, 0, b[0] - a[0] * sx], [0, sy, b[1] - a[1] * sy]];
  }
  let rms = Infinity;
  for (let it = 0; it < 20; it++) {
    const P = [], X = [];
    let e = 0;
    drawn.forEach((ring, k) => {
      const cand = paired ? geoRings[k] : allGeo;
      const Q = cand.map((p) => apply(T, p));
      for (const x of ring) {
        let bi = 0, bd = Infinity;
        for (let i = 0; i < Q.length; i++) { const d = (Q[i][0] - x[0]) ** 2 + (Q[i][1] - x[1]) ** 2; if (d < bd) { bd = d; bi = i; } }
        P.push(cand[bi]); X.push(x); e += bd;
      }
    });
    T = affine(P, X);
    rms = Math.sqrt(e / X.length);
  }
  return { proj: projName, T, rms };
}

const fits = {};
for (const pid of Object.keys(feature)) {
  let best = null;
  for (const name of Object.keys(PROJECTIONS)) {
    const f = fitPlace(pid, name);
    if (!best || f.rms < best.rms) best = f;
  }
  fits[pid] = best;
}
// places whose outline has too few points to fit alone take a neighbour's transform, refined
const sibling = { AB: "ON", MB: "ON", SK: "ON", JP: "KP", KR: "KP" };
for (const [pid, from] of Object.entries(sibling)) {
  const f = fitPlace(pid, fits[from].proj, fits[from].T);
  if (f.rms < fits[pid].rms) fits[pid] = f;
}
for (const [pid, f] of Object.entries(fits)) console.log(`fit ${pid.padEnd(3)} ${f.proj.padEnd(9)} rms ${f.rms.toFixed(3)} map units`);
fs.mkdirSync(path.join(GB, "proj"), { recursive: true });
fs.writeFileSync(path.join(GB, "proj", "fits.json"), JSON.stringify(fits));

// ── simplify, assign, project ───────────────────────────────────────────────────
// Plain longitude/latitude geometry here: d3's spherical tests depend on ring winding, which
// differs between geoBoundaries, mapshaper and expandedGeo.json, and none of these places
// crosses the antimeridian.
const ringArea = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return a / 2; };
function ringCentre(r) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const f = r[j][0] * r[i][1] - r[i][0] * r[j][1];
    a += f; cx += (r[j][0] + r[i][0]) * f; cy += (r[j][1] + r[i][1]) * f;
  }
  if (Math.abs(a) < 1e-12) return [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
  return [cx / (3 * a), cy / (3 * a)];
}
/** the centre of a feature's largest outer ring */
function centreOf(polys) {
  let best = polys[0][0], ba = -1;
  for (const p of polys) { const a = Math.abs(ringArea(p[0])); if (a > ba) { ba = a; best = p[0]; } }
  return ringCentre(best);
}
function inside([x, y], rings) {
  let c = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function place(lonlat, ids) {
  for (const pid of ids) if (inside(lonlat, ringsOf(feature[pid]))) return pid;
  // offshore: the place whose outline comes nearest
  let best = ids[0], bd = Infinity;
  for (const pid of ids) for (const r of ringsOf(feature[pid])) for (const q of r) {
    const d = (q[0] - lonlat[0]) ** 2 * Math.cos((lonlat[1] * Math.PI) / 180) ** 2 + (q[1] - lonlat[1]) ** 2;
    if (d < bd) { bd = d; best = pid; }
  }
  return best;
}
const projectors = Object.fromEntries(Object.entries(fits).map(([pid, f]) => {
  const pr = PROJECTIONS[f.proj]();
  return [pid, (p) => { const q = apply(f.T, pr(p)); return [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100]; }];
}));

for (const g of GROUPS) {
  for (const name of g.files) {
    const src = path.join(GB, `${name}.geojson`);
    if (!fs.existsSync(src)) { console.log(`skip ${name} (missing)`); continue; }
    const tmp = path.join(GB, "proj", `${name}.simple.geojson`);
    execFileSync(MAPSHAPER, ["-i", src, "snap", "-clean", "-simplify", `interval=${g.interval}`, "keep-shapes", "-o", tmp, "format=geojson", "precision=0.000001"], { stdio: "inherit" });
    const fc = JSON.parse(fs.readFileSync(tmp, "utf8"));
    const out = [];
    for (const f of fc.features) {
      if (!f.geometry) continue;
      const polys = f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [f.geometry.coordinates];
      // assigned by its largest polygon's centre, so an outlying islet doesn't move a division
      const cen = centreOf(polys);
      const pid = place(cen, g.places);
      const P = projectors[pid];
      out.push({ name: f.properties.shapeName ?? "", place: pid, cen, polys: polys.map((poly) => poly.map((ring) => ring.map(P))) });
    }
    fs.writeFileSync(path.join(GB, "proj", `${name}.json`), JSON.stringify(out));
    console.log(`${name}: ${out.length} divisions`);
  }
}
