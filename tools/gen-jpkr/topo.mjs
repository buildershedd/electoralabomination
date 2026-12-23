// GeoJSON of whole-number coordinates → TopoJSON with shared borders (npm i topojson-server).
import { topology } from "topojson-server"; import fs from "node:fs";
const t = topology({ p: JSON.parse(fs.readFileSync(process.argv[2])) });
fs.writeFileSync(process.argv[3], JSON.stringify(t)); console.log(t.arcs.length, t.objects.p.geometries.length);
