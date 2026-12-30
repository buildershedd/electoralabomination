// A presidential primary: one party's voters choosing among candidates, state by state, all at once.
// It opens on the real result (data/primaryResults.ts); who votes and how is engine/primaryVote.ts.
import { primaryField, PRIMARY_COLORS, type PrimaryCandidate } from "../data/primaries.ts";
import { PRIMARY_RESULTS } from "../data/primaryResults.ts";
import { US_RESULTS } from "../data/usResults.ts";
import { ENTITIES } from "../data/base.ts";
import { hash } from "./math.ts";
import { rng } from "./night.ts";
import { candidateParty, primaryVote, sideOf, yearOf } from "./primaryVote.ts";
import { delegates, DEMOCRATIC_RULE, type DelegateRule } from "./delegates.ts";
import { divergeFromState } from "./diverge.ts";
import { districtResults, naturalOffsets, spreadFor } from "./districts.ts";
import type { EntityDef, EntityResult, PartyDef, RunResult, Settings, Vec3 } from "./types.ts";

export const primaryParty = sideOf;
export const primaryYear = yearOf;
const partyOf = candidateParty;
const ticketOf = (name: string, home: string | null) => ({ pres: { name, home, div: [0, 0, 0] as Vec3 }, vp: { name: "", home: null, div: [0, 0, 0] as Vec3 } });

/** a new candidate for a field: the next free colour, in the middle of their party */
export function newCandidate(s: Settings, name: string): PartyDef {
  let n = 1;
  while (s.parties.some((p) => p.id === `p${n}`)) n++;
  const color = PRIMARY_COLORS.find((x) => !s.parties.some((p) => p.color === x)) ?? "#5b6470";
  return partyOf({ id: `p${n}`, name, color, pos: centreOf(primaryParty(s)), home: null });
}
const centreOf = (party: "D" | "R"): Vec3 => (party === "D" ? [-1, -0.8, -1.2] : [1.2, 0.3, 1.5]);

/** The settings a primary opens with: a real field, or two candidates to start your own. */
export function primarySettings(field: string): Partial<Settings> | null {
  const f = primaryField(field);
  if (!f && field !== "customD" && field !== "customR") return null;
  const party: "D" | "R" = f?.party ?? (field === "customR" ? "R" : "D");
  const colors = PRIMARY_COLORS;
  const two = party === "D" ? ([[-1.8, -0.6, -1.4], [-0.4, -0.9, -0.8]] as Vec3[]) : ([[2, 0.8, 2.2], [0.7, -0.6, 0.7]] as Vec3[]);
  const candidates: PrimaryCandidate[] = f?.candidates ?? two.map((pos, i) => ({ id: `p${i + 1}`, name: `Candidate ${"AB"[i]}`, color: colors[i], pos, home: null }));
  const year = f?.year ?? 2024;
  return {
    primary: { field, rules: "real" },
    chamber: "president",
    system: "wta",
    ballot: undefined,
    splitMeNe: false,
    decade: year < 2020 ? (year < 2010 ? "2000" : "2010") : undefined,
    year: undefined,
    region: "usa",
    expanded: false,
    gov: undefined,
    template: undefined,
    heirs: undefined,
    leaders: undefined,
    borders: undefined,
    parties: candidates.map(partyOf),
    removed: [],
    majors: [],
    tweaks: {},
    tickets: Object.fromEntries(candidates.filter((c) => !c.others).map((c) => [c.id, ticketOf(c.name, c.home)])),
    mood: undefined,
    incumbent: undefined,
    running: undefined,
  };
}

/** each candidate's share (%) in a state (or an area of it made up as `comp`), in the order of s.parties */
export const primaryShares = (s: Settings, state: string, comp?: ArrayLike<number> | null) => primaryVote(s, state, comp).shares;

/** ballots in a state's primary: the real count, else the party's vote that November times a usual turnout */
export function primaryBallots(s: Settings, state: string, pop: number): number {
  const f = primaryField(s.primary?.field);
  const party = primaryParty(s);
  const results = US_RESULTS[String(primaryYear(s))] ?? {};
  const general = (id: string) => (results[id] ? (results[id].v * (results[id][party] ?? 0)) / 100 : 0);
  const all = f ? PRIMARY_RESULTS[f.id] : {};
  if (all[state]?.v) return all[state].v;
  let cast = 0;
  let of = 0;
  for (const [id, x] of Object.entries(all)) if (x.v) (cast += x.v), (of += general(id));
  // (2008's Democrats were mostly counted in delegates: about half their November vote turned out)
  return Math.round((general(state) || pop * 0.23) * (of > 0 ? cast / of : 0.45));
}

