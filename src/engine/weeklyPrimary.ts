// Weekly Elections' primaries: each party's delegates from its voters, who is nominated and who they run
// with. No DOM and no database here.
import { delegates, DEMOCRATIC_RULE, type DelegateRule } from "./delegates.ts";
import { PRIMARY_RESULTS } from "../data/primaryResults.ts";
import { ABROAD, STATE_IDS } from "./weekly.ts";
import { hash } from "./math.ts";

/** as Democrats Abroad had in 2024 */
export const ABROAD_DELEGATES = 13;
export const PRIMARY_PLACES = [...STATE_IDS, ABROAD];

/** a state's delegates and rule for a party: Republicans by their own, every other party by the Democrats' */
export function stakes(party: string, place: string): { seats: number; rule: DelegateRule } {
  const x = PRIMARY_RESULTS[party === "R" ? "2016R" : "2020D"]?.[place];
  const seats = place === ABROAD ? ABROAD_DELEGATES : (x?.d ?? 0);
  return { seats, rule: party === "R" ? ((x?.rule as DelegateRule | undefined) ?? ["pr", 0]) : DEMOCRATIC_RULE };
}

export interface Race {
  /** delegates by candidate */
  delegates: number[];
  /** who has most votes over all (drawn, if level): takes the places nobody voted in */
  leader: number;
  /** the nominee and running mate, as indexes (-1: none) */
  nominee: number;
  mate: number;
}

const front = (v: number[]) => {
  const top = Math.max(...v);
  return v.map((x, i) => [x, i]).filter(([x]) => x === top).map(([, i]) => i);
};

/** how one place's delegates fall (a place with no votes, or level, goes to the national leader) */
export function placeDelegates(party: string, votes: number[] | undefined, place: string, candidates: number, leader: number): number[] {
  const { seats, rule } = stakes(party, place);
  const cast = votes ? votes.reduce((a, b) => a + b, 0) : 0;
  if (cast && front(votes!).length === 1) return delegates(votes!.map((n) => (100 * n) / cast), seats, rule);
  const out = new Array<number>(candidates).fill(0);
  out[leader] = seats;
  return out;
}

/** One party's primary. `votes`: by place, then by candidate. `seed` must be secret: it settles ties. */
export function primaryRace(party: string, votes: Record<string, number[]>, candidates: number, seed: string): Race {
  let k = 0;
  const pick = (from: number[]) => from[hash(`${seed}|${party}|${k++}`) % from.length];
  const zero = () => new Array<number>(candidates).fill(0);
  const everyone = [...Array(candidates).keys()];
  const national = zero();
  for (const v of Object.values(votes)) v.forEach((n, j) => (national[j] += n));
  const total = national.reduce((a, b) => a + b, 0);
  const out = zero();
  if (!total) {
    // nobody voted: a lone candidate is nominated, else one is drawn
    const nominee = candidates ? pick(everyone) : -1;
    const rest = everyone.filter((j) => j !== nominee);
    return { delegates: out, leader: nominee, nominee, mate: rest.length ? pick(rest) : -1 };
  }
  const leader = pick(front(national));
  for (const place of PRIMARY_PLACES) placeDelegates(party, votes[place], place, candidates, leader).forEach((n, j) => (out[j] += n));
  const most = front(out);
  const nominee = most.includes(leader) ? leader : pick(most);
  // the lowest-placed candidate who still got a vote; else anyone else in the party
  const others = everyone.filter((j) => j !== nominee);
  const voted = others.filter((j) => national[j] > 0);
  const low = voted.length ? voted.filter((j) => national[j] === Math.min(...voted.map((x) => national[x]))) : others;
  return { delegates: out, leader, nominee, mate: low.length ? pick(low) : -1 };
}
