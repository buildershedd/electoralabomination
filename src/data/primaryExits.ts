// How voter groups voted in the five real primaries, as CBS and NBC News reported their exit polls (read December 2026),
// and who could vote where. Only figures those reports print are here; a group not listed is left to issues and makeup.
//
// 2016 D: cbsnews.com/news/democratic-primary-electorate-key-findings-from-the-exit-polls
// 2008 D: cbsnews.com/news/starting-gate-a-final-look-back/ (and NBC's 2016 comparison for those over 65)
// 2020 D: cbsnews.com/news/super-tuesday-exit-polls-highlights-from-the-race/ (Super Tuesday only) and
//         cbsnews.com/news/how-joe-biden-became-the-presumptive-nominee-polling-analysis (men)
// 2016 R: cbsnews.com/news/donald-trump-gop-convention-2016-how-he-got-here
// 2008 R: nbcnews.com/id/wbna23035476 (February 5 only)
import type { CategoryId } from "./issues.ts";

export interface FieldExit {
  /** % of each candidate among a group's voters */
  groups: Partial<Record<CategoryId, Record<string, number>>>;
  /** the same for independents, where reported */
  independents?: Record<string, number>;
  /** independents' part of the electorate where they may vote (0–1). Reported as 22% of all voters in 2016 D and
   *  about a fifth in 2008 D; a guess for the others. */
  share: number;
}

export const PRIMARY_EXITS: Record<string, FieldExit> = {
  "2016D": {
    groups: {
      white: { clinton: 48, sanders: 50 },
      black: { clinton: 77, sanders: 22 },
      // ages 18–44 are under-30 (71% Sanders, 17 of 40 parts) and 30–44 (even)
      young: { clinton: 40, sanders: 59 },
      middle: { clinton: 64, sanders: 35 },
      senior: { clinton: 71, sanders: 28 },
    },
    independents: { clinton: 35, sanders: 64 },
    share: 0.3,
  },
  "2008D": {
    groups: {
      white: { clinton: 54, obama: 39 },
      black: { obama: 84, clinton: 14 },
      hispanic: { clinton: 62, obama: 35 },
      senior: { clinton: 61, obama: 33 },
    },
    // "threw their support behind Obama": no figure printed
    independents: { obama: 55, clinton: 37 },
    share: 0.27,
  },
  "2020D": {
    groups: {
      white: { biden: 30, sanders: 28 },
      black: { biden: 55, sanders: 17 },
      hispanic: { biden: 23, sanders: 45 },
      young: { biden: 17, sanders: 48 },
      middle: { biden: 40, sanders: 18 },
      senior: { biden: 40, sanders: 18 },
      men: { biden: 37, sanders: 35 },
    },
    share: 0.3,
  },
  "2016R": {
    groups: {
      evangelical: { trump: 40, cruz: 33 },
      noCollege: { trump: 47, cruz: 27 },
    },
    share: 0.3,
  },
  "2008R": {
    groups: { evangelical: { huckabee: 33, romney: 31, mccain: 30 } },
    share: 0.25,
  },
};

export type Access = "open" | "semi" | "closed";
// The 2016 Democratic schedule's "Type" column (Wikipedia), used for every Democratic year; Republicans differ where
// listed. Entered by hand: states change these rules between years.
const OPEN = "SC AL AR GA MN TN TX VT VA MI MS IL MO OH ID UT WA WI IN MT ND IA".split(" ");
const SEMI = "NH MA OK NC HI RI WV CA NJ SD".split(" ");
const R_CLOSED = ["CA", "UT", "OK", "ID", "HI"];
export const access = (party: "D" | "R", state: string): Access =>
  party === "R" && R_CLOSED.includes(state) ? "closed" : OPEN.includes(state) ? "open" : SEMI.includes(state) ? "semi" : "closed";
