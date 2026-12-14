#!/usr/bin/env node
// The rest of North America (Central America and the Caribbean countries not
// already on the map), plus Iceland and the British Isles. The UK is five
// places: England, Scotland, Wales, Northern Ireland, and Cornwall.
// Central America and the islands use the same Albers as Mexico. Britain,
// Ireland and Iceland are fitted into insets (Albers smears them).
// Counties and precincts are geoBoundaries gbOpen (ADM1, then ADM2 when it
// exists). Leans are modelled for this game's parties, not real elections.
//
// Inputs: /tmp/gb/raw/{ISO}-{ADM0|ADM1|ADM2}.geojson
// Run from the repo root: node tools/gen-na-atlantic.mjs
import * as d3 from "d3-geo";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import polygonClipping from "/tmp/clip/node_modules/polygon-clipping/dist/polygon-clipping.esm.js";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const RAW = process.argv[2] ?? "/tmp/gb/raw";
const albers = d3.geoAlbers().scale(1300).translate([487.5, 305]);
const ukProj = d3.geoAlbers().parallels([50, 59]).rotate([5, 0]).center([0, 54.2]).scale(4000).translate([0, 0]);
const iceProj = d3.geoAlbers().parallels([63.4, 66.5]).rotate([19, 0]).center([0, 65]).scale(4000).translate([0, 0]);

// [x0, y0, x1, y1, label] — land is fitted under a label band
const ICE_BOX = [1208, -748, 1410, -518, "Iceland"];
const BI_BOX = [1436, -1040, 1720, -500, "Britain & Ireland"];

const PLACES = [
  { id: "BZ", name: "Belize", iso: "BLZ", pop: 411000, lean: 0.5, demo: [46, 15, 80, 6], grow: "ca", indep: 1981 },
  { id: "GM", name: "Guatemala", iso: "GTM", pop: 17602000, lean: 0.56, demo: [53, 8, 78, 6], grow: "ca", indep: 1821 },
  { id: "SV", name: "El Salvador", iso: "SLV", pop: 6338000, lean: 0.52, demo: [75, 12, 15, 9], grow: "ca", indep: 1821 },
  { id: "HN", name: "Honduras", iso: "HND", pop: 10593000, lean: 0.54, demo: [59, 10, 18, 6], grow: "ca", indep: 1821 },
  { id: "NG", name: "Nicaragua", iso: "NIC", pop: 6916000, lean: 0.55, demo: [59, 12, 25, 6], grow: "ca", indep: 1821 },
  { id: "CR", name: "Costa Rica", iso: "CRI", pop: 5218000, lean: 0.58, demo: [82, 25, 20, 11], grow: "ca", indep: 1821 },
  { id: "PN", name: "Panama", iso: "PAN", pop: 4468000, lean: 0.54, demo: [69, 18, 28, 9], grow: "ca", indep: 1903 },
  { id: "AN", name: "Antigua and Barbuda", iso: "ATG", pop: 94000, lean: 0.5, demo: [25, 20, 90, 10], grow: "is", indep: 1981 },
  { id: "BB", name: "Barbados", iso: "BRB", pop: 282000, lean: 0.57, demo: [31, 22, 92, 16], grow: "is", indep: 1966 },
  { id: "DM", name: "Dominica", iso: "DMA", pop: 67000, lean: 0.55, demo: [71, 12, 90, 12], grow: "is", indep: 1978 },
  { id: "GD", name: "Grenada", iso: "GRD", pop: 126000, lean: 0.53, demo: [37, 14, 90, 10], grow: "is", indep: 1974 },
  { id: "KN", name: "Saint Kitts and Nevis", iso: "KNA", pop: 48000, lean: 0.48, demo: [31, 16, 90, 11], grow: "is", indep: 1983 },
  { id: "LC", name: "Saint Lucia", iso: "LCA", pop: 180000, lean: 0.54, demo: [19, 12, 90, 11], grow: "is", indep: 1979 },
  { id: "VC", name: "Saint Vincent and the Grenadines", iso: "VCT", pop: 103000, lean: 0.53, demo: [53, 12, 90, 10], grow: "is", indep: 1979 },
  { id: "TT", name: "Trinidad and Tobago", iso: "TTO", pop: 1534000, lean: 0.55, demo: [53, 15, 78, 11], grow: "is", indep: 1962 },
];
const UK = [
  { id: "EN", name: "England", pop: 56540000, lean: 0.5, demo: [84, 35, 19, 19] },
  { id: "SL", name: "Scotland", pop: 5490000, lean: 0.62, demo: [83, 32, 8, 19] },
  { id: "WL", name: "Wales", pop: 3132000, lean: 0.58, demo: [80, 30, 6, 21] },
  { id: "NI", name: "Northern Ireland", pop: 1920000, lean: 0.46, demo: [64, 28, 4, 17] },
  { id: "CW", name: "Cornwall", pop: 570000, lean: 0.44, demo: [54, 28, 4, 24] },
  { id: "IE", name: "Ireland", pop: 5308000, lean: 0.6, demo: [64, 40, 15, 15] },
];
const IS = { id: "IS", name: "Iceland", pop: 394000, lean: 0.66, demo: [94, 40, 10, 15] };
const GRID = [
  ["BZ", "GM", "SV", "HN", "NG", "CR", "PN", "AN"],
  ["BB", "DM", "GD", "KN", "LC", "VC", "TT", "EN"],
  ["SL", "WL", "NI", "CW", "IE", "IS"],
];
const CELL = Object.fromEntries(GRID.flatMap((row, i) => row.map((id, col) => [id, [col, 14 + i]])));
const GROW = {
  ca: [0.22, 0.28, 0.36, 0.48, 0.66, 0.84, 1, 1.08],
  is: [0.4, 0.48, 0.55, 0.62, 0.74, 0.88, 1, 1.04],
  uk: [0.78, 0.81, 0.84, 0.88, 0.91, 0.96, 1, 1.03],
  ice: [0.28, 0.31, 0.36, 0.45, 0.61, 0.78, 1, 1.08],
};
const ALL = [...PLACES.map((p) => p.id), ...UK.map((p) => p.id), IS.id];

