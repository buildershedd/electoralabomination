// The district lines of the years whose Congress has no decade bundle of its own, for the
// elections the app starts from: public/mb/c<Congress>.json (plan key -> the plan's bytes).
// The plans come from tools/decades/hist-cd.ts, one Congress at a time.
//   node --experimental-strip-types tools/results/bundle-cd.ts
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HOUSE_RACES } from "../../src/data/congress.ts";
import { congressOf, delegations } from "../../src/engine/raced.ts";
import { planKey } from "../../src/engine/simulate.ts";

// (83, 88, 103, 111 and 113 travel with their decade's bundles; 119 is today's)
const OWN = [83, 103, 111, 113, 119];
let total = 0;
for (const year of Object.keys(HOUSE_RACES).map(Number)) {
  const c = congressOf(year);
  // 2010 sat on the 111th Congress's lines, which the 112th kept
  if (OWN.includes(c) || c === 112) continue;
  const bundle: Record<string, string> = {};
  for (const [id, d] of Object.entries(delegations(year))) {
    if (d.numbered < 2) continue;
    bundle[planKey(id, d.numbered, `c${c}`)] = readFileSync(join("public", "m", id, `r${d.numbered}-c${c}.bin`)).toString("base64");
  }
  const text = JSON.stringify(bundle);
  writeFileSync(join("public", "mb", `c${c}.json`), text);
  total += text.length;
  console.log(`c${c} (${year}): ${Object.keys(bundle).length} states, ${(text.length / 1e6).toFixed(2)} MB`);
}
console.log(`total ${(total / 1e6).toFixed(1)} MB`);
