#!/usr/bin/env node
// Mexico's 32 states, plus the Dominican Republic, Haiti, Jamaica and the Bahamas,
// on the Expanded map. Outlines use the same unclipped Albers as the US map
// (scale 1300, translate [487.5, 305]), so new land sits on Cuba and south Texas
// instead of rescaling the country. Counties and precincts are geoBoundaries
// gbOpen: Mexico municipios are both (there is no ADM3); the island countries
// use their first admin level as counties and the next as precincts.
//
// Inputs (not in git): /tmp/gb/raw/*.{map,admin,outline}.geojson from mapshaper.
// Run from the repo root: node tools/gen-mxcarib.mjs
import * as d3 from "d3-geo";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const RAW = process.argv[2] ?? "/tmp/gb/raw";
const proj = d3.geoAlbers().scale(1300).translate([487.5, 305]);

const ISO = {
  "MX-AGU": "AG", "MX-BCN": "BJ", "MX-BCS": "BS", "MX-CAM": "CP", "MX-CHP": "CS", "MX-CHH": "CH",
  "MX-COA": "CF", "MX-COL": "CL", "MX-DUR": "DG", "MX-GUA": "GT", "MX-GRO": "GR", "MX-HID": "HG",
  "MX-JAL": "JA", "MX-MIC": "MC", "MX-MOR": "ML", "MX-NAY": "NA", "MX-NLE": "NX", "MX-OAX": "OA",
  "MX-PUE": "PU", "MX-QUE": "QT", "MX-ROO": "QR", "MX-SLP": "SP", "MX-SIN": "SI", "MX-SON": "SO",
  "MX-TAB": "TB", "MX-TAM": "TM", "MX-TLA": "TL", "MX-VER": "VZ", "MX-YUC": "YU", "MX-ZAC": "ZA",
};
const EN = {
  AG: "Aguascalientes", BJ: "Baja California", BS: "Baja California Sur", CP: "Campeche", CS: "Chiapas",
  CH: "Chihuahua", CX: "Mexico City", CF: "Coahuila", CL: "Colima", DG: "Durango", GT: "Guanajuato",
  GR: "Guerrero", HG: "Hidalgo", JA: "Jalisco", MX: "State of Mexico", MC: "Michoacan", ML: "Morelos",
  NA: "Nayarit", NX: "Nuevo Leon", OA: "Oaxaca", PU: "Puebla", QT: "Queretaro", QR: "Quintana Roo",
  SP: "San Luis Potosi", SI: "Sinaloa", SO: "Sonora", TB: "Tabasco", TM: "Tamaulipas", TL: "Tlaxcala",
  VZ: "Veracruz", YU: "Yucatan", ZA: "Zacatecas", DR: "Dominican Republic", HT: "Haiti", JM: "Jamaica",
  BH: "The Bahamas",
};
const POP = {
  AG: 1425607, BJ: 3769020, BS: 798447, CP: 928363, CS: 5543828, CH: 3741869, CX: 9209944, CF: 3146771,
  CL: 731391, DG: 1832650, GT: 6166934, GR: 3540685, HG: 3082841, JA: 8348151, MX: 16992418, MC: 4748846,
  ML: 1971520, NA: 1235456, NX: 5784442, OA: 4132148, PU: 6583278, QT: 2368467, QR: 1857985, SP: 2822255,
  SI: 3026943, SO: 2944840, TB: 2402672, TM: 3527735, TL: 1342977, VZ: 8062579, YU: 2320898, ZA: 1622138,
  DR: 10771504, HT: 11402528, JM: 2825544, BH: 398165,
};
// Modelled two-party Democratic shares for this game's US parties. Not a Mexican,
// Dominican, Haitian, Jamaican or Bahamian election result.
const LEAN = {
  AG: 0.44, BJ: 0.55, BS: 0.52, CP: 0.55, CS: 0.64, CH: 0.42, CX: 0.72, CF: 0.44, CL: 0.52, DG: 0.43,
  GT: 0.38, GR: 0.62, HG: 0.57, JA: 0.42, MX: 0.62, MC: 0.54, ML: 0.60, NA: 0.50, NX: 0.40, OA: 0.63,
  PU: 0.55, QT: 0.40, QR: 0.52, SP: 0.46, SI: 0.48, SO: 0.46, TB: 0.66, TM: 0.45, TL: 0.56, VZ: 0.58,
  YU: 0.48, ZA: 0.48, DR: 0.58, HT: 0.55, JM: 0.52, BH: 0.45,
};
const DEMO = {
  AG: [80, 24, 72, 9], BJ: [92, 22, 72, 8], BS: [86, 22, 74, 8], CP: [75, 20, 78, 9], CS: [49, 14, 85, 7],
  CH: [86, 22, 70, 9], CX: [99, 35, 78, 12], CF: [90, 24, 68, 9], CL: [90, 22, 74, 9], DG: [71, 20, 72, 9],
  GT: [70, 20, 72, 9], GR: [58, 16, 82, 9], HG: [52, 16, 74, 9], JA: [88, 24, 74, 10], MX: [87, 22, 76, 8],
  MC: [70, 18, 76, 10], ML: [84, 22, 76, 10], NA: [69, 18, 74, 9], NX: [95, 32, 68, 9], OA: [47, 14, 86, 10],
  PU: [72, 20, 76, 9], QT: [80, 26, 70, 8], QR: [88, 22, 78, 7], SP: [64, 20, 72, 10], SI: [73, 20, 74, 9],
  SO: [86, 22, 70, 9], TB: [57, 18, 78, 8], TM: [88, 22, 70, 9], TL: [80, 18, 74, 9], VZ: [61, 18, 76, 10],
  YU: [84, 22, 78, 10], ZA: [59, 18, 72, 9], DR: [82, 22, 85, 9], HT: [58, 10, 95, 6], JM: [56, 12, 92, 10],
  BH: [83, 18, 85, 9],
};
const GRID = [
  ["BJ", "SO", "CH", "CF", "NX", "TM", "BS", "SI", "DG", "ZA"],
  ["NA", "AG", "JA", "CL", "MC", "SP", "GT", "QT", "HG", "MX"],
  ["CX", "ML", "TL", "PU", "VZ", "GR", "OA", "TB", "CS", "CP"],
  ["YU", "QR", "DR", "HT", "JM", "BH"],
];
const CELL = Object.fromEntries(GRID.flatMap((row, i) => row.map((id, col) => [id, [col, 10 + i]])));
const MX_IDS = Object.values(ISO).concat(["CX", "MX"]);
const CARIB = ["DR", "HT", "JM", "BH"];
const ALL = [...MX_IDS, ...CARIB];

