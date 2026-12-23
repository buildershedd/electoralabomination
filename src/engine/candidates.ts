// What a candidate brings beyond where they stand on the issues, and what the times bring the party in
// power. Everything is in logit points: a nudge to how much each voter likes the party, which moves
// people who are torn between two parties and hardly anyone who isn't.
//
//   charisma          wins over torn voters
//   aura              gets the party's own voters to turn out
//   wealth            buys campaigning, most of it where the race is close; each step up buys less
//   name recognition  scales all the others: nobody is charmed (or put off) by someone they've not heard of
//   reputation        a bad one costs more than a good one gains
//   age               costs votes past about 68 and under 40, most among the youngest and oldest voters
//
// A scenario that starts from a real election already has that election's candidates and mood in its
// votes, so only the difference from them counts (withTickets in tickets.ts).
import type { Candidate, Traits } from "./types.ts";

export const TRAITS = ["cha", "aura", "wealth", "name", "rep"] as const;
export type Trait = (typeof TRAITS)[number];
/** an average candidate */
export const AVERAGE: Traits = { cha: 50, aura: 50, wealth: 50, name: 50, rep: 50 };
export const AVERAGE_AGE = 55;
export const MIN_AGE = 25;
export const MAX_AGE = 95;

export interface Lift {
  /** everywhere */
  pull: number;
  /** more where the race is close */
  reach: number;
  /** log of the change in the party's own turnout */
  zeal: number;
  /** the cost of a candidate's age (zero or less) */
  age: number;
}
export const NO_LIFT: Readonly<Lift> = { pull: 0, reach: 0, zeal: 0, age: 0 };

// (sized so that starting from one past election and applying the next one's candidates and mood lands
// nearer its real result than doing nothing: test-ea/realism.test.ts)
const CHARISMA = 0.075;
const GOOD_NAME = 0.065;
const BAD_NAME = 0.175;
const AURA = 0.035;
const UNKNOWN = 0.04;
const MONEY = 0.1;
/** the most a ticket can be worth on its own */
const CAP = 0.2;
const soft = (x: number) => CAP * Math.tanh(x / CAP);
const side = (v: number) => (Math.max(0, Math.min(100, v)) - 50) / 50;

export function traitsOf(c: Candidate | undefined): Traits {
  return { ...AVERAGE, ...c?.traits };
}
export const ageOf = (c: Candidate | undefined) => c?.years ?? AVERAGE_AGE;

/** the votes a candidate's age costs, in logit points */
export function ageCost(years: number): number {
  if (years > 68) return -0.0035 * (years - 68);
  if (years < 40) return -0.003 * (40 - years);
  return 0;
}

/** what a candidate is worth, `w` of a head of the ticket's weight */
function one(c: Candidate, w: number, into: Lift) {
  const t = traitsOf(c);
  const known = 0.4 + 0.6 * (t.name / 50 > 1 ? 1 + (t.name - 50) / 120 : t.name / 50);
  const rep = side(t.rep);
  into.pull += w * (known * (CHARISMA * side(t.cha) + (rep > 0 ? GOOD_NAME : BAD_NAME) * rep) + UNKNOWN * Math.min(0, side(t.name)));
  into.reach += w * MONEY * (Math.exp(-1) - Math.exp(-Math.max(0, t.wealth) / 50));
  into.zeal += w * known * AURA * side(t.aura);
  into.age += w * ageCost(ageOf(c));
}

/** the whole ticket's worth: the running mate counts for `vp` of the candidate, and all of it for `weight` */
export function ticketLift(pres: Candidate, mate: Candidate | null, vp: number, weight = 1): Lift {
  const l = { ...NO_LIFT };
  one(pres, 1, l);
  if (mate && (mate.name.trim() || mate.traits || mate.years !== undefined)) one(mate, vp, l);
  return { pull: weight * soft(l.pull), reach: weight * l.reach, zeal: weight * l.zeal, age: weight * l.age };
}

/** at its worst or best, what the national mood does to the party in power */
export const MOOD = 0.45;
/** the edge of a president (or prime minister) running again */
export const RUNNING = 0.18;
export interface Times {
  mood?: number;
  incumbent?: string;
  running?: boolean;
}
export function timesLift(s: Times, party: string): number {
  if (!s.incumbent || s.incumbent !== party) return 0;
  return (MOOD * Math.max(-100, Math.min(100, s.mood ?? 0))) / 100 + (s.running ? RUNNING : 0);
}
