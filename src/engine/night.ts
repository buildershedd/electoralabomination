/**
 * Election night: a seeded, deterministic simulation of the count, from 6 PM
 * to 2 AM Eastern, built from a finished Electoral College run.
 *
 * Every contest (a state, or Maine's and Nebraska's districts when they split)
 * closes its polls at its real Eastern closing time; its reported share of the
 * vote then climbs in batches to 100% by the end of the night. While it climbs,
 * the counted vote leans the way early votes, election-day votes and late mail
 * lean (a "mirage" that shrinks to nothing as the count finishes), plus some
 * noise, so the count always comes in in uneven batches.
 *
 * The scenario plays the part of the polls, and the polling miss says how far, and which way, the
 * real result lands from them (negative: toward the left-hand of the two leading parties; positive:
 * toward the right-hand one). Polls miss together, not state by state: the whole country moves by
 * the miss, and around it a "lopsided" error makes the polls under- or overstate how one-sided each
 * state is (as when they missed the deepest red and blue states most), each region shares an error
 * of its own, and each state adds a smaller one, all in proportion to the size of the miss. At 0
 * every contest ends exactly on the scenario's result; a typical presidential miss is about 3 points.
 *
 * A contest is projected only once its outcome can no longer change (the count
 * is known in advance, so a projection is never wrong): safe states at poll
 * closing, the rest when the lead is bigger than the uncounted vote could undo.
 * The one exception, for a broadcast that asks for it (`errors`): on some nights
 * one close state is called early for whoever leads then, and the call is pulled
 * back before the right one comes. The result is the same either way.
 */
import { TURNOUT } from "./turnout.ts";
import type { EntityDef, PartyDef, RunResult, Settings } from "./types.ts";
import { proportional } from "./allocate.ts";
import { countRace, viewsOf, type Views } from "./ballots.ts";
import { clamp, hash, invNorm } from "./math.ts";
import { hasUS, regionOf } from "../data/regions.ts";
import { WORLD_BY_ID } from "../data/world.ts";

/** minutes after 6 PM Eastern; the night ends at 2 AM */
export const NIGHT_END = 480;
/** a final margin this big is projected the moment the polls close */
const SAFE_MARGIN = 0.12;
/** the trailing side would have to win the uncounted vote by this much to catch up */
const CATCH_UP = 0.3;
/** votes cast per resident (about 155 million votes for 331 million people) */

/** [most polls closed, all polls closed] in minutes after 6 PM Eastern */
export const CLOSE: Record<string, [number, number?]> = {
  IN: [60], KY: [60], GA: [60], SC: [60], VT: [60], VA: [60], FL: [60, 120],
  NC: [90], OH: [90], WV: [90],
  AL: [120], CT: [120], DE: [120], DC: [120], IL: [120], ME: [120], MD: [120], MA: [120], MS: [120], MO: [120], NH: [120], NJ: [120], OK: [120], PA: [120], RI: [120], TN: [120], MI: [120, 180], TX: [120, 180], KS: [120, 180],
  AR: [150],
  AZ: [180], CO: [180], LA: [180], MN: [180], NE: [180], NM: [180], NY: [180], SD: [180, 240], WI: [180], WY: [180], ND: [180, 240], IA: [180],
  MT: [240], NV: [240], UT: [240], ID: [240, 300],
  CA: [300], OR: [300], WA: [300],
  HI: [360], AK: [360, 420],
  // Expanded places
  NL: [30], NS: [60], NB: [60], PE: [60], PR: [60], CU: [60], VE: [60], GL: [60], QC: [210], ON: [210], MB: [240], SK: [270], NT: [270], AB: [270], BC: [300],
  JP: [-420], KR: [-420], KP: [-420], PH: [-480], GU: [-540], AS: [300],
};
/** The closing times of a map that isn't the US's own (null: the table above has them). The world's
 *  polls close from east to west across the evening, the Americas at about their real hours; on a map
 *  without the US the clock is that map's own, and each time zone closes in half-hour waves. */
