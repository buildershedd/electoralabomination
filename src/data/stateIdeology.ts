import { PARTIES, PARTY_ORDER, type PartyId } from "@/lib/parties";

/**
 * Per-state ideological positions and axis importances for the 3-axis model.
 *
 * Each entry is keyed by the two-letter state abbreviation.
 *
 * Position tuple [econ, dipl, cult]:
 *   econ: -3 (far economic-left)   … +3 (far economic-right)
 *   dipl: -3 (globalist)           … +3 (nationalist/isolationist)
 *   cult: -3 (progressive)         … +3 (traditionalist)
 *
 * Importance tuple [econ_imp, dipl_imp, cult_imp]:
 *   How strongly each axis weights the ideological-distance calculation for
 *   this state. Higher = that dimension matters more to its voters.
 *   Typical range 1.5–3.0.
 */
export type StateIdeologyEntry = {
  pos: [number, number, number];
  imp: [number, number, number];
};

export const STATE_IDEOLOGY: Record<string, StateIdeologyEntry> = {
  AK: { pos: [ 1.5,  2.0,  1.5], imp: [2.0, 2.0, 2.0] },
  AL: { pos: [ 2.0,  2.5,  2.5], imp: [2.0, 2.5, 3.0] },
  AR: { pos: [ 1.5,  2.5,  2.5], imp: [2.0, 2.5, 2.5] },
  AZ: { pos: [ 1.0,  1.5,  1.0], imp: [2.5, 2.0, 2.5] },
  CA: { pos: [-2.5, -2.0, -2.0], imp: [2.5, 2.0, 2.5] },
  CO: { pos: [-0.5, -0.5, -1.0], imp: [2.5, 2.0, 2.5] },
  CT: { pos: [-1.5, -1.5, -2.0], imp: [2.0, 1.5, 2.5] },
  DE: { pos: [-1.0, -1.5, -1.5], imp: [2.0, 1.5, 2.0] },
  FL: { pos: [ 1.0,  2.0,  1.5], imp: [2.5, 2.0, 2.5] },
  GA: { pos: [ 0.5,  1.5,  1.0], imp: [2.5, 2.0, 2.5] },
  HI: { pos: [-2.5, -1.5, -2.0], imp: [2.5, 1.5, 2.0] },
  IA: { pos: [ 0.5,  2.0,  1.5], imp: [2.5, 2.5, 2.5] },
  ID: { pos: [ 2.0,  2.5,  2.0], imp: [2.0, 2.5, 2.5] },
  IL: { pos: [-1.0, -1.0, -1.5], imp: [2.5, 2.0, 2.5] },
  IN: { pos: [ 1.5,  2.0,  1.5], imp: [2.0, 2.0, 2.5] },
  KS: { pos: [ 1.5,  2.5,  2.0], imp: [2.0, 2.5, 2.5] },
  KY: { pos: [ 1.5,  2.5,  2.5], imp: [2.0, 2.5, 3.0] },
  LA: { pos: [ 1.5,  2.5,  2.5], imp: [2.0, 2.5, 2.5] },
  MA: { pos: [-2.5, -2.0, -2.5], imp: [2.5, 1.5, 2.5] },
  MD: { pos: [-2.0, -1.5, -2.0], imp: [2.5, 1.5, 2.5] },
  ME: { pos: [ 0.5,  0.0, -0.5], imp: [2.0, 1.5, 2.0] },
  MI: { pos: [ 0.0,  1.5,  0.5], imp: [2.5, 2.5, 2.5] },
  MN: { pos: [-1.0,  0.5, -1.0], imp: [2.5, 2.0, 2.5] },
  MO: { pos: [ 1.5,  2.5,  2.0], imp: [2.5, 2.5, 2.5] },
  MS: { pos: [ 2.0,  2.5,  3.0], imp: [2.0, 2.5, 3.0] },
  MT: { pos: [ 1.5,  2.5,  1.5], imp: [2.0, 2.5, 2.0] },
  NC: { pos: [ 0.5,  1.5,  1.0], imp: [2.5, 2.0, 2.5] },
  ND: { pos: [ 2.0,  3.0,  2.0], imp: [2.0, 3.0, 2.5] },
  NE: { pos: [ 1.5,  2.5,  2.0], imp: [2.0, 2.5, 2.5] },
  NH: { pos: [ 0.5, -0.5, -0.5], imp: [2.0, 1.5, 2.0] },
  NJ: { pos: [-1.5, -1.5, -1.5], imp: [2.5, 1.5, 2.5] },
  NM: { pos: [-1.0, -0.5, -0.5], imp: [2.5, 1.5, 2.0] },
  NV: { pos: [ 0.5,  0.5, -0.5], imp: [2.5, 2.0, 2.5] },
  NY: { pos: [-2.0, -2.0, -2.5], imp: [2.5, 2.0, 2.5] },
  OH: { pos: [ 1.0,  2.0,  1.5], imp: [2.5, 2.5, 2.5] },
  OK: { pos: [ 2.0,  2.5,  2.5], imp: [2.0, 2.5, 2.5] },
  OR: { pos: [-2.0, -1.0, -2.0], imp: [2.5, 1.5, 2.5] },
  PA: { pos: [ 0.5,  2.0,  1.0], imp: [2.5, 2.5, 2.5] },
  RI: { pos: [-1.5, -1.5, -2.0], imp: [2.0, 1.5, 2.5] },
  SC: { pos: [ 1.5,  2.0,  2.0], imp: [2.0, 2.0, 2.5] },
  SD: { pos: [ 2.0,  2.5,  2.0], imp: [2.0, 2.5, 2.5] },
  TN: { pos: [ 1.5,  2.5,  2.5], imp: [2.0, 2.5, 2.5] },
  TX: { pos: [ 1.5,  2.5,  2.0], imp: [2.5, 2.5, 2.5] },
  UT: { pos: [ 1.5,  1.5,  2.0], imp: [2.0, 2.0, 2.5] },
  VA: { pos: [-0.5,  0.5, -0.5], imp: [2.5, 2.0, 2.5] },
  VT: { pos: [-3.0, -2.5, -3.0], imp: [2.5, 2.0, 2.5] },
  WA: { pos: [-2.0, -1.0, -2.0], imp: [2.5, 1.5, 2.5] },
  WI: { pos: [ 0.0,  2.0,  0.5], imp: [2.5, 2.5, 2.5] },
  WV: { pos: [ 1.5,  2.5,  2.5], imp: [2.0, 3.0, 3.0] },
  WY: { pos: [ 2.5,  3.0,  2.5], imp: [2.0, 3.0, 2.5] },
  // DC — included for Presidential synthesis only. Strongly progressive on
  // every axis; D+82 in 2024 ≈ deepest-blue jurisdiction in the country.
  DC: { pos: [-3.0, -2.5, -3.0], imp: [2.5, 2.0, 3.0] },
};

export const STATE_POSITIONS: Record<string, [number, number, number]> =
  Object.fromEntries(Object.entries(STATE_IDEOLOGY).map(([k, v]) => [k, v.pos]));

export const STATE_IMPORTANCES: Record<string, [number, number, number]> =
  Object.fromEntries(Object.entries(STATE_IDEOLOGY).map(([k, v]) => [k, v.imp]));

export const PARTY_IMPORTANCES: Record<PartyId, [number, number, number]> =
  Object.fromEntries(
    PARTY_ORDER.map((p) => [p, [PARTIES[p].econImp, PARTIES[p].diplImp, PARTIES[p].cultImp]])
  ) as Record<PartyId, [number, number, number]>;
