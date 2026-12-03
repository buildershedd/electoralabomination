/**
 * "Expanded US" mode — all 71 entities (50 states + DC + 21 new
 * territories / provinces / nations) with ideology positions, axis
 * importances, populations, demographics, and apportionment helpers.
 * The three Canadian northern territories (NWT + Nunavut + Yukon) are
 * merged into a single "NT" (Northern Territories) entity.
 *
 * Positions and importances for US states override the values in
 * stateIdeology.ts when expanded mode is active, using the unified
 * dataset supplied by the user.
 */

import type { DemoProfile } from "./demographics";
import type { StateInfo } from "./states";

// ---------------------------------------------------------------------------
// Ideology positions [econ, dipl, cult] for ALL 70 entities (unified dataset)
// ---------------------------------------------------------------------------
export const EXPANDED_STATE_POSITIONS: Record<string, [number, number, number]> = {
  // US states — from the user's expandedUSPositions table
  AL: [ 2.0,  2.5,  1.5], AK: [ 2.5,  3.0,  2.5], AZ: [-0.5,  0.5, -1.5],
  AR: [ 1.0,  2.0,  1.5], CA: [-2.5, -2.0, -2.5], CO: [-1.0, -1.0, -2.0],
  CT: [-1.0, -1.5, -2.5], DE: [-0.5, -1.0, -2.0], FL: [ 0.5,  1.5,  2.0],
  GA: [ 1.5,  1.0,  0.5], HI: [-2.0, -2.5, -3.0], ID: [ 1.5,  2.5,  2.0],
  IL: [-1.5, -1.5, -2.5], IN: [ 1.5,  2.0,  3.0], IA: [-0.5,  1.0,  1.0],
  KS: [ 2.5,  2.5,  2.5], KY: [ 2.0,  2.5,  2.5], LA: [ 1.5,  2.0,  2.0],
  ME: [ 0.5, -0.5, -1.0], MD: [-1.0, -1.5, -2.5], MA: [-2.0, -2.0, -3.0],
  MI: [-0.5,  0.0, -1.0], MN: [-2.0, -1.5, -2.5], MS: [ 2.5,  2.5,  2.0],
  MO: [ 2.5,  2.0,  2.0], MT: [ 1.5,  2.5,  2.5], NE: [ 2.0,  2.5,  2.5],
  NV: [ 0.0,  0.5,  1.5], NH: [ 0.0, -0.5, -1.5], NJ: [-2.0, -1.5, -2.0],
  NM: [-1.0, -1.0, -2.0], NY: [-2.5, -2.5, -2.5], NC: [ 1.0,  1.5,  1.5],
  ND: [ 2.5,  3.0,  3.0], OH: [ 0.0,  1.0,  1.0], OK: [ 2.0,  2.5,  2.5],
  OR: [-2.0, -2.0, -2.5], PA: [-0.5,  0.5, -0.5], RI: [-2.0, -2.0, -2.5],
  SC: [ 1.5,  2.0,  2.5], SD: [ 1.5,  2.5,  2.5], TN: [ 2.0,  2.0,  1.5],
  TX: [ 1.0,  1.5, -0.5], UT: [ 1.5,  2.0,  2.5], VT: [-2.5, -2.5, -2.5],
  VA: [ 0.5,  0.5,  0.0], WA: [-2.0, -2.0, -2.5], WV: [ 1.5,  2.5,  2.0],
  WI: [-0.5,  0.5,  1.0], WY: [ 2.5,  3.0,  2.0],
  // DC — Presidential-only (same as stateIdeology.ts)
  DC: [-3.0, -2.5, -3.0],
  // Canadian provinces
  AB: [ 1.5,  2.0,  1.0], BC: [ 0.0,  0.5, -1.0], MB: [ 0.5,  1.5,  1.0],
  NB: [-0.5,  0.0,  0.5], NL: [-0.5,  0.5,  0.5], NS: [-0.5,  0.0,  0.0],
  ON: [-0.5, -0.5, -0.5], PE: [-0.5,  0.0,  0.5], QC: [-1.0, -1.0, -0.5],
  SK: [ 1.5,  2.0,  1.5],
  // Canadian territories (merged NWT + Nunavut + Yukon)
  NT: [ 0.5,  1.5,  0.5],
  // Other
  VE: [-1.5, -0.5, -1.0], CU: [-2.0, -1.0, -1.5],
  PR: [-1.0, -1.0, -1.0], AS: [-0.5, -0.5, -0.5], GU: [-0.5, -0.5, -0.5],
  KR: [ 1.0, -1.0,  0.5], JP: [ 1.5, -1.5,  0.5],
  // New entities (user-specified)
  GL: [ 0.5,  1.5,  1.0], PH: [ 0.5, -1.5, -0.5], KP: [-2.0,  2.5,  2.0],
};

