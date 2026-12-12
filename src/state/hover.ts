// Shared, short-lived map state: the district under the pointer (map or list),
// the district the map is zoomed to, and the state map's colouring.
import { useSyncExternalStore } from "react";

export interface MapFocus {
  kind: "state" | "county" | "district" | "precinct";
  /** county, district, or precinct index; unused for a state */
  n: number;
}

export interface MapUi {
  /** district index (within the selected state) under the pointer */
  hover: number | null;
  /** district the map is zoomed to */
  zoomed: number | null;
  /** how the open state is coloured */
  view: "districts" | "counties" | "precincts";
  /** Advanced mode: the next map click picks one of these, instead of opening or zooming */
  selecting: MapFocus["kind"] | null;
  /** the place, county, district, or precinct being edited */
  focus: MapFocus | null;
}

let ui: MapUi = { hover: null, zoomed: null, view: "districts", selecting: null, focus: null };
const subs = new Set<() => void>();
const sameFocus = (a: MapFocus | null, b: MapFocus | null) => a === b || (!!a && !!b && a.kind === b.kind && a.n === b.n);
export function setUi(patch: Partial<MapUi>) {
  const next = { ...ui, ...patch };
  if (next.hover === ui.hover && next.zoomed === ui.zoomed && next.view === ui.view && next.selecting === ui.selecting && sameFocus(next.focus, ui.focus)) return;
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
