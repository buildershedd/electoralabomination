// The 2024 constituencies in the map's own units (×10, as public/xd stores rings), for split.py.
// /tmp/bi/fit.json is the British Isles map's fit (k, tx, ty) from tools/gen-bi-parishes.
import * as d3 from "/home/claude/ea3/node_modules/d3-geo/src/index.js";
import fs from "node:fs";
const ukProj = d3.geoAlbers().parallels([50, 59]).rotate([5, 0]).center([0, 54.2]).scale(4000).translate([0, 0]);
const { k, tx, ty } = JSON.parse(fs.readFileSync("/tmp/bi/fit.json", "utf8"));
const out = [];
for (const o of [0, 200, 400, 600]) {
  for (const f of JSON.parse(fs.readFileSync(`/tmp/ukc/c${o}.json`, "utf8")).features) {
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    const mu = polys.map((poly) => poly.map((ring) => ring.map(([lon, lat]) => { const [x, y] = ukProj([lon, lat]); return [+((x * k + tx) * 10).toFixed(2), +((y * k + ty) * 10).toFixed(2)]; })));
    out.push({ code: f.properties.PCON24CD, name: f.properties.PCON24NM, polys: mu });
  }
}
out.sort((a, b) => (a.code < b.code ? -1 : 1));
fs.writeFileSync("/tmp/wards/con_mu.json", JSON.stringify(out));
console.log(out.length);
