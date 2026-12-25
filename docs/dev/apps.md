# The native apps

[Documentation home](../README.md)

## Mac (`mac/`)

A native SwiftUI app for macOS 15 or later (universal: Apple silicon and Intel). It is not a web view:
every window, control and the map are drawn by SwiftUI and Core Graphics. The election engine is the
web app's own code, run in JavaScriptCore, so results match the website exactly.

- `mac/core/`: the bridge. `core.ts` exposes the engine as a JSON API (`globalThis.EA`), `data.ts`
  reads the map files from the app bundle (and follows `@<group>` plan pointers), `env.ts` supplies
  what JavaScriptCore lacks, `strings.ts` holds the Mac-only menu and window strings in every language.
  `build-core.mjs` bundles `src/engine`, `src/state`, `src/i18n` and the bridge into `core.js`.
- `mac/ElectoralAbomination/`: the Swift package: `Engine.swift` (the JavaScriptCore host),
  `AppModel.swift`, the windows (`ContentView`, `SettingsSidebar`, `MapView`, `ResultsInspector`,
  `Editors`, `NightAndInfobox`, `BordersEditor`), `Overlay.swift` (cities, towns and roads from
  `reference.json`), `CoalitionAndSetup.swift`, `Elabs.swift` (the same `.elabs` format), `Glass.swift`
  (Liquid Glass behind `#available(macOS 26, *)`, and the see-through window).
- The borders editor keeps its draft in the engine (`mac/core/borders-editor.ts`, the web editor's
  logic without React): Swift hit-tests counties, precincts (`g/` shapes) and units and calls
  `bdBegin` / `bdPaint` / `bdEnd` for a stroke, `bdClick` for pick, fill and bucket, `bdDo` for the
  panel's actions, and draws `bdModel`, `bdMap` and `bdUnits`. When you add an editor feature on the
  web, add it there too.

- The world map (`WorldMap.swift`) draws the real constituencies of Britain, Germany, Japan and South
  Korea: `seatResults` gives each one's winner, margin, vote and name for the run, `seatLand` a place's
  outlines, once. The election night and infobox windows use the same view on every map but the
  United States'.
- The icon is `Resources/AppIcon.icon` (Icon Composer; macOS 26 draws its glass). `build.sh` compiles it
  with `actool`, or falls back to the pictures in `AppIcon.iconset`, which `tools/mac-icon/make.py`
  makes, with the Electron Mac app's `desktop/build/icon.icns`.

Build: `mac/prepare.sh` (bundles the engine and copies the data into `Resources/`), then on a Mac with
Xcode `mac/ElectoralAbomination/build.sh` (builds both architectures, joins them with `lipo`, signs ad
hoc). Run `prepare.sh` again after any change under `src/engine`, `src/state`, `src/i18n` or `mac/core`.

## Android (`mobile/`)

A Capacitor app around the static site, with all data and every theme's fonts inside the APK.

- `build-web.mjs` bundles `src/` with `web/main.tsx` (a static entry) into `dist/` and copies the data
  from `public/`. Every stylesheet must be in its list.
- `build-app.mjs` copies `dist/` into `www/` and downloads each theme's Google Fonts into `www/gf/`.
- `npx cap sync android` copies `www/` into the Android project; `npm run apk` does all of it and
  builds a debug APK (needs Java 21 and the Android SDK).
- In the app the page carries the `native-app` class (bundled fonts, safe-area padding in
  `themes-mobile.css`). `.elabs` files use `@capacitor/filesystem` and `@capacitor/share`.

