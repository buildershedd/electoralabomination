# The borders editor

[Documentation home](../README.md)

**Edit borders** (under the results; in Aero on the ribbon's Tools group; in Redmond in the Action
menu; `borders` in the Terminal theme) opens a full-screen editor with two modes: **States** and
**Districts**. Changes are kept as a draft until you click **Apply**; **Cancel** throws them away and
**Back to the real map** clears every edit. Edits travel with share links and `.elabs` files, and
election night, the infobox and the state pages all use them.

## States mode

The side list shows every state with its population and seats (worked out live from the edit), and
**No state** for land you have taken away from every state. A state in more than one piece is
flagged (**In 2 pieces**).

With **Expanded mode** on, the map is the expanded one. Canada, Mexico, the Caribbean, the British
Isles and the other added places are in the list and can be painted, by their counties once those
have loaded, or as a whole place until then. Zoom in with the precinct brush and those precincts
show, and can be painted one at a time. Alaska and Hawaii move into their boxes so they don't
cover Canada and Mexico. Giving one of those places to another moves its people, and its vote,
with the land.

Tools (each has a keyboard shortcut):

| Tool | Key | What it does |
|---|---|---|
| Paint counties | B | Click or drag across counties to move them into the chosen state |
| Paint precincts | P | Zoom in and move single precincts (a county can be split between states) |
| Paint whole states | F | Click a state to give all of it to the chosen state |
| Fill | G | Click land: every connected county of the same state (or of land with no state) moves into the chosen state at once. Switch to **Precincts** to fill precinct by precinct |
| Pick a state | I | Click the map to make that state the brush |
| Move the map | H | Drag to pan without painting |

Undo and redo are Ctrl+Z / Ctrl+Y (⌘ on a Mac). **Find a county** jumps to a county by name.

- **New state**: name it and give it an abbreviation and colour, then paint land into it.
- **Delete** a state: its land goes to the state you choose (**Give its land to**); deleted states
  can be restored.
- **Give land with no state to its neighbours** fills every leftover county from the states around it.
  People on land with no state don't vote.

Seats and electoral votes are apportioned from the edited populations; a new or changed state's
precincts are the precincts of its counties, and its vote is their sum.

## Districts mode

Pick a **state to draw** (one with at least two seats). Each district in the list shows its
population, its difference from even (**+1.5% from even**), its compactness, and its 2024 lean.
The largest difference is shown at the top.

| Tool | Key | What it does |
|---|---|---|
| Paint precincts | B | Click or drag across precincts to move them into the chosen district |
| Fill | G | Click a precinct: every connected precinct of the same district moves into the chosen district. **Within the county** stops at the county line |
| Pick a district | I | Click the map to choose that district |
| Move the map | H | Pan |

- **Balance populations** evens the districts out while keeping each one in one piece.
- **Use the automatic map** goes back to the premade districts.
- If the state's seat count changes (after a borders edit or a different house size), the hand-drawn
  map no longer fits and the automatic one is used until you draw again.

### Drawing districts automatically

**Draw districts automatically** redraws the whole state:

- **Party that benefits** and **How gerrymandered** (0–100%). At 0% the map is fair: compact
  districts drawn without regard to party. Above that, the lines move to win that party more seats on
  the 2024 vote, packing the other side's voters into a few seats and spreading its own, while every
  district stays in one piece and equal in population.
- The result line shows the seats each side would win on the 2024 vote.

## On a phone

The editor stacks: the toolbar wraps, the side list moves under the map, and every control is
touch-sized. Pinch to zoom; one finger paints (or pans, with Move the map).
