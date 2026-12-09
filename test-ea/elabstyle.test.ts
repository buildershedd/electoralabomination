import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveTheme, THEMES } from "../src/theme/themes.ts";
import { styleToTheme, themeToStyle } from "../src/theme/stylemap.ts";
import { addStyle, readStyle, scopeCss, styleFileFor, type StyleFile } from "../src/theme/elabstyle.ts";

const clean = (x: unknown) => JSON.parse(JSON.stringify(x));

test("elabstyle: every built-in theme survives the round trip through the file fields", () => {
  for (const th of THEMES) {
    const back = styleToTheme(themeToStyle(th, th.id, "x", th.id), { label: th.label, id: th.id });
    assert.deepEqual(clean(back), clean(th), th.id);
  }
});

test("elabstyle: every built-in theme exports to a file that loads back with the same colours and type", () => {
  for (const th of THEMES) {
    const f = styleFileFor(th);
    const r = readStyle(JSON.stringify(f));
    assert.ok("themes" in r, `${th.id}: ${JSON.stringify(r)}`);
    const got = r.themes.find((x) => x.style === `style:${th.id}`);
    assert.ok(got, th.id);
    assert.deepEqual(got.c, th.c, th.id);
    assert.equal(got.font, th.font, th.id);
    assert.equal(got.ballot, th.ballot, th.id);
    assert.deepEqual(clean(got.map), clean(th.map), th.id);
    // a built-in theme's file builds on the theme itself, so its layout comes along
    assert.equal(got.id, th.id, th.id);
  }
});

const sample = (): StyleFile => ({
  elabstyle: 1,
  themes: [
    {
      id: "harbor-fog", name: { en: "Harbor Fog", de: "Hafennebel" }, base: "ballot", dark: false, pair: "harbor-night",
      colors: { background: "#eef2f3", text: "#14212b", textMuted: "#4b5a66", rule: "#14212b", line: "#c9d3d8", panel: "#f7f9fa", ballot: "#ffffff", emptyTile: "#e2e8eb", tieTile: "#a9b6bd", focus: "#1f6f8b", hover: "#e6ecee", selected: "#d8e2e6", danger: "#a3121b" },
      type: { googleFonts: ["Inter:wght@400..800"], body: "Inter, sans-serif", headings: "Inter, sans-serif", figures: "Inter, sans-serif", size: 15 },
      map: { gap: "#eef2f3", softLine: "rgba(20,33,43,0.25)", grid: "rgba(20,33,43,0.12)", halo: "#eef2f3", fadeTo: "#eef2f3", fade: 0.6, fadedTile: "#e6ecee" },
    },
    {
      id: "harbor-night", base: "ballot-dark", dark: true, pair: "harbor-fog", hidden: true,
      colors: { background: "#0f1a21", text: "#e8eef1", textMuted: "#9fb0ba", rule: "#e8eef1", line: "#2a3a44", panel: "#14222b", ballot: "#14222b", emptyTile: "#24343d", tieTile: "#4a5c66", focus: "#6cc3df", hover: "#1a2a33", selected: "#22333d", danger: "#ff8a8a" },
      type: { body: "Inter, sans-serif", headings: "Inter, sans-serif", figures: "Inter, sans-serif", size: 15 },
      map: { gap: "#0f1a21", softLine: "rgba(232,238,241,0.3)", grid: "rgba(232,238,241,0.15)", halo: "#0f1a21", fadeTo: "#0f1a21", fade: 0.62, fadedTile: "#1a2a33" },
    },
  ],
  css: ".masthead h1 { letter-spacing: 0.02em; } :root .seg button { border-radius: 6px; } @media (max-width: 600px) { .masthead { padding: 8px; } } .x::before { content: \"\\2192\"; }",
});

test("elabstyle: a file's light and dark themes load, pair up and keep their own stylesheet", () => {
  const r = readStyle(JSON.stringify(sample()));
  assert.ok("themes" in r, JSON.stringify(r));
  const { pick } = addStyle(r);
  assert.equal(pick, "style:harbor-fog");
  const light = resolveTheme("style:harbor-fog", false, "off");
  assert.equal(light.style, "style:harbor-fog");
  assert.equal(light.id, "ballot");
  assert.equal(light.c.focus, "#1f6f8b");
  const dark = resolveTheme("style:harbor-fog", false, "on");
  assert.equal(dark.style, "style:harbor-night");
  assert.equal(dark.id, "ballot-dark");
  assert.match(light.css ?? "", /:root\[data-style="harbor-fog"\] \.masthead h1\{/);
  assert.match(light.css ?? "", /:root\[data-style="harbor-fog"\] \.seg button\{/);
  assert.match(light.css ?? "", /@media \(max-width: 600px\)\{:root\[data-style="harbor-fog"\] \.masthead\{/);
});

test("elabstyle: files that are not right are refused with the reason", () => {
  const code = (s: string) => {
    const r = readStyle(s);
    return "code" in r ? r.code : "ok";
  };
  assert.equal(code("not json"), "json");
  assert.equal(code(JSON.stringify({ themes: [] })), "format");
  assert.equal(code(JSON.stringify({ ...sample(), elabstyle: 2 })), "newer");
  const badColor = sample();
  badColor.themes[0].colors.text = "red; background: url(x)";
  const r = readStyle(JSON.stringify(badColor));
  assert.ok("code" in r && r.code === "field" && r.field.endsWith("colors.text"));
  const badRef = sample();
  badRef.themes[0].pair = "nowhere";
  assert.equal(code(JSON.stringify(badRef)), "field");
});

test("elabstyle: a stylesheet may not reach outside the page", () => {
  const no = (css: string) => typeof scopeCss(css, "t") !== "string";
  assert.ok(no("@import url(https://example.com/x.css);"));
  assert.ok(no(".a { background: url(https://example.com/p.png); }"));
  assert.ok(no(".a { background: url(//example.com/p.png); }"));
  assert.ok(no(".a { background: image-set(\"https://example.com/p.png\" 1x); }"));
  assert.ok(no(".a { b\\61 ckground: u\\72 l(https://example.com); }"));
  assert.ok(no(".a { background: url(\"\\68ttps://example.com\"); }"));
  // pictures and fonts carried in the file are fine, and so are escapes in text
  assert.ok(!no(".a { background: url(data:image/png;base64,iVBORw0KGgo=); }"));
  assert.ok(!no(".a::before { content: \"\\2014\"; }"));
  assert.equal(scopeCss(".a, :root .b, html .c { color: red; }", "t"), ':root[data-style="t"] .a,:root[data-style="t"] .b,:root[data-style="t"] .c{ color: red; }');
  assert.equal(scopeCss("@keyframes spin { to { transform: rotate(1turn); } }", "t"), "@keyframes spin{ to { transform: rotate(1turn); } }");
});
