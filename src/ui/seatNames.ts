// Constituencies by their names, where a country's template uses its real ones (Britain, Germany, Japan and
// South Korea): "Aichi 4" rather than "District 132 of 289".
import { realSeatNames } from "../state/geostore.ts";
import { lang } from "../i18n/core.ts";

/** a place's districts are its country's real constituencies */
export function realSeats(e: { id: string; planKey?: string | null } | null | undefined): boolean {
  const k = e?.planKey;
  return !!e && !!k && (k.startsWith("R|") || (e.id === "EN" && k.startsWith("U")));
}
/** The name of a place's district `i`, or null when its map isn't the real one (or the names are still loading). */
export function seatName(e: { id: string; planKey?: string | null } | null | undefined, i: number): string | null {
  return e && realSeats(e) ? (realSeatNames(e.id, lang().id)?.[i] ?? null) : null;
}
