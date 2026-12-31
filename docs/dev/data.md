# Data and maps

[Documentation home](../README.md)

## What is in `public/`

| Path | What it holds |
|---|---|
| `geo.json` | County shapes (TopoJSON, Albers USA), 2020 population, 2024 county presidential votes |
| `p/XX.json` | A state's (or Expanded place's) precinct units: county, position, population, ballots and votes, and adjacency |
| `g/XX.json` | Precinct shapes (TopoJSON) |
| `xd/XX.json` | Expanded places' level-1 ("counties") and level-2 ("precincts") divisions, with names and shapes |
| `m/`, `mb/` | Premade district plans; `mb/<group>.json` bundles them per House setting (served as `m/…`) |
| `pre/<year>/XX.json` | How each voting unit voted for president in 2008, 2012, 2016 and 2020 (`public/pre/LICENSE.md`; `tools/results/precincts-past.ts`, `-2020.ts`) |
| `h/<year>.json` | Historic results for the decades and past elections |
| `h/2008-cd.json`, `h/2012-cd.json` | How the real House districts of the year voted, which shapes their precincts (`engine/pastUnits.ts`, made by `tools/decades/cd-lean.ts`) |
| `w/seats-uk.json`, `-de`, `-jp`, `-kr` | The real constituencies' outlines, as lines two of them share (made from the precincts by `tools/gen-seats/`) |
| `w/cawk.json`, `w/seats-ca.json` | Canada's 343 ridings: each voting unit's riding, and the outlines (`tools/gen-ca/`, from Elections Canada's boundaries) |
| `reference.json` | Cities, towns and roads for the map (Natural Earth) |
| `settle.json` | Rural, suburban or urban class of every voting unit (one letter each) |
| `logos/` | Default party logos (`<id>.webp`, from Wikimedia Commons) |
| `cand/` | Candidate portraits for the past-election templates |
| `night/` | Election-night sounds (the studio audience's laughs and more) |
| `sfx/` | Sound effects |
| `fonts/` | Bundled fonts (W95FA, BigBlueTerminal, EA Pixel Sans) with their licences |
| `tty/` | Data for the TTY program |

How real a precinct is depends on the year. Counties, states and (for the House) districts add up to
the official results in every template; inside them:

| Election | Precincts |
|---|---|
| 2024 | the real precinct vote |
| 2020 | the real vote, moved onto 2024's precincts; fitted from the county in AL, AK, LA, VA and parts of ID, IN, KY, MI, MO |
| 2008, 2016 | the real vote, moved onto 2024's precincts; in 2008 fitted from the county in DC |
| 2012 | the same; fitted from the county in AK, DC, DE, MT, ND, SD, VT, WY |
| every other year, and the House and Senate races | fitted so their county and district totals are right |

The big folders (`mb/`, `g/`, `p/`, `xd/`, `h/`, `pre/`) are also published to GitHub Pages
(`buildershedd/electoralabomination-data`, under `v2/`), which the deployed site reads first. After
changing them, run `node tools/publish-data.mjs`; bump `v2` (and `.env.production`) when a format
changes.

## Sources

- US Census Bureau: county shapes (us-atlas), 2020 population estimates base, the real
  congressional districts (cd119 and historic maps).
- 2024 county presidential results: tonmcg's county-level results.
- The presidential vote by congressional district in 2008 and 2012: the Almanac of American Politics, by
  way of elliottmorris/politicaldata (MIT).
- 2024 precinct results: The New York Times precinct map data (cite them if you publish).
- 2008, 2012 and 2016 precinct results: Dave's Redistricting's voting-district data (CC BY-SA 4.0, not to be
  sold; see `public/pre/LICENSE.md`), `tools/results/precincts-past.ts`.
- 2006 and 2010 House votes by state: the Federal Election Commission (general-election columns; the fifty states).
- 2026 House vote by state: The Green Papers (unofficial).
- Expanded places: Elections Canada (2021 polling divisions and the 44th general election poll-by-poll
  results), Census TIGER 2023 county subdivisions (Puerto Rico, Virgin Islands, Guam, Northern Mariana
  Islands, American Samoa), geoBoundaries gbOpen (Japan, the Koreas, the Philippines, Cuba, Venezuela,
  Greenland, Mexico's states, the Dominican Republic, Haiti, Jamaica, the Bahamas), Kontur Population 2023.
- Cities, towns and roads: Natural Earth (public domain).
- Party logos: Wikimedia Commons, credited in the app.
- Australia's 2025 divisions and results (`w/auwk.json`, `w/seats-au.json`, `tools/gen-au`): © Commonwealth of
  Australia (Australian Electoral Commission), CC BY 4.0.
- France's 2024 constituencies (`w/frwk.json`, `w/seats-fr.json`, `tools/gen-fr`): data.gouv.fr, Licence Ouverte 2.0.
- France's 2024 results: Ministère de l'Intérieur, both rounds, Licence Ouverte 2.0 (`tools/results/france.py`).
- Canada's 2025 result and ridings: Elections Canada, Official Voting Results and Federal Electoral Districts 2025 (`tools/results/canada.py`, `tools/gen-ca/`). Contains information licensed under the Open Government Licence – Canada.

## The tools

In this repository:

| Tool | What it does |
|---|---|
| `tools/prep-reference.mjs` | Builds `reference.json`: cities and towns with population (`c`/`cp`, `t`/`tp`), and roads as runs with a class per run (`r`/`rt`: trunk, major, minor) |
| `tools/prep-admin.py`, `tools/xd-project.mjs` | Expanded places' divisions (`xd/`), projected onto the Expanded map |
| `tools/bundle-plans.ts` | Packs premade plans into one file per House setting (`mb/`) |
| `tools/dedupe-bundles.ts` | Keeps each plan once across bundles; repeats become `@<group>` pointers |
| `tools/decades/` | The decade tables (`gen-decades.py`), historic congressional districts (`hist-cd.ts`), and decade plans (`premake-decades.ts`) |
| `tools/demog/` | Demographic tables for Advanced mode |
| `tools/fonts/` | Font preparation |
| `tools/publish-data.mjs` | Pushes the big folders to the GitHub Pages data repository |

The original preparation tools (`prep-geo.ts`, `prep-precincts.ts`, `prep-adjacency.ts`,
`prep-expanded.ts`, `prep-xunits.ts`, `real-cd.ts`, `premake.ts`, `xlean.ts`, `shp.ts`) built the
county, precinct and plan data the first time; the commands and download list are in the main
[README](../../README.md#regenerating-the-data-public). Rebuilding everything takes several hours and
several gigabytes of memory.

## Map references

`reference.json` holds, per place, `c` and `t` (cities and towns as `[x, y, name]` in map tenths,
least important first) with `cp` and `tp` (population in thousands), `r` (road runs) and `rt` (a
class per run). `ui/maproads.ts` draws them: roads clipped to land, with casing and widths by class
and zoom; cities sized by population with collision-free haloed labels. Names go through
`featureName` for the current language (see [Translations](i18n.md#place-names)).
