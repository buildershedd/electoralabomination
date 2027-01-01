// The intro: a minute and a half that shows elabs, played the first time it opens, and once more to someone who
// has only seen an earlier film. Bump INTRO_VERSION only with a new film.
import type { Key } from "../i18n/core.ts";

export const INTRO_VERSION = "4.2";
export const INTRO_SEEN_KEY = "ea-intro-seen";
/** play it again (Preferences) */
export const INTRO_PLAY = "ea:intro";
/** it has been watched or skipped: what waited for it can open */
export const INTRO_DONE = "ea:intro-done";

export type IntroKind = "none" | "new";
/** what the stored mark calls for */
export const introKind = (seen: string | null): IntroKind => (seen === INTRO_VERSION ? "none" : "new");

let done = false;
let showing = false;
export function introWanted(): IntroKind {
  if (done) return "none";
  try {
    return introKind(localStorage.getItem(INTRO_SEEN_KEY));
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

/** Words for an app to lay over the film in its own language: [from, to (seconds), message]. This film has its words
 *  in the picture, in English for everyone (the owner's choice), so there are none. */
export const INTRO_LINES: readonly (readonly [number, number, Key])[] = [];
/** the moment shown as a still to someone who asked for less motion, until they press Play (seconds; the poster) */
export const INTRO_STILL = 8;