// ---------------------------------------------------------------------------
// Axis importances [econImp, diplImp, cultImp] for all 71 entities
// ---------------------------------------------------------------------------
export const EXPANDED_STATE_IMPORTANCES: Record<string, [number, number, number]> = {
  // US states — from the user's expandedUSImportances table
  AL: [2.5, 2.0, 2.5], AK: [2.5, 2.5, 2.0], AZ: [2.0, 2.5, 2.5],
  AR: [2.5, 2.0, 2.5], CA: [2.5, 2.0, 2.0], CO: [2.0, 1.5, 2.0],
  CT: [1.5, 1.5, 2.0], DE: [2.0, 2.0, 2.0], FL: [2.5, 2.5, 2.5],
  GA: [2.5, 2.0, 2.5], HI: [2.0, 2.5, 2.0], ID: [2.0, 2.5, 2.5],
  IL: [2.0, 1.5, 2.0], IN: [2.5, 2.0, 2.5], IA: [2.0, 2.0, 2.0],
  KS: [2.5, 2.5, 2.5], KY: [2.0, 2.0, 2.0], LA: [2.0, 2.5, 3.0],
  ME: [2.0, 1.5, 2.0], MD: [2.0, 2.0, 2.0], MA: [2.5, 2.0, 2.5],
  MI: [2.5, 2.0, 2.5], MN: [2.0, 1.5, 2.5], MS: [2.0, 2.0, 2.5],
  MO: [2.5, 2.0, 2.5], MT: [2.5, 2.5, 2.5], NE: [2.0, 2.5, 2.5],
  NV: [2.5, 2.0, 2.0], NH: [2.5, 2.5, 2.5], NJ: [2.0, 1.5, 2.0],
  NM: [2.0, 2.0, 2.0], NY: [2.0, 2.5, 2.5], NC: [2.0, 2.0, 2.0],
  ND: [2.0, 2.5, 2.5], OH: [2.5, 2.0, 2.0], OK: [2.5, 2.5, 2.5],
  OR: [2.0, 2.0, 2.5], PA: [2.5, 2.0, 2.5], RI: [1.5, 2.0, 2.0],
  SC: [2.0, 2.0, 2.5], SD: [2.0, 2.5, 2.5], TN: [2.5, 2.0, 2.5],
  TX: [2.5, 2.5, 2.5], UT: [2.5, 2.0, 2.5], VT: [2.0, 2.0, 2.5],
  VA: [2.5, 2.0, 2.0], WA: [2.5, 2.0, 2.0], WV: [2.5, 2.5, 2.0],
  WI: [2.0, 2.0, 2.5], WY: [2.5, 3.0, 2.5],
  // DC
  DC: [2.5, 2.0, 3.0],
  // Canadian provinces
  AB: [2.5, 2.0, 2.0], BC: [2.0, 2.0, 2.5], MB: [2.0, 1.5, 2.0],
  NB: [2.0, 1.5, 1.5], NL: [2.0, 1.5, 1.5], NS: [2.0, 1.5, 1.5],
  ON: [2.5, 2.0, 2.0], PE: [1.5, 1.5, 1.5], QC: [2.5, 2.0, 2.0],
  SK: [2.0, 1.5, 1.5],
  // Canadian territories (merged NWT + Nunavut + Yukon)
  NT: [1.5, 1.5, 1.5],
  // Other
  VE: [2.0, 1.5, 2.0], CU: [2.0, 1.5, 2.0],
  PR: [2.0, 1.5, 2.0], AS: [1.5, 1.5, 1.5], GU: [1.5, 1.5, 1.5],
  KR: [2.5, 2.5, 2.0], JP: [2.5, 2.5, 2.0],
  // New entities (user-specified; importances may be negative as given)
  GL: [2.0, 2.0, 2.5], PH: [2.0, -1.0, -0.5], KP: [-1.5, 2.5, 2.5],
};

