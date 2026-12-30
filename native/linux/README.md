# elabs, native Linux

No Electron and no browser: the web app's own engine runs in JavaScriptCoreGTK, under three fronts written in C
(the Qt one in a little C++).

| Program | Front |
|---|---|
| `electoral-abomination-gtk` | GTK 4 and libadwaita (1.5 or later) |
| `electoral-abomination-qt` | Qt 6 |
| `electoral-abomination-tty` | the terminal (ncurses) |

## Build

Ubuntu or Debian (other distributions have the same libraries under their own names):

```
sudo apt install build-essential pkg-config libjavascriptcoregtk-6.0-dev libjson-glib-dev libadwaita-1-dev qt6-base-dev libncurses-dev libgstreamer1.0-dev libgstreamer-plugins-base1.0-dev
(cd ../../mobile && npm install)   # for esbuild, unless the repository's root already has it
./build-resources.sh               # bundles the engine and links the map data (needs Node)
make
make test
sudo make install                  # optional: PREFIX=/usr/local
```

The programs look for `resources/` beside themselves, then `../share/electoral-abomination`, or wherever
`EA_DATA` points.

## The two windows

Each is laid out as the web app is in that desktop's look. Both have a start screen, the toolbar, the ballot
sidebar, and the headline, seat bar, map, closest races, tally, chamber, government, coalitions, canvass and
model notes; Preferences is a page of its own.

- **GTK (Adwaita):** the start screen shows one map at a time.
- **Qt (Breeze):** the start screen has a search box, a sidebar of maps, the chosen one in a card, then a card for
  each map and each past election. Widgets, colours, font and icons follow the Qt theme (Plasma's, or
  `QT_QPA_PLATFORMTHEME`, `QT_STYLE_OVERRIDE` or `-style`); with none, it's Fusion in Breeze's colours.
  The web's Breeze cards and highlights appear only under Breeze or with no theme. The AppImage
  runs the Qt window on the system's Qt 6 (6.4 or later) where there is one, so those themes work; without it,
  on the Qt it carries, which can't load them.

Under the map, as on the web: Flat or Globe, Add land, Other land, See-through, Select (pick a place with the arrow
keys), Cities, Towns and Roads. Whole places are filled by their result, or each real constituency where there are
any; a tied place takes its parties' colours mixed, where the web app stripes them.

Differences from the web app: no party symbols,
no "Make your own" map on the start screen, the past elections' pictures aren't coloured by their result (and only
the Qt window has that gallery, as on the web), and Set up shows one question's control at a time in a small window.

## What's here and what isn't

All three: the results, closest races and each place's figures; every setting; past and foreign elections; undo,
reset and share codes; the scenario kept between runs; and the screens for parties, tickets, issues, coalitions
(with the talks you lead yourself), Simulate, the infobox, election night and the command line. The GTK and Qt
fronts add the map (flat or a globe, with real constituencies), the
borders editor's painting, and the Mac, Ribbon, Classic, Ballot, Neo and Command layouts. In the terminal the
screens are under `m`; painting borders needs a pointer, so it isn't there. Language and layout are in Preferences,
at the end of the screens' menu; themes are the toolkit's own.

Plainer than the web app:

- Election night is the count on the map and in figures, with no broadcast graphics, presenters or voices.
- The infobox is shown as figures (copy it as wikitext); it isn't drawn as an article box and has no map.
- No themes, no candidate pictures or party symbols.
- The borders editor has no county search.

The Electron app is still the released Linux one. `tty/`, the older state-level terminal program, is left as it
was: whether it goes is still open.

## Package

```
./package.sh    # build/elabs-<version>-<arch>-native.AppImage
```

One file with all three fronts and their libraries. It opens Qt on KDE and LXQt, GTK on other desktops and the
terminal program where there's no display; `--gtk`, `--qt` or `--tty` as the first argument chooses. The first run
downloads linuxdeploy into `build/tools`.

Built on Ubuntu 24.04, so it wants a system with glibc 2.39 or newer. Graphics libraries and fonts are the
system's own, as usual for AppImages. No Flatpak.

## Parts

- `src/engine.c` runs `core.js` (`mac/core`, the same bridge the Mac app uses) and gives it files, storage and a
  log. Settings live in `~/.config/electoral-abomination-native`.
- `mac/core/pages.ts` describes each screen as a list of controls; the fronts draw them and send back what was
  used. A new control or screen goes there, not in the fronts.
- `src/world.c` is the results map both windowed fronts draw, over the projection in `../common/geo.h` (the Windows
  app's too). `src/map.c` is the borders editor's.
- `src/gtk.c`, `src/qt.cpp`, `src/tty.c` draw. `EA_PAGE=simulate` (or `parties`, `borders`…) opens the GTK or Qt
  front on that screen; `electoral-abomination-tty --page simulate` prints it.

## The intro film

The GTK and Qt programs play it on a first start, or after an update with the rename first (`src/intro.c`,
GStreamer). Running it needs the plugins for WebM: `gstreamer1.0-plugins-base gstreamer1.0-plugins-good
gstreamer1.0-pulseaudio`; without them the app simply starts. The AppImage carries its own (its Qt window on the system's Qt uses the
system's). The terminal front has
no film.
