# Themes

[Documentation home](../README.md)

Pick a theme from the masthead. Each theme has its own fonts, colours, layout, controls, map
colours, settings layout, entrance animations, window frame (in the desktop app) and Set up
wizard. Fonts load when the theme is picked (the apps carry them offline).

## The themes

| Theme | What it looks like |
|---|---|
| Version 1 | The app as it was first handed over: cards on warm paper, serif questions, segmented choices (with a dark version) |
| Ballot | A paper ballot: ovals to fill, stacked contests |
| Ballot at night | Ballot in dark colours |
| Election night | A news channel's election coverage in the logo's colours: head-to-head panels, the call, a results ticker, moving lights. What the app opens in |
| Alternative Network | The earlier election night: a navy studio with a lit arch, a call strap, ticket cards and a results ticker |
| New York | A newspaper's election results page |
| Decision Maker | A data desk's results page, with race pills at the top and results tables on hover |
| Broadsheet | An old printed broadsheet; state pages turn like pages |
| Blueprint | An architect's blueprint |
| Terminal | A Linux text-console application: one console font, blue screen, double-line boxes, a function-key bar that answers the real keys (F1 help, F2 setup, F3 map, F4 results, F5 resimulate…) |
| Charter | An old charter on parchment; state pages unroll like a scroll |
| Civics class | A school notebook |
| Encyclopedia | An encyclopedia election article: serif headings, wikitables, the settings as an infobox |
| Liquid Glass | macOS 26 and iOS 26: the map fills the window and the controls float over it in glass; on a phone, a floating bar and a settings sheet (light and dark) |
| Material You | Android 16: tonal colours from one seed, an app bar, connected buttons, a floating map toolbar, a settings drawer (light and dark) |
| Holo | Android 4.1–4.3: black, square corners, holo blue, ON/OFF switches, an action bar with Android's own icons |
| Marshmallow | Material Design 1 (Android 5–6): paper cards, a coloured app bar, a pink accent, ripples, a toolbar and mini floating buttons (light and dark) |
| Libadwaita | GNOME: a header bar, boxed lists, linked buttons, the GNOME blue (light and dark) |
| New Generation | The command-centre screens of a late-90s mecha anime: black glass, amber wireframe, warning red, hexagons |
| Aero | A Windows 7 program window: glass frame, a ribbon carrying the commands, Explorer lists, a taskbar with the seat count |
| View | The first Aero look, kept as its own theme |
| Metro | Windows 8.1: flat colour, big light headings, live tiles, pivots, an app bar of ringed icons along the bottom |
| Redmond | Windows 2000: the whole page as a management console (title bar, menus, console tree, results pane, status bar) over a taskbar with a Start menu |
| Aqua | Mac OS X 10.0: pinstripes, gel buttons with the pulsing default button, a toolbar of coloured icons, a menu bar and the Dock |
| Fluent | Windows 11: Mica, Segoe UI, a command bar, toggles in the accent colour, acrylic menus (light and dark) |
| High contrast | Maximum contrast for low vision |

No theme uses a real logo, channel name or presenter.

## Preferences and layouts

**Preferences** has everything that isn't about the election: theme, layout, dark mode, language, sounds, lighter effects and
theme files, on a page of its own. Its button is in the bar at the top, in the menu at the end of a bar, or on Aero's View tab.

A **layout** is where things stand on the page, and any theme can use any of them:

| Layout | How it is arranged |
|---|---|
| Theme's custom | The way the theme was designed |
| Neo | Election night's own: the two leading sides head to head, a bar of every place filling toward the majority, a big map with the closest races beside it, and the settings as a row of buttons |
| Ribbon | Tabs of commands across the top; on a phone, at the foot of the screen |
| Classic | Version 1's: the settings as cards above the results |
| Mac | A sidebar with the settings, the map, and the results beside it; on a phone, three tabs |
| Ballot | The settings as a ballot down the side |
| Command | The Terminal theme's: a status line, a command line down the left that does everything (type `help`), the results beside it and function keys along the foot. The Terminal theme itself keeps its own, with its ASCII map |

## Dark mode

The switch beside the theme picker picks the light or dark half of themes that have both
(**Match device** follows the device). Themes with only one look disable the switch.

The apps start in their system's own look the first time they open, light or dark as the device is:
Material You on Android, Fluent on Windows, Libadwaita on Linux and Liquid Glass on macOS. The website
starts with the ballot. Pick any other theme and the app remembers it.

## Theme files

A theme can be saved, shared and loaded as an `.elabstyle` file: the colours, fonts, layout and map
colours of a theme, built on one of the built-in themes. Use **Export this theme** and **Load theme file…**
next to the theme picker. A loaded theme appears in the list for this browser. Every built-in theme
is itself written in this format. The format is described in [elabstyle.md](../elabstyle.md).

## The Terminal theme and the command line

In the Terminal theme every setting has a command (`help` lists them), and the function keys work.
There is also a separate Linux TTY program in C (`tty/`) that needs only a terminal; see
[The apps](apps.md).
