---
name: Electoral Abomination
description: The default look, Ballot (light and night), and the rules every theme shares
colors:
  paper: "#ffffff"
  ballot-ink: "#000000"
  muted-ink: "#4b5058"
  hairline: "#d8dade"
  hover: "#f1f3f5"
  selected: "#e4e8ee"
  empty-tile: "#eceef1"
  tie-tile: "#b8bcc3"
  focus: "#1b5fb4"
  danger: "#a3121b"
  night-ground: "#111418"
  night-ink: "#f2f3f5"
  night-muted-ink: "#a7adb6"
  night-rule: "#e9ebee"
  night-hairline: "#2c3139"
  night-panel: "#181c22"
  night-ballot: "#14181d"
  night-hover: "#1f242b"
  night-selected: "#262c35"
  night-empty-tile: "#2e343d"
  night-tie-tile: "#4a505a"
  night-focus: "#6aa6ff"
  night-danger: "#ff8a8a"
typography:
  display:
    fontFamily: "Archivo, Helvetica Neue, Arial, sans-serif"
    fontSize: "clamp(28px, 3.6vw, 46px)"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.01em"
    fontVariation: "'wdth' 72"
  figure:
    fontFamily: "Archivo, Helvetica Neue, Arial, sans-serif"
    fontSize: "30px"
    fontWeight: 800
    lineHeight: 1.1
    fontVariation: "'wdth' 72"
  title:
    fontFamily: "Archivo, Helvetica Neue, Arial, sans-serif"
    fontSize: "24px"
    fontWeight: 800
    lineHeight: 1.05
    fontVariation: "'wdth' 72"
  contest:
    fontFamily: "Archivo, Helvetica Neue, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.25
    fontVariation: "'wdth' 72"
  body:
    fontFamily: "Archivo, Helvetica Neue, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Archivo, Helvetica Neue, Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.5
rounded:
  none: "0"
  swatch: "2px"
  bar: "4px"
  note: "6px"
  oval: "50%"
components:
  button:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ballot-ink}"
    rounded: "{rounded.none}"
    padding: "6px 12px"
  button-primary:
    backgroundColor: "{colors.ballot-ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.none}"
    padding: "6px 14px"
  segment-selected:
    backgroundColor: "{colors.ballot-ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.none}"
    padding: "6px 9px"
  contest-header:
    backgroundColor: "{colors.ballot-ink}"
    textColor: "{colors.paper}"
    typography: "{typography.contest}"
    padding: "6px 14px"
  oval:
    rounded: "{rounded.oval}"
    width: "27px"
    height: "15px"
---

# Design System: Electoral Abomination

The app has many themes. The app opens in Election night (`src/themes-night.css`). This file describes the base one, **Ballot**, with its night version, and what every theme
shares. The rest is written down elsewhere, and wins there:

- `docs/dev/ui.md`: the owner's rules for the interface, in every theme.
- `docs/dev/themes.md`: how themes are built, and what each system theme copies.
- `src/theme/builtin.ts`: every theme's colours and fonts. The values above are Ballot's from there; if they differ, the code is right.

## Overview

**Creative North Star: "The Official Ballot"**

A paper ballot and a county's canvass sheet, on an election-night graphics desk: exact, dense, calm. The settings are
ballot contests, with black header bars, ovals to fill in and scanner timing marks down the edge. The results read like
a certified canvass. The name carries the joke; the page doesn't.

