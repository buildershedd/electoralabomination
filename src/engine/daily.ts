// The daily challenge: three puzzles from the date, the same for everyone. No server, and only the states
// are counted, so a puzzle can't change as map files load.
import { DEFAULT_SETTINGS } from "./defaults.ts";
import { divergeFromState } from "./diverge.ts";
import { withTickets, emptyTicket } from "./tickets.ts";
import { PRES_TEMPLATES, templateSettings } from "../data/eras.ts";
import { DAILY_GOALS, type DailyGoal } from "../data/daily.ts";
import { hash } from "./math.ts";
import { rng } from "./night.ts";
import type { Simulator } from "./simulate.ts";
import type { EntityResult, RunResult, Settings } from "./types.ts";

export const MAX_CHANGES = 3;

/** today's key, by the player's own calendar */
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const roll = (seed: string) => rng(hash(seed));
const pick = <T,>(r: () => number, list: readonly T[]) => list[Math.floor(r() * list.length)];

/** a past election as a puzzle starts it: with voter groups, so turnout and issues can be moved */
export const pastElection = (year: number): Settings => ({ ...DEFAULT_SETTINGS, ...templateSettings(year), advanced: true }) as Settings;

export const HOMES = ["FL", "PA", "OH", "TX", "CA", "NC", "MI"];
export const MOODS = [-60, -30, 30, 60];
export const GROUPS = ["black", "young", "white", "college"];
export const ISSUES_MOVED = ["economy", "immigration", "healthcare"];

/** the running mates on offer to a side: those of other years */
export function mates(side: "D" | "R", year: number): string[] {
  return PRES_TEMPLATES.filter((x) => x.year !== year && x.tickets[side]?.vp.name).map((x) => x.tickets[side].vp.name).filter((n, i, a) => a.indexOf(n) === i);
}
const mate = (side: "D" | "R", name: string) => PRES_TEMPLATES.map((x) => x.tickets[side]?.vp).find((v) => v?.name === name);

/** every change a puzzle may ask for, as short codes: "mood:-60", "vp:D:Tim Kaine", "home:R:FL", "turnout:black:1.5", "issue:economy:2" */
export function changesFor(year: number): string[] {
  return [
    ...MOODS.map((v) => `mood:${v}`),
    ...(["D", "R"] as const).flatMap((s) => mates(s, year).map((n) => `vp:${s}:${n}`)),
    ...(["D", "R"] as const).flatMap((s) => HOMES.map((h) => `home:${s}:${h}`)),
    ...GROUPS.flatMap((g) => [`turnout:${g}:1.5`, `turnout:${g}:0.5`]),
    ...ISSUES_MOVED.flatMap((i) => [`issue:${i}:2`, `issue:${i}:0`]),
  ];
}
/** which changes take each other's place: one mood, one mate a side, one turnout a group */
export const slotOf = (code: string) => (code.startsWith("mood:") ? "mood" : code.slice(0, code.lastIndexOf(":")));

export function applyChanges(s: Settings, codes: readonly string[]): Settings {
  let out: Settings = { ...s, tickets: { ...s.tickets } };
  for (const code of codes) {
    const [kind, a, ...rest] = code.split(":");
    const b = rest.join(":");
    if (kind === "mood") out = { ...out, mood: Number(a) || undefined, incumbent: out.incumbent || "D" };
    else if (kind === "turnout") out = { ...out, groupTurnout: { ...out.groupTurnout, [a]: Number(b) } };
    else if (kind === "issue") out = { ...out, issueWeight: { ...out.issueWeight, [a]: Number(b) } };
    else if (kind === "vp" || kind === "home") {
      const t = out.tickets[a] ?? emptyTicket();
      const vp = kind === "vp" ? (mate(a as "D" | "R", b) ?? t.vp) : t.vp;
      const pres = kind === "home" ? { ...t.pres, home: b } : t.pres;
      // (a preset's home bonuses are already in its votes: a moved candidate's aren't)
      const { baked, ...rest2 } = t;
      out.tickets[a] = { ...rest2, pres, vp, ...(kind === "vp" && baked ? { baked } : {}) };
    }
  }
  return out;
}

export const runStates = (sim: Simulator, s: Settings) => sim.run(withTickets(s), { count: false });

const at = (run: RunResult, id: string) => run.parties.findIndex((p) => p.id === id);
const electors = (run: RunResult, party: string) => run.totals[at(run, party)] ?? 0;
export const winnerOf = (run: RunResult) => run.parties[run.totals.indexOf(Math.max(...run.totals))].id;
export const carries = (run: RunResult, state: string, party: string) => run.entities.find((e) => e.id === state)?.plurality === at(run, party);
export const loserOf = (run: RunResult): "D" | "R" => (electors(run, "D") >= electors(run, "R") ? "R" : "D");

