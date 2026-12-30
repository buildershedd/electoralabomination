// Advanced mode: the issues voters weigh, the groups they belong to, and how both changed by era.
//
// Every stance and preference is on one scale per issue, -3 (the left or progressive answer) to +3
// (the right or conservative one). A party's default stance on each issue comes from its three axis
// positions (STANCE_MAP), so untouched parties in Advanced mode vote exactly as in Simple mode; a
// stance set by hand, or an issue made more or less important, moves the vote from there.
//
// The groups are five separate dimensions of the electorate (a voter is in one category of each).
// Each category has a position on the three axes in each era band, from which its preference on
// every issue follows, plus a few issue-specific leanings and priorities. They are this app's
// estimates, drawn from the broad patterns in exit polls and the American National Election
// Studies, not survey numbers.
import type { Vec3 } from "../engine/types.ts";

export const ISSUES = ["economy", "taxes", "healthcare", "civilRights", "immigration", "foreign", "crime", "morality", "guns", "environment"] as const;
export type IssueId = (typeof ISSUES)[number];

/** each issue's stance from the three axes [economy, foreign policy, culture] */
export const STANCE_MAP: Record<IssueId, Vec3> = {
  economy: [1, 0, 0],
  taxes: [0.9, 0, 0.1],
  healthcare: [0.9, 0, 0.2],
  civilRights: [0.2, 0, 0.9],
  immigration: [0.1, 0.6, 0.5],
  foreign: [0, 1, 0],
  crime: [0.2, 0.2, 0.7],
  morality: [0, 0, 1],
  guns: [0.3, 0.2, 0.6],
  environment: [0.7, 0.1, 0.3],
};
export const stanceFromAxes = (pos: Vec3, issue: IssueId) => STANCE_MAP[issue].reduce((a, w, k) => a + w * pos[k], 0);

export const DIMENSIONS = ["race", "age", "gender", "education", "religion"] as const;
export type DimensionId = (typeof DIMENSIONS)[number];
/** every category, in the order the composition tables use */
export const CATEGORIES = [
  ["white", "race"], ["black", "race"], ["hispanic", "race"], ["asian", "race"], ["otherRace", "race"],
  ["young", "age"], ["middle", "age"], ["senior", "age"],
  ["men", "gender"], ["women", "gender"],
  ["college", "education"], ["noCollege", "education"],
  ["evangelical", "religion"], ["mainline", "religion"], ["blackProtestant", "religion"], ["catholic", "religion"], ["lds", "religion"], ["jewish", "religion"], ["none", "religion"], ["otherFaith", "religion"],
] as const;
export type CategoryId = (typeof CATEGORIES)[number][0];
export const NCAT = CATEGORIES.length;

/**
 * How each group voted in 2024 (Harris, Trump): the national exit poll (Edison Research, for
 * NBC, CNN, ABC and CBS) for race, age, sex and education; Pew Research Center's validated
 * voters for religion. Ages are 18–44, 45–64 and 65+, combined from the poll's finer bands by their share of voters.
 */
export const EXIT_2024: Record<CategoryId, [number, number]> = {
  white: [43, 55], black: [86, 12], hispanic: [52, 46], asian: [56, 38], otherRace: [43, 53],
  young: [51, 46], middle: [44, 54], senior: [49, 50],
  men: [44, 54], women: [54, 44],
  college: [55, 42], noCollege: [42, 56],
  evangelical: [18, 81], mainline: [41, 58], blackProtestant: [83, 15], catholic: [43, 55], lds: [33, 62], jewish: [67, 32], none: [70, 28], otherFaith: [60, 33],
};
/**
 * The exit poll's group gaps come from each group's issue positions; these log-odds offsets
 * (Democrats against Republicans, per group) bring the default parties' 2024 result in line
 * with EXIT_2024 across the country. Fitted by tools/fit-exit-poll.ts; used from 2010 on.
 */
export const EXIT_CAL: Record<CategoryId, number> = {
  white: -0.025, black: 0.676, hispanic: -0.282, asian: -0.717, otherRace: -0.657, young: -0.633, middle: 0.29, senior: 0.655, men: 0.327, women: -0.284, college: -0.651, noCollege: 0.435,
  evangelical: 0.582, mainline: -0.025, blackProtestant: 1.181, catholic: 0.088, lds: 0.91, jewish: -0.848, none: -0.654, otherFaith: -0.236,
};

type Band = "newDeal" | "sixties" | "nineties" | "today";
/** the era band of a slate year */
export const bandOf = (slate: string): Band => {
  const y = Number(slate);
  return y < 1960 ? "newDeal" : y < 1990 ? "sixties" : y < 2010 ? "nineties" : "today";
};

