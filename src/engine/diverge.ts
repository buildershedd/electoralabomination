import type { PartyDef } from "./types.ts";
import { applySwing } from "./votes.ts";

/**
 * A precinct's vote, starting from its state's share.
 * A preference shift moves every party (then the result is brought back to 100).
 * A vote-share divergence is points on top of that: +5 means this precinct is
 * five points above the state for that party, taken from the parties left alone.
 */
export function divergeFromState(
  statePct: number[],
  parties: PartyDef[],
  points: Record<string, number> | undefined,
  prefDelta: number[] | undefined,
): number[] {
  let base = statePct.slice();
  if (prefDelta && prefDelta.some((v) => v)) {
    base = base.map((v, j) => Math.max(0, v + (prefDelta[j] ?? 0)));
    const t = base.reduce((a, b) => a + b, 0);
    if (t > 0) base = base.map((v) => (v / t) * 100);
  }
  const tweaks = Object.fromEntries(Object.entries(points ?? {}).filter(([, v]) => v));
  if (Object.keys(tweaks).length) base = applySwing(base, parties, tweaks, new Set());
  return base;
}
