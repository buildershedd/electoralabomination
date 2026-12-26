# Maps and results

[Documentation home](../README.md)

## The national map

The map, laid flat or on a globe, colours every place by its result. Scroll or pinch to zoom, drag to
pan, and use the zoom buttons. Hovering shows a tooltip with the place's vote and seats.

For **Make your own**, click places on the globe or tick them in the list beside it: type to search, move with the
arrow keys, open a country with the right arrow and choose with Space.

Britain, Germany, Japan and South Korea, under their own templates, are coloured by constituency, each
with its own name and result; **Districts** above the map turns that off. Clicking a constituency opens
its place, zoomed to it.

The segmented buttons above an open place switch what is coloured:

- **Districts**: its districts, each in its winner's colour, shaded by margin. Click one to zoom to it,
  and again to go back; the panel's list marks the one under the pointer, and the map the one in the list.
- **County results**: every county's (or region's) vote.
- **Precinct results**: every precinct's vote (about 164,000 precincts nationally).

**Select** picks one of them on the map for the panel's sliders.

**Cities**, **Towns** and **Roads** add map references (Natural Earth, public domain): roads by
class with casing and widths that grow with zoom, cities as labelled dots sized by population with
labels that don't collide. They are drawn under the results' colours and never part of a scenario.

## Opening a state

What clicking a state does depends on the theme: some zoom the map in place, others open the
state's own page with an entrance of their own (a page turn, an unrolling scroll, a colour wipe, a
loading gauge…). The state page has its results table, balance of power, the zoomed map, the
district list and a county table.

## Districts

Districts are drawn from precincts for every house size (see
[How districts are drawn](../dev/engine.md#drawing-districts)). At 435 seats the real congressional
districts of the decade are used. Each district has its own ideology, worked out from its precincts,
so a district votes like the people in it. Hand-drawn maps from the [borders editor](borders-editor.md)
replace the premade ones for that state.

## Counties and precincts

Below the state, every county and precinct votes by its own position: placed between the two big
parties by its own 2024 vote, nudged by density, fitted to its own result, then re-balanced so it all
adds up to the statewide vote. A party is strongest where its kind of voter lives.

## The results

- **The headline**: who wins, by how much, and against the majority line.
- **The hemicycle**: the chamber's seats; hover a seat, or open it full screen.
- **The results table**: seats and votes by party; with the precincts counted, whole vote counts.
- **Closest races**: the narrowest districts or states, with vote margins.
- **The state list**: every place's seats and vote.

## The infobox

**Create infobox** (in Aero, on the ribbon's Tools group) builds an encyclopedia-style election
infobox from the current results: the candidates or parties side by side with pictures, electoral
and popular votes, swing against 2024, a results map, and who held the office before and after. It
can be copied as `{{Infobox election}}` wikitext. On a map of the United States, where
districts elect somebody (the House, Maine and Nebraska's electors, every state under the district
method) the map shows each district in its winner's colour with the lines between them, and so it does for the
constituencies of Britain, Germany, Japan and South Korea; other countries are shown by nation, state or
province.
