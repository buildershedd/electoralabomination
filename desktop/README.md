# Electoral Abomination for the desktop

The same offline site as the Android app (`mobile/www`), in its own window.
Intel Macs on macOS 15 or newer, and 64-bit Linux.

Build the site first (`cd mobile && node build-web.mjs && node build-app.mjs dist ../src/theme/themes.ts`),
then from this folder:

    npm install
    CSC_IDENTITY_AUTO_DISCOVERY=false npm run pack

`release/` gets an AppImage and a zip of the Mac app. The Mac app is unsigned:
right-click it and choose Open the first time. Apple Silicon Macs run it through Rosetta.
The window has no system frame. Minimize, maximize and close are drawn in the page, in the
colours of whichever theme is on.
