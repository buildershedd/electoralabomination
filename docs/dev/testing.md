# Tests and checks

[Documentation home](../README.md)

## Running them

```
npm run typecheck                                           # strict TypeScript
node --experimental-strip-types --test "test-ea/*.test.ts"  # the app's tests
npm test                                                    # the Grok platform's own tests (17 are expected to fail, below)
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

## Platform tests that are expected to fail

`npm test` came with Grok's starter project and expects it still to be blank. In a fresh clone of this
repository 17 of its 197 script tests fail, and that is no fault in the app. Any other failure is new and needs a look.
Keep the tests as they are: they are Grok's platform files (`AGENTS.md`). In Grok's own sandbox, where `.grok` exists,
fewer may fail.

| File in `scripts/` | Tests | Why |
|---|---|---|
| `grok-pwa-plugin.test.mjs` | platform chrome overwrites share-card metas and always sets og:title<br>published grok.me slug is still a title fallback<br>emits og:image for a public host and prefers a custom card<br>placeholder og:image appends site.color when it is 6-digit hex<br>document title entities are not double-escaped on og:title<br>injects into documents with no head element<br>streaming injector matches `</HEAD>` case-insensitively<br>uses the app name in the injected title tag | The app has its own title, preview image and type (`src/lib/og/site.json`, `public/og.jpg`) |
| `with-app-env.test.mjs` | the template ships auth off<br>the wrapped command runs with the app env applied<br>the CLI still runs when invoked through a symlinked path | `.grok/app-env.json` is missing (git ignores `.grok`) |
| `check-auth-invariant.test.mjs` | the build side resolves the template's shipped app-env | `.grok/app-env.json` is missing |
| `brand-check.test.mjs` | SKILL.md and AGENTS.md name the marker path and bound this script uses<br>the sections that own the brand-task prohibition never affirm a wait<br>SKILL.md tells the pass to self-check with the flag this CLI accepts | `.grok/skills/og` is missing |
| `write-atomic.test.mjs` | every hand-over the og skill prints is one this script accepts | `.grok/skills/og` is missing |
| `migration-plan.test.mjs` | the auth schema ships outside the globbed directory | The app has a migration of its own (`migrations/0001_picture_packs.sql`) |

`npm test` stops at these, so the platform tests under `src/lib/` that it would run next don't run. Run those on their own:

```
node --experimental-strip-types --test src/lib/app-data/app-data.test.ts src/lib/app-data/readiness-schedule.test.ts src/lib/auth/gate-identity.test.ts src/lib/auth/sign-in-gate.test.ts src/lib/preview-path-prefix.test.ts
```

## Screenshot checks

Visual changes are checked in a real browser (Playwright) at desktop and phone widths, in every
theme they touch: the page, the map and its buttons, dialogs, the borders editor, the Set up wizard,
the infobox, election night. The older tools in the original build (`uitest.mjs`, `wideshots.mjs`,
`xplaces-check.mjs`) cover the map, wide screens and every Expanded place.
