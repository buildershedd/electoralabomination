// Bundles the Mac app's engine (core.ts and the shared web code) into one script for JavaScriptCore.
import { fileURLToPath } from "node:url";
import path from "node:path";
// (esbuild comes with mobile/ where the repository's root has none)
const { build } = await import("esbuild").catch(() => import("../../mobile/node_modules/esbuild/lib/main.js"));
const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ?? path.join(here, "../ElectoralAbomination/Resources/core.js");
await build({
  entryPoints: [path.join(here, "core.ts")],
  bundle: true,
  format: "iife",
  target: process.argv[3] ?? "safari17",
  outfile: out,
  alias: { react: path.join(here, "react-shim.ts") },
  loader: { ".json": "json" },
  logLevel: "warning",
  minify: true,
  legalComments: "none",
  // The repo's package.json says sideEffects: false, which would drop env.ts (the JavaScriptCore shims).
  ignoreAnnotations: true,
});
console.log("core.js →", out);
