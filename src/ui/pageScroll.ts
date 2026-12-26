// The page scrolls in the window, except in the desktop app's Aero, where the part between the ribbon and
// the pane at the foot does (themes-aero.css). Whatever sends the page to its top sends both.
export function toPageTop(): void {
  window.scrollTo({ top: 0, behavior: "instant" });
  document.querySelector("main.layout")?.scrollTo({ top: 0, behavior: "instant" });
}
