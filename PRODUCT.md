# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

The Android and desktop apps wrap this web app. The native Mac app (`mac/`) and the terminal program (`tty/`) have
interfaces of their own, which this file's platform doesn't cover.

## Users

Election hobbyists: people into maps, voting systems and alternate history who build scenarios, change parties and
borders, and share what comes out, on a computer or a phone. They know the subject, so real terms (D'Hondt, overhang
seats, Huntington–Hill) can be used as they are.

## Product Purpose

An election simulator for the US House, the Senate and the Electoral College, with past elections and other countries
too. It answers "what if": another house size, voting system, party, border or decade, down to districts, counties and
precincts. It succeeds when someone can build the scenario they have in mind, trust how the result was reached, and
share it.

## Positioning

Four things together set it apart, and design work must protect all of them:

- **Real data, honest model.** Real precincts, certified results and real apportionment rules; estimates are called estimates.
- **Change anything.** House size, voting system, parties, borders, decade and places, in one scenario.
- **Election night.** The count can be watched as it unfolds, as a broadcast or in real time, not only read as a result.
- **The themes.** Faithful system and publication looks, down to how their controls behave.

## Operating Context

- Phones and computers count equally: every screen has to be as good on one as on the other.
- Used in a browser or as an offline app for Windows, macOS, Linux and Android.
- The main loop: choose a map, set the rules and parties, read the result, open a state, change something, look again.
- Scenarios travel as share links and `.elabs` files, themes as `.elabstyle` files. Uploaded pictures are stored on the server under an id that the link carries.
- Claude, Grok and Replit all work on the repository, under `AGENTS.project.md`.

## Capabilities and Constraints

- What each feature does: `docs/guide/`. How it works: `docs/dev/`.
- The owner's interface rules in `docs/dev/ui.md` hold for every theme and win over general design advice.
- Every string exists in all 21 languages and the Pinyin catalog, Hebrew right to left. New copy costs that much, so add little.
- Every feature has to work in every theme, including Terminal, which is plain ASCII only.
- The Grok platform pieces named in `AGENTS.project.md` stay as they are.

## Brand Commitments

- The name is Electoral Abomination. The name carries the joke; the interface doesn't.
- Voice: exact, dense, calm, in plain words.
- The broadcast's networks and presenters are fictional. No real logos, channel names or presenters there.
- Themes that copy a real system stay true to it, even where general design advice would change them.

## Evidence on Hand

- Data sources and the tools that rebuild them: `docs/dev/data.md`.
- How the model works, and what in it is an estimate: "How the model works" in the app (`about.*` in `src/i18n/en.ts`).
- Credits for party logos, icons and fonts: `src/data/logos.ts`, `tools/icons/`, `public/fonts/README.md`.
- There are no testimonials, user figures or press in the repository. Don't invent any.

## Product Principles

1. Never show an estimate as a fact.
2. Depth is the point: tidy the way to a control rather than removing what it can do.
3. The result comes first; settings serve it.
4. A theme changes how the app looks and behaves, never what it can do or what the result is.
5. If a word, line or figure isn't needed, leave it out.

## Accessibility & Inclusion

- WCAG AA in the default look (Ballot, light and night) and in High contrast.
- Themes that copy a real system may keep that system's own contrast.
- Everywhere: reduced motion is respected, and notes reach screen readers.
- Party colours in the default palette stay distinguishable to colour-blind people.
