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

**Simulate.** 1,000 presidential nights take about 4 seconds in Node on a cloud machine (4.4 ms each), without precincts.
Run them in slices or a worker, with a count, a Stop button, and a result that improves as it goes.

- `buildNight` can't be looped as it is: its `miss` is one size in one direction, so every night leans the same way (the
  default scenario gave the same winner 1,000 times out of 1,000). Simulate has to draw the miss for each run.
- The House and the Senate need the same national, regional and local errors; `night.ts` covers the presidency only.
- Show each side's chance, the range that holds 80% of runs, averages, the chance of no majority, and the state or
  district that decides most often. Call it the model's odds, not a forecast.

**Coalitions.** 1.0 (`computeCoalition` in `src/lib/allocation.ts` at tag `v1.2.0`) formed one by itself: the largest party
added its nearest neighbour on the three axes until it had a majority, and the seat bar put the members side by side
over a bracket. Today's builder only lists sums the user picks from.

- Bring back the automatic government and its bracket, and keep picking by hand.
- **Proposed**, for realism: partners must be close to every member, not only the leader; parties can refuse each other;
  the largest party tries first, then the next; a minority government with outside support, or a new election, can be the
  outcome; each partner's price is shown. "Partial" is read as this, with no talks to play through. **Open.**

**Real ballots.** Each voter ranks parties by the distance the vote model already uses, so no new data is needed.

- **Proposed** systems: ranked choice, single transferable vote in districts of several seats, approval, score, and two rounds.
- Show the count round by round, with where the votes went.
- A new system touches `types.ts`, `allocate.ts`, `simulate.ts`, links and `.elabs`, the wizard, the night's counting, the
  Mac core and every catalog.

## Stage 2: Preferences, layouts and the new look

- **Preferences** takes theme, dark mode, layout, language, sounds, effects and theme files. Election settings stay out.
  Layout is saved in the browser, not in a scenario or link. `.elabstyle` files keep their own layout as "Theme's custom".
- **Layouts** are separate from themes. Today a theme's layout is spread over switches in `App.tsx` and the stylesheets, so
  the page's parts have to become slots that a layout arranges. That comes first; the five layouts follow.
- 26 themes by 5 layouts by phone and computer is 260 pages: check them with a script that takes and compares pictures.
- **Election night theme**: new from nothing, with a direction agreed with the owner before it is built. **Open:** whether
  "the main theme" also means it replaces Ballot as the website's first look.

## Stage 3: election night mode

- The studio is a 2D canvas with perspective worked out by hand (`src/ui/night/cv/`, about 7,600 lines). **Proposed:** real
  3D with Three.js, loaded only when a broadcast opens, with today's studio kept for devices that can't run it.
- Pre-rendering a video, Lighter effects and Mystery must keep working.
- Lines: `nightScript.ts` picks from what happened. More lines means 21 languages for each, so write in batches and
  let one line fit many events. Networks and presenters stay fictional.
- Realism: counties reporting unevenly, recounts, calls held back, corrections, presenters reacting to each other.

## Stage 4: more countries

- As for Britain, Germany, Japan and South Korea (`data/abroad.ts`, `public/w/`, `tools/gen-jpkr`). **Proposed** order:
  Canada, France (two rounds), Australia (ranked ballots), India. The last three wait for stage 1.
- Each needs official results and constituency outlines with a licence that allows reuse. Not yet looked for.

## Stage 5: native apps

- **One engine.** The Mac app runs the web's own engine in JavaScriptCore, through `mac/core`. The others should do the same,
  so results agree everywhere. Rewriting it in C, C# and Kotlin would make four engines to keep in step.
- That needs a JavaScript engine with a compiler. Without one, a night takes 36 ms, not 4.7, and a House run 21 ms, not 3:
  1,000 nights would be 36 seconds, before any precincts.
- **Linux**: a C core shared by three fronts. GTK 4 is C; Qt 6 is C++, so its front needs a thin C++ layer. JavaScriptCoreGTK
  has a C interface and a compiler. `tty/` is a state-level model of its own today and would move to the shared engine.
- **Windows**: Microsoft's own Fluent controls (WinUI 3) don't run on Windows 7, 8 or 8.1, so all three looks have to be
  drawn by the app over Win32 and Direct2D. The JavaScript engine has to be one that still runs on 7. **Open:** which.
- **Android**: Kotlin and Compose, with the themes read from the same definitions as the web.
- **Mac**: the scenarios move to the menu bar's menus; the layouts are added.
- Until each is ready, the Electron and Capacitor apps stay the released ones.
- Windows 7 and the Mac app can't be tried in Claude's cloud machine; they need a real or virtual one.

## Stage 6: the name

Last, in one commit, so that nothing is half renamed.

- Changes: the title, all catalogs, the preview image and `site.json`, icons' labels, release names, the documentation.
- **Stays, or people lose things:** the app ids (`app.electoralabomination`, or updates install as a second app), the keys in
  the browser's storage, old links, `.elabs` and `.elabstyle` files, and the address of the data repository.
- The updaters look for releases by repository. If the repository is renamed, check that older apps still find them.
- "elabs" is already the scenario file's name; the interface should say "scenario file" where the two could be confused.
