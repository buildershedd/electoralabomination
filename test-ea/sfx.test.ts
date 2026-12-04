// New Generation, Aero, View and the Terminal are the themes that click. Everything else is quiet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { soundFile, THEME_KIT } from "../src/ui/uiSound.ts";
import { THEMES } from "../src/theme/themes.ts";

const LOUD = new Set(["newgen", "aero", "view", "terminal"]);

test("only New Generation, Aero, View and the Terminal make a sound", () => {
  for (const th of THEMES) {
    const kit = THEME_KIT[th.id];
    if (LOUD.has(th.id)) assert.ok(kit, th.id);
    else assert.equal(kit, undefined, th.id);
  }
  assert.equal(THEME_KIT.aero, THEME_KIT.view);
  assert.equal(soundFile("aero", "click"), soundFile("aero", "back"));
  assert.equal(soundFile("newgen", "click"), "sfx/newgen-click.ogg");
  assert.equal(soundFile("newgen", "back"), "sfx/newgen-back.ogg");
  assert.equal(soundFile("terminal", "click"), null);
});

test("each kit's recording is on disk", () => {
  const files = new Set<string>();
  for (const kit of new Set(Object.values(THEME_KIT))) {
    if (kit === "terminal") continue;
    for (const kind of ["click", "back"] as const) {
      const rel = soundFile(kit, kind);
      assert.ok(rel, kit);
      const p = `public/${rel}`;
      files.add(p);
      assert.ok(existsSync(p), `missing ${p}`);
      const b = readFileSync(p);
      assert.ok(b.length > 400, p);
      assert.equal(b.subarray(0, 4).toString(), "OggS", p);
    }
  }
  const named = JSON.parse(readFileSync("public/sfx/CREDITS.json", "utf8")) as { files: { file: string; license: string; source: string; freesound?: number }[] };
  const onDisk = readdirSync("public/sfx").filter((f) => f.endsWith(".ogg"));
  assert.deepEqual(named.files.map((f) => f.file).sort(), onDisk.sort());
  for (const f of named.files) {
    assert.ok(files.has(`public/sfx/${f.file}`), f.file);
    if (f.license === "CC0 1.0") assert.equal(f.source, `https://freesound.org/s/${f.freesound}/`);
    else assert.ok(f.source.length > 0, f.file);
  }
});
