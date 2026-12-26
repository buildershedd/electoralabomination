# Electoral Abomination documentation

Electoral Abomination is an election simulator for the United States: the House, the Senate and
the Electoral College, at any house size from one seat per state to 100,000, under five electoral
systems, with editable parties, real precinct-level maps, a borders editor, and a simulated
election-night broadcast. It runs in the browser, and as a Mac, Android and desktop app.

## Using the app

| Page | What it covers |
|---|---|
| [Getting started](guide/getting-started.md) | The page, the settings and results, the Set up wizard, undo, Resimulate, Mystery |
| [Elections and rules](guide/elections.md) | Chambers, electoral systems, house sizes, decades, where the votes start, Expanded America |
| [Parties, tickets and issues](guide/parties.md) | Editing parties on the three ideology axes, templates, symbols, presidential tickets, coalitions, Advanced mode |
| [Maps and results](guide/maps.md) | The national map, opening a state, district, county and precinct results, cities and roads, the infobox |
| [The borders editor](guide/borders-editor.md) | Moving counties and precincts between states, new states, drawing districts by hand, Fill, balancing, automatic and gerrymandered districts |
| [Election night](guide/election-night.md) | The broadcast, the polling miss, customising it, pre-rendering a video, the voice, the real-time results page |
| [Themes](guide/themes.md) | All 25 themes, dark mode, theme files |
| [Languages](guide/languages.md) | The 21 languages, Latin inscriptions, Pinyin, how place names are translated |
| [Sharing and saving](guide/sharing.md) | Share links, `.elabs` scenario files, pictures |
| [The apps](guide/apps.md) | Mac, Android, Windows/macOS/Linux desktop, the builder, the Linux TTY program |

## How the code works

| Page | What it covers |
|---|---|
| [Architecture](dev/architecture.md) | The repository, the two builds, how a change in the settings becomes a result on screen |
| [The engine](dev/engine.md) | Apportionment, the vote model, seat allocation, drawing districts, counting precincts, edited borders, the election-night count |
| [Data and maps](dev/data.md) | What is in `public/`, where it came from, and the tools that rebuild it |
| [What goes on the page](dev/ui.md) | The rules for the interface, and the notes that open on a long hover |
| [Themes](dev/themes.md) | How a theme is defined, the stylesheets, effects, the `.elabstyle` format, adding a theme |
| [Translations](dev/i18n.md) | Catalogs, keys, plurals, numbers, place names, adding a string or a language |
| [File formats](dev/formats.md) | Share links and the `.elabs` binary format |
| [The native apps](dev/apps.md) | How the Mac, Android and Electron apps wrap the web app |
| [Tests and checks](dev/testing.md) | The test suites, type checking, screenshot checks |
| [The plan for 4.0](dev/plan-4.0.md) | What 4.0 will have, in what order, and what is still open |
| [Working on the repository](dev/workflow.md) | How Claude and Grok share the repository, commits, the handoff log |

The theme file format has its own reference: [elabstyle.md](elabstyle.md).
