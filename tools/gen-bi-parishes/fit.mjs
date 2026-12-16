import * as d3 from "d3-geo";
import fs from "node:fs";
const ROOT = "/home/claude/electoralabomination";
const ukProj = d3.geoAlbers().parallels([50, 59]).rotate([5, 0]).center([0, 54.2]).scale(4000).translate([0, 0]);
const src = JSON.parse(fs.readFileSync("/tmp/bi/bi_src.json", "utf8"));
const xd = Object.fromEntries(["EN", "CW", "WL", "SL", "NI", "IE"].map((id) => [id, JSON.parse(fs.readFileSync(`${ROOT}/public/xd/${id}.json`, "utf8"))]));
function ringsCentre(rings) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rings) for (let i = 0; i < r.length; i += 2) { const x = r[i] / 10, y = r[i + 1] / 10; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [(x0 + x1) / 2, (y0 + y1) / 2, 0];
}
function pbounds(g) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const rec = (a) => { if (typeof a[0] === "number") { const p = ukProj(a); x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); } else a.forEach(rec); };
  rec(g.coordinates);
  return [[x0, y0], [x1, y1]];
}
const pairs = [];
for (const id of ["EN", "CW", "WL", "NI"]) {
  const groups = new Map();
  for (const f of src[id]) {
    const h = id === "CW" ? "Cornwall" : f.hint;
    if (!h) continue;
    const b = pbounds(f.geom);
    const g = groups.get(h) ?? { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    g.x0 = Math.min(g.x0, b[0][0]); g.y0 = Math.min(g.y0, b[0][1]); g.x1 = Math.max(g.x1, b[1][0]); g.y1 = Math.max(g.y1, b[1][1]); groups.set(h, g);
  }
  for (const [name, rings] of xd[id].c) {
    const g = groups.get(name);
    if (!g) continue;
    const [x, y, area] = ringsCentre(rings);
    pairs.push([(g.x0 + g.x1) / 2, (g.y0 + g.y1) / 2, x, y, id, name, area]);
  }
}
// x' = k*x + tx, y' = k*y + ty, least squares
let n = pairs.length, sx = 0, sy = 0, sX = 0, sY = 0, sxx = 0, sxX = 0;
for (const [x, y, X, Y] of pairs) { sx += x; sy += y; sX += X; sY += Y; sxx += x * x + y * y; sxX += x * X + y * Y; }
const k = (sxX - (sx * sX + sy * sY) / n) / (sxx - (sx * sx + sy * sy) / n);
const tx = (sX - k * sx) / n, ty = (sY - k * sy) / n;
let worst = 0, sum = 0;
for (const [x, y, X, Y, id, name] of pairs) { const e = Math.hypot(k * x + tx - X, k * y + ty - Y); sum += e; if (e > worst) worst = e; if (e > 1.5) console.log("off", id, name, e.toFixed(2)); }
console.log({ n, k, tx, ty, meanErr: sum / n, worst });
fs.writeFileSync("/tmp/bi/fit.json", JSON.stringify({ k, tx, ty }));