// ── spend points ──
/** a state after `points` of swing to a party */
export function swung(run: RunResult, e: EntityResult, party: string, points: number) {
  const shares = points ? divergeFromState(e.shares, run.parties, { [party]: points }, undefined) : e.shares;
  return { shares, won: shares.every((v, j) => j === at(run, party) || shares[at(run, party)] > v) };
}
export interface Buyable {
  id: string;
  name: string;
  electors: number;
  /** points it takes to carry it */
  cost: number;
  /** how far behind the party is there, in points */
  behind: number;
}
/** the states the loser didn't carry that points can buy (Maine and Nebraska split theirs: not for sale) */
export function forSale(run: RunResult, s: Settings, party: string): Buyable[] {
  const j = at(run, party);
  const out: Buyable[] = [];
  for (const e of run.entities) {
    if (e.plurality === j || !e.total || (s.splitMeNe && (e.id === "ME" || e.id === "NE"))) continue;
    let cost = 1;
    while (cost < 100 && !swung(run, e, party, cost).won) cost++;
    if (cost >= 100) continue;
    out.push({ id: e.id, name: e.name, electors: e.total, cost, behind: Math.max(...e.shares) - e.shares[j] });
  }
  return out.sort((a, b) => a.behind - b.behind);
}
/** the party's electors with these points spent */
export function electorsAfter(run: RunResult, party: string, spent: Record<string, number>): number {
  let n = electors(run, party);
  for (const e of run.entities) if (spent[e.id] && e.plurality !== at(run, party) && swung(run, e, party, spent[e.id]).won) n += e.total;
  return n;
}
/** the fewest points that can win: the cheapest set of states with enough electors, found exactly */
export function par(sale: Buyable[], need: number): number {
  if (need <= 0) return 0;
  const best = new Array<number>(need + 1).fill(Infinity);
  best[0] = 0;
  for (const x of sale) for (let k = need; k > 0; k--) best[k] = Math.min(best[k], best[Math.max(0, k - x.electors)] + x.cost);
  return best[need];
}

export interface SpendPuzzle {
  year: number;
  party: "D" | "R";
  need: number;
  par: number;
  run: RunResult;
  settings: Settings;
  sale: Buyable[];
}
const PAR_MIN = 3;
const PAR_MAX = 70;
export function spendPuzzle(sim: Simulator, day: string): SpendPuzzle {
  const r = roll(`${day}|spend`);
  const years = PRES_TEMPLATES.map((x) => x.year);
  for (let tries = 0; ; tries++) {
    const year = tries < 40 ? pick(r, years) : 2000;
    const settings = pastElection(year);
    const run = runStates(sim, settings);
    const party = loserOf(run);
    const need = run.majority - electors(run, party);
    const sale = forSale(run, settings, party);
    const best = par(sale, need);
    if ((need > 0 && best >= PAR_MIN && best <= PAR_MAX) || tries > 40) return { year, party, need, par: best, run, settings, sale };
  }
}

// ── change the settings ──
export const goalMet = (run: RunResult, g: DailyGoal) => (g.state ? carries(run, g.state, g.party) : electors(run, g.party) >= run.majority);
export function settingsPuzzle(day: string): DailyGoal {
  return pick(roll(`${day}|settings`), DAILY_GOALS);
}

// ── guess the result ──
export interface GuessPuzzle {
  year: number;
  changes: string[];
  /** the five closest states once changed, and who carried each */
  states: { id: string; name: string; winner: "D" | "R" }[];
}
export function guessPuzzle(sim: Simulator, day: string): GuessPuzzle {
  const r = roll(`${day}|guess`);
  const year = pick(r, PRES_TEMPLATES.map((x) => x.year).filter((y) => y >= 1960));
  const all = changesFor(year);
  const changes = [pick(r, all)];
  for (let n = 0; changes.length < 2 && n < 20; n++) {
    const next = pick(r, all);
    if (slotOf(next) !== slotOf(changes[0])) changes.push(next);
  }
  const run = runStates(sim, applyChanges(pastElection(year), changes));
  const [d, rr] = [at(run, "D"), at(run, "R")];
  const states = run.entities
    .filter((e) => e.total > 0 && (e.plurality === d || e.plurality === rr))
    .map((e) => ({ id: e.id, name: e.name, winner: (e.plurality === d ? "D" : "R") as "D" | "R", gap: Math.abs(e.shares[d] - e.shares[rr]) }))
    .sort((a, b) => a.gap - b.gap)
    .slice(0, 5)
    .map(({ id, name, winner }) => ({ id, name, winner }));
  return { year, changes, states };
}