function readFc(name) {
  const d = JSON.parse(fs.readFileSync(path.join(RAW, name), "utf8"));
  return (d.features ?? []).filter((f) => f.geometry);
}
function polysOf(geom) {
  if (!geom) return [];
  if (geom.type === "Polygon") return [geom.coordinates];
  if (geom.type === "MultiPolygon") return geom.coordinates;
  return [];
}
function feat(name, geometry) {
  return { type: "Feature", properties: { shapeName: name }, geometry };
}
function asClip(geom) {
  return geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
}
function fromClip(multi) {
  const polys = multi.filter((p) => p.length && p[0].length >= 4);
  if (!polys.length) return null;
  if (polys.length === 1) return { type: "Polygon", coordinates: polys[0] };
  return { type: "MultiPolygon", coordinates: polys };
}
function cleanName(s) {
  return String(s || "Unnamed")
    .replace(/^Provincia de /i, "")
    .replace(/^Comarca /i, "")
    .replace(/ Province$/i, "")
    .replace(/ Municipality$/i, "")
    .trim();
}
function walkCoords(geom, fn) {
  const rec = (a) => {
    if (typeof a[0] === "number") fn(a);
    else for (const x of a) rec(x);
  };
  rec(geom.coordinates);
}
function projBox(proj, features) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const f of features) {
    walkCoords(f.geometry, (ll) => {
      const p = proj(ll);
      if (!p || !Number.isFinite(p[0])) return;
      if (p[0] < x0) x0 = p[0];
      if (p[1] < y0) y0 = p[1];
      if (p[0] > x1) x1 = p[0];
      if (p[1] > y1) y1 = p[1];
    });
  }
  return [x0, y0, x1, y1];
}
function fitter(proj, src, dest) {
  const [sx0, sy0, sx1, sy1] = src;
  const [dx0, dy0, dx1, dy1] = dest;
  const k = Math.min((dx1 - dx0) / (sx1 - sx0), (dy1 - dy0) / (sy1 - sy0));
  const cx = (sx0 + sx1) / 2, cy = (sy0 + sy1) / 2;
  const mx = (dx0 + dx1) / 2, my = (dy0 + dy1) / 2;
  return (ll) => {
    const p = proj(ll);
    if (!p) return null;
    return [mx + (p[0] - cx) * k, my + (p[1] - cy) * k];
  };
}
function inner(box) {
  return [box[0] + 8, box[1] + 52, box[2] - 8, box[3] - 8];
}
function quantPoly(poly, mapPoint) {
  const rings = [];
  for (const ring of poly) {
    const q = [];
    let px = null, py = null;
    for (const ll of ring) {
      const p = mapPoint(ll);
      if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
      const x = Math.round(p[0] * 10);
      const y = Math.round(p[1] * 10);
      if (x === px && y === py) continue;
      q.push(x, y);
      px = x; py = y;
    }
    if (q.length >= 4 && q[0] === q[q.length - 2] && q[1] === q[q.length - 1]) q.length -= 2;
    if (q.length >= 6) rings.push(q);
  }
  return rings;
}
function projectFeat(f, mapPoint) {
  const polys = polysOf(f.geometry);
  const groups = [];
  for (const poly of polys) {
    const rings = quantPoly(poly, mapPoint);
    if (rings.length) groups.push(rings);
  }
  return { groups, polys };
}
function flatRings(groups) {
  const out = [];
  for (const g of groups) for (const r of g) out.push(r);
  return out;
}
function shoelace(flat) {
  let a = 0;
  const n = flat.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) a += flat[j * 2] * flat[i * 2 + 1] - flat[i * 2] * flat[j * 2 + 1];
  return Math.abs(a) / 200;
}
function areaOf(groups) {
  let a = 0;
  for (const rings of groups) rings.forEach((flat, i) => { a += (i === 0 ? 1 : -1) * shoelace(flat); });
  return Math.max(a, 1e-4);
}
function centroid(groups) {
  let best = groups[0]?.[0], ba = -1;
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
function groupsBox(groups) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const rings of groups) for (const flat of rings) for (let i = 0; i < flat.length; i += 2) {
    const x = flat[i] / 10, y = flat[i + 1] / 10;
    if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}
