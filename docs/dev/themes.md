# Themes

[Documentation home](../README.md)

## Where a theme lives

| File | What it holds |
|---|---|
| `src/theme/builtin.ts` | Every built-in theme as a `BuiltinStyle`: id, label key, light/dark, pair or night variant, colours, type (fonts), layout, map colours |
| `src/theme/themes.ts` | The `Theme` type, `applyTheme` (CSS variables and `<html>` attributes), `resolveTheme` (dark mode) |
| `src/theme/elabstyle.ts`, `src/theme/stylemap.ts` | The `.elabstyle` file format: parse, validate, export; mapping between a style and a `Theme` |
| `src/theme/fx.ts` | Effects run in script: Liquid Glass refraction and light, Material ripples, Metro press tilt, Material You's seed palette |
| `src/themes.css` | Per-theme layout, backgrounds and details for the page |
| `src/themes-*.css` | Per-family stylesheets: `kit` (shared control kit), `platform` (Glass, Material, Adwaita), `android` (Holo, Marshmallow), `hig`, `win` (Aero, View, Metro, Fluent ribbons and controls), `retro`, `mobile` (phones and the apps), `chrome` (desktop window frames), `night` (Election Night), `wizard` (the Set up wizard), `editor` (the borders editor), `menus` (the main menu's dressed-up pages, and where the logo sits), `aero` (Aero alone, loaded last; see below), `stage` (the map page's larger staging: New Generation's command room, Election Night and the paper themes) |
| `src/ballot.css`, `src/styles.css` | Base styles shared by every theme |

The logo is drawn for each theme in `src/ui/Logo.tsx` (`SKINS`, by theme id; Election Night has the app's own
icon, and a theme without a drawing gets that one). Its word is outlines, made by `tools/logo-glyphs.py`.
The main menu's page for each theme is chosen by `layoutOf` in `src/ui/MainMenu.tsx`; the most elaborate ones
are in `src/ui/menus.tsx`.

Every stylesheet must be linked in `src/routes/__root.tsx` **and** listed in `mobile/build-web.mjs`
(and in any other static build), or the apps will miss it.

## The attributes on `<html>`

`applyTheme` sets:

- `data-theme`: the theme id (`glass-dark`, `material-dark`…).
- `data-family`: the id without `-dark` / `-light` (`glass`, `holo`), so one rule covers both halves.
- `data-mode`: `light` or `dark`.
- `data-kit`: present for themes built on the shared control kit.
- `data-kin="android"`: Material You, Holo and Marshmallow, which share Material's layout rules.
  Material rules are written `:is([data-family="material"], [data-kin="android"])`; Holo and
  Marshmallow re-skin them in `themes-android.css`, which loads last.
- `data-style`: set when a loaded `.elabstyle` theme is active (its `data-theme` stays its base).

Colours and fonts reach CSS as variables (`--bg`, `--ink`, `--rule`, `--line`, `--panel`, `--ballot`,
`--focus`, `--hover`, `--selected`, `--danger`, `--font`, `--font-head`, `--font-fig`, `--size`…) and the canvas reads the theme's `map` colours directly.

## Effects

- **Liquid Glass**: elements matching the `GLASS` list in `fx.ts` get an SVG displacement filter
  (`--lg-f`) for refraction, and a rim light that follows the pointer (`--lg-angle`).
- **Ripples**: Material You and Marshmallow add an expanding ripple on press.
- **Metro tilt**: pressed tiles and buttons tilt toward the pointer (`--tx`, `--ty`).
- **The Set up wizard**: each page is keyed by step with `data-dir="next|back"`, so each theme
  animates it its own way (Metro turnstile and staggered entrance, iOS push and pop, Material shared
  axis, GNOME slide, Aqua's sheet and throbbing button, Aero's open zoom and pulsing default button).
  Everything respects reduced motion.

## The wizard and window frames

`ui/Wizard.tsx` maps each theme to a wizard kind (`aero`, `win97`, `metro`, `fluent`, `aqua`, `glass`,
`adwaita`, `material`, `dos`, `paper`), drawn with `.wk-*` classes in `themes-wizard.css`.
`ui/WindowChrome.tsx` draws the desktop app's frame (title bar and window buttons) per theme in
`themes-chrome.css`.

## Adding a theme

1. Add its id to `ThemeId` in `theme/themes.ts`.
2. Add a `BuiltinStyle` in `theme/builtin.ts` (with a dark half as `night` or `pair` if it has one).
3. Add `theme.<name>` to every catalog in `src/i18n/` (including `py.ts`).
4. Style it in a stylesheet keyed on `:root[data-family="<name>"]`, link that stylesheet everywhere
   (see above), and give it a wizard kind in `Wizard.tsx`.
5. Draw its logo in `Logo.tsx`, and give it a main menu page in `MainMenu.tsx` (`layoutOf`).
5. Check every part with screenshots: page, map, segmented buttons, dialogs, the borders editor, the
   wizard, the infobox, phone width.

## The `.elabstyle` format

See [elabstyle.md](../elabstyle.md).

## Aero

Aero is a Windows 7 program window, part by part: `src/themes-aero.css` says at its top which Windows program
each part is copied from (Paint's ribbon, Explorer's lists, headings, command bar and address bar, command
links, the taskbar). It loads last and is Aero's alone; what Aero shares with View (the first Aero look, which
stays as it is) is still in `themes-retro.css` and `themes-win.css`.

- **Icons** are in `public/icons/aero.css`, which `src/theme/themes.ts` loads only when Aero is on. Made by
  `tools/icons/aero_ui.py` from `tools/icons/aero/`. They are existing icons: Microsoft's own from its MIT
  samples first, then Farm-Fresh and Oxygen (`tools/icons/aero/SOURCES.md`). Draw one only if none of those has it.
- To use one: `RIB_ICON` in `ui/Ribbon.tsx` for a ribbon or menu button, `ico` on an `Oval`, `data-ico` on a map
  or border-editor tool, `icon` on a `PopWindow`. Other themes ignore all four.
- **Font**: Segoe UI where the computer has it, Selawik (its free twin, `public/fonts/`) elsewhere.
- In the desktop app the strip at the bottom is Explorer's details pane, since a real taskbar is under it.
