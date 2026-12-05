# Electoral Abomination for macOS

A native SwiftUI app (macOS 15 or later, universal: Apple silicon and Intel). It is not a web view
and not Electron: every window, control and the map are drawn by SwiftUI and Core Graphics. The
election engine is the web app's own code (`src/engine`, `src/state`, `src/i18n`), bundled by
`mac/core/build-core.mjs` and run in Apple's JavaScriptCore, so results match the web app exactly.

- `mac/core/` – the bridge: `core.ts` exposes the engine as a JSON API (`globalThis.EA`), `data.ts`
  reads the map files from the app bundle, `env.ts` supplies what JavaScriptCore lacks, and
  `strings.ts` holds the Mac-only menu and window strings in all 13 languages.
- `mac/ElectoralAbomination/` – the Swift package: `Engine.swift` (JavaScriptCore host),
  `AppModel.swift`, the windows (`ContentView`, `SettingsSidebar`, `MapView`, `ResultsInspector`,
  `Editors`, `NightAndInfobox`), and `Elabs.swift` (the same .elabs file format as the web app).

Build: `npm run build`, then `mac/prepare.sh`, then on a Mac with Xcode
`mac/ElectoralAbomination/build.sh`. The app lands in `mac/ElectoralAbomination/build/`. It is signed
ad hoc, so another Mac asks to confirm the first launch (right-click → Open).
