# Electoral Abomination (rebuild)

**Documentation:** [docs/](docs/README.md): a user guide for every feature, and how the code works.

Interactive simulator for the US House, Senate and Electoral College: eight preset house
sizes (50 to 100,000), five electoral systems, editable parties on a three-axis ideology
model, and premade district maps: the real 2024 districts at 435 seats, and maps drawn from
~164,000 precincts (slight lean toward each state's 2021 redistricting party) for every other
size, plus maps for the 57 Expanded-US places from their own precinct equivalents.

## Languages and themes

Twenty-one languages: English, Spanish, German, French, Italian, Russian, Hebrew (right to left),
Latin, Old English, Korean, Japanese, Tagalog, Hawaiian, Chinese, Portuguese, Dutch, Scots,
Cherokee, Jamaican Patois, Gullah and AAVE. Chinese has two switches beside the language: Pinyin
(the Mandarin catalog in tone-marked romanization, instead of characters) and Chinese numerals
(〇一二三, with 十百千万, 点 for the decimal, and the mathematical signs ＋ － ％) instead of
Arabic digits. Both start off, so a Chinese browser still gets 中文 with ordinary digits. An old
choice of Pinyin as its own language, or `?lang=py`, becomes Chinese with the Pinyin switch on.
`src/i18n/en.ts` is the source catalog; every other language in `src/i18n/<lang>.ts`, and the
Pinyin reading in `src/i18n/py.ts`, must have the same keys, plural shapes and `{placeholders}`
(`test-ea/i18n.test.ts` checks this, and the type checker catches a missing key). Plurals use
`Intl.PluralRules`; numbers and percentages use each language's locale. Latin can show its text
in inscription capitals with interpuncts (V for U, I for J). That switch starts on. Turning it
off leaves the catalog's own spelling, and county names and the names people type follow it
(their edit fields keep what was typed). A second switch, also on at first, writes Latin's numbers in
Roman numerals (vinculum above 3,999, S for halves); off, they are Arabic digits.
Place names live in `src/i18n/places.ts`; built-in party names follow the language until
the user renames them. The language is picked from the browser, `?lang=xx`, or the masthead
picker, and kept in localStorage with the theme.

Twelve themes, each with its own fonts (Google Fonts, loaded when picked), background, layout
and colours: Ballot (and Ballot at night, used by "Match device" in dark mode), Election
night, New York (styled after a newspaper's election results page), Decision Maker (styled
after a data desk's results page), Broadsheet, Blueprint, Terminal, Charter, Civics class,
High contrast and Encyclopedia (an encyclopedia election article: white page, serif headings with
hairline rules, grey and blue buttons, wikitables, and the settings as an infobox on the right). Each theme also presents the settings its own way, with the same controls
everywhere: stacked contests, tabs (one contest at a time) or folding sections (`ballot` in
`src/theme/themes.ts`), and its own option styling: ovals, lit pills, toggle boxes, radio
rows, a newspaper index with leader dots, tick boxes, `( )`/`(*)`, lettered quiz circles or
big bordered rows. Colours, fonts, settings mode and the canvas colours for the map and
charts are in `src/theme/themes.ts`; layout, backgrounds and details per theme are in
`src/themes.css`.

## Opening a state, party symbols, the Terminal theme

Each theme decides what clicking a state or district does (`open` in `src/theme/themes.ts`):
Ballot, Ballot at night and Blueprint zoom the map in place; the others open the place's own
page (`src/ui/StatePage.tsx`: results table, balance of power, the zoomed map, districts and a
county table) with their own entrance: a plain page (New York, Decision Maker, High contrast),
a page turn (Broadsheet), an unrolling scroll (Charter), a flipped notebook page (Civics
class), a loading gauge (Terminal) or a colour wipe (Election night). Decision Maker also
shows a results table when you hover a state, and moves the chamber choice to race pills at
the top (`moved` in the theme).

A party can have a symbol (open its row → Party symbol): any uploaded image is turned into a
one-colour shape (`symbolMask` in `src/state/pictures.ts`) and drawn in the party's colour,
or white on its coloured tile. Default marks are the same kind of mask, filled with the party colour.

Terminal is a Linux text-console application: one console font (headline and title at
VT100 double height), blue screen, double-line boxes, a cyan bar on the current choice,
grey dialogs, and a function-key bar that also answers the real keys (F1 help, F2 setup,
F3 map, F4 results, F5 resimulate, F6 hide or show the settings, F8 undo, F9 reset, F10,
Esc or q to go back). Parties are drawn in the
16-colour console palette, bright for a clear lead and dim for a close one.

There is also a separate Linux TTY program in C, `tty/`, which needs only a terminal: `./ea`
for the full-screen setup and `./ea run` for one printed election. It is the state-level
model (no precincts). See [tty/README.md](tty/README.md).

## Hiding the settings, Resimulate, wide screens

The masthead has **Hide settings** / **Show settings** (remembered with the language and theme
in `ea-prefs`); with the settings hidden, the results take the whole width and a **Show
settings** button sits where the ballot was. **Resimulate** cleans up the saved settings
(`resimulate` in `src/state/store.ts`) and reruns everything from scratch, forgetting every
fitted district, county and precinct (`Simulator.reset`).

From 1900 px wide every theme spreads into columns: settings, map and results side by side
(the themes with the settings on the right keep them there; New York, Charter and High
contrast keep their settings bar and put the map beside the results). Checked at 1920×1080,
2560×1080 and 3440×1440 with the settings shown and hidden (`tools/wideshots.mjs`).

## Counties and precincts follow ideology

Below the state, every area votes by its own ideology position (`Simulator.areaIdeology` and
`fitAreas`): districts, counties and precincts are each placed between the two big parties by
their own 2024 vote, nudged progressive or traditional by density, fitted to their own 2024
result, and then re-balanced so they add up to the statewide vote. A party is strongest where
its kind of voter lives. (Counties and precincts used to share out every third party by the
area's 2024 "other" vote, so a far-right party could sweep a Democratic county that happened to
have had a strong left-wing third party.) A new party's strength in a state is the state's own
third-party openness held within one logit step of the typical state (`NEW_PARTY_BAND` in
`src/engine/votes.ts`), so a state with no third-party vote on record (New York in the 2024
data) or one unusual year (Wyoming's 2026 House race) doesn't decide it. `test/accuracy.test.ts`
pins this down.

## Election night

In President mode, **Watch election night** opens a simulated broadcast of the count in a
strict 16:9 picture (laid out at 1920×1080 and scaled to fit, letterboxed; `src/ui/night/`).
The night runs from 6 PM to 2 AM Eastern: polls close state by state at their real Eastern
times, each state's count climbs in batches to 100%, and the counted vote leans the way early
votes, election-day votes and late mail lean until the count finishes
(`src/engine/night.ts`). A state is projected only when its outcome can no longer change
(safe states at poll closing), so projections are never wrong.

The picture is a 3D studio drawn on a single canvas (`src/ui/night/cv/`): the national map laid on
the floor (just-projected states stand up out of it), a magic wall with the state being talked about,
Theo the data analyst at the wall, the anchor desk, an LED back wall, light pylons and moving beams.
`three.ts` does CSS-style 3D (the same camera and element transforms the studio used to have in CSS)
and draws each surface as a texture cut into triangle strips, which looks like true perspective;
`studio.ts` paints the set and the people (`people.ts`, from the same SVG drawings), `hud.ts` the
graphics over it, `particles.ts` the confetti and fireworks. The camera flies between a wide shot, the
wall, the floor map and the desk, following whoever is speaking. With **Expanded America** on, the
floor map, the rising states and the wall include the 57 extra places. Over it: the electoral vote
race, the clock, the lower third, the results crawl, the **Theo Cam** (his face, up close, with a
coffee counter) and the projection graphics: a big tilted panel that flies in with the race on a tab,
a "projected winner" banner, the winner's name in huge type, party and flip tags, the portrait with a
check mark and the network strip; several calls at once share one panel, a column per winner. What is
on screen at each minute is a pure function of the minute (`plan.ts`), and the animations run on the
picture's own clock, so the live picture and a pre-rendered video are drawn by the same code.

**Customize** (in the broadcast controls) takes a network logo, which replaces the network's name
on screen (the corner bug, the anchor desk and the strip under the projection graphics), and a
picture for each presenter (Marion, Theo and Rosa), used as just the head (cropped into the face's
oval, on the drawn body) or as the whole figure (fitted where the presenter stands; a picture with a
transparent background makes a cut-out). Theo's picture appears in the Theo Cam too.

**Pictures stay in this browser.** Uploaded pictures (candidates, party symbols, the logo and the
presenters) are kept in this browser and stored on the server under an id. A share link ends
`~p~` plus that id, and opening it loads the same pictures.

**Default party logos** (`src/data/logos.ts`) are listed for every party in every template, from
files on Wikimedia Commons with their licences (credits under the template picker). The pictures
are imported with `node tools/import-logos.mjs <logos.json>` into `public/logos/<id>.webp`; a party
with a logo shows it in full colour where its symbol goes, unless a symbol has been uploaded.

**Aero's icons** are Microsoft's own from its published samples (MIT), Farm-Fresh Web Icons by FatCow
(<https://www.fatcow.com/free-icons>, CC BY 3.0) and Oxygen icons, copyright KDE
(<https://develop.kde.org/frameworks/oxygen-icons>, LGPL 3 or later), with a few of our own.
`tools/icons/aero/SOURCES.md` lists each one.

**The other system themes' icons** (`tools/icons/sets/SOURCES.md` lists each one): Material Symbols and Material
Icons by Google (Apache 2.0), Android 4.3's own from LineageOS and the Android Open Source Project (Apache 2.0),
Fluent UI System Icons by Microsoft (MIT), Windows 8.1's app bar font from Microsoft's WinJS (Apache 2.0),
Framework7 Icons (MIT) for Liquid Glass, Oxygen (LGPL 3 or later) for Aqua, and Microsoft's Visual C++ samples (MIT)
for Redmond. Fonts are credited in `public/fonts/README.md`.

**Set up**, on Aero's Quick Access Toolbar and in the application menu, opens a Windows 7 setup wizard
(`src/ui/Wizard.tsx`): chamber, decade, rules, size, places, starting point and parties,
applied only when you click Finish.

**Pre-render** draws the whole night ahead of time, frame by frame, and encodes it into a video
(WebCodecs: H.264 in MP4, or VP9/VP8 in WebM, with small muxers in `cv/mux.ts`; MediaRecorder in slow
motion where WebCodecs is missing). It then plays back perfectly smoothly however slow the device is
at drawing, with the same controls (speed, seeking, previous/next moment), and **Save video**
downloads it. Quality: 540p at 24 fps, 720p or 1080p at 30 fps; it takes a few minutes. With the
voice on, the video holds on each line for as long as it takes to read, and the lines are played at
their times during playback (the voice isn't in the file). Changing the scenario, the night, the
language or the theme marks the video as out of date.

Reactions (`nightScript.ts`) are picked from what happened: poll-closing countdowns, first
votes, mega calls (25+ electoral votes), landslides, photo finishes (a heart monitor across the
picture), states flipping from 2024, upsets against the scenario, third-party wins, lead
changes, the presidency (rays, confetti, fireworks) and no majority (alarm, Theo faints). Each
comes with a stamp, effects (`fx.tsx`), poses for Theo and the desk, and a line.

Every line has several versions (four for the ones said once a night, seven for the ones that
come back all night, in every language), and each night shuffles them so none repeats before the
others have been used; in the quiet stretches Marion makes small talk with Theo and Rosa.

**Lighter effects** turns off the moving lights, LED columns, glows and vignette, draws the picture
at a lower resolution and caps the confetti. It switches on by itself if the live picture runs below 24
frames a second; below 20 the controls suggest pre-rendering.

Captions are always on. Tick **Read captions aloud** and they are read: by the device's own natural
voices where it has one for the language (the Web Speech API, `src/tts/device.ts`, a different voice
for each presenter where there are several), otherwise, or when **Built-in voice** is picked, by the
voice built into the page (`src/tts/`): a small formant synthesiser with letter-to-sound rules for these languages: English,
Spanish, German, French, Italian, Russian, Hebrew, Latin (classical pronunciation: hard C and G, V
as w, AE as "ai", Roman numerals read as Latin numbers), Old English (sc as "sh", soft c and g by
front vowels, voiced f/s/þ between vowels, stress on the root), Korean (Hangul split into its
letters, with liaison and nasalisation), Japanese (kana, with the broadcast's kanji read from a
list in `src/tts/jaDict.ts`; は and へ as particles), Tagalog and Hawaiian (the ʻokina a glottal
stop, the kahakō a long vowel, stress on the next-to-last mora). Numbers and clock times are read
the local way (오후 아홉 시 삼십 분, にじゅういちじ さんじゅっぷん, alas nuwebe y medya, hola ʻeiwa).
The voice is shaped to sound less robotic: a glottal pulse with jitter, shimmer and a little
vibrato and breath; phrases that start high and drift down, a pitch accent on stressed syllables,
commas that lift, questions that rise and statements that fall; phrase-final lengthening and
formants that glide between sounds, loudness that follows stress, pitch that dips through voiced
consonants and starts high after voiceless ones, a slow irregular wander in pitch, and a soft studio
room (a short reverb and gentle EQ) instead of a dry signal. While a line is
spoken at 2× or slower, the clock waits for it.

The **polling miss** (−20 to +20 points, 0 by default) treats your scenario as the polls and sets
how far, and which way, the real result lands from them: below 0 toward the left-hand of the two
leading parties, above 0 toward the right-hand one. Polls miss together: the whole country moves by
the miss, and around it a "lopsided" error under- or overstates how one-sided each state is, each
region shares an error, and each state adds a smaller one, all in proportion to the miss (so the
same miss scatters differently from night to night). At 0 every state ends exactly on your
scenario; about 3 points either way is a typical presidential miss, enough to flip a close race. The
count itself always comes in in uneven batches with early and late shifts. Each night has a
number: the same number and miss give the same night; **Re-roll** picks another. Play, pause, restart, speed
(½× to 16×), a scrubbable timeline, previous/next moment and full screen are under the
picture; with reduced motion on, the night doesn't start by itself. It plays live in the page
or as a pre-rendered video. `test/night.test.ts` checks that the count only
rises, ends on the night's own result (the scenario at 0), repeats with the same number and
never projects wrongly; `test/tts.test.ts` checks the voice.

## Presidential tickets and the coalition builder

With the Electoral College chosen, each party gets a ticket (`src/engine/tickets.ts`,
`src/ui/Tickets.tsx`): presidential and vice-presidential names, a picture for each (kept in
this browser and, through the share link, from the server), a home state
for each (+3 points there for the top of the ticket, +1 for the running mate) and a
divergence of up to ±0.5 from the party on each axis (the running mate counts a quarter).
The headline and the candidate cards use the ticket names. In the House, the coalition
builder (`src/ui/Coalition.tsx`) adds up any parties you pick against the majority and lists
the smallest coalitions that win (fewest parties, then the barest majority).

## Layout

```
src/
  engine/        pure TypeScript, no DOM: runs in the browser, a worker, or Node tests
    types.ts       shared types (Settings, EntityResult, DistrictResult, …)
    apportion.ts   Huntington–Hill (divisor bisection) + size rules (Wyoming, cube root, 1 per 30k)
    votes.ts       anchored spatial vote model; district positions + fitted constants
    districts.ts   statistical districts (fallback before maps are drawn; non-US places)
    allocate.ts    D'Hondt / Sainte-Laguë / largest remainder, thresholds, plurality
    simulate.ts    Simulator: runs a scenario for every place; drawn-district hookup
    geo.ts         county + precinct-unit decoding, polygon helpers
    premade.ts     binary format of the premade plans (public/m/<ID>/<n>.bin), decode to a Plan
    redistrict.ts  precinct graph (split large precincts into pieces), recursive
                   spanning-tree districting with county/core weights, balancing and
                   polishing passes, best-of-N maps, gerrymander choice; unit-level
                   swings, district aggregation
    topojson.js/ts TopoJSON decoder (feature, mesh)
    math.ts        inverse normal, Halton sequence, hash
    defaults.ts    default settings
  i18n/          translations: core.ts (t(), plurals, numbers, Latin numerals), en.ts source
                 catalog, one file per language, places.ts place names
  theme/themes.ts  theme colours, fonts and canvas colours; applied as CSS variables
  data/
    base.ts          states, DC, 57 Expanded-US places; built-in parties (generated)
    redistricting.ts who controlled 2021 redistricting in each state
    midterm2026.ts   2026 House vote by state (The Green Papers, unofficial, read Dec 1, 2026)
    expandedGeo.json shapes for Expanded-US places (from the original app)
    expandedMap.json the same, projected into the map frame with inset boxes
  state/
    store.ts       settings store, undo, localStorage, base32 share links
    pictures.ts    uploaded pictures: shrinking, symbol masks, and the shared picture pack
    geostore.ts    county/precinct loading (page-relative paths), Expanded-US units,
                   premade plan loading and cache
    hover.ts       shared map state: hovered/zoomed district, state colouring
  ui/              React components: App, Ballot, Parties, Summary, MapView (canvas
                   camera: fly-to zoom, pan/pinch, id-raster picking and borders),
                   GeoMap (national layers, Expanded US, the open state's districts or
                   precincts), StatePanel (state vote, district list, ladder, ideology),
                   IdeologyChart, Hemicycle (hover + full screen), Canvass
  main.tsx, styles.css (base), themes.css (per-theme layout and backgrounds)
tools/
  extract-old.mjs   dumps the original app's data (needs the old source) → tools/old-data.json
  gen-data.mjs      writes src/data/base.ts from tools/old-data.json
  prep-geo.ts       builds public/geo.json (county shapes, 2020 pop, 2024 county votes)
  prep-precincts.ts builds public/p/XX.json (precinct units) and public/g/XX.json (shapes)
  prep-adjacency.ts adds precinct adjacency (shared borders, county seams, islands) to p/XX.json
  prep-expanded.ts  projects the Expanded-US places → src/data/expandedMap.json
  premake.ts        draws every premade plan (all preset sizes, both apportionments) → public/m
  real-cd.ts        the real 2024 districts (Census cd119) as premade plans → public/m/<ID>/r<n>.bin
  bundle-plans.ts   packs the plans into one file per House setting → public/mb/<group>.json
                    (served as m/<group>.json; the host allows 512 files and text types only)
  prep-xunits.ts    Expanded-US units: Elections Canada polling divisions + 2021 poll results,
                    Census TIGER county subdivisions, geoBoundaries, Kontur Population → p/, g/
  xlean.ts          party lean for Expanded places with no election data (used by prep-xunits)
  shp.ts            minimal shapefile/dBASE readers for the prep tools
  bench-plan.ts     times one state's plan and reports balance, splits, contiguity
  uitest.mjs        Playwright check: map, state zoom, district list, chart, Expanded US
  serve.mjs         tiny static server for dist/ (npm run serve)
  xplaces-check.mjs Playwright: opens every Expanded-US place and screenshots its districts
  xlayout.ts        the Expanded map's inset boxes, shared by prep-expanded and prep-xunits
test/
  engine.test.ts    apportionment, vote model, systems, chambers, speed
  geo.test.ts       county/precinct data, district balance, 312–226 EC, district ideology
typecheck/          tsconfig + minimal React type stand-ins used for strict type checks
build.mjs           esbuild bundle + CSS; copies data and map bundles into dist/
package.json        dependencies and npm scripts
index.html, DESIGN.md
```

## Build and run

Needs Node 22.6 or newer.

```
npm install
npm start                 # builds dist/ and serves it at http://localhost:8080
```

Or step by step:

```
npm run build             # → dist/ (index.html, assets/, geo.json, p/, g/, m/)
npm run serve             # any static server works; the app fetches its data, so file:// won't
npm test                  # Node tests (engine, maps, vote model)
npm run typecheck         # strict TypeScript check
```

The download also includes a ready-built `dist/`: `npm run serve` (or any static server
pointed at `dist/`) runs it without building. To publish it, upload the contents of
`dist/` to any static host.

## Regenerating the data (public/)

Download into `not-for-vercel/` (Vercel does not upload that folder):

- `counties-ct.json`: https://cdn.jsdelivr.net/gh/growella/us-counties-10m-topojson@main/data/us-counties-hb-with-ct-planning-regions.json
- `2024_US_County_Level_Presidential_Results.csv`: https://raw.githubusercontent.com/tonmcg/US_County_Level_Election_Results_08-24/master/2024_US_County_Level_Presidential_Results.csv
- `co-est2024-alldata.csv`: https://www2.census.gov/programs-surveys/popest/datasets/2020-2024/counties/totals/co-est2024-alldata.csv
- `precincts/XX.topojson.gz` for every state: https://int.nyt.com/newsgraphics/elections/map-data/2024/national/XX-precincts-with-results.topojson.gz

```
node --experimental-strip-types tools/prep-geo.ts <data-dir> public/geo.json
node --max-old-space-size=6000 --experimental-strip-types tools/prep-precincts.ts <data-dir>/precincts public/geo.json public
node --max-old-space-size=6000 --experimental-strip-types tools/prep-adjacency.ts public
node --experimental-strip-types tools/prep-expanded.ts
# real 2024 districts: cb_2024_us_cd119_500k from www2.census.gov/geo/tiger/GENZ2024/shp/
node --max-old-space-size=6000 --experimental-strip-types tools/real-cd.ts <cd119 dir> public
# Expanded-US units (see the header of tools/prep-xunits.ts for every download)
node --max-old-space-size=7000 --experimental-strip-types tools/prep-xunits.ts <raw dir> public
# every premade map, in shards (one per core)
node --max-old-space-size=3500 --experimental-strip-types tools/premake.ts 0 2 &
node --max-old-space-size=3500 --experimental-strip-types tools/premake.ts 1 2
node --experimental-strip-types tools/bundle-plans.ts
```

Expanded-US sources: Elections Canada (2021 polling divisions via ftp.maps.canada.ca;
44th general election poll-by-poll results), US Census Bureau TIGER 2023 county subdivisions
(Puerto Rico, Virgin Islands, Guam, Northern Mariana Islands, American Samoa), geoBoundaries
gbOpen (Japan ADM2, South Korea ADM3, North Korea ADM2, Philippines ADM3, Cuba ADM2,
Venezuela ADM2, Greenland ADM1, Mexico ADM1 states and ADM2 municipios, Dominican Republic
ADM1/ADM2, Haiti ADM1/ADM3, Jamaica ADM1/ADM2, the Bahamas ADM1/ADM2; CC BY / ODbL as listed
per file), Kontur Population 2023
(H3 hexagons, CC BY 4.0, via HDX). The map view of an expanded place draws level-1
divisions as counties and level-2 as precincts (Canada: StatCan economic regions and
census subdivisions, not the 293 census divisions; Greenland: municipalities only;
Mexico: each state is its own place, and its municipios are both the county and the
precinct; the Dominican Republic, Jamaica and the Bahamas use the next admin level
as precincts, Haiti its communes; American Samoa and the US Virgin Islands from the
TIGER shapes already on the map). Mexican decade populations are the 2020 census
scaled by Mexico's national population, not each state's own historical census, and
the leans are modelled.
Cities, towns and roads are Natural Earth 1:10m (public domain), toggled from the
map and not part of a scenario. Votes stay on the existing units; district plans are
not rebuilt.

## How districts are drawn

The method of the 393-seat Arkansas map. Precincts are joined where their shapes share
a border (or come within ~1 km across a county seam; islands link to the nearest
precinct). A precinct holding more than 4–15% of a district (finer for fewer districts)
is cut into equal pieces that share its people and ballots. Each region is split along a
random spanning tree (Kruskal on noisy weights: +1.6 across a county line, −1.2 inside
one precinct, −0.5 between two strongly Democratic precincts) into two connected parts
sized for whole districts; among balanced cuts from many trees the step keeps the one
that splits the fewest counties with the shortest border. Blocks of up to eight districts
retry their parent cut when a part can't be split evenly; a big region that can't be
halved asks its parent for another cut. A balancing pass re-splits neighbouring pairs,
a polishing pass hands single precincts across borders, and the best of up to 8 candidate
maps is kept (fewer for big states). The 2021 map-drawing party chooses among the few
tidiest cuts, and among the candidate maps, the ones worth most seats on 2024 votes.
At 435 seats every district is within 2% and contiguous; at 393 Arkansas seats within
about 4.5% (the reference map: 4.96%).

Sources: US Census Bureau (shapes via us-atlas; 2020 population estimates base),
tonmcg county results, The New York Times 2024 precinct results (cite them if you publish).

## Building the apps

The Mac app, the Android APK and the desktop app (Windows, macOS, Linux) can be built with a graphical builder: double-click the launcher for your system in [`tools/builder/`](tools/builder/README.md), or run `npm run builder`.
