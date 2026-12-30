# The engine

[Documentation home](../README.md)

Everything in `src/engine/` is pure TypeScript with no DOM, so it runs in the browser, in Node tests
and in the Mac app's JavaScriptCore.

| File | What it does |
|---|---|
| `types.ts` | Shared types: `Settings`, `PartyDef`, `EntityDef`, `EntityResult`, `RunResult`, tickets |
| `simulate.ts` | `Simulator`: runs a scenario for every place, hooks up drawn districts, counts precincts |
| `apportion.ts` | Huntington–Hill apportionment and the size rules (Wyoming, cube root, 1 per 30,000) |
| `votes.ts` | The anchored spatial vote model |
| `issues.ts` | Advanced mode's issue and voter-group model |
| `allocate.ts` | D'Hondt, Sainte-Laguë, largest remainder, thresholds, plurality |
| `districts.ts` | Statistical districts (before a map is loaded, and for places without one) |
| `redistrict.ts` | The precinct graph and the districting algorithm; unit-level swings |
| `premade.ts` | The binary format of premade plans, and decoding one to a `Plan` |
| `geo.ts` | County and precinct-unit decoding, polygon helpers |
| `borders.ts` | Edited state borders: moves, new and deleted states, the border map, flood fills |
| `handplan.ts` | Hand-drawn districts: figures, balancing, gerrymandering, flood fill |
| `night.ts` | The election-night count |
| `ballots.ts` | Ranked, two-round, approval and score ballots, and the single transferable vote |
| `odds.ts` | Simulate: the odds, ranges and average of 1,000 runs |
| `government.ts` | Who governs a hung House, and the talks |
| `tickets.ts` | Presidential tickets: home-state bonuses and divergence |
| `math.ts` | Inverse normal, Halton sequence, hashing |
| `defaults.ts` | Default settings and the house-size presets |

## Apportionment

Huntington–Hill: every state gets one seat, then seats go by priority pop / √(n(n+1)).
Implemented as a divisor method with geometric-mean rounding and a bisection search on the divisor,
so 100,000 seats cost the same as 435. The presets come from the size rules in `sizeRules`.

## The vote model

`votes.ts` is a spatial mixed-logit model anchored to real results:

- Each state is a cloud of quasi-random voters (a Halton sequence) around its ideology centre.
- A voter's utility for a party falls with the importance-weighted squared distance on the three axes,
  plus a per-state party constant α.
- The α's are fitted so the default parties reproduce the certified 2024 result exactly. Any change
  (moving, removing or adding a party, the two-party squeeze) then moves votes the way the spatial
  model says, starting from reality.
- Removing a party drops it from every voter's choice set: its voters go to whichever parties they
  are closest to.
- **Ideology only** drops the per-state constants: one national constant per party, each place on
  the line between the two big parties where its lean puts it. Expanded places always work this way.
- **A House year** (2006, 2010, 2026) fits the constants to each state's House vote that November.
- A new party's strength in a state uses the state's own third-party openness, held within one logit
  step of the typical state (`NEW_PARTY_BAND`), so one odd year doesn't decide it.

**Advanced mode** (`issues.ts`) replaces the axes: each place votes as a mix of voter groups, each
choosing by issue appeal (squared distance between stances and the group's preferences, weighted by
the era's importance and the user's weights) plus the place's party constants, fitted so the era's
default parties reproduce the place's result.

## Below the state

Districts, counties and precincts each vote by their own ideology position (`areaIdeology`,
`fitAreas`): placed between the two big parties by their own 2024 vote, nudged progressive or
traditional by density, fitted to their own result, then re-balanced so they add up to the state.

**Precinct counting**: once a state's precinct units are loaded, the simulator gives every precinct
whole votes per party (from its share and ballots), and district and statewide totals become the sums
of their precincts (`counted` in `EntityResult`).

## Seat allocation

