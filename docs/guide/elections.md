# Elections and rules

[Documentation home](../README.md)

## Chamber

- **House**: seats apportioned among the states by population, elected under the system you pick.
- **Senate**: two seats per state (plus the Expanded places, when they vote).
- **President**: the Electoral College. Each state casts electors equal to its House seats plus
  two; DC casts three. With the Electoral College picked, each party gets a presidential ticket
  (see [Parties](parties.md)), and **Watch election night** becomes available.

## Electoral system

| System | How seats are won |
|---|---|
| First past the post | One seat per district; the most votes wins |
| Proportional representation | Each state's seats shared by vote, with a formula and a threshold |
| Mixed-member proportional (MMP) | District seats, topped up by list seats so the total is proportional; overhang seats are counted |
| Parallel | District seats plus a separate proportional tier, not compensating |
| Single transferable vote | House and Senate: areas of 3 to 9 seats, made of neighbouring districts, filled from one ranked ballot |
| Winner take all | The Electoral College's rule: the state's leader takes every elector |

Proportional systems take a **formula**: D'Hondt, Sainte-Laguë, or largest remainder (Hare); and a
**threshold** (a party below it statewide gets no list seats, unless nobody clears it). For the
Electoral College, **Maine and Nebraska split by district** follows the real rules.

## How voters mark the ballot

For every race with one winner, whatever the system around it:

| Ballot | How it is decided |
|---|---|
| One vote | The most votes wins |
| Ranked | The last goes out and its votes move to their next choice, until one has over half (instant runoff) |
| Two rounds | With no majority, the first two meet in a second round |
| Approval | Voters approve as many as they like; the most approvals wins |
| Score | Voters give each party 0 to 5; the best average wins |

The votes shown on the page are first choices. Open a place, or one of its districts, and **The count** shows how it was
decided, round by round. Next choices follow how near the parties are to each other, so moving a party changes them.
Small parties also win more first choices under these ballots, because voting for them costs less.

## House size

Eight presets: one seat per state (or per place), 100 (Senate-sized), 435 (today), the Wyoming rule
(the smallest state's population as the quota), the cube-root rule, 1,000, one seat per 30,000
people (the Constitution's cap), and 100,000. Apportionment is Huntington–Hill, the method
Congress has used since 1941. Every size has premade district maps drawn from precincts (see
[Maps](maps.md)); 435 uses the real congressional districts of the decade.

## Decade

The decade decides the census: how many seats each state has, which places are states at all, which
real congressional map 435 seats uses, and which presidential election the starting votes come
from. Offered: the 1930s, 1940s, 1950s, 1960s, 1990s, 2000s, 2010s, 2020s (the default) and a projected
2030s. Each decade has its own party slate (the parties of that era, placed where they stood in
their own time) and the presidential elections it can start from: 1932, 1940, 1952, 1960, 1968,
1992, 2000, 2008, 2012, 2016, 2020 and 2024, with their real tickets, and the general elections of 2006, 2010 and 2026 (the House, from each state's vote that year). A past election opens on its real
result (2000 goes to Bush by a few hundred votes in Florida); **Resimulate** draws a night of its own,
where the closest states can go the other way. States and counties are the certified returns; how a county's
votes were spread over its precincts is an estimate, from 2024's precincts for elections since 1992 (less the
further back) and from where people live before that.

## Where the votes start

- **Last presidential results**: each state's real presidential result is the starting point.
  Changing a party moves votes from there.
- **2026 midterm results**: the same, fitted to each state's 2026 House vote. The 2006 and 2010 general elections start the same way, from those years' House votes.
- **Ideology only**: no state-by-state history; each place sits between the two big parties where
  its lean puts it, and every party, old or new, is judged on ideology alone.

**Two-party squeeze** (0 to 2) is how hard voters are pulled toward the two biggest parties: 0 is no
squeeze, 1 is the real world, 2 is double.

## Places: Expanded America

**Expanded America** adds 57 more places as if they had joined the Union: Canada's provinces and
territories, Mexico's 32 states, Puerto Rico and the US Virgin Islands, Guam and the Northern Mariana
Islands, American Samoa, Cuba, the Dominican Republic, Haiti, Jamaica, the Bahamas, Greenland, Japan,
North and South Korea, the Philippines and Venezuela. Each has its own population, ideology, and
counties and precincts. Premade district plans exist for the original places; Mexico and the
Caribbean use modelled districts until a plan is drawn.

## Uniform swing

Each party has a national swing slider (percentage points), applied in every place on top of the
model. It is the quickest way to ask "what if this party did five points better?".
