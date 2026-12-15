// Packs the premade plans (public/m/<ID>/<n>.bin, r<n>.bin) into one JSON file per
// House setting (see planGroup): public/mb/<group>.json = { "<ID>|<n>[|real]": base64 }.
// The host serves at most 512 files, and each setting then loads in one fetch.
//   node --experimental-strip-types tools/bundle-plans.ts
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ENTITIES } from "../src/data/base.ts";
import { huntingtonHill } from "../src/engine/apportion.ts";
import { planGroup, sizePresets } from "../src/engine/defaults.ts";
import { planKey } from "../src/engine/simulate.ts";
import { DECADES, realDistricts } from "../src/data/decades.ts";
import { decadeJobs } from "./decades/jobs.ts";

const pub = "public";
const out = join(pub, "mb");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const states = ENTITIES.filter((e) => e.kind === "state").map((e) => [e.id, e.pop] as const);
const at435 = huntingtonHill(Object.fromEntries(states), 435);
let total = 0;
let missing = 0;
for (const expanded of [false, true]) {
  const pops = Object.fromEntries(ENTITIES.filter((e) => e.kind === "state" || (expanded && e.kind === "expanded")).map((e) => [e.id, e.pop]));
  for (const p of sizePresets(expanded)) {
    const house = huntingtonHill(pops, Math.max(Object.keys(pops).length, p.n));
    for (const full of [true, false]) {
      const group = planGroup(expanded, p.n, full);
      if (!group) continue;
      const bundle: Record<string, string> = {};
      for (const [id, n0] of Object.entries(house)) {
        const n = full ? n0 : Math.ceil(n0 / 2);
        if (n < 2) continue;
        const real = !expanded && p.n === 435 && n === at435[id];
        const f = join(pub, "m", id, `${real ? "r" : ""}${n}.bin`);
        if (!existsSync(f)) {
          missing++;
          continue;
        }
        bundle[planKey(id, n, real)] = readFileSync(f).toString("base64");
      }
      const text = JSON.stringify(bundle);
      writeFileSync(join(out, `${group}.json`), text);
      total += text.length;
      console.log(`${group} (${expanded ? "Expanded" : "50 states"}, ${p.n} seats, ${full ? "all" : "half"} districts): ${Object.keys(bundle).length} places, ${(text.length / 1e6).toFixed(2)} MB`);
    }
  }
}
// the older and projected decades: d<decade>-<group>.json
const byGroup = new Map<string, Record<string, string>>();
for (const j of decadeJobs()) {
  const name = `d${j.decade}-${j.expanded ? "x" : "s"}${j.preset}${j.full ? "f" : "h"}`;
  const bundle = byGroup.get(name) ?? {};
  byGroup.set(name, bundle);
  const congress = DECADES[j.decade].congress;
  const real = !j.expanded && j.full && j.preset === 2 && congress;
  if (real) {
    const n = realDistricts(j.decade, j.id, j.n);
    if (n < 2) continue;
    const f = join(pub, "m", j.id, `r${n}-c${congress}.bin`);
    if (existsSync(f)) {
      bundle[planKey(j.id, n, `c${congress}`)] = readFileSync(f).toString("base64");
      continue;
    }
  }
  if (j.n < 2) continue;
  const f = join(pub, "m", j.id, `${j.n}.bin`);
  if (!existsSync(f)) {
    missing++;
    continue;
  }
  bundle[planKey(j.id, j.n, false)] = readFileSync(f).toString("base64");
}
for (const [name, bundle] of byGroup) {
  const text = JSON.stringify(bundle);
  writeFileSync(join(out, `${name}.json`), text);
  total += text.length;
}
console.log(`total ${(total / 1e6).toFixed(1)} MB; ${missing} plans missing`);
