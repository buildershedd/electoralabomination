# Themes

[Documentation home](../README.md)

## Where a theme lives

| File | What it holds |
|---|---|
| `src/themes-bars.css`, `src/themes-<system>.css` | The system themes: what they share, and one file each (see below) |
| `src/theme/builtin.ts` | Every built-in theme as a `BuiltinStyle`: id, label key, light/dark, pair or night variant, colours, type (fonts), layout, map colours |
| `src/theme/themes.ts` | The `Theme` type, `applyTheme` (CSS variables and `<html>` attributes), `resolveTheme` (dark mode) |
| `src/theme/elabstyle.ts`, `src/theme/stylemap.ts` | The `.elabstyle` file format: parse, validate, export; mapping between a style and a `Theme` |
| `src/theme/fx.ts` | Effects run in script: Liquid Glass refraction and light, Material ripples, Metro press tilt, Material You's seed palette |
| `src/themes.css` | Per-theme layout, backgrounds and details for the page |
| `src/themes-*.css` | Per-family stylesheets: `kit` (shared control kit), `platform` (Glass, Material, Adwaita), `android` (Holo, Marshmallow), `hig`, `win` (Aero, View, Metro, Fluent ribbons and controls), `retro`, `mobile` (phones and the apps), `chrome` (desktop window frames), `night` (Election Night, its main menu included), `wizard` (the Set up wizard), `editor` (the borders editor), `menus` (the main menu's dressed-up pages, and where the logo sits), `aero` (Aero alone, loaded last; see below), `stage` (the map page's larger staging: New Generation's command room, Election Night and the paper themes) |
| `src/ballot.css`, `src/styles.css` | Base styles shared by every theme |
| `src/layouts.css` | The layouts any theme can have, and the Preferences page: where things stand |
| `src/themes-prefs.css` | What each theme makes of the Preferences page |
| `src/themes-layouts.css` | What each theme makes of the layouts it borrows: buttons, bars, panes, ribbon, console; loaded last |

The logo is drawn for each theme in `src/ui/Logo.tsx` (`SKINS`, by theme id; Election Night has the app's own
icon, and a theme without a drawing gets that one). Its word is outlines, made by `tools/logo-glyphs.py`.
The main menu's page for each theme is chosen by `layoutOf` in `src/ui/MainMenu.tsx`; the most elaborate ones
are in `src/ui/menus.tsx`, and Aero's, Office 2010's File page, in `src/ui/Backstage.tsx`. The owner wants that one's icons
(Open, Options, Create, Home, Import) as they came with the Windows 7 look, unlike the ribbon's, which are Aero's first ones.

In the desktop app Aero's window stays put and what is between the ribbon and the pane at the foot scrolls (`main.layout`,
themes-aero.css). Whatever sends the page to its top goes through `toPageTop` (`src/ui/pageScroll.ts`), which knows both.

Every stylesheet must be linked in `src/routes/__root.tsx` **and** listed in `mobile/build-web.mjs`
(and in any other static build), or the apps will miss it.

## Layouts

A layout says where things stand; a theme says what they look like. `src/theme/layouts.ts` lists them, Preferences picks one,
and it is kept in the browser with the theme (never in a scenario or a link). **Theme's custom** is each theme's own page in
`App.tsx`, with all its stylesheets. For the others `App.tsx` hands the same parts to `LayoutPage` (`src/ui/Layouts.tsx`),
which arranges them with classes of its own (`.lay-*`, `src/layouts.css`), so rules like `.layout` or `.results.top > …`
don't reach them. A theme's rules for the parts themselves (`.contest`, `.tcard`, `.ib-btn`) do. If one of those moves or
sizes a part, undo it in `layouts.css`, whose long selector outranks a theme's.

Colours alone leave every theme's borrowed layouts looking alike, so `src/themes-layouts.css` gives each theme its own
materials there. One block draws every part from `--x-*` variables (`--x-btn`, `--x-hov`, `--x-on` a button at rest,
under the pointer, down; `--x-head` the bar; `--x-card` a pane; `--x-tab-*`, `--x-rib*`, `--x-rh`, `--x-rd` the ribbon) and
each theme fills them in. A new theme needs a block there, a ribbon icon set in `RIBBON_ICONS` (`themes.ts`) and, if its
system's command window has its own letters, a `--console` font. Never name a font in CSS that the app doesn't bundle ahead
of one it does ("Segoe UI Light" before Selawik): computers swap in something else for it. Use `var(--font)`.

- **Neo** (`src/ui/Neo.tsx`) is Election night's own, so for that theme "Theme's custom" is Neo. `raceBlocks` orders the places
  in its bar; the bar and the map share one shading (`byMargin`, `sureShade` in `GeoMap.tsx`). The owner wants no arch or half
  circle of results in it, so it leaves the hemicycle out. `<Ballot only={[…]}>` draws single sections. The show itself (lights,
  slants, entrances, ticker) is Election night's alone, in `themes-night.css` (Alternative Network, the Election night of before the redesign, is in `themes-altnet.css`); "Lighter effects" and reduced motion still it.
- **Command** (`src/ui/Command.tsx`) reuses the Terminal theme's command line (`Cli app rich`) beside the ordinary page parts.
- `withLayout` gives components a theme with the layout's own `ballot` mode, no `moved` sections and places opened on the map.
- A theme whose own page already is that layout (Aero and Ribbon, Version 1 and Classic, Ballot, Terminal and Command) keeps its own.
- Every layout has a phone version under 860 pixels: check both, in light and dark themes, when you add a part.

