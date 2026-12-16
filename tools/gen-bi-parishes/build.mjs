// Britain & Ireland precincts: parishes (Scotland's civil parishes, Ireland's civil parishes, England's
// parishes and unparished areas, Wales's communities, Northern Ireland's wards). Counties stay as they
// were, so county indices (and every saved county move) keep their meaning.
import * as d3 from "d3-geo";
import fs from "node:fs";
const ROOT = "/home/claude/electoralabomination";
const ukProj = d3.geoAlbers().parallels([50, 59]).rotate([5, 0]).center([0, 54.2]).scale(4000).translate([0, 0]);
const { k, tx, ty } = JSON.parse(fs.readFileSync("/tmp/bi/fit.json", "utf8"));
const mapPoint = (ll) => { const p = ukProj(ll); return [k * p[0] + tx, k * p[1] + ty]; };
const src = JSON.parse(fs.readFileSync("/tmp/bi/bi_src.json", "utf8"));
const ENT = { EN: [56540000, 0.5], SL: [5490000, 0.62], WL: [3132000, 0.58], NI: [1920000, 0.46], CW: [570000, 0.44], IE: [5308000, 0.6] };
const TOL = Number(process.argv[2] ?? 0.12);

function dp(pts, tol) {
  if (pts.length <= 4) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop();
    let md = 0, mi = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-12;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / L;
      if (d > md) { md = d; mi = i; }
    }
    if (md > tol && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
// a closed ring has the same first and last point, so split it at the point farthest from the start
function dpRing(pts, tol) {
  if (pts.length <= 4) return pts;
  let m = 0, md = -1;
  for (let i = 1; i < pts.length - 1; i++) { const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2; if (d > md) { md = d; m = i; } }
  return [...dp(pts.slice(0, m + 1), tol).slice(0, -1), ...dp(pts.slice(m), tol)];
}
function polysOf(g) { return g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []; }
function ringArea(r) { let a = 0; for (let i = 0; i < r.length - 1; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return a / 2; }
function project(g) {
  const rings = [];
  let area = 0, cx = 0, cy = 0, best = null, bestA = 0;
  for (const poly of polysOf(g)) poly.forEach((ring, ri) => {
    const pts = dpRing(ring.map(mapPoint), TOL);
    const q = [];
    for (const [x, y] of pts) { const X = Math.round(x * 10), Y = Math.round(y * 10); if (q.length >= 2 && q[q.length - 2] === X && q[q.length - 1] === Y) continue; q.push(X, Y); }
    if (q.length < 6) return;
    const a = ringArea(pts);
    if (ri === 0) {
      area += Math.abs(a);
      if (Math.abs(a) > bestA) { bestA = Math.abs(a); best = pts; }
    } else area -= Math.abs(a);
    rings.push(q);
  });
  // a tiny parish still needs a ring: a small square round its point
  if (!rings.length || !best) {
    rings.length = 0;
    const c = mapPoint(d3.geoCentroid(g));
    const X = Math.round(c[0] * 10), Y = Math.round(c[1] * 10);
    rings.push([X - 1, Y - 1, X + 1, Y - 1, X + 1, Y + 1, X - 1, Y + 1]);
    return { rings, area: 0.04, cen: c };
  }
  // centre: the centroid of the largest piece if it sits inside it, else a point on it
  let A = 0, sx = 0, sy = 0;
  for (let i = 0; i < best.length - 1; i++) { const c = best[i][0] * best[i + 1][1] - best[i + 1][0] * best[i][1]; A += c; sx += (best[i][0] + best[i + 1][0]) * c; sy += (best[i][1] + best[i + 1][1]) * c; }
  let cen = A ? [sx / (3 * A), sy / (3 * A)] : best[0];
  if (!pip(cen[0], cen[1], best)) cen = best[Math.floor(best.length / 2)];
  return { rings, area: Math.max(area, 0.01), cen };
}
function pip(x, y, ring) {
  let ins = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
function inRings(x, y, rings) {
  let ins = false;
  for (const r of rings) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const xi = r[i] / 10, yi = r[i + 1] / 10, xj = r[j] / 10, yj = r[j + 1] / 10;
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
    }
  }
  return ins;
}
function weightedMedian(v, w) {
  const idx = v.map((_, i) => i).sort((a, b) => v[a] - v[b]);
  const tot = w.reduce((a, b) => a + b, 0); let acc = 0;
  for (const i of idx) { acc += w[i]; if (acc >= tot / 2) return v[i]; }
  return 0;
}
function classify(pops, areas) {
  const dens = pops.map((p, i) => p / Math.max(areas[i], 1e-9));
  const low0 = weightedMedian(dens, areas);
  const high = weightedMedian(dens, pops);
  if (high <= 0) return dens.map(() => "r");
  const low = low0 <= 0 ? high : low0;
  let urban, sub;
  if (high / low < 3.5) { urban = 0.8 * high; sub = 0.35 * high; }
  else { urban = 0.5 * high; sub = Math.max(low * 4, Math.sqrt(low * high)); if (sub > 0.8 * urban) sub = 0.45 * urban; }
  return dens.map((d) => (d >= urban ? "u" : d >= sub ? "s" : "r"));
}
function shareInts(total, weights) {
  const s = weights.reduce((a, b) => a + b, 0) || 1;
  const raw = weights.map((w) => (total * w) / s);
  const base = raw.map((x) => Math.floor(x));
  let left = total - base.reduce((a, b) => a + b, 0);
  const order = raw.map((x, i) => [x - base[i], i]).sort((a, b) => b[0] - a[0]);
  for (let q = 0; q < left; q++) base[order[q % order.length][1]]++;
  return base;
}
function adjacency(ringsList) {
  const cell = 3;
  const grid = new Map();
  ringsList.forEach((rings, i) => {
    const seen = new Set();
    for (const ring of rings) for (let q = 0; q < ring.length; q += 2) {
      const h = `${Math.round(ring[q] / cell)},${Math.round(ring[q + 1] / cell)}`;
      if (seen.has(h)) continue; seen.add(h);
      const arr = grid.get(h); if (arr) arr.push(i); else grid.set(h, [i]);
    }
  });
  const nb = ringsList.map(() => new Set());
  for (const arr of grid.values()) { const u = [...new Set(arr)]; for (let a = 0; a < u.length; a++) for (let b = a + 1; b < u.length; b++) { nb[u[a]].add(u[b]); nb[u[b]].add(u[a]); } }
  return nb.map((set, i) => { const later = [...set].filter((j) => j > i).sort((a, b) => a - b); const out = []; let prev = i; for (const j of later) { out.push(j - prev); prev = j; } return out; });
}

const settle = {};
const legacy = {};
for (const id of ["EN", "CW", "WL", "SL", "NI", "IE"]) {
  const xdOld = JSON.parse(fs.readFileSync(`/tmp/bi/oldxd/${id}.json`, "utf8"));
  const counties = xdOld.c;
  const cbox = counties.map(([, rings]) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const r of rings) for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i] / 10); x1 = Math.max(x1, r[i] / 10); y0 = Math.min(y0, r[i + 1] / 10); y1 = Math.max(y1, r[i + 1] / 10); } return [x0, y0, x1, y1]; });
  const countyOf = (x, y) => {
    // several can claim a point (an island county's rings can frame the sea round it): the smallest wins
    let hit = -1, ha = Infinity;
    for (let c = 0; c < counties.length; c++) { const b = cbox[c]; if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue; const a = (b[2] - b[0]) * (b[3] - b[1]); if (a < ha && inRings(x, y, counties[c][1])) { hit = c; ha = a; } }
    if (hit >= 0) return hit;
    let best = 0, bd = Infinity;
    for (let c = 0; c < counties.length; c++) for (const r of counties[c][1]) for (let i = 0; i < r.length; i += 6) { const d = (r[i] / 10 - x) ** 2 + (r[i + 1] / 10 - y) ** 2; if (d < bd) { bd = d; best = c; } }
    return best;
  };
  const byName = new Map(counties.map((c, i) => [c[0], i]));
  const oldPrec = xdOld.p;
  const oldOf = (x, y) => {
    for (let j = 0; j < oldPrec.length; j++) if (inRings(x, y, oldPrec[j][3])) return j;
    return -1;
  };
  const prec = [];
  for (const f of src[id]) {
    const pr = project(f.geom);
    const named = f.hint ? byName.get(f.hint) : undefined;
    prec.push({ name: f.name, pop: f.pop, ...pr, county: named ?? countyOf(pr.cen[0], pr.cen[1]) });
  }
  // sort by county so a county's precincts sit together, then west to east
  prec.sort((a, b) => a.county - b.county || a.cen[0] - b.cen[0]);
  const seen = new Map();
  for (const p of prec) { const n = seen.get(p.name) ?? 0; seen.set(p.name, n + 1); if (n) p.name = `${p.name} (${n + 1})`; }
  const [pop, lean] = ENT[id];
  // a parish the census puts nobody in still gets a few people, by area
  const weights = prec.map((p) => Math.max(p.pop, 0) + p.area * 2);
  const pops = shareInts(pop, weights);
  const areas = prec.map((p) => p.area);
  const kinds = classify(pops, areas);
  const adj = adjacency(prec.map((p) => p.rings));
  // towns lean left of the place and the countryside right: by density, shifted so the place adds
  // up to its own lean. Votes keep a decimal, so a hamlet isn't all one party by rounding.
  const ld = prec.map((p, i) => Math.log(Math.max(pops[i], 1) / Math.max(p.area, 1e-4)));
  const ballotsOf = pops.map((x) => Math.max(0.5, x * 0.55));
  const order = ld.map((_, i) => i).sort((a, b) => ld[a] - ld[b]);
  let acc = 0; const half = ballotsOf.reduce((a, b) => a + b, 0) / 2; let med = 0;
  for (const i of order) { acc += ballotsOf[i]; if (acc >= half) { med = ld[i]; break; } }
  const logit = (x) => Math.log(x / (1 - x));
  const sig = (x) => 1 / (1 + Math.exp(-x));
  const slope = 0.22;
  let off = logit(lean);
  for (let it = 0; it < 40; it++) {
    let dsum = 0, tsum = 0;
    for (let i = 0; i < prec.length; i++) { const s = sig(off + slope * Math.max(-4, Math.min(4, ld[i] - med))); dsum += s * ballotsOf[i]; tsum += ballotsOf[i]; }
    off += logit(lean) - logit(dsum / tsum);
  }
  const u = prec.map((p, i) => {
    const ballots = Math.round(ballotsOf[i] * 10) / 10;
    const d = Math.round(ballots * sig(off + slope * Math.max(-4, Math.min(4, ld[i] - med))) * 10) / 10;
    return [Math.round(p.cen[0] * 100) / 10, Math.round(p.cen[1] * 100) / 10, Math.round(p.area * 10000) / 100, pops[i], d, Math.round((ballots - d) * 10) / 10, ballots, p.county, -1];
  });
  const xd = { c: counties, p: prec.map((p, i) => [p.name, p.county, kinds[i], p.rings, [i]]) };
  const pj = { x: 1, c: counties.map((c) => c[0]), n: prec.map((p) => p.name), u, a: adj };
  // which old precinct each new one sits in (Ireland's old precincts were not its counties)
  if (id === "IE") legacy[id] = prec.map((p) => { const j = oldOf(p.cen[0], p.cen[1]); return j >= 0 ? j : oldPrec.findIndex((q) => q[1] === p.county); });
  fs.writeFileSync(`${ROOT}/public/xd/${id}.json`, JSON.stringify(xd));
  fs.writeFileSync(`${ROOT}/public/p/${id}.json`, JSON.stringify(pj));
  settle[id] = kinds.join("");
  const per = new Map(); for (const p of prec) per.set(p.county, (per.get(p.county) ?? 0) + 1);
  const empty = counties.filter((_, c) => !per.has(c)).map((c) => c[0]);
  console.log(id, prec.length, "precincts in", per.size, "of", counties.length, "counties", empty.length ? `(none in ${empty.join(", ")})` : "", (fs.statSync(`${ROOT}/public/xd/${id}.json`).size / 1e6).toFixed(2), "MB");
}
fs.writeFileSync("/tmp/bi/settle.json", JSON.stringify(settle));
fs.writeFileSync("/tmp/bi/legacy.json", JSON.stringify(legacy));
