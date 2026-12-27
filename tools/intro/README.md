# The intro film

`public/intro/trailer` (30 s) plays the first time elabs opens. After an update from Electoral Abomination,
`public/intro/rename` (4.4 s) plays before it, and the trailer then starts at 2.2 s, on the same picture.
`src/state/intro.ts` decides when, `src/ui/Intro.tsx` plays them and lays the words over them in the app's language.

- `stage.html`, `stage.js`: the edit. `draw(t)` and `rename(t)` make the picture at `t` seconds, always the same one.
- `render.cjs`: every picture to a JPEG (`plain` for the app's copy, without the words).
- `score.py`: the music, a television news theme, and the wipes' swishes, from notes (FluidSynth, FluidR3 soundfont, MIT
  licence). Two beats to the second; the cuts fall on them.
- `encode.sh`: pictures and sound to WebM and MP4.
- `glyphs.js`: the logo's letters, from Gelasio Bold Italic (SIL OFL).

The footage is the app itself, stepped 16 ms at a time in a browser and photographed at each step. It is too big to keep
here (about 1 GB). A new cut needs a folder of `0000.jpg`, `0001.jpg`… for each of these:

| Folder | What it shows |
| --- | --- |
| `us` | US map, 1600×1000 at 1.5: zoom to South Carolina, its counties, its precincts |
| `rules` | UK, the voting system menu: first past the post, proportional, single transferable vote |
| `c-uk` `c-de` `c-jp` `c-kr` `c-ca` `c-fr` `c-au` | each country's result, the map drifting |
| `talks` | Germany on a phone (412×880 at 2.5): an offer refused, the programme moved, the government formed |
| `wall` | 40 US results, one picture each |
| `sim` | Simulate pressed, and the map of the average |
| `themes` | one picture a theme, by its id |
| `n1` `n2` `n3` `n4` | election night, 1920×1080, 30 a second: projected winners, a lead change, the West Coast, the winner |

The owner's rules: it looks and sounds like a news broadcast. Hard-edged panels, wipes and titles that rise from a line; no
glows, sparks, streaks of light or shimmering sounds. No beating or pulsing, in picture or sound, so no drum beat either.
Nothing flashes more than three times in a second (WCAG 2.3.1).
