# The plan for 4.0

[Documentation home](../README.md)

The owner's list for 4.0 (26 December 2026), in the order proposed for building it. Lines marked **Proposed** or
**Open** are Claude's, and the owner's to change. Tick a stage off here when it is on `main`.

## What 4.0 is

| Part | The owner's words, in short |
|---|---|
| Real ballots | Voters rank or score parties, with new electoral systems |
| Coalitions | Work the way they did in 1.0, but more realistic |
| Simulate | A new button that runs the current scenario 1,000 times: odds, range and averages |
| More countries | Real constituencies for more countries |
| Design | A massive overhaul. The Election night theme, "the main theme", is completely redone. No theme breaks |
| Preferences | The new place for every setting that isn't about the election, theme settings included |
| Layouts | Theme's custom (every theme's default), Ribbon, Classic (Version 1's layout), Mac, Ballot; each adapted for phones |
| Election night mode | A complete overhaul: more realistic, livelier, many more lines |
| Native apps | Linux in C (Qt 6, GTK 4 or TTY), Windows back to 7 (Aero, Metro and Fluent), Android (with the themes); all of them and the Mac app have the layouts |
| Mac app | Scenarios and the like move from the bar to the main menu |
| Name | Electoral Abomination becomes **elabs**. The logo stays |

## Stage 1: the engine

**Simulate.** Built (`odds.ts`, `docs/dev/engine.md`). The owner wants it to change the page: the map and every figure show the
average of the runs, with the odds and ranges in a window and a way back to the single result.

**Coalitions.** Built (`government.ts`): the government forms by itself as in 1.0, with its bracket on the seat bar, and
**Negotiate** lets the player lead the talks. Picking by hand is still there.

**Real ballots.** Built (`ballots.ts`, `docs/dev/engine.md`): ranked, two rounds, approval and score for any race with one
winner, and the single transferable vote. The count is shown round by round in the place's panel.

## Stage 2: Preferences, layouts and the new look

- **Preferences** and four layouts (Ribbon, Classic, Mac, Ballot) are built; see `docs/dev/themes.md`.
- **Neo** is the sixth layout: Election night's own, and any theme can use it. Election night can use the others too.
- **Election night** is redrawn from the logo and is what the app opens in; **Neo** is its layout, and any theme can use it.

## Stage 3: election night mode (done on the work branch)

- The broadcast is real 3D (`src/ui/night/gl/`, Three.js, loaded when a broadcast opens): hosts, sets, map,
  lights and cameras are all modelled in code, so there are no model files. The graphics over it are new
  (`cv/gfx.ts`, and `cv/packages.ts` for Studio, after a US network's decision night, and Alert Desk, after a cable
  channel's). Neon Stream is as it was, by the owner's choice. The old flat studio stays for devices without WebGL 2 or too slow for it.
- New on air: calls held back, batches of votes, another network's early call, milestones, recounts, late-night
  lines, what the trailing side needs, answers from the other hosts, and more small talk, in every language.
- On some nights (about one in thirteen, one in six when the polls miss) one close state is called early for the
  wrong side, then pulled back. Central Broadcast never admits one, and Neon Stream has none.
- Still open: Central and Neon keep their own small talk, and the flat studio could be deleted if every device we care about runs the 3D one.

## Stage 4: more countries (done on the work branch, less India)

- As for Britain, Germany, Japan and South Korea (`data/abroad.ts`, `public/w/`, `tools/gen-jpkr`). The owner's countries, in
  the proposed order: Canada, France (two rounds), Australia (ranked ballots), India. The last three wait for stage 1.
- **Canada** (done on the work branch): the 2025 election on all 343 ridings (`tools/gen-ca`).
- **France** (done on the work branch): 2024 on the 558 constituencies at home and overseas, both rounds
  (`tools/gen-fr`); the 19 seats abroad and in the collectivities aren't places on the map.
- **Australia** (done on the work branch): 2025 on all 150 divisions, ranked ballots, each with the count's final two
  (`tools/gen-au`).
- **India**: skipped for now, by the owner's choice (26 December 2026). The Election Commission's 2024 statistical
  report downloads only after agreeing that it is for academic and research use (not accepted), and no 2024
  constituency results were found on data.gov.in. Boundaries are available from DataMeet (CC BY 2.5 IN).

## Stage 5: native apps

- **One engine.** The Mac app runs the web's own engine in JavaScriptCore, through `mac/core`. The others should do the same,
  so results agree everywhere. Rewriting it in C, C# and Kotlin would make four engines to keep in step.
- That needs a JavaScript engine with a compiler. Without one, a night takes 36 ms, not 4.7, and a House run 21 ms, not 3:
  1,000 nights would be 36 seconds, before any precincts.
- **Linux**: a C core shared by three fronts. GTK 4 is C; Qt 6 is C++, so its front needs a thin C++ layer. JavaScriptCoreGTK
  has a C interface and a compiler. `tty/` is a state-level model of its own today and would move to the shared engine.
  **Built** (`native/linux`, see its README): GTK 4 with libadwaita, Qt 6 and ncurses fronts over one C engine host, with the editors,
  coalition talks, Simulate, the infobox, election night, the borders editor, the maps, the layouts and an AppImage. Still
  plainer than the web (no broadcast graphics or themes; the README lists it). **Open:** whether `tty/` goes.
- **Windows**: the owner's call: the look follows the Windows version (Aero, Metro, Fluent) using Windows' own
  controls, not drawn imitations. **Started** (`native/windows`): Win32 controls, the engine in Node 13 (the last that
  runs on 7), with the web map's tools (flat or globe, Add land, Select, cities and roads). Run under Wine, not yet
  on Windows. Win32's controls only go part of the way to Windows 11's Fluent.
- **Android**: Kotlin and Compose, with the themes read from the same definitions as the web. **Started**
  (`native/android`): the main screens; not yet run with the engine on a device.
- **Mac**: the scenarios move to the menu bar's menus; the layouts are added.
- Until each is ready, the Electron and Capacitor apps stay the released ones.
- Windows 7 and the Mac app can't be tried in Claude's cloud machine; they need a real or virtual one.

## Stage 6: the name

Done, 27 December 2026. The repository keeps its name.

Last, in one commit, so that nothing is half renamed.

- Changes: the title, all catalogs, the preview image and `site.json`, icons' labels, release names, the documentation.
- **Stays, or people lose things:** the app ids (`app.electoralabomination`, or updates install as a second app), the keys in
  the browser's storage, old links, `.elabs` and `.elabstyle` files, and the address of the data repository.
- The updaters look for releases by repository. If the repository is renamed, check that older apps still find them.
- "elabs" is already the scenario file's name; the interface should say "scenario file" where the two could be confused.
