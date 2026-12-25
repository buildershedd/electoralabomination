# Electoral Abomination for Android

A [Capacitor](https://capacitorjs.com) app around the static site. Everything ships inside the APK:
the map, precinct and district data, the historic results, and every theme's fonts, so the app
works with no connection. The site inside is the same one the published page serves; in the app
the page carries the `native-app` class (set in `web/index.html` from Capacitor or the `EAApp/`
user agent), which loads the bundled fonts (`gf/`) instead of Google Fonts and adds safe-area
padding (`src/themes-mobile.css`).

## Build

Needs Node 22+, Java 21, Gradle 8.14 (or the wrapper) and the Android SDK (platform 36, build tools 36).

    cd mobile
    npm install
    echo "sdk.dir=/path/to/android-sdk" > android/local.properties
    npm run apk        # static site -> www/ (with fonts) -> android/ -> app-debug.apk

The APK lands in `android/app/build/outputs/apk/debug/app-debug.apk`, signed with the debug key
(install it by sideloading; a store release needs your own signing key: `./gradlew assembleRelease`
with a signing config).

The steps one by one:

- `node build-web.mjs`: bundles `../src` with `web/main.tsx` (a static entry) into `dist/`, and copies
  the data from `../public` (not `m/`, the plan bins already packed into `mb/`). That includes `xd/`,
  `settle.json` and `reference.json`. `web/packs.functions.ts`
  stands in for the picture-pack server functions, which need the server.
- `node build-app.mjs dist ../src/theme/themes.ts`: copies `dist/` into `www/` and downloads each
  theme's Google Fonts (Latin, Cyrillic, Greek, Hebrew and Vietnamese subsets) into `www/gf/`.
- `npx cap sync android`: copies `www/` into the Android project.
- `python3 ../tools/icons/make.py`: redraws the launcher icon (an adaptive icon of vector layers, with the one-colour
  layer Android 13 tints to the wallpaper) and the splash screens. `tools/make-icons.py` writes the site's favicon.

## Scenario files

Save file / Open file (`.elabs`, `src/state/elabs.ts`, `src/ui/scenarioFile.ts`) use two native
plugins, `@capacitor/filesystem` and `@capacitor/share`, registered in `web/main.tsx` so the site can
reach them through `window.Capacitor.Plugins` without importing Capacitor itself. Saving writes to
`Documents/Electoral Abomination/` (the storage permissions in the manifest are only for Android 9
and 10); if that fails, the file goes to the share sheet. Opening uses the system file picker.

`android/` is the Capacitor project (app id `app.electoralabomination`, min SDK 24, target 36).
Build outputs and the copied site are git-ignored.

Or use the graphical builder: [`tools/builder/`](../tools/builder/README.md) checks Java and the SDK and runs these steps for you.
