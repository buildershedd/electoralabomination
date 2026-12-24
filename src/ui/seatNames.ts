// Constituencies by their names, where a country's template uses its real ones (Britain, Germany, Japan and
// South Korea): "Aichi 4" rather than "District 132 of 289".
import { realSeatNames } from "../state/geostore.ts";
import { lang } from "../i18n/core.ts";
import { realSeats } from "../engine/realSeats.ts";
export { realSeats };

/** The name of a place's district `i`, or null when its map isn't the real one (or the names are still loading). */
export function seatName(e: { id: string; planKey?: string | null } | null | undefined, i: number): string | null {
  return e && realSeats(e) ? (realSeatNames(e.id, lang().id)?.[i] ?? null) : null;
}
