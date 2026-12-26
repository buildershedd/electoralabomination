// The squeeze: how much a voting system pushes voters toward parties that can win where they live.
//
// It works place by place. Under a plurality system the two strongest parties in a place are its
// contenders, whoever they are (the SNP in Scotland, Wallace in Alabama), and the rest are squeezed by
// how far behind second place they run. Under proportional systems a party only suffers for running
// below the share it needs for a seat, and the push is much weaker. A starting result already has its
// own system's squeeze in it, so the model takes that off and puts the scenario's on (votes.ts).
import type { Settings } from "./types.ts";
import { STV_SEATS } from "./ballots.ts";

/** logit points between a contender (+1) and a party with no chance (-1), halved, at full squeeze */
export const SQUEEZE = 1.2;
/** how strongly a country's voters hold to the big parties: the United States' primaries, ballot laws
 *  and money keep out third parties that other plurality countries elect */
export const HABIT_US = 1;
export const HABIT_ABROAD = 0.4;
/** who voters think can win: this share of it follows how the parties stand now, the rest how they did last time */
export const NEWS_US = 0.5;
export const NEWS_ABROAD = 0.65;

/** a list system's pull toward bigger parties: weak with many seats to share, near plurality's with two or three */
const listPull = (seats: number) => 0.25 + 0.75 * Math.exp(-Math.max(0, seats - 1) / 4);

/** a first choice costs less when a second one counts: how much of plurality's push is left */
const FREED = { rank: 0.35, tworound: 0.5, approval: 0.35, score: 0.35 };

export interface Contest {
  /** 0 (every vote counts alike) to 1 (plurality) */
  strength: number;
  /** the share (%) a party needs for a list seat; null under plurality */
  need: number | null;
}
/** the contest a place's voters face: `seats` are the place's own, `local` when candidates and lists get separate votes */
export function contestOf(s: Pick<Settings, "system" | "threshold" | "ballot" | "stvSeats">, seats: number, local = false): Contest {
  if (s.system === "stv") {
    const m = Math.min(Math.max(1, seats), s.stvSeats ?? STV_SEATS);
    return { strength: listPull(m) * 0.6, need: 75 / (m + 1) };
  }
  if (s.system === "pr") return { strength: listPull(seats), need: Math.max(s.threshold, 75 / (seats + 1)) };
  if (s.system === "mmp" || (s.system === "parallel" && local)) return { strength: 0.25, need: Math.max(s.threshold, 0.1) };
  if (s.system === "parallel") return { strength: 0.6, need: null };
  return { strength: s.ballot ? FREED[s.ballot] : 1, need: null };
}

/** each party's standing in a place, -1 (no chance) to +1 (a contender), from its share there */
export function standing(shares: ArrayLike<number>, need: number | null): number[] {
  const n = shares.length;
  let bar = need === null ? 0 : need / 100;
  if (need === null) {
    let a = 0;
    for (let j = 0; j < n; j++) {
      const v = shares[j];
      if (v > a) {
        bar = a;
        a = v;
      } else if (v > bar) bar = v;
    }
  }
  const out = new Array<number>(n);
  for (let j = 0; j < n; j++) out[j] = bar <= 1e-9 ? (shares[j] > 0 ? 1 : -1) : 2 * Math.min(1, shares[j] / bar) ** 1.5 - 1;
  return out;
}
