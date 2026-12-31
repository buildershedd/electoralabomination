// The Mac updaters' swap (desktop/swap.cjs): a failed step must never cost an installed app.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const { swapScript } = createRequire(import.meta.url)("../desktop/swap.cjs");

function run(copy: string, inPlace: boolean) {
  const root = mkdtempSync(join(tmpdir(), "swap-"));
  const app = (name: string, text: string) => {
    mkdirSync(join(root, name), { recursive: true });
    writeFileSync(join(root, name, "who"), text);
    return join(root, name);
  };
  const bundle = app("electoral abomination.app", "old");
  const fresh = app("work/unpacked/elabs.app", "new");
  const dest = inPlace ? bundle : join(root, "elabs.app");
  const script = join(root, "swap.sh");
  writeFileSync(script, swapScript({ pid: 2 ** 30, fresh, dest, bundle, dir: join(root, "work"), copy, open: "true" }));
  try {
    execFileSync("/bin/sh", [script]);
  } catch {
    /* a failed swap ends with an error */
  }
  const read = (p: string) => (existsSync(join(p, "who")) ? readFileSync(join(p, "who"), "utf8") : null);
  const result = { dest: read(dest), bundle: read(bundle) };
  rmSync(root, { recursive: true, force: true });
  return result;
}

test("a swap puts the new app in place and removes the old name", () => {
  assert.deepEqual(run("cp -R", false), { dest: "new", bundle: null });
  assert.deepEqual(run("cp -R", true), { dest: "new", bundle: "new" });
});

test("a copy that fails leaves the app that was there", () => {
  assert.deepEqual(run("false", false), { dest: null, bundle: "old" });
  assert.deepEqual(run("false", true), { dest: "old", bundle: "old" });
});
