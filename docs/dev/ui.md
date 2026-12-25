# What goes on the page

The owner's rules for the interface, from a video he picked ("How to unslop your UI, part 1", @gkurttech,
December 2026). They hold for every theme; Decision Maker keeps its own look, and Aero copies Windows 7.

1. **No coloured bars down the left edge** of rows, cards or notes. A party shows as its symbol or a small
   square; a selected row has a tint. (Decision Maker keeps its party edges.)
2. **No extra text.** A label or a heading that says it needs no sentence under it. What is informative but
   not needed goes into a note (below). A button, an option or a card has its name on it and no second line; what
   it means is its note. (Aero's ribbon keeps the line under a House size.)
3. **No dialog over a dialog.** The update offer waits for What's new to close.
4. **Plain words.** A button says what it does: "Choose a map", not "Main menu".
5. **Look again and take more out.** A column, a figure or a line that is empty or zero doesn't show.
6. **Badges are for exceptions.** What every row has isn't a badge.
7. **Nothing moves as the page loads.** The map's tools and its box stand there from the start, and what is
   still loading is said in the map's corner.
8. **The whole row or card is the button**, not a small one at its end (`.row-open`, `.row-link`).
9. **Do it as real apps do.** Each theme follows its own system's.
10. **One loading picture**, the shape of what is coming.

Votes and percentages beside a party stay on the page.

## Notes

`src/ui/Tip.tsx`. `<Tip text={t("…")}>words</Tip>`, `<Noted tip={…}>` for a whole button,
option or row, or `useTip` for anything else. The note opens when
the pointer rests on the words for two seconds, or a finger is held on them for half a second. There is no
icon. Screen readers get it as the words' description. A `Contest` takes it as `tip`; on Aero's ribbon it is the
group's own tooltip. Don't use `title=""` for anything worth reading: a phone never shows it.

What must be seen without looking for it stays on the page: errors, what is still loading, a count such as the
number of electors, and that pictures aren't part of a share link.

## Lists inside menus

An open drop-down (`.ea-listbox`, `src/ui/selectPopup.ts`) is drawn at the end of the page, not inside the menu its
`<select>` is in. A menu that closes on a press outside itself has to ask `within(box, e.target)` from that file, not
`box.contains(e.target)`, or it closes before the choice is made. Try such a menu with real clicks: setting the value
from a test doesn't show it.
