// Every place of the world on a map is counted precinct by precinct, so its result is what its precincts add
// up to: their precincts load in the background, a few at a time, whichever map the theme shows.
import { useEffect } from "react";
import { ENTITIES } from "../data/base.ts";
import { ensurePlace, getUnits } from "../state/geostore.ts";

const EXPANDED = new Set(ENTITIES.filter((e) => e.kind === "expanded").map((e) => e.id));
/** a phone or tablet: touch is how it's mostly used */
export const PHONE = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

/** Load these places' precincts (`busy`: not on a phone while the map moves). */
export function useLoadPlaces(places: readonly string[] | null, busy?: () => boolean): void {
  const key = places?.join() ?? "";
  useEffect(() => {
    if (!places) return;
    const ids = places.filter((id) => EXPANDED.has(id) && !getUnits(id));
    let i = 0;
    // a phone loads one at a time, slower, and only while the map sits still
    const timer = setInterval(() => {
      if (PHONE && busy?.()) return;
      for (let n = 0; n < (PHONE ? 1 : 3) && i < ids.length; n++, i++) ensurePlace(ids[i]);
      if (i >= ids.length) clearInterval(timer);
    }, PHONE ? 900 : 400);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
