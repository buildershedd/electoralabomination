# Electoral Abomination Builder

A small app that builds and packages the three native versions of Electoral Abomination from this
copy of the code, without typing build commands:

| Card | What it makes | Where it lands |
|---|---|---|
| **Mac app** | The native macOS app (SwiftUI, universal, macOS 15+), signed ad hoc, plus a zip to share | `mac/ElectoralAbomination/build/` |
| **Android app** | A debug-signed APK with all data inside, for sideloading | `mobile/android/app/build/outputs/apk/debug/` |
| **Desktop app** | The Electron app: Windows installer and zip, macOS zip, Linux AppImage | `desktop/release/` |

## Opening it

Double-click the launcher for your system in this folder:

- **macOS:** `Build Electoral Abomination.command` (the first time, right-click → Open).
- **Windows:** `Build Electoral Abomination.bat`.
- **Linux:** `build-electoral-abomination.sh` (or run it from a terminal).

Or from the repository root: `node tools/builder/server.mjs` (`npm run builder`). It needs Node.js 22
or newer and nothing else to start. It opens a page in your browser; keep the small window it runs
in open while you build.

## What it does

Each card lists what its build needs, ticked when it's there, with how to fix it when it isn't:

- **Mac app:** a Mac, Xcode (or its command line tools), Swift, and the Xcode licence accepted
  (`sudo xcodebuild -license`). Steps: `npm install` (if needed) → `mac/prepare.sh` (bundles the
  engine, copies map data) → `mac/ElectoralAbomination/build.sh` (Apple silicon + Intel, joined with
  `lipo`) → zip.
- **Android app:** Java 21 and the Android SDK (platform 36). Type or paste the SDK folder into the card
  and press *Use this SDK* if it isn't found; that writes `mobile/android/local.properties`. Steps:
  `npm install` in `mobile/` (if needed) → build the offline site → bundle it with its fonts →
  `npx cap sync android` → `./gradlew assembleDebug`.
- **Desktop app:** tick Windows, macOS and/or Linux. Steps: the same offline site → `npm install` in
  `desktop/` (if needed; Electron is a large download) → `electron-builder`. The Windows installer
  (NSIS) needs Wine when built on macOS or Linux; without it you get the Windows zip only (unzip, run
  `electoral-abomination.exe`). Built on Windows you get both.

The log streams as it goes, with *Step n of m*. When it finishes it lists the files it made and their
sizes; *Open its folder* opens the folder. Steps already done (packages installed) are skipped, so a
failed build can simply be run again after fixing what the log says.

Builds run one at a time. The page only talks to the builder on this computer (127.0.0.1), and each
page gets a one-off token, so other web pages can't start builds.

## Notes

- The apps are unsigned or ad hoc signed: the first launch on another Mac is right-click → Open; Windows
  SmartScreen may ask once; the APK is debug-signed (a store release needs your own key).
- The desktop app's settings (`desktop/package.json`) now include Windows. `publish` points at a
  future download folder on the data site; nothing is uploaded (`--publish never`).
- The builder is English only; the apps it builds have every language.
