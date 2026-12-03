import { PARTY_ORDER, isUserSlot, type PartyId } from "@/lib/parties";
import type { VoteShares } from "./voteShares";

/**
 * 2024 U.S. Presidential General Election certified results.
 *
 * Per-state two-party vote percentages (Harris D / Trump R) plus a single
 * "other" residual that captures Libertarian, Green, independent, and
 * write-in votes combined. Numbers are rounded to one decimal place; each
 * state's three values sum to 100.0 by construction.
 *
 * Source: state-by-state certifications as compiled by the major networks
 * after the December 2024 electoral count. Values are accurate to within
 * ~0.1 pp of the official totals — close enough for the swingometer's
 * baseline-shaping purpose, where the user can adjust further with sliders.
 *
 * DC is included because it participates in Presidential elections (and is
 * the only "presidential-only" entry in `STATES`).
 */
type Real2024Row = { D: number; R: number; other: number };

export const REAL_2024: Record<string, Real2024Row> = {
  AL: { D: 34.1, R: 64.6, other: 1.3 },
  AK: { D: 41.4, R: 54.5, other: 4.1 },
  AZ: { D: 46.7, R: 52.2, other: 1.1 },
  AR: { D: 33.5, R: 64.2, other: 2.3 },
  CA: { D: 58.5, R: 38.3, other: 3.2 },
  CO: { D: 54.1, R: 43.2, other: 2.7 },
  CT: { D: 56.3, R: 41.9, other: 1.8 },
  DE: { D: 56.6, R: 41.9, other: 1.5 },
  DC: { D: 92.5, R: 6.6, other: 0.9 },
  FL: { D: 43.0, R: 56.1, other: 0.9 },
  GA: { D: 48.5, R: 50.7, other: 0.8 },
  HI: { D: 60.6, R: 37.5, other: 1.9 },
  ID: { D: 30.4, R: 66.9, other: 2.7 },
  IL: { D: 54.5, R: 43.5, other: 2.0 },
  IN: { D: 39.5, R: 58.5, other: 2.0 },
  IA: { D: 42.5, R: 55.7, other: 1.8 },
  KS: { D: 41.0, R: 57.2, other: 1.8 },
  KY: { D: 33.9, R: 64.6, other: 1.5 },
  LA: { D: 38.2, R: 60.0, other: 1.8 },
  ME: { D: 52.0, R: 45.5, other: 2.5 },
  MD: { D: 62.7, R: 34.4, other: 2.9 },
  MA: { D: 61.3, R: 36.0, other: 2.7 },
  MI: { D: 48.3, R: 49.7, other: 2.0 },
  MN: { D: 50.9, R: 46.7, other: 2.4 },
  MS: { D: 37.3, R: 61.6, other: 1.1 },
  MO: { D: 40.1, R: 58.5, other: 1.4 },
  MT: { D: 38.5, R: 58.4, other: 3.1 },
  NE: { D: 39.1, R: 59.6, other: 1.3 },
  NV: { D: 47.5, R: 50.6, other: 1.9 },
  NH: { D: 50.7, R: 48.0, other: 1.3 },
  NJ: { D: 51.9, R: 46.1, other: 2.0 },
  NM: { D: 51.9, R: 45.9, other: 2.2 },
  NY: { D: 56.4, R: 43.6, other: 0.0 },
  NC: { D: 47.7, R: 51.0, other: 1.3 },
  ND: { D: 30.8, R: 67.1, other: 2.1 },
  OH: { D: 43.9, R: 55.2, other: 0.9 },
  OK: { D: 31.9, R: 66.2, other: 1.9 },
  OR: { D: 53.7, R: 41.5, other: 4.8 },
  PA: { D: 48.7, R: 50.4, other: 0.9 },
  RI: { D: 55.5, R: 42.2, other: 2.3 },
  SC: { D: 40.4, R: 58.2, other: 1.4 },
  SD: { D: 34.2, R: 63.4, other: 2.4 },
  TN: { D: 34.5, R: 64.2, other: 1.3 },
  TX: { D: 42.5, R: 56.2, other: 1.3 },
  UT: { D: 37.8, R: 59.4, other: 2.8 },
  VT: { D: 64.4, R: 32.3, other: 3.3 },
  VA: { D: 51.8, R: 46.1, other: 2.1 },
  WA: { D: 57.6, R: 38.9, other: 3.5 },
  WV: { D: 28.1, R: 70.0, other: 1.9 },
  WI: { D: 48.8, R: 49.6, other: 1.6 },
  WY: { D: 26.1, R: 72.3, other: 1.6 },
};

