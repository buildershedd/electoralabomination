// Weekly Elections' count. The server makes the whole night from the votes (countNight) and hands out only
// what has happened by now (frameAt); the app turns that into the Night the broadcast already draws
// (toNight). No DOM and no database here.
import { CLOSE, NIGHT_END, SLOW, type Contest, type Night } from "./night.ts";
import { DISTRICTS, ELECTORS, STATE_IDS } from "./weekly.ts";
import type { PartyDef } from "./types.ts";
import { clamp, hash } from "./math.ts";

export const MAJORITY = 270;
/** the night's minute the voting closes at: 6 PM Central is 7 PM Eastern, an hour after the night's start */
export const CLOSING_MINUTE = 60;

export interface Counted {
  id: string;
  place: string;
  district: number | null;
  ev: number;
  close: number;
  callAfter: number;
  /** votes cast here */
  total: number;
  /** the counted votes by candidate, from each minute a batch came in */
  steps: { t: number; votes: number[] }[];
  callAt: number | null;
  /** the candidate it goes to (an index), -1 while it has none */
  winner: number;
  /** a primary's delegates from here, by candidate, once it is called */
  alloc?: number[];
}
export interface Full {
  contests: Counted[];
  winAt: number | null;
  winner: number;
  /** no one reached 270: the states' delegations chose, one vote each, among the top three */
  house: boolean;
  /** a party's primary: electors are delegates */
  primary?: boolean;
}

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
/** the place in front (-1 if level or nobody has a vote) and by how many votes */
function front(votes: number[]): { at: number; lead: number } {
  let at = 0;
  votes.forEach((v, j) => (v > votes[at] ? (at = j) : 0));
  const second = votes.reduce((m, v, j) => (j === at ? m : Math.max(m, v)), 0);
  return votes[at] > second ? { at, lead: votes[at] - second } : { at: -1, lead: 0 };
}

/** `tallies`: votes by place ("TX", "ME-2") and candidate index. `seed` must be secret: it orders the
 *  count and settles a national tie. */
/** random numbers from the secret seed, a stream to each name */
const randomFrom = (seed: string) => (key: string) => {
  let k = 0;
  return () => (hash(`${seed}|${key}|${k++}`) % 1_000_003) / 1_000_003;
};
const add = (a: number[], b: number[]) => a.map((v, j) => v + b[j]);
/** A place's count: one paper per vote, shuffled, then counted off the top in the batches given. */
function counting(votes: number[], shares: number[], times: number[], random: () => number): Counted["steps"] {
  const pile: number[] = [];
  votes.forEach((n, j) => {
    for (let i = 0; i < n; i++) pile.push(j);
  });
  for (let i = pile.length - 1; i > 0; i--) {
    const k = Math.floor(random() * (i + 1));
    [pile[i], pile[k]] = [pile[k], pile[i]];
  }
  const running = new Array<number>(votes.length).fill(0);
  let done = 0;
  return times.map((t, i) => {
    for (const upto = Math.round(shares[i] * pile.length); done < upto; done++) running[pile[done]]++;
    return { t, votes: running.slice() };
  });
}
/** when a place's batches come in, and how much of its vote each brings the count to */
function schedule(state: string, electors: number, random: () => number) {
  const [close, all] = CLOSE[state] ?? [CLOSING_MINUTE];
  const size = electors >= 15 ? 190 : electors >= 8 ? 150 : 110;
  const room = NIGHT_END - 5 - close;
  const dur = clamp(SLOW.has(state) ? room : size * (0.75 + 0.5 * random()), 45, room);
  const cuts = [...Array.from({ length: 13 }, () => 0.02 + 0.96 * random()).sort((a, b) => a - b), 1];
  return {
    close,
    callAfter: Math.max(close, all ?? close),
    times: cuts.map((x) => Math.max(close + 1, Math.round(close + x * dur))),
    // (quicker at first)
    shares: cuts.map((x) => 1 - (1 - x) ** 2),
  };
}

/** `tallies`: votes by place ("TX", "ME-2") and candidate index. `seed` must be secret: it orders the
 *  count and settles a national tie. */
