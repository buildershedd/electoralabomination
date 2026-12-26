# Electoral Abomination, native Linux

No Electron and no browser: the web app's own engine runs in JavaScriptCoreGTK, under three fronts written in C
(the Qt one in a little C++).

| Program | Front |
|---|---|
| `electoral-abomination-gtk` | GTK 4 |
| `electoral-abomination-qt` | Qt 6 |
| `electoral-abomination-tty` | the terminal (ncurses) |

## Build

Ubuntu or Debian (other distributions have the same libraries under their own names):

```
sudo apt install build-essential pkg-config libjavascriptcoregtk-6.0-dev libjson-glib-dev libgtk-4-dev qt6-base-dev libncurses-dev
(cd ../../mobile && npm install)   # for esbuild, unless the repository's root already has it
./build-resources.sh               # bundles the engine and links the map data (needs Node)
make
make test
sudo make install                  # optional: PREFIX=/usr/local
```

The programs look for `resources/` beside themselves, then `../share/electoral-abomination`, or wherever
`EA_DATA` points.

## What's here and what isn't

All three: the results, the closest races, each place's figures, every setting the engine lists (decade and past
elections, other countries' elections, chamber, size, system, mood, places), undo, reset, share codes, and the
scenario kept between runs. The GTK and Qt fronts add the map (the county map, the Expanded map, or a country's
real constituencies) and the Mac, Ribbon, Classic and Ballot layouts.

Not yet: the parties, tickets, issues and borders editors, election night, coalition talks, Simulate, the
infobox, the world and continent maps, themes, and packages (.deb, Flatpak). The Electron app is still the
released Linux one. `tty/`, the older state-level terminal program, is left as it was.

## Parts

- `src/engine.c` runs `core.js` (`mac/core`, the same bridge the Mac app uses) and gives it files, storage and a
  log. Settings live in `~/.config/electoral-abomination-native`.
- `src/map.c` turns what the engine says into coloured shapes, for both windowed fronts.
- `src/gtk.c`, `src/qt.cpp`, `src/tty.c` draw.