function closings(settings: Settings, homes: string[]): ((home: string) => number | undefined) | null {
  const region = regionOf(settings);
  if (region === "usa" || region === "legacy") return null;
  const lonOf = (id: string) => WORLD_BY_ID.get(id)?.ll[0];
  if (hasUS(region))
    return (id) => {
      const known = CLOSE[id]?.[0];
      if (known !== undefined && known >= 0) return undefined;
      const lon = lonOf(id) ?? FAR_EAST[id];
      if (lon === undefined) return undefined;
      return lon < -30 ? Math.max(90, 120 - (Math.round(lon / 15) + 5) * 60) : Math.round((((180 - lon) / 210) * 150) / 15) * 15;
    };
  const zones = homes.map((id) => Math.round((lonOf(id) ?? 0) / 15));
  // (the easternmost few don't count: Réunion would have all Europe wait)
  const east = [...zones].sort((a, b) => a - b)[Math.floor((zones.length - 1) * 0.92)] ?? 0;
  return (id) => 60 + clamp((east - Math.round((lonOf(id) ?? 0) / 15)) * 60, 0, 120) + 30 * (hash(`close:${id}`) % 4);
}
/** the Pacific places of the 3.5 Expanded map (their longitudes) */
const FAR_EAST: Record<string, number> = { JP: 138, KR: 128, KP: 127, PH: 122, GU: 145 };
/** states that count mail late (the early count leans right, then shifts left) */
const MAIL_LATE = new Set(["PA", "WI", "MI", "NY", "CA", "NV", "AZ", "UT", "OR", "WA", "AK", "MN", "ME", "MD", "NJ", "CO", "HI"]);
/** states still counting at the end of the night */
export const SLOW = new Set(["CA", "NV", "AZ", "UT", "OR", "WA", "AK", "NY", "MD"]);
export const REGION: Record<string, string> = {};
for (const [r, ids] of Object.entries({
  ne: "ME NH VT MA RI CT", ma: "NY NJ PA", enc: "OH IN IL MI WI", wnc: "MN IA MO ND SD NE KS", sa: "DE MD DC VA WV NC SC GA FL",
  esc: "KY TN AL MS", wsc: "AR LA OK TX", mtn: "MT ID WY CO NM AZ UT NV", pac: "WA OR CA AK HI",
})) for (const id of ids.split(" ")) REGION[id] = r;

export type Rule = "wta" | "pr" | "fixed";
export interface Contest {
  id: string;
  /** the state or place it belongs to */
  place: string;
  /** district number (0-based) for Maine's and Nebraska's district electors, else null */
  district: number | null;
  /** a statewide contest (shown on projection cards and in the popular vote) */
  major: boolean;
  ev: number;
  rule: Rule;
  /** polls close (most of the state) and all polls closed (no projection before) */
  close: number;
  callAfter: number;
  /** expected votes */
  turnout: number;
  /** the scenario's shares, and the night's final shares (fractions, summing to 1) */
  base: number[];
  final: number[];
  /** the two parties the count's shifts move votes between (left, right) */
  left: number;
  right: number;
  dur: number;
  pow: number;
  batches: number[];
  /** early-vote / mail shift: kind 0 = early first (left early), 1 = mail late (right early); size in points of margin */
  shiftKind: 0 | 1;
  shiftSize: number;
  noise: [number, number, number][];
  /** final electors by party */
  alloc: number[];
  /** final winner, -1 if tied */
  winner: number;
  /** when it is projected (minutes), null if never */
  callAt: number | null;
  /** a projection that was a mistake: on air from `at` until it is pulled back at `off` */
  wrong?: { at: number; off: number; winner: number; alloc: number[] };
  /** times the leader changed (after a tenth of the vote) */
  flips: number[];
  /** a count of real votes, as far as it has got (Weekly Elections): how much was in, and how it stood,
   *  from each minute. It takes the place of the batches and leans above. */
  track?: { t: number; r: number; shares: number[] }[];
}
export interface Night {
  seed: number;
  /** the polling miss this night was built with (margin points; negative toward the left-hand party, positive toward the right-hand one) */
  miss: number;
  /** the national part of this night's miss, in margin points toward the left-hand party of `pair` (negative: toward the right-hand one) */
  natMiss: number;
  parties: PartyDef[];
  contests: Contest[];
  total: number;
  majority: number;
  finalEV: number[];
  /** the party with a majority of electors at the end, -1 if none */
  winner: number;
  /** when the winner is projected */
  winAt: number | null;
  /** the contest whose projection crossed the line */
  winBy: string | null;
  /** the two leading parties nationally in the scenario (by votes), left then right */
  pair: [number, number];
  /** the map has no US on it: the clock is its own time, not Eastern */
  local: boolean;
  /** a party's primary (Weekly Elections): the electors counted are delegates */
  primary?: boolean;
}

