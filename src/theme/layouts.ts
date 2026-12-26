// Layouts: how the page's parts are arranged, whatever the theme. "Theme's custom" is the arrangement each theme
// has of its own (App.tsx and its stylesheets). The other four are drawn by ui/Layouts.tsx and layouts.css, and take
// only the theme's colours, type and controls.
import type { Theme } from "./themes.ts";

export type LayoutId = "theme" | "ribbon" | "classic" | "mac" | "ballot";
export const LAYOUTS: LayoutId[] = ["theme", "ribbon", "classic", "mac", "ballot"];
export const isLayout = (x: unknown): x is LayoutId => LAYOUTS.includes(x as LayoutId);

/** the themes whose own arrangement one of these is */
const OWN: Record<string, LayoutId> = { aero: "ribbon", v1: "classic", "v1-dark": "classic", ballot: "ballot", "ballot-dark": "ballot" };
/** the layout to draw: a theme picked with its own layout is left just as it is */
export const layoutFor = (pick: LayoutId, th: Theme): LayoutId => (!th.style && OWN[th.id] === pick ? "theme" : pick);

/** the theme as it is under a layout: its settings where the layout puts them, and places opened on the map */
export function withLayout(th: Theme, pick: LayoutId): Theme {
  const layout = layoutFor(pick, th);
  if (layout === "theme") return th;
  return { ...th, layout, ballot: layout === "ribbon" ? "ribbon" : layout === "mac" ? "accordion" : "stack", ballotTop: undefined, moved: undefined, open: "zoom" };
}