/** each category's position on the three axes, by era band (0 = the middle of the electorate) */
const POS: Record<Band, Partial<Record<CategoryId, Vec3>>> = {
  newDeal: {
    white: [0.3, 0.2, 0.4], black: [-0.2, -0.5, 0.2], hispanic: [-1, 0, 0.8], asian: [0, 0, 0.5], otherRace: [-0.5, 0, 0.5],
    young: [-0.4, -0.2, 0], middle: [0, 0, 0.3], senior: [0.3, 0.3, 0.6],
    men: [0, 0.1, 0.2], women: [0.1, 0, 0.5],
    college: [1.2, -0.5, -0.2], noCollege: [-0.4, 0.2, 0.5],
    evangelical: [0.3, 0.5, 1.8], mainline: [0.8, 0, 0.6], blackProtestant: [-0.2, -0.3, 0.8], catholic: [-1.2, 0, 0.9], lds: [0.5, 0.3, 1.2], jewish: [-1.5, -1.5, -1], none: [-0.5, -0.5, -1.5], otherFaith: [-0.5, -0.5, -0.5],
  },
  sixties: {
    white: [0.4, 0.1, 0.6], black: [-1.8, -0.5, 0], hispanic: [-1.2, 0, 0.6], asian: [0, -0.2, 0.4], otherRace: [-0.5, 0, 0.4],
    young: [-0.5, -0.6, -0.6], middle: [0.1, 0.1, 0.4], senior: [0.4, 0.4, 0.9],
    men: [0.2, 0.3, 0.4], women: [0, -0.2, 0.5],
    college: [0.8, -0.6, -0.5], noCollege: [-0.3, 0.2, 0.6],
    evangelical: [0.5, 0.6, 2], mainline: [0.7, -0.2, 0.3], blackProtestant: [-1.8, -0.4, 0.6], catholic: [-1, -0.2, 0.6], lds: [0.8, 0.4, 1.5], jewish: [-1.5, -1, -1.5], none: [-0.6, -0.6, -1.8], otherFaith: [-0.6, -0.5, -0.6],
  },
  nineties: {
    white: [0.5, 0.2, 0.6], black: [-2, -0.6, 0.3], hispanic: [-1, 0, 0.3], asian: [0.2, -0.2, 0], otherRace: [-0.4, 0, 0.3],
    young: [-0.3, -0.3, -0.6], middle: [0.2, 0.1, 0.3], senior: [0, 0.3, 0.8],
    men: [0.4, 0.3, 0.4], women: [-0.3, -0.2, 0.2],
    college: [0.6, -0.4, -0.6], noCollege: [-0.3, 0.3, 0.5],
    evangelical: [0.8, 0.6, 2.2], mainline: [0.6, -0.1, 0.2], blackProtestant: [-2, -0.5, 0.7], catholic: [-0.2, 0, 0.6], lds: [1, 0.6, 1.8], jewish: [-1.2, -0.8, -1.8], none: [-0.6, -0.6, -2], otherFaith: [-0.6, -0.5, -0.8],
  },
  today: {
    white: [0.5, 0.6, 0.7], black: [-2, -0.8, 0.2], hispanic: [-0.3, 0.2, 0.6], asian: [-0.3, -0.3, -0.2], otherRace: [-0.3, 0, 0.2],
    young: [-0.8, -0.8, -1.2], middle: [0.2, 0.3, 0.4], senior: [0.4, 0.4, 0.6],
    men: [0.5, 0.5, 0.5], women: [-0.5, -0.4, -0.4],
    college: [-0.4, -1, -1.2], noCollege: [0.4, 0.8, 0.8],
    evangelical: [1, 1, 2.4], mainline: [0.3, 0.2, 0.3], blackProtestant: [-2, -0.6, 0.4], catholic: [0.1, 0.3, 0.4], lds: [1, 0.3, 1.8], jewish: [-1.2, -1, -1.8], none: [-1, -1, -2.2], otherFaith: [-0.8, -0.8, -1],
  },
};

/** leanings that the axes alone don't give (added to the issue preference), all eras unless banded */
const TILT: Partial<Record<CategoryId, Partial<Record<IssueId, number>>>> = {
  black: { civilRights: -2.5, crime: -0.8 },
  blackProtestant: { civilRights: -2 },
  hispanic: { immigration: -0.8 },
  asian: { immigration: -1 },
  women: { guns: -0.6, healthcare: -0.3 },
  men: { guns: 0.5 },
  senior: { healthcare: -0.4 },
  catholic: { morality: 0.5, immigration: -0.4 },
  jewish: { foreign: -0.5, civilRights: -0.8 },
};

/** how much more (or less) each category cares about an issue than the average voter */
const IMPORTANCE: Partial<Record<CategoryId, Partial<Record<IssueId, number>>>> = {
  black: { civilRights: 2.5, crime: 1.3, economy: 1.2 },
  blackProtestant: { civilRights: 1.6, morality: 1.2 },
  hispanic: { immigration: 1.3, economy: 1.3 },
  asian: { immigration: 1.3, foreign: 1.2 },
  white: { taxes: 1.1 },
  young: { environment: 1.5, healthcare: 1.1, morality: 0.8 },
  senior: { healthcare: 1.5, taxes: 1.2, crime: 1.2 },
  men: { guns: 1.3, economy: 1.1, foreign: 1.1 },
  women: { healthcare: 1.3, morality: 1.15 },
  college: { environment: 1.3, foreign: 1.2, civilRights: 1.1 },
  noCollege: { economy: 1.3, immigration: 1.2 },
  evangelical: { morality: 2, guns: 1.2 },
  catholic: { morality: 1.3 },
  lds: { morality: 1.6 },
  jewish: { foreign: 1.5, civilRights: 1.2 },
  none: { morality: 1.4, environment: 1.2 },
};

