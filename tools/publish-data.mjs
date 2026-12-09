// Publishes the big data folders to the data repo, served by GitHub Pages, so the website deploys
// without them (see VITE_DATA_BASE in .env.production and dataFetch in src/state/geostore.ts).
//
//   node tools/publish-data.mjs [repo URL] [version folder]
//
// Defaults: https://github.com/buildershedd/electoralabomination-data.git, folder v1. The files go
// into <folder>/ on the repo's main branch; Pages serves them at
// https://buildershedd.github.io/electoralabomination-data/<folder>/. Bump the folder (v2, …) when a
// data format changes, and point .env.production at it, so older deploys keep their own data.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const repo = process.argv[2] ?? "https://github.com/buildershedd/electoralabomination-data.git";
const folder = process.argv[3] ?? "v1";
const DIRS = ["mb", "g", "p", "xd", "h"];

const git = (cwd, ...args) => execFileSync("git", args, { cwd, stdio: "inherit" });
const work = mkdtempSync(join(tmpdir(), "ea-data-"));
try {
  try {
    git(work, "clone", "--depth", "1", repo, ".");
  } catch {
    // an empty new repo: start it here
    git(work, "init", "-b", "main");
    git(work, "remote", "add", "origin", repo);
  }
  const out = join(work, folder);
  rmSync(out, { recursive: true, force: true });
  for (const d of DIRS) {
    const src = join("public", d);
    if (existsSync(src)) cpSync(src, join(out, d), { recursive: true });
  }
  // Pages: serve files as they are (no Jekyll), and say what this is
  writeFileSync(join(work, ".nojekyll"), "");
  writeFileSync(
    join(work, "README.md"),
    "# Electoral Abomination data\n\nMap data for the Electoral Abomination website (district plans, precinct shapes and units, expanded divisions, past county votes), served by GitHub Pages. Published by `tools/publish-data.mjs` in the app repo; don't edit by hand.\n",
  );
  git(work, "add", "-A");
  try {
    git(work, "commit", "-q", "-m", `Publish data (${folder})`);
  } catch {
    console.log("nothing changed");
  }
  git(work, "push", "-q", "origin", "HEAD:main");
  console.log(`published ${DIRS.join(", ")} to ${repo} (${folder}/)`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
