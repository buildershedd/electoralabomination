import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { BUILTIN } from "../src/theme/builtin.ts";

test("the Android app's themes are the web's", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ea-android-"));
  try {
    const out = path.join(dir, "themes.json");
    execFileSync(process.execPath, ["--experimental-strip-types", "native/android/themes.mjs", out], { stdio: "pipe" });
    const themes = JSON.parse(readFileSync(out, "utf8"));
    assert.deepEqual(themes.map((x: { id: string }) => x.id), BUILTIN.map((x) => x.id));
    for (const th of themes) assert.match(th.colors.background, /^#[0-9a-f]{3,8}$/i, th.id);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
