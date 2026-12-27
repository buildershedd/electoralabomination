// The web's built-in themes as JSON for the Android app, so there is one definition of each.
// Run: node --experimental-strip-types native/android/themes.mjs <out.json>
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { BUILTIN } from "../../src/theme/builtin.ts";

const out = process.argv[2];
if (!out) throw new Error("usage: themes.mjs <out.json>");
mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
writeFileSync(out, JSON.stringify(BUILTIN));
console.log(`${BUILTIN.length} themes → ${out}`);