The live map is the picture. It stands under the headline, which says the finding in words ("Republicans win the House,
230 to 205"), and the seat bar. Clicking a state flies into it and shows its districts.

**Key Characteristics:**

- Black ink on white; the parties bring all the colour.
- Square corners, solid rules, no shadows on the page.
- Condensed heavy headings, normal-width text.
- Dense, with whole rows to press.

## Colors

Monochrome, so that party colours own all hue.

### Neutral

- **Paper** and **Ballot Ink**: the ground, and the text, rules, header bars, ovals and everything that is on. In CSS, `--bg`, `--ballot`, `--ink`, `--rule`.
- **Muted Ink** (`--ink-2`): secondary text, table heads, captions. 8.1:1 on paper, 8.2:1 at night.
- **Hairline** (`--line`): lines between rows and around the map. At 1.4:1 it can't be the only edge of a control.
- **Hover** and **Selected**: row tints.
- **Empty Tile** and **Tie Tile**: places with no result, and ties.

### Functional

- **Focus** (`--focus`): the focus outline and links.
- **Danger** (`--danger`): deleting and errors.

### Named Rules

**The Party Hue Rule.** A colour on the page means a party. The interface takes none of its own except focus and danger;
the sea on the map and the first page's map pictures are tints of the focus blue.

**The Night Rule.** Night isn't an inversion: the ground is a blue-black, the rules are slightly dimmer than the text,
and ovals fill white. Parties have a night version of their colour (`colorDark`).

The default party palette was checked for colour-blind separation, light and dark. Colour never carries a result alone:
a name, a figure or hatching (a split state) goes with it.

## Typography

**Font:** Archivo, variable in width and weight. One family; the width does the work of a second.

### Hierarchy

- **Display**: the finding, at most 22 characters wide, balanced. 30px on a phone.
- **Figure**: the big numbers.
- **Title**: section headings, 20 to 30px.
- **Contest**: the white lettering in the ballot's black bars.
- **Body**: text at 16px, option names at 600. Notes and explanations run to 70 characters.
- **Label**: table heads and captions, 13 to 14px, in Muted Ink.

### Named Rules

**The Width Rule.** Condensed (72%) is for headings, figures and short labels of figures. Text is normal width.

**The Tabular Rule.** Figures in tables and lists have tabular numerals and end on the same edge.

**The Sentence Case Rule.** Headings and labels are in sentence case. Capitals stand only on the strip over the first
page's ballot, on the winner's mark, and on the group names in drop-down lists.

## Layout

A dense page up to 3200px wide, with a side margin of 3vw (16px at least) and a 28px gap between columns.

| Width | What happens |
|---|---|
| under 1000px | One column: masthead, slim sticky seat bar, finding, seat bar, map, state panel, the whole ballot, the other results |
| 1000px | Ballot at the start (22vw, 320 to 380px), sticky, scrolling by itself; results beside it |
| 1280px | State panel beside the map (36%, 320 to 540px), sticky |
| 1700px | The results under the map stand in two columns |
| 1900px | Three columns: ballot, map, results |
| 3000px | The results column splits in two |

**Hide settings** gives the results the whole width. Phones and computers count equally (`PRODUCT.md`): design both. At
600px and under, tables drop their fourth column and Closest races stops at five.

Use logical sides (`inline-start`, `inline-end`), so that Hebrew mirrors. The map and the charts read left to right in
every language. Leave room for long words: German, Latin and Cherokee run well past English.

## Elevation & Depth

Flat. Depth is a rule, not a shadow: 4px under the masthead and over the state panel, 2.5px around the ballot and
between contests, 1.5px around controls, 1px between rows.

### Shadow Vocabulary

- **Note** (`0 4px 16px rgba(0, 0, 0, 0.22)`): a note that opens over the page.
- **List** (`0 6px 18px rgba(0, 0, 0, 0.22)`): an open drop-down.
- **Sheet** (`0 20px 44px -28px rgba(0, 0, 0, 0.45)`): the first page's ballot.

**The Floating Rule.** Only what lies over the page casts a shadow. The first page's ballot, a sheet on a desk, is the one exception.

## Shapes

Square: buttons, fields, panels, the map. What is round is a ballot oval, a slider's thumb or a face. The seat bar's
ends are eased by 4px, party squares by 2px, notes by 6px.

## Components

### Buttons
Black outline (1.5px; 2px in the ballot's foot), bold, square, at least 36px high and 40px in the ballot. Primary is filled with
ink. Hover tints, focus is a 3px outline 2px away, disabled is 40% opacity.

### Options
A row at least 44px high, all of it pressable: an oval outlined at 2px, filled with ink when chosen, and a name at 600.
What it means is its note (`Tip.tsx`), not a second line.

### Segmented controls and chips
One of several: buttons joined at the edges, the chosen one filled with ink. On or off by itself: a chip with a hairline
edge, filled when on.

### Rows
A row that opens is itself the button, at least 44px high, with an arrow at its end when it unfolds.

### Fields
Square, outlined in ink, 36 to 40px high, 16px text where people type. Drop-downs open the page's own list (`.ea-listbox`).

### Seat bar (signature)
The chamber as one 30px bar, a segment per party with 2px between, names and seats above, and a line of ink where the
majority is. The sticky one on a narrow screen is 12px.

### Ballot (signature)
Timing marks down the start edge, a black bar per contest, options in one or two columns, actions at the foot.

### Map (signature)
Party colour by strength of the win, white borders, a black coast, a faint paper grain; split states are hatched. The
zoom buttons are 40px squares over its corner, 36px on a phone.

### Motion
Little: the map's flight into a state, and a place's page coming in. Each theme has its own entrance. All of it stops
under reduced motion.

## Themes

- Every theme sets the same variables (`--bg`, `--ink`, `--rule`…) and restyles the same controls. Build a part from the variables first, then dress it per theme.
- A theme that copies a system follows that system's own numbers, corners, shadows and icons, not this file's. Its stylesheet says at the top what it copies.
- Contrast: Ballot and High contrast have to meet WCAG AA. A theme that copies a system may keep that system's.
- Terminal is plain ASCII text only.
- The website starts with Ballot; the apps start in their system's look (Material You, Fluent, Libadwaita, Liquid Glass).

## Do's and Don'ts

### Do:
- **Do** let the finding, the seat bar and the map come first.
- **Do** make the whole row the button, 44px high.
- **Do** try a new part in light, night, Hebrew and a long language, at phone width and at 1440px.
- **Do** put what is informative but not needed in a note.

### Don't:
- **Don't** give the interface a hue of its own in Ballot.
- **Don't** put a coloured bar down the left edge of a row, card or note.
- **Don't** use cream paper with a serif and terracotta, a grid of rounded cards, small capitals over headings, monospace labels or 01/02/03 numbering in Ballot.
- **Don't** correct a system theme towards Ballot, or towards general design taste.
- **Don't** use a real logo, channel name or presenter in a broadcast look.
