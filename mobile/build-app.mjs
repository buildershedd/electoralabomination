// Fill the Android app with the built site, for offline use.
//
//   node build-app.mjs <built site folder>
//
// Copies the static site (the folder the web build writes: index.html, assets/, geo.json and the
// data folders) into www/, leaving out m/ (an old copy of the plan bundles the app no longer
// reads), and downloads every theme's web fonts from Google Fonts into www/gf/ so the app needs no
// connection: in the app the themes load gf/<fontFile>.css instead (src/theme/themes.ts). Only the
// Latin, Cyrillic, Greek, Hebrew and Vietnamese subsets are kept; Japanese and Korean text uses the
// phone's own fonts. Then `npx cap sync android` copies www/ into the Android project.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const site = resolve(process.argv[2] ?? "../dist");
const themesTs = resolve(process.argv[3] ?? join(site, "../src/theme/themes.ts"));
if (!existsSync(join(site, "index.html"))) throw new Error(`no built site at ${site}`);
const www = resolve("www");
rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });
for (const name of readdirSync(site)) {
  if (name === "m") continue;
  cpSync(join(site, name), join(www, name), { recursive: true });
}
// the rename film plays on the website only
for (const f of ["rename.webm", "rename.mp4"]) rmSync(join(www, "intro", f), { force: true });

// fonts
const { THEMES, googleFontsUrl, fontFile } = await import(pathToFileURL(themesTs).href);
const KEEP = new Set(["latin", "latin-ext", "cyrillic", "cyrillic-ext", "greek", "greek-ext", "hebrew", "vietnamese"]);
const UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36";
const get = (url, out) => execFileSync("curl", ["-sSfL", "-A", UA, ...(out ? ["-o", out] : []), url], { encoding: out ? undefined : "utf8", maxBuffer: 64 << 20 });
mkdirSync(join(www, "gf", "files"), { recursive: true });
const sets = new Map();
for (const th of THEMES) if (th.fonts.length) sets.set(fontFile(th.fonts), th.fonts);
let files = 0;
for (const [name, fonts] of sets) {
  const css = get(googleFontsUrl(fonts));
  const blocks = css.split(/(?=\/\*\s*[\w-]+\s*\*\/)/);
  let out = "";
  for (const b of blocks) {
    const sub = /^\/\*\s*([\w-]+)\s*\*\//.exec(b)?.[1];
    if (!sub || !KEEP.has(sub)) continue;
    out += b.replace(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g, (_, url) => {
      const file = createHash("sha1").update(url).digest("hex").slice(0, 16) + ".woff2";
      const path = join(www, "gf", "files", file);
      if (!existsSync(path)) {
        get(url, path);
        files++;
      }
      return `url(files/${file})`;
    });
  }
  writeFileSync(join(www, "gf", `${name}.css`), out);
}
const size = (dir) => readdirSync(dir).reduce((a, f) => { const p = join(dir, f); const s = statSync(p); return a + (s.isDirectory() ? size(p) : s.size); }, 0);
console.log(`www: ${(size(www) / 1048576).toFixed(0)} MB, ${sets.size} font sets, ${files} font files`);
