/**
 * Approximate per-state demographic profiles (illustrative, not authoritative).
 * Values are percentages. urban = % living in urbanised areas,
 * college = % adults 25+ with a bachelor's degree, nonWhite = % non-Hispanic
 * White's complement, senior = % age 65+.
 */
export type DemoProfile = {
  urban: number;
  college: number;
  nonWhite: number;
  senior: number;
};

export const DEMOGRAPHICS: Record<string, DemoProfile> = {
  AL: { urban: 59, college: 25, nonWhite: 35, senior: 17 },
  AK: { urban: 64, college: 30, nonWhite: 39, senior: 12 },
  AZ: { urban: 89, college: 30, nonWhite: 47, senior: 18 },
  AR: { urban: 56, college: 23, nonWhite: 26, senior: 17 },
  CA: { urban: 94, college: 35, nonWhite: 60, senior: 14 },
  CO: { urban: 86, college: 42, nonWhite: 32, senior: 15 },
  CT: { urban: 88, college: 39, nonWhite: 33, senior: 18 },
  DE: { urban: 84, college: 32, nonWhite: 36, senior: 19 },
  FL: { urban: 91, college: 31, nonWhite: 47, senior: 21 },
  GA: { urban: 75, college: 32, nonWhite: 47, senior: 15 },
  HI: { urban: 92, college: 33, nonWhite: 75, senior: 20 },
  ID: { urban: 71, college: 29, nonWhite: 18, senior: 16 },
  IL: { urban: 88, college: 36, nonWhite: 38, senior: 17 },
  IN: { urban: 73, college: 27, nonWhite: 21, senior: 17 },
  IA: { urban: 64, college: 30, nonWhite: 15, senior: 17 },
  KS: { urban: 74, college: 34, nonWhite: 24, senior: 17 },
  KY: { urban: 58, college: 25, nonWhite: 16, senior: 17 },
  LA: { urban: 73, college: 25, nonWhite: 41, senior: 17 },
  ME: { urban: 39, college: 33, nonWhite: 7, senior: 21 },
  MD: { urban: 87, college: 41, nonWhite: 51, senior: 17 },
  MA: { urban: 92, college: 46, nonWhite: 30, senior: 18 },
  MI: { urban: 75, college: 30, nonWhite: 25, senior: 18 },
  MN: { urban: 73, college: 38, nonWhite: 22, senior: 17 },
  MS: { urban: 49, college: 23, nonWhite: 43, senior: 17 },
  MO: { urban: 70, college: 30, nonWhite: 22, senior: 17 },
  MT: { urban: 56, college: 33, nonWhite: 13, senior: 19 },
  NE: { urban: 73, college: 33, nonWhite: 21, senior: 16 },
  NV: { urban: 94, college: 26, nonWhite: 50, senior: 16 },
  NH: { urban: 60, college: 38, nonWhite: 11, senior: 19 },
  NJ: { urban: 95, college: 41, nonWhite: 44, senior: 17 },
  NM: { urban: 75, college: 28, nonWhite: 63, senior: 18 },
  NY: { urban: 88, college: 37, nonWhite: 44, senior: 17 },
  NC: { urban: 67, college: 33, nonWhite: 37, senior: 17 },
  ND: { urban: 60, college: 31, nonWhite: 16, senior: 16 },
  OH: { urban: 78, college: 30, nonWhite: 22, senior: 18 },
  OK: { urban: 66, college: 26, nonWhite: 32, senior: 16 },
  OR: { urban: 81, college: 35, nonWhite: 23, senior: 19 },
  PA: { urban: 78, college: 33, nonWhite: 24, senior: 19 },
  RI: { urban: 90, college: 36, nonWhite: 27, senior: 18 },
  SC: { urban: 67, college: 29, nonWhite: 35, senior: 18 },
  SD: { urban: 56, college: 30, nonWhite: 17, senior: 17 },
  TN: { urban: 66, college: 28, nonWhite: 25, senior: 17 },
  TX: { urban: 84, college: 32, nonWhite: 59, senior: 13 },
  UT: { urban: 90, college: 36, nonWhite: 21, senior: 12 },
  VT: { urban: 35, college: 39, nonWhite: 6, senior: 21 },
  VA: { urban: 75, college: 40, nonWhite: 39, senior: 16 },
  WA: { urban: 84, college: 38, nonWhite: 31, senior: 17 },
  WV: { urban: 49, college: 23, nonWhite: 7, senior: 21 },
  WI: { urban: 70, college: 31, nonWhite: 18, senior: 18 },
  WY: { urban: 64, college: 28, nonWhite: 14, senior: 17 },
  // DC — included for Presidential synthesis only.
  DC: { urban: 100, college: 62, nonWhite: 63, senior: 13 },
  // Expanded-mode entities (Canadian provinces, territories, and others).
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
  NT: { urban: 55, college: 25, nonWhite: 55, senior:  9 },
  NU: { urban: 36, college: 15, nonWhite: 90, senior:  6 },
  YT: { urban: 76, college: 30, nonWhite: 30, senior: 12 },
  VE: { urban: 88, college: 20, nonWhite: 75, senior: 10 },
  CU: { urban: 78, college: 25, nonWhite: 65, senior: 18 },
  PR: { urban: 94, college: 28, nonWhite: 70, senior: 21 },
  AS: { urban: 87, college: 15, nonWhite: 96, senior:  7 },
  GU: { urban: 95, college: 26, nonWhite: 90, senior:  9 },
  KR: { urban: 82, college: 50, nonWhite:  2, senior: 17 },
  JP: { urban: 92, college: 52, nonWhite:  2, senior: 29 },
};

// National rough averages for each dimension. Used as the reference point
// against which a state's profile is "above" or "below" — demographic shifts
// only change a state's vote share to the extent it diverges from average.
export const DEMO_NATIONAL_AVG: DemoProfile = {
  urban: 78,
  college: 33,
  nonWhite: 33,
  senior: 17,
};

export type DemoKey = keyof DemoProfile;

export const DEMO_KEYS: DemoKey[] = ["urban", "college", "nonWhite", "senior"];

export const DEMO_LABELS: Record<DemoKey, { name: string; hint: string }> = {
  urban: { name: "Urbanisation", hint: "% of state living in urbanised areas" },
  college: { name: "College-educated", hint: "% adults 25+ with a bachelor's" },
  nonWhite: { name: "Non-white share", hint: "% of population not non-Hispanic White" },
  senior: { name: "Seniors", hint: "% age 65 and over" },
};

// How sensitive the D-R lean is to a 1pp national shift in each demographic,
// per percentage point the state diverges from the national average.
// Positive coefficient = the dimension is Dem-leaning (more of it → more D).
export const DEMO_SENSITIVITY: Record<DemoKey, number> = {
  urban: 0.012,
  college: 0.014,
  nonWhite: 0.011,
  senior: -0.008,
};