function readFc(name) {
  const d = JSON.parse(fs.readFileSync(path.join(RAW, name), "utf8"));
  if (d.type === "FeatureCollection") return d.features.filter((f) => f.geometry);
  if (d.type === "Feature") return [d];
  // mapshaper -dissolve writes a GeometryCollection of one MultiPolygon
  if (d.type === "GeometryCollection") {
    return (d.geometries ?? []).filter(Boolean).map((geometry) => ({ type: "Feature", properties: {}, geometry }));
  }
  throw new Error(`${name}: ${d.type}`);
}
function polysOf(geom) {
  if (geom.type === "Polygon") return [geom.coordinates];
  if (geom.type === "MultiPolygon") return geom.coordinates;
  return [];
}
function quantPoly(poly) {
  const rings = [];
  for (const ring of poly) {
    const q = [];
    let px = null;
    let py = null;
    for (const ll of ring) {
      const p = proj(ll);
      if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
      const x = Math.round(p[0] * 10);
      const y = Math.round(p[1] * 10);
      if (x === px && y === py) continue;
      q.push(x, y);
      px = x;
      py = y;
    }
    if (q.length >= 4 && q[0] === q[q.length - 2] && q[1] === q[q.length - 1]) q.length -= 2;
    if (q.length >= 6) rings.push(q);
  }
  return rings;
}
function shoelace(flat) {
  let a = 0;
  const n = flat.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    a += flat[j * 2] * flat[i * 2 + 1] - flat[i * 2] * flat[j * 2 + 1];
  }
  return Math.abs(a) / 200; // tenths → map units, /2
}
function areaOf(groups) {
  let a = 0;
  for (const rings of groups) rings.forEach((flat, i) => { a += (i === 0 ? 1 : -1) * shoelace(flat); });
  return Math.max(a, 1e-4);
}
function centroid(groups) {
  let best = groups[0]?.[0];
  let ba = -1;
  for (const rings of groups) {
    const a = shoelace(rings[0] ?? []);
    if (a > ba) { ba = a; best = rings[0]; }
  }
  if (!best) return [0, 0];
  const n = best.length / 2;
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xj = best[j * 2] / 10, yj = best[j * 2 + 1] / 10, xi = best[i * 2] / 10, yi = best[i * 2 + 1] / 10;
    const f = xj * yi - xi * yj;
    a += f; cx += (xj + xi) * f; cy += (yj + yi) * f;
  }
  if (Math.abs(a) < 1e-9) {
    let sx = 0, sy = 0;
    for (let i = 0; i < n; i++) { sx += best[i * 2]; sy += best[i * 2 + 1]; }
    return [sx / n / 10, sy / n / 10];
  }
  return [cx / (3 * a), cy / (3 * a)];
}
function lonlatCentre(polys) {
  let best = polys[0][0], ba = -1;
  for (const p of polys) {
    let a = 0;
    const r = p[0];
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
    a = Math.abs(a);
    if (a > ba) { ba = a; best = r; }
  }
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = best.length - 1; i < best.length; j = i++) {
    const f = best[j][0] * best[i][1] - best[i][0] * best[j][1];
    a += f; cx += (best[j][0] + best[i][0]) * f; cy += (best[j][1] + best[i][1]) * f;
  }
  if (Math.abs(a) < 1e-12) {
    return [best.reduce((s, p) => s + p[0], 0) / best.length, best.reduce((s, p) => s + p[1], 0) / best.length];
  }
  return [cx / (3 * a), cy / (3 * a)];
}
function pip(x, y, rings) {
  let c = false;
  for (const r of rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const xi = r[i][0], yi = r[i][1], xj = r[j][0], yj = r[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
  }
  return c;
}
function projectFeat(f) {
  const polys = polysOf(f.geometry);
  const groups = [];
  for (const poly of polys) {
    const rings = quantPoly(poly);
    if (rings.length) groups.push(rings);
  }
  return { groups, polys, props: f.properties ?? {} };
}
function flatRings(groups) {
  const out = [];
  for (const g of groups) for (const r of g) out.push(r);
  return out;
}
function weightedMedian(values, weights) {
  const order = values.map((v, i) => [v, weights[i]]).filter(([, w]) => w > 0).sort((a, b) => a[0] - b[0]);
  const tot = order.reduce((s, [, w]) => s + w, 0);
  let acc = 0;
  for (const [v, w] of order) { acc += w; if (acc >= tot / 2) return v; }
  return order.length ? order[order.length - 1][0] : 0;
}
function classify(pops, areas) {
  const dens = pops.map((p, i) => p / Math.max(areas[i], 1e-9));
  const low0 = weightedMedian(dens, areas);
  const high = weightedMedian(dens, pops);
  if (high <= 0) return dens.map(() => "r");
  const low = low0 <= 0 ? high : low0;
  let urban, sub;
  if (high / low < 3.5) { urban = 0.8 * high; sub = 0.35 * high; }
  else {
    urban = 0.5 * high;
    sub = Math.max(low * 4, Math.sqrt(low * high));
    if (sub > 0.8 * urban) sub = 0.45 * urban;
  }
  return dens.map((d) => (d >= urban ? "u" : d >= sub ? "s" : "r"));
}
function shareInts(total, weights) {
  const s = weights.reduce((a, b) => a + b, 0) || 1;
  const raw = weights.map((w) => (total * w) / s);
  const base = raw.map((x) => Math.floor(x));
  let left = total - base.reduce((a, b) => a + b, 0);
  const order = raw.map((x, i) => [x - base[i], i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; k < left; k++) base[order[k % order.length][1]]++;
  return base;
}
function adjacency(ringsList) {
  const cell = 12;
  const grid = new Map();
  ringsList.forEach((rings, i) => {
    const seen = new Set();
    for (const ring of rings) for (let k = 0; k < ring.length; k += 2) {
      const h = `${Math.round(ring[k] / cell)},${Math.round(ring[k + 1] / cell)}`;
      if (seen.has(h)) continue;
      seen.add(h);
      const arr = grid.get(h);
      if (arr) arr.push(i); else grid.set(h, [i]);
    }
  });
  const nb = ringsList.map(() => new Set());
  for (const arr of grid.values()) {
    const u = [...new Set(arr)];
    for (let a = 0; a < u.length; a++) for (let b = a + 1; b < u.length; b++) {
      nb[u[a]].add(u[b]); nb[u[b]].add(u[a]);
    }
  }
  return nb.map((set, i) => {
    const later = [...set].filter((j) => j > i).sort((a, b) => a - b);
    const deltas = [];
    let prev = i;
    for (const j of later) { deltas.push(j - prev); prev = j; }
    return deltas;
  });
}
function geoFeature(id, group, feat) {
  const round = (n) => Math.round(n * 1000) / 1000;
  const polys = polysOf(feat.geometry).map((poly) => poly.map((ring) => ring.map(([x, y]) => [round(x), round(y)])));
  const geometry = polys.length === 1
    ? { type: "Polygon", coordinates: polys[0] }
    : { type: "MultiPolygon", coordinates: polys };
  return { type: "Feature", properties: { abbr: id, group }, geometry };
}
function stateIdOf(feat) {
  const iso = feat.properties.shapeISO;
  const name = feat.properties.shapeName;
  if (iso === "MX-MEX") return name === "Distrito Federal" ? "CX" : "MX";
  const id = ISO[iso];
  if (!id) throw new Error(`unknown state ${iso} ${name}`);
  return id;
}
function indexParents(feats) {
  return feats.map((f) => {
    const pr = projectFeat(f);
    const outers = polysOf(f.geometry).map((p) => p[0]);
    let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
    for (const r of outers) for (const [x, y] of r) {
      if (x < minx) minx = x; if (y < miny) miny = y; if (x > maxx) maxx = x; if (y > maxy) maxy = y;
    }
    return { name: f.properties.shapeName, pr, outers, bbox: [minx, miny, maxx, maxy] };
  });
}
function assignTo(parents, lon, lat) {
  for (const s of parents) {
    const [x0, y0, x1, y1] = s.bbox;
    if (lon < x0 - 0.4 || lon > x1 + 0.4 || lat < y0 - 0.4 || lat > y1 + 0.4) continue;
    if (pip(lon, lat, s.outers)) return s;
  }
  let best = parents[0], bd = Infinity;
  for (const s of parents) {
    const [x0, y0, x1, y1] = s.bbox;
    const dx = Math.max(x0 - lon, 0, lon - x1);
    const dy = Math.max(y0 - lat, 0, lat - y1);
    const box = dx * dx + dy * dy;
    if (box > bd) continue;
    for (const r of s.outers) for (let i = 0; i < r.length; i += 3) {
      const d = (r[i][0] - lon) ** 2 + (r[i][1] - lat) ** 2;
      if (d < bd) { bd = d; best = s; }
    }
  }
  return best;
}

// projection must still land Havana on the Cuba that is already drawn
{
  const map = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/expandedMap.json"), "utf8"));
  if (map.places.some((p) => p.id === "AG")) {
    console.log("already generated (AG is on the map); nothing to do");
    process.exit(0);
  }
  const cu = map.places.find((p) => p.id === "CU");
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of cu.rings) for (let i = 0; i < r.length; i += 2) {
    x0 = Math.min(x0, r[i] / 10); y0 = Math.min(y0, r[i + 1] / 10);
    x1 = Math.max(x1, r[i] / 10); y1 = Math.max(y1, r[i + 1] / 10);
  }
  const h = proj([-82.37, 23.14]);
  if (h[0] < x0 - 30 || h[0] > x1 + 30 || h[1] < y0 - 30 || h[1] > y1 + 30) {
    throw new Error(`Havana ${h} is outside Cuba's box [${x0},${y0},${x1},${y1}]`);
  }
  console.log(`Havana ${h.map((n) => n.toFixed(1))} inside Cuba [${x0.toFixed(0)}…${x1.toFixed(0)}, ${y0.toFixed(0)}…${y1.toFixed(0)}]`);
}

function mustHave(file, needle, label) {
  const s = fs.readFileSync(path.join(ROOT, file), "utf8");
  if (!s.includes(needle)) throw new Error(`anchor missing (${label}) in ${file}`);
}
mustHave("src/data/base.ts", `{"id":"GL","name":"Greenland","kind":"expanded","fips":null,"pop":56081,"col":0,"row":9,"pos":[0.5,1.5,1],"imp":[2,2,2.5],"r2024":null,"lean":0.324}];`, "GL entity");
mustHave("src/data/expandedEntities.ts", "  GL: [ 0.5,  1.5,  1.0], PH: [ 0.5, -1.5, -0.5], KP: [-2.0,  2.5,  2.0],\n};", "positions");
mustHave("src/data/expandedEntities.ts", "  GL: [2.0, 2.0, 2.5], PH: [2.0, -1.0, -0.5], KP: [-1.5, 2.5, 2.5],\n};", "importances");
mustHave("src/data/expandedEntities.ts", "  KP:  25778816,  // North Korea\n};", "populations");
mustHave("src/data/expandedEntities.ts", "  KP: { urban: 62, college: 20, nonWhite:  2, senior: 10 },\n};", "demographics");
mustHave("src/data/expandedEntities.ts", `  { abbr: "GL", name: "Greenland",                     districts: 0, col: 0, row: 9, pvi: -3,  expandedOnly: true },\n];`, "states");
mustHave("src/data/expandedDecades.ts", "  GL: row(17000, 18900, 23600, 33100, 55600, 56500, 56081, 56000),\n};", "decade pop");
mustHave("src/data/expandedDecades.ts", `    case "CU":\n    case "VE":\n      return "independent";\n  }`, "statusOf");
mustHave("tty/src/tui.c", "char cell[12][14][32];", "tui grid");

const stateFeats = readFc("MEX-ADM1.map.geojson");
const byState = new Map();
for (const f of stateFeats) byState.set(stateIdOf(f), f);
if (byState.size !== 32) throw new Error(`expected 32 states, got ${byState.size}`);

const muniParents = indexParents(stateFeats.map((f) => ({ ...f, properties: { ...f.properties, shapeName: stateIdOf(f) } })));
// reindex parents by id stored in shapeName
const stateParents = muniParents;

const munis = readFc("MEX-ADM2.admin.geojson");
const muniBy = new Map(ALL.map((id) => [id, []]));
let missed = 0;
for (const f of munis) {
  const pr = projectFeat(f);
  if (!pr.groups.length) continue;
  const [lon, lat] = lonlatCentre(pr.polys);
  const parent = assignTo(stateParents, lon, lat);
  const id = parent.name;
  if (!MX_IDS.includes(id)) missed++;
  muniBy.get(id).push({ name: f.properties.shapeName || "Unnamed", pr });
}
console.log(`municipios assigned, unmatched bucket ${missed}`);

function division(name, pr) {
  return { name, groups: pr.groups, rings: flatRings(pr.groups), area: areaOf(pr.groups), cen: centroid(pr.groups) };
}

function writePlace(id, counties, precincts) {
  // counties: {name, rings}[]  precincts: {name, county, rings, area, cen}[]
  if (!counties.length || !precincts.length) throw new Error(`${id} has no divisions`);
  const areas = precincts.map((p) => p.area);
  const pops = shareInts(POP[id], areas);
  const lean = LEAN[id];
  const kinds = classify(pops, areas);
  const adj = adjacency(precincts.map((p) => p.rings));
  const u = precincts.map((p, i) => {
    const ballots = Math.max(1, Math.round(pops[i] * 0.55));
    const d = Math.round(ballots * lean);
    const r = ballots - d;
    return [
      Math.round(p.cen[0] * 10 * 10) / 10,
      Math.round(p.cen[1] * 10 * 10) / 10,
      Math.round(p.area * 100 * 100) / 100,
      pops[i], d, r, ballots, p.county, -1,
    ];
  });
  const xd = {
    c: counties.map((c) => [c.name, c.rings]),
    p: precincts.map((p, i) => [p.name, p.county, kinds[i], p.rings, [i]]),
  };
  const pj = { x: 1, c: counties.map((c) => c.name), n: precincts.map((p) => p.name), u, a: adj };
  fs.writeFileSync(path.join(ROOT, "public/xd", `${id}.json`), JSON.stringify(xd));
  fs.writeFileSync(path.join(ROOT, "public/p", `${id}.json`), JSON.stringify(pj));
  return kinds.join("");
}

const settleAdd = {};
const mapPlaces = [];
const geoFeatures = [];

for (const id of MX_IDS) {
  const outline = projectFeat(byState.get(id));
  mapPlaces.push({ id, rings: flatRings(outline.groups) });
  geoFeatures.push(geoFeature(id, "na", byState.get(id)));
  const bits = (muniBy.get(id) ?? []).map((m) => division(m.name, m.pr)).filter((d) => d.rings.length);
  if (!bits.length) throw new Error(`${id} has no municipios`);
  // one admin level: the municipio is the county and the precinct
  const counties = bits.map((b) => ({ name: b.name, rings: b.rings }));
  const precincts = bits.map((b, i) => ({ ...b, county: i }));
  settleAdd[id] = writePlace(id, counties, precincts);
  console.log(`${id} ${EN[id]}: ${counties.length} municipios`);
}

const CARIB_SPEC = [
  { id: "DR", counties: "DOM-ADM1.map.geojson", precincts: "DOM-ADM2.admin.geojson", outline: "DOM-outline.geojson" },
  { id: "HT", counties: "HTI-ADM1.map.geojson", precincts: "HTI-ADM3.admin.geojson", outline: "HTI-outline.geojson" },
  { id: "JM", counties: "JAM-ADM1.map.geojson", precincts: "JAM-ADM2.admin.geojson", outline: "JAM-outline.geojson" },
  { id: "BH", counties: "BHS-ADM1.map.geojson", precincts: "BHS-ADM2.admin.geojson", outline: "BHS-outline.geojson" },
];
for (const spec of CARIB_SPEC) {
  const outlineFeat = readFc(spec.outline)[0];
  const outline = projectFeat(outlineFeat);
  mapPlaces.push({ id: spec.id, rings: flatRings(outline.groups) });
  geoFeatures.push(geoFeature(spec.id, "carib", outlineFeat));
  const countiesF = indexParents(readFc(spec.counties));
  const prec = [];
  for (const f of readFc(spec.precincts)) {
    const pr = projectFeat(f);
    if (!pr.groups.length) continue;
    const [lon, lat] = lonlatCentre(pr.polys);
    const parent = assignTo(countiesF, lon, lat);
    const county = countiesF.indexOf(parent);
    const d = division(f.properties.shapeName || "Unnamed", pr);
    if (d.rings.length) prec.push({ ...d, county });
  }
  const counties = countiesF.map((c) => ({ name: c.name, rings: flatRings(c.pr.groups) })).filter((c) => c.rings.length);
  // county indexes shift if some counties had no rings; remap
  const kept = countiesF.map((c, i) => (flatRings(c.pr.groups).length ? i : -1));
  const remap = new Map();
  let n = 0;
  kept.forEach((i) => { if (i >= 0) remap.set(i, n++); });
  for (const p of prec) p.county = remap.get(p.county) ?? 0;
  settleAdd[spec.id] = writePlace(spec.id, counties, prec);
  console.log(`${spec.id} ${EN[spec.id]}: ${counties.length} counties, ${prec.length} precincts`);
}

const map = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/expandedMap.json"), "utf8"));
map.places.push(...mapPlaces);
fs.writeFileSync(path.join(ROOT, "src/data/expandedMap.json"), JSON.stringify(map));
const geo = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/expandedGeo.json"), "utf8"));
geo.features.push(...geoFeatures);
fs.writeFileSync(path.join(ROOT, "src/data/expandedGeo.json"), JSON.stringify(geo));

let settle = fs.readFileSync(path.join(ROOT, "public/settle.json"), "utf8").trim();
if (!settle.endsWith("}")) throw new Error("settle.json");
const extra = Object.entries(settleAdd).map(([k, v]) => `,${JSON.stringify(k)}:${JSON.stringify(v)}`).join("");
settle = settle.slice(0, -1) + extra + "}";
JSON.parse(settle);
fs.writeFileSync(path.join(ROOT, "public/settle.json"), settle);
console.log("maps, xd, p, settle written");

// --- register the places in the data tables ---
function posOf(lean) {
  const e = Math.max(-2.5, Math.min(2.5, Math.round((0.5 - lean) * 16) / 2));
  const dipl = Math.max(-2, Math.min(2, Math.round(e) / 2));
  return [e, dipl, e];
}
function ent(id) {
  const [col, row] = CELL[id];
  const pos = posOf(LEAN[id]);
  return `{"id":${JSON.stringify(id)},"name":${JSON.stringify(EN[id])},"kind":"expanded","fips":null,"pop":${POP[id]},"col":${col},"row":${row},"pos":[${pos.join(",")}],"imp":[2,1.5,2],"r2024":null,"lean":${LEAN[id]}}`;
}
let base = fs.readFileSync(path.join(ROOT, "src/data/base.ts"), "utf8");
const gl = `{"id":"GL","name":"Greenland","kind":"expanded","fips":null,"pop":56081,"col":0,"row":9,"pos":[0.5,1.5,1],"imp":[2,2,2.5],"r2024":null,"lean":0.324}`;
if (!base.includes(gl)) throw new Error("GL entity anchor missing");
base = base.replace(gl + "];", gl + "," + ALL.map(ent).join(",") + "];");
base = base.replace(
  "/** 50 states + DC + 21 Expanded-US entities. pop = 2020 apportionment population",
  "/** 50 states + DC + 57 Expanded-US entities. pop = 2020 apportionment population",
);
fs.writeFileSync(path.join(ROOT, "src/data/base.ts"), base);

const order = GRID.flat();
function rowOf(objLines) { return objLines.join("\n"); }
let ee = fs.readFileSync(path.join(ROOT, "src/data/expandedEntities.ts"), "utf8");
const posLines = order.map((id) => {
  const p = posOf(LEAN[id]);
  return `  ${id}: [${p.map((n) => (Number.isInteger(n) ? n.toFixed(1) : n)).join(", ")}],`;
});
ee = ee.replace(
  "  GL: [ 0.5,  1.5,  1.0], PH: [ 0.5, -1.5, -0.5], KP: [-2.0,  2.5,  2.0],\n};",
  "  GL: [ 0.5,  1.5,  1.0], PH: [ 0.5, -1.5, -0.5], KP: [-2.0,  2.5,  2.0],\n  // Mexico's states, modelled (not a certified election)\n" + posLines.join("\n") + "\n};",
);
const impLines = order.map((id) => `  ${id}: [2.0, 1.5, 2.0],`).join("\n");
ee = ee.replace(
  "  GL: [2.0, 2.0, 2.5], PH: [2.0, -1.0, -0.5], KP: [-1.5, 2.5, 2.5],\n};",
  "  GL: [2.0, 2.0, 2.5], PH: [2.0, -1.0, -0.5], KP: [-1.5, 2.5, 2.5],\n" + impLines + "\n};",
);
const popLines = order.map((id) => `  ${id}: ${POP[id]},`).join("\n");
ee = ee.replace(
  "  KP:  25778816,  // North Korea\n};",
  "  KP:  25778816,  // North Korea\n  // Mexico 2020 census (INEGI); Caribbean national counts\n" + popLines + "\n};",
);
const demoLines = order.map((id) => {
  const [u, c, n, s] = DEMO[id];
  return `  ${id}: { urban: ${u}, college: ${c}, nonWhite: ${n}, senior: ${s} },`;
}).join("\n");
ee = ee.replace(
  "  KP: { urban: 62, college: 20, nonWhite:  2, senior: 10 },\n};",
  "  KP: { urban: 62, college: 20, nonWhite:  2, senior: 10 },\n" + demoLines + "\n};",
);
const stateLines = order.map((id) => {
  const [col, row] = CELL[id];
  const pvi = Math.round((LEAN[id] - 0.5) * 50);
  return `  { abbr: "${id}", name: ${JSON.stringify(EN[id])}, districts: 0, col: ${col}, row: ${row}, pvi: ${pvi}, expandedOnly: true },`;
}).join("\n");
ee = ee.replace(
  `  { abbr: "GL", name: "Greenland",                     districts: 0, col: 0, row: 9, pvi: -3,  expandedOnly: true },\n];`,
  `  { abbr: "GL", name: "Greenland",                     districts: 0, col: 0, row: 9, pvi: -3,  expandedOnly: true },\n  // Mexico, state by state, then the Caribbean (rows 10–13)\n${stateLines}\n];`,
);
ee = ee.replace("all 71 entities (50 states + DC + 21 new", "all 108 entities (50 states + DC + 57 new");
ee = ee.replace("for all 71 entities", "for all 108 entities");
ee = ee.replace("Populations for ALL 71 entities", "Populations for ALL 108 entities");
ee = ee.replace("Total population of all 71 entities", "Total population of all 108 entities");
ee = ee.replace("Minimum house size = 71 (one seat per entity).", "Minimum house size = 107 (one seat per entity; DC is not in the House).");
ee = ee.replace("const sizes = [71, 100, 435, 500, 538, 1000, EXPANDED_WYOMING_RULE_SIZE, 100000];", "const sizes = [107, 100, 435, 500, 538, 1000, EXPANDED_WYOMING_RULE_SIZE, 100000];");
ee = ee.replace("StateInfo entries for the 21 new entities", "StateInfo entries for the 57 new entities");
ee = ee.replace("/** All 21 new entity abbreviations in display order. */", "/** All 57 new entity abbreviations in display order. */");
fs.writeFileSync(path.join(ROOT, "src/data/expandedEntities.ts"), ee);

const MX_RATIO = [0.132, 0.156, 0.205, 0.277, 0.644, 0.891, 1, 1.08];
const HIST = {
  DR: [1400000, 1700000, 2140000, 3040000, 7170000, 9445000, POP.DR, 11400000],
  HT: [2420000, 2750000, 3097000, 3868000, 7010000, 10012000, POP.HT, 12500000],
  JM: [1010000, 1240000, 1403000, 1629000, 2390000, 2705000, POP.JM, 2800000],
  BH: [60000, 70000, 79000, 110000, 255000, 353000, POP.BH, 420000],
};
let dec = fs.readFileSync(path.join(ROOT, "src/data/expandedDecades.ts"), "utf8");
const popRows = order.map((id) => {
  const nums = CARIB.includes(id) ? HIST[id] : MX_RATIO.map((r, i) => (i === 6 ? POP[id] : Math.round(POP[id] * r)));
  return `  ${id}: row(${nums.join(", ")}),`;
}).join("\n");
dec = dec.replace(
  "  GL: row(17000, 18900, 23600, 33100, 55600, 56500, 56081, 56000),\n};",
  "  GL: row(17000, 18900, 23600, 33100, 55600, 56500, 56081, 56000),\n  // Mexican states: 2020 census scaled by Mexico's national population. Caribbean: rounded national estimates.\n" + popRows + "\n};",
);
const mxCases = MX_IDS.filter((id) => !["BJ", "BS", "QR"].includes(id)).map((id) => `case "${id}"`).join(":\n    ");
if (!dec.includes(`    case "CU":\n    case "VE":\n      return "independent";\n  }`)) throw new Error("statusOf anchor missing");
dec = dec.replace(
  `    case "CU":\n    case "VE":\n      return "independent";\n  }`,
  `    case "CU":\n    case "VE":\n    case "DR":\n    case "HT":\n      return "independent";\n    case "JM":\n      return y < 1962 ? "britishColony" : "independent";\n    case "BH":\n      return y < 1973 ? "britishColony" : "independent";\n    case "BJ":\n      return y < 1952 ? "mxTerritory" : "mxState";\n    case "BS":\n    case "QR":\n      return y < 1974 ? "mxTerritory" : "mxState";\n    ${mxCases}:\n      return "mxState";\n  }`,
);
dec = dec.replace(
  `| "guamMandate" | "guamTrust" | "japanRule" | "occupied" | "empire" | "danishColony" | "danish";`,
  `| "guamMandate" | "guamTrust" | "japanRule" | "occupied" | "empire" | "danishColony" | "danish"\n  | "mxState" | "mxTerritory" | "britishColony";`,
);
fs.writeFileSync(path.join(ROOT, "src/data/expandedDecades.ts"), dec);

let tui = fs.readFileSync(path.join(ROOT, "tty/src/tui.c"), "utf8");
tui = tui.replace("char cell[12][14][32];", "char cell[16][14][32];");
tui = tui.replace("if (p->row < 0 || p->row >= 12 || p->col < 0 || p->col >= 14) continue;", "if (p->row < 0 || p->row >= 16 || p->col < 0 || p->col >= 14) continue;");
fs.writeFileSync(path.join(ROOT, "tty/src/tui.c"), tui);

console.log("data tables patched", ALL.length, "places");
