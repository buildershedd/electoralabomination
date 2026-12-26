# Electoral Abomination, native Windows

No Electron and no browser: a Win32 window over the web app's own engine, which runs in Node beside it
(`host.js`, one JSON line each way). For 64-bit Windows 7 and later.

The controls are Windows' own, so the look follows the system: Aero on 7, the flat look on 8 and later. The app
draws the map (Direct2D) and, for the Ribbon layout on Windows 11, an Office-style ribbon (`src/ribbon.cpp`), as
Windows has no control like it. Toolbar icons come from each version's own set (`src/icons.cpp`). Win32's other
controls go only part of the way to Windows 11's Fluent.

## Build

Cross-compiled on Linux (Ubuntu names):

```
sudo apt install g++-mingw-w64-x86-64 nlohmann-json3-dev nodejs zip imagemagick
(cd ../../mobile && npm install)   # for esbuild, unless the repository's root already has it
./build.sh                         # build/Electoral_Abomination-<version>-windows-x64.zip
```

The first build downloads Node 13.14.0, the engine's runtime, into `build/tools`. Unzip anywhere and run
`Electoral Abomination.exe`. Settings are kept in `%APPDATA%\Electoral Abomination`.

## Parts

- `src/main.cpp`: the window, its controls and the map's tools. `src/panel.cpp`: scrolling columns of controls.
- `src/map.cpp`: the maps. The projection is `../common/geo.h`, shared with the Linux app.
- `src/engine.cpp` and `host.js`: the engine (`mac/core`, the same bridge the Mac and Linux apps use).
- `--page borders` (or `parties`, `simulate`…) opens on that screen; `--layout ribbon` picks a layout.

## State

Run only under Wine so far, never on real Windows. Under Wine long map outlines can throw thin spikes, and a
window can keep old pixels after being resized.