function scaleGroups(groups, k, cx, cy) {
  return groups.map((rings) => rings.map((flat) => {
    const o = [];
    let px = null, py = null;
    for (let i = 0; i < flat.length; i += 2) {
      const x = Math.round((cx + (flat[i] / 10 - cx) * k) * 10);
      const y = Math.round((cy + (flat[i + 1] / 10 - cy) * k) * 10);
      if (x === px && y === py) continue;
      o.push(x, y); px = x; py = y;
    }
    return o.length >= 6 ? o : flat;
  }));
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
function indexParents(feats) {
  return feats.map((f) => {
    const outers = polysOf(f.geometry).map((p) => p[0]);
    let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
    for (const r of outers) for (const [x, y] of r) {
      if (x < minx) minx = x; if (y < miny) miny = y; if (x > maxx) maxx = x; if (y > maxy) maxy = y;
    }
    return { name: cleanName(f.properties.shapeName), feat: f, outers, bbox: [minx, miny, maxx, maxy] };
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
    for (const r of s.outers) for (let i = 0; i < r.length; i += 4) {
      const d = (r[i][0] - lon) ** 2 + (r[i][1] - lat) ** 2;
      if (d < bd) { bd = d; best = s; }
    }
  }
  return best;
}
function division(name, pr) {
  return { name, groups: pr.groups, rings: flatRings(pr.groups), area: areaOf(pr.groups), cen: centroid(pr.groups) };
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
function geoFeature(id, group, feature) {
  const round = (n) => Math.round(n * 1000) / 1000;
  const polys = polysOf(feature.geometry).map((poly) => poly.map((ring) => ring.map(([x, y]) => [round(x), round(y)])));
  const geometry = polys.length === 1 ? { type: "Polygon", coordinates: polys[0] } : { type: "MultiPolygon", coordinates: polys };
  return { type: "Feature", properties: { abbr: id, group }, geometry };
}
function uniqueNames(items) {
  const seen = new Map();
  for (const it of items) {
    const n = seen.get(it.name) ?? 0;
    seen.set(it.name, n + 1);
    if (n) it.name = `${it.name} ${n + 1}`;
  }
}

const BY = Object.fromEntries([...PLACES, ...UK, IS].map((p) => [p.id, p]));

function buildDivisions(countyFeats, precFeats, mapPoint) {
  const parents = indexParents(countyFeats);
  const prec = [];
  const source = precFeats ?? countyFeats;
  for (const f of source) {
    const polys = polysOf(f.geometry);
    if (!polys.length) continue;
    const [lon, lat] = lonlatCentre(polys);
    const parent = assignTo(parents, lon, lat);
    const county = parents.indexOf(parent);
    const pr = projectFeat(f, mapPoint);
    const d = division(cleanName(f.properties.shapeName), pr);
    if (d.rings.length) prec.push({ ...d, county });
  }
  const counties = parents.map((c) => {
    const pr = projectFeat(c.feat, mapPoint);
    return { name: c.name, rings: flatRings(pr.groups), ok: flatRings(pr.groups).length > 0 };
  });
  const remap = new Map();
  let n = 0;
  counties.forEach((c, i) => { if (c.ok) remap.set(i, n++); });
  const kept = counties.filter((c) => c.ok).map((c) => ({ name: c.name, rings: c.rings }));
  for (const p of prec) p.county = remap.get(p.county) ?? 0;
  uniqueNames(kept);
  uniqueNames(prec);
  if (!kept.length || !prec.length) throw new Error("no divisions");
  return { counties: kept, prec };
}

function ensureMinSize(built, mapPoint, feats, min = 16) {
  const outline = projectFeat(feats[0], mapPoint);
  const b = groupsBox(outline.groups);
  const m = Math.max(b[2] - b[0], b[3] - b[1]);
  if (!Number.isFinite(m) || m >= min || m < 0.2) return { ...built, outline, speck: m < 22 };
  const k = min / m;
  const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
  const grow = (groups) => scaleGroups(groups, k, cx, cy);
  return {
    counties: built.counties.map((c) => ({ ...c, rings: grow([c.rings]).flat() })),
    prec: built.prec.map((p) => {
      const groups = grow(p.groups);
      return { ...p, groups, rings: flatRings(groups), area: areaOf(groups), cen: centroid(groups) };
    }),
    outline: { groups: grow(outline.groups) },
    speck: true,
  };
}

function writePlace(id, counties, precincts) {
  const pop = BY[id].pop;
  const lean = BY[id].lean;
  const areas = precincts.map((p) => p.area);
  const pops = shareInts(pop, areas);
  const kinds = classify(pops, areas);
  const adj = adjacency(precincts.map((p) => p.rings));
  const u = precincts.map((p, i) => {
    const ballots = Math.max(1, Math.round(pops[i] * 0.55));
    const d = Math.round(ballots * lean);
    const r = ballots - d;
    return [
      Math.round(p.cen[0] * 100) / 10,
      Math.round(p.cen[1] * 100) / 10,
      Math.round(p.area * 10000) / 100,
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

// --- build the British pieces in lon/lat first ---
const gbr1 = readFc("GBR-ADM1.geojson");
const gbr2 = readFc("GBR-ADM2.geojson");
const byNation = Object.fromEntries(gbr1.map((f) => [f.properties.shapeName, f]));
const cornwall = gbr2.find((f) => f.properties.shapeName === "Cornwall");
if (!cornwall || !byNation.England) throw new Error("Cornwall or England missing from geoBoundaries");
const englandGeom = fromClip(polygonClipping.difference(asClip(byNation.England.geometry), asClip(cornwall.geometry)));
if (!englandGeom) throw new Error("England minus Cornwall came out empty");
const englandFeat = feat("England", englandGeom);
const nationFeat = {
  EN: englandFeat,
  SL: byNation.Scotland,
  WL: byNation.Wales,
  NI: byNation["Northern Ireland"],
  CW: cornwall,
};
const nationParents = {
  EN: indexParents([englandFeat]),
  SL: indexParents([byNation.Scotland]),
  WL: indexParents([byNation.Wales]),
  NI: indexParents([byNation["Northern Ireland"]]),
};
const ukBuckets = { EN: [], SL: [], WL: [], NI: [] };
for (const f of gbr2) {
  if (f.properties.shapeName === "Cornwall") continue;
  const polys = polysOf(f.geometry);
  if (!polys.length) continue;
  const [lon, lat] = lonlatCentre(polys);
  let home = null;
  for (const id of ["SL", "WL", "NI", "EN"]) {
    const s = nationParents[id][0];
    const [x0, y0, x1, y1] = s.bbox;
    if (lon < x0 - 0.3 || lon > x1 + 0.3 || lat < y0 - 0.3 || lat > y1 + 0.3) continue;
    if (pip(lon, lat, s.outers)) { home = id; break; }
  }
  if (!home) {
    let best = "EN", bd = Infinity;
    for (const id of ["EN", "SL", "WL", "NI"]) {
      for (const r of nationParents[id][0].outers) {
        const d = (r[0][0] - lon) ** 2 + (r[0][1] - lat) ** 2;
        if (d < bd) { bd = d; best = id; }
      }
    }
    home = best;
  }
  ukBuckets[home].push(f);
}

const map = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/expandedMap.json"), "utf8"));
if (map.places.some((p) => p.id === "BZ")) {
  console.log("already generated (BZ is on the map); nothing to do");
  process.exit(0);
}

const biFeats = [...Object.values(nationFeat), ...readFc("IRL-ADM0.geojson"), ...readFc("IRL-ADM1.geojson")];
const biMap = fitter(ukProj, projBox(ukProj, biFeats), inner(BI_BOX));
const iceFeats = [...readFc("ISL-ADM0.geojson"), ...readFc("ISL-ADM1.geojson")];
const iceMap = fitter(iceProj, projBox(iceProj, iceFeats), inner(ICE_BOX));

const settleAdd = {};
const mapPlaces = [];
const geoFeatures = [];
const specks = [];

function finish(id, group, outlineFeat, built, mapPoint) {
  const sized = ensureMinSize(built, mapPoint, [outlineFeat]);
  if (sized.speck) specks.push(id);
  const b = groupsBox(sized.outline.groups);
  mapPlaces.push({ id, rings: flatRings(sized.outline.groups) });
  geoFeatures.push(geoFeature(id, group, outlineFeat));
  settleAdd[id] = writePlace(id, sized.counties, sized.prec);
  console.log(`${id} ${BY[id].name}: ${sized.counties.length} counties, ${sized.prec.length} precincts, box ${b.map((n) => n.toFixed(0)).join(" ")}`);
}

for (const p of PLACES) {
  const outlineFeat = readFc(`${p.iso}-ADM0.geojson`)[0];
  const counties = readFc(`${p.iso}-ADM1.geojson`);
  const adm2 = fs.existsSync(path.join(RAW, `${p.iso}-ADM2.geojson`)) ? readFc(`${p.iso}-ADM2.geojson`) : null;
  const built = buildDivisions(counties, adm2, albers);
  finish(p.id, "na", outlineFeat, built, albers);
}
for (const p of UK) {
  if (p.id === "IE") {
    const outlineFeat = readFc("IRL-ADM0.geojson")[0];
    const built = buildDivisions(readFc("IRL-ADM1.geojson"), readFc("IRL-ADM2.geojson"), biMap);
    finish("IE", "atl", outlineFeat, built, biMap);
    continue;
  }
  if (p.id === "CW") {
    const built = buildDivisions([cornwall], [cornwall], biMap);
    finish("CW", "atl", cornwall, built, biMap);
    continue;
  }
  const outlineFeat = nationFeat[p.id];
  const bits = ukBuckets[p.id];
  if (!bits.length) throw new Error(`${p.id} has no districts`);
  // local authorities are both the counties and the precincts
  const built = buildDivisions(bits, bits, biMap);
  finish(p.id, "atl", outlineFeat, built, biMap);
}
{
  const outlineFeat = readFc("ISL-ADM0.geojson")[0];
  const built = buildDivisions(readFc("ISL-ADM1.geojson"), readFc("ISL-ADM2.geojson"), iceMap);
  finish("IS", "atl", outlineFeat, built, iceMap);
}

// overlap report against land that was already drawn
function pointInPlace(x, y, place) {
  for (const ring of place.rings) {
    // test the outer-ish rings individually; a hit on any ring counts as a candidate
    const pts = [];
    for (let i = 0; i < ring.length; i += 2) pts.push([ring[i] / 10, ring[i + 1] / 10]);
    if (pip(x, y, [pts])) return true;
  }
  return false;
}
const old = map.places;
for (const np of mapPlaces) {
  const samples = [];
  for (const ring of np.rings) for (let i = 0; i < ring.length; i += 8) samples.push([ring[i] / 10, ring[i + 1] / 10]);
  let worst = ["", 0];
  for (const op of old) {
    let hit = 0;
    for (const [x, y] of samples) if (pointInPlace(x, y, op)) hit++;
    const f = samples.length ? hit / samples.length : 0;
    if (f > worst[1]) worst = [op.id, f];
  }
  if (worst[1] > 0.02) console.log(`overlap ${np.id} on ${worst[0]}: ${(worst[1] * 100).toFixed(1)}% of sample points`);
}

map.places.push(...mapPlaces);
map.boxes.push(ICE_BOX, BI_BOX);
fs.writeFileSync(path.join(ROOT, "src/data/expandedMap.json"), JSON.stringify(map));
const geo = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/expandedGeo.json"), "utf8"));
geo.features.push(...geoFeatures);
fs.writeFileSync(path.join(ROOT, "src/data/expandedGeo.json"), JSON.stringify(geo));
let settle = fs.readFileSync(path.join(ROOT, "public/settle.json"), "utf8").trim();
if (!settle.endsWith("}")) throw new Error("settle.json");
settle = settle.slice(0, -1) + Object.entries(settleAdd).map(([k, v]) => `,${JSON.stringify(k)}:${JSON.stringify(v)}`).join("") + "}";
JSON.parse(settle);
fs.writeFileSync(path.join(ROOT, "public/settle.json"), settle);

function posOf(lean) {
  const e = Math.max(-2.5, Math.min(2.5, Math.round((0.5 - lean) * 16) / 2));
  const dipl = Math.max(-2, Math.min(2, Math.round(e) / 2));
  return [e, dipl, e];
}
function ent(id) {
  const [col, row] = CELL[id];
  const pos = posOf(BY[id].lean);
  return `{"id":${JSON.stringify(id)},"name":${JSON.stringify(BY[id].name)},"kind":"expanded","fips":null,"pop":${BY[id].pop},"col":${col},"row":${row},"pos":[${pos.join(",")}],"imp":[2,1.5,2],"r2024":null,"lean":${BY[id].lean}}`;
}
let base = fs.readFileSync(path.join(ROOT, "src/data/base.ts"), "utf8");
const bh = `{"id":"BH","name":"The Bahamas","kind":"expanded","fips":null,"pop":398165,"col":5,"row":13,"pos":[0.5,0.5,0.5],"imp":[2,1.5,2],"r2024":null,"lean":0.45}`;
if (!base.includes(bh + "];")) throw new Error("BH entity anchor missing");
base = base.replace(bh + "];", bh + "," + ALL.map(ent).join(",") + "];");
base = base.replace(
  "/** 50 states + DC + 57 Expanded-US entities. pop = 2020 apportionment population",
  "/** 50 states + DC + 79 Expanded-US entities. pop = 2020 apportionment population",
);
fs.writeFileSync(path.join(ROOT, "src/data/base.ts"), base);

const order = GRID.flat();
let ee = fs.readFileSync(path.join(ROOT, "src/data/expandedEntities.ts"), "utf8");
const posLines = order.map((id) => {
  const p = posOf(BY[id].lean);
  return `  ${id}: [${p.map((n) => (Number.isInteger(n) ? n.toFixed(1) : n)).join(", ")}],`;
}).join("\n");
ee = ee.replace(
  "  BH: [0.5, 0.5, 0.5],\n};",
  "  BH: [0.5, 0.5, 0.5],\n  // Central America, the rest of the Caribbean, Britain, Ireland, Iceland (modelled)\n" + posLines + "\n};",
);
ee = ee.replace(
  "  BH: [2.0, 1.5, 2.0],\n};",
  "  BH: [2.0, 1.5, 2.0],\n" + order.map((id) => `  ${id}: [2.0, 1.5, 2.0],`).join("\n") + "\n};",
);
ee = ee.replace(
  "  BH: 398165,\n};",
  "  BH: 398165,\n  // Central America, Caribbean, UK nations, Ireland, Iceland (recent estimates)\n" + order.map((id) => `  ${id}: ${BY[id].pop},`).join("\n") + "\n};",
);
ee = ee.replace(
  "  BH: { urban: 83, college: 18, nonWhite: 85, senior: 9 },\n};",
  "  BH: { urban: 83, college: 18, nonWhite: 85, senior: 9 },\n" + order.map((id) => {
    const [u, c, n, s] = BY[id].demo;
    return `  ${id}: { urban: ${u}, college: ${c}, nonWhite: ${n}, senior: ${s} },`;
  }).join("\n") + "\n};",
);
const stateLines = order.map((id) => {
  const [col, row] = CELL[id];
  const pvi = Math.round((BY[id].lean - 0.5) * 50);
  return `  { abbr: "${id}", name: ${JSON.stringify(BY[id].name)}, districts: 0, col: ${col}, row: ${row}, pvi: ${pvi}, expandedOnly: true },`;
}).join("\n");
ee = ee.replace(
  `  { abbr: "BH", name: "The Bahamas", districts: 0, col: 5, row: 13, pvi: -2, expandedOnly: true },\n];`,
  `  { abbr: "BH", name: "The Bahamas", districts: 0, col: 5, row: 13, pvi: -2, expandedOnly: true },\n  // Central America, the rest of the Caribbean, then Britain, Ireland and Iceland (rows 14–16)\n${stateLines}\n];`,
);
ee = ee.replaceAll("all 108 entities", "all 130 entities");
ee = ee.replaceAll("ALL 108 entities", "ALL 130 entities");
ee = ee.replaceAll("all 108 entities in expanded mode", "all 130 entities in expanded mode");
ee = ee.replace("Minimum house size = 107 (one seat per entity; DC is not in the House).", "Minimum house size = 129 (one seat per entity; DC is not in the House).");
ee = ee.replace("const sizes = [107, 100, 435, 500, 538, 1000, EXPANDED_WYOMING_RULE_SIZE, 100000];", "const sizes = [129, 100, 435, 500, 538, 1000, EXPANDED_WYOMING_RULE_SIZE, 100000];");
ee = ee.replace("StateInfo entries for the 57 new entities", "StateInfo entries for the 79 new entities");
ee = ee.replace("/** All 57 new entity abbreviations in display order. */", "/** All 79 new entity abbreviations in display order. */");
ee = ee.replace('for all 108 entities', "for all 130 entities");
fs.writeFileSync(path.join(ROOT, "src/data/expandedEntities.ts"), ee);

let dec = fs.readFileSync(path.join(ROOT, "src/data/expandedDecades.ts"), "utf8");
const popRows = order.map((id) => {
  const meta = BY[id];
  const g = meta.grow ?? (id === "IS" ? "ice" : UK.some((u) => u.id === id) ? "uk" : "ca");
  const nums = GROW[g].map((r, i) => (i === 6 ? meta.pop : Math.round(meta.pop * r)));
  return `  ${id}: row(${nums.join(", ")}),`;
}).join("\n");
dec = dec.replace(
  "  BH: row(60000, 70000, 79000, 110000, 255000, 353000, 398165, 420000),\n};",
  "  BH: row(60000, 70000, 79000, 110000, 255000, 353000, 398165, 420000),\n  // Central America, the Caribbean, Britain, Ireland and Iceland, scaled to a recent count.\n" + popRows + "\n};",
);
const caIds = PLACES.filter((p) => p.indep <= 1903).map((p) => p.id);
const colony = PLACES.filter((p) => p.indep > 1903);
let status = "";
for (const p of colony) {
  status += `    case "${p.id}":\n      return y < ${p.indep} ? "britishColony" : "independent";\n`;
}
status += caIds.map((id) => `    case "${id}":`).join("\n") + `\n      return "independent";\n`;
status += `    case "IE":\n      return "independent";\n    case "IS":\n      return y < 1944 ? "danish" : "independent";\n    case "EN":\n    case "SL":\n    case "WL":\n    case "NI":\n      return "ukCountry";\n    case "CW":\n      return "englishCounty";\n`;
if (!dec.includes('return "mxState";\n  }\n  return null;')) throw new Error("status anchor missing");
dec = dec.replace(
  'return "mxState";\n  }\n  return null;',
  'return "mxState";\n' + status + "  }\n  return null;",
);
dec = dec.replace(
  `| "mxState" | "mxTerritory" | "britishColony";`,
  `| "mxState" | "mxTerritory" | "britishColony" | "ukCountry" | "englishCounty";`,
);
fs.writeFileSync(path.join(ROOT, "src/data/expandedDecades.ts"), dec);

let tui = fs.readFileSync(path.join(ROOT, "tty/src/tui.c"), "utf8");
tui = tui.replace("char cell[16][14][32];", "char cell[17][14][32];");
tui = tui.replace("if (p->row < 0 || p->row >= 16 || p->col < 0 || p->col >= 14) continue;", "if (p->row < 0 || p->row >= 17 || p->col < 0 || p->col >= 14) continue;");
fs.writeFileSync(path.join(ROOT, "tty/src/tui.c"), tui);

let gm = fs.readFileSync(path.join(ROOT, "src/ui/GeoMap.tsx"), "utf8");
const speckIds = ["GU", "AS", ...specks];
gm = gm.replace(
  'export const SPECKS = new Set(["GU", "AS"]);',
  `export const SPECKS = new Set(${JSON.stringify(speckIds)});`,
);
fs.writeFileSync(path.join(ROOT, "src/ui/GeoMap.tsx"), gm);

const ST = {
  en: ["part of the United Kingdom", "a county of England, drawn on its own"],
  es: ["parte del Reino Unido", "un condado de Inglaterra, aparte en el mapa"],
  de: ["Teil des Vereinigten Königreichs", "eine Grafschaft Englands, auf der Karte für sich"],
  fr: ["une partie du Royaume-Uni", "un comté d'Angleterre, à part sur la carte"],
  it: ["parte del Regno Unito", "una contea dell'Inghilterra, a sé sulla mappa"],
  ru: ["часть Соединённого Королевства", "графство Англии, на карте отдельно"],
  he: ["חלק מהממלכה המאוחדת", "מחוז באנגליה, בנפרד על המפה"],
  la: ["pars Regni Uniti", "comitatus Angliae, in tabula seorsum"],
  oe: ["dæl Geanlæhtes Cynerices", "Englisc scir, on þære karte anlice"],
  ko: ["영국의 일부", "잉글랜드의 주. 지도에서는 따로"],
  ja: ["イギリスの一部", "イングランドの州。地図では別に描く"],
  tl: ["bahagi ng United Kingdom", "isang county ng Inglatera, mag-isa sa mapa"],
  haw: ["he māhele o ke Aupuni Hui", "he kalana o Enelani, kaawale ma ka palapala"],
  zh: ["英国的一部分", "英格兰的一个郡，在地图上单独画出"],
  py: ["Yīng guó de yī bù fèn", "Yīng gé lán de yī gè jùn, dì tú shàng dān dú huà chū"],
  pt: ["parte do Reino Unido", "um condado da Inglaterra, à parte no mapa"],
  nl: ["deel van het Verenigd Koninkrijk", "een graafschap van Engeland, apart op de kaart"],
  sco: ["pairt o the Unitit Kinrick", "a coonty o England, on the map by itsel"],
  chr: ["ᎢᏗᎳᏂ ᎤᎾᏓᏡᎬ", "ᎢᏗᎳᏂ ᏗᎦᏚᎲ, ᎠᏂᏴᏫ ᎤᏟ"],
  jam: ["paat a di Yunaitid Kindom", "wan kontri a Ingglan, draw fi iself"],
  gul: ["paat ob de United Kingdom", "a county ob England, draw by eself"],
  aave: ["part of the United Kingdom", "a county of England, drawn on its own"],
};
for (const file of fs.readdirSync(path.join(ROOT, "src/i18n"))) {
  if (!file.endsWith(".ts")) continue;
  const id = file.replace(".ts", "");
  const pair = ST[id];
  if (!pair) continue;
  const fp = path.join(ROOT, "src/i18n", file);
  let s = fs.readFileSync(fp, "utf8");
  if (s.includes("exp.st.ukCountry")) continue;
  const line = s.split("\n").find((l) => l.includes('"exp.st.britishColony"'));
  if (!line) throw new Error(`no britishColony in ${file}`);
  const add = `  "exp.st.ukCountry": ${JSON.stringify(pair[0])},\n  "exp.st.englishCounty": ${JSON.stringify(pair[1])},`;
  s = s.replace(line, line + "\n" + add);
  s = s.replace(/"places\.expanded": "([^"]*)"/, (m, label) => {
    if (id === "la") return `"places.expanded": ${JSON.stringify(label.replace("LVII", "LXXIX"))}`;
    return `"places.expanded": ${JSON.stringify(label.replace("57", "79"))}`;
  });
  if (id === "en" || id === "aave") {
    s = s.replace(
      "Greenland and more",
      "Greenland, Central America, the rest of the Caribbean, Britain (England, Scotland, Wales, Northern Ireland and Cornwall), Ireland, Iceland and more",
    );
  }
  fs.writeFileSync(fp, s);
}

let lib = fs.readFileSync(path.join(ROOT, "src/lib/i18n.ts"), "utf8");
lib = lib.replaceAll("107 entities", "129 entities");
lib = lib.replaceAll("107 entidades", "129 entidades");
lib = lib.replaceAll("107 Einheiten", "129 Einheiten");
lib = lib.replaceAll("107 entités", "129 entités");
lib = lib.replaceAll("107 entità", "129 entità");
lib = lib.replaceAll("107 субъектов", "129 субъектов");
lib = lib.replaceAll("107 ישויות", "129 ישויות");
lib = lib.replaceAll("107 þing", "129 þing");
lib = lib.replaceAll("107-entity", "129-entity");
lib = lib.replaceAll("107 entidades", "129 entidades");
lib = lib.replace("CVII res", "CXXIX res");
lib = lib.replace(
  "and Greenland to all modes.",
  "Greenland, Central America, the rest of the Caribbean, Britain (England, Scotland, Wales, Northern Ireland and Cornwall), Ireland and Iceland to all modes.",
);
fs.writeFileSync(path.join(ROOT, "src/lib/i18n.ts"), lib);

// the alternate strip map: geographic countries join the North America panel
let alt = fs.readFileSync(path.join(ROOT, "src/components/ExpandedUSMap.tsx"), "utf8");
alt = alt.replace(
  'const CARIB_ABBRS = ["DR", "HT", "JM", "BH"];',
  'const CARIB_ABBRS = ["DR", "HT", "JM", "BH", "AN", "BB", "DM", "GD", "KN", "LC", "VC", "TT"];\nconst CENTRAL_ABBRS = ["BZ", "GM", "SV", "HN", "NG", "CR", "PN"];',
);
alt = alt.replace(
  'const MAIN_OFFSHORE_ABBRS = ["CU", "PR", "GL", ...MEXICO_ABBRS, ...CARIB_ABBRS];',
  'const MAIN_OFFSHORE_ABBRS = ["CU", "PR", "GL", ...MEXICO_ABBRS, ...CARIB_ABBRS, ...CENTRAL_ABBRS];',
);
fs.writeFileSync(path.join(ROOT, "src/components/ExpandedUSMap.tsx"), alt);

console.log("specks", specks.join(" "));
console.log("done", ALL.length);
