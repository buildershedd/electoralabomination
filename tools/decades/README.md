# Decades: data and how it is built

Everything the decade setting (1930s-2030s) uses, and the scripts that build it.

## Sources
- `data/seats.csv`: House seats per state after the 1930-2020 censuses (Wikipedia, "United States congressional apportionment").
- `data/pops.csv`: census populations 1930-2010 (Wikipedia, "List of U.S. states and territories by historical population").
- `data/est2025.csv`: Census Bureau July 2025 estimates and the 2020 census (Wikipedia, "List of U.S. states and territories by population").
- `data/proj2030.json`: the 2030s. Each state's 2020 census grown at its April 2020 - July 2025 pace to April 2030, then Huntington-Hill at 435. The result matches the published forecasts (Brennan Center, January 2026) except for four one-seat differences.
- `data/s1932.csv`, `s1940.csv`, `s1952.csv`: presidential votes by state (Wikipedia election articles, "Results by state").
- `data/extra.csv`: Alaska, Hawaii and DC for 1960-1992, which the county file lacks (Wikipedia).
- County results: 1960, 1968 and 1992 from `jrnold/qss-data` (`data-raw/csv/elections.csv`); 2016 and 2020 from `tonmcg/US_County_Level_Election_Results_08-20`. Both are on GitHub.
- `data/s1960-official.csv`, `s1968-official.csv`, `s1992-official.csv`: official returns by state (Wikipedia election articles, "Results by state"; they add up to the national totals). Where a state's county rows don't add up to its return (Dade County 1960, St. Louis City, Virginia's independent cities), `official()` in `counties.py` scales its counties' D, R and other votes to it. The state table uses these returns; Alabama 1960 keeps the county figures, as its return counts electors.
- County results for 2000, 2008, 2012 and 2016 are written by `tools/results/counties.py` instead, from the MIT Election Lab's county returns; don't let `counties.py` here overwrite 2016.
- Baltimore City is corrected in 1960, 1968 and 1992 (`MD_OFFICIAL` in `counties.py`): the qss row is broken, so the city is the official Maryland result minus the state's other counties.
- County results for 1932, 1940 and 1952 are **estimates**. Each state's real result is laid over its 1960 county pattern. Real pre-1960 county data is only in paid or login-only sets (Dave Leip, ICPSR). If such data is added later, `counties.py` is the place to swap it in.
- Historic district maps: Lewis, DeVine, Pitcher and Martis, "Digital Boundary Definitions of United States Congressional Districts, 1789-2012" (UCLA), GeoJSON at `github.com/JeffreyBLewis/congressional-district-boundaries`. The Congresses used are the 74th (1935), 78th (1943), 83rd (1953), 88th (1963), 103rd (1993), 111th (2009) and 113th (2013). `data/real_districts.json` holds the numbered districts per state; a state's other seats were elected at large.

## Build
    python3 tools/decades/counties.py <hist dir> public          # public/h/<year>.json
    python3 tools/decades/gen-decades.py <hist dir> .              # src/data/decadeTables.ts
    node --experimental-strip-types tools/decades/hist-cd.ts <Lewis GeoJson dir> <congress> public   # m/<ID>/r<n>-c<congress>.bin
    node --experimental-strip-types tools/decades/premake-decades.ts <shard> <shards> [maxN] [decade] # computer-drawn maps the decades need (a decade: only that one's, for the 50 states)
    node --experimental-strip-types tools/bundle-plans.ts [decade]  # mb/d<decade>-<group>.json (a decade: only that one's, pointing at plans other bundles hold)

`<hist dir>` holds `res/` (this folder's `data/` plus `counties.json`, which is dumped from `public/geo.json`) and the two GitHub checkouts.

Computer-drawn maps for older decades are drawn on today's precincts and population. Past county populations exist only in login-only sets, so these maps balance today's population, not the decade's. The 435-seat House in the 1930s-2010s uses the real maps.

## The election years' own lines and results

An election the app starts from uses the lines it was fought on, not its decade's: `src/engine/raced.ts`.
Each district there takes its real result (`src/data/congress.ts`) and moves with its state's swing.

    python3 -I tools/results/congress.py <folder of Wikipedia pages> src/data/congress.ts
    node --experimental-strip-types tools/decades/hist-cd.ts <Lewis GeoJson dir> <congress> public   # 73 77 87 91 107 110 115 117 120
    node --experimental-strip-types tools/results/bundle-cd.ts   # public/mb/c<congress>.json
