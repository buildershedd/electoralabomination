// Build the static site the Android app carries (and the artifact page): esbuild bundles the repo's
// src/ with a static entry (web/main.tsx) and a stand-in for the picture-pack server functions
// (web/packs.functions.ts and web/spacexsi.functions.ts: a static page has no server), then copies the data from public/.
//
//   node build-web.mjs            -> mobile/dist
import { build, transform } from "esbuild";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const SRC = join(root, "src");
const PUB = join(root, "public");
const DIST = join(here, "dist");
rmSync(DIST, { recursive: true, force: true });
mkdirSync(join(DIST, "assets"), { recursive: true });

const staticPacks = {
  name: "static-packs",
  setup(b) {
    b.onResolve({ filter: /packs\.functions(\.ts)?$/ }, () => ({ path: join(here, "web/packs.functions.ts") }));
    b.onResolve({ filter: /spacexsi\.functions(\.ts)?$/ }, () => ({ path: join(here, "web/spacexsi.functions.ts") }));
  },
};
// src/ finds React in the repo root; web/main.tsx finds the copy in mobile/node_modules.
// Two copies leave the dispatcher null and the app renders a blank page.
const oneReact = {
  name: "one-react",
  setup(b) {
    const dir = join(here, "node_modules");
    b.onResolve({ filter: /^react(-dom)?(\/|$)/ }, (args) => {
      if (args.pluginData === "one-react") return null;
      return b.resolve(args.path, { resolveDir: dir, kind: args.kind, pluginData: "one-react" });
    });
  },
};
const t0 = Date.now();
const res = await build({
  entryPoints: [join(here, "web/main.tsx")],
  outfile: join(DIST, "assets/app.js"),
  bundle: true,
  format: "esm",
  platform: "browser",
  target: ["es2020", "safari15"],
  jsx: "automatic",
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
  nodePaths: [join(here, "node_modules")],
  plugins: [oneReact, staticPacks],
  metafile: true,
  logLevel: "warning",
});
copyFileSync(join(PUB, "geo.json"), join(DIST, "geo.json"));
for (const f of ["settle.json", "reference.json", "favicon.svg", "favicon.png", "apple-touch-icon.png", "us-flag.svg"]) if (existsSync(join(PUB, f))) copyFileSync(join(PUB, f), join(DIST, f));
// the data the app fetches (not m/: the plan bins, already packed into mb/)
for (const d of ["p", "g", "mb", "h", "pre", "xd", "w", "flags", "fonts", "icons", "night", "tty", "logos", "cand", "sfx", "weekly"]) if (existsSync(join(PUB, d))) cpSync(join(PUB, d), join(DIST, d), { recursive: true });
// the intro: the apps' own engine plays the WebM, so the MP4 (for Safari) stays on the site
cpSync(join(PUB, "intro"), join(DIST, "intro"), { recursive: true, filter: (f) => !f.endsWith(".mp4") });
const CSS = ["ballot.css", "styles.css", "themes.css", "themes-platform.css", "themes-retro.css", "themes-kit.css", "themes-hig.css", "themes-win.css", "themes-wizard.css", "themes-editor.css", "themes-mobile.css", "themes-chrome.css", "themes-android.css", "themes-menus.css", "themes-stage.css", "themes-night.css", "themes-altnet.css", "themes-aero.css", "themes-bars.css", "themes-redmond.css", "themes-material.css", "themes-marshmallow.css", "themes-holo.css", "themes-fluent.css", "themes-metro.css", "themes-aqua.css", "themes-liquid.css", "themes-carbon.css", "layouts.css", "themes-prefs.css", "themes-layouts.css", "intro.css"];
const css = await transform(CSS.map((f) => readFileSync(join(SRC, f), "utf8").replace(/^@import[^;]*;\s*$/gm, "")).join("\n"), { loader: "css", minify: true, target: ["chrome123", "safari17.5", "firefox120"] });
writeFileSync(join(DIST, "assets/app.css"), css.code);
copyFileSync(join(here, "web/index.html"), join(DIST, "index.html"));
const kb = (f) => (statSync(join(DIST, f)).size / 1024).toFixed(0) + " KB";
console.log(`built in ${Date.now() - t0} ms: app.js ${kb("assets/app.js")}, app.css ${kb("assets/app.css")}, ${Object.keys(res.metafile.inputs).length} modules`);
