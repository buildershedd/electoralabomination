# Parties, tickets and issues

[Documentation home](../README.md)

## The three axes

Every party, and every state, sits on three ideology axes, each from −3 to +3:

| Axis | −3 | +3 |
|---|---|---|
| Economy | left | right |
| Foreign policy | global | national |
| Culture | progressive | traditional |

Each party also has an **importance** for each axis: how much that axis matters to its voters.
Moving a party changes who votes for it, state by state, through the vote model: voters go to the
parties closest to them. Removing a party sends its voters wherever *they* are closest, not by a
fixed transfer. Adding a party gives it the voters near it. See [The engine](../dev/engine.md).

## Editing a party

Click a party's row to open its editor; the mark in front of it takes the party on or off the ballot. You can say whether it
is a major party, and change its name, short name, colour (a palette
or a custom colour), its position and importances on the three axes, its national swing, and its
symbol. **Delete party** removes it from the ballot; the defaults can be put back.

**Party symbol**: upload any picture and it becomes a one-colour mark drawn in the party's colour
(or white on its coloured tile). The built-in parties have default logos from Wikimedia Commons,
with their licences credited under the template picker.

## The two big parties

Two parties are the "majors": the ones the two-party squeeze favours and the map's red–blue
colouring leans on. If a major is taken off the ballot, another party takes over its place (its
"heir"), by default the closest one.

## Party templates

**Party template** swaps in another country's main parties, placed on the same three axes where
experts place them (the Chapel Hill Expert Survey's economic and GAL–TAN scales, and positions on
the EU, alliances and nationalism). Offered: the United States, Germany, the United Kingdom, South
Korea, Japan, Russia, Israel, Weimar Germany (1928–1932), Spain (2026) and Italy (1924). A
template starts from **Ideology only**, since those parties have no American vote history.

Each decade also has its own American slate (the parties of that era), and the presidential
elections the app can start from bring their real tickets.

## Presidential tickets

With the Electoral College picked, each party gets a ticket:

- presidential and vice-presidential names and pictures;
- a **home state** for each: +3 points there for the top of the ticket, +1 for the running mate;
- a **divergence** of up to ±0.5 from the party on each axis (the running mate counts a quarter).

The headline, the candidate cards, the infobox and the election-night broadcast use the ticket
names and pictures.

To add a picture from the web, press **Search Google** beside **Paste image**. It opens Google Images for that candidate or
party. Copy the picture you want, then press **Paste image**. Many pictures belong to someone: check before you share one.

## The government

When nobody has a majority in the House, the app works out who governs: the largest party looks for the nearest partners
that can all sit together, then the next largest tries. The result can be a coalition, a minority government that others
keep in office, or a new election. Its seats stand under one bracket on the seat bar.

**Negotiate** lets you lead the talks instead. Choose your party, invite partners, share out 20 cabinet posts and set the
programme. Each partner agrees or says what it wants. You can make five offers before the talks fail.

## The coalition builder

In the House, the coalition builder adds up any parties you pick against the majority line, and
lists the smallest coalitions that win (fewest parties first, then the barest majority).

## Advanced mode: issues and voter groups

**How do voters decide?** has two answers:

- **Simple: three axes** (the default), as above.
- **Advanced: issues and voter groups.** Parties are judged on ten issues (economy, taxes, health
  care, civil rights, immigration, foreign policy, crime, morality and religion, guns, environment),
  each from −3 to +3. Every place votes as a mix of voter groups by race, age, gender, education and
  religion, each with its own preferences and its own sense of which issues matter. Each era's
  parties start at their real stances.

Advanced mode adds:

- **Issue weights**: how much each issue matters against its era's weight.
- **Turnout**: how many of each party's voters, and of each voter group, turn out.
- **Candidates' backgrounds** on the tickets (race, age, sex), which pull with their groups.
- **Exit polls**: how each group voted, nationally and in each state, and who makes up the vote.
