// The intro: half a minute that shows elabs, played the first time it opens. Someone who had the app under its old name
// first sees that name become the new one. Bump INTRO_VERSION only with a new film.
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
export function introWanted(): IntroKind {
  if (done) return "none";
  try {
    return introKind(localStorage.getItem(INTRO_SEEN_KEY), localStorage.getItem(RELEASE_SEEN_KEY));
  } catch {
    // nothing is kept here, so it would play every time: not at all
    return "none";
  }
}
export const introPending = () => introWanted() !== "none";
export function introDone(seen = true) {
  done = true;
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
  [7.45, 10.25, "intro.c2"],
  [11.0, 13.9, "intro.c3"],
  [14.65, 17.25, "intro.c4"],
  [18.0, 20.1, "intro.c5"],
  [20.85, 23.05, "intro.c6"],
  [23.75, 25.05, "intro.c7"],
] as const;
/** where the trailer takes over from the rename: both show the same frame */
export const INTRO_SEAM = 2.2;
