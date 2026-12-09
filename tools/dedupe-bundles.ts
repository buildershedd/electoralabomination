// Many premade plans sit in several bundles (the same state, seat count and map in several decades
// or settings). This keeps each plan once: a repeat becomes "@<group>", meaning "this key's plan is
// in mb/<group>.json". Loaders follow the pointer (state/geostore.ts, mac/core/data.ts). Run after
// any tool that writes public/mb:
//   node --experimental-strip-types tools/dedupe-bundles.ts
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

const dir = join("public", "mb");
const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
// the 2020s bundles first, so the plans most people load live in the bundles they load anyway
files.sort((a, b) => Number(/^d\d{4}-/.test(a)) - Number(/^d\d{4}-/.test(b)) || a.localeCompare(b));
const home = new Map<string, string>(); // key + content hash → the group holding it
let saved = 0;
for (const f of files) {
  const group = f.slice(0, -5);
  const path = join(dir, f);
  const before = readFileSync(path, "utf8");
  const obj = JSON.parse(before) as Record<string, string>;
  for (const [k, v] of Object.entries(obj)) {
    if (v.startsWith("@")) continue;
    const id = `${k}#${createHash("sha1").update(v).digest("hex")}`;
    const at = home.get(id);
    if (at) obj[k] = `@${at}`;
    else home.set(id, group);
  }
  const after = JSON.stringify(obj);
  saved += before.length - after.length;
  if (after !== before) writeFileSync(path, after);
}
console.log(`deduped ${files.length} bundles, ${(saved / 1048576).toFixed(1)} MB saved`);
