import { test } from "node:test";
import assert from "node:assert/strict";
import { gtkColor, gtkDefines, gtkToStyle } from "../src/theme/gtk.ts";
import { readStyle } from "../src/theme/elabstyle.ts";

const SAMPLE = `/* a GTK 3 theme */
@define-color bg_color #2b2e37;
@define-color fg_color #d3dae3;
@define-color base_color #353945;
@define-color selected_bg_color #5294e2;
@define-color selected_fg_color #ffffff;
@define-color theme_bg_color @bg_color;
@define-color theme_fg_color @fg_color;
@define-color theme_base_color @base_color;
@define-color theme_selected_bg_color @selected_bg_color;
@define-color borders shade(@bg_color, 0.8);
@define-color insensitive_fg_color alpha(@fg_color, 0.5);
@define-color error_color #fc4138;
button { padding: 4px; border-radius: 3px; }`;

test("gtk: colour expressions resolve through @names and GTK's functions", () => {
  const defs = gtkDefines(SAMPLE);
  assert.deepEqual(gtkColor("@theme_bg_color", defs)?.slice(0, 3), [0x2b, 0x2e, 0x37]);
  const darker = gtkColor("@borders", defs)!;
  assert.ok(darker[0] < 0x2b && darker[2] < 0x37, "shade() below 1 darkens");
  assert.equal(gtkColor("alpha(#ffffff, 0.25)", defs)?.[3], 0.25);
  assert.deepEqual(gtkColor("mix(#000000, #ffffff, 0.5)", defs)?.slice(0, 3), [127.5, 127.5, 127.5]);
  assert.equal(gtkColor("@nope", defs), null);
});

test("gtk: a GTK 3 stylesheet becomes a theme file that loads", () => {
  const file = gtkToStyle(SAMPLE, "Arc-Dark")!;
  assert.ok(file);
  const th = file.themes[0];
  assert.equal(th.id, "gtk-arc-dark");
  assert.equal(th.dark, true);
  assert.equal(th.base, "adwaita-dark");
  assert.equal(th.colors.background, "#2b2e37");
  assert.equal(th.colors.focus, "#5294e2");
  assert.match(file.css ?? "", /border-radius: 3px/);
  const r = readStyle(JSON.stringify(file));
  assert.ok("themes" in r, JSON.stringify(r));
});

test("gtk: a stylesheet with no colours is not a theme", () => {
  assert.equal(gtkToStyle("button { color: red; }", "x"), null);
});
