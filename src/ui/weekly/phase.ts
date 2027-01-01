// What Weekly Elections is doing now, in a line: on its own page and on the main menu's strip.
import type { PublicState } from "../../state/weekly.ts";
import { lang, t, type Key } from "../../i18n/core.ts";

/** a time, in the player's own zone and language */
export const when = (at: number) => new Intl.DateTimeFormat(lang().locale, { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(at));

const LINE: Record<PublicState["phase"], Key> = { soon: "wk.soon", announce: "wk.announce", primaries: "wk.primaries", primaryNight: "wk.primaryNight", general: "wk.closes", generalNight: "wk.night" };
export const phaseLine = (s: PublicState) => t(LINE[s.phase], { when: when(s.until) });

const DO: Record<PublicState["phase"], Key> = { soon: "wk.tickets", announce: "wk.register", primaries: "wk.vote", primaryNight: "nb.watch", general: "wk.vote", generalNight: "nb.watch" };
/** what there is to do there now */
export const phaseAction = (s: PublicState | null, voted: boolean): Key => (!s ? "wk.tickets" : voted && DO[s.phase] === "wk.vote" ? "wk.polls" : DO[s.phase]);