`allocate.ts`: highest averages (D'Hondt, Sainte-Laguë) or largest remainder (Hare), with a statewide
threshold (nobody below it gets list seats unless nobody clears it). MMP tops up district seats to a
proportional total and counts overhang; parallel adds a separate proportional tier.

## Real ballots

`ballots.ts` starts from each race's first choices. A voter's next choice falls off with distance on the three axes
(`FALL`) and favours parties that are big locally; ranking nobody competes with them (`NOBODY`). Votes keep the first
choice they came from as they move. `Settings.ballot` applies to every race with one winner (`fptp`, `wta`, and the district
half of `mmp` and `parallel`), so it is a setting of its own and not a system. `EntityResult.race` has the winner and final
lead of a statewide race; use `leadIn(e)` for who a place went to, never the biggest share.

`stv` is a system: districts are gathered into areas (`areaGroups`, by splitting the map across its longer side) and
`countStv` fills each with a Droop quota. So that the maps and lists still work, each seat is put on one of the area's
districts (`seatAreas`); `DistrictResult.area` has the real result.

`squeeze.ts` loosens the pull toward the big parties under these ballots. Election night counts first choices and calls a
race for whoever wins in the end. The constants are judgement: they leave a fifth to a third of a small party's ballots with no next choice, about what American counts show.

## Drawing districts

`redistrict.ts`, the method of the 393-seat Arkansas map:

1. Precincts are joined where their shapes share a border (or come within ~1 km across a county seam;
   islands link to the nearest precinct). A precinct holding more than 4–15% of a district is cut into
   equal pieces sharing its people and ballots.
2. Each region is split along a random spanning tree (Kruskal on noisy weights: +1.6 across a county
   line, −1.2 inside one precinct, −0.5 between two strongly Democratic precincts) into two connected
   parts sized for whole districts. Among balanced cuts from many trees, the one splitting the fewest
   counties with the shortest border is kept.
3. A balancing pass re-splits neighbouring pairs; a polishing pass hands single precincts across
   borders; the best of up to 8 candidate maps is kept.
4. The party that controlled the state's 2021 redistricting chooses among the few tidiest cuts, and
   among the candidate maps, the ones worth most seats on 2024 votes.

At 435 seats every district is within 2% and contiguous. Premade plans for every preset are drawn
ahead of time by `tools/premake.ts`; the real districts come from the Census (`tools/real-cd.ts`).

## Edited borders

`borders.ts` stores an edit as the difference from the real map (`Settings.borders`): counties moved
to another state (or to none), single precincts moved (`pmoves`), states added (name, abbreviation,
colour), states deleted, and hand-drawn plans (`plans`, one character per precinct). From it the
simulator builds the states in play: a changed state's population is its counties' people, seats are
apportioned from that, its precincts are its counties' precincts, and its vote is their sum.

`handplan.ts` serves the editor's Districts mode: `districtStats` (population, deviation,
compactness, lean), `balanceAssign` (evens populations keeping districts whole), `countPieces`,
`fillUnassigned`, `gerrymanderAssign` (pack-and-crack on 2024 votes with an annealed margin width,
keeping districts contiguous and balanced) and `floodUnits` (the Fill tool). `borders.ts` has
`floodCounties` and `floodPrecincts` for Fill in States mode.

## Simulate

`odds.ts` doesn't run the simulation again: it moves the finished result's places and districts and gives the seats out by
the same rules, so 1,000 runs take well under a second. Each run draws its own national miss, "lopsided", regional, state and
district errors (sizes as in `night.ts`). With no miss it must give the scenario's own result in every system
(`test-ea/odds.test.ts`); where a country's list rules are finer than the ones here (Japan's blocks), the difference is
added back to the totals. `average()` is the result the page shows: a `RunResult` with average votes and seats by the
scenario's own rules (a state's electors all go to its leader, a district to its likeliest winner; only list seats are
averaged), and `odds` on places and districts for their shade. Lists shared out nationwide belong to no place, so places keep their own
seats there. `src/ui/Simulate.tsx` puts it in `RunCtx`, with the scenario's own result as `sim.actual`.

## The government

`government.ts`: parties further apart than `REFUSE` on the three axes won't share a cabinet, checked between every pair.
The three largest each try in turn for the closest group with a majority and nobody to spare; failing that, a minority with
support from outside, then the largest group short of a majority, then nobody. The model knows only the axes, so feuds about
something else (Spain's over Catalonia) aren't in it.

## The election-night count

`night.ts` builds a seeded, deterministic count from 6 PM to 2 AM Eastern from a finished Electoral
College run. Every contest (a state, or Maine's and Nebraska's districts) closes at its real time;
its reported share climbs in batches to 100%; early votes, election-day votes and late mail lean
their real ways. The polling miss moves the final result from the scenario (national, lopsided,
regional and state errors). A state is projected only when the remaining vote can no longer change
the winner.

## Presidential primaries

`Settings.primary` turns a presidential race into one party's primary: the "parties" are the candidates and the seats are
delegates (`src/engine/primary.ts`, `delegates.ts`). Who votes and how is `primaryVote.ts`:

- **Electorate:** each state's voter groups, weighted by how much of each belongs to the party (that November's exit-poll
  model), plus independents where the state lets them in (`data/primaryExits.ts`).
- **Choice:** each group chooses by candidate issue appeal, plus offsets fitted to real exit polls
  (`tools/fit-primary-exits.ts` writes `data/primaryFit.ts`; rerun it after changing results, exits or appeal), plus one
  constant per candidate per state that opens it on its real result.
- **Advanced mode:** group turnout, issue weights and stances, and the exit poll work as in a general election.
- **Counties** are modelled from who lives there; no county primary results are in the app.

Limits: exit figures are only those CBS and NBC printed (the Republican fields have very few; 2020 is Super Tuesday only);
independents' part is assumed outside 2008 and 2016 Democrats; who may vote follows one table, entered by hand; the
place panel's preference sliders are hidden in a primary.

## The daily challenge

`src/engine/daily.ts`: three puzzles seeded by the player's date, with no server. They count states only, so they can't
shift as map files load. "Spend points" has an exact par; "change the settings" takes its goal from `data/daily.ts`
(rebuild with `node --experimental-strip-types tools/gen-daily.ts` after any change to the vote model; the tests fail if a
listed goal stops being solvable); "guess the result" changes a past election and asks for its five closest states. A
change to the model changes the puzzles, so players on different versions can get different ones.

## The election night feed

`src/ui/feed/`: a page apart from the broadcast, with its own clock. `script.ts` is a pure function of the night and the
broadcast's running order (cards and moments from `nightScript.ts`), so it can't disagree with the count and scrubbing is
exact. Posts carry a line's key (`fd.<key>` in every language), a contest and a party, never words. Accounts
(`accounts.ts`) are invented; keep it that way: no real people, outlets or handles.