// ---------------------------------------------------------------------------
// Populations for ALL 71 entities (used for Huntington–Hill apportionment).
// Sources: 2020 US Census (US states), 2021 Canada Census, various estimates.
// DC is excluded — it still gets its 3 fixed electoral votes in Presidential
// mode but doesn't participate in House apportionment.
// ---------------------------------------------------------------------------
export const EXPANDED_POPULATIONS: Record<string, number> = {
  // US 50 states (2020 Census)
  AL: 5030053, AK:  736081, AZ:  7158923, AR: 3013756, CA: 39576757,
  CO: 5782171, CT:  3608298, DE:   990837, FL: 21570527, GA: 10725274,
  HI: 1460137, ID:  1841377, IL: 12822739, IN:  6790280, IA:  3192406,
  KS: 2940865, KY:  4509342, LA:  4661468, ME:  1363582, MD:  6185278,
  MA: 7033469, MI: 10084442, MN:  5709752, MS:  2961279, MO:  6160281,
  MT: 1085407, NE:  1963333, NV:  3108462, NH:  1377529, NJ:  9294493,
  NM: 2120220, NY: 20215751, NC: 10453948, ND:   779702, OH: 11808848,
  OK: 3963516, OR:  4241500, PA: 13011844, RI:  1098163, SC:  5124712,
  SD:  887770, TN:  6916897, TX: 29183290, UT:  3275252, VT:   643503,
  VA: 8654542, WA:  7715946, WV:  1795045, WI:  5897473, WY:   577719,
  // Canadian provinces (2021 Census)
  AB: 4262635, BC: 5000879, MB: 1342153, NB:  775610, NL:  520553,
  NS:  969383, ON: 13448494, PE:  154331, QC: 8501833, SK: 1132505,
  // Canadian territories — merged NWT + Nunavut + Yukon (2021 Census)
  NT:   117962,   // 41,786 + 35,944 + 40,232
  // Other entities (recent census / estimates)
  VE: 28887118, CU: 11333483,
  PR:  3392851,   // Puerto Rico (3,285,874) + US Virgin Islands (106,977)
  AS:    55197,   // American Samoa
  GU:   205269,   // Guam (153,836) + Northern Mariana Islands (51,433)
  KR: 51709098,   // South Korea
  JP: 125124989,  // Japan
  // New entities
  GL:     56081,  // Greenland
  PH: 113880328,  // Philippines
  KP:  25778816,  // North Korea
};

/**
 * Total population of all 71 entities in expanded mode.
 * Used to derive the Wyoming Rule seat count.
 */
export const EXPANDED_TOTAL_POPULATION: number = Object.values(EXPANDED_POPULATIONS).reduce(
  (a, b) => a + b,
  0,
);

/**
 * Smallest entity population in the expanded set.
 * Nunavut (NU) at 35,944 — determines the Wyoming Rule house size.
 */
export const EXPANDED_SMALLEST_POP: number = Math.min(...Object.values(EXPANDED_POPULATIONS));

/**
 * Wyoming Rule for the 70-entity expanded set.
 * = round(total_population / smallest_entity_population)
 * ≈ 16,360 (Nunavut is the floor at 35,944 people).
 */
export const EXPANDED_WYOMING_RULE_SIZE: number = Math.round(
  EXPANDED_TOTAL_POPULATION / EXPANDED_SMALLEST_POP,
);

// ---------------------------------------------------------------------------
// Apportionment over all 70 entities via Huntington–Hill
// ---------------------------------------------------------------------------

