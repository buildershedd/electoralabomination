import { test } from "node:test";
import assert from "node:assert/strict";
import { hasDarkMode, resolveTheme } from "../src/theme/themes.ts";

test("dark mode: auto follows the device only for themes with a dark version", () => {
  assert.equal(resolveTheme("auto", true).id, "ballot-dark");
  assert.equal(resolveTheme("fluent", true).id, "fluent-dark");
  assert.equal(resolveTheme("ballot", true).id, "ballot");
  assert.equal(resolveTheme("night", false).id, "night");
});

test("dark mode: on and off pick the right half of a pair, and leave one-shade themes alone", () => {
  assert.equal(resolveTheme("ballot", false, "on").id, "ballot-dark");
  assert.equal(resolveTheme("ballot-dark", true, "off").id, "ballot");
  assert.equal(resolveTheme("glass", true, "off").id, "glass");
  assert.equal(resolveTheme("material", false, "on").id, "material-dark");
  assert.equal(resolveTheme("aqua", false, "on").id, "aqua");
  assert.equal(resolveTheme("terminal", false, "off").id, "terminal");
  assert.equal(hasDarkMode("aqua"), false);
  assert.equal(hasDarkMode("adwaita"), true);
});
