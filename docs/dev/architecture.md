# Architecture

[Documentation home](../README.md)

## The repository

The repository is a Grok App Builder project (a TanStack Start / Vite app with a small server)
that hosts the Electoral Abomination app. The app itself is plain React and TypeScript under
`src/`, with its engine free of the DOM.

```
src/
  routes/          TanStack routes: __root.tsx (document head, stylesheets), index.tsx (mounts ui/App)
  engine/          the simulator: pure TypeScript, no DOM (browser, worker, Node tests, JavaScriptCore)
  data/            states, parties, eras, decades, templates, issues, 2024 and 2026 results (generated tables)
  state/           settings store, share links, .elabs files, map data loading, pictures, prefs
  ui/              React components: App, the ballot, map, results, editors, night broadcast, wizard
  theme/           theme definitions (builtin.ts), .elabstyle (elabstyle.ts, stylemap.ts), effects (fx.ts)
  i18n/            core.ts (t(), plurals, numbers), en.ts source catalog, one file per language, place names
  tts/             the built-in speech synthesiser
  *.css            base styles, per-theme stylesheets
  components/, lib/  Grok platform pieces and older components (kept as they are)
public/            map data, district plans, logos, fonts, sound effects (see Data and maps)
tools/             data preparation, plan drawing, the native-app builder, screenshot checks
test-ea/           the app's tests (Node's test runner)
mac/, mobile/, desktop/, tty/, native/   the native apps
server/, scripts/, public/__grok/  Grok platform pieces: never change these
```

## The builds

- **The repository's own build** (`npm run dev`, `npm run build`): Vite builds the TanStack app;
  `src/routes/index.tsx` mounts `ui/App`. Deployed to Vercel. Large data folders (`mb/`, `g/`, `p/`,
  `xd/`, `h/`) are served from GitHub Pages (`buildershedd/electoralabomination-data`, set by
  `VITE_DATA_BASE`); `dataFetch()` in `state/geostore.ts` tries that address first, then the site's
  own copy. After changing those folders run `node tools/publish-data.mjs`.
- **Static builds**: `mobile/build-web.mjs` bundles `src/` with a static entry (`mobile/web/main.tsx`)
  into a self-contained site (used by the Android and desktop apps). Claude keeps an equivalent
  esbuild bundle (`build.mjs`) for its published preview; every stylesheet must be listed in
  `routes/__root.tsx`, `mobile/build-web.mjs` and that build.
- **Native Linux** (`native/linux`) runs the same bundle as the Mac app (`mac/core`) in JavaScriptCoreGTK. A change to
  `mac/core` reaches both: check it with `make -C native/linux test` after `./native/linux/build-resources.sh`.
  Its screens (editors, talks, Simulate, night, borders) are lists of controls from `mac/core/pages.ts`; what
  the Adwaita and Breeze layouts show below the headline and on the start screen is `mac/core/screen.ts`.
- **Native Windows** (`native/windows`) runs the same bridge in Node 13. It and the Linux app draw their results
  map from `EA.mapWorld` (`mac/core/map-world.ts`) with the projection in `native/common/geo.h`.
- **The Mac app** bundles `src/engine`, `src/state` and `src/i18n` with `mac/core/build-core.mjs`
  and runs them in JavaScriptCore.

## From a setting to the screen

1. **Settings** live in the store (`state/store.ts`): one `Settings` object (`engine/types.ts`),
   with undo history, kept in localStorage and mirrored into the address bar's hash as a share code
   (`state/share.ts`).
2. **The simulator** (`engine/simulate.ts`, class `Simulator`) takes the settings and returns a
   `RunResult`: for every place its seats, vote shares, districts and (once precincts are loaded)
   counted votes; plus national totals and the majority line. It works out the places in play
   (decade, Expanded America, edited borders), apportions seats, runs the vote model, allocates
   seats under the chosen system, and, for districts, uses the premade or hand-drawn plan.
3. **Map data** (`state/geostore.ts`) loads on demand: county shapes and votes (`geo.json`), a state's
   precinct units (`p/XX.json`), shapes (`g/XX.json`), district plans (`mb/…`), Expanded-place
   divisions (`xd/`), map references (`reference.json`). Components subscribe and redraw when data
   arrives.
4. **The UI** (`ui/App.tsx`) lays out the ballot and results for the current theme. The map is a
   canvas (`ui/WorldCanvas.tsx`, flat or a globe, everything in longitude and latitude) with id-raster
   picking for hover and click. What an open place shows comes from `ui/openPlace.ts` (its districts,
   counties or precincts), `ui/joinedLand.ts` (a place joined from others) and `ui/seatLand.ts` (real
   constituencies); an edited US map's states come from `ui/holderLand.ts` and are painted by
   `ui/holderPaint.ts` (a county split between states inside its own outline, because precincts'
   outlines miss it by a little), and the lines between them are traced from that same painting;
   `ui/GeoMap.tsx` and `ui/mapdraw.ts` hold the colouring and shapes the maps share.
5. **Themes** (`theme/themes.ts`) set CSS variables and attributes on `<html>` (`data-theme`,
   `data-family`, `data-mode`, `data-kit`, `data-kin`), and the stylesheets do the rest.

## Election night

`engine/night.ts` turns a finished Electoral College run into a deterministic count (seeded by the
night number and the polling miss). `ui/night/` draws the broadcast on one canvas: `plan.ts` decides what is
on screen at each minute, `nightScript.ts` picks the lines, `gl/` is the studio in 3D (Three.js, a
separate chunk), `cv/gfx.ts` the graphics over it, and the rest of `cv/` the flat studio for devices
without 3D. `ui/live/` shows the same count on the normal page at the speed of
the clock.

## Special layouts

Some themes replace the page's layout: `ui/redmond/` (Windows 2000 management console),
`ui/Ribbon.tsx` (Aero's ribbon), `ui/Cli.tsx` and `ui/tty/` (the Terminal theme's command line),
`ui/WindowChrome.tsx` (the desktop app's window frame, in every theme).
