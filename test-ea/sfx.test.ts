// Every theme either has a click and a back, or is quiet on purpose. The terminal keeps the IBM keyboard.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { THEME_KIT } from "../src/ui/uiSound.ts";
import { THEMES } from "../src/theme/themes.ts";

const QUIET = new Set(["ballot", "ballot-dark", "encyclopedia", "contrast"]);

test("every theme either clicks or stays quiet on purpose", () => {
  for (const th of THEMES) {
    const kit = THEME_KIT[th.id];
    if (QUIET.has(th.id)) assert.equal(kit, undefined, th.id);
    else assert.ok(kit, `${th.id} has no sound`);
  }
});

test("each kit has a click and a back, except the terminal keyboard", () => {
  const kits = new Set(Object.values(THEME_KIT));
  assert.ok(kits.has("terminal"));
  for (const kit of kits) {
    if (kit === "terminal") continue;
    for (const kind of ["click", "back"] as const) {
      const p = `public/sfx/${kit}-${kind}.ogg`;
      assert.ok(existsSync(p), `missing ${p}`);
      const b = readFileSync(p);
      assert.ok(b.length > 400, p);
      assert.equal(b.subarray(0, 4).toString(), "OggS", p);
    }
  }
});

test("credits name every recording, and every credit is a file", () => {
  const credits = JSON.parse(readFileSync("public/sfx/CREDITS.json", "utf8")) as {
    license: string;
    files: { file: string; freesound: number; author: string; source: string }[];
  };
  assert.equal(credits.license, "CC0 1.0");
  const named = new Set(credits.files.map((f) => f.file));
  const onDisk = readdirSync("public/sfx").filter((f) => f.endsWith(".ogg"));
  assert.deepEqual([...named].sort(), onDisk.sort());
  for (const f of credits.files) {
    assert.ok(f.freesound > 0, f.file);
    assert.ok(f.author.length > 0, f.file);
    assert.equal(f.source, `https://freesound.org/s/${f.freesound}/`);
  }
});
