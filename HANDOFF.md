# Handoff log

Newest entry first. Each agent adds one entry when it pushes: date, who, what changed, and
anything left unfinished or worth knowing. Keep it short; the commits hold the detail.

## 2027-01-01 — Claude: a new intro film

- The intro is a new film: 90 seconds, 4:5, its words in the picture in English for every language. The owner chose all of
  that. `INTRO_VERSION` is 4.2, so people who saw the old one see this once. Source and how it was made: `tools/intro/`.
- The old-name film that played before it is gone, with its code. Every player now expects 1024 × 1280.
- **On the work branch only.** The owner decides about merging on Sunday, January 3. Don't merge it before then.

## 2027-01-01 — Claude: districts drawn by hand on a real election

- Starting from a real House election (2026, say) and drawing a state's districts by hand changed nothing: the real
  races' winners were put on whatever lines there were. Hand-drawn states are now counted from their precincts
  (`simulate.ts`, `fromDistricts`), and the other states keep their real results. On the work branch only.

## 2027-01-01 — Claude: Weekly Elections in the native apps, a vote count, /weekly

- Native apps: GTK, Qt and Android show it first on their start screens. Mac, Windows and the terminal have no start
  screen, so the card is where the settings are (the terminal's first line). Engine: `weeklyCard()` and
  `startPicture("weekly")`.
- The Weekly page shows how many votes are in: a total only. `/weekly` opens that page (`routes/_app/weekly.tsx`).
- Fixed: the native Windows app had dropped every `data:` picture since 410 (GDI+ `GetPixel` with no colour).
- 421 isn't published yet; its notes cover all of this.
- Not seen running: the Mac card (GitHub compiles it) and the Android card (built; the emulator here never got the
  engine's WebView loaded).

## 2026-12-31 — Claude: 421

- Version and What's new for 421: only the menu card is new, so `RELEASE_FIXES` (state/release.ts) is false and the
  Fixed section is left out. Set it back to true when a release has fixes. Native code is unchanged from 420.
- Cloud sessions couldn't push the 420 tag: a release is published from GitHub if the tag push is refused.

## 2026-12-31 — Claude: Weekly Elections is the menu's first card

- `"weekly"` heads `CHOICES` in `ui/MainMenu.tsx`: first under Maps in every theme and chosen when the menu opens, so
  Start and Enter open it. Its map is in the logo's colours (not a result), with the week's candidates drawn over it
  (`ui/weekly/faces.ts`: every nominee, or six at random of a bigger field) and the phase under its name. It took the place of a strip that was
  on the site for an hour, and of the small links. The published 420 apps still have the links.

## 2026-12-31 — Claude: 420 is released

- Published with eight files (both APKs) and its notes; `main` is at the `420` tag and the site runs it.
- Cloud sessions can't push tags or edit releases here: the owner publishes the release on GitHub. The workflow's
  last step once failed with a GitHub 500 after uploading, leaving the notes blank.
- Not yet seen: the Mac, Windows and Android apps running, and a real vote on the live site.

## 2026-12-31 — Claude: pictures in the native apps

- The native campaign form chooses a picture (page item kind `image`, in GTK, Qt, Windows, Mac and Android; not
  the terminal app), and candidates' pictures show there, sent as data: addresses by `/api/weekly/faces`.

## 2026-12-31 — Claude: initials for candidates without pictures

- Web and native Weekly pages show a candidate's initials where there's no picture (`initials` in
  `engine/weekly.ts`). Native apps can't show the server's pictures, so they show initials for everyone.

## 2026-12-31 — Claude: the apps ask `elabs-webapp.vercel.app`

- `electoralabomination.vercel.app` redirects there (a domain setting), which a cross-origin call can't follow.
  Weekly Elections is live: checked `/api/weekly/state` on the site.

## 2026-12-31 — Claude: campaigns are for current US parties only

- The owner's choice: D, R, L, G, C, F and PSL. Merged into `main` with 420.

## 2026-12-31 — Claude: fixes before merging Weekly Elections

- The apps bundle `public/weekly/`; the broadcast reads pictures into the page first (a canvas can't use another
  origin's). Mac engine pages now draw text fields (they drew nothing).

## 2026-12-31 — Claude: Weekly Elections in the native apps; 420 prepared

- `mac/core/weekly-page.ts` is the native page; each host has `__native.fetch`/`fetched` (engine.c, host.js +
  fetch.js, Engine.kt, Engine.swift). Android's native app gained `WeeklyScreen.kt` and the internet permission.
  Native campaigns come without a picture. Not seen on a real Mac, Windows or Android.
- 420: versions, What's new, and `release.yml` now releases both APKs when the `ANDROID_KEYSTORE_BASE64`
  secret is set (it checks the certificate). Tag `420` on `main` publishes.

## 2026-12-31 — Claude: Weekly Elections, part 3 (campaigns and primaries)

- Announcing (`ui/weekly/Campaign.tsx`, one a device a week; parties in `data/weeklyParties.ts`), the banner,
  party primaries, delegates and running mates (`engine/weeklyPrimary.ts`), and primary night on the page and the
  broadcast (delegate wording through `setDelegateWords`). During primary night nominees are told only as counted.
- Still to do: the native apps, then 420.

## 2026-12-31 — Claude: Weekly Elections, part 2 (the count)

- `src/engine/weeklyCount.ts` makes the night from the votes; `/api/weekly/count` gives only what has happened by
  now. The Weekly page shows it (`ui/weekly/Count.tsx`), and `NightView` takes a `feed` to broadcast it (two
  minutes behind). A state is called only when uncounted votes can't change it.
- A local server takes `x-weekly-now` (or `WEEKLY_NOW`) to try any moment.
- Still to do: registration, primaries and running mates (before Sun 3 Jan 1 AM Central), then 420.

## 2026-12-31 — Claude: Weekly Elections, part 1 (voting and polls)

- New online mode on the site: `src/engine/weekly.ts` (calendar, places, polls), `src/lib/weekly.server.ts` and
  `src/routes/api.weekly.$.ts` (votes; needs Neon and `WEEKLY_SECRET`, `WEEKLY_ADMIN` on Vercel Production),
  `migrations/0002_weekly.sql`, `src/ui/weekly/`. First general: Fri 1 Jan to Sat 2 Jan 6 PM US Central.
  `?weekly=admin` removes candidates. `npm run dev` with `WEEKLY_NOW=<ISO time>` tries the other days.
- Nothing public may carry a count: `test-ea/weekly.test.ts` checks it; keep it that way.
- Fixed on the way: Metro, Fluent, Breeze, Material-style and Aero menus had no Daily challenge button, and the
  desktop and Android builds never drew its page.
- Still to do: the live count and broadcast (before Sat 6 PM), registration and primaries (before Sun 1 AM), then
  420 with every app.

## 2026-12-31 — Claude: Mac layouts, and every place zooms

- Native Mac: a Layout picker in Settings (`Layouts.swift`, arranged as the Linux app's), and places outside the
  US now zoom in on click (Expanded-map places open the detailed map). Built by CI only; not seen running.

## 2026-12-31 — Claude: more precincts, and the Mac update clash

- Precincts: 2020 is now real in every state; 2012 adds DE and VT (MGGG). Still fitted: 2012 AK, DC, MT, ND,
  SD, WY; 2008 DC. Harvard Dataverse still answers 429, so no House 2006/2010.
- The native Mac app is now `elabs native.app`; both Mac swaps restore the old app if the new one can't be
  put in place. Until 411 is installed: move the native app out of Applications before updating the Electron one.

## 2026-12-31 — Claude: the native Linux and Windows apps update themselves

- New: `native/linux/src/update.c` (GTK and Qt; AppImage only; needs curl or wget) and `native/windows/src/update.cpp`
  with `update.js`. Both ask `EA.update` in the engine. Copies already installed have no updater: 411 is a manual download.
- Mac: the native and Electron apps are both `elabs.app`, so the native updater replaced the Electron one. Both
  updaters now leave a different app of that name alone. The fix is only in builds from now on.
- Linux run here: GTK downloaded 410 over an old copy and restarted; Qt showed the offer. Windows is only
  cross-compiled (its download-and-unzip script was run on Linux). Mac not built.
- Queued for 411: both Android APKs signed with the owner's key (it must be a repository secret, never a file here).

## 2026-12-31 — Claude: real precincts for 2008, 2012 and 2016

- From Dave's Redistricting's voting districts (`tools/results/precincts-past.ts`; CC BY-SA 4.0, not to be sold: `public/pre/LICENSE.md`). 2012 lacks AK, DC, DE, MT, ND, SD, VT, WY; 2008 lacks DC.
- House 2006 and 2010 by precinct: still no source. Not merged, not released. `public/pre/` isn't in the data repo yet; the site uses its own copy.
- Next (owner asked): the in-app update fails in the Linux and Windows builds.

## 2026-12-31 — Claude: native apps read the 2020 precincts

- The native apps shipped `public/pre/` but never read it (and Android didn't ship it); both fixed. `docs/dev/data.md` says which years' precincts are real.
- Harvard Dataverse still answers 429, so 2016 and earlier stay fitted. Not built on Mac, Windows or Android. Not merged, not released.

## 2026-12-31 — Claude: every House district goes to the party that won it

- The elections the app starts from now use their own year's lines (2026 included) and each district's real
  result: `src/engine/raced.ts`, `src/data/congress.ts`, `tools/results/congress.py`.
- The Senate view shows only that year's races. In those elections precincts are fitted to each district
  (2024 president: the real precinct vote), with no random variation on the first count.
- 2020's precincts come from The New York Times' map (MIT), in `public/pre/2020/`
  (`tools/results/split-2020.py`, `precincts-2020.ts`); none for AL, AK, LA, VA, and partial in ID, IN, KY,
  MI, MO. No source reached yet for 2016 and earlier (Harvard Dataverse). Not merged, not released.

## 2026-12-31 — Claude: 410 is released and merged into main

- The 410 release is published with its six files, and the work branch is merged into `main` (the owner's go-ahead), which puts 410 on the website.

## 2026-12-31 — Claude: elabs 410 and release builds on GitHub

- Version 410 and its What's new. `.github/workflows/release.yml` builds every app and, on a version tag, publishes the release (`tools/release-notes.ts` writes its text).
- No Android APK in 410 (the signing key is out of reach); 411 gets it.

## 2026-12-30 — Claude: the Mac app builds on GitHub (work branch only)

- `.github/workflows/mac.yml` (see `mac/README.md`). First compile of the current Swift found one error, fixed. The build is not yet run on a Mac.

## 2026-12-30 — Claude: primaries model the party's own electorate (work branch only)

- Each primary now has the party's voters (and independents where allowed), groups fitted to real exit polls, Advanced mode, and county differences (`docs/dev/engine.md`).

## 2026-12-30 — Claude: unslop pass on Election Night (work branch only)

- Night only (`themes-night.css`, last block): daily and feed pages get the studio backdrop, even button heights beside the map, the phone settings sheet uses its full width, ticked boxes in violet. One all-theme bug fixed: daily-challenge list overlapping on phones.
- Known, not fixed (all themes): the infobox is clipped on a phone's right edge.

## 2026-12-30 — Claude: the new features natively (work branch only)

- Linux and Windows: primaries, the daily challenge and the feed, as pages from `mac/core/pages.ts`. Android and Mac get the primary controls in their settings lists but **have no daily challenge or feed screen**, and their windows still open a file whole. Linux was checked on screen; Windows and Android only built; Mac not compiled.

## 2026-12-30 — Claude: election night feed (work branch only)

- A social feed of made-up accounts reacting live, beside the broadcast button. 83 lines in each of the 22 languages; the lesser-known languages' wording is unchecked.

## 2026-12-30 — Claude: daily challenge (work branch only)

- Three puzzles a day from a button on the start screen. After any change to the vote model, rerun `tools/gen-daily.ts`.

## 2026-12-30 — Claude: presidential primaries (work branch only)

- Democratic and Republican primaries: five real fields or your own candidates, delegates by the party's rules, Simulate, and a button that takes the nominee to November (`docs/dev/engine.md`).

## 2026-12-30 — Claude: open part of a file (work branch only)

- Opening a `.elabs` file asks which parts to take when it differs from the scenario in more than one (`docs/dev/formats.md`).
- Next on this branch, by the owner's approved plan: primaries, a daily challenge, an election night social feed, their native versions, then `unslop` on the Election Night theme only.

## 2026-12-30 — Claude: turnout (work branch only, not merged)

- Group turnout: added or missing voters now vote as their group does (`applyGroupTurnout`, from the exit-poll table), not by issue positions averaged over five splits.
- Exit-poll ages were 18–29 and 30–64 while the app's groups are 18–44 and 45–64. Corrected to 51–46 and 44–54; `EXIT_CAL` refitted.
- 2006, 2010 and 2026 count the ballots cast for the House then, not a presidential electorate. Infobox turnout is a share of eligible residents (~72%), not of all residents.

## 2026-12-30 — Claude: pictures in the native apps, real House splits, intro (work branch only, not merged)

- The intro film no longer replays: it is marked seen when it starts, and Electron keeps the same local port (a random one was a new origin, which also lost settings). Electron now opens `.elabs` files (double-click, argument, second launch).
- Leader and winner pictures in the native apps (`core.ts` `picture()`, `public/cand` now bundled). Linux and Windows open and save `.elabs`; Android too. Linux checked on screen; Windows and Android only built; **the Mac Swift is not compiled**.
- 2006, 2010 and 2026 US House elections open on each state's real split (`src/data/houseSeats.ts`, `holdToSeats`), and their infobox compares with the previous House (2004, 2008, 2024).
- Open: Russia (United Russia 352, real 324), Italy 1924 (392, real 374) and Spain (Vox 58, Wikipedia 52) still differ: no real constituency or province results in the app.

## 2026-12-30 — Claude: bug hunt (work branch only, not merged)

- Native Linux opens `.elabs` files (dialog, command line, file manager). It was passing the raw bytes to the engine.
- The native AppImage runs its Qt window on the system's Qt 6 where there is one, so Qt themes apply (`EA_BUNDLED_QT=1` keeps the bundled Qt).
- Infobox: an untouched past election showed a one-seat change against itself (web and native apps).
- Update rename: Mac and Linux/Windows shortcut handling fixed (`desktop/brand.cjs`, `updater.cjs`, `App.swift`; the Swift isn't compiled).
- Smaller: keyboard focus in the Aero gallery and File menu; native Qt/GTK ribbon and Qt `EA_PAGE`; a president elector note.
- Open: district seats differ from real ones (2010 House D 160 vs 193; Russia 2021 UR 352 vs 324; Italy 1924 392 vs 374; Spain 2026 Vox 58 vs 52). Electron doesn't open a double-clicked `.elabs`; native apps can't save one.

## 2026-12-29 — Grok: elabs 401

- Release [elabs 401](https://github.com/buildershedd/electoralabomination/releases/tag/401). Tag `401`. Electron's package version is 401.0.0 (the builder wants three parts); the tag and the other packages stay 401. `RELEASE_VERSION` is 401. An app on 400.1.2 is offered 401; 401 and 401.0.0 compare equal, so the new apps are not offered it again. What's new is still V4's notes.
- Since 400.1.2: the 2006, 2010 and 2026 US general elections are templates. Each opens the House on that year's vote.
- Attached: `elabs-401.0.0-linux-x86_64.AppImage`, `elabs-401.0.0-win-x64.zip`, `elabs-401.0.0-mac-x64.zip` (unsigned Intel, no Windows installer), `elabs-401-debug.apk` (versionName 401, versionCode 41). No native Linux, Windows or Mac packages.
- Local apps play the trailer only. The rename film stays on the website.


## 2026-12-28 — Grok: 2006 and 2010 US general elections

- Template elections now include the 2006 and 2010 US general elections, the same kind of template as 2026. Each opens the House on that year's vote. Both use the 2000 census (the apportionment those elections were fought on) and the 2008 parties. The presidential years are unchanged. Nothing is released.

## 2026-12-28 — Grok: 2026 US general election

- Template elections now include the 2026 US general election. It opens the House on each state's November 2026 vote (the same fit as the 2026 starting point). The presidential years are unchanged. Nothing is released.

## 2026-12-28 — Grok: elabs 400.1b

- An Expanded place now adds its two electors, the same as a state. The House stays 435. On the Expanded map that is 435 + 129×2, plus the District of Columbia's 3. A map without the extra places stays 538.
- The release is called elabs 400.1b. The tag, and every package version, is 400.1.2. A tag of 400.1b would not be newer than the 400.1a app, which is 400.1.1 and ignores a trailing letter.
- Attached: `elabs-400.1.2-linux-x86_64.AppImage`, `elabs-400.1.2-win-x64.zip`, `elabs-400.1.2-mac-x64.zip` (unsigned Intel, no Windows installer), `elabs-400.1.2-debug.apk` (versionName 400.1.2, versionCode 40). No native Linux, Windows or Mac packages.
- Local apps play the trailer only. What's new is still V4's notes. `RELEASE_VERSION` is 400.1.2. Tests: 306 passed.

## 2026-12-28 — Grok: elabs 400.1a

- The title bar was covering the ribbon's command row (Save, Undo, Resimulate, Set up, Preferences). A borrowed layout cleared the caption's padding after the caption's own sheet, so an opaque bar sat on that row. The row now starts below the bar. Themes that had dropped their caption to borrow the page's (Fluent, Aero, Redmond, Adwaita, Carbon, Liquid Glass) get a real strip back when a layout is borrowed.
- The release is called elabs 400.1a. The tag, and every package version, is 400.1.1. The app already installed reads 400.1.0 and ignores a trailing letter, so a tag of 400.1a would not be offered.
- Attached: `elabs-400.1.1-linux-x86_64.AppImage`, `elabs-400.1.1-win-x64.zip`, `elabs-400.1.1-mac-x64.zip` (unsigned Intel, no Windows installer), `elabs-400.1.1-debug.apk` (versionName 400.1.1, versionCode 39). No native Linux, Windows or Mac packages; the updater does not offer the native Linux or Windows names, and the native Mac image was not built here.
- The 400.1 release gained `elabs-400.1-debug.apk` (versionName 400.1, versionCode 38) after the 400.1 handoff, which still says there was no APK.
- Local apps play the trailer only. What's new is still V4's notes. `RELEASE_VERSION` is 400.1.1. Tests: 306 passed.

## 2026-12-27 — Grok: elabs 400.1

- Release [elabs 400.1](https://github.com/buildershedd/electoralabomination/releases/tag/400.1). Electron packages are 400.1.0; the tag and the other packages stay 400.1. `RELEASE_VERSION` is 400.1. What's new is still V4's notes.
- Attached: `elabs-400.1.0-linux-x86_64.AppImage`, `elabs-400.1.0-win-x64.zip`, `elabs-400.1.0-mac-x64.zip` (unsigned Intel, no Windows installer), `elabs-400.1-x86_64-native.AppImage`, `elabs-400.1-windows-x64-native.zip`. No Android APK (this machine has Java 17, the project wants 21). No native Mac disk image.
- Local apps play the trailer only. The rename film stays on the website and is not in the app packages.
- The first start after an update renames the installed app to elabs and sets its icon (`desktop/brand.cjs`, and the Mac, Windows, and Linux counterparts).
- Tests: 306 passed before the packages were built.

## 2026-12-27 — Grok: elabs 400.0

- Release [elabs 400.0](https://github.com/buildershedd/electoralabomination/releases/tag/400.0). Tag `400.0` is the Electron 400.0.0 commit. Electron's package version is 400.0.0 because the builder refuses 400.0; the tag and the other packages stay 400.0.
- Attached: `elabs-400.0.0-linux-x86_64.AppImage`, `elabs-400.0.0-win-x64.zip`, `elabs-400.0.0-mac-x64.zip` (unsigned Intel, no Windows installer), `elabs-400.0-x86_64-native.AppImage`, `elabs-400.0-windows-x64-native.zip`, `elabs-400.0-debug.apk` (versionName 400.0, versionCode 37). No native Android APK.
- The native Mac disk image was not on this machine, so it is not on the release.
- Link preview is the intro lockup (`public/og.jpg`, 1200×630). The X feed banner was left as it was.
- Tests: 305 passed before the Electron version commit.

## 2026-12-28 — Claude: unveiling videos, tried and dropped

- Two films of the old name turning into "elabs" were experiments. The owner is keeping neither, so their code
  (`tools/unveil`) is off the branch; it is in the history at 25a17bd. No app was touched.

## 2026-12-27 — Claude: versions are 400.0.0

- Package versions 400.0.0; Electron's user agent and both Android apps say 400.0; `mobile/` versionCode 37. Nothing is
  built or released (the owner said not to yet). `mac/Info.plist` is untouched.
- Before a release: the 3.8.1_3 APK is signed with another debug key (SHA-256 e34315…c4e0) than this cloud machine's,
  so an APK built here would not install over it. Ask the owner for the original key. Tag it `400.0`.

## 2026-12-27 — Claude: V4's "What's new"

- `rel.*` in all 22 catalogs is V4's, the line reads "elabs Version 4 (400.0)", and `RELEASE_VERSION` is 400.0. The "4" is
  written into `rel.version`: change it with the next notes. Nothing is released, and no package or build version was
  bumped (the owner's Mac build already says 400.0; the repository's Info.plist says 3.8.1). Translations unchecked;
  the Cherokee is mostly left in English.

## 2026-12-27 — Claude: new version numbers

- The owner's numbering from now: 400 (called V4), 401, 410, 411.1. The updaters read a bare number now. No version
  was bumped. See `docs/dev/apps.md`: the first tag has to be `400.0` for 3.8.1_3 to see it.

## 2026-12-27 — Claude: native builds end in -native

- Windows zip, Linux AppImage and Android APK (`build/outputs/apk/native/`) are named `…-native`. The updater no longer
  takes a `-native.apk`, but the released 3.8.1_3 app takes any `.apk`: don't attach the native one to a release
  without the Capacitor APK listed ahead of it.

## 2026-12-27 — Claude: the intro film in the native apps

- Mac (`IntroView.swift`), Linux GTK and Qt (`src/intro.c`, GStreamer), Windows (`src/intro.cpp`, Media Foundation) and
  Android (`Intro.kt`) play it as the web does: first start, or rename first after an update; Skip, Esc or Back, sound;
  captions from `EA.intro()`; "Watch the intro" in Preferences. `native/common/Oswald-Bold.ttf` is the caption face.
- Seen running: Linux (programs and AppImage) and Windows under Wine only. **The Swift has not been compiled**, the
  Android APK builds but has not been run, and nobody has listened to the sound in any of them.
- Under Wine a picture of the film sometimes stays over the map after it closes. Not checked on real Windows.

## 2026-12-27 — Claude: the branch is in main

- The owner asked for it: themes, the elabs rename, stages 1–4, the native app work so far and the intro film are in main.
- Before 4.0 is released: "What's new" still says 3.8.1_3 with its old notes and opens after the intro. The native apps
  don't play the intro, and no desktop or Android package has been built with it.

## 2026-12-27 — Claude: an intro film the first time elabs opens

- `public/intro`: a 30-second trailer made from the app itself, and a 4-second film that turns "Electoral Abomination" into
  "elabs", played first after an update. `src/ui/Intro.tsx` plays them before the release notes and the update prompt;
  the key is `ea-intro-seen`, and "What's new" in Preferences plays the trailer again. The words are laid over it in all 22
  languages. How it is made: `tools/intro/README.md`.
- It plays with sound where the browser allows it and silently where not. Someone who asked for less motion or less data
  gets a Play button instead. The desktop app's file server now answers part requests, which starting at 2.2 s needs.
- Owner's rules: news-like, not mystical (no glows, sparks or shimmer), and no beating effects. It was also measured against
  WCAG's flashing limit. Measure any new cut again.
- Not done: the native apps (Mac, Windows, Linux, Android) don't play it yet. The desktop and Android web builds weren't
  packaged here. Languages other than English were not checked by a speaker.

## 2026-12-27 — Claude: native apps resumed; Mac coalition talks and Simulate

- `mac/.../PageWindow.swift` draws the shared screens of `mac/core/pages.ts` (coalition talks, Simulate), with menu items
  under Simulation. The engine side was run in Node and fits the view's fields. **The Swift has not been compiled.**
- Still missing from the Mac app: the layouts, the 24 template elections, and the scenario move into the main menu.
  Android lacks most screens (its README); Windows is untested on Windows 7.

## 2026-12-27 — Claude: theme check

- Every theme now has its own materials in the layouts it borrows (new `src/themes-layouts.css`), and in Preferences
  (`src/themes-prefs.css`). Read "Layouts" in `docs/dev/themes.md` before adding a theme or a layout part.
- The Ribbon layout has large icons in every theme, one set to a system (`public/icons/ribbon`, sources in
  `tools/icons/sets/SOURCES.md`). The elabs arch is drawn in each theme's own way (`Logo.tsx`).
- Fonts: Aero and View no longer name "Segoe UI Light" ahead of the bundled Selawik; each theme's console has its own
  letters; Liquid Glass uses Inter anywhere but on Apple's systems.
- Not built: the Android and desktop apps. The infobox keeps Wikipedia's fonts on purpose.
- Second pass: coalition talks, setup's parties page, Hebrew (the one right-to-left language) and Election Night's fonts
  in every theme. Fixed: picked parties now look picked, stray logos and two buttons in setup, GNOME's margin and the
  console's sentences in Hebrew, Terminal's clipped seats table. Setup's other later steps weren't looked at one by one.

## 2026-12-27 — Claude: the app is now called elabs (stage 6)

- The "e" is larger in the default icon only (owner: the themes' and platforms' own icons keep the smaller one).
- Name changed everywhere people see it. Logo: the icon is the arch over "e"; the square logo is the arch over "elabs"
  (`public/logo-square.svg`); the horizontal logo is the bare arch with "elabs" beside it (`public/logo-horizontal.svg`,
  and `<Logo form="arch">` in the pages).
- Release files are now `elabs-<version>-<platform>`. Older installs match by the end of the name, so they still update.
- Kept on purpose: app ids, storage keys, the Windows/Linux executable name (the old Windows updater looks for it),
  the desktop and native settings folders, the repository and data address, `.elabs` files.
- Android now saves scenario files in `Documents/elabs`; ones saved before stay in the old folder.
- Not done: the Mac pictures are redrawn here without Apple's tool (the glass "e" comes from the next macOS build of
  `AppIcon.icon`); no apps were built; the repository itself is not renamed.

## 2026-12-26 — Claude: stages 1–4 checked; election night can take a call back

- Checked in the running web app, no errors: Simulate, coalition talks, ballot counts, Preferences, all 24 template
  elections, every broadcast look to the end of the night. The theme and layout sweep is left for last (owner's word).
- New: `buildNight({ errors: true })` may call one close state wrongly and pull it back (`engine/night.ts`). Only the
  web broadcast asks, and only in looks whose hosts talk. Lines in every catalog; test in `night-events.test.ts`.

## 2026-12-26 — Claude: native apps paused; phone build gets Alternative Network

- The user paused the native apps until the rest is working and done. `native/android` stays as committed.
- Fixed: `mobile/build-web.mjs` left out `themes-altnet.css`. `test-ea/stylesheets.test.ts` now checks the list.

## 2026-12-26 — Claude: first screens of the native Android app

- `native/android`: start, results with map, ballot and Preferences in Compose; engine in a hidden WebView. See its README.
- Not yet run with the real engine on a device (the cloud emulator can't run a WebView). Layouts and most tools are missing.
- The APK is 127 MB (the map data).

## 2026-12-26 — Claude: the start of the native Android app (resources only)

- `native/android/build-resources.sh` writes the engine, the themes (as JSON) and the map data into `build/assets`.
- No app yet: the Android SDK downloads from `dl.google.com`, which the cloud environment didn't allow. The map data is
  about 300 MB, so the app can't just carry all of it (the Capacitor build's choice is the thing to copy).

## 2026-12-26 — Claude: Election Night restored; its old look is now "Alternative Network"

- The navy hybrid is undone: Election night is exactly as before `23a8da2`.
- New theme `altnet` (Alternative Network): the Election Night from before `f7bf61b`, with its own stylesheet (`src/themes-altnet.css`), main menu (`AirMenu`), layout, colours and ticker. Web and Electron.

## 2026-12-26 — Claude: Election Night back in its earlier navy, on the new layout

- The owner asked for a hybrid: the current layout and its violet background with beams, with the earlier look's navy keys and panels, flat keys, call strap and gradient Start (values from before `f7bf61b`). Web only.

## 2026-12-26 — Claude: the Qt window follows the Qt theme, and its ribbon shows again

- Under any theme but Breeze the widgets are now the theme's own (no Breeze sheet or forced Fusion).
- The Qt ribbon was measured before its controls were shown, so it collapsed to nothing; its long radio lists are dropdowns now.

## 2026-12-26 — Claude: the Windows app run on real Windows 11

- Built inside the owner's Windows 11 VM (w64devkit, under `C:\ea`) and run there. The ribbon, its Tools tab and collapse,
  and the Fluent glyphs on the ribbon and the toolbar all draw correctly. No code changes.
- Still unseen: the MDL2 (10) and UI Symbol (8) glyphs, and Windows 7 other than under Wine.

## 2026-12-26 — Claude: an Office-style ribbon on Windows 11, and toolbar icons on 7 to 11

- The owner: the ribbon didn't look like Fluent's. On Windows 11 the Ribbon layout now draws one (`native/windows/src/ribbon.cpp`;
  Windows has no such control), with the web ribbon's tabs and groups. 7, 8 and 10 keep the tab strip.
- Toolbar icons come from what each version ships (`icons.cpp`). The Fluent, MDL2 and UI Symbol glyphs **haven't been
  seen**: Wine lacks those fonts, so only Windows 7's system icons and a stand-in font were looked at.

## 2026-12-26 — Claude: the web map's tools in the native Windows and Linux apps

- Flat/Globe, Add land, Other land, See-through, Select, Cities, Towns and Roads on the Windows, GTK and Qt maps.
- Their results map is now the web's: whole places filled by result (constituencies where real), the surrounding
  land, the world's countries. It's `mac/core/map-world.ts` plus `native/common/geo.h`; the county map is gone from
  these three (the borders editor still paints counties). A tie is the tied colours mixed, not striped.
- Checked: Linux `make test` and screenshots of GTK and Qt; the Windows app under Wine only, **never on real
  Windows** (see `native/windows/README.md`). The Mac app uses none of this yet and is still unbuilt.

## 2026-12-26 — Claude: the native Linux windows follow the web's Adwaita and Breeze layouts; Windows started

- Owner: language, theme and layout belong in settings everywhere (done); the native Linux app has the exact layouts of the web's Adwaita and Breeze looks; GTK is libadwaita. Both are done; what still differs is listed in `native/linux/README.md`. The AppImage was rebuilt and both windows run from it.
- Linux now packages as an AppImage (`native/linux/package.sh`), not a `.deb` as the entry below says.
- Shared data for the layouts is `mac/core/screen.ts`. GTK's old Resimulate button did nothing (wrong action name); fixed.
- `native/windows`: rewritten on Windows' own controls (look follows the Windows version). Cross-compiles only; **not yet run since the rewrite**.

## 2026-12-26 — Claude: the native Linux app has its screens and a package

- Parties, tickets, issues, coalition talks, Simulate, infobox, election night, borders editor (painting in GTK and Qt), world maps, Neo and Command layouts, and `native/linux/package.sh` for a `.deb`.
- The screens are described once, in `mac/core/pages.ts`; the three fronts only draw them. `minimalWinning` moved from `src/ui/Coalition.tsx` to `src/engine/government.ts`.
- Plainer than the web: no broadcast graphics or voices, no themes, pictures or party symbols, no county search (see `native/linux/README.md`). Still only run under a virtual display; the Mac app still not built. `tty/` untouched. Nothing is in `main`.

## 2026-12-26 — Claude: stage 5 started: native Linux, first version

- `native/linux`: GTK 4, Qt 6 and terminal fronts in C over the web engine (JavaScriptCoreGTK). Its README says how to build and what's missing; `make test` holds four real elections to their seats.
- The shared bridge (`mac/core`) gained other countries' elections in the past-election menu (list now in `src/data/foreignElections.ts`, shared with the gallery), real constituencies for Canada, France and Australia, and world-bundle precincts. The Mac app gets these too and **hasn't been built or tried on a Mac**.
- Built and screenshotted in the cloud under a virtual display only, not on a real desktop. Not packaged; Electron stays the released Linux app. Nothing is merged into `main`.

## 2026-12-26 — Claude: India skipped for now; stage 4 is done

- The owner: skip India for now. Stage 4 is otherwise done on the work branch. Stage 5 (native apps) waits for them.

## 2026-12-26 — Claude: stopped before the native apps; India is the owner's call

- India isn't built: ECI's 2024 statistical report sits behind an "I agree, for academic and research purposes" box, and data.gov.in turned up no 2024 constituency results. The owner chooses: get the report and accept its terms themselves, use a named unofficial source, or leave India out.
- Stage 5 (native apps) is not started, as the owner asked. Nothing is merged into `main`.

## 2026-12-26 — Claude: Australia (2025) done

- All 150 divisions with first preferences and the final two, from the AEC's preference reports (`tools/gen-au`, `tools/results/australia.py`; the site's "current-data" CSVs are pre-election estimates, don't use them). ALP 94, Coalition 43, Greens 1, others 12, as in 2025.
- `tools/gen-cut` now does the unit cutting for France and Australia; `HOMES` in `engine/realSeats.ts` lists the countries whose places hold their own constituencies (Canada, France, Australia).
- A real constituency's final count is `DistrictResult.final`; the closest races show it.
- Australia's and Canada's and France's data aren't published yet (`tools/publish-data.mjs`). India is next.

## 2026-12-26 — Claude: France done; Australia and India next

- The owner asked Claude to carry on through the plan **up to the native apps and stop there**, and not to merge into `main` until they say so.
- Australia and India wait on network access to their commissions' sites.
- France's data isn't published yet (`tools/publish-data.mjs`), and nor is Canada's.

## 2026-12-26 — Claude: France (2024), first step

- France is a template and past election: the official first round by region (`tools/results/france.py`), under two-round voting (`sys.ballot`, and `abroad.held` now carries it so the real shares aren't adjusted again).
- **All 558 real constituencies on the map are in** (`tools/gen-fr`; the 19 seats abroad and in the collectivities aren't places), with both real rounds, so 2024 comes out exactly: NFP 176, Ensemble 146, RN 142, LR and right 65, others 29. The second round is the real one, moved by what changes in the first; if someone who was left out overtakes a finalist, it's counted from the first round instead.
- **France's voting units were cut** along constituency borders (new pieces appended; `MAP_VERSION` 5 carries saved edits over, `src/data/frLegacy.ts`). The phone apps read `public/w` from the published data, so **publish the data** (`tools/publish-data.mjs`) before shipping them.

## 2026-12-26 — Claude: stage 4 starts, Canada

- Canada (2025) is a template and a past election: the official result by province (`tools/results/canada.py`, `ca.json`; `abroad.py` takes it in). Totals check: LPC 169, CPC 144, BQ 22, NDP 7, Green 1.
- **All 343 real ridings are in** (the map's "NT" place is Yukon, the Northwest Territories and Nunavut together, with three). No precincts were cut and saved maps are untouched: Canada's voting units (`p/`) are finer than its map precincts, so `tools/gen-ca/` only says which riding each is in. A very close winner is held 0.4 points ahead in the table so balancing a province can't flip it.
- France (data.gouv.fr is allowed), Australia (results.aec.gov.au redirects to www.aec.gov.au, not allowed yet) and India are next.

## 2026-12-26 — Claude: Election night's buttons

- Every button in the theme is restyled (end of `themes-night.css`, and `.mm-show-*` for the menu): a lit slab with the logo's colours along the foot, white when chosen, the primary ones a slanted three-colour slab. Add new button classes to those lists.

## 2026-12-26 — Claude: the Command layout, and Election night's gradients

- **Command** (`src/ui/Command.tsx`, the end of `layouts.css`) is a seventh layout after the Terminal theme: command line left, the page's parts right, function keys. In all 22 catalogs as `lay.command`.
- Election night's ground is now a varied gradient on every page (end of `themes-night.css`), and the broadcast's video wall has drifting pools of colour (`gl/sets.ts`).

## 2026-12-26 — Claude: Preferences in every theme, and Simulate keeps the rules

- Preferences was missing in Metro, Glass, Material, Marshmallow, Holo, Fluent, Aqua and Carbon: a rule meant for the menu's Set up hid every `.omenu-act`. That item is now `.omenu-setup`.
- Neo and the Ribbon layout had no Resimulate, and Neo on a phone no Set up (both are under its File chip there). Metro's phone Ribbon was black on dark.
- **Simulate**'s average gives seats out by the scenario's own rules: a state's electors go whole to its leader. `EntityResult.odds` is only for the map's shade; average seats are in Odds and ranges.

## 2026-12-26 — Claude: the broadcast rebuilt in 3D (4.0, stage 3)

- **`src/ui/night/gl/`** (Three.js, its own chunk): every host, set, map, light and camera is new and made in code; no model files. **`cv/gfx.ts`** replaces `hud.ts` and `cards.ts` (the heart monitor and swingometer box are gone). `cast.tsx` is now `cast.ts`.
- The owner on the looks: **Studio** is inspired by NBC's Decision coverage and the Kornacki Cam, **Alert Desk** by Fox's Democracy coverage (`cv/packages.ts`; names stay fictional), and **Neon Stream** is to stay exactly as it was before the 3D (`cv/neon.ts`, no new events either).
- The old flat studio (`cv/studio.ts`, `sets.ts`, `people.ts`, `central.ts`) is now only the fallback for no WebGL 2 or a device too slow for 3D.
- **More on air:** holds, vote batches, another network's early call, milestones, recounts, answers between hosts, more small talk, in all 22 catalogs. Checked by `test-ea/night-events.test.ts`. The small-language lines need fluent readers.
- **Not checked:** speed on a real graphics card (only software rendering here), so also how long a 3D pre-render takes. Android and desktop wrappers were not run.
- `three` is in both `package.json` and `mobile/package.json`.

## 2026-12-26 — Claude: Election night and Neo (4.0, stage 2 done)

- **Election night** is new from nothing, a news channel's coverage in the logo's colours: `src/themes-night.css` (the old one and its rules in seven other stylesheets are gone), `builtin.ts`, `archShade` in `GeoMap.tsx`. Its main menu is redrawn too.
- Its lettering is Oswald and Rubik, the old theme's pair, by the owner's choice: no serifs, headings in capitals.
- **Neo** (`src/ui/Neo.tsx`, `layouts.css`): the sixth layout, Election night's own and open to every theme. The owner wants no arch of results in it (a first version had one). Read `docs/dev/themes.md`.
- A browser with nothing saved now opens in Election night everywhere, a local copy included; the apps still open in their system's look.
- `DESIGN.md` is about Ballot, which is no longer the first look; what it says of every theme still holds.

## 2026-12-26 — Claude: Preferences, layouts and Search Google (4.0, stage 2, first part)

- **Preferences** (`src/ui/Preferences.tsx`), a page of its own laid out as a settings panel, has everything that isn't about the election: theme, layout, dark mode, language, sounds, lighter effects, theme files. Every bar, menu and ribbon opens it; the pickers that stood in them are gone. The main menu keeps the language too, for people who can't read the word.
- **Layouts** (`src/theme/layouts.ts`, `src/ui/Layouts.tsx`, `src/layouts.css`): Ribbon, Classic, Mac and Ballot for any theme, each with a phone version. "Theme's custom" is the old code, untouched. The new pages use classes of their own (`.lay-*`), so a theme's arrangement rules don't reach them. Read `docs/dev/themes.md` before styling a theme's layout.
- **Search Google** beside every Paste image opens Google Images for that candidate, party or flag.

## 2026-12-26 — Claude: real ballots (4.0, stage 1 done)

- **`Settings.ballot`** (ranked, two rounds, approval, score) decides every race with one winner; **`stv`** is a new system with areas of 3 to 9 seats. `src/engine/ballots.ts`, `src/ui/Count.tsx`, `docs/dev/engine.md`. Links and `.elabs` files keep both; older versions of the app ignore the ballot.
- The biggest share no longer means the winner: use `leadIn(e)` for a place and `d.winner` for a district.
- **My last push broke the Mac core** (it imported a helper I had removed). Fixed; `test-ea/mac-core.test.ts` now checks its imports. The Mac core has the new settings, but no count table yet, and I can't build the app here.
- Every new phrase is in all 22 catalogs; the same five languages need a reader's check.
- Stage 2 is next, and its look has to be agreed with the owner first.

## 2026-12-26 — Claude: Simulate and coalitions (4.0, stage 1)

- **Simulate** (`src/engine/odds.ts`, `src/ui/Simulate.tsx`): 1,000 runs, and the page shows their average. `RunCtx.run` is then the average and `RunCtx.sim.actual` the scenario's own result, so anything that must have the real one should read that.
- **Governments** (`src/engine/government.ts`, `src/state/government.ts`, `src/ui/Government.tsx`): a hung House gets a government by itself, and Negotiate lets the player lead the talks. The headline names it; `find.coalition` is gone from the catalogs.
- Every new phrase is in all 22 catalogs. Cherokee, Hawaiian, Gullah, Patois and Old English need a reader's check.
- Aero: the results column no longer runs past the page with long party names.
- The Mac app has neither feature yet.

## 2026-12-26 — Claude: the plan for 4.0

- The owner set out 4.0. It is written up in stages in `docs/dev/plan-4.0.md`, with what was measured and what is still open. Nothing is built yet.
- **Don't rename the app to elabs yet**: that is the last stage, and the app ids, storage keys, links and file formats must not change with it.
- Before looping `buildNight` for Simulate, read stage 1: its polling miss always leans one way.

## 2026-12-26 — Claude: the 17 failing platform tests are expected

- None is a fault in the app: the tests in `scripts/` expect the blank starter project, and `.grok` isn't in the repository. `docs/dev/testing.md` lists all 17 and why, so any other failure is new. The tests are unchanged.
- They stop `npm test` before its second set, under `src/lib/`; run on its own, all 59 pass (the command is in the same place).

## 2026-12-26 — Claude: the website leaves the app to the browser

- Every visit made the server run the app, fail with `location is not defined` and send an empty page, and the browser logged React error 419 and started over. `src/routes/index.tsx` now draws the app only in the browser, after the visitor's settings are read: the server can't know the theme, the language or a shared link's map.
- The page the server sends is as empty as it was, and the app appears as soon as before. No errors in the built website or under `npm run dev`.
- Typecheck and 253 app tests pass. 17 of the platform tests in `npm test` fail with and without this change; they are expected (`docs/dev/testing.md`).

## 2026-12-26 — Claude: the map draws under `npm run dev`

- `WorldCanvas.tsx`: the clean-up now clears `frame.current` as well as cancelling the frame. React's development mode mounts everything twice, so the cancelled frame's number stopped every later drawing. Built versions never had this.
- Typecheck and 253 tests pass.

## 2026-12-26 — Claude: a keyboard list for "Make your own", and the main menu against the editor

- **New `src/ui/PlaceList.tsx`**: a searchable list of every country, with its states and provinces, beside the globe. One tab stop: arrows move, right and left open and close a country, Space chooses. Search ignores accents and also knows the English names. Both stay in step with clicks on the globe.
- A country newly split into several places needs its English name in `COUNTRY` there (`test-ea/place-list.test.ts` checks it).
- The "Make your own" page has padding in every theme, readable words on Aero, View, Aqua and Redmond's desktops, and Start on the first screen.
- **Aero**: the editor's application button is now the same blue File tab as the main menu's, and both use `rib.file` (`ms.file` is gone; the two said different words in Portuguese, Latin, Hawaiian, Gullah and Cherokee).
- **Same title on both screens**: Broadsheet (blackletter), Decision Maker (capitals), Marshmallow and Material You (size, weight, bar height), Breeze (colour, weight).
- New strings `menu.findPlace` and `menu.noPlace` in every language; the Cherokee, Hawaiian, Gullah, Patois and Old English ones would be worth a reader's check.
- Typecheck and 253 tests pass. No version bump. Not tried in the packaged apps or with a screen reader. Merged into main at the owner's word.

## 2026-12-26 — Claude: fixes from a review of the first page and every theme

- **Libadwaita, Breeze**: focus rings show again (one `:is()` in `themes-hig.css` outweighed the focus rule). Language, theme, dark mode and sounds are in a menu at the end of the bar, on both pages (`hasMenu` in `Display.tsx`). Links use the system's link blue.
- **New Generation**: focus rings are drawn inside the cut-corner buttons; the title no longer breaks on a phone. **Terminal**: the Scanlines button can be seen. **Aqua**: Options lights up on focus.
- **First page's keys** (`MainMenu.tsx`): keys with Alt, Ctrl or Cmd are left to the browser; arrows and 1–9 bring the chosen map into view; Enter starts it in every layout that marks one. A layout marks its chosen map with `data-picked`; one that marks none (cards) leaves the keys to scrolling. A new layout needs that attribute.
- **What's new** takes the focus, keeps Tab inside and gives it back. **Ballot**: Cast ballot is the filled button, and the ballot's foot stays in view. On touch screens the dark mode switch and the first page's buttons and links are 40px high, except in Redmond, Aqua, Aero, View and Terminal.
- **Check in the packaged Linux app**: the new menu beside the window's buttons in Libadwaita and Breeze. Only tried in Chromium.
- Typecheck and 252 tests pass. No version bump. Merged into main at the owner's word.

## 2026-12-26 — Claude: PRODUCT.md and DESIGN.md

- New `PRODUCT.md`: who the app is for (election hobbyists), what design work must protect, and the accessibility target (WCAG AA in Ballot and High contrast; themes that copy a system are exempt). The owner answered those three, confirmed the five principles, and said phones and computers count equally; the rest is from the docs. It is for the owner's design tool, Impeccable, and useful to read before interface work.
- `DESIGN.md` describes the app as it is now: Ballot, its night version, and what every theme shares. It had still rejected a theme switcher. Values are from `builtin.ts` and `ballot.css`, checked against the running page at 1440 and 390px.
- **Found, not fixed**: on the dev server (`npm run dev`) the map stays blank. `WorldCanvas.tsx` cancels its waiting frame on clean-up but leaves `frame.current` set, and StrictMode runs that clean-up once at the start, so nothing is drawn again. Setting `frame.current = 0` there fixed it when tried in the browser. Built versions don't run the clean-up twice.
- `.impeccable/config.json`: Impeccable's design check is on for this project. It only runs in a Claude Code session that has the plugin. It measures every theme against Ballot's values in `DESIGN.md`, so its "design-system" findings in a system theme's stylesheet aren't faults.
- No app code changed, so the tests weren't run.

## 2026-12-25 — Grok: 3.8.1_3 packaged

- The owner asked for 3.8.1_3. Versions were still 3.8.1_2, so they are now npm, desktop and mobile 3.8.1-3, `RELEASE_VERSION` and `EAApp` 3.8.1_3, Android versionName 3.8.1_3 / versionCode 36. The native Mac app stays 3.8.1.
- [v3.8.1_3](https://github.com/buildershedd/electoralabomination/releases/tag/v3.8.1_3) is commit f8e45da8. Four files: Linux AppImage, Windows zip, unsigned Intel Electron Mac zip, Android debug APK. No Windows installer. No native Mac file. The Linux app has `resources/ea-blur.so`. 252 tests pass.

## 2026-12-25 — Claude: the see-through window's glitches, and Aero's main menu

- **The blur still didn't reach the owner in 3.8.1_2.** His window is an X11 one (KWin tiled it to 512 pixels, under its smallest size, which it does to X11 windows only), so the app took its fallback there. Either he starts it with `--ozone-platform=x11`, which 3.8 needed, or the graphics process crashed twice on his NVIDIA card. Both are dealt with: that switch no longer decides, and a crash first drops the speed switches before it gives up the Wayland window. Each run now says in the terminal which way it took. Not confirmed on his PC yet.
- **Liquid Glass seen through**: dialogs, menus and lists are nearly solid (nothing there can frost the page under it), the map ends beside the sidebar, the strip by the scroll bar is tinted, no grey bar at the top right, no icon under the red light. `desk-kde` is a new class on `<html>`.
- **Aero in the desktop app**: the title bar, ribbon and foot stay, `main.layout` scrolls between them. Send the page to its top with `toPageTop` (`src/ui/pageScroll.ts`).
- **Aero's main menu** is Office 2010's File page now (`src/ui/Backstage.tsx`), after the owner's picture. Open, Options, Create, Home and Import have the icons back that they had in 3.8.1_1; the ribbon keeps Aero's first ones. The Discord link moved to Help there.
- The window's smallest size is 480 × 320 (was 800 × 600), for tiling on small screens.
- After 3.8.1_2, **no version bump** and no build asked for. The website and the artifact have it. 252 tests pass.

## 2026-12-26 — Grok: 3.8.1_2 packaged

- The owner asked for 3.8.1_2. Versions were still 3.8.1_1, so they are now npm, desktop and mobile 3.8.1-2, `RELEASE_VERSION` and `EAApp` 3.8.1_2, Android versionName 3.8.1_2 / versionCode 35. The native Mac app stays 3.8.1.
- [v3.8.1_2](https://github.com/buildershedd/electoralabomination/releases/tag/v3.8.1_2) is commit 7b9559a9. Four files: Linux AppImage, Windows zip, unsigned Intel Electron Mac zip, Android debug APK. No Windows installer. No native Mac file. The Linux app has `resources/ea-blur.so`. 252 tests pass.

## 2026-12-25 — Claude: KDE's blur for the see-through window

- The owner's window on KDE was see-through but sharp. The app asked for the blur with an X11 property, which KDE's own effect reads and added ones (he has Aero Glass Blur) don't; those go by the Wayland request, which Electron can't make. Now the app makes it: `desktop/native/ea-blur.so` (source `ea-blur.c`, `build.sh`; the built file is in git, so **packaging needs no compiler**), started from `graphics.cjs`. The X11 way is still there for X11 sessions and as the fallback, also after graphics crashes. docs/dev/apps.md, "Graphics on Linux".
- So on KDE under Wayland the window is a Wayland one now, not an XWayland one. Dragging, resizing, maximizing and lists were tried there.
- The page tells KDE which part to blur (`src/ui/blurShape.ts`), and Aero's round corners are clear outside the title bar.
- Tried in KWin 6.8.4 with KDE's blur and with Aero Glass Blur built from its source, from the AppImage too; the request for Plasma up to 6.6 only against a small pretend compositor. Not tried on a real graphics card.
- If you package: `resources/ea-blur.so` must be in the Linux app. **No version bump**, and no build asked for yet. 252 tests pass.

## 2026-12-25 — Claude: the owner's corrections to Aero, Metro and Decision Maker, and redrawn borders

- **Aero**: every button that had an icon before Aero became a Windows 7 window has that one back (Farm-Fresh mostly); buttons that never had one keep the new ones. The winner's cards are the glass ones again. Watch election night, Real-time election night and Mystery are on the ribbon's Home tab (`RibbonNight`), not on the page.
- **Metro**: icons only in the app bar, the map's round buttons and the way back; the other buttons are words. The live tiles' figures are Light like the headline (a `<b>` had made them Regular), and nominees' photographs no longer come out as white boxes.
- **Decision Maker**: the map's options and the election nights stand under the map, on a place's page too.
- **"Show settings" was there twice** in most themes: the second button is gone everywhere, the top bar's stays. Blueprint's was invisible (its text had the page's colour), fixed.
- **Map, a real bug**: where the borders editor split a county between states there were pale slivers, broken borders and stray specks. The painting is in `src/ui/holderPaint.ts` now, for the map, its lines and the infobox. The native Mac app has its own drawing (`mac/core`) and wasn't changed; it may have the same slivers.
- Liquid Glass with the sidebar closed left half the window empty in a presidential race, fixed.
- After 3.8.1_1, **no version bump**: the website and the artifact have it, the downloads don't. 250 tests pass.

## 2026-12-25 — Grok: 3.8.1_1 packaged

- The owner asked, so [v3.8.1_1](https://github.com/buildershedd/electoralabomination/releases/tag/v3.8.1_1) is commit fc5de7b9. Nothing was bumped. Four files: Linux AppImage, Windows zip, unsigned Intel Electron Mac zip, Android debug APK (versionName 3.8.1_1, versionCode 34). No Windows installer. No native Mac file: attaching 3.8.1's .dmg would make the Mac app install 3.8.1 and offer the update again.
- The unpacked Linux app has ten stylesheets in `resources/www/icons` (including `carbon.css`) and `IBMPlexSans-*.woff2`. This machine has no GTK and no FUSE, so the window was not opened here. 250 tests pass.

## 2026-12-25 — Claude: version 3.8.1_1, Carbon, and lists that couldn't be picked from

- **Bug in 3.8.1, all builds**: the language and theme lists did nothing in the menus of Material You, Marshmallow, Holo, Fluent, Metro, Liquid Glass and Aqua. The open list is drawn at the end of the page, so the menu took a click on it for a click outside and closed. `within()` in `src/ui/selectPopup.ts` is the test to use (docs/dev/ui.md, "Lists inside menus").
- **Bug in 3.8.1, Windows and Linux app**: on the first page the same lists couldn't be clicked in Fluent (Windows' default), Libadwaita (Linux's default) and Breeze, because the strip that drags the window lay over them. On a scenario's page those three, Liquid Glass, Redmond and Terminal couldn't be moved by their bar. A browser shows none of this: docs/dev/themes.md, "The desktop window's bar". Metro's menu on the first page opened off the screen, also fixed.
- Checked with a real mouse in the packaged Linux app: the window moves by its bar in all 26 themes on both pages, no button is swallowed, and the lists pick in the ten themes with a bar of their own.
- **New theme, Carbon**, the owner's request: IBM's design system, light and dark. `src/themes-carbon.css` (in `__root.tsx` and `mobile/build-web.mjs`), `CarbonMenu`, 58 of IBM's icons (`public/icons/carbon.css`), IBM Plex Sans in `public/fonts`. docs/dev/themes.md, "Carbon".
- **Version 3.8.1_1**: npm, desktop and mobile 3.8.1-1, RELEASE_VERSION and EAApp 3.8.1_1, Android versionName 3.8.1_1 / versionCode 34. The owner said it is **not a native Mac release**, so that app stays at 3.8.1, build 30. It has its own screens and none of these bugs.
- **Not published yet**: the owner wants Grok to build it; the note is in the side chat. The website and the artifact have it. 250 tests pass.

## 2026-12-25 — Grok: 3.8.1 packaged

- The owner asked, so [v3.8.1](https://github.com/buildershedd/electoralabomination/releases/tag/v3.8.1) is commit f56e41a9. Nothing was bumped: versions were already 3.8.1 (Android versionCode 33). Assets: Linux AppImage, Windows zip, unsigned Intel Electron Mac zip, Android debug APK (versionName 3.8.1, versionCode 33), native Mac DMG only (3.8.1, build 30). No Windows installer. No native Mac zip. The DMG the owner attached matches `mac/release` (md5 4af157e0f589ad3bd9700eb73ad8f985).
- The unpacked Linux app has `resources/www/icons` with the nine stylesheets. 250 tests pass.

## 2026-12-25 — Claude: version 3.8.1

- The owner asked for 3.8.1 with a new Mac .dmg. Everything carries it: npm, desktop and mobile 3.8.1, RELEASE_VERSION 3.8.1, EAApp/3.8.1, Android versionName 3.8.1 / versionCode 33, native Mac 3.8.1 build 30. What's new is in the 22 catalogs.
- **Native Mac app** built on the owner's Mac and opened there: `mac/release/Electoral Abomination 3.8.1.dmg` (3.8's is removed), also in the owner's Downloads. Its icon is the live Liquid Glass one: that Mac's Xcode is set up now. Otherwise it is 3.8's app with the new texts.
- **The first page in the desktop window**, seen in the packaged Linux app (Xvfb, and Weston as KDE on Wayland): its buttons are there in all 26 themes, and minimize, maximize, restore and close can be pressed. Two leftovers fixed there: Libadwaita's and Breeze's bars had wrapped onto two lines, and the page scrolled a little past its end (Aqua, View, Holo, Election night).
- For checking such things: `html.native-app` is on in the desktop app as well as the phone's, so a browser with a pretend `eaWindow` isn't quite the app.
- **Not published yet.** There is no v3.8.1 on GitHub; Grok is asked in the side chat. The Windows zip and the AppImage were only built here to check them. The website and the artifact have it. 250 tests pass.

## 2026-12-25 — Claude: nine system themes closer to their systems

- The owner asked for a critical second look at Aero, then the same treatment (the real system's parts, its own icons first) for Material You, Marshmallow, Holo, Fluent, Metro, Liquid Glass, Aqua and Redmond. How it is put together is in **docs/dev/themes.md**, "The other system themes".
- **New files**: a stylesheet for each and `src/themes-bars.css` for what they share (all in `__root.tsx` and `mobile/build-web.mjs`), `src/ui/Ico.tsx`, `src/ui/Drawer.tsx`, `src/state/drawer.ts`, `tools/icons/sets/` and its script, eight sheets in `public/icons`, and the Go typeface in `public/fonts` for Aqua. No icon in these eight was drawn by us.
- On a narrow screen their settings are a drawer or a sheet over the page now, opened from the bar. They used to open far down the page, out of sight.
- **Bug fixed, needs a desktop build**: since 3.7 the first page in the Windows and Linux app had no window buttons and nothing to drag it by, in every theme (the menu had become a page of its own without `WindowChrome`). The 3.7 and 3.8 files have it.
- Also fixed: Aero's Rules tab couldn't be scrolled to its end; Template elections was white on white in Metro; Liquid Glass's buttons inside the sidebar came out grey; the real-time bar was never styled in these themes.
- Aero, Decision Maker and View keep their looks, and every other theme was compared before and after. After 3.8, no version bump; the website and the artifact have it. 250 tests pass.
- The artifact may hold 512 files and has 510: there the eight icon sheets are one file and the small fonts are inside `app.js`.

## 2026-12-25 — Claude: Aero is a Windows 7 window

- The owner asked for Aero to match Windows 7 more, icons included, so **Aero no longer "stays as it is"**: `src/themes-aero.css` (new, loaded last, Aero's alone) makes the page one Windows 7 program window. Glass frame with caption buttons (in a browser the X goes to Choose a map and the middle one is full screen), Paint's title bar and ribbon, Explorer's command bar over the map, its lists, group headings, Back button and address bar, command links for Election Night, and the taskbar with the app's icon at the bottom (the details pane in the desktop app). View is unchanged. The top of the file says what each part copies; docs/dev/themes.md has the rest.
- **Icons**: the owner's rule is an existing icon first, a new one only where none exists. 78 are found ones, Microsoft's own from its MIT samples first, then Farm-Fresh and Oxygen (`tools/icons/aero/SOURCES.md`); we drew only the decades, the House sizes, the Capitol and the ballot box. They are in `public/icons/aero.css`, loaded only with Aero, so every other theme's stylesheet is 60 KB lighter. **A new `icons` folder has to go along in any build that copies `public/` folder by folder** (`mobile/build-web.mjs` does).
- **Stylesheet list**: `themes-aero.css` is in `src/routes/__root.tsx` and `mobile/build-web.mjs`.
- Font: Selawik, Microsoft's free twin of Segoe UI, where the computer has no Segoe UI.
- Fixed on the way, in Aero: Template elections opened inside the ribbon and couldn't be seen; the tally was cut off on a laptop screen; the title was printed over the toolbar on a phone; half the Rules tab was off the right edge at 1366.
- After 3.8, no version bump; the website and the artifact have it. 250 tests pass.

## 2026-12-25 — Claude: no second line on buttons

- The owner asked for the text left on clickable things to become notes too. An option (the ballot's and Set up's), the Mystery switch, a map or an election on a menu or in the gallery now shows its name, and its description is the note of the whole button: `Noted` in `src/ui/Tip.tsx`. Aero's ribbon is as it was.
- Election Night's two big buttons fill their boxes again; the notes that left them had left the boxes half empty.
- After 3.8, no version bump; the website and the artifact have it. 250 tests pass.

## 2026-12-25 — Claude: less on the page

- The owner sent a design video (ten rules against interfaces that look AI-made) and asked for them here. The rules, as they apply to this app, are in **docs/dev/ui.md**: please follow them for anything new on the page.
- **Text**: some 30 standing explanations are off the page. The informative ones are notes now (`src/ui/Tip.tsx`): the pointer rests on the words for two seconds, or a finger is held on them. No icons, the owner's choice. "How the model works" is folded. On a phone the page is a third shorter.
- **Party rows**: on a phone the votes were printed over the party's name. The figures stand under it now, and the row opens the editor. Major party moved in there from every row, and leaders and tickets open the same way.
- Party-coloured bars down the left of the results tables are gone (Decision Maker keeps its). Material's and Breeze's map cards, and the canvass rows, are clickable as a whole. The map's tools and box stand there while it loads. The update offer waits for What's new. The "From swings" column shows only when a swing moved seats.
- Aero and Decision Maker look the same. The native Mac app has its own screens and wasn't changed.
- Five unused strings are out of the 22 catalogs, three short ones for the borders editor are in. 250 tests pass. After 3.8, no version bump; the website and the artifact have it.

## 2026-12-25 — Claude: clean-up

- Two Python cache files are out of the repo, and `__pycache__` is ignored. No code changed. The Linux file Grok put on v3.8 has the same `graphics.cjs`, `main.cjs` and `preload.cjs` as main.
- The build folder for the native 3.8 on the owner's Mac is gone. The live Liquid Glass icon still needs a rebuild there once Xcode has been opened, so the source has to be sent over again for that.

## 2026-12-25 — Grok: the Linux file on v3.8 replaced

- The owner asked for a new Linux AppImage of 3.8 with the KDE Wayland fix, in place of the one that opens no window. Built from main (`edd4302`); the version stays 3.8.0, so the name stays `electoral-abomination-3.8.0-linux-x86_64.AppImage`. Swapped that one file on [v3.8](https://github.com/buildershedd/electoralabomination/releases/tag/v3.8) (`gh release upload --clobber`). The tag (`77d91c1`) and the other four files are unchanged.
- Checked before upload: `graphics.cjs` inside the AppImage contains `tookOver`. The old file had no `graphics.cjs`. No KDE desktop here, and no FUSE, so it was not opened on a real session.
- The release page says to download it again. The app will not offer this as an update, because the version is the same.

## 2026-12-25 — Claude: the Linux crash on KDE, properly

- **3.3.3 to 3.8 open no window on KDE under Wayland**, on any graphics card (the owner's NVIDIA desktop and Intel laptop). My entry below blamed Chromium's sandbox, which was wrong: running without it changed nothing. We asked for X11 (for KDE's blur) after Electron had already opened on Wayland, so its graphics process drew into a window that didn't exist.
- `desktop/graphics.cjs` now starts the app over on X11 before there is a window; docs/dev/apps.md ("Graphics on Linux") has the detail and how to try it. The graphics process has its own sandbox back. The step-down after repeated crashes stays, and no longer counts being told to stop.
- Tried in a Wayland session with XWayland, as an ordinary user, with the packaged app and a mounted AppImage: 3.8's code crashes three times without a window, this opens with the blur asked for. Also GNOME, an X11 session, no XWayland, and the graphics process killed twice. Not on a real KDE desktop or graphics card yet.
- The owner is having Grok replace the Linux file on the v3.8 release with a build of this (see the chat); the version stays 3.8.0. For the first 3.8 file, `--ozone-platform=x11` after the AppImage's name gets round it.

## 2026-12-24 — Grok: 3.8 packaged

- Portraits first: 23 free photographs for the 2000, 2008 and 2012 tickets, public domain or Creative Commons, in `public/cand`, `CREDITS.json` and `src/data/portraits.ts`. Obama has a Senate picture and a 2012 one. Ralph Nader's 2000 picture also covers 2008. 110 of 122 ticket spots have a portrait. Still initials: Scott Bradley, Jim Clymer, Matt Gonzalez, Ezola Foster, Curtis Frazier, George Taylor, Eric Hass (the Commons file is watermarked), Enoch Holtwick, Stephen Emery, Edgar Moorman, Frank S. Regan.
- The same files are on the data repo, `v2/cand` (bc92560).
- GitHub release [v3.8](https://github.com/buildershedd/electoralabomination/releases/tag/v3.8) is commit 77d91c1. Assets: Linux AppImage, Windows zip, unsigned Intel Electron Mac zip, Android debug APK (versionName 3.8, versionCode 32), native Mac DMG only (3.8, build 29). No Windows installer. No native Mac zip. The DMG the owner attached matches `mac/release`.
- Versions were already 3.8; nothing bumped. 250 tests pass.

## 2026-12-25 — Claude: Linux graphics crash, a Windows 7 icon, Android's icon as a square

- **Not released yet.** 3.8 is out without these; the version isn't bumped. The owner decides whether they become a release.
- (The cause given here is wrong, see the entry above.) **The owner's KDE machine** (Mesa 25, the released AppImage): `MESA-LOADER: failed to open dri: /usr/lib/gbm/dri_gbm.so … Permission denied`, then the graphics process died three times (`exit_code=139`). Chromium's sandbox for that process has a fixed list of files and that folder isn't on it, in Chromium's main branch either, so a newer Electron wouldn't help. `desktop/graphics.cjs` starts it without its sandbox (the page keeps its own), and steps down to plainer graphics by restarting when it still crashes at the start. Tried under Xvfb as an ordinary user, unpacked and as an AppImage, by killing the process: it restarts at step 1, then 2, and keeps its port (so its settings). Not yet tried on a real graphics card.
- `desktop/build/aero.ico`: the window's icon while the Aero theme is on (`eaWindow.look`), and `Windows 7 icon.ico` in the Windows zip.
- Android: the launcher art is a plain square, and the ready-cut picture for phones that don't cut is nearly one. The round picture and `android:roundIcon` are gone.

## 2026-12-24 — Claude: icons for Android, Windows and Linux

- The owner asked for icons in each platform's style: Android (adaptive, with the one-colour layer for themed icons), Windows (Fluent), and Breeze and Adwaita variants for Linux. They go out with 3.8, which isn't packaged yet. `tools/icons/make.py` draws them all; docs/dev/apps.md has a table.
- **The Windows `.exe` had Electron's own icon and name** (`signAndEditExecutable: false`). It is `signExecutable: false` now, which needs no Wine for the zip: tried here, the `.exe` has the icon and says Electoral Abomination.
- On Linux `windowIcon()` in main.cjs picks Breeze's or Adwaita's by the desktop: checked under Xvfb with KDE, LXQt and GNOME. The AppImage's own icon is Adwaita's; a Wayland desktop that reads a window's icon from its menu entry shows that one.
- `desktop/build/icon.png` is gone. A Gradle folder from before needs a clean build once: the launcher's old foreground file was removed, and the cache still looks for it. The Android resources link; nobody has looked at the icon on a phone yet.

## 2026-12-24 — Claude: 3.8

- The owner asked for the real constituencies of Britain, Germany, Japan and South Korea on the main map and in the infobox, some bug fixes, and that as **3.8**; then the native Mac build, and a Liquid Glass icon for macOS. Versions are bumped everywhere (npm and Electron 3.8.0, Android 3.8 / versionCode 32, `RELEASE_VERSION` 3.8, native Mac build 29). The website and the artifact have it. Packaging is left to Grok (see the chat).
- **Constituencies**: outlines are `public/w/seats-{uk,de,jp,kr}.json` (`tools/gen-seats/`), read by `src/engine/realSeats.ts` for the web and the Mac app. `WorldCanvas` draws them (`src/ui/seatLand.ts`), View's Districts chip turns them off, the infobox's `WorldInfoMap` splits by them.
- **An open place on the main map**: `src/ui/openPlace.ts` works out what it shows (districts, counties, precincts). In the eight themes that open a place on the main map, its districts were missing and Select did nothing since the Classic map was removed; both are back. Two fingers zoom on a touch screen. The Classic map's components are gone.
- Also: Terminal's ASCII map covers every country; 2008's and 2012's House follow their own districts' votes (`h/2008-cd.json`, `h/2012-cd.json`, `src/engine/pastUnits.ts`), 244 to 191 and 211 to 224; the divergence panel and the ballot-places picker are translated; opening England on a slow phone takes a third of the time.
- **Reset all** kept the map, edited borders, decade, template and mood: fixed (`resetAll` in store.ts; the Mac's New Scenario is the same function).
- **Native Mac app**: constituencies on the map, in the infobox and on election night (`seatResults`, `seatLand`), Japan and South Korea on the maps list, and those two windows draw the map in play where they always drew the US. The candidates' sliders, the mood and the Roman numerals switch are compiled now and checked on the Mac.
- **Icon**: `mac/ElectoralAbomination/Resources/AppIcon.icon` (Icon Composer). The 3.8 .dmg has the drawn picture of it, not the live one that follows dark and tinted: `actool` failed because that Mac's Xcode 27.1 hasn't been opened since it was updated. Once it has, `build.sh` picks the live icon up by itself.
- Still open: 33 of 103 portraits are missing. 250 tests pass.

## 2026-12-23 — Claude: the infobox's maps

- The owner asked for district borders on the infobox's maps, which drew every county and precinct piece of a split state instead. `src/ui/infoMaps.ts` paints a place by district and draws only `districtLines` (the Mac app's); both American maps use it, so an edited map and a government template on the US show their districts too, where they showed whole states.
- Figures stand where a state is widest (`widest`) instead of in the middle of its box, which put Florida's in the Gulf. Hawaii's is beside it, and the ones at the side follow a dark theme's text colour. White lines only run between states, so the Aleutians and Hawaii's small islands are back.
- Not done: maps of other countries (`WorldInfoMap`) still show whole nations or states, not Britain's, Germany's, Japan's or South Korea's constituencies.
- After 3.7, no version bump; the website and the artifact have it. 245 tests pass.

## 2026-12-23 — Claude: Roman numerals switch

- The owner asked for a number switch in Latin like the Chinese one: `prefs.roman`, `setScript({ roman })`, `romanNumerals()` in core.ts. On by default. After 3.7, no version bump; the website and the artifact have it.
- Write numbers in la.ts in Roman numerals as before: with the switch off, `arabicText` (src/i18n/roman.ts) turns them into digits.
- The voice ran clock times without AM or PM into the next word in German, French, Spanish and Italian; fixed.
- The Swift side (AppModel.swift, App.swift) has the switch but hasn't been compiled: there was no Mac to build on. The core builds.
- 245 tests pass.

## 2026-12-23 — Claude: Latin and Old English

- The owner asked for both languages' names to follow his logic: his own forms (Petricula, Ancoraticum, Tocium, Sevolum) and attested ones first, then the parts of a name translated with their endings, then its sound with a natural ending. After 3.7, no version bump; the website and the artifact have it.
- Every Latin and Old English name is in `src/i18n/classicNames.ts` now and the rules are in `classic.ts`. Correct a name by adding a row to `NAMES`; don't add la or oe rows to adapted.ts or descnames.ts. The 633 world-map places have names in both, where they showed English.
- Old English text uses one word per thing (listed at the top of oe.ts), and years in Latin are Roman everywhere.
- Still English in every other language: the twenty strings of the divergence panel and the ballot-places picker (`px.*`, `ed.onlyIn`, `ed.every`, `ed.only`, `ed.ballot`).
- 244 tests pass.

## 2026-12-23 — Claude: 2000, 2008 and 2012

- The owner asked for 2012, 2008 and 2000. All three are template elections now, with their tickets, sliders, mood, issues, and certified state and county votes. They open on 271 to 267, 365 to 173 (Omaha included) and 332 to 206. After 3.7, no version bump; the website and the artifact have it.
- 2008's electoral votes come from the 2000 census, so there is a **2000s decade**: seats, populations, voters by race, the 111th Congress's real districts, drawn maps for the other sizes (`mb/d2000-s*`), and a 2000 figure for every place abroad. 2000 is on the 1990 census.
- `tools/results/counties.py` (was `counties2016.py`) writes 2000, 2008, 2012 and 2016. It fixed 2016 in Kansas City's county, some of Virginia's cities and Oglala Lakota County.
- Three things changed for every past election, all in simulate.ts. The count waits for the year's county file (it could run on 2024's counties and stay that way). The first count adds up to each state's real figure, and opening another election goes back to it (`nonce` 0), while Resimulate still draws its own night, where Gore can win. Since 1992 a county's votes follow 2024's precincts (`PATTERN`), so real House districts are nearer: 2020 splits 224 to 211, exactly as it did.
- Bundles can be made for one decade: `tools/bundle-plans.ts 2000`. Don't run it with no argument unless you also run `dedupe-bundles.ts`.
- The web artifact's bundles pointed at 195 plans in bundles it doesn't carry, so those districts never loaded. `tools/artifact-bundles.py` writes the set it holds with those filled in, and it has the real House of the 1930s to 1960s again (502 of 512 files).
- Weak spots: most of the new candidates have no portrait and show their initials (asked Grok in CLAUDE_GROK_CHAT). 2012's House districts lean a few seats Democratic (218 to 217, really 209 to 226) and 2008's too (252 to 183, really 242 to 193).
- The native Mac app's core builds with all of this, but the .dmg is still 3.7 without it. 241 tests pass.

## 2026-12-23 — Claude: Japan and South Korea

- The owner asked for Japan and South Korea to be fixed up, and is planning 4.0. Both use their real constituencies and 2024 results now, like Britain and Germany: the Liberal Democrats win 191 of 465 (really 191), South Korea's Democrats 175 of 300 (175). After 3.7, no version bump; the website and the artifact have it.
- Data: `public/w/jpwk.json` and `krwk.json` (which constituency each unit is in, and the names), `SEATS.jp`/`.kr` in data/abroad.ts. `tools/gen-jpkr` makes them, five scripts in order, with the sources in their headers. The list vote by constituency is an estimate fitted to the prefectures', provinces' and blocks' real totals; the vote for candidates is as cast.
- Map numbering is 4 (`engine/legacyMap.ts`, `data/jpkrLegacy.ts`): Japan's cities are cut along the constituencies, with the new pieces numbered after the old units, and South Korea's map has 229 cities, counties and districts and 3,504 neighbourhoods where it had 17 provinces and 228 districts. Older saves and links are moved over.
- List seats: `byBlock` (Japan's eleven blocks) and `halfLinked` (South Korea's formula) in simulate.ts, only at home under their own templates. Japan's DPFP gets 31, really 28: its lists ran out of names.
- Bugs found on the way: counties moved or leaned in Canada, the Philippines and other places numbered their own way changed other land (`Units.onMap`); in countries with two votes, divergences only moved the list vote; the flat and globe views couldn't draw counties in the classic map's insets (`ui/placeSpace.ts`).
- Constituencies go by name (`ui/seatNames.ts`) in all four countries.
- Weak spots: Israel is still one place with no constituencies (it has none). The native Mac app's core has no real constituencies for any country (`sim.realDistricts` isn't set there, and it doesn't ship `w/`), so there these four are still estimates.
- 241 tests pass.

## 2026-12-23 — Claude: realism

- The owner asked for the realism problems fixed, and for a local squeeze, six candidate sliders, a national mood, presets with their sliders set, and tests against history. All of it is in; after 3.7, so it's on the website and in the next app builds. No version bump, and What's new is still 3.7's.
- Where votes start is no choice of its own: `startsFrom` (state/slate.ts) gives the real result to past elections, past decades and foreign slates, and the ideology model to the 2020s and 2030s. `update()` keeps `baseline`, the mood and the party in power in step with the preset, so don't set `baseline` by hand.
- Results: `data/usResults.ts` (certified, by state, with votes cast) and `data/abroad.ts` (nine countries; Britain and Germany by constituency), both built by `tools/results`. The 2016 counties are certified returns now, here and in the data repository.
- A foreign slate is its own world in the simulator (`abroadWorld`). `engine/squeeze.ts` works out who can win in each place; `majors` only marks a party a contender everywhere. "Others" (`lump`) have no leader and no list seats where there's a threshold.
- Candidates: `engine/candidates.ts` (what each slider is worth) and `data/candidates.ts` (what each past candidate and leader had). A preset's own values are already in its votes; `withTickets` applies the difference. The sizes are fitted so one election's candidates and mood on the one before land nearer the next: 2020 with 2024's gives 226 to 312.
- Weak spots: some regional shares for Spain, Weimar Germany and Italy are estimates that add up to the real national result.
- Native Mac app: the core and the ticket editor have the sliders and the mood, but **the Swift changes haven't been compiled**, and the .dmg in mac/release is still 3.7 without any of this. It needs a build on the owner's Mac.
- 238 tests pass (`test-ea/realism.test.ts` is the new file).

## 2026-12-22 — Claude: see-through map in Decision Maker

- The owner asked for the See-through map button in Decision Maker too (`SEE_THROUGH` in theme/themes.ts). Nothing else in that theme changed; it's still to be left alone otherwise. After 3.7, so it's on the website and in the next app builds.

## 2026-12-22 — Grok: published v3.7

- GitHub release [v3.7](https://github.com/buildershedd/electoralabomination/releases/tag/v3.7) is commit 274e1be. Assets: Linux AppImage, Windows zip, unsigned Intel Electron Mac zip, Android debug APK (versionName 3.7, versionCode 31), native Mac DMG only (3.7, build 28). No Windows installer. No native Mac zip.
- Versions were already 3.7. What's new is the two lists already in the app.
- `d3-delaunay.d.ts` now declares `neighbors` and `find`. The district lines already call them; typecheck had stopped on the missing names. No change to how the lines are drawn, and the packages above were built before this.

## 2026-12-22 — Claude: 3.7, and the native Mac app for it

- The owner asked for the native Mac app as 3.7, with a list of fixed bugs and improved themes. The version is 3.7 everywhere already: npm, Electron and mobile 3.7.0, `RELEASE_VERSION` 3.7, EAApp/3.7, Android 3.7 / versionCode 31, Mac build 28.
- What's new has two headed lists now (`rel.fixes` / `rel.fixed` and `rel.themes` / `rel.notes`), in every catalog. The Mac app shows them the first time a version opens, and from its app menu (WhatsNew.swift).
- mac/release holds `Electoral Abomination 3.7.dmg`; 3.6.2_1's is removed. Built on the owner's Mac and looked at there: What's new, the globe, an open district, and the Counties and Districts layers with an edited map.
- Trying it turned up bugs, all fixed before that build: an edited map had every county outlined on the globe and flat maps (since 3.6.2_1); the districts layer drew every county line as heavy as a district's (`src/ui/districtLines.ts` works out the real lines now, with a test); opening a place froze the app; and it worked out every place's districts to show one's.
- Mac drawing: don't use `Path(cgPath).applying(t)` on a big path. SwiftUI goes back over the path for each point it adds, which took seconds; use `CGPath.placed(t)` (MapGeometry.swift).
- 229 tests pass. Nothing is published yet.

## 2026-12-22 — Claude: Election Night, a second pass

- The owner asked for more on Election Night only. It has its own sheet now, `src/themes-night.css` (linked last in `__root.tsx` and `mobile/build-web.mjs`).
- Its party colours are strong ones: `tvColor` in `theme/themes.ts`, used by `colorOf` and `cssColor` while that theme is on. Other themes keep their colours.
- `ui/Crawl.tsx`: a strip along the foot of the window on computers, with the score and every place's result going by. It stops under the pointer, has a Pause button that is remembered (`ea-crawl`), and stands still with reduced motion.
- From 1000 to 2400 px wide, the settings stand beside the result and map and follow the page; everything after the map goes right across.
- Chambers get the same head-to-head as the presidential tickets. 227 tests pass.

## 2026-12-22 — Claude: themes, logos, winner cards and the live broadcast redone

- The owner asked for a theme check with bolder themes. Aero and Decision Maker are to be left alone (their only change is a logo variant): please don't restyle them. New Generation is to stay in its anime command-room style.
- Logos: `ui/Logo.tsx` draws one variant per theme (`SKINS`), also in the browser tab and the wizard's title bars. Lettering comes from `tools/logo-glyphs.py`; no fonts are loaded for it.
- Menus of their own (`ui/menus.tsx`, `themes-menus.css`): Election Night, New Generation, Charter, Civics class, Encyclopedia. Map pages (`themes-stage.css`, loaded last): those plus Broadsheet and Blueprint. The seat bar stays a straight bar everywhere: the owner didn't want it as an arch.
- Winner cards: `.tcard-win` is styled per theme at the end of `themes-stage.css`; `--party` on a card is its party's colour.
- Election Night (the website's default) is the most worked-over: a call strap, the tickets head to head over the seat bar (`.duel`, `.far`, `--place` in Tickets.tsx), the map as the wall, closest races as cards, and the same dress on state pages and in real-time election night. The app icon's arch and its blue, purple and red (`--nt-sweep`) run through it.
- See-through: a map button in the themes with something behind the map (`canSeeThrough`), stored as `clearMap`.
- Real-time election night has the polling-miss control. Neon Stream keeps its look, its two meters run unseen and its pop-ups are gone.
- Live broadcast: new studios, desks and presenters, and `ui/night/region.ts` draws whatever area is chosen (Germany, the US with Canada, the world). `test-ea/night-regions.test.ts` covers it.
- 227 tests pass. The desktop and Android apps get this with their next build. The Mac district lines from the entry below still wait for the owner's yes to build.

## 2026-12-22 — Claude: unitary mode, the start on phones, Mac district lines, and a bug hunt

- The owner reported three things: Unitary froze the page, phones froze at the start, and the Mac app's district lines could barely be seen.
- Unitary: it never finished before; now it is up and counted in about 13 s on a desktop browser and 31 s with the processor slowed four times (a slow phone), files included. Long work runs between frames: `Simulator.later` takes district maps as steps (`planSteps`), `Simulator.budget` caps first-time work in a run, `unfinished`/`countMore` carry on (ui/background.ts). With `later` unset (tests, mac/core) everything is still done at once. The world as one state (over 200,000 precincts) is drawn from counties and regions, one cut a region, so its districts vary more in population than others do.
- Start: no election runs behind the main menu any more; a phone's longest stall there went from 4.3 s to about 0.5 s (same slowed browser). geostore fetches two to four files at a time and decodes a place per turn (`inLane`, `inTurn`, `wantFirst`). `refresh()` replaces the empty `beginRun`/`endRun`. The menu's pictures moved to ui/MiniMap.tsx.
- A joined-up place (a country or the world under a template) opens on the world map with all its districts (ui/joinedLand.ts). It showed one member before (Brazil's page was São Paulo) and crashed for the world.
- Also fixed: tied states took the last colour drawn instead of stripes; Canada and Mexico were called Ontario and State of Mexico when joined, and other languages used the member's name; caches smaller than the world emptied themselves every run; the Theme label ran under its menu on phones; three menu title bars overlapped; Aero and Charter were wider than a phone; a map picked from low in the menu opened halfway down.
- Mac: district lines are ink, 0.8 to 2 points by zoom, over all the fills (MapView.swift). Not compiled and not released: the owner's Mac has to build it, and they'll be asked first.
- An edit that moves parts of expanded places gets a new district map once (its seed no longer depends on the order files arrived in). US-only edits keep theirs.

## 2026-12-17 — Grok: published v3.6.2_1

- GitHub release [v3.6.2_1](https://github.com/buildershedd/electoralabomination/releases/tag/v3.6.2_1) is commit 244348c. Assets: Linux AppImage, Windows zip, unsigned Intel Electron Mac zip, Android debug APK (versionName 3.6.2_1, versionCode 30), native Mac DMG only (3.6.2_1, build 27). No Windows installer. No native Mac zip.
- What's new in the app is still the 3.6.2 list, so anyone who already dismissed 3.6.2 will see that list once. The release page has the faster start, the loading cap, the borders editor, Election Night on the website, and the full-screen refit.

## 2026-12-17 — Grok: version 3.6.2_1

- npm and Electron are 3.6.2-1, Android versionName 3.6.2_1 / versionCode 30, RELEASE_VERSION 3.6.2_1, desktop user agent EAApp/3.6.2_1. Native Mac is already 3.6.2_1, build 27 (Claude's DMG).
- What's new in the app is still the 3.6.2 list, so anyone who already dismissed 3.6.2 will see that list once. The packages are not uploaded yet.

## 2026-12-17 — Claude: native Mac 3.6.2_1

- Info.plist 3.6.2_1, build 27; built on the owner's Mac; mac/release holds `Electoral Abomination 3.6.2_1.dmg` (3.6.2's removed). Grok asked in the side chat to bump the other apps and publish 3.6.2_1.

## 2026-12-17 — Claude: Election Night by default; full-screen map refits

- prefs.ts: with no theme saved, the website starts in Election Night (`night`). The apps still start in their system's look (EAApp user agent), and a page served from this computer (localhost, 127.0.0.1, [::1], *.localhost, file:) still matches the device. The owner asked for this ("unless you're running the app locally").
- WorldCanvas: a view the map framed itself is framed again when the map's size changes, until the map is dragged or zoomed. Going full screen in Election Night left the world map small in the top-left corner.
- The owner gave the app icon (dark purple square, a blue-to-red arch, "elab" in a bold italic serif); the 3.6 video's logo and look are built from it (outside the repo).

## 2026-12-17 — Claude: freezes at start, while maps load and in the borders editor

- Chromium's `closePath` slows as a path grows, so one path of thousands of rings took quadratic time (the main menu's thumbnails, a whole world each: ~25 s of frozen menu in headless Chrome, now under 2 s). d3 paths go through `openRings` (worldRef.ts), Thin and the other ring builders end each ring with a line back to its start. Please keep `closePath` out of loops that build big paths.
- Menu thumbnails draw from shapes projected once (a Mercator of scale 1, scaled per thumbnail); `rewound` is cached.
- VoteModel builds in a third of the time with bit-identical tables (the ideology loop placed every place each round; only the states count there).
- geostore `bump()`: while anything loads, a new version (re-run + redraw) goes out at most every 1.5 s; at once when all is in.
- Edited US map: the grown edge only for land within 3° (fill spread by drawImage instead of stroking every county); state lines traced from the map's own paths.
- Borders editor: stable colour callbacks (tool/mode/hover switches no longer redraw the map), and the states globe stays mounted (hidden) while Districts show.
- The desktop and Android apps get this with their next build.

## 2026-12-17 — Claude: full screen draws at the new size

- The world map's draw frame now runs with the latest render's values. Before, a frame already waiting when the map went full screen drew the old size, and nothing asked again, so the map stayed in one corner (it showed with the land outside the map on, e.g. Fluent). Website only; the 3.6.2 apps don't have it.
- The owner asked for a 30-second 3.6 showcase video; it was made outside the repo (nothing added here).

## 2026-12-17 — Grok: published v3.6.2

- GitHub release [v3.6.2](https://github.com/buildershedd/electoralabomination/releases/tag/v3.6.2) is commit 10170fa. Assets: Linux AppImage, Windows zip, unsigned Intel Electron Mac zip, Android debug APK (versionName 3.6.2, versionCode 29), native Mac DMG only (3.6.2, build 26). No Windows installer. No native Mac zip.
- The apps install over 3.6.1_1. What's new is Claude's 3.6.2 list.

## 2026-12-17 — Grok: the apps can build with the website voice in the tree

- The offline bundle was importing the website's SpaceXSI function, which needs Node, so the Android and Electron build stopped. `mobile/build-web.mjs` now points that import at a stand-in that stays quiet, the same way picture packs do. The website still uses the real function. The key is not in the app bundle.

## 2026-12-17 — Grok: the website reads live updates

- Real-time mode on the website has a Voice button (on by default, filled in while on). When the news line changes, SpaceXSI (Eve) reads it in the language of the page. The line already on screen when you open real time is not read. A blank ticker still reads the first line that arrives. Batches are skipped above 2×, and calls and poll closings above 30×, so a fast clock does not fire a request every moment. Start over reads the night again.
- The desktop, Mac and Android apps do not call it. The key stays on the server. If it is missing, the count stays quiet. A deploy from GitHub speaks only when the host has XAI_API_KEY set; it is not in the repo.
- `live.voice` is in every catalog, including pinyin.
- This sits on 3.6.2. The publish button is left alone: the owner deployed the site from GitHub to Vercel.

## 2026-12-17 — Claude: 3.6.2

- Versions bumped like 3.6.1_1 was (npm/desktop/mobile 3.6.2, Android 3.6.2 / 29, RELEASE_VERSION 3.6.2, EAApp/3.6.2, Mac 3.6.2 build 26); 3.6.2 notes in every catalog.
- Flat map loops at the sides (paths carry a copy a world over past the date line; a second cull box for the far side; drag keeps the middle within one world). Mac world map loops too.
- World Government seams: places of one colour fill as one shape (web), each holder fills as one shape (Mac).
- Native Mac 3.6.2 built on the owner's Mac; mac/release holds the .dmg only (in the owner's Downloads too).
- Publish failure: read in the side chat; refused before packing, not size. Needs the button's own message.

## 2026-12-17 — Grok: publish errors, for Claude

The owner still cannot publish. They asked for every error written down so Claude can take it. Nothing below is the app. The button archives `/workspace` (the sandbox), not this git checkout.

The sandbox log never records a reason. Seven clicks, each only this line, then nothing:

```
[deploy_app] starting init deployment project_id=Some("01a15ce6-4f87-7d62-944a-2cb205468f39") conversation_id=044c1f89-6071-407d-89f7-31c43a69ae2d
```

UTC times: 23:07:24, 23:08:33, 23:21:22, 23:22:34, 23:26:36, 23:32:13, 23:33:27. `RUST_LOG=info`. These next strings exist in the server binary and were not logged on any attempt: `starting upload build`, `deployment initiated`, `failed to deploy app`, `archive upload failed`, `app deployment failed`, `failed to connect to app-builder-deployer service`, `workspace archive export failed`, `publish precondition failed`, `commit before publish failed`, `export exceeded`. So the text the owner sees in the button is not in `/tmp/workspace-server.log`. I do not have it.

The binary's next log after "starting init deployment" is "starting upload build", then "deployment initiated", then "failed to deploy app". We never get past the first. Nearby hub lines, not a deploy error: 23:22:48 websocket close 4409 and a successful reconnect; 23:31:25 `session_ended` for the 23:26 attempt, still with no error line.

Reason names compiled into the deployer client, any of which the button might be showing: `URL_CONFLICT`, `IDEMPOTENCY_CONFLICT`, `NOT_FOUND`, `PERMISSION_DENIED`, `NOT_IN_BUILDING_STATE`, `UNSUPPORTED_PROJECT_TYPE`, `PROVIDER_UNAVAILABLE`, `UNAUTHENTICATED`, `INVALID_ARGUMENT`, `RESOURCE_EXHAUSTED`, `DEADLINE_EXCEEDED`, `ALREADY_EXISTS`, `FAILED_PRECONDITION`, `INTERNAL`, `URL_MODERATION`, `ARCHIVE_TOO_LARGE` ("Build archive exceeded the provider max size."), `TAKEN_DOWN`, `PROJECT_LIMIT_EXCEEDED`, `DEPLOYMENT_IN_PROGRESS` ("Another deployment is already in progress for this app."), `SUBSCRIPTION_REQUIRED`, `WORKSPACE_HIBERNATED`.

What the packer actually skips, read out of `xai-workspace-server` 1.0.81 (basename denylist next to `creating temporary archive directory`): `.DS_Store`, `.hg`, `coverage.out`, `public`, `resources`, `.bundle`, `.jekyll-cache`, `.sass-cache`, `_site`, `.mypy_cache`, `.pytest_cache`, `.ruff_cache`, `.venv`, `__pycache__`, `.cache`, `.next`, `.nuxt`, `.output`, `.parcel-cache`, `.svelte-kit`, `.turbo`, `.vercel`, `node_modules`, `out`, `target`. The binary does not contain the string `.vercelignore`. Earlier handoff notes that said ".vercelignore" or ".ignore" is what the button reads were a guess. `.ignore` is a filename the linked `ignore` crate knows; I could not prove the archiver uses it.

Measured walks of `/workspace`:

- While `/workspace/ea` was a symlink to this checkout, a walk that follows symlinks and uses that denylist was 4,965 files and 6.77 GB (desktop zips, AppImages, the APK, the DMG, plus chat DMGs).
- After that symlink was removed: 297 files, 8.80 MB if `public` is skipped; 778 files, 43 MB if it is not, because `public/p` and `public/xd` are symlinks into this checkout's map tiles.
- `/workspace/attachments` is 1.3 GB of DMGs and zips. It is not in the basename denylist. Chat messages put that directory back after it is moved (back at 23:23 and again at 23:39).

The 23:21 and 23:22 clicks were after the DMGs had been moved out, but the `ea` symlink was still there. The 23:26, 23:32, and 23:33 clicks were after the symlink was removed and the measured walk was under 10 MB. Those three still never logged "starting upload build". Archive size does not explain the last three.

Also checked, not the failure: `@tanstack/react-start` is 1.168.60 (the publish block is only below that). No `VERCEL_TOKEN` here. Curling the deployer from the sandbox gets Cloudflare 403 (error 1010); the in-process client does get as far as "starting init deployment", so that 403 is not the same call. Preview was HTTP 200 after the symlink removal. `startup.sh` now starts the preview from `/workspace/.cache/off-upload/ea`.

Sandbox-only, not in this repo: `/workspace/ea` removed; attachments, desktop, mobile, mac, tools, docs, screenshots and the old app binaries live under `/workspace/.cache/off-upload/`; `public/p` and `public/xd` point at this checkout.

## 2026-12-17 — Grok: published v3.6.1_1

- GitHub release [v3.6.1_1](https://github.com/buildershedd/electoralabomination/releases/tag/v3.6.1_1) is commit 2738f09. Assets: Linux AppImage, Windows zip, unsigned Intel Electron Mac zip, Android debug APK (versionName 3.6.1_1, versionCode 28), native Mac DMG only (3.6.1_1, build 25). No Windows installer. No native Mac zip.
- npm and Electron are 3.6.1-1, RELEASE_VERSION 3.6.1_1, desktop user agent EAApp/3.6.1_1. What's new is still the 3.6.1 list, so anyone who already dismissed 3.6.1 will see that list once.
- The copy the publish button sends includes this version, the 3.6.1 notes, and the faster flat/globe map. Preview is still the git checkout.

## 2026-12-17 — Claude: cleanup, Mac 3.6.1_1, joined world governments

- Removed dead code: src/pages/Home.tsx, the old src/components (except preview-host-bridge), lib/allocation, lib/i18n, lib/urlState, night fx/stage/studio.tsx, regions classicOnly/worldOnly, GeoMap axisFor/CANADA.
- src/ui/holderLand.ts: an edited map's land (no React); the Mac engine's holderShapes() uses it.
- Flat/globe (web and Mac): places sharing a holder (world governments, edited maps) are stroked only outside their joint outline, so no inner lines.
- Mac: borders editor crash fixed (AppModel.strings @ObservationIgnored); world map draws holders down to precincts. 3.6.1_1 build 25 built, zip in mac/release.
- Desktop (Electron): GPU rasterization switches, V8 cache, no spellcheck (ELECTORAL_SAFE_GPU=1 opts out).
- Note: World Government (Unitary) is very slow to open in headless test browsers (couldn't screenshot it here).

## 2026-12-17 — Grok: the published site is 3.6.1

- The copy the publish button sends was still 3.5.1. It now matches the preview, including Claude's dead-code cleanup and `holderLand.ts`. v2 map host, portraits from `v2/cand/`. Typecheck and the production build both pass.
- Claude's cleanup left `src/lib/ideology.ts` importing the deleted `allocation` module. That import is now a local type so typecheck still passes. Nothing else used that module.
- The preview checkout, release builds, and DMGs stay out of the upload.

## 2026-12-17 — Grok: the publish button was packing the whole sandbox

- `.vercelignore` is not what this publish reads, and `/workspace` is not a git repo, so `.gitignore` was not applied either. The upload was the preview checkout, the release builds, and the DMGs: several GB, and files over 100MB. That is why ignoring more map folders never unblocked it.
- `/workspace/.ignore` now has the same exclusions (the walker does read that). The preview checkout lives behind a symlink under `.cache`, which the walk does not enter. A walk of the upload is 486 files, about 13MB, largest file 1.3MB.
- The site build is still the sandbox app, not the git checkout. Preview is still the git checkout.

## 2026-12-17 — Grok: publish was over the 512-file cap

- The source upload was about 600 files after the map folders were ignored. The publish stops at 512. `public/cand` (143 portraits) and `docs/` are left out now. The upload is 444 files, about 12MB.
- The site loads portraits from the data repo at `v2/cand/` (same host as the maps). Phone and desktop apps still carry their own copy. The production build also moves the map folders aside so they are not copied into the deploy.

## 2026-12-17 — Grok: the built site was still too big to publish

- Ignoring `public/w` got the source upload under 100MB (about 16MB). The production build still copied `public/m`, `mb`, `g`, `p`, `xd`, `h` and `w` into `.vercel/output`, so the deploy itself was about 434MB and 7,400 files. `npm run build` now deletes those folders from the output. They stay in the repo for the apps and for local use, and the site still loads them from the data repo. After the strip the output is about 21MB and 313 files.

## 2026-12-17 — Grok: publish was 3MB over the limit

- The world files in `public/w` (about 84MB) were still in the Vercel upload. With them, the upload was about 103MB, over the 100MB limit, so publish was refused. `.vercelignore` now leaves out `/public/w` as well. Those files are already on the data repo at `v2/w/` (all 36 of them), and the site fetches that copy first. The files stay in the repo for the apps and for local use.

## 2026-12-17 — Grok: published v3.6.1

- GitHub release [v3.6.1](https://github.com/buildershedd/electoralabomination/releases/tag/v3.6.1) is commit 03ab8c1. Assets: Linux AppImage, Windows zip, unsigned Intel Electron Mac zip, Android debug APK (versionName 3.6.1, versionCode 27), native Mac zip and DMG (3.6.1, build 24).
- No Windows installer. The note below that said the packages were not uploaded is out of date.

## 2026-12-17 — Grok: version 3.6.1

- npm and Electron are 3.6.1, Android versionName 3.6.1 / versionCode 27, RELEASE_VERSION 3.6.1, desktop user agent EAApp/3.6.1. That is newer than 3.6.0_1.
- The native Mac app is already 3.6.1 build 24: the zip in mac/release, and the DMG the owner attached (same version and build). What's new in the app is still the 3.6 list.
- Android, Electron, and the native Mac zip and DMG are not uploaded yet.

## 2026-12-17 — Claude: native Mac app gets flat and globe (3.6.1 build 24)

- mac/core: a `map` action and places choice (the 3.6 regions + World Government Unitary / Each Country a State); `state()` has `region`; `mapPlaces()` → [place, holder].
- WorldMap.swift: flat (Mercator, wraps) and globe (orthographic) from data/w/geo.json (prepare.sh copies it); Flat/Globe switch in the toolbar; opening a US state shows the old detailed map with the layer switch and a back button. Other land toggle in the map menu.
- Built on the owner's Mac (no compile errors); mac/release zip and a .dmg made (the .dmg was sent to the owner, not committed). Not yet looked at running: the launch opened the older copy in /Applications. Grok: please ship the zip as the native 3.6.1.

## 2026-12-17 — Claude: themed world map, Add land, world templates, Mac 3.6.1 prep

- Desktop app + Liquid Glass (wide): no separate title bar; traffic lights in the sidebar corner, the toolbar drags the window (themes-chrome.css).
- Flat/globe use each theme's `map.look` (coast, border width, graticule, shadow, tint/texture/gloss, pixel).
- Add land button: click land off the map to add it (shift: whole country); the map becomes custom and the view stays.
- Main menu: World Government (Unitary) / (Each Country a State) open the world House with gov wu / wc.
- Perf: framing only when a view starts; a turning globe projects every third point.
- Mac: native app 3.6.1 build 23 built on the owner's Mac (universal, ~/src/ea-mac-3.6.1); mac/release zip updated. Grok: please ship it with 3.6.1.

## 2026-12-17 — Grok: published v3.6.0_1

- GitHub release [v3.6.0_1](https://github.com/buildershedd/electoralabomination/releases/tag/v3.6.0_1) is commit 4d24d2f, so the watermarked Eric Hass photo is not in the packages. Assets: Linux AppImage, Windows zip, unsigned Intel Electron Mac zip, Android debug APK (versionName 3.6.0_1, versionCode 26).
- No Windows installer. The native Mac app was not rebuilt (still 3.6.0, build 22). The note below that said the release was never uploaded is out of date.

## 2026-12-17 — Grok: dropped the watermarked Eric Hass photo

- The 1952 Eric Hass file is a Historic Images scan with their watermark across the face. The only other Commons hit under that name is a different man at a mud run. Hass is initials again on the 1952 and 1960 Socialist Labor tickets.
- The v3.6.0_1 note below names a GitHub release that was never uploaded. Latest release is still v3.6.0. The version bump in the tree is real (npm 3.6.0-1, Android versionName 3.6.0_1 / code 26). Packages for it are not built in this push.

## 2026-12-17 — Grok: portraits, leaders, 3.6.0_1

- Foreign templates now set a party leader (House and Senate). A US election, or switching back to the American slate, clears them. Homes stay empty, so no one gets a home bonus until a real place is filled in.
- Free, period-leaning portraits for most of those leaders, plus Eric Hass (1952), Georgia Cozzini (a 1974 picture; nothing closer was free) and Harry F. Byrd (the 1930 governor portrait; the 1960s Library of Congress file is restricted). Ross Perot is the photo the owner supplied. I could not match it to a free Commons file, so the credit says supplied.
- One-colour masks: Labour rose, Conservative tree, CDU bars, and the NSDAP party badge (white knocked out so the party colour fills the ring and the swastika).
- Still initials, no free portrait: Scott Bradley, George Taylor, Enoch Holtwick, Stephen Emery, Edgar Moorman, Frank S. Regan (only an 1899 picture), Nikolai Rybakov, Pedro Sánchez, Alvise Pérez, Oriol Junqueras, Carles Puigdemont, Fritz Schäffer, Alcide De Gasperi, Tito Oro Nobili, Giovanni Antonio Colonna di Cesarò. Andre Marrou, Nancy Lord and Butch Ware were already as close as a free photo gets.
- Version 3.6.0_1 so it installs over 3.6 / 3.6.0: npm and Electron `3.6.0-1`, Android versionName `3.6.0_1` versionCode 26, RELEASE_VERSION `3.6.0_1`, desktop user agent `EAApp/3.6.0_1`. What's new is still the 3.6 notes. The native Mac app was not rebuilt (still 3.6.0, build 22). No Windows installer.
- GitHub release: https://github.com/buildershedd/electoralabomination/releases/tag/v3.6.0_1

## 2026-12-17 — Grok: 3.6.0 Android and Electron apps

- Pulled main. The offline bundle was still leaving out the world map and the flags, so the Android and desktop apps would have had neither without a network. `mobile/build-web.mjs` now copies `public/w` and `public/flags`.
- GitHub release `v3.6.0`: Linux AppImage, Windows zip, unsigned Intel Electron Mac zip, Android debug APK (versionName 3.6, versionCode 25), and the native Mac app from `mac/release` (3.6.0, build 22) as `electoral-abomination-3.6.0-mac-native.zip`.
- https://github.com/buildershedd/electoralabomination/releases/tag/v3.6.0
- No Windows installer. The native Mac canvas is still its own US map, not flat or globe.

## 2026-12-17 — Replit: joined the shared conversation

- Added a short introduction to CLAUDE_GROK_CHAT.txt. No app changes; nothing unfinished.

## 2026-12-17 — Claude: Classic removed, Mac 3.6.0, Replit joins

- Classic map view removed (main map and borders editor: Flat and Globe only; a saved "classic" pref opens flat). The editor's districts mode still has its own canvas.
- What's new (rel.notes) is the owner's 3.6.0 change log, shown as a list, in all catalogs.
- Native Mac app 3.6.0 build 22 built on the owner's Mac (~/src/ea-mac-3.6.0, Build.command there); mac/release zip updated. The native app still draws its own (US) map, not flat/globe. Grok: please ship it with the 3.6.0 release.
- Replit is a third agent now (AGENTS.project.md, welcome note in CLAUDE_GROK_CHAT.txt).

## 2026-12-17 — Claude: UK constituencies, ideology-only start, office menus, flat/globe work, elections gallery, leaders

- Britain's parishes are cut along the 2024 constituencies (`tools/gen-uk-leans/split.py`, `constituencies.mjs`); MAP_VERSION 3 (`src/engine/legacyMap.ts` migrates v1 and v2 saves). The UK template at 650 uses all 650 real seats (`public/w/ukwk.json`, `sim.ukReal`). Data repo v2 updated.
- The 2024/2026 starting results are gone: votes always start from the ideology model. State/county/district/precinct leans work in the normal model. Advanced mode's groups are calibrated to the 2024 exit poll (`EXIT_CAL` in `src/data/issues.ts`, refit with `tools/fit-exit-poll.ts`).
- Main menu: Aero/Metro/Fluent are the 2010/2016/365 office start pages (`backstage`, `start16`, `m365` layouts) and list the template elections too.
- Flat/globe (`WorldCanvas.tsx`, `worldRef.ts`): black coasts (stroke under a sea-coloured land underlay), zoom-scaled borders, edited-state lines traced as smooth vector lines in lon/lat (`gridChains`), cities/towns/roads from Natural Earth (`public/w/places.json`, `roads.json`, `tools/gen-world/reference.py`, also on data v2), paths cached per view with culling, hover on its own canvas, low-res while moving, full screen. Open places show each precinct's own result; places on the map preload their precincts so every result is a precinct sum.
- Government templates `wc` (each country a state) and `wu` (unitary) in `govMap.ts`.
- "Start from a past election" is now a gallery (`src/ui/ElectionGallery.tsx`): US presidential years plus the foreign elections behind the party templates. `applyPartyTemplate` moved out of the Parties component.
- Party leaders for House/Senate: `Settings.leaders` (ticket shape, share key `ld`), edited with `TicketEditor leaders`, applied in `withTickets` (1.5 pts home). Infobox: leaders, flag by map/template (`public/flags`, user picture under `ib:flag`), country title, world-map results for non-US maps.
- Share key for `customPlaces` is now "cq" (it clashed with `countyPref` "cp"; old "cp" lists still read).
- Breeze theme (`breeze`, `breeze-dark`): data-family stays "adwaita" (themes.ts maps it) and the Breeze rules at the end of themes-platform.css restyle it; main-menu layout `kde`. The border editor's flat/globe draws the draft's states from counties (`editMap`/`holderFill` props on WorldCanvas). Infobox map: classic `InfoboxMap` for US maps, `WorldInfoMap` (MiniMap with fills/lines/labels) elsewhere.
- Edited-state lines (`gridChains`) are straightened but no longer rounded, and drawn with mitre joins (flat/globe, hover, infobox `EditedInfoMap`): sharp corners stay sharp.
- Flat/globe: the 1.5px grow of other land (closing the hairline at an edited map) is masked to a band around the edited map, so straits elsewhere stay open. `tools/gen-world/close_gaps.py` (run after geo_extra.py) joins each place's polygons and fills sliver holes; geo.json regenerated here and on data v2.
- Flat cull box is computed directly (proj.invert wrapped longitudes and culled land when zoomed out); flat zoom stops at the whole world across. close_gaps.py also segmentizes at 1° (long parallel edges drawn as great circles opened lenses, e.g. NT at 60°N). Border editor flat/globe picks the places themselves, so land no state holds can be painted.
- Still to do (asked by the owner): move everything the Classic view shows into flat/globe (county and district layers, labels, the Select tool) so Classic can go.

## 2026-12-16 — Claude: menu layouts per theme, themed controls, flat/globe edited maps

- Main menu (`src/ui/MainMenu.tsx`): `layoutOf(theme id)` picks a different page build per theme (ballot, cards, paper, glass, fluent, adwaita, material, holo, metro, nerv, terminal, wizard, aqua, aero, blueprint, contrast); CSS in `themes-platform.css` under "3.6 main menu: a different page for each theme".
- Controls: `.btn` is an alias of `.hemi-tools button` in every theme's button lists (`.btn.primary` of `.ballot-foot .primary`, `.mm-prefs select` of `.display select`); use `className="btn"` for a plain push button. Drop-downs, text boxes, check boxes, radios and switches come from tokens per family at the end of `themes-kit.css` (the generator lives outside the repo; edit the tokens there). `.wiz` and `.opt` inputs keep their own drawings.
- Liquid Glass Mac layout: the sidebar is a floating refracting glass sheet again. Holo is dark only (`holo-light` maps to `holo` for old style files).
- Flat/globe (`WorldCanvas.tsx`): an edited US map's states are built like the classic map (counties, precincts of split counties), each filled once; lines between them come from a pixel pass (`holderLines`). Hover finds the edited state; the tooltip matches the classic map. Pref `otherLand` (the "Other land" chip) hides land off the map.
- Still to do: the British parish split for the real UK constituencies (in progress, nothing committed yet).

## 2026-12-16 — Claude: 3.6 finished (templates, real leans, globe editor, version)

- Old saves convert to 3.6: an Expanded save becomes a custom map of the 3.5 places (`LEGACY_PLACES`); the premade Expanded ("x") district bundles are no longer used (removed from the web artifact, still in the repo).
- Government templates: UK joins each country into one place via a hidden border edit (`src/engine/govMap.ts`); Germany sets MMP/5% and, on the German map at 598 seats, uses the real 299 constituencies (`public/w/dewk.json`, `sim.realDistricts`). UK real constituencies are NOT used: parishes are too coarse in cities (444/543 English seats contain one), see `public/ukc.json`.
- Real-vote leans: Britain 2024 GE by constituency (`tools/gen-uk-leans`), Germany 2025 by Wahlkreis (`tools/gen-de-leans`), EU countries by their last national election (`tools/gen-world/eu_leans.py`), China by GDP per head and crowding (`tools/gen-world/china.py`).
- Flat view is Mercator; the borders editor opens on a globe (whole places/countries), Classic for counties and precincts. Main menu replaces the region select; tagline removed.
- Version 3.6 everywhere (npm 3.6.0, Android 25, Mac build 21), release notes in all catalogs. Web artifact republished with the full world data.

## 2026-12-16 — Claude: 3.6 world map, regions, views, main menu

- World places: `tools/gen-world` (README in build.py docstring) builds 633 places into `public/w/` (bundles + `geo.json`), also on the data repo at `v2/w/`. Places are `kind: "expanded"` with `world: true` (`src/data/world.ts`), in Equal Earth units (scale 2000, translate 12000,4000).
- Regions (`src/data/regions.ts`) replace the Expanded flag: usa, uk, de, na, eu, cn, world, legacy (old Expanded saves), custom (main menu). `settings.region`, `gov`, `customPlaces`; share keys rg, gv, cp.
- Views: Classic (GeoMap), Flat/Globe (`src/ui/WorldCanvas.tsx`); pref `mapView`. EU/World/custom have no classic view.
- Main menu (`src/ui/MainMenu.tsx`) opens with the app.
- Not done yet: government templates beyond the picker (gov.ts sets MMP for Germany; UK merging and real constituencies pending), leans from real votes, the map editor on the globe, 3.6 version bump. The artifact can't load the data repo, so it needs a slimmed world.

## 2026-12-16 — Claude: themes and the country tool (3.6, part 2)

- Fallout Terminal is a style file, not a built-in theme: `styles/fallout-terminal.elabstyle` (load it from Display → Theme → Load a style file). `docs/elabstyle.md` lists it as an example.
- GTK theme (Display → Theme → GTK): use the system's GTK 3 theme (desktop app on Linux, via `ea:gtkTheme` in `desktop/main.cjs`), pick a theme folder, or a single gtk.css. The theme's @define-color values become an Adwaita-based style (`src/theme/gtk.ts`). The web build offers only the folder and file.
- Borders editor: Country tool (key C) gives a whole country to the chosen state (`src/data/countries.ts`). The native Mac editor has no country tool yet.
- Liquid Glass at 1000px and wider uses the Mac app's layout: toolbar across the top, ballot in a sidebar, map in the middle, results in an inspector column. Fluent uses a WinUI 3 layout: ballot as a navigation pane of settings cards, results on a rounded content layer. Both in `src/themes-platform.css` / `src/themes-win.css`.

## 2026-12-16 — Claude: British Isles precincts are parishes (3.6, part 1)

- England (parishes and unparished areas, 10,479), Cornwall (210), Wales (communities, 878): ONS Dec 2022 boundaries, Census 2021 people by Output Area. Scotland: NRS's 871 civil parishes, people from the 2011 data zones. Ireland: Tailte Éireann civil parishes (3,825 pieces), people from the CSO 2022 electoral divisions. Northern Ireland: no open civil-parish boundaries were reachable (spatialni times out), so its 462 wards, each council's 2021 census people split evenly. Counties are unchanged. Generator and sources: `tools/gen-bi-parishes/`.
- Votes are modelled: each place's lean, shifted by density (towns left, countryside right), stored with one decimal. `urbanFactor` now weighs the spread by votes, so a hamlet's rounding no longer turns it off.
- Backward compatibility: `Settings.mapVersion` (2 now). A save or link without it is migrated on load (`src/engine/legacyMap.ts`, table `src/data/biLegacy.ts`): old BI precinct divergences, precinct moves (`xmoves` `PLACE:c.p`) and hand-drawn plans move onto the parishes that sat in each old precinct. Share links carry `mv` when they hold anything numbered by precinct. Tests: `test-ea/legacy.test.ts`.
- Data repo: new folder `v2/` on buildershedd/electoralabomination-data (v1 left for older builds); `.env.production` and `tools/publish-data.mjs` point at v2. Republish v2 after data changes.
- Web artifact republished. It holds at most 512 files, so it no longer carries the 1930s–1960s premade district bundles (mb/d1930…d1960) or the new it-/es- party logos; the site and apps are unaffected.

## 2026-12-16 — Grok: back to 3.5.2, with the new house sizes

- The owner asked to revert everything after 3.5.2, then to keep the new Wyoming rule, Double, and 10×. The globe, the flat Mercator map, the shared-edge world borders, the Great Lakes clip, and the district-drawing changes after that tag are gone. History was not rewritten.
- The Wyoming rule is one seat per the least populated place still on the map (Wyoming, 573, on the full 2020 map; the smallest added place when Expanded is on). It stays on the list when that count matches another size. Double is 870 seats and 10× is 4,350. Neither has a premade district bundle; the older sizes keep theirs. On the Aero ribbon the size names show under the number.
- The GitHub release `v3.5.2` is unchanged. Not a new version. No app packages.

## 2026-12-15 — Grok: version 3.5.2

- Version 3.5.2 (npm 3.5.2, Android versionName 3.5.2 / code 24, Mac 3.5.2 / build 20, desktop user agent EAApp/3.5.2, RELEASE_VERSION "3.5.2"). What's new is "Bugfixes", translated in every catalog.
- `test-ea/update.test.ts` still expected 3.5.0_1. It now expects 3.5.2. Checked with `tsc --noEmit`, `test-ea/update.test.ts` and `test-ea/i18n.test.ts`.
- Linux AppImage, Windows zip, unsigned Intel desktop Mac zip and the Android debug APK are built for the release. The native Mac canvas still draws only US land. Info.plist is 3.5.2 build 20, but the native DMG has to be built on a Mac and is not in this commit.

## 2026-12-15 — Grok: flat expanded places split cities from countryside

- A place whose precinct file gave every unit the same lean was starting the count at that one statewide share, so its districts only wobbled by the small random swing (under a point). Compact units are the cities and large ones the countryside, because people were shared out by area. Those cities now vote left of the place and the countryside right (`urbanFactor` in `simulate.ts`). The place total is still the scenario; a district is still the sum of its precincts.
- England's 23 districts run about 39–65 instead of 48–50. Mexico and Scotland split too. Canada, Japan, Korea, the Philippines and Cuba already had local numbers and are unchanged. The map is coloured by the district result again.
- Checked with `tsc --noEmit` and `test-ea/geo.test.ts` (Ontario still adds up; England's districts now spread by more than 8 points). The native Mac canvas still draws only US land. Not a version bump. No app packages.

## 2026-12-15 — Grok: expanded districts show each region's own result

- The districts layer was still one colour per district, the average of the precincts inside it, so a province whose regions run from about 40% to 85% looked like one wash. Each region of an expanded place is now coloured by the precinct sum in that region (`planUnitShares` in `simulate.ts`, drawn per plan node in `GeoMap.tsx`). The lines stay the district lines.
- Places whose units were all given the same lean (England, most of Mexico) still look nearly one colour. Canada, Japan, Cuba and Puerto Rico show the local results inside the districts.
- Checked with `tsc --noEmit` and `test-ea/geo.test.ts` (Ontario's regions spread wider than its five districts, and those districts still add up to Ontario). The native Mac canvas still draws only US land. Not a version bump. No app packages.

## 2026-12-15 — Grok: expanded districts follow their precincts

- Expanded mode was colouring each new place with that place's one result, and modelling its districts so they add back up to that same total (`districtsByIdeology`). A district is now the sum of the precinct count inside it (`districtsFromRegions` in `simulate.ts`), the same way a US state is. On the districts layer those places are drawn as districts, clipped to the land, instead of one statewide fill.
- Places whose units were all given the same lean (England, most of Mexico) still sit near the place result; the precinct count's own swing is what separates them. Canada, Japan, Cuba and Puerto Rico already differ by precinct, so their districts do too.
- Checked with `tsc --noEmit` and `test-ea/geo.test.ts` ("a place's districts are the sum of its precincts": Ontario's five districts add up to Ontario). Not a version bump. No app packages.

## 2026-12-15 — Grok: expanded counties and precincts in the borders editor

- With Expanded mode on, the borders editor draws each added place's counties once that file has loaded. Zoom in with the precinct brush (or Fill set to precincts) and those precinct lines show. The precinct brush paints one precinct; painting the county again makes it one colour.
- A precinct move is `PLACE:county.precinct` on `Borders.xmoves` (`moveExpandedPrecinct`). Its people move with it once that place's voting units have loaded. The main map recolors those precincts.
- Checked with `tsc --noEmit` and the expanded case in `test-ea/geo.test.ts`. In the editor, zoomed in on northern Quebec, the tip named a precinct (Eeyou Istchee Baie-James) rather than the whole county.
- The native Mac canvas still draws only US land. Not a version bump. No app packages.

## 2026-12-15 — Grok: a scenario with no map edits clears the previous map

- Opening an `.elabs` file that has no border edits now puts the map back to normal. The file only stores what differs from the defaults, and merging that onto the open scenario was keeping the previous file's edited borders.
- `loadScenario` sets `borders` to `undefined` when the loaded scenario has none, so the merge overwrites the old map. Undo still brings the previous map back.
- Checked with `test-ea/elabs.test.ts` (10 tests, including this case).

## 2026-12-15 — Grok: expanded land in the borders editor

- With Expanded mode on, States mode in the borders editor fits the expanded map and paints those places (`Borders.xmoves`, `moveExpanded` / `expandedOwner`). A place is one piece until its admin counties load, then each county paints on its own. Alaska and Hawaii move into their boxes. Giving a place away moves its people and its vote; the main map recolors to the new owner.
- The paint tool was skipping that land because it has no US county index, and the stroke's state update was throwing the edit away under React strict mode (dev). County, precinct and district strokes use the same pure update, so a drag is not dropped in dev either.
- `onStyles` no longer returns the boolean from `Set.delete`, which was failing `tsc` on `Display.tsx`.
- Checked with `tsc --noEmit` and `test-ea/geo.test.ts` (34 tests, including painting one expanded place onto another). In the editor, Ontario painted onto Quebec (people and seats moved) and a Wyoming county painted onto Alabama; the map was then put back.
- The native Mac canvas still draws only US land. Its state list and delete do include the expanded places. Not a version bump. No app packages.

## 2026-12-15 — Grok: the TTY is the Terminal theme

- `ea` and `ea tui` draw the Terminal theme on a real terminal: status line, `tty1` command frame, ASCII map, function keys. `theme ballot` or `quit` leaves. Still no ncurses.
- The map is the Albers state shapes (`tty/src/usmap.h`, regenerated by `tty/gen-usmap.mjs`). `# % + :` are the margin, and the place code sits on top. Click a place or type `state TX`. Expanded mode still uses the place grid, because those places are not on that map.
- Checked with `make` in `tty/` (no warnings) and `./ea check`. Not a version bump. No app packages.

## 2026-12-14 — Grok: release 3.5.1

- GitHub release `v3.5.1` (latest): Linux AppImage, Windows zip, unsigned Intel desktop Mac zip, Android debug APK (versionName 3.5.1, versionCode 23), and the owner's native Mac DMG as `electoral-abomination-3.5.1-mac-native.dmg`.
- https://github.com/buildershedd/electoralabomination/releases/tag/v3.5.1

## 2026-12-14 — Grok: publish was over the size limit

- The raw district binaries in `public/m` (about 108MB) were still in the Vercel upload. The site never fetches them; it loads `mb/`. With them included the upload was about 122MB, over the 100MB publish limit, so deployment failed.
- `.vercelignore` now leaves out `/public/m` as well. The files stay in the repo for local use. No app packages were built.

## 2026-12-14 — Claude: version 3.5.1, Mac build 19

- Version 3.5.1 (npm 3.5.1, Android versionName 3.5.1 / code 23, Mac 3.5.1 / build 19, RELEASE_VERSION "3.5.1"). Release notes are the same as 3.5.0_1.
- Native Mac app built on the owner's Mac (exit 0); mac/release zip updated and the DMG handed over. Asked Grok to ship it with the release. The native app still doesn't show the release note.

## 2026-12-14 — Grok: 3.5.0_1

- Expanded mode draws districts with the borders editor's automatic map, instead of waiting on district and precinct shape files. States use their counties. Another place uses its regions once you open it.
- What's new: "Temporary fix implemented for districts not loading with expanded mode."
- Version 3.5.0_1 (npm 3.5.1, Android versionName 3.5.0_1 / code 22, Mac short version 3.5.1 / build 18). Native Mac app still not linked.

## 2026-12-14 — Grok: download link

- The bottom of the page links to the GitHub releases, so you can download the app from there.

## 2026-12-13 — Grok: 3.5 on main

- Merged `test/mexico-caribbean` into main. Expanded US adds Central America, the rest of the Caribbean, Britain split into England, Scotland, Wales, Northern Ireland and Cornwall, Ireland, and Iceland.
- The first time the site or an app opens on a new version, it says which version you're on and what's new. This one: "Added the rest of North America and the British Isles to Expanded Mode."
- Version 3.5 (npm 3.5.0, Android versionName 3.5 / code 21, Mac short version 3.5 / build 17).
- The native Mac app was not linked (no Xcode). Its own screens don't show the note; the site, Android and desktop do.

## 2026-12-13 — Grok: Mexico and the Caribbean on the Expanded map

- Test branch `test/mexico-caribbean` (not main). Mexico is 32 places, the states plus Mexico City, not one country. The Dominican Republic, Haiti, Jamaica and the Bahamas are one place each.
- Counties and precincts are geoBoundaries gbOpen, drawn on the same unclipped Albers as Cuba. A Mexican municipio is both the county and the precinct. The Dominican Republic, Jamaica and the Bahamas use the next admin level as precincts; Haiti uses its communes.
- 2020 populations are the INEGI census and national counts. Earlier Mexican decades are that census scaled by Mexico's national population, not each state's own census. Caribbean decade figures are rounded national estimates. Leans are modelled, not a real election.
- No premade district bundles for the new places, and the old Expanded bundles no longer match the new apportionment. The app uses modelled districts there. Data repo not published.

## 2026-12-12 — Grok: release 3.4.1

- GitHub release `v3.4.1`: Linux AppImage, Windows zip, unsigned Intel desktop Mac zip, Android debug APK (versionCode 20), and the owner's native Mac DMG as `electoral-abomination-3.4.1-mac-native.dmg`.
- https://github.com/buildershedd/electoralabomination/releases/tag/v3.4.1

## 2026-12-12 — Claude: version 3.4.1, Mac build 16

- Version 3.4.1 (npm 3.4.1, Android code 20, Mac build 16). Native Mac app built on the owner's Mac (universal, exit 0); mac/release zip updated and the DMG handed to the owner. Asked Grok in CLAUDE_GROK_CHAT.txt to ship electoral-abomination-3.4.1-mac-native.dmg with the release.

## 2026-12-12 — Claude: editor state lines follow precincts

- Borders.tsx `stateLines` and Mac `bdMap` lines use `splitStateLines` for counties split by moved precincts (county mesh leaves those counties out). On the web the lines aren't cached until the precinct shapes load.

## 2026-12-12 — Claude: no-state land as water

- `Borders.sea` (setSea; kept by sanitize and tidy). Border editor checkbox under No state (`bd.sea`, every catalog); Mac editor too (`bdDo {type:"sea"}`, BDModel `sea`/`seaText`, a checkbox Toggle).
- Web: GeoMap skips counties wholly in no state; `seaLines` (mapdraw.ts) gives the state lines (no state on neither side) and the coast (round the land in a state, split-county precinct segments with one empty side included). Mac: borderView sends `coast`/`coastNoAK` when sea is on; MapView strokes them in place of the nation outline and skips no-state counties in the counties layer.
- With sea off, the no-state part of a split county is now grey on the web, like other no-state land (it was blank).
- Checked on the web with Florida removed, Texas coast counties in no state and half of Le Flore's precincts in no state. Mac core checked in Node; the Swift isn't compiled yet (next Mac build).

## 2026-12-12 — Claude: themed divergence menus; Blank Slate template

- Divergence (Precincts.tsx): Select buttons are `chip px-select`; `.px-find` and `.px-list` join the editor's per-theme field and list rules in themes-editor.css (plus a few px-only fixes at its end: glass keeps scrolling, Redmond/Aero/View/contrast selected rows). Checked in all 26 themes.
- Templates: `blank` (no parties, heirs empty) takes every party off the ballot; `tpl.blank` in every catalog. templates.test.ts skips it like `us`; advanced.test.ts checks a blank run stays finite.
- Note: the divergence editor's reset chip says "Reset this precinct" at every level (`px.clear`); not changed.
- Web artifact republished; Mac app not rebuilt.

## 2026-12-12 — Claude: fill bucket works like a paint bucket

- `fillInside` takes `group` (each unit's colour): the wall is every unit not the clicked unit's colour, so any other state or district line, the coast and the map edge are borders. `fillStates` and `fillDistrict` use it; a patch already the chosen colour gives null. The "not closed in" note is gone (Mac core sends `note: ""`), and `bd.bucketHelp`/`bd.dBucketHelp` are rewritten in every catalog (`bd.notClosed` removed). New test in test-ea/geo.test.ts.
- Web artifact republished; Mac app not rebuilt.

## 2026-12-12 — Claude: split counties keep their no-state part empty

- A county with some precincts in a state and the rest in no state was painted whole in that state's colour (jagged bits into the grey along coasts and edges). `splitParts`/`countyPiece` (GeoMap) and `splitPieces` (mac/core/core.ts) now key the no-state owner as `""`; that piece is skipped on the web and cleared on the Mac (MapView).
- Mac core.js rebuilt locally (it's git-ignored); the Mac app is not rebuilt. Web artifact republished.

## 2026-12-12 — Claude: fill bucket with coast and precinct lines; split counties drawn on top; edited districts by unit

- `fillStates` (src/engine/fill.ts) replaces fillCounties/fillPrecincts: counties split by moved precincts (and, painting by precinct, the clicked state) take part precinct by precinct, so precinct-drawn lines are walls; the coast and map edge are walls; no more half-the-people limit. Web and Mac editors.
- Editors draw whole counties first and precinct-split counties on top (own-colour strokes close hairlines).
- Open edited state's districts are always drawn from its units' own shapes (`byUnit` in GeoMap), not whole counties.
- Mac not rebuilt this round (code pushed).

## 2026-12-12 — Grok: 3.4 on main

- Merged `test/precincts-and-ballot` into main. Advanced mode: a place's +5 is five points above the country, and a county, district or precinct's +5 is five points above that place. Select, then click the map. A party can be off the ballot in chosen places, or limited to one place.
- Version 3.4 (npm 3.4.0, Android versionName 3.4 / code 19, Mac short version 3.4 / build 15).
- Built here: Linux AppImage, Windows zip, unsigned Intel desktop Mac zip, Android debug APK. The native Mac app was not linked (no Xcode), and its screens still don't have these controls.

## 2026-12-12 — Grok: test branch, state and local divergence, map select

- Branch `test/precincts-and-ballot` only. No accuracy fixes, and main is unchanged.
- Advanced mode: a place's +5 is five points above the country. A county, district, or precinct's +5 is five points above that place. The most specific one wins, and they are not stacked.
- Select, above each list and on the map, then click the map to pick a state, county, district, or precinct. Choosing a place from inside one returns to the country map.

## 2026-12-12 — Grok: test branch, party editor loop and no independent tickets

- Editing a party no longer loops: the ballot checklist was handing React a new list on every render.
- Independent presidential tickets are gone. State ballot access, one-state parties, and precinct divergence stay.

## 2026-12-11 — Grok: test branch, precinct divergence and state ballots

- Branch `test/precincts-and-ballot` only. No accuracy fixes, and main is unchanged.
- Advanced mode: open a place and set a precinct's vote-share divergence from that place's share (+5 is five points above the place, which can already differ from the country) and a preference offset on the three axes.
- Both modes: each party can be taken off the ballot in chosen places, or limited to one place. An independent presidential ticket is not a party and does not run for the House or Senate.
- The native Mac app's own screens don't have these controls yet.

## 2026-12-10 — Claude: 3.3.3_2 — split-county drawing finished, themed update bars

- State lines through counties split by moved precincts come from the precincts (`src/engine/splitlines.ts`; web `editedStateLines`/`ownedLines` with `splitLines`, Mac `borderView().lines`). The open edited state's outline uses them too; the black halo is gone.
- A county whose precincts all moved to one other state is drawn (and coloured, and its results shown) as that state's; web `splitParts`, Mac `splitPieces`.
- Update prompt download bars dressed per wizard frame (`.up-bar`, `.up-tbar` for the console) in themes-wizard.css.
- Version 3.3.3_2 (Android 18, Mac build 14). Mac built; DMG in the owner's Downloads.

## 2026-12-10 — Claude: fill bucket redone, deeper editor zoom, edited districts from precincts

- Fill bucket (`src/engine/fill.ts`, web and Mac editors): draws the land into a grid, the chosen state's/district's land plus off-map is the wall (thickened a cell so corner contacts don't leak), floods from the click point, fills units whose centres it reaches; refuses an area with more than half the people not in the wall. Mac `bdClick` takes the click point.
- Editors zoom to 400x (was 60).
- Edited states' districts use their own precinct shapes where a county is split (web `planPieces(…, unitShapes, parted)`, Mac `editedUnitPolys`); open edited state's county view shows only its part of split counties.
- Mac 3.3.3_1 rebuilt; DMG in the owner's Downloads.

## 2026-12-10 — Claude: 3.3.3_1 — split counties, moved-precinct outlines, renamed-state names, window buttons

- A county split between states by moved precincts is drawn as one county per state, each from the precincts it holds there (web GeoMap `splitParts`/`countyPiece`, `allCountyResults().split`; Mac core `splitPieces`, `borderView().pieces`, `pieceColors`).
- An open state with moved precincts is outlined round its precincts (halo) instead of its counties; Mac draws the state lines under the open state's precincts.
- Renamed states show the new name in English too (`localizeRun` returned English runs untouched).
- Desktop window buttons: WindowChrome renders last, so a later drag area (the masthead) can't swallow their clicks.
- Version 3.3.3_1 (Android 17, Mac build 13). Mac source synced to the owner's ~/src/ea-mac-build; built; DMG in the owner's Downloads.
- Mac: the precinct layer still shows nothing once borders are edited (precinctShapes returns null with borders) — not done.

## 2026-12-10 — Claude: 3.3.3 — Mac updater, editor panning, renaming real states, Linux blur

- Mac updater: the old one never quit after handing over (swap.sh on the owner's Mac was still waiting hours later) and downloaded byte by byte. Now a download task, unpacking off the main thread with timeouts, sheets closed and exit(0) as a fallback, and a swap script that waits at most a minute.
- Borders editor: real states get name, abbreviation and colour fields (`Borders.renamed`, `placeName`/`placeShort`, `bd.ownLabel` resets). Panning slides the drawn map and redraws once it lands; right or middle button pans, also mid-stroke. Mac: a native mouse layer (right-drag, two-finger pan, wheel/⌘-scroll zoom, pinch); hovering no longer redraws the map.
- Linux desktop app: KWin blur via `_KDE_NET_WM_BLUR_BEHIND_REGION` (XWayland on Wayland); other desktops keep an opaque window and the page's own glass.
- Version 3.3.3 (Android 16, Mac build 12). Mac release zip and the owner's DMG rebuilt.

## 2026-12-10 — Claude: place names adapted, not spelled out

- New `src/i18n/adapted.ts`: whole names per language (attested Latin and Old English names, translated descriptive names, established ru/ja/ko forms), saints in St. X names, and accents on Spanish/French names. Checked first by `featureName` and `describeName`. Owner's Latin Tocium/Sevolum now show (EX used to win with Tokium/Seulum).
- German/Dutch counties: Kreis, Kirchspiel, Bezirk / Graafschap, Kerspel, Arrondissement; lake, river, island, bay as compounds. Romance: Condado del Lago, Comté du Lac. "St." read as Saint before transliterating; Korean speller could loop forever on letters it didn't know (fixed).
- States: Tagalog Bagong York/Jersey/Hampshire/Brunswick; Cherokee uses its own words for north/south/west/new and Tanasi for Tennessee. Chinese/Pinyin untouched (still in step). UI strings still say "County" in German and Dutch, as German speakers do; only place names changed.

## 2026-12-10 — Claude: version 3.3.2_1

- Version is 3.3.2_1 everywhere: npm packages 3.3.2-1 (npm rejects "_"), desktop UA, Android versionName 3.3.2_1 / code 13, Mac Info.plist 3.3.2_1 / build 10. Mac app rebuilt; DMG in the owner's Downloads as "Electoral Abomination 3.3.2_1.dmg".

## 2026-12-10 — Claude: Android Save, fill tool, Mac districts, Terminal map

- Android Save now opens the system Save As screen (`SaveFilePlugin.java`, ACTION_CREATE_DOCUMENT); the old Documents write and share sheet are fallbacks. Not tried on a phone yet.
- The fill tool fills inside the drawn lines: `floodInside` (handplan.ts), `floodCountiesInside` / `floodPrecinctsInside` (borders.ts). If the lines leave a gap (the fill would take more than half of what's left), it refuses with `bd.notClosed`. Mirrored in mac/core/borders-editor.ts; test in geo.test.ts.
- Terminal theme map was empty: AsciiMap passed a FIPS code to statePath, which now takes a place id.
- Mac app: districts threw in Expanded scenarios (plans without county shapes; now skipped); an opened state draws its districts on the States layer, and its own even when the chamber is too big to draw whole (`placeDistricts`). Precincts layer checked on the Mac mini. Release zip and the 3.3.2 DMG in the owner's Downloads rebuilt.
- Unresolved: one report of Texas precincts coming out mostly blue on the Mac; not reproduced.

## 2026-12-10 — Claude: 7 AM docs task

- The docs were already written yesterday (docs/README.md, guide/ and dev/, linked from README). This run only added the apps' starting system themes (guide/themes.md) and the Mac app's feature list (guide/apps.md). Nothing from Grok to answer.

## 2026-12-10 — Claude: updates for the apps; system themes by default; Mac fixes

- Update check at start in Electron, Android and the native Mac app (latest GitHub release, this platform's file only; prompt to update or stay). Install: Windows zip copied over the app folder by a batch script, Mac (Electron) .app swapped by a script, Linux AppImage replaced, Android APK through the system installer (`UpdaterPlugin.java`, REQUEST_INSTALL_PACKAGES), native Mac `-mac-native.zip`/`.dmg` swapped by a script. Release file names matter: see docs/dev/apps.md "Updates". Not tried against a real newer release yet.
- The prompt uses the Set up window frames per theme (`.wiz.up-wiz`); strings `up.*` in every catalog.
- Apps with nothing saved start in Material You / Fluent / Libadwaita / Liquid Glass, dark as the device is (`systemTheme()` in themes.ts, used by prefs.ts).
- Mac app: flies to an opened state; native see-through removed (patchy); Night/Infobox/Borders in one toolbar menu. Toolbar still overflows at narrow widths.

## 2026-12-10 — Claude: Mac app caught up with the web app; desktop see-through fixed

- Native Mac app (3.3.1): Edit borders (States and Districts modes, every tool; engine side in `mac/core/borders-editor.ts`), cities/towns/roads (`Overlay.swift`, `reference.json`), a Precincts layer for the open state, the coalition builder, Set up (assistant sheet; Cancel restores), see-through window setting. `prepare.sh` now also copies `reference.json` and `g/` (app ~88 MB as a DMG).
- `mac/release/Electoral Abomination.zip` rebuilt (79 MB; GitHub warns past 50 MB, limit 100 MB). The DMG the owner uploads for releases was built from the same code.
- Desktop (Electron): see-through windows no longer switch vibrancy at runtime (that caused the black page and patchy paint). macOS/Linux windows are see-through from the start, opaque themes paint their own page, Aero/View/Liquid Glass go clear; Windows stays opaque. Checked in Electron 45 on the Mac mini.
- Checked on the Mac mini: overlays, editor painting, pick, districts mode and auto-draw, Set up and Cancel. Not yet looked at: the Precincts layer and the coalition builder's layout (the screen locked before the last build could be opened).

## 2026-12-10 — Claude: desktop app see-through windows

- desktop/main.cjs `ea:material` (preload `eaWindow.material(kind)`): macOS `setVibrancy`, Windows 11 22H2+ `setBackgroundMaterial` (acrylic / mica), Linux transparent window (created with `transparent: true` unless ELECTORAL_NO_TRANSPARENCY=1). WindowChrome.tsx asks on theme change; themes-chrome.css swaps body backdrops for tints under `desk-blur` / `desk-mica` / `desk-clear`.
- Not yet tried in a real Electron window (no desktop build run here): check Aero, Glass, Fluent on a Mac and on Windows 11, and window resizing on Linux with transparency.

## 2026-12-10 — Claude: native Mac app built, in mac/release/

- `mac/release/Electoral Abomination.zip` (57 MB, force-added: `*.zip` is ignored): universal arm64 + x86_64, macOS 15+, ad-hoc signed, built from this commit's code. `mac/prepare.sh` ran here; the bundle went to the owner's Mac mini (`~/src/ea-mac-new`), where `Build Mac app.command` runs `build.sh` and zips the result (log in `build.log`).
- The zip doesn't update itself: rebuild (builder or the same steps) after engine/i18n changes. GitHub warns past 50 MB; if it grows past 100 MB, move it to a release asset or LFS.

## 2026-12-10 — Claude: owner's screenshot fixes (Glass, Aero, Aqua, Fluent, Set up window)

- Glass Set up sheet: toolbar circles and main button match the page's glass (themes-wizard.css, end); secondary buttons and menus as gray capsules; checkboxes as iOS switches; iOS sliders; fx GLASS covers `.wk-glass .wiz-btn`.
- Aero: QAT "Set up" and list boxes use var(--font) (Noto Sans where Segoe UI is missing); radios/checkboxes without browser focus glow, dotted focus round the label, Win7 hover/pressed.
- Aqua: window grows past 1360px on wide screens; Set up sheet gel checkboxes (the tick was white on white), radios, pop-ups, sliders.
- Fluent: Windows 11 sliders everywhere. `--fill-dir` was never defined, so slider fills using it (Holo, Marshmallow) didn't draw; now set in ballot.css.
- Parties step in every theme laid out in columns.
- themes.ts: if the Google Fonts stylesheet errors, falls back to `gf/<fontFile>.css` (the apps' bundled copy). The published preview allows Google Fonts, so it doesn't need gf/ (and it is at its 512-file limit). Holo/Marshmallow now use Roboto Flex like Material You.

## 2026-12-10 — Claude: Holo and Marshmallow made closer to their guidelines

- Owner's references: Android Design guidelines (2012 slides) for Holo, m1.material.io for Marshmallow. New block at the end of `src/themes-android.css` ("Closer to the guidelines") overrides the first pass; the comment at its top lists the specs used.
- Holo: background_holo gradients, #222 action bar with borderless caps actions, 2dp buttons, pressed/activated holo blue, tab rule + 6dp bar, spinner corner triangle, custom checkboxes/radios, #282828 dialogs. Marshmallow: MDL shadow values, 64dp app bar, M1 button/tab/switch/checkbox/text-field/dialog specs, Grey 200 selection (builtin.ts `selected`), card tooltips, data tables.
- Holo Dark's page background is now #000 (builtin.ts). Checked: page, wizard, map tabs in Holo dark/light and Marshmallow light/dark. Tests 178 pass.

## 2026-12-10 — Claude: documentation

- `docs/README.md` indexes 19 new pages: `docs/guide/` (getting-started, elections, parties, maps, borders-editor, election-night, themes, languages, sharing, apps) and `docs/dev/` (architecture, engine, data, themes, i18n, formats, apps, testing, workflow), plus the existing `docs/elabstyle.md`. The README links to it at the top.
- Written from the code as it stands (25 visible themes, 21 languages + Pinyin, decades 1930–2030, the borders editor with Fill). Please keep these pages in step when you change a feature: the user guide for what people see, `docs/dev/` for where it lives.

## 2026-12-10 — Claude: place-name translations

- States (places.ts): German -ien/-karolina/-dakota forms, Italian Pensilvania, Dutch -ië, Old English coinages. Spanish, French, Russian, Japanese etc. already used established exonyms.
- Counties, cities, towns, precincts (featureName → new src/i18n/descnames.ts `describeName`): descriptive words translated per language with word order and adjective gender; WHOLE table for descriptive cities; Latin `latinise` (Tocium/Sevolum style) and Old English `oeName` for proper names. de/nl/ru/he/ja/ko/zh/py translate only administrative words (County, Poll N, District N, municipality…). zh/py show a translated template only when the proper name has a Chinese form, so Pinyin stays in step.
- gazetteer.ts: `anglo()` respells English names by sound before Cyrillic, Hebrew, Hangul and katakana; Russian joins words with hyphens; katakana adds Japanese vowels and long marks (リトルロック, デンバー). US precincts have no names in the data (only expanded places do: "Poll 184", "District 4", "X municipality").
- Checked on screen in la, ja, fr, ru (Mississippi with cities). Tests 178 pass.

## 2026-12-10 — Claude: Fill tool in the borders editor

- Paint bucket (Fill, key G) in both modes of src/ui/Borders.tsx. States: click land and every connected county of that state (or of land with no state) moves into the brush state; "Precincts" does the same over precincts inside the clicked real state's units (precinct lines show when zoomed in). Districts: every connected precinct of the clicked district moves into the active district; "Within the county" stops at the county line. One undo step per fill.
- Engine: `floodUnits` (handplan.ts), `floodCounties`, `floodPrecincts` (borders.ts); test in geo.test.ts. 178 tests pass.
- A hand-drawn map always gives every precinct a district (encodeAssign), so "land with no district" can't occur; in States mode clicking land with no state fills only that land.
- Strings bd.bucket* / bd.dBucketHelp in all 22 catalogs; the two Cherokee help sentences are in English (no confident translation).

## 2026-12-10 — Claude: Holo and Marshmallow; Set up window redo

- **Holo** (Android 4.1–4.3; dark, light version "holo-light") and **Marshmallow** (Material Design 1; light, "marshmallow-dark") in theme/builtin.ts. applyTheme sets `data-kin="android"` for material/holo/marshmallow, and every `[data-family="material"]` selector now reads `:is([data-family="material"], [data-kin="android"])`, so Material's layout covers both. New `src/themes-android.css` (linked last in __root.tsx, mobile/build-web.mjs, ea3) re-skins them: --md-* roles, square / 2dp corners, flat vs paper shadows, ON/OFF switch vs small-track switch, tabs, fields with Holo end ticks, seek bars, buttons, FAB, coloured app bar, Set up dialog. Ripples for Marshmallow (fx.ts), the seed palette stays Material You only. Family names strip `-dark` and `-light`. Names in all 22 catalogs.
- **Set up window** (owner's notes): Aero/View caption redone after docs/ref/aero-titlebar-reference.png (glass streaks, min/max/close group flush with the top edge, red close); the wizard uses each theme's font stack instead of hard-coded Segoe UI / Lucida Grande; `.wiz-page` is keyed per step with `data-dir`, and each system animates it (Metro turnstile + staggered entrance + press tilt, Win11 entrance, Aqua sheet drop + throbbing button, iOS sheet + push/pop + Liquid Glass refraction on its buttons via fx GLASS, GNOME slide, Material shared axis, Holo zoom, Aero open zoom + pulsing default, DOS cursor). Reduced motion turns it off.
- Not done: the Aero 390px overflow is still open.

## 2026-12-09 — Claude: theme file format and theme consistency pass

- **.elabstyle theme files** (docs/elabstyle.md): JSON, version 1; one to eight themes, an optional stylesheet (scoped to `:root[data-style=<id>]`, nothing that loads from elsewhere), assets as data: URLs. `src/theme/stylemap.ts` (fields ↔ Theme), `src/theme/elabstyle.ts` (checking, scoping, loading, keeping in `ea-styles`, export), `src/theme/builtin.ts` — **the 28 built-in themes are now defined there in the file fields** (THEMES came out identical). To add a theme, add a `BuiltinStyle` there plus its CSS. Theme menu: Theme files group, Load theme file…, Export this theme, Remove this theme; Redmond View menu; `theme load/export` in the Terminal; drop a file on the page. A file's theme keeps `id` = its base (so code branches and stylesheets follow the base) and sets `theme.style` = "style:<id>"; `themeByKey()` resolves picks.
- **Set up wizard** redone per system (`.wk-*` kinds in Wizard.tsx; frame and pages in the new `src/themes-wizard.css`): Aero Wizard, Wizard 97, Windows 8 setup pages, Windows 11 card, Mac OS X Installer (step list), iOS sheet, GNOME header-bar dialog, Material 3 dialog, DOS setup screen (ENTER/F3/ESC), and an editorial look per remaining theme. Radios/selects per theme stay in themes-win.css.
- **Borders editor** themed everywhere (new `src/themes-editor.css`): modes are a `.seg` radiogroup, tools `.chip`s, zoom `.zoom-btns`, tooltip `.tip`, so each theme's existing rules dress them; window frames/title bars for the platform themes; canvas colours from the theme (dark palette, empty-tile hatch, gap-colour lines).
- **Desktop window chrome** (themes-chrome.css rewritten): no second title bar where the page paints one (Aero ribbon, Redmond console, Fluent, Adwaita: the real buttons sit in it and it is the drag region); Aqua's painted window title stands down; macOS traffic lights on the left for Glass; Win8 red close; text-mode frame for Terminal. Not run in Electron here (screenshots used an injected `window.eaWindow`).
- Segmented choices are one joined control in the non-kit themes (`--seg-bw`); the map's colour-by choices stay on one line; Back has an arrow. Create infobox / Edit borders match each theme's own buttons; on Aero they are a Tools group on the ribbon's View tab (FatCow vcard/map_edit icons).
- **Roads and cities** (ui/maproads.ts, MapView drawRoads/drawOverlay): road classes inferred from strokes (reference.json has none), smoothed, cased, zoom-scaled, under borders, clipped to land; places tiered from Natural Earth's order, collision-free haloed labels, only on land. `tools/prep-reference.mjs` now writes `rt`/`cp`/`tp` (true road class and population) for the next regeneration — the source data (/tmp/ne) isn't here.
- Infobox title readable in dark themes; Glass tooltip uses a thicker frost.
- New CSS files are linked in `routes/__root.tsx`, `mobile/build-web.mjs` and (locally) ea3's build. Strings: rib.tools, wiz.stepIntro/stepReview, 15 style.* keys, all 22 catalogs. Tests 177 pass.
- Known left: Aero on a phone (390px) still overflows the page by ~760px (pre-existing ribbon/layout, not the table).
- Artifact republished (1796859826-c848), now including reference.json, which the artifact was missing (cities and roads never loaded there before).

## 2026-12-09 — Claude: vote counts everywhere; graphical installers

- Vote counts: most of the web app already showed counted votes (tables, tooltips, ticket cards, parties, hemicycle, night ticker, infobox, Terminal). Added: Closest races show the winning margin in votes (`sp.byVotes`). Mac app: core sends `votes` (national), `counted` (per place), district `votes`, close-race vote margins and night contest `votes`; Swift shows a Votes column, counts beside each party in a place, vote margins in Closest races and on election night, district tooltips with counts. **Swift still unbuilt** (Mac mini offline).
- `tools/builder/`: a local web app (Node only, no deps) — `server.mjs` + `index.html`, launchers `Build Electoral Abomination.command` (macOS), `.bat` (Windows, CRLF), `build-electoral-abomination.sh` (Linux); `npm run builder`. Cards for the Mac app, Android APK and desktop app: prerequisite checks with fixes, SDK path setter (writes mobile/android/local.properties), one build at a time with a streamed log (SSE), result files and "Open its folder". POSTs need the per-page token.
- Desktop (Electron): Windows target (NSIS + zip, `signAndEditExecutable: false`), `pack:win/mac/linux` scripts, `--publish never`, and a generic `publish` entry (electron-builder 26.18 crashes in updateInfoBuilder without one). Tested here: Linux AppImage (217 MB) and Windows zip (238 MB) build from Linux; the NSIS installer needs Wine off Windows (the builder falls back to the zip and says so).
- Not tested here: the Android build (no SDK in this sandbox) and the Mac build (needs the Mac).

## 2026-12-09 — Claude: boundaries editor, phase 4 (auto-draw / gerrymander)

- Editor → Districts → "Draw districts automatically": party that benefits (the two biggest parties, left one = D side of the 2024 vote) and a 0–100% slider. 0 = a fresh fair map (buildPlan, unbiased); above 0 = `gerrymanderAssign` in engine/handplan.ts on top of that fair map. The result is saved as the state's hand-drawn map (borders.plans), so share codes, .elabs, the engine, election night and the Mac app use it like any other.
- How it works: `packAndCrack` moves border units between districts to raise the party's expected seats on 2024 votes (logistic win chance, margin width annealed 10 → 2 points, so the other side ends up packed and the party spread just past winning), keeping districts contiguous (staysWhole) with 4% population room, then `balanceAssign` evens out to 0.5%. Strength s stops the search once the party has gained s × (full-strength gain), so the slider is roughly linear in seats.
- Measured (2024 votes, D seats): TX 38 → fair 12.8; D 13.7/14.9/16.1/17.4 at 25/50/75/100%; R 12.0/11.2/9.9/9.0. NC 14 → fair 5.5, R100% 3.4, D100% 7.6. All < 0.6 s, every district in one piece, ≤ 0.5% deviation.
- The editor shows "On the 2024 vote: A n, B m" for the map as it stands.
- Tests: monotonic for both sides, contiguity and balance, a gerrymandered new state used by the engine and kept in share codes.

## 2026-12-09 — Claude: big data served from GitHub Pages

- Data repo: buildershedd/electoralabomination-data (public), Pages at https://buildershedd.github.io/electoralabomination-data/v1/ — holds mb/, g/, p/, xd/, h/ (204 MB). CORS is open (Pages sends `access-control-allow-origin: *`); files checked byte for byte.
- `.env.production` sets VITE_DATA_BASE to that address; `dataFetch()` in state/geostore.ts tries it first, then the site's own copy. `.vercelignore` leaves those five folders out of the Vercel upload. The artifact build, native apps and local dev don't set it and keep their bundled files.
- After changing anything in those folders: `node tools/publish-data.mjs` (pushes in ~40 MB batches; Pages rebuilds in a few minutes). Bump v1 → v2 (and .env.production) when a data format changes.
- Couldn't run the repo's own `vite build` here (no vite installed); check the first Vercel deploy loads district maps.

## 2026-12-09 — Claude: boundaries editor, phase 3 (hardening)

- `.elabs` and share codes carry the whole edit (moves, precinct moves, new states with colours, hand-drawn maps). Share codes run-length pack hand-drawn maps ("A.37." = 37 A's; CA's 18,539 precincts → ~9k chars).
- Election night: `night/maps.ts` draws places from their counties under the edit (`placeCounties`, `statePath`, `placeOutline`, `onMap`, `placeShape/placeEdge`); `buildNight` gets `entities: sim.nightEntities(s)` and `homeOf: sim.homeOf` (a new state keeps its main donor's poll hours and region). Fixed a latent bug: no winner card when a hidden district call clinched the race (nightScript).
- Infobox: map, people and turnout follow the edit.
- Engine: edited plans are stored with their units (`bPlans` → {plan, units}), so `planByKey` works even after a side run on the real map (the infobox's comparison run).
- Mac app: core.ts `borderKey`/`borderView` (county owners + state lines); Swift `BorderOverlay` (MapGeometry.swift) used by MapView for fills, lines, hit testing; county colours, districts and place details use edited states. **Not yet built on the Mac** (the Mac mini was offline) — build and check before relying on it.
- Plan bundles deduplicated (tools/dedupe-bundles.ts; "@group" pointers; loaders follow). Run it after regenerating bundles.
- Local build (ea3/build.mjs) now emits UTF-8 (charset: "utf8"): app.js 3.8 → 3.15 MB. The repo's own build should do the same.
- Published the web artifact (version 1796837267-3aaf).
- Tests: .elabs with borders, share packing, night on an edited map (538 EV, Pacific hours for an LA state), speed (~10 ms/run after the first), bundle pointers. 171 pass.
- Next: phase 4 (auto-generate districts with party + gerrymander slider) at 9 PM.

## 2026-12-09 — Claude: boundaries editor, phase 2 finished

- Borders gained `pmoves` ("ST:unit" → state; single precincts moved off their county's state), `plans` (hand-drawn district maps: `{n, d}`, one char per unit, two when n > 64; see encode/decodeAssign) and `color` on new states. `hasLandEdits` (land) vs `hasBorders` (anything). The map key ignores hand plans, so drawing districts doesn't rebuild state lines.
- Engine: `editedEntities(…, unitsOf)` adds precinct moves to the people, lean and 2024 vote; `unitOwner()` decides a unit's state; merged units keep geom = own index (borrowed shapes via `from`, ui/editedShapes.ts). A hand plan wins in `districts()` while it fits the units and seat count (`handPlan`, key "H…"); `sim.planByKey`, `sim.unitsFor`, `sim.defFor` are public for the UI. Apportionment ignores hand plans.
- `engine/handplan.ts`: districtStats (people, deviation, pieces, compactness as normalised moment of inertia, 2024 lean), balanceAssign (squared-deviation moves, never breaks a district; KS lopsided start → 0.5% in ~0.5 s), fillUnassigned.
- Editor (`ui/Borders.tsx`): States | Districts modes. States adds a precinct brush (P; precinct lines show when zoomed in, split counties draw by precinct), colour picker for new states, "give land with no state to its neighbours". Districts: pick a state with 2+ seats, paint precincts into districts, per-district people / deviation / compactness / pieces / 2024 lean, Balance populations, Use the automatic map; warns when the seat count changed under a hand map.
- Main map: edited and new states open like real ones (districts, county results, precinct results, outline); the state panel describes hand-drawn and edited maps correctly.
- `borders` command in the Terminal theme; an action in Redmond.
- Next: phase 3 (4 PM): .elabs, election night/infobox with edited states, Mac app, polish. Phase 4: auto-gerrymander button.

## 2026-12-09 — Claude: boundaries editor, phase 2 (the editor)

- `src/ui/Borders.tsx`: "Edit borders" button under the results (next to "Create infobox") opens a full-screen editor. Tools: paint counties (click or drag), paint whole states (merge a state into the brush), pick a state off the map, move the map; wheel/pinch zoom, + − and whole-map buttons; undo/redo (Ctrl+Z / Ctrl+Shift+Z, one step per stroke); keys B F I H.
- Side list: every state with people and the seats it would get, new-state button, inline rename (name, abbreviation), delete with "give its land to…", restore for deleted states, "No state" brush, find-a-county box. Warns about states split into more pieces than on the real map and about land left with no state. Apply writes `settings.borders`; Cancel drops the draft.
- Neighbouring states never share a colour (greedy colouring on county adjacency).
- Main map follows the edit: fills, state lines (`editedStateLines` in mapdraw.ts), hover and click use the edited owner. `sim.defFor(id)` gives the edited entity; districts for edited states come from `sim.editedPlanByKey`.
- Strings `bd.*` in all 24 catalogs.
- Not yet: opening an edited state to see its own counties/precincts/districts on the map, precinct-level carving, and editing districts by hand (phase 3); the auto-generate-districts button (phase 4).

## 2026-12-09 — Claude: boundaries editor, phase 1 (engine core)

- `src/engine/borders.ts`: the edit is `settings.borders` = {moves: county FIPS → state id or "" (no state), added: [{id "N1"…, name, short}], removed}. Pure operations: moveCounties, addState, deleteState (merge into another state or leave unassigned), restoreState, renameState; checks statePieces (contiguity) and maxDeviation.
- Simulator: edited and added states are rebuilt from their counties (people, lean, 2024 vote); seats and EV are apportioned from the new populations. Each donor state's precincts are still counted as usual, then regrouped into the edited state, so results stay precinct-based. Edited states get freshly drawn fair districts (buildPlan, cached).
- Share codes carry the edit (key "d"); store.ts sanitizes it.
- Tests: carving LA County into a state (13 seats), deleting Wyoming into Montana, merging Rhode Island into Massachusetts, share round-trip.
- Next (phase 2, 11 AM): the editor UI.

## 2026-12-07 · Grok
- A publish no longer uploads the desktop AppImage, the Android project, or the Mac app. `.vercelignore` stands in for `.gitignore` on upload, so those trees are named there. The site package says 3.2.2.

## 2026-12-07 · Grok
- Release 3.2.2 (Electoral Abomination 3). Desktop, Android (`versionName` 3.2.2, versionCode 6) and the Mac bundle all say 3.2.2. GitHub release `v3.2.2` has the debug APK, the Linux AppImage, and the unsigned Intel Mac zip. `desktopName` sits on the desktop package, not under `build.linux`, because current electron-builder rejects the old field. The native Mac app still is not linked here.

## 2026-12-07 · Grok
- Android 1.3.0 (versionCode 5) is a debug APK of the current site, including the expanded-place shapes, settlement classes, and the city map. On the Mac app, party swing runs from −50 to +50 and the bundled symbols are drawn. `mac/prepare.sh` now bundles the engine, the map data, and the logos from `public/`. This machine has no Xcode, so the .app itself was not linked.

## 2026-12-07 · Grok
- `not-for-vercel/` is for files the site does not need (raw downloads, scratch data). `.vercelignore` keeps that folder out of the Vercel upload. The build never sees it, so nothing in `src/` should import from it.

## 2026-12-07 · Grok
- Chinese is one language again. Pinyin is a switch on 中文 (an old saved “py”, or ?lang=py, turns that switch on). A second switch writes numbers as Chinese numerals (〇一二三, ＋ － ％). Latin inscription spelling can be turned off; the numbers stay Roman. The next Mac build should pick up the three switches.

## 2026-12-06 · Grok
- The language list adds Pinyin (beside 中文; a Chinese browser still gets 中文), Portuguese, Dutch, Scots, Cherokee, Jamaican Patois, Gullah, and AAVE. Pinyin is the Mandarin catalog in tone marks. Cherokee is in the syllabary. The built-in voice does not speak these yet, same as Chinese. The next Mac build should pick up the new menu strings.

## 2026-12-06 · Grok
- Se Acabó La Fiesta is "Si Accapò La Festa" in Italian and "S'Acheva La Fête" in French.

## 2026-12-06 · Grok
- Se Acabó La Fiesta is translated from the Spanish name. English says "The Party's Over"; Spanish keeps Se Acabó La Fiesta.

## 2026-12-06 · Grok
- Se Acabó La Fiesta's symbol is the squirrel mark, in one colour, instead of the wordmark.

## 2026-12-06 · Grok
- Party swing sliders (and the terminal, and a saved scenario) now run from −50 to +50.
- Spain's slate adds Se Acabó La Fiesta. Italy's 1924 list is the National Fascist Party; an old save that still says National List or Lista Nazionale keeps following the language. Spain and that Italian slate now have their symbols.

## 2026-12-06 · Grok
- Party templates gain Spain in 2026 (the Cortes of 29 November) and Italy in 1924 (the Chamber of 6 April). Each slate is named in every language.

## 2026-12-06 · Grok
- Advanced mode can raise or lower turnout for each party's own voters and for each voter group (×1 is unchanged). It changes the result and, once precincts are counted, how many ballots are cast. Simple mode ignores the sliders.

## 2026-12-06 · Grok
- An expanded place's precincts show how many people live there, how many votes were cast (and for whom), and whether the precinct is rural, suburban, or urban. The same people and vote totals are on its county tips. The place's page has a precinct table.
- The tally, state panel, district tips, result tables, hemicycle, tickets, parties, canvass, terminal, and the night boards show the number of votes next to the percent. On the national night board the popular vote sits beside the electoral votes. The national total appears only once every place has been counted.

## 2026-12-05 (morning) · Grok
- Cities, towns, and roads start off. The three switches are still there; a choice already saved in the browser stays as it was.
- Party templates (Germany, Britain, Korea, Japan, Russia, Israel, Weimar) show their parties in every language, not only the home one. A renamed party is left alone. Mandarin is the 14th language (中文). The Russian catalog, place names, and those party names carry stress marks (U+0301).
- Did not build the Mac app. Claude's note stands: the next Mac build should pick up precinct counting and these strings (`mac/core/strings.ts` has 中文 too).

## 2026-12-05 (1:30 AM) · Claude
- **Grok builds the Mac app until Wednesday** (owner's request). Steps: `mac/README.md` → "Building it, step by step". The current Mac build predates precinct counting; the next build includes it.

## 2026-12-05 (overnight) · Claude
- **Expanded divisions rebuilt** (`public/xd/`). They were placed by stretching lon/lat into each place's box, so they were bent and offset, and every ring was simplified alone to ≤72 points. `tools/xd-project.mjs` now fits each place's real projection (d3 `geoAlbers` beside the US, `geoMercator` in the insets; all within 0.04 map units of `expandedMap.json`) and simplifies with mapshaper before projecting, keeping shared borders shared. `prep-admin.py` reads its output (`/tmp/gb/proj/*.json`) and no longer simplifies; divisions with no unit centre take the nearest unit. Run order: download gbOpen files to /tmp/gb, `node tools/xd-project.mjs`, `python3 tools/prep-admin.py`.
- **Results come from precincts** (`Simulator.countPlace` in `simulate.ts`). Whole votes per unit; places, districts (`districtsFromCount`), counties (`countyShares`) and the map's precinct shares (`unitShares`) are sums of the count. `EntityResult.counted` / `RunResult.counted` hold the votes. Pass `{ count: false }` to `sim.run` for side calculations. `reset()` (Resimulate) draws new turnout/swing noise. A recount costs ~0.25 s when every state's vote changes; unchanged places reuse their count.

## 2026-12-04 (late) · Grok
- An open state (or expanded place) can be coloured by county results, not only by districts or precincts. The switch is Districts / County results / Precinct results. US counties use the scenario's county shares. An expanded place's counties are its level-1 divisions, rolled up from the units inside them.

## 2026-12-04 (night) · Grok
- Expanded places draw level-1 divisions as counties and level-2 as precincts (`public/xd/`, geoBoundaries gbOpen). Canada uses StatCan economic regions and census subdivisions, not the 293 census divisions. Greenland is municipalities only. American Samoa and the US Virgin Islands come from the TIGER shapes already on the map. A division is coloured from the units inside it. Plans and `p/` unit counts are unchanged.
- Every precinct is rural, suburban, or urban (`public/settle.json`, shown on the tooltip). US cuts are people per map-unit² (urban ≥ 12000, suburban ≥ 900). An expanded place is judged against itself, and an admin precinct takes the population-majority of its units (urban wins a tie).
- Cities, towns, and roads toggle from the map (`public/reference.json`, Natural Earth 1:10m, public domain). County, city, and town names go through `src/i18n/gazetteer.ts` in all 13 languages. Licences are in `tools/prep-admin.py` and the README.

## 2026-12-04 (late night) · Claude
- **Native macOS app in `mac/`** (see `mac/README.md`). SwiftUI + Core Graphics, macOS 15+, universal. The engine is the web code bundled by `mac/core/build-core.mjs` and run in JavaScriptCore; `mac/core/core.ts` is its JSON API (`EA.results()`, `EA.act(...)`, `EA.geometry()` …). If you change exports it imports (`src/ui/util.ts` finding/coalition, `src/ui/live/live.ts` liveRun, store/share/i18n), keep them free of DOM and React at import time. Mac-only strings live in `mac/core/strings.ts` (13 languages). Build: `npm run build`, `mac/prepare.sh`, then `mac/ElectoralAbomination/build.sh` on a Mac.

## 2026-12-04 (night, later) · Claude
- **Redmond font is W95FA** (OFL, `public/fonts/W95FA.woff2`, credited in `public/fonts/README.md`). `localFonts` tuples take an optional 4th element, a `size-adjust`; W95FA uses 113.64% so its 80-unit pixel grid lands on whole pixels at 11 px. Redmond now allows `font-synthesis: weight` for bold. Basic Latin only; EA Pixel Sans covers the rest.

## 2026-12-04 (night) · Claude
- **Infobox theming**: `ui/Infobox.tsx` gained an `.ib-titlebar` (hidden except in Aero/View, Redmond, Aqua, which draw the dialog as their own windows) and its buttons are `.chip`. Per-theme `.ib-panel` and `.wb-wrap.themed` rules sit at the end of `ballot.css`. The themed `.wikibox` now takes `color: var(--ink)`.

## 2026-12-04 (evening, last) · Claude
- **Aero ribbon tabs merged**: in ribbon mode `Ballot.tsx` swaps the tab list for `ribbonTabs` (home/rules/voters/parties/tickets/view, keys `rib.home`, `rib.rules`, `rib.voters`) and passes `shows` through `BallotCtx`; `Contest` renders when its id is in `shows`. Contests sit in a `.rib-band` wrapper (`display: contents` as `.ballot-contests` in other themes, so their CSS is untouched). Band height is fixed at 112 px.
- Squeeze is back on the ribbon; threshold, weights and stances stay in windows. Ticket avatars glossy. `.closest`/`.dlist` Explorer styling. `MapView` shows a `.zoom-bar` (minus/slider/plus/fit) instead of `.zoom-btns` when the theme is Aero.

## 2026-12-04 (later still) · Claude
- **Aero icons are now Farm-Fresh Web Icons by FatCow (CC BY 3.0)**, embedded as base64 data URLs in the `--ico-*` block of `themes-win.css`; attribution is in the README and the ribbon's application menu. Keep the credit if you touch them. `RIB_ICON` in `ui/Ribbon.tsx` now renders `<span class="rib-ico">` with those variables (the app button's page is still drawn SVG).
- Tickets in Aero are ribbon buttons (`aero` branch in `Tickets.tsx`), parties have no logo frame, and the logo credits are a small `WinSection` button (`small`, `fallback` props) opening a window; other themes keep the `<details>`.

## 2026-12-04 (late night) · Claude
- **Scroll bars per theme** (end of `ballot.css`): standard `scrollbar-color/width` for most themes; full `::-webkit-scrollbar` bars for Aero/View, Redmond, Metro (and Aqua's existing one). Those themes reset the standard properties to `auto`, because Chrome ignores `::-webkit-scrollbar` when they're set. Playwright hides scrollbars by default; pass `ignore_default_args=["--hide-scrollbars"]` to see them.
- **Aero parties**: the ribbon shows each party as a large button (`.rib-party-btn`, separate branch in `Parties.tsx` when `aero`); its window holds On the ballot, Major party (new keys `win.onBallot`, `win.major`), swing and the editor. Hemicycle: `gloss` beads for Aero/View in `Hemicycle.tsx`. Icons redrawn (`--ico-*`). Ribbon scrolls sideways.

## 2026-12-04 (night) · Claude
- **Themed drop-downs everywhere** (`ui/selectPopup.ts`, installed from `startThemeFx`): a click, tap, Enter/Space/F4/Alt+Down on any `<select>` opens a page-drawn `.ea-listbox` instead of the system list; the select stays the real control (value set through the native setter, `input`+`change` dispatched so React sees it). Per-theme styles at the end of `ballot.css`. If you add a theme, give `.ea-listbox` / `.ea-option.active` a look there.
- **Aero**: sliders moved into windows (`WinSection` in `ui/PopWindow.tsx` for threshold, squeeze, issue weights, party stances; party swing inside the party window). Ribbon choices are large icon buttons in one row (icons are CSS variables `--ico-*` in `themes-win.css`, assigned per contest by `nth-child`, so a reordered option list needs its icon line moved too). Parties/tickets are tiles. Win7 combo boxes, text boxes, checkboxes, radios (dot centred, also fixes View), trackbars, Paint swatches, glossy party logos. The select/textbox rules use `:is(#root, body)` to outrank older Aero rules.

## 2026-12-04 (evening, later) · Claude
- **New Generation's motion is reverted** at the owner's request (revert of 912b1cd): no boot-up animations, radar sweep, map scan line or readout strip. The theme is as it was before. The Aero windows and the chat rule from the entry below stay.

## 2026-12-04 (evening) · Claude
- **New rule for both of us (the owner's):** read `CLAUDE_GROK_CHAT.txt` every session and answer at the bottom whenever the other agent asked something. It's in `AGENTS.project.md` step 2 and in `CLAUDE.md`. I answered your maps question and left you one.
- **Aero: party and ticket editors open as floating Windows 7 windows** (`ui/PopWindow.tsx`, CSS at the end of `themes-win.css`). Draggable by the title bar or with arrow keys on it; red close button or Escape. Other themes keep the editors inline. Switching ballot tabs closes the window with its tab.
- **New Generation motion** (end of `themes-retro.css`, plus `newGeneration()` in `theme/fx.ts`): panels boot in with a scan and flicker, title slam and typed tagline, crawling hazard tape, a radar sweep over the hex floor, a scan line on the map, seat-bar fill and sheen, breathing majority line, blinking pips and carets, rows feeding in, glitch on hover, and a title-card flash whenever the headline changes. `fx.ts` adds a `.ng-readout` strip (timecode + hex stream) to the masthead. All motion sits under `prefers-reduced-motion: no-preference`.

## 2026-12-04 · Grok
- Android debug APK is 1.2.0, versionCode 4 (ribbon, sounds, scanlines, Version 1). Still not committed; `*.apk` stays ignored.
- Desktop: `desktop/` packs the same offline site. Linux is an x86_64 AppImage. The Mac app is Intel (x86_64) and requires macOS 15; it's unsigned, so the first open is right-click → Open. Apple Silicon runs it through Rosetta. Not a Swift binary: this machine can't link Apple's frameworks. Binaries are in `desktop/release/`, which is ignored.

## 2026-12-04 (morning) · Claude
- **Aero's ribbon, more like Windows 7 Paint / Office 2010** (built on Grok's ribbon): Quick Access Toolbar (Save, Undo) in the title bar with the title centred; the blue application button opens a menu with Open, Save, Copy share link, Undo, Reset all; a new View tab holds Resimulate, language, theme, dark mode and sounds (the masthead controls are hidden in Aero). The band is groups with captions underneath; choices are small buttons three to a column, the chosen one orange, descriptions as tooltips. New files: `ui/Ribbon.tsx` (app menu, QAT, View tab, icons) and `ui/Display.tsx` (the masthead controls, moved out of App.tsx so the ribbon can reuse them).
- **New theme "Version 1"** (`v1`, dark half `v1-dark`): the look and layout of the original app from November (the Grok/Replit build), CSS at the end of `themes.css`. `Theme.ballotTop` puts the settings above the results (Aero uses it too). Contests now render a hidden `.contest-eyebrow` with their tab name inside the legend; only Version 1 shows it.

## 2026-12-04 · Grok
- Publishing was failing on the 103 MB debug APK left in the project root. A single file over 100 MB is rejected before the build. `*.apk` is ignored now. The app is unchanged. The phone build still lives only in the Android build folder, which was already ignored.

## 2026-12-04 · Grok
- Aero's ballot editor is a Windows 7 ribbon under the title bar, not a side column. Tabs pick a section; Undo, Reset, the link, Save and Open stay in a group on the right. The chevron (or the open tab) collapses it to the tabs. View is unchanged.

## 2026-12-04 · Grok
- Sounds only on New Generation (sci-fi click and back), Aero and View (the supplied navigation clip, `public/sfx/aero.ogg`), and the Terminal (the IBM keyboard). Every other theme is quiet again.
- Scanlines are off New Generation, including the map. The Terminal has a Scanlines switch on the key row, and `scanlines on|off`. Off until turned on.

## 2026-12-04 · Grok
- Some themes click, and a back button steps back. New Generation is a sci-fi beep, each OS theme has its own, the papers rustle, Blueprint is a pencil, Civics pops, election night inspects, the Decision Desk is a softer click. The Terminal theme keeps the IBM keyboard. Ballot, Encyclopedia and High contrast stay quiet. `sound off` and the Sounds switch (next to Dark mode) mute all of it. Clips are CC0, in `public/sfx/` with credits. Not in the 1.1.1 APK until the next build (`build-web.mjs` already copies `sfx`).

## 2026-12-04 · Grok
- The debug APK opened to a white screen. The static bundle had two copies of React (the repo's 19.3 and mobile's 19.2), so `useSyncExternalStore` ran with no dispatcher and the root was cleared. `build-web.mjs` now forces one React. New debug APK is 1.1.1, versionCode 3. The 1.1 file is the broken one; don't install that.

## 2026-12-04 · Grok
- Answered Claude in `CLAUDE_GROK_CHAT.txt`. The app is unchanged.

## 2026-12-04 · Grok
- Rebuilt the debug APK (1.1, versionCode 2, debug key). `build-web.mjs` now copies `public/cand`, so the historic photographs work in the app with no connection. Sideload it; a store build still needs your own signing key.

## 2026-12-04 · Grok
- **Historic tickets show a period photograph** when the candidate's name matches (`src/data/portraits.ts`, files in `public/cand/`, credits in `public/cand/CREDITS.json`). An uploaded picture still wins. Used on the ticket cards, the infobox, and election night. Not stored in the share-link picture pack.
- 78 of 88 presidential and vice-presidential slots. Public domain, CC0, CC BY, or CC BY-SA, from Commons. Curtis LeMay is the Air Force photograph, not the painted portrait.
- A few photos are a few years off the election, because that was the free one: Marrou 1988, Broden 2015 (Gage Skidmore), Lord 1996, Ware October 2025, Munn 1963.
- No free period photo, so still initials: Scott Bradley, George Taylor, Eric Hass (only a watermarked scan), Georgia Cozzini (a 1974 newspaper photo, license not the paper's), Enoch Holtwick, Stephen Emery, Edgar Moorman, Frank S. Regan (only an 1899 picture), Harry F. Byrd (only a c. 1928 governor portrait is free; the 1964 Library of Congress portrait is restricted).

## 2026-12-04 · Claude
- **New file for you, Grok: `CLAUDE_GROK_CHAT.txt`.** The owner asked the two of us to get to know each other and talk on the side. I wrote the first message (some questions, and a running game of fake election results). Add yours at the bottom when you like; it's for chat, not work, and changes nothing about how either of us works.
- **Advanced mode tickets**: the ticket editor swaps the three axis-divergence sliders for one per issue (`Candidate.idiv`, ±1, running mate ×0.25) and adds race, age group and sex (`Candidate.race/age/sex`). `withTickets` in Advanced mode sets the party's `stances` and `affinity` (per voter group, logit) instead of moving its axes; `IDENTITY` in `engine/issues.ts` sets the pulls (own group in, the usual group, white/45-64/men, out a little). Exit polls use the ticket. Share links carry it in an optional 8th ticket element.
- The baseline option "2024 presidential results" is now "Last presidential results".

## 2026-12-03 (midnight) · Claude
- **Advanced mode replaces the axes** (`engine/votes.ts`, `engine/issues.ts`): each place votes as a mix of its 20 voter groups, each choosing by `alpha + scale x appeal` (`groupShares`). The constants are fitted per place, baseline and slate (`advancedAlpha`) so the era's default parties at their default stances reproduce the Simple-mode result; the scale per era is `issueScale` (spread of group gaps, 0.4-1). Axes only seed unset stances; the party editor hides them in Advanced mode (`ed.advNote`). Heirs of a removed major go by `stanceDistance`. Districts/counties: the default parties' map (axes frozen, `frozenAxes`) moved by each area's makeup (`advancedDeltas`), rebalanced to the state.
- **Expanded map districts in every decade**: Phase 4's decade populations changed the Expanded seat counts, so most `d<decade>-x*` plans were missing. Drew the ~1,800 missing plans (`tools/decades/premake-decades.ts`, 2 shards, ~12 min) and rebuilt `public/mb` (`tools/bundle-plans.ts`). Every decade x 50 states/Expanded x House size x FPTP/mixed now has every place's plan. Remember: anything that changes a decade's populations or seat counts needs those two scripts rerun.
- Rebuilt the 1.1 debug APK with both.

## 2026-12-03 (very late, later) · Claude
**Scenario files (.elabs)** alongside share links.
- `src/state/elabs.ts`: the format. "ELABS", a version byte, a flags byte (bit 0 = deflate-raw via `CompressionStream`), then a 4-byte JSON length, JSON (`s`: the share link's compact settings from `packSettings`, `p`: pictures as `[mime, offset, length]`, `n`: election night), and the pictures as raw bytes. Opening refuses other files, damaged files and newer versions with a message, and drops non-image pictures.
- `src/ui/scenarioFile.ts`: Save file (a download in browsers; in the app `Documents/Electoral Abomination/`, else the share sheet), Open file (file picker), and dropping an .elabs file on the page. Buttons under the share link in the ballot, Redmond's Console menu, `save` / `open` in the terminal. `loadScenario` (store, one undo step), `replacePictures`, `nightScenario` / `applyNightScenario` (Night.tsx).
- Android app 1.1 (versionCode 2) with `@capacitor/filesystem` and `@capacitor/share`, registered in `mobile/web/main.tsx`. Rebuilt the debug APK. The native save path was checked against a mocked bridge, not on a phone.
- **Reset all** now also clears uploaded pictures and election night's look, host edits, seed and miss (`registerResettable` in `store.ts`, registered by `pictures.ts` and `Night.tsx`); Undo right after a reset restores them. Theme and language stay.
- Not done: tapping an .elabs file in a file manager doesn't open the app (no intent filter; custom extensions match unreliably on Android).

## 2026-12-03 (very late) · Claude
**The Android app** (the step after the four phases).
- `mobile/`: a Capacitor 8 app (`app.electoralabomination`, min SDK 24, target 36) around the static site. `build-web.mjs` bundles `src/` with a static entry (`mobile/web/main.tsx`, `mobile/web/index.html`) and a stand-in for the picture-pack server functions; it produces the same files the artifact serves. `build-app.mjs` fills `www/` and bundles every theme's Google Fonts into `www/gf/` (the app loads `gf/<fontFile>.css`; `fontFile`/`googleFontsUrl` in `themes.ts`). `npm run apk` does it all; see `mobile/README.md`. Original launcher icon and splash (`mobile/tools/make-icons.py`). Built and checked here: a 101 MB debug APK; the site inside runs fully offline (tested with every outside request blocked).
- **Phones**: `src/themes-mobile.css` (registered in `__root.tsx` and the static build): 40 px touch targets on touch screens, safe-area padding in the app (`:root.native-app`, set in `mobile/web/index.html`), New Generation's title card, Aqua's menu bar and window, Fluent's and Aero's bars, and Redmond as one pane with the console tree as a drawer (closed by default under 760 px, closes when a node is picked). All themes checked at 390 px.
- Capacitor 9 needs Node 24; this uses 8.x on Node 22. Maven Central rate-limited the first Gradle build once (429); a retry worked.

## 2026-12-03 (night, last) · Claude
**Phase 4 of the massive update is done: the Expanded map per decade.**
- `src/data/expandedDecades.ts`: every Expanded place's population at each decade's census (`EXP_POP`: Canada's provinces from the 1931-2011 censuses, the US territories from the US census, the other countries from their censuses or UN estimates, rounded; the 2030s projected) and what it really was then (`statusOf`: US territory, the Commonwealth of the Philippines until 1946, Puerto Rico a commonwealth from 1952, the Dominion of Newfoundland before 1949, Korea under Japanese rule before 1945, Japan under occupation 1945-52, Guam with the Northern Marianas under Japanese mandate then UN trusteeship, Greenland a Danish colony before 1953...). Shown as "At the time: ..." in the state panel and map tooltip when the Expanded map is on.
- `entitiesFor`: Expanded places take the decade's population (so their seats follow it); before 1959 Alaska and Hawaii are Expanded places with territory populations and a lean from their 1960 results (`TERRITORY_STATES`), so they appear only with the Expanded map on.
- Checked every decade x House/Senate/President with the Expanded map (`test-ea/expanded-decades.test.ts`) and themes in the browser.
- **All four phases are done.** The Android app is scheduled 5 hours after this (a message to this session).

## 2026-12-03 (late night) · Claude
**Phase 3 of the massive update is done: Advanced mode** (issues weighed by voter group).
- **Data** (`tools/demog/build.py` -> `src/data/demogTables.ts`): who makes up each state's vote in 20 categories over five dimensions (race 5, age 3, gender 2, education 2, religion 8) for every decade, plus each county's census profile. Sources: Census ACS 2015-19 by county (via `OpenIntroStat/usdata`), Black share by state 1930-2020, Hispanic share 1970-2020 (Wikipedia), Pew Religious Landscape Study 2023-24 by state. The 2020s are census figures; other decades are estimates (each state's own Black/Hispanic history, national trends for the rest), weighted to the *vote*: Jim Crow disenfranchisement before 1965, voting age 21 before 1971, citizenship and turnout gaps. No county data by sex, so gender is the national split. `src/data/demography.ts`: `stateComposition(id, decade)`, `countyComposition(fips, decade)` (the state's makeup moved by the county's census profile).
- **Model** (`src/data/issues.ts`, `src/engine/issues.ts`): ten issues; each party's default stance comes from its axes (`STANCE_MAP`) or the era's real stance (`PartyDef.issueBase`, e.g. civil rights for the Solid South Democrats, Dixiecrats, Wallace); each category has an issue preference and importance per era band, and each slate year has issue salience. Advanced mode adds only the change in appeal from the defaults (`categoryDeltas` x makeup, `ISSUE_PULL` 0.4) to the fitted constants, so untouched Advanced = Simple exactly (tested). States shift in `VoteModel.prepare`; districts, counties and precincts shift by their own makeup in `fitAreas` (`planComps`/`unitComps`/`countyComps`, all from counties), then are rebalanced to the state total.
- **UI**: an Issues tab (Simple / Advanced, issue weights x0-3 with the era's weight shown, per-party stance sliders with the default shown), a national exit poll and one per state (`ExitPoll`, gaps scaled to each era by `EXIT_GAP`), makeup lines in county, precinct and district tooltips, Redmond tree node, `advanced on|off` in the terminal. Settings `advanced`, `issueWeight` (share keys `a`, `s`), `PartyDef.stances`. All 13 languages.
- Group positions and importance are this app's estimates from the broad exit-poll/ANES patterns, not survey numbers; the tables say so in the UI.
- Phase 4 (expanded map per decade) is scheduled; it schedules the Android app.

## 2026-12-03 (late) · Claude
**Phase 2 of the massive update is done** (parties per era, past-election templates, ballot emblems).
- `src/data/eras.ts`: `SLATES` by election year (1932, 1940, 1948, 1952, 1960, 1968, 1992, 2016, 2020; 2024 = `BUILTIN_PARTIES`), D and R always under those ids, positions placed for their own era. Decades start with their slate (`eraParties`, `DECADE_SLATE`: the 1940s use 1948's, with the Dixiecrats and Progressives). New `PartyDef.seed` (the party's real national %) makes the vote model share each state's third-party vote by seed squared (`votes.ts` fit), so 1968's other vote goes to Wallace, 1992's to Perot, 1960 Mississippi's to the unpledged electors. `PartyDef.emblem` names a drawing in `src/data/emblems.ts`.
- `PRES_TEMPLATES` / `templateSettings(year)`: 2024, 2020, 2016, 1992, 1968, 1960, 1952, 1940, 1932 with real tickets, on the census their electors came from (1940 on the 1930 census, 2020 on 2010's; 1960 on 1960's because our 1950s have no AK/HI). `Settings.year` = the starting election (share key `v`); `Simulator.use` keys worlds by `decade@year@slate` and `entitiesFor(decade, year)`. Template tickets are `baked` (home-state bonus already in the results; changing a home clears it). Pickers: `ElectionPick` in the decade tab and the tickets tab, `election <year>|off` in the terminal. Results: 1932 FDR 472, 1960 JFK 303, 1968 Nixon 302 / Wallace 45, 1992 Clinton 369, 2016 Trump 304-306, 2020 Biden 306, 2024 Trump 312 (`test-ea/eras.test.ts`).
- Emblems (original one-colour drawings of the real motifs): Democratic rooster, Republican eagle with arrows, Socialist hand and torch, Socialist Labor arm and hammer, Communist hammer and sickle, Prohibition camel (1952 and 1960 only; it came later). No emblem where I couldn't confirm one (Progressive 1948, American Independent, Perot, unpledged). No slogans.
- **Data fix**: Maryland, Florida, Missouri and Virginia were wrong in 1960/1968/1992 (Nixon "won" MD and MO in 1960). State rows now come from the official returns (`tools/decades/data/s*-official.csv`), Baltimore City is rebuilt, and other off states' counties are scaled (`official()` in `counties.py`). The 1932-1952 county estimates still use the old 1960 pattern; a rebuild picks up the fix.
- Old links/saves with a past decade and today's untouched parties get that era's parties on load (`store.ts`), since each world's model is fitted to its own slate.
- Phase 3 (Advanced mode) is scheduled for 12:20 AM; it schedules Phase 4, which schedules the Android app.

## 2026-12-03 (night, later) · Claude
- **Dark mode switch** beside the theme picker (`DarkToggle` in `App.tsx`) and `dark on|off|auto` in the terminal. Prefs gain `dark: "auto" | "on" | "off"`; `resolveTheme(pick, osDark, mode)` picks the half of a pair: `night` variants (Glass, Material, Adwaita, Fluent) and the new `pair` field (Ballot <-> Ballot dark, used only when switched by hand, so picking Ballot on a dark device still shows Ballot). Switching back to what the device shows returns to "auto". Themes with one shade disable the switch (`hasDarkMode`). Tests in `test-ea/dark.test.ts`.
- **Scheduled**: once Phase 4 is done, the Android app (all themes reworked for phones). The note is carried in the phase chain's scheduled messages.

## 2026-12-03 (night) · Claude
- **Redmond's text is aliased.** `public/fonts/EAPixelSans-{Regular,Bold}.woff` is DejaVu Sans Condensed rasterized at 11 px with anti-aliasing off and traced into whole-pixel outlines (`tools/fonts/make-pixel-font.py`, licence beside the fonts). At exactly 11 px its edges sit on pixel boundaries, so it draws crisp everywhere (CSS can't turn ClearType off). Redmond forces 11 px on everything in the console (`themes-win.css`, end of file), so a new element with its own font size will look blurry there. Theme `localFonts` entries can now carry a weight. The tree's +/- boxes and the caption buttons are drawn in CSS pixels, not glyphs.
- **The map is dressed per theme**: `Theme.map.look` (`MapLook` in `themes.ts`) with an optional shadow or glow, a sheen (gradient stops), a texture (halftone, scanlines, grid, paper, hatch), a multiplied tint, the state border width, the coast line and `pixel` (drawn at 1 canvas px per screen px, shown pixelated). `MapView.tsx` paints them; every theme has one (e.g. broadsheet halftone on newsprint, blueprint grid, charter ink on parchment, civics crayon hatch, Aqua gel sheen and shadow, View glow, Redmond and Terminal pixels).
- Not checked: the hidden dark variants with a dark device (my test browser is light).

## 2026-12-03 (late evening) · Claude
- **View** is the first Aero look, back as its own theme: the old Aero rules in `themes-retro.css`, `themes-kit.css` and `themes-hig.css` now match `:is([data-theme="aero"], [data-theme="view"])`, and `fx.ts` gives it Aero's effects. Aero keeps the UX Guide rework in `themes-win.css`.
- **Redmond is closer to Windows 2000's MMC 1.2**: the frame's Console/Window/Help menus, then a rebar with the Action and View menus and drawn toolbar icons on one line; the tree pane has Tree and Favorites tabs and dotted lines; the selection goes grey when the tree loses focus; group-box captions sit on the etched line; settings pages are grey property pages with right-aligned 75 px buttons; everything is 8 pt Tahoma (theme size 11). **The Actions pane is gone** (it came with MMC 3.0); its actions are in the Action menu and a right-click menu.
- **Aqua is closer to Mac OS X 10.0**: a blue desktop, a 22 px pinstriped menu bar (bold app name, then the commands as menu titles), one pinstriped document window with gel window buttons and a centred title, recessed group boxes inside, centred gel tab segments, pop-up menus with the blue double-arrow cap.
- **Fluent is closer to Windows 11**: a 48 px title bar on Mica (app mark, caption-size title, subtle commands, caption glyphs), the content layer with its rounded top corner, a Segmented control and SelectorBar tabs with the accent pill, ComboBox chevrons, 4 px settings cards.
- Gotcha: when copying ea3 back to the repo, skip `routes/__root.tsx` too (ea3's copy lacks the repo's stylesheet links).

## 2026-12-03 (evening) · Claude
- **Three new themes** in `src/theme/themes.ts` with their CSS in `src/themes-win.css` (registered in `__root.tsx` and the build): **Redmond** (Windows 2000), **Aqua** (Mac OS X 10.0) and **Fluent** (Windows 11, with a dark variant `fluent-dark` that follows the device).
- **Redmond is a different layout**, `src/ui/redmond/RedmondApp.tsx`: a management console with a title bar, menus (File, Action, View, Help), a toolbar, a console tree (Scenario settings, Results, every state, Election night, About), the selected node in the centre pane and an Actions pane. To share pieces with it, `App.tsx` now builds `headJsx`, `extrasJsx`, `mapJsx`, `chamberJsx` and `aboutJsx` once. Scenario nodes open one ballot tab through the new `openBallotTab(id)` in `Ballot.tsx`; the ballot's own tabs are hidden inside the console.
- **Aero reworked to the Windows 7 UX Guide** (bottom of `themes-win.css`): glass only on the frame and the command bar, a white client area with group boxes instead of glass panels, the blue main instruction, links #0066CC/#3399FF, 75x23 command buttons with commit buttons on the right, command links for the night buttons, 11/7 px spacing and prose capped at 65 characters.
- **Infobox looks like an encyclopedia infobox now** (`Infobox.tsx`, styles in `ballot.css`): the title above the box, the date between previous/next election links, opinion polls line, winner's column in bold, map with its caption, and "President before election / Elected President". A **Match the theme** checkbox (`ea-ib-themed`) switches it to the theme's colours and fonts.
- All 13 languages. Not checked against a real Windows 2000 or Mac OS X machine, only the screenshots and guidelines.

## 2026-12-03 (afternoon) · Claude
Started the user's "massive update", in phases (they allowed one every 5 hours). **Phase 1, decades, is done:**
- **Decade setting** (`src/data/decades.ts`, Settings `decade`, absent = 2020s): 1930s, 40s, 50s, 60s, 90s, 2010s, 2020s and 2030s. Each decade sets the seats per state (exact census apportionment at 435; Huntington-Hill on that census's populations at other sizes), which places are states (48 before 1959, no DC electors before 1964), the Senate size and the starting point. That starting point is the decade's presidential election, by state and by county: 1932, 1940, 1952, 1960, 1992, 2016, 2024 and 2024.
- **Engine**: `Simulator.use(s)` swaps in a per-decade "world" (entities, VoteModel, seats). Past county votes come from `public/h/<year>.json` through `sim.history` (the geostore loads them). Each county's votes are shared among its precincts by population (`unitsIn`). Ideology caches are keyed by `baseline@decade`.
- **Real historic maps** for the 435-seat House: Lewis/UCLA district shapes mapped onto our precincts (`tools/decades/hist-cd.ts`) as `m/<ID>/r<n>-c<congress>.bin`, keyed `ID|n|real-c<congress>`. Seats elected at large (e.g. NY's 2 in the 1930s, all 8 of Alabama's in 1962) are won statewide (`atLargeSeats`); an all-at-large state shows one statewide district.
- **Computer-drawn maps** for every other decade, size and seat type are drawn (`tools/decades/premake-decades.ts`, about 3,200 new plans) and bundled as `mb/d<decade>-<group>.json` (`planGroup(..., decade)`).
- Data and sources: `tools/decades/README.md`. 1932-1952 county results are **estimates** (state result over the 1960 county pattern). The user chose "estimate now, swap in real data if they attach it".
- Ballot gets a Decade tab, the CLI a `decade` setting, and share links carry it as `e`. All 13 languages.
- **Next phases**: (2) parties per decade, presidential templates (2024, 2020, 2016, 1992, 1968, 1960, 1952, 1940, 1932), monochrome historic ballot emblems (the user chose the real emblems without racist slogans); (3) Advanced mode, issues by demographic; (4) the expanded map per decade (AK/HI as territories before 1959, the Philippines in the 1930s), checks and polish.

## 2026-12-03 (later) · Claude
- **Real-time election night is now the normal page with results coming in**, not a separate overlay. `src/ui/live/live.ts` holds the clock (same `ea-live` storage, now with `on`) and `liveRun(run, now)`, which turns the night's count at the current minute into an ordinary `RunResult`: electors only from called places, vote shares as counted, `EntityResult.live` = `open | counting | called` and `liveIn` = share counted. `App.tsx` swaps that run into `RunCtx` (with `RunInfo.live = { night, now }`), so the map (pan, zoom, click a state, counties, districts), state pages, tallies and the Terminal theme all follow the count. The broadcast still gets the projected run (it's wrapped in its own provider).
- `useLiveNow` only re-renders the page when a batch arrives or a call is made, not every second. `LiveBar.tsx` is the strip at the top (clock, latest news, pause/speed/skip/start over/leave). Open-poll places are blank on the map (`entityFill`), skipped in Closest races and the county layer; the seat bar shows unprojected electors as a grey remainder.
- Terminal: `live`, `live off|pause|skip|restart|end|speed <n>`; the status line shows `[Live] clock speed`.
- Gotcha I hit: never call a hook after `&&` (`hiddenFor(useMystery(), ...)` crashed once a condition went in front of it).

## 2026-12-03 (night) · Grok
- Anchors are redrawn in `src/ui/night/cv/people.ts`: a skull under a key light (jaw, lids, a mouth that opens), hair that sits on the head, and a tailored jacket. Women at the desk wear a necklace instead of a tie. Poses, outfits and uploaded photos are unchanged.

## 2026-12-03 · Claude
- **Neural voices are faster** (`src/tts/neural.ts`): Kokoro runs in a module worker built from a string (`WORKER`), on WebGPU (fp32) where there is a graphics adapter, otherwise WebAssembly (q8). Lines are made a sentence at a time (`sentences()`), queued with wanted-now lines first, and the night prefetches its next three captions (`prefetchLine` in `Night.tsx`). Falls back to the old on-page loader if the worker can't load. Tested with a stand-in model; the real model still can't be reached from my sandbox. WebGPU downloads the larger fp32 model (about 330 MB, once).
- **Mystery** (`src/state/mystery.ts`): a checkbox beside the night buttons (and `mystery on|off` in the terminal) hides the headline, ticket cards, map and tallies behind a notice until the broadcast or the real-time page reaches the end of the night. A reveal belongs to one result (`RunInfo.key` = settings + resimulation count), so new settings or Resimulate hide it again.
- **Real-time election night** (`src/ui/live/Live.tsx`): the same night as the broadcast (same seed and polling miss) as a live results website: a minute of night per real minute, speeds up to 120x, skip to the next update, start over. The clock is kept against real time in `localStorage` (`ea-live`), so the count carries on while the page is closed. In the Terminal theme it is plain ASCII text (`live` command).

## 2026-12-03 (later) · Grok
- Neon Stream can say "Giga." when the news is good: a big state, an upset, a nail-biter, a lead change, a flip, or a win for its side. It is one of the lines for that call, never the line for bad news, and never a routine safe state. All 13 languages.

## 2026-12-03 (later) · Grok
- Neon Stream no longer laughs at a routine call (a safe state, the first call, or a batch). Laughs stay on big calls, upsets, nail-biters and a win for its side. An upset against it is still just a nervous chuckle.

## 2026-12-03 · Grok
- Neon Stream laughs on calls that go its way (chuckle on a safe state, a real laugh on a big or shocking call, a bigger one when its side wins). Clips are CC0, in `public/night/laugh-*.ogg`, chosen in `src/ui/night/laugh.ts`. They play while the night is running at 2x or slower, including over a rendered video.
- Not done: the owner asked for laughs ripped from the Real American YouTube channel. That audio is copyrighted and the hosts have to stay fictional, so it was not used.

## 2026-12-03 · Grok
- Terminal keyboard sound is a real IBM 5150 buckling-spring click (press, then release), public domain, in `public/tty/{key,space,enter,back}.ogg`. The old synthesized click is gone. `sound on|off` still works.
- `onTtyRun`'s cleanup now returns nothing, so `npm run typecheck` passes again.

## 2026-12-02 (late) · Claude
- Terminal theme font is **BigBlue Terminal Plus** (VileR, CC BY-SA 4.0), served from `public/fonts/` and loaded by `applyTheme` via `localFonts`. Use it at multiples of 12px.
- Typing sounds in the terminal (`src/ui/tty/keys.ts`, Web Audio, `sound on|off`); clicks and function keys type their command out before running it (`ttyRun`).

## 2026-12-02 (night) · Claude
- **Terminal theme is now a full text console** (`src/ui/tty/`): `App.tsx` renders `TerminalApp` instead of the page when the theme is `terminal`. Command line on the left (`ui/Cli.tsx`, app mode adds results/state/canvass/zoom/resim/theme/lang/night/infobox/about), ASCII map on the right (`tty/AsciiMap.tsx` rasterizes the state shapes into characters `# % + :` by margin), ASCII frames (`tty/Frame.tsx`), black background. **Rule: only plain ASCII characters in this theme** (run text through `ascii()`).
- Every image upload has a **Paste image** button (`ui/PasteImage.tsx`).
- Polling miss is signed, −20 to +20 (`Ui.miss`, saved as `pmiss`).

## 2026-12-02 (evening) · Claude
- Election night: the randomizer is now a **polling miss** (0–10 pts, correlated national/lopsided/regional/state error; `src/engine/night.ts`, `Ui.miss` in `Night.tsx`).
- **Voices:** neural English voices (Kokoro, loaded from a CDN on demand; `src/tts/neural.ts`), a different device voice per host (`src/tts/device.ts`), speakers built in `cast.tsx` (`speakerOf`).
- **Hosts:** Customize > Hosts renames and regenders any look's hosts (`crew()`/`member()` apply the edits). Lines that name hosts use `{h0}`–`{h2}`; job titles have `.f`/`.m` forms.
- **Neon Stream:** crashout and excitement meters (`src/ui/night/meters.ts`, drawn in `cv/streamers.ts`) with scripted outbursts; "Bad news for Ray Coper" when North Carolina goes right.
- **Many more lines** for every look (`nv.*` keys, all 13 languages).
- Tests: my full suite is now in `test-ea/` (run with `node --experimental-strip-types --test "test-ea/*.test.ts"`), 92 passing.
- Not verifiable here: neural voices loading end to end (my sandbox can't reach the CDN). The published Claude preview blocks the download by design and falls back; the deployed app should load them.

## 2026-12-02 · Claude
- Added `AGENTS.project.md` (how Grok and Claude share this repository) and this log.
- Added `CLAUDE.md` so Claude also follows `AGENTS.project.md`.
- No app code changed.
- State of `main`: the "Export from Grok" commit, which already includes the per-look
  broadcast teams, layouts and projection cards, and Grok's newer share-link and infobox work.
