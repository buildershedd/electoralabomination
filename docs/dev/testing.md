# Tests and checks

[Documentation home](../README.md)

## Running them

```
npm run typecheck                                           # strict TypeScript
node --experimental-strip-types --test "test-ea/*.test.ts"  # the app's tests
npm test                                                    # the Grok platform's own tests
```

Both the type check and `test-ea/` must pass before every commit.

## The app's tests (`test-ea/`)

| File | What it checks |
|---|---|
| `engine.test.ts` | Apportionment, the vote model, electoral systems, chambers, speed |
| `geo.test.ts` | County and precinct data, district balance, the 312–226 Electoral College, district ideology, edited borders, hand-drawn districts, balancing, the Fill tool's flood fill |
| `accuracy.test.ts` | Counties and precincts follow ideology; new parties' strength |
| `advanced.test.ts` | Advanced mode's issues, voter groups and turnout |
| `decades.test.ts`, `expanded-decades.test.ts`, `eras.test.ts` | Every decade, with and without Expanded America; past elections reproduce their real results |
| `templates.test.ts`, `tickets.test.ts` | Party templates; presidential tickets and home-state bonuses |
| `night.test.ts`, `live.test.ts`, `realtime.test.ts`, `broadcast.test.ts` | The count only rises, ends on the night's own result, repeats with the same number and never projects wrongly; the real-time page; the broadcast script |
| `tts.test.ts`, `voice-speed.test.ts`, `laugh.test.ts`, `sfx.test.ts` | The built-in voice and sounds |
| `i18n.test.ts` | Every catalog has every key, the same placeholders and plural shapes; place names; Latin and Pinyin |
| `elabs.test.ts`, `elabstyle.test.ts` | Scenario files and theme files round-trip and validate |
| `dark.test.ts`, `teams.test.ts`, `portraits.test.ts` | Dark-mode resolution; the fictional broadcast teams; portraits |

## Screenshot checks

Visual changes are checked in a real browser (Playwright) at desktop and phone widths, in every
theme they touch: the page, the map and its buttons, dialogs, the borders editor, the Set up wizard,
the infobox, election night. The older tools in the original build (`uitest.mjs`, `wideshots.mjs`,
`xplaces-check.mjs`) cover the map, wide screens and every Expanded place.