## The attributes on `<html>`

`applyTheme` sets:

- `data-theme`: the theme id (`glass-dark`, `material-dark`…).
- `data-family`: the id without `-dark` / `-light` (`glass`, `holo`), so one rule covers both halves.
- `data-mode`: `light` or `dark`.
- `data-layout`: the layout, when it isn't the theme's own.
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
`adwaita`, `material`, `carbon`, `dos`, `paper`), drawn with `.wk-*` classes in `themes-wizard.css`.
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
each part is copied from (Paint's ribbon, Explorer's lists, headings, command bar and address bar, the
taskbar). It loads last and is Aero's alone; what Aero shares with View (the first Aero look, which
stays as it is) is still in `themes-retro.css` and `themes-win.css`.

- **Icons** are in `public/icons/aero.css`, which `src/theme/themes.ts` loads only when Aero is on. Made by
  `tools/icons/aero_ui.py` from `tools/icons/aero/`. They are existing icons (`tools/icons/aero/SOURCES.md`).
  Most are Farm-Fresh. The owner tried other ones on the buttons that already had an icon and wanted the first ones
  back, so **don't replace an icon that's there**.
- To use one: `RIB_ICON` in `ui/Ribbon.tsx` for a ribbon or menu button, `ico` on an `Oval`, or `data-ico` on
  a map or border-editor tool. Other themes ignore them.
- **The winner's cards** are the first Aero look's (themes-retro.css, shared with View), also at the owner's wish.
- **Election night** (`RibbonNight`) is the Home tab's last group, not on the page: large buttons in a wide window,
  three short rows in a narrower one, first on a phone.
- **Font**: Segoe UI where the computer has it, Selawik (its free twin, `public/fonts/`) elsewhere.
- In the desktop app the strip at the bottom is Explorer's details pane, since a real taskbar is under it.

## The other system themes

Material You, Marshmallow, Holo, Fluent, Metro, Liquid Glass, Aqua and Redmond each copy one system, part by
part. Each has a stylesheet of its own that loads last and says at its top what it is copied from
(`themes-material.css`, `-marshmallow`, `-holo`, `-fluent`, `-metro`, `-liquid`, `-aqua`, `-redmond`). What they
share is in `themes-bars.css`.

- **Commands.** `Display` (`ui/Display.tsx`) puts them where that system does, for the families in `BAR`: an app
  bar (Android), a title bar and a command bar (Fluent), an app bar at the bottom (Metro), a toolbar on a Mac's
  width and a floating bar on a phone's (Liquid Glass), a menu bar and a window toolbar (Aqua). `part` picks which
  of them a `Display` draws; `App.tsx` places them. Language, theme, dark mode and sounds are in `MoreMenu`.
  Libadwaita and Breeze (`hasMenu`) keep their commands as named buttons and put the same `MoreMenu` behind the three
  lines at the end of the bar, on the first page too.
  Redmond is `ui/redmond/RedmondApp.tsx`, with a Start menu and an Options dialog of its own.
- **The settings on a narrow screen** slide over the page (`ui/Drawer.tsx`, `state/drawer.ts`): from the side on
  Android, Fluent, Metro and Aqua, from the bottom in Liquid Glass. `closeSettings()` puts them away wherever they are.
- **Icons**: `<Ico n="globe" />`. Each theme's are in `public/icons/<family>.css`, loaded only with that theme
  (`ICON_SHEETS` in `themes.ts`), made by `tools/icons/sets.py` from `tools/icons/sets/<family>/`. All are existing
  icons, the system's own where they are free (`SOURCES.md` there). Most are shapes drawn in the text's colour;
  Aqua's and Redmond's are pictures in their own colours. A name new to the page needs a line in `themes-bars.css`.
- A menu inside a frosted box can't frost what is behind it. Put the box's glass on a `::before` (see Liquid Glass's bars).

**Metro has icons only where Windows 8 does**: the app bar, the map's round buttons and the way back. A button in the
page is its words (`.ic` is hidden there, `themes-metro.css`); the owner found icons on every button too much.

**One button for the settings**: every theme's top bar (or Metro's app bar) shows and hides them. There is no second
"Show settings" where the settings were.

## Carbon

IBM's design system, version 11, light (White) and dark (Gray 100). `src/themes-carbon.css` holds all of it, the Set up
window and the desktop window included, and says at its top which component each part is. Its numbers are Carbon's own:
the tokens (`--cb-*`) from npm `@carbon/themes`, the sizes from `@carbon/styles`. To add a part, look the component up
there first.

- **Colours change by layer**: a tile, a table or a window is `--cb-layer`, and inside it fields are `--cb-field-2`.
  The header is Gray 100 in both halves, so the tokens are set again on it.
- **Shapes**: buttons are square with the icon at the end; what is on or off by itself is a selectable tag (round);
  one of several is a content switcher. No shadow except under a menu.
- **First page**: `CarbonMenu` in `ui/menus.tsx`. **Icons**: `tools/icons/sets/carbon`, IBM's own. **Font**: IBM Plex Sans.

## The desktop window's bar

Where a theme paints a bar of its own at the top (Aero, Redmond, Fluent, Libadwaita, Breeze, Liquid Glass, Carbon), the
strip with the window's buttons lies over it. Electron adds up the drag areas in page order and the last one wins, so
that strip must have `-webkit-app-region: initial` there: `drag` swallows every click on the bar, and `no-drag` (or
`none`, which Chromium reads as `no-drag`) stops the bar from moving the window. A browser shows none of this. Try the
packaged app with a real mouse.
