// Draws the district maps the older and projected decades need that don't exist yet
// (tools/decades/jobs.ts), the same way tools/premake.ts draws today's: public/m/<ID>/<n>.bin.
// The maps are drawn on today's precincts and population (the past decades' populations exist
// only by state); the 435-seat House of 1930s-2010s uses the real maps (hist-cd.ts) instead.
//   node --max-old-space-size=3000 --experimental-strip-types tools/decades/premake-decades.ts <shard> <shards> [maxN] [decade]
// With a decade, only that one's maps of the 50 states (Expanded maps draw theirs in the app now).
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { ENTITIES } from "../../src/data/base.ts";
import { REDISTRICTING_2021 } from "../../src/data/redistricting.ts";
import { MAP_LEAN } from "../../src/engine/defaults.ts";
import { decodeGeo, decodeUnits, type Units } from "../../src/engine/geo.ts";
import { buildPlan } from "../../src/engine/redistrict.ts";
import { encodePlan, partsFromPlan } from "../../src/engine/premade.ts";
import { decadeJobs } from "./jobs.ts";

const [shardS, shardsS, maxS, only] = process.argv.slice(2);
const shard = Number(shardS ?? 0);
const shards = Number(shardsS ?? 1);
const maxN = Number(maxS ?? 1e9);
const pub = "public";
const geo = decodeGeo(JSON.parse(readFileSync(join(pub, "geo.json"), "utf8")));
const unitsCache = new Map<string, Units | null>();
function unitsFor(id: string): Units | null {
  if (unitsCache.has(id)) return unitsCache.get(id)!;
  const e = ENTITIES.find((x) => x.id === id)!;
  const f = join(pub, "p", `${id}.json`);
  const u = existsSync(f) ? decodeUnits(geo, e.fips ?? `X${id}`, JSON.parse(readFileSync(f, "utf8"))) : null;
  unitsCache.set(id, u);
  return u;
}
const want = new Map<string, { id: string; n: number }>();
for (const j of decadeJobs()) if ((!only || (j.decade === only && !j.expanded)) && j.n >= 2 && j.n <= maxN && !existsSync(join(pub, "m", j.id, `${j.n}.bin`))) want.set(`${j.id}|${j.n}`, { id: j.id, n: j.n });
let jobs = [...want.values()];
const cost = (j: { id: string; n: number }) => {
  const u = unitsFor(j.id);
  return u ? (u.n + 4 * j.n) * Math.log2(j.n + 1) : 0;
};
jobs.sort((a, b) => cost(a) - cost(b));
jobs = jobs.filter((_, i) => i % shards === shard);
console.log(`shard ${shard}/${shards}: ${jobs.length} maps`);
const t0 = Date.now();
let done = 0;
for (const j of jobs) {
  const u = unitsFor(j.id);
  if (!u) continue;
  const out = join(pub, "m", j.id, `${j.n}.bin`);
  if (existsSync(out)) continue;
  const r = REDISTRICTING_2021[j.id];
  const sign = r?.drawer === "D" ? 1 : r?.drawer === "R" ? -1 : 0;
  const t = Date.now();
  const plan = buildPlan(geo, u, j.n, sign, sign ? MAP_LEAN : 0, `${j.id}|${j.n}|${sign}`);
  mkdirSync(join(pub, "m", j.id), { recursive: true });
  writeFileSync(out, encodePlan(partsFromPlan(plan, u)));
  done++;
  console.log(`${j.id} ${j.n}: ${Date.now() - t} ms [${done}/${jobs.length}, ${Math.round((Date.now() - t0) / 1000)} s]`);
}