export function countNight(tallies: Record<string, number[]>, candidates: number, seed: string): Full {
  const zero = () => new Array<number>(candidates).fill(0);
  const rand = randomFrom(seed);
  const contests: Counted[] = [];
  for (const state of STATE_IDS) {
    const { close, callAfter, times, shares } = schedule(state, ELECTORS[state], rand(state));
    const parts = DISTRICTS[state] ? Array.from({ length: DISTRICTS[state] }, (_, i) => `${state}-${i + 1}`) : [state];
    const counted = parts.map((place) => {
      const votes = tallies[place] ?? zero();
      return { total: sum(votes), steps: counting(votes, shares, times, rand(`pile|${place}`)) };
    });
    const state_: Counted = {
      id: state, place: state, district: null, ev: DISTRICTS[state] ? 2 : ELECTORS[state], close, callAfter,
      total: sum(counted.map((c) => c.total)),
      steps: times.map((t, i) => ({ t, votes: counted.map((c) => c.steps[i].votes).reduce(add) })),
      callAt: null, winner: -1,
    };
    contests.push(state_);
    if (DISTRICTS[state]) counted.forEach((c, i) => contests.push({ id: `${state}-${i + 1}`, place: state, district: i, ev: 1, close, callAfter, total: c.total, steps: c.steps, callAt: null, winner: -1 }));
  }

  const majors = contests.filter((c) => c.district === null);
  const at = (c: Counted, t: number) => {
    let v = zero();
    for (const s of c.steps) if (s.t <= t) v = s.votes;
    return v;
  };
  const everywhere = majors.reduce((a, c) => a + c.total, 0);
  const national = majors.map((c) => c.steps[c.steps.length - 1].votes).reduce(add, zero());
  /** the national leader, settled for a level count by a draw */
  let leader = front(national).at;
  if (leader < 0) {
    const level = national.map((v, j) => [v, j]).filter(([v]) => v === Math.max(...national)).map(([, j]) => j);
    leader = level[Math.floor(rand("draw")() * level.length)] ?? 0;
  }
  const ev = zero();
  let winAt: number | null = null;
  let winner = -1;
  for (let t = 0; t <= NIGHT_END; t++) {
    const soFar = majors.map((c) => at(c, t)).reduce(add, zero());
    // the national lead is safe once the uncounted votes can't undo it (and at the very end)
    const settled = t >= NIGHT_END || front(soFar).lead > everywhere - sum(soFar);
    for (const c of contests) {
      if (c.callAt !== null || t < c.callAfter) continue;
      const votes = at(c, t);
      const last = c.steps[c.steps.length - 1].votes;
      const own = front(last);
      if (own.at >= 0) {
        const now = front(votes);
        if (now.at < 0 || now.lead <= c.total - sum(votes)) continue;
        c.winner = now.at;
      } else {
        // nobody voted here, or it ended level: it goes to the national leader, once that can't change
        if (!settled || t < c.steps[c.steps.length - 1].t) continue;
        c.winner = leader;
      }
      c.callAt = t;
      ev[c.winner] += c.ev;
    }
    if (winner < 0) {
      const top = ev.findIndex((v) => v >= MAJORITY);
      if (top >= 0) [winner, winAt] = [top, t];
    }
  }
  let house = false;
  if (winner < 0) {
    house = true;
    const three = ev.map((v, j) => [v, national[j], j]).sort((a, b) => b[0] - a[0] || b[1] - a[1]).slice(0, 3).map((x) => x[2]);
    const delegations = zero();
    for (const c of majors) {
      if (c.place === "DC") continue;
      const votes = c.steps[c.steps.length - 1].votes;
      const best = three.reduce((a, j) => (votes[j] > votes[a] || (votes[j] === votes[a] && national[j] > national[a]) ? j : a), three[0]);
      delegations[best]++;
    }
    winner = three.reduce((a, j) => (delegations[j] > delegations[a] || (delegations[j] === delegations[a] && national[j] > national[a]) ? j : a), three[0]);
    winAt = NIGHT_END;
  }
  return { contests, winAt, winner, house };
}

export interface Frame {
  /** the night's minute (0 is 6 PM Eastern) */
  t: number;
  contests: (Omit<Counted, "winner" | "callAt" | "total"> & { total: number; callAt: number | null; winner: number })[];
  winAt: number | null;
  winner: number;
  house: boolean;
  primary?: boolean;
}

/** A party's primary night. `seats`: each place's delegates; `alloc`: how they fall, from all its votes;
 *  `nominee`: who the whole primary makes the candidate (which the delegates shown build up to). */
