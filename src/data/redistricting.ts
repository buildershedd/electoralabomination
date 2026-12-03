// Who controlled congressional redistricting after the 2020 census (the 2021–22
// cycle, i.e. state governments elected in November 2020).
//
// Rule used by the app ("party in charge"):
//   • Trifecta (governor + both chambers) → that party. 23 R / 15 D trifectas
//     after the 2020 elections (Ballotpedia).
//   • Divided government, but the legislature could enact maps without the
//     governor (veto-proof majority, or no gubernatorial veto on maps) → the
//     legislature's party: KS, KY, LA, NC (R); MD, MA (D).
//   • Otherwise → neutral: AK, MI, MN, PA, VT, WI.
// `commission` marks states whose maps are drawn by a commission (independent:
// AZ CA CO ID MI MT WA; politician/bipartisan: HI NJ VA). The app can optionally
// treat those as neutral.

export type Drawer = "R" | "D" | null;
export type Commission = "independent" | "politician" | null;

export const REDISTRICTING_2021: Record<string, { drawer: Drawer; commission: Commission; basis: string }> = {
  AL: { drawer: "R", commission: null, basis: "R trifecta" },
  AK: { drawer: null, commission: null, basis: "Divided government" },
  AZ: { drawer: "R", commission: "independent", basis: "R trifecta" },
  AR: { drawer: "R", commission: null, basis: "R trifecta" },
  CA: { drawer: "D", commission: "independent", basis: "D trifecta" },
  CO: { drawer: "D", commission: "independent", basis: "D trifecta" },
  CT: { drawer: "D", commission: null, basis: "D trifecta" },
  DE: { drawer: "D", commission: null, basis: "D trifecta" },
  FL: { drawer: "R", commission: null, basis: "R trifecta" },
  GA: { drawer: "R", commission: null, basis: "R trifecta" },
  HI: { drawer: "D", commission: "politician", basis: "D trifecta" },
  ID: { drawer: "R", commission: "independent", basis: "R trifecta" },
  IL: { drawer: "D", commission: null, basis: "D trifecta" },
  IN: { drawer: "R", commission: null, basis: "R trifecta" },
  IA: { drawer: "R", commission: null, basis: "R trifecta" },
  KS: { drawer: "R", commission: null, basis: "R legislature overrode the governor's veto" },
  KY: { drawer: "R", commission: null, basis: "R legislature overrode the governor's veto" },
  LA: { drawer: "R", commission: null, basis: "R legislature overrode the governor's veto" },
  ME: { drawer: "D", commission: null, basis: "D trifecta" },
  MD: { drawer: "D", commission: null, basis: "D legislature overrode the governor's veto" },
  MA: { drawer: "D", commission: null, basis: "D veto-proof legislature" },
  MI: { drawer: null, commission: "independent", basis: "Divided government" },
  MN: { drawer: null, commission: null, basis: "Divided government" },
  MS: { drawer: "R", commission: null, basis: "R trifecta" },
  MO: { drawer: "R", commission: null, basis: "R trifecta" },
  MT: { drawer: "R", commission: "independent", basis: "R trifecta" },
  NE: { drawer: "R", commission: null, basis: "R trifecta" },
  NV: { drawer: "D", commission: null, basis: "D trifecta" },
  NH: { drawer: "R", commission: null, basis: "R trifecta" },
  NJ: { drawer: "D", commission: "politician", basis: "D trifecta" },
  NM: { drawer: "D", commission: null, basis: "D trifecta" },
  NY: { drawer: "D", commission: null, basis: "D trifecta" },
  NC: { drawer: "R", commission: null, basis: "R legislature (no governor veto on maps)" },
  ND: { drawer: "R", commission: null, basis: "R trifecta" },
  OH: { drawer: "R", commission: null, basis: "R trifecta" },
  OK: { drawer: "R", commission: null, basis: "R trifecta" },
  OR: { drawer: "D", commission: null, basis: "D trifecta" },
  PA: { drawer: null, commission: null, basis: "Divided government" },
  RI: { drawer: "D", commission: null, basis: "D trifecta" },
  SC: { drawer: "R", commission: null, basis: "R trifecta" },
  SD: { drawer: "R", commission: null, basis: "R trifecta" },
  TN: { drawer: "R", commission: null, basis: "R trifecta" },
  TX: { drawer: "R", commission: null, basis: "R trifecta" },
  UT: { drawer: "R", commission: null, basis: "R trifecta" },
  VT: { drawer: null, commission: null, basis: "Divided government" },
  VA: { drawer: "D", commission: "politician", basis: "D trifecta" },
  WA: { drawer: "D", commission: "independent", basis: "D trifecta" },
  WV: { drawer: "R", commission: null, basis: "R trifecta" },
  WI: { drawer: null, commission: null, basis: "Divided government" },
  WY: { drawer: "R", commission: null, basis: "R trifecta" },
};