/**
 * Huntington–Hill apportionment over all 70 expanded entities.
 * Minimum house size = 71 (one seat per entity).
 */
export function apportionExpanded(houseSize: number): Record<string, number> {
  const entities = Object.keys(EXPANDED_POPULATIONS);
  const safeSize = Math.max(houseSize, entities.length);
  const seats: Record<string, number> = {};
  for (const e of entities) seats[e] = 1;
  let remaining = safeSize - entities.length;

  const priorities: Record<string, number> = {};
  for (const e of entities) {
    priorities[e] = EXPANDED_POPULATIONS[e] / Math.sqrt(2);
  }

  while (remaining > 0) {
    let best = entities[0];
    let bestPri = priorities[best];
    for (let i = 1; i < entities.length; i++) {
      if (priorities[entities[i]] > bestPri) {
        bestPri = priorities[entities[i]];
        best = entities[i];
      }
    }
    seats[best] += 1;
    const n = seats[best];
    priorities[best] = EXPANDED_POPULATIONS[best] / Math.sqrt(n * (n + 1));
    remaining -= 1;
  }
  return seats;
}

/**
 * Equal-entity apportionment: every entity gets the same base count,
 * with remainders going to the most-populous entities.
 */
export function apportionEqualExpanded(houseSize: number): Record<string, number> {
  const entities = Object.keys(EXPANDED_POPULATIONS);
  const base = Math.floor(houseSize / entities.length);
  const remainder = houseSize % entities.length;
  const sorted = [...entities].sort(
    (a, b) => EXPANDED_POPULATIONS[b] - EXPANDED_POPULATIONS[a],
  );
  const seats: Record<string, number> = {};
  for (const e of entities) seats[e] = base;
  for (let i = 0; i < remainder; i++) seats[sorted[i]] += 1;
  return seats;
}

// ---------------------------------------------------------------------------
// Pre-computed apportionments for all standard house sizes
// (stored so the UI can display them instantly without recomputing)
// ---------------------------------------------------------------------------
export const EXPANDED_APPORTIONMENTS: Record<number, Record<string, number>> = (() => {
  const sizes = [71, 100, 435, 500, 538, 1000, EXPANDED_WYOMING_RULE_SIZE, 100000];
  const out: Record<number, Record<string, number>> = {};
  for (const s of sizes) out[s] = apportionExpanded(s);
  return out;
})();

// ---------------------------------------------------------------------------
// Demographic profiles for the 20 NEW entities
// (US state demos already in demographics.ts)
// ---------------------------------------------------------------------------
export const EXPANDED_DEMOGRAPHICS: Record<string, DemoProfile> = {
  AB: { urban: 83, college: 35, nonWhite: 30, senior: 13 },
  BC: { urban: 88, college: 37, nonWhite: 40, senior: 18 },
  MB: { urban: 73, college: 29, nonWhite: 30, senior: 16 },
  NB: { urban: 55, college: 26, nonWhite: 10, senior: 19 },
  NL: { urban: 59, college: 27, nonWhite:  8, senior: 20 },
  NS: { urban: 57, college: 30, nonWhite: 10, senior: 21 },
  ON: { urban: 86, college: 38, nonWhite: 42, senior: 17 },
  PE: { urban: 46, college: 26, nonWhite:  9, senior: 20 },
  QC: { urban: 82, college: 35, nonWhite: 22, senior: 18 },
  SK: { urban: 67, college: 30, nonWhite: 22, senior: 15 },
  NT: { urban: 56, college: 23, nonWhite: 58, senior:  9 },
  VE: { urban: 88, college: 20, nonWhite: 75, senior: 10 },
  CU: { urban: 78, college: 25, nonWhite: 65, senior: 18 },
  PR: { urban: 94, college: 28, nonWhite: 70, senior: 21 },
  AS: { urban: 87, college: 15, nonWhite: 96, senior:  7 },
  GU: { urban: 95, college: 26, nonWhite: 90, senior:  9 },
  KR: { urban: 82, college: 50, nonWhite:  2, senior: 17 },
  JP: { urban: 92, college: 52, nonWhite:  2, senior: 29 },
  GL: { urban: 87, college: 20, nonWhite: 90, senior: 11 },
  PH: { urban: 47, college: 24, nonWhite: 99, senior:  5 },
  KP: { urban: 62, college: 20, nonWhite:  2, senior: 10 },
};

