// Cities, towns and roads for the results map. Natural Earth (public domain):
// populated places (50m) and roads (10m, major and secondary highways).
// Each place gets c (cities) and t (towns) as [x, y, name] in map tenths, least important first,
// with cp / tp (population in thousands) beside them, and r (road runs) with rt (class per run).
// US points use the same Albers USA as the county map. Expanded places use the
// same box fit as tools/prep-admin.py. Run: node tools/prep-reference.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { geoAlbersUsa } from "d3-geo";

const root = new URL("..", import.meta.url).pathname;
const albers = geoAlbersUsa().scale(1300).translate([487.5, 305]);
const ROAD_TYPES = new Set(["Major Highway", "Secondary Highway", "Beltway", "Bypass"]);
// the map's road classes: 0 trunk, 1 major, 2 minor (written as "rt", one per run)
const ROAD_CLASS = { "Major Highway": 0, Beltway: 0, "Secondary Highway": 1, Bypass: 2 };

const geo = JSON.parse(readFileSync(root + "src/data/expandedGeo.json", "utf8"));
const map = JSON.parse(readFileSync(root + "src/data/expandedMap.json", "utf8"));

function ringsOf(geom) {
  const c = geom.coordinates;
  if (geom.type === "Polygon") return c.map((r) => r.map((p) => [p[0], p[1]]));
  if (geom.type === "MultiPolygon") return c.flatMap((poly) => poly.map((r) => r.map((p) => [p[0], p[1]])));
  return [];
}
function bbox(rings) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rings) for (const [x, y] of r) {
    if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}
function pip(x, y, rings) {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}
const places = map.places.map((p) => {
  const ft = geo.features.find((f) => f.properties.abbr === p.id);
  const ll = ringsOf(ft.geometry);
  const xy = p.rings.map((seq) => {
    const ring = [];
    for (let i = 0; i < seq.length; i += 2) ring.push([seq[i] / 10, seq[i + 1] / 10]);
    return ring;
  });
  const lb = bbox(ll);
  const xb = bbox(xy);
  const [lon0, lat0, lon1, lat1] = lb;
  const [x0, y0, x1, y1] = xb;
  const proj = (lon, lat) => [
    ((lon - lon0) / (lon1 - lon0 || 1)) * (x1 - x0) + x0,
    ((lat1 - lat) / (lat1 - lat0 || 1)) * (y1 - y0) + y0,
  ];
  return { id: p.id, ll, lb, proj };
});

function placeAt(lon, lat) {
  let near = null, nd = 0.45 * 0.45;
  for (const p of places) {
    const [x0, y0, x1, y1] = p.lb;
    if (lon < x0 - 0.8 || lon > x1 + 0.8 || lat < y0 - 0.8 || lat > y1 + 0.8) continue;
    if (pip(lon, lat, p.ll)) return p;
    for (const ring of p.ll) for (let i = 0; i < ring.length; i += 4) {
      const d = (ring[i][0] - lon) ** 2 + (ring[i][1] - lat) ** 2;
      if (d < nd) { nd = d; near = p; }
    }
  }
  return near;
}

function dp(pts, eps) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  const eps2 = eps * eps;
  while (stack.length) {
    const [a, b] = stack.pop();
    const ax = pts[a][0], ay = pts[a][1], bx = pts[b][0], by = pts[b][1];
    const dx = bx - ax, dy = by - ay, den = dx * dx + dy * dy;
    let max = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const px = pts[i][0], py = pts[i][1];
      let d2;
      if (!den) d2 = (px - ax) ** 2 + (py - ay) ** 2;
      else {
        let t = ((px - ax) * dx + (py - ay) * dy) / den;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        d2 = (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2;
      }
      if (d2 > max) { max = d2; idx = i; }
    }
    if (idx >= 0 && max > eps2) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  const out = [];
  for (let i = 0; i < pts.length; i++) if (keep[i]) out.push(pts[i]);
  return out;
}
const q = (v) => Math.round(v * 10);
function flat(pts) {
  const s = dp(pts, 0.7);
  if (s.length < 2) return null;
  const a = [];
  for (const [x, y] of s) { a.push(q(x), q(y)); }
  return a;
}

const out = {};
const bucket = (id) => (out[id] ??= { c: [], t: [], r: [] });

const placesFc = JSON.parse(readFileSync("/tmp/ne/places10.geojson", "utf8"));
let cities = 0, towns = 0;
for (const f of placesFc.features) {
  const p = f.properties;
  const lon = p.longitude, lat = p.latitude;
  const pop = p.pop_max || 0;
  const capital = p.adm0cap === 1 || p.featurecla === "Admin-0 capital" || p.featurecla === "Admin-0 region capital";
  const city = pop >= 250000 || (capital && pop >= 20000);
  const town = !city && (pop >= 10000 || (p.featurecla || "").includes("Admin-1"));
  if (!city && !town) continue;
  const name = p.nameascii || p.name;
  if (!name) continue;
  const host = placeAt(lon, lat);
  let xy = null, id = "us";
  if (host) { xy = host.proj(lon, lat); id = host.id; }
  else {
    const a = albers([lon, lat]);
    if (!a) continue;
    // keep the insets and the lower 48 frame, drop the empty ocean
    if (a[0] < -80 || a[0] > 1100 || a[1] < -40 || a[1] > 700) continue;
    xy = a;
  }
  const b = bucket(id);
  b[city ? "c" : "t"].push([q(xy[0]), q(xy[1]), name]);
  // population in thousands, beside each point, so the map sizes places by it
  (b[city ? "cp" : "tp"] ??= []).push(Math.round(pop / 1000));
  if (city) cities++; else towns++;
}

const roads = JSON.parse(readFileSync("/tmp/ne/roads.geojson", "utf8"));
let segs = 0;
for (const f of roads.features) {
  if (!ROAD_TYPES.has(f.properties.type)) continue;
  const line = f.geometry?.type === "LineString" ? [f.geometry.coordinates] : f.geometry?.type === "MultiLineString" ? f.geometry.coordinates : [];
  for (const coords of line) {
    // split into runs that share a host (one expanded place, or the US)
    let run = [];
    let hostId = undefined;
    const flush = () => {
      if (run.length >= 2) {
        const flatRun = flat(run);
        if (flatRun) {
          const b = bucket(hostId);
          b.r.push(flatRun);
          (b.rt ??= []).push(ROAD_CLASS[f.properties.type] ?? 2);
          segs++;
        }
      }
      run = [];
    };
    for (const [lon, lat] of coords) {
      const host = placeAt(lon, lat);
      let xy = null, id = null;
      if (host) { xy = host.proj(lon, lat); id = host.id; }
      else {
        const a = albers([lon, lat]);
        if (a && a[0] > -80 && a[0] < 1100 && a[1] > -40 && a[1] < 700) { xy = a; id = "us"; }
      }
      if (!xy || id !== hostId) { flush(); hostId = id; if (xy) run.push(xy); }
      else {
        const prev = run[run.length - 1];
        if (prev && (prev[0] - xy[0]) ** 2 + (prev[1] - xy[1]) ** 2 > 80 * 80) flush();
        hostId = id;
        run.push(xy);
      }
    }
    flush();
  }
}
writeFileSync(root + "public/reference.json", JSON.stringify(out));
const bytes = readFileSync(root + "public/reference.json").length;
const ids = Object.keys(out);
console.log(`cities ${cities} towns ${towns} road runs ${segs} places ${ids.length} ${(bytes / 1e6).toFixed(2)} MB`);
console.log(ids.map((id) => `${id} c${out[id].c.length} t${out[id].t.length} r${out[id].r.length}`).join("\n"));
