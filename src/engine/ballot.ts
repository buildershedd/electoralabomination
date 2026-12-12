import type { PartyDef, Settings } from "./types.ts";

/** True when this party is not on the ballot in this place. */
export function barredIn(p: PartyDef, placeId: string, s: Settings): boolean {
  if (s.removed.includes(p.id)) return true;
  if (p.onlyIn && p.onlyIn !== placeId) return true;
  return !!s.ballotOff?.[p.id]?.includes(placeId);
}
