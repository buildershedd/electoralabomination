/**
 * The House as it was really elected, for an election the app starts from: which Congress's lines
 * it was fought on, how many seats each state had, and each district's own result. A district
 * then moves from that result by as much as the settings move its state.
 */
import { HOUSE_RACES, SENATE_RACES, type Race } from "../data/congress.ts";
import { houseVote } from "../data/houseVotes.ts";
import { US_RESULTS } from "../data/usResults.ts";
import { DECADES, decadeOf } from "../data/decades.ts";
import type { DistrictResult, Settings } from "./types.ts";

/** the decade setting each election's template uses */
const DECADE_OF_YEAR: Record<number, string> = {
  1932: "1930", 1940: "1930", 1952: "1950", 1960: "1960", 1968: "1960", 1992: "1990", 2000: "1990", 2006: "2000",
  2008: "2000", 2010: "2000", 2012: "2010", 2016: "2010", 2020: "2010", 2024: "2020", 2026: "2020",
};
/** the Congress elected in November of a year */
export const congressOf = (year: number) => (year - 1788) / 2 + 1;

export interface Raced {
  year: number;
  /** the premade map of that year's lines: `true` is today's (2024), else "c<Congress>" */
  lines: boolean | string;
  /** the bundle that holds it, when it isn't the decade's own */
  group: string | null;
}

/** The real House election behind these settings (435 seats on the real map), else null. */
export function racedHouse(s: Settings): Raced | null {
  const year = s.year;
  if (year === undefined || s.chamber !== "house" || s.expanded || Math.round(s.houseSize) !== 435 || !HOUSE_RACES[year]) return null;
  const decade = decadeOf(s.decade);
  if (decade.id !== DECADE_OF_YEAR[year]) return null;
  const c = congressOf(year);
  // (2010's House was fought on the 111th Congress's lines, which the 112th kept)
  const lines = c === 119 ? true : c === decade.congress || (c === 112 && decade.congress === 111) ? `c${DECADES[decade.id].congress}` : `c${c}`;
  return { year, lines, group: lines === `c${c}` && c !== decade.congress ? `c${c}` : null };
}

const seatsCache = new Map<number, Record<string, { numbered: number; atLarge: Race[] }>>();
/** each state's delegation that year: its numbered districts, and the members elected statewide */
export function delegations(year: number) {
  let out = seatsCache.get(year);
  if (out) return out;
  out = {};
  for (const [key, races] of Object.entries(HOUSE_RACES[year] ?? {})) {
    const [id, n] = key.split("-");
    const d = (out[id] ??= { numbered: 0, atLarge: [] });
    if (n.startsWith("AL")) d.atLarge.push(...races);
    else d.numbered = Math.max(d.numbered, Number(n));
  }
  seatsCache.set(year, out);
  return out;
}

export const raceOf = (year: number, id: string, index: number, count: number): Race | undefined => {
  const h = HOUSE_RACES[year];
  return h?.[`${id}-${index + 1}`]?.[0] ?? (count === 1 ? h?.[`${id}-AL`]?.[0] : undefined);
};

/** the party a race's winner code stands for: D, R, or the strongest other on the ballot */
export function partyOf(code: string, s: Settings, shares: ArrayLike<number>): number {
  const ids = s.parties.map((p) => p.id);
  if (code === "D" || code === "R") return s.removed.includes(code) ? -1 : ids.indexOf(code);
  let best = -1;
  for (let j = 0; j < ids.length; j++) if (ids[j] !== "D" && ids[j] !== "R" && !s.removed.includes(ids[j]) && (best < 0 || shares[j] > shares[best])) best = j;
  return best;
}

/** The Senate races of an election the app starts from (on its own parties' map), else null. */
export function racedSenate(s: Settings): Record<string, [string, Race][]> | null {
  const year = s.year;
  if (year === undefined || s.chamber !== "senate" || s.expanded || decadeOf(s.decade).id !== DECADE_OF_YEAR[year]) return null;
  // one seat, one winner: under list or ranked-seat voting the races are counted as settings ask
  return s.system === "wta" || s.system === "fptp" ? SENATE_RACES[year] ?? null : null;
}

/**
 * A real race as the settings have it: its winner and each party's share (%), moved by the
 * state's swing from the vote the template starts from. No figures (unopposed): the winner's
 * outright. Null where the race can't be told on these parties.
 */
export function moved(race: Race, year: number, id: string, s: Settings, shares: number[]): { winner: number; shares: number[] } | null {
  const general = houseVote(year, id);
  const all = general ? general[0] + general[1] + general[2] : 0;
  const pres = US_RESULTS[String(year)]?.[id];
  const base: [number, number] | null = all ? [(100 * general![0]) / all, (100 * general![1]) / all] : pres ? [pres.D ?? 0, pres.R ?? 0] : null;
  const iD = s.parties.findIndex((p) => p.id === "D");
  const iR = s.parties.findIndex((p) => p.id === "R");
  if (!base || iD < 0 || iR < 0 || s.removed.includes("D") || s.removed.includes("R")) return null;
  const winner = partyOf(race[0], s, shares);
  if (winner < 0) return null;
  const swingD = shares[iD] - base[0];
  const swingR = shares[iR] - base[1];
  const changed = Math.max(Math.abs(swingD), Math.abs(swingR)) > 0.05;
  const sh = new Array<number>(s.parties.length).fill(0);
  if (race.length === 1 || race[1] + race[2] + race[3] <= 0) sh[winner] = 100;
  else {
    sh[iD] = race[1];
    sh[iR] = race[2];
    // everyone else: the winner where they were neither, or else by their strength in the state
    const other = partyOf("O", s, shares);
    let rest = 0;
    for (let j = 0; j < sh.length; j++) if (j !== iD && j !== iR && !s.removed.includes(s.parties[j].id)) rest += shares[j];
    if (race[0] === "O") sh[winner] += race[3];
    else if (rest > 0) for (let j = 0; j < sh.length; j++) { if (j !== iD && j !== iR && !s.removed.includes(s.parties[j].id)) sh[j] += (race[3] * shares[j]) / rest; }
    else if (other >= 0) sh[other] += race[3];
  }
  if (changed) {
    sh[iD] = Math.max(0, sh[iD] + swingD);
    sh[iR] = Math.max(0, sh[iR] + swingR);
  }
  const tot = sh.reduce((a, v) => a + v, 0);
  if (tot <= 0) return null;
  for (let j = 0; j < sh.length; j++) sh[j] = (100 * sh[j]) / tot;
  let top = 0;
  for (let j = 1; j < sh.length; j++) if (sh[j] > sh[top]) top = j;
  return { winner: changed ? top : winner, shares: sh };
}

/** The districts of one state with their real results, each moved by the state's swing. */
export function asRaced(year: number, id: string, s: Settings, list: DistrictResult[], shares: number[], keep: boolean): DistrictResult[] {
  return list.map((d, k) => {
    const race = raceOf(year, id, k, list.length);
    const got = race && moved(race, year, id, s, shares);
    if (!got) return d;
    const sh = got.shares;
    let second = 0;
    for (let j = 0; j < sh.length; j++) if (j !== got.winner && sh[j] > second) second = sh[j];
    const cast = d.votes ? Array.from(d.votes).reduce((a, v) => a + v, 0) : 0;
    return { ...d, winner: got.winner, margin: Math.max(0, sh[got.winner] - second) / 100, shares: keep ? sh.map((v) => v / 100) : [], ...(d.votes ? { votes: sh.map((v) => Math.round((v * cast) / 100)) } : {}) };
  });
}