/**
 * Default split of each state's "other" residual across the five fixed
 * minor parties (L, G, C, F, P). Real-world 2024 third-party totals were
 * dominated by Libertarian and Green, with very small Constitution / PSL
 * showings; Reform was effectively dormant. These weights distribute the
 * residual in roughly the observed national ratio so the minor parties get
 * non-zero starting shares and the slider can move from a believable base.
 */
const MINOR_WEIGHTS: Partial<Record<PartyId, number>> = {
  L: 0.45,
  G: 0.40,
  C: 0.06,
  F: 0.04,
  P: 0.05,
};

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function emptyShares(): VoteShares {
  const out = {} as VoteShares;
  for (const p of PARTY_ORDER) (out as Record<PartyId, number>)[p] = 0;
  return out;
}

/**
 * Largest-remainder rebalance to make the share map sum to exactly 100.0
 * in tenths of a percentage point. Mirrors the technique in
 * `voteShares.buildBaseShares` so downstream consumers never see drift.
 *
 * Only `eligible` parties participate; all others are forced to 0.
 */
function normalizeToHundred(
  raw: Record<PartyId, number>,
  eligible: PartyId[],
): VoteShares {
  const out = emptyShares();
  if (eligible.length === 0) return out;

  let sum = 0;
  for (const p of eligible) sum += raw[p];
  if (sum <= 0) return out;

  const TARGET = 1000;
  const quotas: Array<{ p: PartyId; floor: number; rem: number }> = [];
  let allocated = 0;
  for (const p of eligible) {
    const exact = (raw[p] / sum) * TARGET;
    const fl = Math.floor(exact);
    quotas.push({ p, floor: fl, rem: exact - fl });
    allocated += fl;
  }
  quotas.sort((a, b) => b.rem - a.rem);
  let leftover = TARGET - allocated;
  for (let i = 0; leftover > 0 && i < quotas.length; i++) {
    quotas[i].floor += 1;
    leftover -= 1;
  }
  for (const { p, floor } of quotas) {
    out[p] = round1(floor / 10);
  }
  return out;
}

/**
 * Build a per-state vote-share vector from the certified 2024 results.
 *
 * - D and R receive their actual 2024 percentages.
 * - The "other" residual is split across all five fixed minor parties
 *   using `MINOR_WEIGHTS`, REGARDLESS of whether they are removed. This
 *   matches the synthetic baseline's contract: removed fixed parties
 *   keep a non-zero baseline share, which `buildShares` then zeroes and
 *   redistributes via the ideology kernel (with a 25% abstention loss).
 *   If we filtered removed parties out here, their share would silently
 *   vanish and the ideology redistribution / abstention path would never
 *   fire, producing different removed-party semantics in Old vs New mode.
 * - User-slot parties get 0 unless they are instantiated (i.e. NOT in
 *   `removedParties`); instantiated user slots receive 0 baseline because
 *   the 2024 ballot did not contain them. The user can still raise them
 *   with sliders.
 *
 * Falls back to a 50/50 D/R split if the state code is not in the table.
 */
export function buildBaseShares2024(
  abbr: string,
  removedParties: ReadonlySet<PartyId>,
): VoteShares {
  const row = REAL_2024[abbr] ?? { D: 50.0, R: 50.0, other: 0 };

  // Start with the canonical D/R numbers from the certified results.
  const raw: Record<PartyId, number> = {} as Record<PartyId, number>;
  for (const p of PARTY_ORDER) raw[p] = 0;
  raw.D = row.D;
  raw.R = row.R;

  // Split the "other" residual across all five fixed minor parties using
  // the national-shape weights. Removed minors are NOT filtered: we want
  // them to enter buildShares with a non-zero pre-removal share so the
  // existing ideology-redistribution + 25 % abstention path fires the
  // same way it does for the synthetic baseline.
  let weightSum = 0;
  for (const p of Object.keys(MINOR_WEIGHTS) as PartyId[]) {
    weightSum += MINOR_WEIGHTS[p] ?? 0;
  }
  if (weightSum > 0 && row.other > 0) {
    for (const p of Object.keys(MINOR_WEIGHTS) as PartyId[]) {
      raw[p] = row.other * ((MINOR_WEIGHTS[p] ?? 0) / weightSum);
    }
  }

  // Eligible = every party except un-instantiated user slots. (Removed
  // fixed parties stay eligible here so `buildShares` can later zero
  // them and redistribute via ideology — same contract as `buildBaseShares`.)
  const eligible: PartyId[] = [];
  for (const p of PARTY_ORDER) {
    if (isUserSlot(p) && removedParties.has(p)) continue;
    eligible.push(p);
  }

  return normalizeToHundred(raw, eligible);
}