export function countPrimary(tallies: Record<string, number[]>, candidates: number, seed: string, places: string[], seats: (place: string) => number, alloc: (place: string) => number[], nominee: number): Full {
  const zero = () => new Array<number>(candidates).fill(0);
  const rand = randomFrom(seed);
  const contests: Counted[] = places.map((place) => {
    const votes = tallies[place] ?? zero();
    const s = schedule(place, seats(place) >= 100 ? 15 : seats(place) >= 40 ? 8 : 3, rand(place));
    return { id: place, place, district: null, ev: seats(place), close: s.close, callAfter: s.callAfter, total: sum(votes), steps: counting(votes, s.shares, s.times, rand(`pile|${place}`)), callAt: null, winner: -1 };
  });
  const got = zero();
  const need = Math.floor(contests.reduce((a, c) => a + c.ev, 0) / 2) + 1;
  let winAt: number | null = null;
  for (let t = 0; t <= NIGHT_END; t++) {
    for (const c of contests) {
      const last = c.steps[c.steps.length - 1];
      // a state gives out its delegates once all its votes are in
      if (c.callAt !== null || t < c.callAfter || t < last.t) continue;
      c.alloc = alloc(c.place);
      const own = front(last.votes).at;
      c.winner = own >= 0 ? own : c.alloc.indexOf(Math.max(...c.alloc));
      c.callAt = t;
      c.alloc.forEach((n, j) => (got[j] += n));
    }
    if (winAt === null && (got[nominee] >= need || t === NIGHT_END)) winAt = t;
  }
  return { contests, winAt, winner: nominee, house: false, primary: true };
}

/** what has happened by minute t, and nothing later */
export function frameAt(full: Full, t: number): Frame {
  const won = full.winAt !== null && full.winAt <= t;
  return {
    t,
    contests: full.contests.map((c) => {
      const called = c.callAt !== null && c.callAt <= t;
      return { ...c, total: t >= c.close ? c.total : 0, steps: c.steps.filter((s) => s.t <= t), callAt: called ? c.callAt : null, winner: called ? c.winner : -1, alloc: called ? c.alloc : undefined };
    }),
    winAt: won ? full.winAt : null,
    winner: won ? full.winner : -1,
    house: won && full.house,
    primary: full.primary,
  };
}

/** The Night the broadcast draws, from a frame. `parties`: the candidates, in the count's order. */
export function toNight(frame: Frame, parties: PartyDef[], seed: number): Night {
  const P = parties.length;
  const share = (votes: number[]) => {
    const all = sum(votes);
    return votes.map((v) => (all ? v / all : 0));
  };
  const contests: Contest[] = frame.contests.map((c) => {
    const last = c.steps[c.steps.length - 1]?.votes ?? new Array<number>(P).fill(0);
    const final = sum(last) ? share(last) : new Array<number>(P).fill(1 / P);
    const track = c.steps.map((s) => ({ t: s.t, r: c.total ? sum(s.votes) / c.total : 0, shares: share(s.votes) }));
    // a state where nobody voted has nothing coming in: it reads as finished from when it is called
    if (!c.total && c.callAt !== null) track.push({ t: c.callAt, r: 1, shares: share(new Array<number>(P).fill(0)) });
    const alloc = c.alloc ?? new Array<number>(P).fill(0);
    if (!c.alloc && c.winner >= 0) alloc[c.winner] = c.ev;
    const flips: number[] = [];
    let lead = -1;
    for (const s of c.steps) {
      const now = front(s.votes).at;
      if (now >= 0 && lead >= 0 && now !== lead && c.district === null) flips.push(s.t);
      if (now >= 0) lead = now;
    }
    return {
      id: c.id, place: c.place, district: c.district, major: c.district === null, ev: c.ev, rule: "wta", close: c.close, callAfter: c.callAfter,
      turnout: c.total, base: new Array<number>(P).fill(1 / P), final, left: 0, right: P > 1 ? 1 : 0, dur: NIGHT_END - c.close, pow: 1, batches: [],
      shiftKind: 0, shiftSize: 0, noise: [], alloc, winner: c.winner, callAt: c.callAt, flips, track,
    };
  });
  const finalEV = new Array<number>(P).fill(0);
  contests.forEach((c) => c.alloc.forEach((v, j) => (finalEV[j] += v)));
  const total = contests.filter((c) => c.major || !frame.primary).reduce((a, c) => a + (frame.primary ? c.ev : 0), 0) || 538;
  return {
    seed, miss: 0, natMiss: 0, parties, contests, total, majority: frame.primary ? Math.floor(total / 2) + 1 : MAJORITY, finalEV, primary: frame.primary, winner: frame.winner, winAt: frame.winAt,
    winBy: null, pair: [0, P > 1 ? 1 : 0], local: false,
  };
}
