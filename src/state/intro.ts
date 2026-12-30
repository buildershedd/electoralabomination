// The intro: half a minute that shows elabs, played the first time it opens. On the website, someone who
// had it under its old name first sees that name become the new one. The apps play the trailer only.
// Bump INTRO_VERSION only with a new film.
import { RELEASE_SEEN_KEY } from "./release.ts";

export const INTRO_VERSION = "4.0";
export const INTRO_SEEN_KEY = "ea-intro-seen";
/** play it again (Preferences) */
export const INTRO_PLAY = "ea:intro";
/** it has been watched or skipped: what waited for it can open */
export const INTRO_DONE = "ea:intro-done";

export type IntroKind = "none" | "new" | "updated";
/** what the stored marks call for: the last version's notes were dismissed, so this is an update */
export function introKind(seen: string | null, notes: string | null): IntroKind {
  return seen === INTRO_VERSION ? "none" : notes === null ? "new" : "updated";
}

let done = false;
let showing = false;
export function introWanted(): IntroKind {
  if (done) return "none";
  try {
    return introKind(localStorage.getItem(INTRO_SEEN_KEY), localStorage.getItem(RELEASE_SEEN_KEY));
  } catch {
    // nothing is kept here, so it would play every time: not at all
    return "none";
  }
}
export const introPending = () => showing || introWanted() !== "none";
/** it is on screen: noted at once, so that leaving or reloading halfway doesn't bring it back every time */
export function introShown() {
  showing = true;
  try {
    localStorage.setItem(INTRO_SEEN_KEY, INTRO_VERSION);
  } catch {
    /* private mode: over for this load either way */
  }
}
export function introDone(seen = true) {
  done = true;
  showing = false;
  try {
    if (seen) localStorage.setItem(INTRO_SEEN_KEY, INTRO_VERSION);
  } catch {
    /* private mode: over for this load either way */
  }
  window.dispatchEvent(new Event(INTRO_DONE));
}
export const playIntro = () => void window.dispatchEvent(new Event(INTRO_PLAY));

/** what the film says and when, in seconds (tools/intro/stage.js, CAPS, has the same times) */
export const INTRO_LINES = [
  [3.75, 6.65, "intro.c1"],
  [7.4, 9.6, "intro.c2"],
  [10.4, 13.6, "intro.c3"],
  [14.4, 16.7, "intro.c4"],
  [17.4, 19.7, "intro.c5"],
  [20.4, 22.6, "intro.c6"],
  [23.3, 24.7, "intro.c7"],
] as const;
/** where the trailer takes over from the rename: both show the same frame */
export const INTRO_SEAM = 2.2;
