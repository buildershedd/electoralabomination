// Shared, short-lived map state: the district under the pointer (map or list),
// the district the map is zoomed to, and the state map's colouring.
import { useSyncExternalStore } from "react";

export interface MapUi {
  /** district index (within the selected state) under the pointer */
  hover: number | null;
  /** district the map is zoomed to */
  zoomed: number | null;
  /** how the open state is coloured */
  view: "districts" | "counties" | "precincts";
}

let ui: MapUi = { hover: null, zoomed: null, view: "districts" };
const subs = new Set<() => void>();
export function setUi(patch: Partial<MapUi>) {
  const next = { ...ui, ...patch };
  if (next.hover === ui.hover && next.zoomed === ui.zoomed && next.view === ui.view) return;
  ui = next;
  subs.forEach((f) => f());
}
export function useUi<T>(pick: (u: MapUi) => T): T {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => pick(ui),
    () => pick(ui),
  );
}
/** Read the map state outside React (keyboard shortcuts). */
export const getUi = () => ui;