/** how much each issue weighed in each slate's election (0-1) */
export const SALIENCE: Record<string, Record<IssueId, number>> = {
  "1932": { economy: 1, taxes: 0.5, healthcare: 0.1, civilRights: 0.15, immigration: 0.3, foreign: 0.2, crime: 0.4, morality: 0.6, guns: 0.05, environment: 0.05 },
  "1940": { economy: 0.8, taxes: 0.4, healthcare: 0.1, civilRights: 0.15, immigration: 0.2, foreign: 1, crime: 0.2, morality: 0.2, guns: 0.05, environment: 0.05 },
  "1948": { economy: 0.8, taxes: 0.4, healthcare: 0.3, civilRights: 0.7, immigration: 0.2, foreign: 0.7, crime: 0.2, morality: 0.2, guns: 0.05, environment: 0.05 },
  "1952": { economy: 0.6, taxes: 0.5, healthcare: 0.2, civilRights: 0.4, immigration: 0.2, foreign: 1, crime: 0.4, morality: 0.3, guns: 0.05, environment: 0.05 },
  "1960": { economy: 0.7, taxes: 0.4, healthcare: 0.4, civilRights: 0.6, immigration: 0.2, foreign: 0.9, crime: 0.2, morality: 0.5, guns: 0.05, environment: 0.1 },
  "1968": { economy: 0.5, taxes: 0.4, healthcare: 0.3, civilRights: 0.9, immigration: 0.1, foreign: 1, crime: 0.9, morality: 0.5, guns: 0.3, environment: 0.2 },
  "1992": { economy: 1, taxes: 0.7, healthcare: 0.8, civilRights: 0.3, immigration: 0.3, foreign: 0.3, crime: 0.5, morality: 0.5, guns: 0.4, environment: 0.4 },
  "2000": { economy: 0.7, taxes: 0.7, healthcare: 0.7, civilRights: 0.3, immigration: 0.15, foreign: 0.3, crime: 0.4, morality: 0.8, guns: 0.5, environment: 0.4 },
  "2008": { economy: 1, taxes: 0.6, healthcare: 0.7, civilRights: 0.4, immigration: 0.4, foreign: 0.8, crime: 0.2, morality: 0.4, guns: 0.3, environment: 0.5 },
  "2012": { economy: 1, taxes: 0.8, healthcare: 0.8, civilRights: 0.4, immigration: 0.5, foreign: 0.5, crime: 0.2, morality: 0.6, guns: 0.3, environment: 0.3 },
  "2016": { economy: 0.8, taxes: 0.4, healthcare: 0.6, civilRights: 0.5, immigration: 0.9, foreign: 0.5, crime: 0.5, morality: 0.6, guns: 0.6, environment: 0.4 },
  "2020": { economy: 0.8, taxes: 0.4, healthcare: 1, civilRights: 0.8, immigration: 0.6, foreign: 0.3, crime: 0.6, morality: 0.5, guns: 0.5, environment: 0.6 },
  "2024": { economy: 1, taxes: 0.4, healthcare: 0.6, civilRights: 0.4, immigration: 1, foreign: 0.5, crime: 0.6, morality: 0.9, guns: 0.5, environment: 0.5 },
};

export interface EraIssues {
  salience: Record<IssueId, number>;
  /** [category * ISSUES.length + issue]: preferred stance */
  pref: Float64Array;
  /** [category * ISSUES.length + issue]: importance multiplier */
  imp: Float64Array;
}
const eraCache = new Map<string, EraIssues>();
/** the issue picture of a slate's election */
export function eraIssues(slate: string): EraIssues {
  const hit = eraCache.get(slate);
  if (hit) return hit;
  const band = POS[bandOf(slate)];
  const I = ISSUES.length;
  const pref = new Float64Array(NCAT * I);
  const imp = new Float64Array(NCAT * I).fill(1);
  CATEGORIES.forEach(([cat], c) => {
    const p = band[cat] ?? [0, 0, 0];
    ISSUES.forEach((iss, i) => {
      pref[c * I + i] = stanceFromAxes(p as Vec3, iss) + (TILT[cat]?.[iss] ?? 0);
      imp[c * I + i] = IMPORTANCE[cat]?.[iss] ?? 1;
    });
  });
  const out = { salience: SALIENCE[slate] ?? SALIENCE["2024"], pref, imp };
  eraCache.set(slate, out);
  return out;
}
