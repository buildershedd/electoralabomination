# The apps

[Documentation home](../README.md)

Besides the website there are four ways to run Electoral Abomination. All of them work offline.

| App | Platform | What it is |
|---|---|---|
| Mac app | macOS 15 or later (Apple silicon and Intel) | A native SwiftUI app; the election engine is the web app's own code, run in JavaScriptCore, so results match exactly. It has the web app's features in Mac form: Edit borders (⇧⌘B), cities, towns and roads, precinct results for an open state, the coalition builder, Set up (⇧⌘U), Election night and the infobox |
| Android app | Android | The website inside a Capacitor app, with every map, result and font bundled |
| Desktop app | Windows, macOS, Linux | The same offline site in an Electron window, with the window buttons drawn in the theme's style |
| TTY program | Linux terminal | A separate program in C: full-screen setup (`./ea`) or one printed election (`./ea run`), state level only |

## Building them: the builder

`tools/builder/` is a small app that builds the native versions without typing commands. Double-click
the launcher for your system (`Build Electoral Abomination.command` on macOS, `.bat` on Windows,
`build-electoral-abomination.sh` on Linux), or run `npm run builder`. It opens a page with one card
per app, lists what each build needs (ticked when present, with how to fix it when not), and runs the
build with a log.

- **Mac app** needs a Mac with Xcode; the result is signed ad hoc, so the first launch on another Mac
  is right-click → Open.
- **Android app** needs Java 21 and the Android SDK; it makes a debug-signed APK for sideloading.
- **Desktop app** makes a Windows installer and zip, a macOS zip and a Linux AppImage.

Details for developers: [The native apps](../dev/apps.md), and the READMEs in `mac/`, `mobile/`,
`desktop/`, `tty/` and `tools/builder/`.

## Updates

The apps (Windows, macOS, Linux, Android and the native Mac app) check for a new release each time they
open. If there is one for your system, you're asked whether to update now or stay on your version. Updating
downloads it, installs it and reopens the app; on Android, the system installer asks you to confirm (and the
first time, to allow Electoral Abomination to install apps).
