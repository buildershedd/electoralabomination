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

The icons (Windows' and Linux's two) are drawn by `tools/icons/make.py`.

Or use the graphical builder: [`tools/builder/`](../tools/builder/README.md). Windows builds: `npm run pack:win` (the installer needs Wine off Windows; the zip doesn't).

The Windows zip also holds `Windows 7 icon.ico`, for a shortcut (its Properties > Change Icon).

## If the window stays empty on Linux

The app starts again by itself with plainer graphics when the graphics process crashes (see "Graphics on
Linux" in [docs/dev/apps.md](../docs/dev/apps.md)). `ELECTORAL_GRAPHICS=1` or `2` picks that by hand.

## See-through themes

Aero, View and Liquid Glass let the desktop show through the window: on macOS blurred (the window's
vibrancy), on Linux plain see-through where a compositor runs (set `ELECTORAL_NO_TRANSPARENCY=1` if
your desktop has none). The window is made see-through once, when it opens; every other theme paints
an opaque page over it. Windows keeps an opaque window (a frameless window can't show Acrylic
reliably). The web app is unchanged.