/** mulberry32 */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r: () => number) => invNorm(clamp(r(), 1e-9, 1 - 1e-9));

/** Move d (fraction) of the vote from party R to party L, keeping every share at least a sliver. */
function transfer(s: number[], L: number, R: number, d: number): number[] {
  if (!d || L === R || L < 0 || R < 0) return s;
  const out = s.slice();
  const room = d > 0 ? Math.max(0, out[R] - 0.002) : Math.max(0, out[L] - 0.002);
  const x = Math.sign(d) * Math.min(Math.abs(d), room);
  out[L] += x;
  out[R] -= x;
  return out;
}
function normalise(s: number[]): number[] {
  const t = s.reduce((a, b) => a + b, 0);
  return t > 0 ? s.map((v) => v / t) : s;
}

/** Share of the contest's vote counted at minute t (0 before the polls close, 1 at the end). */
export function reported(c: Contest, t: number): number {
  if (t < c.close) return 0;
  if (c.track) {
    let r = 0;
    for (const x of c.track) if (x.t <= t) r = x.r;
    return r;
  }
  const x = (t - c.close) / c.dur;
  if (x >= 1) return 1;
  // the last batch in by now
  const b = c.batches;
  let lo = -1;
  let hi = b.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (b[mid] <= x) lo = mid;
    else hi = mid - 1;
  }
  if (lo < 0) return 0;
  return b[lo] >= 1 ? 1 : 1 - (1 - b[lo]) ** c.pow;
}

/** The counted vote's lean at reported share r, in points of margin toward the left party (0 at the end). */
export function offsetAt(c: Contest, r: number): number {
  const rest = 1 - r;
  if (rest <= 0) return 0;
  const shift = c.shiftKind === 0 ? c.shiftSize * rest * (1 - 1.8 * r) : -c.shiftSize * rest ** 1.3;
  let n = 0;
  for (const [a, k, ph] of c.noise) n += a * Math.sin(k * Math.PI * r * 1.3 + ph);
  return shift + n * rest;
}

/** Shares (fractions) of the vote counted so far at reported share r. */
export function sharesAt(c: Contest, r: number): number[] {
  if (c.track) {
    let s = c.final;
    for (const x of c.track) if (x.r <= r + 1e-9) s = x.shares;
    return s;
  }
  return transfer(c.final, c.left, c.right, offsetAt(c, r) / 200);
}

/** who would win a contest on these votes, and by how much at the end of the count */
function decide(s: number[], settings: Settings, v: Views | null): { winner: number; margin: number } {
  if (settings.ballot && v) return countRace(settings.ballot, s, v);
  return { winner: leader(s), margin: margin(s) };
}
function outcome(c: Contest, s: number[], P: number, settings: Settings, v: Views | null): number[] {
  if (c.rule === "fixed") return c.alloc;
  if (c.rule === "pr") return proportional(s.map((v) => v * 100), c.ev, settings.prFormula, settings.threshold);
  const out = new Array<number>(P).fill(0);
  const w = decide(s, settings, v).winner;
  if (w >= 0) out[w] = c.ev;
  return out;
}
/** index of the biggest share, -1 on a tie for first */
export function leader(s: number[]): number {
  let w = -1;
  let top = -1;
  let tie = false;
  s.forEach((v, j) => {
    if (v > top + 1e-12) {
      top = v;
      w = j;
      tie = false;
    } else if (Math.abs(v - top) <= 1e-12) tie = true;
  });
  return tie ? -1 : w;
}
/** first minus second, as a fraction */
export function margin(s: number[]): number {
  let a = 0;
  let b = 0;
  for (const v of s) {
    if (v > a) {
      b = a;
      a = v;
    } else if (v > b) b = v;
  }
  return a - b;
}
const same = (a: number[], b: number[]) => a.length === b.length && a.every((v, j) => v === b[j]);

