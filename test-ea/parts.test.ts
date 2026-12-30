// Opening part of a file takes those settings and leaves the rest.
import { test } from "node:test";
import assert from "node:assert/strict";
import { differing, mergeParts, mergePictures, PART_OF, PARTS, stable, strangers } from "../src/state/parts.ts";
import { currentScenario, getState, loadParts, loadScenario, packedSettings, readScenario, undo, update, withExtras, registerResettable } from "../src/state/store.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { templateSettings } from "../src/data/eras.ts";
import type { Settings } from "../src/engine/types.ts";

const clean = (s: Settings) => readScenario(packedSettings(s))!;
const base = clean(DEFAULT_SETTINGS);
const other = clean({ ...DEFAULT_SETTINGS, ...templateSettings(2008), threshold: 7, tweaks: { D: 4 }, stateDiv: { OH: { D: 6 } } } as Settings);

test("every part taken is the whole file; none taken changes nothing", () => {
  assert.equal(stable(clean(mergeParts(other, base, new Set(PARTS)))), stable(other));
  assert.equal(stable(mergeParts(other, base, new Set())), stable(base));
  assert.deepEqual(differing(base, base), []);
  assert.ok(differing(other, base).includes("parties"));
});

test("one part changes only its own settings", () => {
  for (const part of ["map", "rules", "parties", "candidates", "election"] as const) {
    const got = mergeParts(other, base, new Set([part]));
    for (const [k, p] of Object.entries(PART_OF)) {
      const key = k as keyof Settings;
      if (p !== part) assert.equal(stable(got[key]), stable(base[key]), `${part} changed ${k}`);
    }
  }
});

test("local changes bring the map and election they were made on", () => {
  const got = mergeParts(other, base, new Set(["local"]));
  assert.equal(got.year, 2008);
  assert.deepEqual(got.stateDiv, other.stateDiv);
  assert.equal(got.threshold, base.threshold);
});

test("candidates without their parties are left behind, and so are their pictures", () => {
  const tpl = { ...other, parties: [...other.parties] };
  tpl.tickets = { ...tpl.tickets, XX: tpl.tickets.D };
  assert.deepEqual(strangers(tpl, base), strangers(tpl, mergeParts(tpl, base, new Set(["candidates"]))));
  assert.ok(!("XX" in mergeParts(tpl, base, new Set(["candidates"])).tickets));
  const pics = mergePictures({ "D:pres": "a", "XX:pres": "b", "nb:logo": "c", "ib:flag": "d" }, { "R:pres": "mine" }, new Set(["pictures"]), ["D", "R"]);
  assert.deepEqual(pics, { "R:pres": "mine", "D:pres": "a", "ib:flag": "d" });
});

test("undoing an opened file puts back the settings and what came with them", () => {
  let held = "mine";
  registerResettable({ snapshot: () => held, clear: () => (held = ""), restore: (x) => (held = x as string) });
  loadScenario(packedSettings(base));
  update({ threshold: 3 });
  const before = stable(currentScenario());
  assert.ok(withExtras(() => {
    held = "the file's";
    return loadParts(other, new Set(["parties", "candidates"]));
  }));
  assert.deepEqual(getState().settings.tweaks, other.tweaks);
  assert.equal(getState().settings.threshold, 3);
  undo();
  assert.equal(held, "mine");
  assert.equal(stable(currentScenario()), before);
});
