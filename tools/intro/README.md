# The intro film

`public/intro/trailer` (90 s, 4:5) plays the first time elabs opens, and once more to someone who has only seen an
earlier film (`src/state/intro.ts`). `src/ui/Intro.tsx` plays it on the web and in the Electron apps; the native apps each
have a player. Its words are in the picture, in English for every language (the owner's choice), so `INTRO_LINES` is empty.
On wide windows it stands in the middle with the film's dark purple at the sides.

The story: the 2026 midterms as they happened, then rebuilt one "what if" at a time. **Every number on screen is elabs' own.**

| File | What it does |
| --- | --- |
| `engine.cjs` | the native apps' engine in Node (run `native/linux/build-resources.sh` first) |
| `plans.ts` | every state's districts drawn again, for "What if the lines moved?" |
| `numbers.cjs` | runs each what if and saves its results and maps to `data/` (`base`, `turnout`, `systems`, `k1`, `uk`, `six`, `pri`, `lines`, `night`, `land uk de …`) |
| `pack.mjs` | the maps as triangles, and everything else as `meta.json`, in `out/` |
| `kit.js` | three.js, letters, numbers, maps, seats, and motion blur (several moments averaged into each picture) |
| `scenes.js` | the scenes, in any look (`SKIN`) |
| `compose.js`, `film.js` | the running order, and this film: the House's 435 seats are every scene in turn |
| `render.cjs` | `node render.cjs film frames from 0 90 [fps=120] [w=4]`, or `at 1,2.5,40` for stills |
| `music.py`, `mix.py` | the music cut to its bars (160 a minute, so 1.5 s a bar), and the effects on their moments |
| `cutouts.py` | the candidates' pictures, cut out |

`draw(t)` always makes the same picture for the same moment, so any second can be rendered alone. What isn't kept here:
the fonts folder (Oswald from `public/fonts`, the rest from Fontsource), `a/` (cut-outs, ballots, the logo), `a4/`
(the voting page, photographed) and `shots/` (the app in its themes, and a daily challenge).

- Music: "Tech Rave" by Spring Spring (CC0, OpenGameArt). Effects: Wyzowl's SFX Kit (CC0).
- The app's copies are 1024 × 1280, H.264 with AAC and VP9 with Opus, each under 25 MB. `test-ea/intro.test.ts` checks that
  the players expect that size. The poster is the picture at `INTRO_STILL`.
- Nothing flashes more than three times in a second (WCAG 2.3.1).
