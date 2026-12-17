import type { PartyId } from "./parties";
import { PARTIES, PARTY_ORDER } from "./parties";

/** Parties the player has taken off the ballot. The old allocation module owned this name. */
export type RemovedParties = ReadonlySet<PartyId>;

/**
 * Three-axis ideological position.
 *   econ:  -3 = far economic-left,        +3 = far economic-right
 *   dipl:  -3 = globalist/internationalist, +3 = nationalist/isolationist
 *   cult:  -3 = far culturally-left,       +3 = far culturally-right (traditionalist)
 */
export type IdeologyCoord = { econ: number; dipl: number; cult: number };

/**
 * Default positions derived from each party's `econ`/`dipl`/`cult` fields in PARTIES.
 * Home.tsx may override this per-party via the ideology sliders; the mutable
 * value is threaded down through buildAllocations → buildShares →
 * redistributeRemovedByIdeology.
 */
export const DEFAULT_PARTY_POSITIONS: Record<PartyId, IdeologyCoord> = (() => {
  const out = {} as Record<PartyId, IdeologyCoord>;
  for (const p of PARTY_ORDER) {
    out[p] = { econ: PARTIES[p].econ, dipl: PARTIES[p].dipl, cult: PARTIES[p].cult };
  }
  return out;
})();

/**
 * Redistribute the freed vote shares of removed parties to the remaining ones.
 *
 * Rules (per the project spec):
 *  • For each removed party, find the 2 remaining parties that are closest to
 *    it in (econ, dipl, cult) space by Euclidean distance.
 *  • 75 % of that party's freed share flows to those 2 parties, split by
 *    inverse distance (closer party receives more).
 *  • The remaining 25 % is treated as abstentions — it simply disappears from
 *    the total, which the renormalisation step in buildShares will correct.
 *  • If only 1 remaining party exists, it receives the full 75 %.
 *  • If 2 remaining parties occupy the exact same position as the removed
 *    party (distance ≈ 0), the freed share is split equally between them.
 *
 * Returns a new shares object; the input is not mutated.
 */
export function redistributeRemovedByIdeology(
  shares: Record<PartyId, number>,
  freedShares: Record<PartyId, number>,
  removedParties: RemovedParties,
  partyPositions: Record<PartyId, IdeologyCoord>,
): Record<PartyId, number> {
  if (removedParties.size === 0) return shares;

  const out: Record<PartyId, number> = { ...shares };
  const remaining = PARTY_ORDER.filter((p) => !removedParties.has(p));

  for (const removed of PARTY_ORDER) {
    if (!removedParties.has(removed)) continue;
    const freed = freedShares[removed] ?? 0;
    if (freed <= 0) continue;

    const toRedist = freed * 0.75; // 25 % sits out as abstentions
    const pos = partyPositions[removed];

    // Sort remaining parties by 3D Euclidean distance to the removed party.
    const byDist = remaining
      .map((p) => {
        const rp = partyPositions[p];
        const dx = rp.econ - pos.econ;
        const dz = rp.dipl - pos.dipl;
        const dy = rp.cult - pos.cult;
        return { p, dist: Math.sqrt(dx * dx + dz * dz + dy * dy) };
      })
      .sort((a, b) => a.dist - b.dist);

    const top = byDist.slice(0, 2);
    if (top.length === 0) continue;

    if (top.length === 1) {
      out[top[0].p] = (out[top[0].p] ?? 0) + toRedist;
    } else {
      // Inverse-distance weights; guard against d = 0 (coincident positions).
      const w0 = top[0].dist < 1e-9 ? 1e12 : 1 / top[0].dist;
      const w1 = top[1].dist < 1e-9 ? 1e12 : 1 / top[1].dist;
      const wTotal = w0 + w1;
      out[top[0].p] = (out[top[0].p] ?? 0) + toRedist * (w0 / wTotal);
      out[top[1].p] = (out[top[1].p] ?? 0) + toRedist * (w1 / wTotal);
    }
  }

  return out;
}
