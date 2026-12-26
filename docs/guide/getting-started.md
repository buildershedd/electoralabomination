# Getting started

[Documentation home](../README.md)

## The page

The page has three parts:

- **The masthead** at the top: the title, the language and theme pickers, the dark-mode switch,
  **Hide settings**, and (in themes that have one) the menu or ribbon.
- **The settings** (the "ballot"): every choice that decides the election, grouped into contests:
  chamber, decade, electoral system, house size, places, where the votes start, and the parties.
  Each theme lays these out its own way: stacked, as tabs, as folding sections, as an infobox,
  as a ribbon (Aero), or as a management console (Redmond). The controls are the same everywhere.
- **The results**: the headline, the map, the hemicycle (the chamber's seats), the results table,
  the state list and the closest races.

Everything recomputes as you change a setting; there is no Run button.

Headings and labels carry notes: rest the pointer on the words for two seconds, or press and hold them on a
phone. **How the model works**, at the foot of the page, has the long explanation and the sources.

## The Set up wizard

The first time the page opens (and whenever you pick **Set up** / **Wizard** from the menu, ribbon
or terminal), a setup wizard walks through the choices one page at a time:

1. Introduction
2. Which chamber is being elected?
3. Which decade is this election set in?
4. How are the seats awarded?
5. How many seats are there?
6. Which places vote?
7. What do the votes start from?
8. Which parties are on the ballot?
9. Summary

Nothing changes until you click **Finish**. The wizard looks like the setup program of the system
its theme imitates (a Windows 7 Aero Wizard in Aero, a Mac OS X installer in Aqua, an iOS sheet in
Liquid Glass, a GNOME assistant in Libadwaita, a DOS installer in Terminal, and so on).

## Simulate

**Simulate** runs your scenario 1,000 times. In every run the polls miss by a different amount: everywhere, then by region,
place and district. The page then shows the average of the runs, with each state and district going to its likeliest winner, and a pale state or district is one
that could go either way. **Odds and ranges** opens each party's chance of a majority, its average, the range 8 runs in 10
fall in and, for the presidency, the states that decide most often. Slide **Usual polling miss** to make the polls better or
worse. **Back to your result**, or any change to the scenario, returns to the single result.

These are the model's odds for the scenario you set up, not a forecast.

## Undo, Resimulate, Reset

- **Undo** (and redo) steps back through setting changes.
- **Resimulate** throws away every fitted district, county and precinct and runs everything again
  from scratch. Use it if something looks stale.
- **Reset all** returns every setting to the defaults (the 2024 House, 435 seats, first past the post).

## Hide settings

**Hide settings** gives the results the whole width; the same button (three lines or a gear in some
themes) brings them back. The choice is remembered with the language and theme.

## Mystery

With **Mystery** on, the page keeps the results to itself until an election night (the broadcast
or the real-time results page) reaches the end. Changing a setting or resimulating makes it a
mystery again. See [Election night](election-night.md).

## Wide screens and phones

From 1900 px wide every theme spreads into columns (settings, map and results side by side). On a
phone the layout stacks and the controls grow to touch size.

## Next

- [Elections and rules](elections.md) explains every setting.
- [Sharing and saving](sharing.md) explains links and files.
