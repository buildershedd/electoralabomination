import { STATES } from "./states";
import { PARTIES, PARTY_ORDER, isUserSlot, type PartyId } from "@/lib/parties";
import { DEFAULT_PARTY_POSITIONS, type IdeologyCoord } from "@/lib/ideology";
import { STATE_POSITIONS, PARTY_IMPORTANCES as DEFAULT_IMPORTANCES } from "./stateIdeology";
export type PartyImportances = Record<PartyId, [number, number, number]>;

export type VoteShares = Record<PartyId, number>;

/**
 * Gaussian kernel bandwidth squared (σ² = 9, σ = 3).
 * Tune upward for softer, more even distributions; downward for sharper
 * winner-take-most behaviour. Applied to the importance-weighted squared
 * 3D Euclidean distance between the state's ideological centroid and each
 * party's position.
 */
export const SIGMA_SQ = 9;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Synthesize baseline statewide vote shares from weighted 3D ideology proximity.
 *
 * Algorithm:
 *   For each fixed party p:
 *     distSq = imp[0]*(statePos[0]−p.econ)² + imp[1]*(statePos[1]−p.dipl)² + imp[2]*(statePos[2]−p.cult)²
 *     affinity[p] = exp(−distSq / SIGMA_SQ)
 *   share[p] = affinity[p] / Σ affinity × 100
 *
 * User-slot parties (U1–U20) always start at 0 — they have no baseline
 * presence until the user creates and boosts them.
 *
 * @param abbr       Two-letter state abbreviation.
 * @param partyPositions  Live ideology coords (defaults to DEFAULT_PARTY_POSITIONS,
 *                        the static values baked into PARTIES). Pass the runtime
 *                        map from Home.tsx so that UI position edits drive baseline
 *                        vote shares immediately.
 */
// Default set used when no removedParties is supplied — keeps all user slots
// out of the static pre-computed table (same behaviour as before this change).
const _ALL_USER_SLOTS: ReadonlySet<PartyId> = new Set(PARTY_ORDER.filter(isUserSlot));

/**
 * Synthesize baseline statewide vote shares from weighted 3D ideology proximity.
 *
 * Instantiated user-slot parties participate in the affinity model when they
 * are NOT in `removedParties` (i.e. they have been created by the user and
 * not subsequently muted). Un-instantiated user slots are excluded because
 * they live permanently in `removedParties`.
 *
 * Fixed parties are always included in the affinity computation even if they
 * are in `removedParties`, so that their share can later be redistributed to
 * ideologically close remaining parties by `buildShares`.
 */
export function buildBaseShares(
  abbr: string,
  partyPositions: Record<PartyId, IdeologyCoord> = DEFAULT_PARTY_POSITIONS,
  partyImportances: PartyImportances = DEFAULT_IMPORTANCES,
  removedParties: ReadonlySet<PartyId> = _ALL_USER_SLOTS,
  statePositionsOverride?: Record<string, [number, number, number]>,
): VoteShares {
  const statePos: [number, number, number] =
    (statePositionsOverride ?? STATE_POSITIONS)[abbr] ?? [0, 0, 0];

  let sumAff = 0;
  const affinities: Partial<Record<PartyId, number>> = {};

  for (const p of PARTY_ORDER) {
    // Un-instantiated user slots (in removedParties) are skipped entirely.
    // Fixed parties are always included (even if removed) so redistribution works.
    if (isUserSlot(p) && removedParties.has(p)) continue;

    const pos = partyPositions[p] ?? PARTIES[p];
    const partyImp = partyImportances[p] ?? DEFAULT_IMPORTANCES[p];
    const de = statePos[0] - pos.econ;
    const dd = statePos[1] - pos.dipl;
    const dc = statePos[2] - pos.cult;
    const distSq =
      partyImp[0] * de * de + partyImp[1] * dd * dd + partyImp[2] * dc * dc;
    const aff = Math.exp(-distSq / SIGMA_SQ);
    affinities[p] = aff;
    sumAff += aff;
  }

  // Active parties = all except un-instantiated user slots.
  const activeParties = PARTY_ORDER.filter(
    (p) => !(isUserSlot(p) && removedParties.has(p)),
  );

  const out: Partial<Record<PartyId, number>> = {};
  // Zero the excluded slots up front.
  for (const p of PARTY_ORDER) {
    if (isUserSlot(p) && removedParties.has(p)) out[p] = 0;
  }

  if (sumAff <= 0) {
    for (const p of activeParties) out[p] = 0;
  } else {
    // Largest-remainder assignment in tenths (1 unit = 0.1 pp) so the
    // returned shares always sum exactly to 100.0 with no drift.
    const TARGET = 1000; // 1000 tenths = 100.0 pp
    const quotas: Array<{ p: PartyId; floor: number; rem: number }> = [];
    let allocated = 0;
    for (const p of activeParties) {
      const exact = ((affinities[p] ?? 0) / sumAff) * TARGET;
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
      out[p] = floor / 10;
    }
  }

  return out as VoteShares;
}

/** Static per-state baseline computed from DEFAULT_PARTY_POSITIONS.
 *  Used as a fast fallback when no position overrides are in effect. */
export const VOTE_SHARES: Record<string, VoteShares> = (() => {
  const out: Record<string, VoteShares> = {};
  for (const st of STATES) {
    out[st.abbr] = buildBaseShares(st.abbr, DEFAULT_PARTY_POSITIONS);
  }
  return out;
})();