/** a state's delegates and rule: the real ones, else the latest field's of that party */
export function primaryStakes(s: Settings, state: string): { seats: number; rule: DelegateRule } {
  const party = primaryParty(s);
  const f = primaryField(s.primary?.field);
  const x = PRIMARY_RESULTS[f?.id ?? (party === "D" ? "2020D" : "2016R")][state];
  const choice = s.primary?.rules ?? "real";
  const real: DelegateRule = party === "D" ? DEMOCRATIC_RULE : ((x?.rule as DelegateRule | undefined) ?? ["pr", 0]);
  const rule: DelegateRule = choice === "real" ? real : choice === "pr" ? ["pr", party === "D" ? 15 : 0] : [choice, 0];
  return { seats: x?.d ?? 0, rule };
}

interface Stake {
  id: string;
  name: string;
  shares: number[];
  seats: number;
  rule: DelegateRule;
  cast: number;
  pop: number;
}
const stake = (s: Settings, e: EntityDef): Stake => {
  const v = primaryVote(s, e.id);
  // a state moved by hand (the place panel's divergence)
  const shares = s.stateDiv?.[e.id] ? divergeFromState(v.shares, s.parties, s.stateDiv[e.id], undefined) : v.shares;
  return { id: e.id, name: e.name, shares, ...primaryStakes(s, e.id), cast: Math.round(primaryBallots(s, e.id, e.pop) * v.factor), pop: e.pop };
};

/** one state's delegates from a vote there */
function handOut(s: Settings, x: Stake, shares: number[]): number[] {
  const skip = s.parties.map((p) => !!p.lump);
  let districts: number[] | undefined;
  if (x.rule[0] === "district") {
    const count = Math.max(1, Math.round(x.pop / 710000));
    const order = shares.map((v, j) => [skip[j] ? 0 : v, j]).sort((a, b) => b[0] - a[0]);
    const [a, b] = [order[0][1], order[1]?.[1] ?? order[0][1]];
    // districts spread about the state's vote between its two leaders
    districts = a === b ? undefined : districtResults(shares, s.parties, new Set(s.removed), naturalOffsets(count, spreadFor(count)), a, b, false, x.id).map((d) => d.winner);
  }
  return delegates(shares, x.seats, x.rule, skip, districts);
}

function entity(x: Stake, shares: number[], seats: number[]): EntityResult {
  const max = Math.max(...seats, 0);
  // who carried the state: most delegates, and among equals most votes
  const tied = seats.map((v, j) => [v, j]).filter(([v]) => v === max && max > 0).map(([, j]) => j);
  const first = shares.reduce((best, v, j) => (v > shares[best] ? j : best), 0);
  return { id: x.id, name: x.name, seats, total: seats.reduce((a, b) => a + b, 0), shares, cast: x.cast, districts: null, listSeats: null, overhang: 0, plurality: tied.length === 1 ? tied[0] : first, tiedParties: tied.includes(first) ? [first] : tied, drawer: null, drawerBasis: null, drawn: false, planKey: null, counted: shares.map((v) => Math.round((v / 100) * x.cast)) };
}

function total(s: Settings, entities: EntityResult[], totals?: number[]): RunResult {
  const P = s.parties.length;
  const sums = totals ?? Array.from({ length: P }, (_, j) => entities.reduce((a, e) => a + e.seats[j], 0));
  const weight = entities.reduce((a, e) => a + e.cast!, 0);
  const totalSeats = sums.reduce((a, b) => a + b, 0);
  return {
    parties: s.parties, entities, totals: sums, totalSeats, majority: Math.floor(totalSeats / 2) + 1, pending: 0,
    votes: Array.from({ length: P }, (_, j) => (weight ? entities.reduce((a, e) => a + e.shares[j] * e.cast!, 0) / weight : 0)),
    counted: Array.from({ length: P }, (_, j) => entities.reduce((a, e) => a + e.counted![j], 0)),
  };
}

/** The primary as a run the rest of the app reads: candidates as parties, delegates as seats. */
export function runPrimary(s: Settings, entities: EntityDef[]): RunResult {
  return total(s, entities.map((e) => {
    const x = stake(s, e);
    return entity(x, x.shares, handOut(s, x, x.shares));
  }));
}