export interface NightInput {
  run: RunResult;
  settings: Settings;
  entities: EntityDef[];
  seed: number;
  /** the polling miss, in points of margin between the two leading parties: negative toward the left-hand one, positive toward the right-hand one (0: the result is the scenario) */
  miss: number;
  /** under edited borders: the real state a place's people mostly come from (its poll times and region) */
  homeOf?: (id: string) => string;
  /** a close state may be called wrongly and pulled back (see the top of this file) */
  errors?: boolean;
}

/** how uneven the count is: batches, the mirage's size and the noise on the way (not the result) */
const LUMP = 0.35;

/** when the first polls close (0: some had closed before the night began) */
export const firstOf = (n: Night) => Math.max(0, n.contests.reduce((a, c) => Math.min(a, c.close), NIGHT_END));

export function buildNight({ run, settings, entities, seed, miss, homeOf, errors }: NightInput): Night {
  const P = run.parties.length;
  const signed = clamp(miss, -20, 20);
  // ranked ballots and the like: the count shows first choices, and a race is called for whoever wins on the rest too
  const views = settings.ballot ? viewsOf(run.parties) : null;
  const M = Math.abs(signed);
  const rand = LUMP;
  const byId = new Map(entities.map((e) => [e.id, e]));
  // the two leading parties nationally: the count's shifts and the final drift move votes between them
  const order = run.votes.map((v, j) => [v, j]).sort((a, b) => b[0] - a[0]);
  let A = order[0]?.[1] ?? 0;
  let B = order[1]?.[1] ?? A;
  if (run.parties[A].pos[0] > run.parties[B].pos[0]) [A, B] = [B, A];
  const nightR = rng(hash(`night:${seed}`));
  // the polling miss, in margin points (positive: toward the left-hand party A); the scatter around it is random
  const natErr = -signed;
  const lopsided = gauss(nightR) * 0.5 * M;
  const regErr: Record<string, number> = {};
  for (const r of ["ne", "ma", "enc", "wnc", "sa", "esc", "wsc", "mtn", "pac", "x"]) regErr[r] = gauss(nightR) * 0.45 * M;
  const vt = run.votes.reduce((a, b) => a + b, 0) || 1;
  const natLean = (run.votes[A] - run.votes[B]) / vt;

  const contests: Contest[] = [];
  const homes = new Map(run.entities.map((e) => [e.id, CLOSE[e.id] && !homeOf ? e.id : (homeOf?.(e.id) ?? e.id)]));
  const closeAt = closings(settings, [...homes.values()]);
  const tooMany = run.entities.reduce((a, e) => a + (e.districts?.length ?? 0), 0) > 1500;
  for (const e of run.entities) {
    const def = byId.get(e.id);
    if (!def || e.total <= 0) continue;
    const R = rng(hash(`night:${seed}:${e.id}`));
    // a new or redrawn state keeps the hours and region of the real state most of its people come from
    const home = homes.get(e.id)!;
    const own = closeAt?.(home);
    const [close, all] = own !== undefined ? [own] : (CLOSE[home] ?? CLOSE[e.id] ?? [120]);
    const callAfter = Math.max(close, all ?? close);
    const tf = e.turnout ?? 1;
    const turnout = tf <= 0 ? 0 : Math.max(1000, e.cast ?? def.pop * TURNOUT * tf);
    const st = normalise(e.shares.map((v) => v / 100));
    // how one-sided this state is compared with the country, in units of 20 points of margin
    const z = clamp(((st[A] ?? 0) - (st[B] ?? 0) - natLean) / 0.2, -2, 2);
    const stateErr = M ? natErr + lopsided * z + (regErr[REGION[home] ?? REGION[e.id] ?? "x"] ?? 0) + gauss(R) * 0.35 * M : 0;
    const drift = (base: number[], extra: number) => {
      if (!M) return base;
      let s = transfer(base, A, B, (stateErr + extra) / 200);
      // polls tend to miss the smaller parties too
      s = s.map((v, j) => (j === A || j === B ? v : v * Math.exp(gauss(R) * 0.04 * M)));
      return normalise(s);
    };
    const shape = (id: string) => {
      const r2 = rng(hash(`count:${seed}:${id}`));
      const slow = SLOW.has(home) || close < 0;
      const room = NIGHT_END - close;
      const size = def.pop > 9e6 ? 190 : def.pop > 3e6 ? 150 : 110;
      const dur = clamp(slow ? room : size * (1 + 0.25 * rand * gauss(r2)), 45, room);
      const pow = 1.7 + 0.8 * r2();
      const nb = Math.round(80 - 66 * rand);
      let batches: number[];
      if (!rand) batches = Array.from({ length: nb }, (_, i) => (i + 1) / nb);
      else {
        batches = Array.from({ length: nb - 1 }, () => 0.01 + 0.98 * r2()).sort((a, b) => a - b);
        batches.push(1);
      }
      const shiftKind: 0 | 1 = MAIL_LATE.has(e.id) ? 1 : 0;
      const shiftSize = (3 + 12 * rand) * (0.6 + 0.8 * r2());
      const sigma = 0.4 + 5 * rand;
      const noise: [number, number, number][] = [1, 2, 3].map((k) => [(gauss(r2) * sigma) / k, k, r2() * Math.PI * 2]);
      return { dur, pow, batches, shiftKind, shiftSize, noise };
    };
    const add = (id: string, district: number | null, ev: number, rule: Rule, base: number[], turn: number, extra: number, fixed?: number[]) => {
      const final = drift(base, extra);
      const c: Contest = {
        id, place: e.id, district, major: district === null, ev, rule, close, callAfter, turnout: turn, base, final,
        left: A, right: B, ...shape(id), alloc: [], winner: decide(final, settings, views).winner, callAt: null, flips: [],
      };
      c.alloc = rule === "fixed" ? fixed! : outcome(c, final, P, settings, views);
      contests.push(c);
    };
    const shares = normalise(e.shares.map((v) => v / 100));
    const ds = e.districts;
    if (settings.system === "pr") add(e.id, null, e.total, "pr", shares, turnout, 0);
    else if (ds && ds.length && def.kind !== "district") {
      if (tooMany) add(e.id, null, e.total, "fixed", shares, turnout, 0, e.seats.slice());
      else {
        add(e.id, null, 2, "wta", shares, turnout, 0);
        ds.forEach((d, k) => {
          const s = d.shares.length === P ? normalise(d.shares.slice()) : shares;
          add(`${e.id}-${k + 1}`, k, 1, "wta", s, turnout / ds.length, gauss(R) * 0.3 * M);
        });
      }
    } else add(e.id, null, e.total, "wta", shares, turnout, 0);
  }

  // projections and lead changes, minute by minute
  for (const c of contests) {
    const final = outcome(c, c.final, P, settings, views);
    let lastBad = -1;
    let prevLead = -2;
    for (let t = Math.max(0, c.close); t <= NIGHT_END; t++) {
      const r = reported(c, t);
      if (r <= 0) continue;
      const s = sharesAt(c, r);
      if (!same(outcome(c, s, P, settings, views), final)) lastBad = t;
      const l = leader(s);
      if (r >= 0.1 && c.major && prevLead >= 0 && l >= 0 && l !== prevLead) c.flips.push(t);
      if (l >= 0) prevLead = l;
    }
    if (c.rule === "wta" && c.winner < 0) continue; // an exact tie is never projected
    const start = Math.max(c.callAfter, lastBad + 1, 0);
    if (c.rule === "wta" && decide(c.final, settings, views).margin >= SAFE_MARGIN && lastBad < c.callAfter) {
      c.callAt = c.callAfter;
      continue;
    }
    for (let t = start; t <= NIGHT_END; t++) {
      const r = reported(c, t);
      if (r <= 0) continue;
      if (r >= 1) {
        c.callAt = t;
        break;
      }
      if (c.rule === "fixed" ? r >= 0.95 : c.rule === "pr" ? r >= 0.65 : decide(sharesAt(c, r), settings, views).margin * r > CATCH_UP * (1 - r)) {
        c.callAt = t;
        break;
      }
    }
  }

  const finalEV = new Array<number>(P).fill(0);
  for (const c of contests) c.alloc.forEach((v, j) => (finalEV[j] += v));
  const total = finalEV.reduce((a, b) => a + b, 0);
  const majority = Math.floor(total / 2) + 1;
  let winner = -1;
  finalEV.forEach((v, j) => (v >= majority ? (winner = j) : 0));
  let winAt: number | null = null;
  let winBy: string | null = null;
  if (winner >= 0) {
    const calls = contests.filter((c) => c.callAt !== null).sort((a, b) => a.callAt! - b.callAt! || b.ev - a.ev);
    let n = 0;
    for (const c of calls) {
      n += c.alloc[winner];
      if (n >= majority) {
        winAt = c.callAt;
        winBy = c.id;
        break;
      }
    }
  }
  if (errors) miscall();
  /** At most one a night, in a state decided by under three points: whoever is clearly ahead part way through,
   *  and will lose, is projected, and taken back well before the real call. Never enough to hand them the night. */
  function miscall() {
    const r2 = rng(hash(`miscall:${seed}`));
    // a rare thing: about one night in ten, or one in five when the polls have missed
    if (r2() >= 0.2) return;
    const close = contests.filter((c) => c.major && c.rule === "wta" && c.winner >= 0 && c.callAt !== null && margin(c.final) < 0.03);
    for (const c of close.sort((a, b) => b.ev - a.ev || a.id.localeCompare(b.id))) {
      for (let t = Math.max(1, c.callAfter + 4); t < c.callAt! - 40; t++) {
        const r = reported(c, t);
        if (r < 0.2 || r > 0.85) continue;
        const s = sharesAt(c, r);
        const { winner: w, margin: m } = decide(s, settings, views);
        if (w < 0 || w === c.winner || m < 0.012) continue;
        const off = t + 14 + Math.floor(r2() * 16);
        const alloc = outcome(c, s, P, settings, views);
        const had = contests.reduce((a, k) => a + (k !== c && k.callAt !== null && k.callAt < off ? (k.alloc[w] ?? 0) : 0), 0);
        if (had + alloc[w] >= majority) break;
        c.wrong = { at: t, off, winner: w, alloc };
        return;
      }
    }
  }
  return { seed, miss: signed, natMiss: natErr, parties: run.parties, contests, total, majority, finalEV, winner, winAt, winBy, pair: [A, B], local: !!closeAt && !hasUS(regionOf(settings)) };
}

