import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ENTITIES, BUILTIN_PARTIES } from "../../src/data/base.ts";
import { Simulator, planKey } from "../../src/engine/simulate.ts";
import { DEFAULT_SETTINGS, sizePresets } from "../../src/engine/defaults.ts";
import { house2026 } from "../../src/data/midterm2026.ts";
import { decodePlan, wholePlan } from "../../src/engine/premade.ts";
import { existsSync } from "node:fs";
import { huntingtonHill } from "../../src/engine/apportion.ts";
import { decodeGeo, decodeUnits, countyUnits, type Units } from "../../src/engine/geo.ts";
import { buildGraph, buildPlan, type Plan } from "../../src/engine/redistrict.ts";
import type { Settings } from "../../src/engine/types.ts";

const geo = decodeGeo(JSON.parse(readFileSync(new URL("../../public/geo.json"), "utf8")));
const units = new Map<string, Units>();
const byId = new Map<string, Units>();
for (const e of ENTITIES)
  if (e.fips) {
    const u = decodeUnits(geo, e.fips, JSON.parse(readFileSync(new URL(`../../public/p/${e.id}.json`), "utf8")));
    units.set(e.fips, u);
    byId.set(e.id, u);
  } else if (e.kind === "expanded" && existsSync(new URL(`../../public/p/${e.id}.json`)))
    byId.set(e.id, decodeUnits(geo, `X${e.id}`, JSON.parse(readFileSync(new URL(`../../public/p/${e.id}.json`), "utf8"))));
const cache = new Map<string, Plan>();
let lenient = false;
const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
sim.geo = geo;
// the premade plans, read from the bundles exactly as the app fetches them
const premade = (place: string, n: number, real: boolean) => new URL(`../../public/m/${place}/${real ? "r" : ""}${n}.bin`);
const bundleCache = new Map<string, Record<string, string>>();
const bundle = (group: string) => {
  if (!bundleCache.has(group)) bundleCache.set(group, JSON.parse(readFileSync(new URL(`../../public/mb/${group}.json`), "utf8")));
  return bundleCache.get(group)!;
};
sim.plans = {
  get(place, n, real, group) {
    const u = byId.get(place);
    if (!u) return undefined;
    const k = planKey(place, n, real);
    if (!cache.has(k)) {
      if (n <= 1) cache.set(k, wholePlan(u, k));
      else {
        let b64 = group ? bundle(group)[k] : undefined;
        if (b64?.startsWith("@")) b64 = bundle(b64.slice(1))[k]; // kept in another bundle (tools/dedupe-bundles.ts)
        if (!b64) {
          // Expanded bundles still describe the old 21-place apportionment, so a new seat count is not an error here.
          if (lenient || (typeof group === "string" && /(?:^|-)x\d/.test(group))) return undefined;
          assert.ok(b64, `no plan ${k} in bundle ${group}`);
        }
        const bin = atob(b64!);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        cache.set(k, decodePlan(bytes.buffer, u, k));
      }
    }
    return { plan: cache.get(k)!, units: u };
  },
  has(place, n) {
    if (!byId.has(place)) return false;
    if (n <= 1) return true;
    return existsSync(premade(place, n, false));
  },
};
const S = (o: Partial<Settings>): Settings => ({ ...DEFAULT_SETTINGS, ...o });

import { unitDistricts } from "../../src/engine/redistrict.ts";
import { encodeAssign } from "../../src/engine/borders.ts";
import { writeFileSync } from "node:fs";
const r=sim.run({...DEFAULT_SETTINGS,baseline:"2026",year:2026,chamber:"house",houseSize:435,system:"fptp"} as any);
const want=r.entities.filter((e)=>e.id!=="DC").map((e)=>e.id), sign=Number(process.argv[2]);
const out:any={};const t=Date.now();
for(const id of want){const e=r.entities.find((x)=>x.id===id)!;const u=byId.get(id)!;if(e.total<2)continue;
  // @ts-ignore
  const plan=buildPlan(geo,u,e.total,sign,1,"k"+id,2);out[id]={keys:Object.keys(plan),plan:{...plan}};out[id]=encodeAssign(e.total,unitDistricts(plan,u.n));}
writeFileSync(`data/plans${sign}.json`,JSON.stringify(out));console.log(Object.keys(out).length,(Date.now()-t)/1000);
