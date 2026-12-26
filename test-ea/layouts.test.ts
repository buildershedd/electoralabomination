// Layouts belong to the browser, not the scenario, and a theme picked with its own layout is left alone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { THEMES } from "../src/theme/themes.ts";
import { LAYOUTS, isLayout, layoutFor, withLayout } from "../src/theme/layouts.ts";
import { styleFileFor } from "../src/theme/elabstyle.ts";

test("every theme takes every layout, and its own one changes nothing", () => {
  for (const th of THEMES)
    for (const id of LAYOUTS) {
      const got = withLayout(th, id);
      if (th.id === "night" && id === "theme") continue; // Neo, below
      if (layoutFor(id, th) === "theme") {
        assert.equal(got, th);
        continue;
      }
      assert.equal(got.layout, id);
      assert.equal(got.open, "zoom");
      assert.deepEqual(got.c, th.c);
      assert.ok(!got.ballotTop && !got.moved);
    }
  const by = (id: string) => THEMES.find((x) => x.id === id)!;
  assert.equal(layoutFor("ribbon", by("aero")), "theme");
  assert.equal(layoutFor("classic", by("v1")), "theme");
  assert.equal(layoutFor("ballot", by("ballot-dark")), "theme");
  assert.equal(layoutFor("ribbon", by("ballot")), "ribbon");
  assert.ok(!isLayout("sideways"));
});

test("a theme file doesn't carry a layout picked in Preferences", () => {
  assert.ok(!JSON.stringify(styleFileFor(THEMES[0])).includes('"mac"'));
});

test("Election night's own layout is Neo, and it can still have the others", () => {
  const night = THEMES.find((x) => x.id === "night")!;
  assert.equal(withLayout(night, "theme").layout, "neo");
  assert.equal(withLayout(night, "neo").layout, "neo");
  assert.equal(withLayout(night, "mac").layout, "mac");
  assert.equal(withLayout(THEMES[0], "neo").layout, "neo");
});