export type Status = "open" | "early" | "close" | "called";
export interface ContestNow {
  c: Contest;
  r: number;
  shares: number[];
  votes: number;
  lead: number;
  margin: number;
  status: Status;
}
export interface NightNow {
  t: number;
  contests: ContestNow[];
  /** projected electors by party */
  ev: number[];
  /** counted votes by party, statewide contests only */
  popular: number[];
  counted: number;
  /** share of all expected votes counted */
  share: number;
  /** a winner has been projected */
  won: boolean;
}

/** Everything on screen at minute t. */
export function nightAt(n: Night, t: number): NightNow {
  const P = n.parties.length;
  const ev = new Array<number>(P).fill(0);
  const popular = new Array<number>(P).fill(0);
  let counted = 0;
  let expected = 0;
  const contests = n.contests.map((c) => {
    const r = reported(c, t);
    const shares = r > 0 ? sharesAt(c, r) : c.base.map(() => 0);
    const votes = r * c.turnout;
    // while a mistaken projection stands, the contest reads as that call everywhere it is drawn
    const shown = c.wrong && t >= c.wrong.at && t < c.wrong.off ? { ...c, winner: c.wrong.winner, alloc: c.wrong.alloc, callAt: c.wrong.at } : c;
    const called = shown.callAt !== null && t >= shown.callAt;
    if (called) shown.alloc.forEach((v, j) => (ev[j] += v));
    if (c.major) {
      shares.forEach((v, j) => (popular[j] += v * votes));
      counted += votes;
      expected += c.turnout;
    }
    const m = r > 0 ? margin(shares) : 0;
    const status: Status = called ? "called" : t < c.close ? "open" : r >= 0.25 && m < 0.03 ? "close" : "early";
    return { c: shown, r, shares, votes, lead: r > 0 ? leader(shares) : -1, margin: m, status };
  });
  return { t, contests, ev, popular, counted, share: expected ? counted / expected : 0, won: n.winAt !== null && t >= n.winAt };
}
