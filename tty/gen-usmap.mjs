// Raster of the Albers USA state map for the terminal theme.
// Source: us-atlas states-albers-10m (already projected, Alaska and Hawaii inset).
// Writes tty/src/usmap.h. `make` does not need Node after that.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const NAME = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA",
  Colorado: "CO", Connecticut: "CT", Delaware: "DE", "District of Columbia": "DC",
  Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL",
  Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA",
  Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN",
  Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV",
  "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY",
  "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK",
  Oregon: "OR", Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC",
  "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT",
  Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY",
};

const W = 180;
const H = 56;
const here = dirname(fileURLToPath(import.meta.url));
const topo = JSON.parse(readFileSync(join(here, "../node_modules/us-atlas/states-albers-10m.json"), "utf8"));
const { scale, translate } = topo.transform;

function arcPoints(idx) {
  const rev = idx < 0;
  const arc = topo.arcs[rev ? ~idx : idx];
  let x = 0, y = 0;
  const pts = arc.map(([dx, dy]) => {
    x += dx;
    y += dy;
    return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
  });
  if (rev) pts.reverse();
  return pts;
}

function ringsOf(geom) {
  const polys = geom.type === "Polygon" ? [geom.arcs] : geom.arcs;
  const rings = [];
  for (const poly of polys) {
    for (const ring of poly) {
      const pts = [];
      for (const idx of ring) {
        const a = arcPoints(idx);
        if (pts.length && a.length) a.shift();
        pts.push(...a);
      }
      if (pts.length > 2) rings.push(pts);
    }
  }
  return rings;
}

function areaOf(rings) {
  let a = 0;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      a += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
    }
  }
  return Math.abs(a);
}

const states = topo.objects.states.geometries.map((g) => {
  const id = NAME[g.properties.name];
  if (!id) throw new Error("no id for " + g.properties.name);
  const rings = ringsOf(g);
  return { id, rings, area: areaOf(rings) };
}).sort((a, b) => b.area - a.area);

let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
for (const s of states) {
  for (const ring of s.rings) {
    for (const [x, y] of ring) {
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  }
}
const padX = (x1 - x0) * 0.012;
const padY = (y1 - y0) * 0.02;
x0 -= padX; x1 += padX; y0 -= padY; y1 += padY;

const grid = new Uint8Array(W * H);
const ids = [""];

function stamp(idByte, col, row) {
  if (col < 0 || row < 0 || col >= W || row >= H) return;
  grid[row * W + col] = idByte;
}

for (const s of states) {
  const idByte = ids.length;
  ids.push(s.id);
  const edges = [];
  let sx = 0, sy = 0, n = 0;
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  for (const ring of s.rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      edges.push([a[0], a[1], b[0], b[1]]);
      sx += a[0]; sy += a[1]; n++;
      if (a[0] < minx) minx = a[0];
      if (a[1] < miny) miny = a[1];
      if (a[0] > maxx) maxx = a[0];
      if (a[1] > maxy) maxy = a[1];
    }
  }
  for (let row = 0; row < H; row++) {
    const y = y0 + (row + 0.5) * (y1 - y0) / H;
    const xs = [];
    for (const [ax, ay, bx, by] of edges) {
      if ((ay <= y && by > y) || (by <= y && ay > y)) {
        const t = (y - ay) / (by - ay);
        xs.push(ax + t * (bx - ax));
      }
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      let c0 = Math.floor((xs[i] - x0) / (x1 - x0) * W);
      let c1 = Math.floor((xs[i + 1] - x0) / (x1 - x0) * W);
      if (c0 < 0) c0 = 0;
      if (c1 >= W) c1 = W - 1;
      for (let c = c0; c <= c1; c++) grid[row * W + c] = idByte;
    }
  }
  let count = 0;
  for (let i = 0; i < grid.length; i++) if (grid[i] === idByte) count++;
  if (count < 2 && n) {
    const cx = (minx + maxx) / 2;
    const cy = (miny + maxy) / 2;
    const col = Math.max(0, Math.min(W - 2, Math.floor((cx - x0) / (x1 - x0) * W)));
    const row = Math.max(0, Math.min(H - 1, Math.floor((cy - y0) / (y1 - y0) * H)));
    stamp(idByte, col, row);
    stamp(idByte, col + 1, row);
  }
  s.byte = idByte;
}

const labR = new Array(ids.length).fill(0);
const labC = new Array(ids.length).fill(0);
for (let k = 1; k < ids.length; k++) {
  let sr = 0, sc = 0, n = 0;
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      if (grid[r * W + c] === k) { sr += r; sc += c; n++; }
    }
  }
  if (n) {
    labR[k] = Math.round(sr / n);
    labC[k] = Math.max(0, Math.round(sc / n) - 1);
  }
}

let body = "";
for (let r = 0; r < H; r++) {
  const row = [];
  for (let c = 0; c < W; c++) row.push(grid[r * W + c]);
  body += "  " + row.join(",") + ",\n";
}

const idList = ids.map((id) => `"${id}"`).join(", ");
const out = `/* Generated by tty/gen-usmap.mjs from us-atlas states-albers-10m. Do not edit by hand. */
#ifndef EA_USMAP_H
#define EA_USMAP_H

#define USMAP_W ${W}
#define USMAP_H ${H}
#define USMAP_N ${ids.length - 1}

/* 0 is empty water. Any other byte indexes USMAP_ID. */
static const char USMAP_ID[][3] = { ${idList} };
static const unsigned char USMAP_LABR[] = { ${labR.join(",")} };
static const unsigned char USMAP_LABC[] = { ${labC.join(",")} };
static const unsigned char USMAP[USMAP_H * USMAP_W] = {
${body}};

#endif
`;

writeFileSync(join(here, "src/usmap.h"), out);
let preview = "";
for (let r = 0; r < H; r++) {
  let line = "";
  for (let c = 0; c < W; c += 2) {
    const a = grid[r * W + c];
    line += a ? "#" : " ";
  }
  preview += line.replace(/\s+$/, "") + "\n";
}
process.stdout.write(preview);
console.error("states", ids.length - 1, "bytes", grid.length);
const missing = [];
for (let k = 1; k < ids.length; k++) {
  let n = 0;
  for (let i = 0; i < grid.length; i++) if (grid[i] === k) n++;
  if (n < 2) missing.push(ids[k] + ":" + n);
}
console.error("thin", missing.join(" ") || "none");
