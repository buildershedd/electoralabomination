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
- **Election night theme and Neo**: the owner wants the theme based on the logo, and Neo as its own layout. **Proposed**, waiting
  for a yes:
  - The logo's arch is the result. Every place is a block in it, as wide as its seats, from the safest on one side to the safest
    on the other, with the majority at the very top. The headline and the map stand inside it, where the logo has "elab".
  - The theme has the logo's colours: the violet ground, blue to violet to red (a close place is violet, on its winner's side),
    and white bold italic Georgia (Gelasio) for the headline and figures.
  - The scenario is a row of buttons at the top (President, 435 House seats, Winner take all…); each opens its settings.
  - On another theme, Neo has the arch in that theme's colours and type. On a phone the arch comes first and the map under it.
  - It replaces Ballot as the first look.

## Stage 3: election night mode

- The studio is a 2D canvas with perspective worked out by hand (`src/ui/night/cv/`, about 7,600 lines). **Proposed:** real
  3D with Three.js, loaded only when a broadcast opens, with today's studio kept for devices that can't run it.
- Pre-rendering a video, Lighter effects and Mystery must keep working.
- Lines: `nightScript.ts` picks from what happened. More lines means 21 languages for each, so write in batches and
  let one line fit many events. Networks and presenters stay fictional.
- Realism: counties reporting unevenly, recounts, calls held back, corrections, presenters reacting to each other.

## Stage 4: more countries

- As for Britain, Germany, Japan and South Korea (`data/abroad.ts`, `public/w/`, `tools/gen-jpkr`). The owner's countries, in
  the proposed order: Canada, France (two rounds), Australia (ranked ballots), India. The last three wait for stage 1.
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