// ---------------------------------------------------------------------------
// StateInfo entries for the 21 new entities
// col / row place them in rows 7–9 to the right of the US hex-grid.
// pvi is an approximate D/R lean (positive = D-leaning, negative = R-leaning)
// derived from the ideology position vector.
// ---------------------------------------------------------------------------
export const EXPANDED_STATES: StateInfo[] = [
  // Canadian provinces (row 7)
  { abbr: "AB", name: "Alberta",                      districts: 0, col: 0, row: 7, pvi: -8,  expandedOnly: true },
  { abbr: "BC", name: "British Columbia",              districts: 0, col: 1, row: 7, pvi:  5,  expandedOnly: true },
  { abbr: "MB", name: "Manitoba",                      districts: 0, col: 2, row: 7, pvi: -2,  expandedOnly: true },
  { abbr: "NB", name: "New Brunswick",                 districts: 0, col: 3, row: 7, pvi:  3,  expandedOnly: true },
  { abbr: "NL", name: "Newfoundland and Labrador",     districts: 0, col: 4, row: 7, pvi:  4,  expandedOnly: true },
  { abbr: "NS", name: "Nova Scotia",                   districts: 0, col: 5, row: 7, pvi:  3,  expandedOnly: true },
  { abbr: "ON", name: "Ontario",                       districts: 0, col: 6, row: 7, pvi:  4,  expandedOnly: true },
  { abbr: "PE", name: "Prince Edward Island",          districts: 0, col: 7, row: 7, pvi:  3,  expandedOnly: true },
  { abbr: "QC", name: "Quebec",                        districts: 0, col: 8, row: 7, pvi:  6,  expandedOnly: true },
  { abbr: "SK", name: "Saskatchewan",                  districts: 0, col: 9, row: 7, pvi: -6,  expandedOnly: true },
  // Canadian territories (row 8) — merged NWT + Nunavut + Yukon
  { abbr: "NT", name: "Northern Territories",          districts: 0, col: 0, row: 8, pvi: -1,  expandedOnly: true },
  // US territories (row 8)
  { abbr: "PR", name: "Puerto Rico & Virgin Islands",  districts: 0, col: 1, row: 8, pvi:  7,  expandedOnly: true },
  { abbr: "AS", name: "American Samoa",                districts: 0, col: 2, row: 8, pvi:  3,  expandedOnly: true },
  { abbr: "GU", name: "Guam & Northern Mariana Is.",   districts: 0, col: 3, row: 8, pvi:  3,  expandedOnly: true },
  // Other nations (row 8)
  { abbr: "VE", name: "Venezuela",                     districts: 0, col: 4, row: 8, pvi:  8,  expandedOnly: true },
  { abbr: "CU", name: "Cuba",                          districts: 0, col: 5, row: 8, pvi: 10,  expandedOnly: true },
  { abbr: "KR", name: "South Korea",                   districts: 0, col: 6, row: 8, pvi: -2,  expandedOnly: true },
  { abbr: "JP", name: "Japan",                         districts: 0, col: 7, row: 8, pvi: -3,  expandedOnly: true },
  { abbr: "KP", name: "North Korea",                   districts: 0, col: 8, row: 8, pvi: -6,  expandedOnly: true },
  { abbr: "PH", name: "Philippines",                   districts: 0, col: 9, row: 8, pvi:  2,  expandedOnly: true },
  // New off-shore entity drawn on the main map (row 9)
  { abbr: "GL", name: "Greenland",                     districts: 0, col: 0, row: 9, pvi: -3,  expandedOnly: true },
];

/** All 21 new entity abbreviations in display order. */
export const EXPANDED_ENTITY_ABBRS: readonly string[] = EXPANDED_STATES.map((s) => s.abbr);
