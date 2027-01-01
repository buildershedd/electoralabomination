// What Weekly Elections is doing now, in a line: on its own page and on the main menu's card.
import type { PublicState } from "../../state/weekly.ts";
import { lang, t, type Key } from "../../i18n/core.ts";

/** a time, in the player's own zone and language */
export const when = (at: number) => new Intl.DateTimeFormat(lang().locale, { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(at));

const LINE: Record<PublicState["phase"], Key> = { soon: "wk.soon", announce: "wk.announce", primaries: "wk.primaries", primaryNight: "wk.primaryNight", general: "wk.closes", generalNight: "wk.night" };
export const phaseLine = (s: PublicState) => t(LINE[s.phase], { when: when(s.until) });
