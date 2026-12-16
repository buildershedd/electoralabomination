# The .elabstyle theme file

An `.elabstyle` file is a theme for Electoral Abomination, packaged so it can be moved between
computers, shared, and loaded into the site or the desktop app. It is a UTF-8 JSON file.

- **Load one:** pick *Load theme file…* at the bottom of the Theme menu (on Aero, the menu is on
  the ribbon's View tab; on Windows 2000, in the View menu; in the Terminal, type `theme load`),
  or drop the file anywhere on the page. Its themes join the Theme menu under *Theme files* and
  stay in this browser until removed.
- **Export one:** pick *Export this theme* in the same menu (`theme export` in the Terminal).
  This writes the theme in use, built-in themes included, so a built-in theme can be the
  starting point for a new one.
- **Remove one:** with a loaded theme in use, pick *Remove this theme*.

The code is in `src/theme/stylemap.ts` (the fields and the app's `Theme`), `src/theme/elabstyle.ts`
(checking, the stylesheet, loading, keeping and exporting) and `src/theme/builtin.ts` (the
built-in themes, written in these same fields). Tests: `test-ea/elabstyle.test.ts`.

## A whole file

```json
{
  "elabstyle": 1,
  "description": "Grey-blue harbour light, with a night version",
  "author": "Someone",
  "version": "1.0",
  "themes": [
    {
      "id": "harbor-fog",
      "name": { "en": "Harbor Fog", "de": "Hafennebel" },
      "base": "ballot",
      "dark": false,
      "pair": "harbor-night",
      "colors": {
        "background": "#eef2f3", "text": "#14212b", "textMuted": "#4b5a66", "rule": "#14212b",
        "line": "#c9d3d8", "panel": "#f7f9fa", "ballot": "#ffffff", "emptyTile": "#e2e8eb",
        "tieTile": "#a9b6bd", "focus": "#1f6f8b", "hover": "#e6ecee", "selected": "#d8e2e6",
        "danger": "#a3121b"
      },
      "type": {
        "googleFonts": ["Inter:wght@400..800"],
        "body": "Inter, sans-serif",
        "headings": "Inter, sans-serif",
        "figures": "Inter, sans-serif",
        "size": 15
      },
      "layout": { "settings": "stack", "open": "zoom" },
      "map": {
        "gap": "#eef2f3", "softLine": "rgba(20,33,43,0.25)", "grid": "rgba(20,33,43,0.12)",
        "halo": "#eef2f3", "fadeTo": "#eef2f3", "fade": 0.6, "fadedTile": "#e6ecee",
        "look": { "coast": { "color": "#14212b", "width": 1 } }
      }
    },
    {
      "id": "harbor-night",
      "base": "ballot-dark",
      "dark": true,
      "pair": "harbor-fog",
      "hidden": true,
      "colors": { "…": "…" },
      "type": { "…": "…" },
      "map": { "…": "…" }
    }
  ],
  "css": ".masthead h1 { letter-spacing: 0.02em; } .seg button { border-radius: 6px; }",
  "assets": { "paper": "data:image/png;base64,iVBORw0KGgo…" }
}
```

## The top level

| Field | Required | What it is |
| --- | --- | --- |
| `elabstyle` | yes | The format version. This is version **1**. A file with a higher number is refused with "it needs a newer version". |
| `themes` | yes | One to eight themes. A light theme and its dark version travel in one file. |
| `css` | no | A stylesheet for these themes, up to 200 KB. See *The stylesheet*. |
| `assets` | no | Pictures and fonts the stylesheet and `fontFiles` use, by name, as `data:` URLs (PNG, JPEG, GIF, WebP, SVG; WOFF2, WOFF, TTF, OTF). |
| `description`, `author`, `version` | no | Text, up to 300 characters each. |

The whole file may be up to 1.5 MB.

## A theme

| Field | Required | What it is |
| --- | --- | --- |
| `id` | yes | Lowercase letters, digits and hyphens, 2 to 40 long, unique in the file. Loading a file whose theme ids are already loaded replaces the older file. |
| `name` | no | The name in the Theme menu: one text, or an object of language codes (`en`, `de`, `es`, `fr`, `it`, `pt`, `nl`, `sco`, `gul`, `jam`, `aave`, `tl`, `haw`, `la`, `oe`, `ru`, `he`, `ja`, `ko`, `zh`, `chr`). The menu uses the current language, then `en`, then the first one. Without a name the id is shown. |
| `base` | no | A built-in theme id. Its layout, controls and finishing details (everything in the stylesheets under `:root[data-theme=…]`) come with it; the file's colours, type and map replace the base's. Default `ballot`. |
| `dark` | yes | Whether this is a dark theme. |
| `night` | no | The theme (in this file, or a built-in id) used when the device is in dark mode. A theme with `night` follows the device. |
| `pair` | no | The other half of a light and dark pair, used when dark mode is switched on or off by hand. |
| `hidden` | no | Reached only through another theme's `night` or `pair`; not listed in the menu. |
| `colors` | yes | See below. |
| `type` | yes | See below. |
| `layout` | no | See below. |
| `map` | yes | See below. |

### colors

Every value is a CSS colour: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()` or `transparent`.

| Field | Used for (CSS variable) |
| --- | --- |
| `background` | the page (`--bg`) |
| `text` | text (`--ink`) |
| `textMuted` | secondary text (`--ink-2`) |
| `rule` | strong rules, primary buttons (`--rule`) |
| `line` | hairlines and borders (`--line`) |
| `panel` | panels and cards (`--panel`) |
| `ballot` | the settings panel (`--ballot`) |
| `emptyTile` | a seat or tile with no winner (`--tile-empty`) |
| `tieTile` | a tie (`--tile-tie`) |
| `focus` | the focus ring and links (`--focus`) |
| `hover` | a hovered row or button (`--hover`) |
| `selected` | a selected row (`--selected`) |
| `danger` | warnings and destructive buttons (`--danger`) |

### type

| Field | Required | What it is |
| --- | --- | --- |
| `body`, `headings`, `figures` | yes | CSS font-family lists for text, headings and big numbers. |
| `size` | yes | The base text size in px, 9 to 32. |
| `headingStretch` | no | font-stretch for headings, such as `72%` (only fonts with a width axis use it). Default `100%`. |
| `googleFonts` | no | Up to six Google Fonts css2 family parameters, such as `"Inter:wght@400..800"`, loaded when the theme is picked. |
| `fontFiles` | no | Up to six fonts carried in the file: `{ "family": "My Font", "src": "asset:myfont", "weight": "700", "stretch": "100%" }`. `src` names an asset (an exported built-in theme may name a font file the app serves). |

### layout

All optional.

| Field | Values | What it is |
| --- | --- | --- |
| `settings` | `stack`, `tabs`, `accordion`, `cli`, `ribbon` | How the settings are laid out. Default `stack`. Most bases expect the value they were made with. |
| `open` | `zoom`, `page`, `turn`, `unroll`, `flip`, `load`, `wipe` | What clicking a state does: zoom the map, or open the state's page with that entrance. Default `zoom`. |
| `settingsOnTop` | true/false | The settings sit above the results, full width. |
| `moved` | list of setting names | Settings shown somewhere else (such as `chamber` in the race picker). |
| `kit` | true/false | Dress the shared parts from the design-kit tokens (themes-kit.css). |
| `consolePalette` | true/false | Draw parties in the 16-colour text-console palette. |

### map

| Field | Required | What it is |
| --- | --- | --- |
| `gap`, `softLine`, `grid`, `halo`, `fadedTile` | yes | Colours: the gaps between districts, soft lines, chart grid lines, the halo round map labels, and a tile for a state that isn't open. |
| `fadeTo` | yes | `#rrggbb`: the colour faded states mix toward (usually the page). |
| `fade` | yes | 0 to 1: how far they mix. |
| `look` | no | How the map itself is dressed: `shadow` `{ color, blur, dx, dy }`, `gloss` (gradient stops `[[0, colour], …]`), `texture` `{ kind: halftone | scanlines | grid | paper | hatch, color, size }`, `tint` (a colour multiplied in), `border` (state border width), `coast` `{ color, width }`, `pixel` (true: one canvas pixel per screen pixel, unsmoothed). |

## The stylesheet

`css` applies only while one of the file's themes is in use: every rule is scoped to
`:root[data-style="<theme id>"]` when the file is loaded (`.masthead h1` becomes
`:root[data-style="harbor-fog"] .masthead h1`; a selector that starts with `:root` or `html` gets
the scope in its place). `@media`, `@supports`, `@layer` and `@container` blocks are scoped inside;
`@keyframes`, `@font-face` and `@property` are kept as they are; other at-rules are left out.
The base theme's own rules still apply (`:root[data-theme="ballot"]` and so on), so a file's
stylesheet usually only adjusts them.

A theme file may not load anything from elsewhere or run code, so a stylesheet is refused if it has
`@import`, `@namespace`, `url()` to anything but the file's own assets (`url(asset:paper)`) or a
`data:` picture or font, `image-set()`, `src()`, `expression()`, `javascript:`, `-moz-binding`,
`behavior`, a `<style>` tag, or a backslash escape outside quoted text (escapes inside `content`
strings are fine). The refusal names what was found.

## Built-in themes

`src/theme/builtin.ts` defines every built-in theme with these fields (a catalog key `label` stands
in for `name`), and the app builds its themes from them with the same function that reads a file
(`styleToTheme`). *Export this theme* on a built-in theme writes it, with its light or dark other
half, as a file whose `base` is the theme itself and whose names are the theme's name in every
language. A built-in theme's layout and details stay in the app's stylesheets; the file reaches
them through `base`.

## Checking a file

A file is checked field by field before anything is applied. The message says what was wrong:
not JSON; no `"elabstyle": 1`; a newer version; a field missing or not right (it names the field,
such as `themes[0].colors.text`); larger than 1.5 MB; or a stylesheet using something not
allowed. If the browser's storage is full, a file still loads but is gone after a reload, and the
message says so.

## Versions

Version 1 is described here. A later version will keep reading version 1 files. Fields a reader
does not know are ignored, so new optional fields can be added to version 1; a file whose required
fields are missing or wrong is refused.

## Example files

`styles/fallout-terminal.elabstyle` — **Fallout Terminal**: green phosphor on curved glass
(scanlines, glow, a slow flicker that stops under reduced motion, a blinking cursor) on the
Terminal's command-line layout. It isn't built in: load it from the Theme menu or drop it on the
page.
