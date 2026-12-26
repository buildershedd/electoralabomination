// Where Canada's voting units (public/p) are, in longitude and latitude: the map's own US Albers, undone.
//   node tools/gen-ca/units.mjs <out.json>      (needs the repository's node_modules)
import * as d3 from "d3-geo";
import fs from "node:fs";
const albers = d3.geoAlbers().scale(1300).translate([487.5, 305]);
const out = {};
for (const id of "AB BC MB NB NL NS ON PE QC SK NT".split(" ")) {
  const p = JSON.parse(fs.readFileSync(new URL(`../../public/p/${id}.json`, import.meta.url), "utf8"));
  out[id] = p.u.map((r) => albers.invert([r[0] / 10, r[1] / 10]).map((v) => +v.toFixed(5)));
}
fs.writeFileSync(process.argv[2], JSON.stringify(out));
