# elabs for macOS

A native SwiftUI app (macOS 15 or later, universal: Apple silicon and Intel). It is not a web view
and not Electron: every window, control and the map are drawn by SwiftUI and Core Graphics. The
election engine is the web app's own code (`src/engine`, `src/state`, `src/i18n`), bundled by
`mac/core/build-core.mjs` and run in Apple's JavaScriptCore, so results match the web app exactly.

- `mac/core/` – the bridge: `core.ts` exposes the engine as a JSON API (`globalThis.EA`), `data.ts`
  reads the map files from the app bundle, `env.ts` supplies what JavaScriptCore lacks, and
  `strings.ts` holds the Mac-only menu and window strings in all 21 languages, and in Pinyin.
- `mac/core/borders-editor.ts` – the borders editor's state and actions (the web editor's, without
  React): Swift sends county, precinct and unit indices and draws what `bdModel` / `bdMap` describe.
- `mac/ElectoralAbomination/` – the Swift package: `Engine.swift` (JavaScriptCore host),
  `AppModel.swift`, the windows (`ContentView`, `SettingsSidebar`, `MapView`, `ResultsInspector`,
  `Editors`, `NightAndInfobox`, `BordersEditor`), `Overlay.swift` (cities, towns and roads),
  `CoalitionAndSetup.swift` (the coalition builder and the Set up assistant), and `Elabs.swift`
  (the same .elabs file format as the web app).

What the web app has, the Mac app has too: the precincts layer for an open state, cities, towns and
roads (View menu or the map pin in the toolbar), Edit borders (Simulation menu, ⇧⌘B; States and
Districts modes with every tool), the coalition builder (House), Set up (⇧⌘U), and a see-through
window (Settings). Themes are the web app's; the Mac app uses the system's own look.

The world map draws Britain, Germany, Japan and South Korea by their real constituencies, on their own
maps under their own parties (`seatResults` and `seatLand` in `core.ts`, `SeatShapes` in
`WorldMap.swift`; View > Districts turns them off). The infobox and Election Night draw every map but
the United States' with the same `WorldMapView`.

**The icon** is `Resources/AppIcon.icon`, an Icon Composer file: macOS 26 and later draw its glass, and
follow the dark, clear and tinted looks. `build.sh` compiles it with Xcode's `actool`. Where that
can't run (an Xcode older than 26, or one that was updated and not opened since: `xcodebuild
-runFirstLaunch`), the app gets `Resources/AppIcon.iconset`, pictures of the same icon
(`tools/mac-icon/make.py`).

Build: `npm run build`, then `mac/prepare.sh`, then on a Mac with Xcode
`mac/ElectoralAbomination/build.sh`. The app lands in `mac/ElectoralAbomination/build/`. It is signed
ad hoc, so another Mac asks to confirm the first launch (right-click → Open).

## Building without a Mac

`.github/workflows/mac.yml` builds the app on GitHub's `macos-26` runner when `mac/`, `src/` or `public/` changes on
`main` or the work branch (or from the Actions page once the workflow is on `main`). The universal, ad-hoc signed zip is
the run's `elabs-mac` artifact; it is not released or notarised. A green build doesn't mean the app was run.

## Building it, step by step (for Grok or anyone)

This needs a Mac with Xcode (the owner's Mac mini works; a Linux box can't link Apple's frameworks).

1. **Once per Mac:** install Xcode and run `sudo xcodebuild -license` in Terminal (type `agree`).
   The owner has already done this on the Mac mini.
2. **Prepare the resources** (any machine with Node, from the repository root):
   `npm install` if you have not, then `mac/prepare.sh`. That bundles the engine into
   `mac/ElectoralAbomination/Resources/core.js`, copies `geo.json`, `p/`, `h/`, `mb/`, `g/` and what the
   world map needs of `w/` from `public/` into `Resources/data/`, and copies `public/logos` for the party symbols. If you change anything under
   `src/engine`, `src/state`, `src/i18n` or `mac/core`, run `prepare.sh` again: the app runs that code.
3. **Build on the Mac:** copy `mac/ElectoralAbomination/` (with its `Resources/`) to the Mac, then in
   Terminal `cd` into it and run `./build.sh`. It builds Apple silicon and Intel separately, joins
   them with `lipo` and signs ad hoc. Output: `build/elabs native.app` (universal, macOS 15+).
4. **Hand it over:** `cd build && ditto -c -k --keepParent "elabs native.app" "elabs.zip"`.
   On another Mac the first launch is right-click → Open (it isn't notarised).

Notes: Package.swift is tools-version 6.0 in Swift 5 language mode (needed for `.macOS(.v15)`).
`swift build` puts binaries under `.build/<arch>/<arch>-apple-macosx/release/` on some toolchains
and `.build/<arch>/release/` on others; build.sh asks `--show-bin-path`, so either works.
Liquid Glass code is behind `#available(macOS 26, *)` (Glass.swift), so the macOS 15 build still runs.
On the Mac mini the project was last built from `~/src/ea-mac` (a copy, not a git checkout).

Or, on the Mac, double-click `tools/builder/Build elabs.command`: the graphical builder checks Xcode and runs prepare.sh, build.sh and the zip for you.
