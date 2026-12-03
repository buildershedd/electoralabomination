# Handoff log

Newest entry first. Each agent adds one entry when it pushes: date, who, what changed, and
anything left unfinished or worth knowing. Keep it short; the commits hold the detail.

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