- The launcher icon and the splash screens are drawn by `tools/icons/make.py` (see [Icons](#icons)).

## Desktop (`desktop/`)

Electron around the same offline site (`mobile/www`): `main.cjs` opens a frameless window,
`preload.cjs` exposes window controls, and `ui/WindowChrome.tsx` draws the title bar and window
buttons in the current theme's style. The window is made see-through once, at start: macOS vibrancy, Linux transparency where a
compositor runs (`ELECTORAL_NO_TRANSPARENCY=1` turns it off), Windows stays opaque. It is never
switched afterwards (switching on a live window left stale, patchy paint). The page marks `<html>`
`ea-see`, every theme paints its own opaque page, and Aero, View and Liquid Glass ask
`eaWindow.material` and get `desk-blur` (macOS) or `desk-clear` (Linux): they swap their backdrop
for a tint and drop backdrop filters, which can't see the desktop (`themes-chrome.css`). The web app
never gets these classes. `npm run pack` makes a Linux AppImage and a macOS zip;
`npm run pack:win` makes the Windows installer and zip.

**Graphics on Linux** (`graphics.cjs`, the first thing `main.cjs` loads):

- KDE's blur needs an X11 window, under XWayland on a Wayland session. Electron picks Wayland or X11 before
  `main.cjs` runs, so setting `ozone-platform` there only reaches the graphics process, which then looks for an
  X11 window that doesn't exist and crashes three times (`exit_code=139`, then `XGetWindowAttributes failed for
  window 1`) with no window at all. 3.3.3 to 3.8 did that. Now the app replaces itself once with
  `--ozone-platform=x11` on the command line (`process.execve`: same process, so an AppImage stays mounted).
- It does so only on KDE under Wayland, with `xprop` and an X11 display that answers, and without
  `ELECTORAL_NO_TRANSPARENCY=1` or a typed `--ozone-platform`. Otherwise the window is a Wayland one, opaque.
- If the graphics process still dies twice in the first 30 seconds, the app starts again a step down and
  remembers the step until the next version: 1 is an opaque window with Chromium's own choices, 2 is no
  graphics card. `ELECTORAL_GRAPHICS=0`, `1` or `2` picks a step for one run.

To try it without a KDE machine: `weston --backend=headless --xwayland`, then the packaged app as an ordinary
user with `XDG_CURRENT_DESKTOP=KDE` and that session's `WAYLAND_DISPLAY` and `DISPLAY`. Xvfb alone doesn't show it.

## Icons

Each platform gets the same mark, the arch over the word, in its own style. `tools/icons/art.py` draws
them and `python3 tools/icons/make.py` writes the files; don't edit the files by hand.

| Platform | Style | Files |
|---|---|---|
| Mac | Liquid Glass | `AppIcon.icon`, `tools/mac-icon/` (see Mac above) |
| Android | adaptive icon of square layers, which the phone cuts to its own shape, with a one-colour layer for themed icons; a near-square picture for phones that don't cut | `mobile/android/app/src/main/res/drawable/ic_launcher_*.xml` |
| Windows | Fluent: no tile, folded layers; the first letter alone under 40 pixels | `desktop/build/icon.ico` |
| Windows 7 | Aero: polished glass; the window's icon while the Aero theme is on (Windows and Linux) | `desktop/build/aero.ico`, `desktop/build/linux/aero/` |
| KDE and other Qt desktops | Breeze: flat, long shadow | `desktop/build/linux/breeze*` |
| GNOME and the rest of Linux | Adwaita: a block with thickness | `desktop/build/linux/adwaita*`, `symbolic.svg` |

On Linux `main.cjs` (`windowIcon`) gives the window Breeze's or Adwaita's by the desktop. The AppImage
carries both as icon theme files (`usr/share/icons`), and its own icon is Adwaita's. A Wayland desktop that
takes a window's icon from its menu entry shows that one.

`signExecutable: false` in `desktop/package.json` keeps the Windows build unsigned and still puts the icon and
the name into the `.exe` (`signAndEditExecutable: false` left Electron's own there).

## The builder (`tools/builder/`)

A local web app (`server.mjs`, `index.html`) that checks each build's requirements and runs it with a
live log: Mac (`prepare.sh` → `build.sh` → zip), Android (`build-web` → `build-app` → `cap sync` →
Gradle), Desktop (site → `electron-builder`). Launchers for macOS, Windows and Linux sit beside it.

## TTY (`tty/`)

A separate C program for a Linux terminal: the state-level model (no precincts), with a full-screen
setup (`./ea`) and a one-shot printed election (`./ea run`). See `tty/README.md`.

## Updates (Electron, Android, native Mac)

Each app checks GitHub at start (`https://api.github.com/repos/buildershedd/electoralabomination/releases/latest`).
If the latest release (not a draft or pre-release) has a later version than the app's own and a file for
that exact platform, the app asks whether to update; otherwise nothing shows. The website never checks.

| App | Its file in the release | How it updates |
|---|---|---|
| Windows (Electron) | `electoral-abomination-<v>-win-x64.zip` | unpacks, a batch script copies it over the app's folder after it quits, restarts |
| macOS (Electron) | `-mac-x64.zip` (or `-mac-arm64.zip` on Apple silicon) | ditto unpacks, a script replaces the `.app`, clears quarantine, reopens |
| Linux (Electron) | `-linux-x86_64.AppImage` | replaces the running AppImage (`$APPIMAGE`) and starts it |
| Android | any `.apk` (`-debug.apk` today) | downloads to the app's cache and opens Android's installer (first time: allow installing apps) |
| Mac (native) | `-mac-native.zip` (or `-mac-native.dmg`) | unpacks (or mounts the image), a script swaps the `.app`, clears quarantine, reopens |

Versions compare by number (`v3.3.1`, `3.2.2_3` = 3.2.2 build 3). Where an app can't replace itself
(a folder it can't write to, a development run, Linux not from an AppImage) it opens the release page.
The Android APK only installs over the old one when both are signed with the same key.

Code: `src/state/update.ts` (check and file choice, tested in `test-ea/update.test.ts`) and
`src/ui/UpdatePrompt.tsx` (the prompt, in `mobile/web/main.tsx`, so Electron and Android), `desktop/updater.cjs`,
`mobile/android/.../UpdaterPlugin.java`, `mac/.../Updater.swift`. Strings: `up.*` in every catalog.
**Keep the release file names** above when packaging, or the apps won't find their update.