/** Simulate, for a primary: the same race many times over, each with polls that miss for each candidate, both
 *  across the country and state by state. Reads like OddsRunner (odds.ts). */
export class PrimaryOdds {
  private stakes: Stake[];
  private done = 0;
  private wins: number[];
  private leads: number[];
  private hung = 0;
  private seats: number[][] = [];
  private votes: number[][] = [];
  private sums: number[][];
  readonly runs: number;

  private run: RunResult;
  private s: Settings;
  constructor(run: RunResult, s: Settings, opt: { size?: number; runs?: number; seed?: number } = {}) {
    this.run = run;
    this.s = s;
    const P = run.parties.length;
    this.runs = opt.runs ?? 1000;
    this.stakes = run.entities.map((e) => ({ id: e.id, name: e.name, shares: e.shares, ...primaryStakes(s, e.id), cast: e.cast ?? 0, pop: ENTITIES.find((x) => x.id === e.id)?.pop ?? 0 }));
    this.wins = new Array(P).fill(0);
    this.leads = new Array(P).fill(0);
    this.sums = this.stakes.map(() => new Array<number>(P).fill(0));
    this.rand = rng(hash(`primary:${opt.seed ?? 1}`));
    // (primaries miss by more than general elections do)
    this.miss = 0.06 * (opt.size ?? 3);
  }
  private rand: () => number;
  private miss: number;
  private normal() {
    return Math.sqrt(-2 * Math.log(this.rand() || 1e-12)) * Math.cos(2 * Math.PI * this.rand());
  }

  step(ms: number): boolean {
    const t0 = performance.now();
    const P = this.run.parties.length;
    while (this.done < this.runs && performance.now() - t0 < ms) {
      const national = this.run.parties.map(() => this.normal() * this.miss);
      const totals = new Array<number>(P).fill(0);
      const vote = new Array<number>(P).fill(0);
      let weight = 0;
      this.stakes.forEach((x, i) => {
        const moved = x.shares.map((v, j) => v * Math.exp(national[j] + this.normal() * this.miss));
        const sum = moved.reduce((a, b) => a + b, 0) || 1;
        const shares = moved.map((v) => (v / sum) * 100);
        handOut(this.s, x, shares).forEach((n, j) => {
          totals[j] += n;
          this.sums[i][j] += n;
        });
        shares.forEach((v, j) => (vote[j] += v * x.cast));
        weight += x.cast;
      });
      const of = totals.reduce((a, b) => a + b, 0);
      const top = totals.indexOf(Math.max(...totals));
      this.leads[top]++;
      if (totals[top] > of / 2) this.wins[top]++;
      else this.hung++;
      this.seats.push(totals);
      this.votes.push(vote.map((v) => v / (weight || 1)));
      this.done++;
    }
    return this.done >= this.runs;
  }

  average(): RunResult {
    const n = this.done || 1;
    const P = this.run.parties.length;
    const entities = this.run.entities.map((e, i) => {
      const x = this.stakes[i];
      const seats = whole(this.sums[i].map((v) => v / n), this.sums[i].reduce((a, b) => a + b, 0) / n);
      return entity(x, x.shares, seats);
    });
    const mean = this.result().seats.map((v) => v.mean);
    return total(this.s, entities, whole(mean.slice(0, P), this.run.totalSeats));
  }

  result() {
    const spread = (log: number[][], j: number) => {
      const v = log.map((r) => r[j]).sort((a, b) => a - b);
      return { mean: v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0, lo: v[Math.floor(v.length * 0.1)] ?? 0, hi: v[Math.min(v.length - 1, Math.floor(v.length * 0.9))] ?? 0 };
    };
    const js = this.run.parties.map((_, j) => j);
    return {
      runs: this.done, wins: this.wins.slice(), leads: this.leads.slice(), governs: js.map(() => 0), hung: this.hung, nobody: 0,
      seats: js.map((j) => spread(this.seats, j)), votes: js.map((j) => spread(this.votes, j)), tipping: [] as { id: string; share: number }[],
    };
  }
}

/** averages as whole seats that still add up to `total` (largest remainders) */
function whole(v: number[], total: number): number[] {
  const want = Math.round(total);
  const out = v.map(Math.floor);
  const order = v.map((_, j) => j).sort((a, b) => v[b] - out[b] - (v[a] - out[a]));
  for (let left = want - out.reduce((a, b) => a + b, 0), i = 0; left > 0; left--, i++) out[order[i % order.length]]++;
  return out;
}
