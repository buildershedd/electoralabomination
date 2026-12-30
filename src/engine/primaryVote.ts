// How a primary's voters choose: each state's electorate is the party's own voters (and independents, where the state lets
// them in), split into the same voter groups as a general election; each group chooses by the candidates' issue stances,
// plus what the real exit polls showed, plus a constant per candidate that opens each state on its real result.
import { primaryField, type PrimaryCandidate } from "../data/primaries.ts";
import { PRIMARY_RESULTS } from "../data/primaryResults.ts";
import { PRIMARY_EXITS, access } from "../data/primaryExits.ts";
import { PRIMARY_FIT } from "../data/primaryFit.ts";
import { US_RESULTS } from "../data/usResults.ts";
import { CATEGORIES, DIMENSIONS, ISSUES, NCAT } from "../data/issues.ts";
import { stateComposition } from "../data/demography.ts";
import { eraParties, slateKey, templateSettings } from "../data/eras.ts";
import { ENTITIES } from "../data/base.ts";
import { DEFAULT_SETTINGS } from "./defaults.ts";
import { affinityMatrix, appeal, candidateAffinity, exitPoll, groupTurnoutOf, issueWeight, type ExitRow } from "./issues.ts";
import { ticketLift } from "./candidates.ts";
import type { PartyDef, Settings, Vec3 } from "./types.ts";
import type { DimensionId } from "../data/issues.ts";

/** how strongly issue appeal separates candidates of one party, in log-odds per unit */
const APPEAL = 1.5;
/** how sharply a dropped candidate's voters go to the nearest one */
const NEAR = 0.12;
/** what a state's home crowd is worth to a candidate who wasn't in the real race from there (logit) */
const HOME = 0.55;
const NDIM = DIMENSIONS.length;
const NOBODY = -30;

const dist = (a: number[], b: number[]) => a.reduce((t, v, k) => t + (v - b[k]) ** 2, 0);
export const sideOf = (s: Settings): "D" | "R" => primaryField(s.primary?.field)?.party ?? (s.primary?.field === "customR" ? "R" : "D");
export const yearOf = (s: Settings) => primaryField(s.primary?.field)?.year ?? 2024;
const decadeOfYear = (year: number) => (year < 2010 ? "2000" : year < 2020 ? "2010" : "2020");
const slateOf = (year: number) => (year === 2024 ? "2024" : slateKey(decadeOfYear(year), year));

export const candidateParty = (c: PrimaryCandidate): PartyDef => ({ id: c.id, name: c.name, short: c.others ? "Others" : c.name.split(" ").pop()!, plural: c.name, color: c.color, pos: [...c.pos] as Vec3, imp: [2, 2, 2], ...(c.others ? { lump: true } : {}) });

// ── who is in the room ──
export interface Electorate {
  /** the party's own voters, by group (each split adds up to 1) */
  party: Float64Array;
  /** independents: as the whole state is made up */
  independents: Float64Array;
  /** independents' part of those voting, 0–1 */
  share: number;
}
const partyShares = new Map<string, Float64Array>();
/** how much of each voter group belongs to the party, from how it voted that November */
function leanOf(side: "D" | "R", state: string, year: number): Float64Array {
  const key = `${side}|${state}|${year}`;
  let out = partyShares.get(key);
  if (out) return out;
  const general = (templateSettings(year)?.parties ?? (year === 2024 ? DEFAULT_SETTINGS.parties : eraParties(decadeOfYear(year), year))) as PartyDef[];
  const real = US_RESULTS[String(year)]?.[state];
  const r2024 = ENTITIES.find((e) => e.id === state)?.r2024;
  const shares = general.map((p) => real?.[p.id] ?? (r2024 && p.id === "D" ? r2024[0] : r2024 && p.id === "R" ? r2024[1] : 0));
  const comp = stateComposition(state, decadeOfYear(year));
  out = new Float64Array(NCAT).fill(1);
  if (comp && shares.some((v) => v > 0)) {
    const poll = exitPoll(comp, shares, { parties: general }, slateOf(year));
    const j = general.findIndex((p) => p.id === side);
    for (const d of DIMENSIONS) for (const row of poll[d]) out[CATEGORIES.findIndex(([c]) => c === row.cat)] = Math.max(0.02, row.shares[j] / 100);
  }
  partyShares.set(key, out);
  return out;
}
/** each split of a makeup made to add up to 1 */
function whole(v: Float64Array): Float64Array {
  for (const d of DIMENSIONS) {
    let t = 0;
    CATEGORIES.forEach(([, dim], c) => dim === d && (t += v[c]));
    if (t > 0) CATEGORIES.forEach(([, dim], c) => dim === d && (v[c] /= t));
  }
  return v;
}
export function electorate(s: Settings, state: string, comp?: ArrayLike<number> | null): Electorate {
  const year = yearOf(s);
  const side = sideOf(s);
  const all = whole(Float64Array.from(comp ?? stateComposition(state, decadeOfYear(year)) ?? new Float64Array(NCAT).fill(1)));
  const lean = leanOf(side, state, year);
  const party = whole(Float64Array.from(all, (v, c) => v * lean[c]));
  const field = PRIMARY_EXITS[s.primary!.field];
  const who = access(side, state);
  return { party, independents: all, share: who === "closed" ? 0 : (field?.share ?? 0.25) * (who === "semi" ? 0.8 : 1) };
}

// ── how they choose ──
/** each group's vote: [group * candidates + candidate], fractions */
function choose(alpha: ArrayLike<number>, u: Float64Array, P: number): Float64Array {
  const out = new Float64Array(NCAT * P);
  const e = new Float64Array(P);
  for (let c = 0; c < NCAT; c++) {
    let max = -Infinity;
    for (let j = 0; j < P; j++) max = Math.max(max, (e[j] = alpha[j] + u[c * P + j]));
    let t = 0;
    for (let j = 0; j < P; j++) t += e[j] = Math.exp(e[j] - max);
    for (let j = 0; j < P; j++) out[c * P + j] = e[j] / t;
  }
  return out;
}
interface Room {
  el: Electorate;
  /** the party's voters' and the independents' choices */
  party: Float64Array;
  independents: Float64Array;
}
/** the room's vote (fractions), with each group's turnout at `m` */
function mix(room: Room, P: number, m?: (c: number) => number): number[] {
  const { el } = room;
  const out = new Array<number>(P).fill(0);
  const one = (comp: Float64Array, v: Float64Array, weight: number) => {
    if (weight <= 0) return;
    for (let c = 0; c < NCAT; c++) {
      const w = (comp[c] * weight * (m ? m(c) : 1)) / NDIM;
      for (let j = 0; j < P; j++) out[j] += w * v[c * P + j];
    }
  };
  one(el.party, room.party, 1 - el.share);
  one(el.independents, room.independents, el.share);
  const t = out.reduce((a, b) => a + b, 0) || 1;
  return out.map((v) => v / t);
}

const offsets = (field: string, ids: string[]) => {
  const fit = PRIMARY_FIT[field];
  const u = new Float64Array(NCAT * ids.length);
  CATEGORIES.forEach(([cat], c) => ids.forEach((id, j) => (u[c * ids.length + j] = fit?.groups[cat]?.[id] ?? 0)));
  return u;
};
/** the candidates' appeal to each group, plus what the exit polls add, plus who they are */
function utility(field: string, parties: PartyDef[], slate: string, weights: number[]): Float64Array {
  const u = appeal(parties, slate, weights, true);
  const off = offsets(field, parties.map((p) => p.id));
  const aff = affinityMatrix(parties);
  return Float64Array.from(u, (v, k) => APPEAL * v + off[k] + (aff ? aff[k] : 0));
}

const constants = new Map<string, number[]>();
/** each real candidate's constant in a state, so the race as it was run gives the real result there */
export function stateConstants(field: string, state: string, target: number[], offsetsOf = offsets, key = `${field}|${state}`): number[] {
  const hit = constants.get(key);
  if (hit) return hit;
  const f = primaryField(field)!;
  const s = { primary: { field, rules: "real" } } as Settings;
  const parties = f.candidates.map(candidateParty);
  const P = parties.length;
  const el = electorate(s, state);
  const off = offsetsOf(field, parties.map((p) => p.id));
  const u = Float64Array.from(appeal(parties, slateOf(f.year), ISSUES.map(() => 1), true), (v, k) => APPEAL * v + off[k]);
  const fit = PRIMARY_FIT[field];
  const ind = Float64Array.from(u, (v, k) => v + (fit?.independents?.[parties[k % P].id] ?? 0));
  const want = target.map((v) => v / (target.reduce((a, b) => a + b, 0) || 1));
  const alpha = want.map((v) => (v > 0 ? Math.log(v) : NOBODY));
  for (let it = 0; it < 60; it++) {
    const got = mix({ el, party: choose(alpha, u, P), independents: choose(alpha, ind, P) }, P);
    let off = 0;
    for (let j = 0; j < P; j++) {
      if (want[j] <= 0) continue;
      alpha[j] += Math.log(want[j] / Math.max(got[j], 1e-12));
      off = Math.max(off, Math.abs(got[j] - want[j]));
    }
    if (off < 1e-7) break;
  }
  constants.set(key, alpha);
  return alpha;
}

/** (the fit changes the offsets the constants were worked out with) */
export const forgetConstants = () => constants.clear();
/** the room and how its independents, as a whole, voted (for the fit) */
export function primaryElectorate(s: Settings, state: string) {
  const { room: r, all, P } = room(s, state);
  const only = mix({ ...r, el: { ...r.el, share: 1 } }, P);
  return { el: r.el, independents: aligned(s.parties, all, only).map((v) => v / 100) };
}

/** the field's real shares in a state; where nobody voted, its states' average */
export function realShares(field: string, state: string): number[] {
  const f = primaryField(field)!;
  const all = PRIMARY_RESULTS[f.id];
  const own = all[state]?.sh;
  if (own) return own;
  const known = Object.values(all).filter((x) => x.sh);
  const total = known.reduce((a, x) => a + (x.v || x.d), 0);
  return f.candidates.map((_, j) => known.reduce((a, x) => a + x.sh![j] * (x.v || x.d), 0) / total);
}

/** Everyone who has been in the race (the real field, and those added), with the room's choice among all of them. */
function room(s: Settings, state: string, comp?: ArrayLike<number> | null) {
  const f = primaryField(s.primary?.field);
  const real = f?.candidates.map(candidateParty) ?? [];
  const now = new Map(s.parties.map((p) => [p.id, p]));
  const all = [...real.map((p) => now.get(p.id) ?? p), ...s.parties.filter((p) => !real.some((r) => r.id === p.id))];
  const P = all.length;
  const slate = slateOf(yearOf(s));
  const weights = ISSUES.map((iss) => (s.advanced ? issueWeight(s, iss) : 1));
  // who the candidates are, as far as the tickets now say
  const dressed = all.map((p) => {
    const c = s.tickets[p.id]?.pres;
    const aff = c ? candidateAffinity({ race: c.race, sex: c.sex }) : {};
    return { ...p, ...(c && (c.race || c.sex) ? { affinity: aff } : {}), ...(s.advanced ? {} : { stances: undefined }) };
  });
  const base = f ? stateConstants(f.id, state, realShares(f.id, state)) : [];
  const fielded = base.filter((v, j) => v > NOBODY && !real[j].lump);
  const fresh = fielded.length ? fielded.reduce((a, b) => a + b, 0) / fielded.length : 0;
  const alpha = dressed.map((p, j) => {
    const t = s.tickets[p.id]?.pres;
    const was = f?.candidates.find((c) => c.id === p.id);
    let a = j < real.length ? base[j] : fresh;
    if (t) a += ticketLift(t, null, 0).pull;
    if (t?.home === state && t.home !== was?.home) a += HOME;
    return a;
  });
  const u = utility(f?.id ?? s.primary!.field, dressed, slate, weights);
  const fit = f ? PRIMARY_FIT[f.id] : undefined;
  const ind = Float64Array.from(u, (v, k) => v + (fit?.independents?.[all[k % P].id] ?? 0));
  const r: Room = { el: electorate(s, state, comp), party: choose(alpha, u, P), independents: choose(alpha, ind, P) };
  // those not running: their voters in each group go to the others, mostly to the nearest
  const out = new Set(all.map((p, j) => (now.has(p.id) && !s.removed.includes(p.id) ? -1 : j)).filter((j) => j >= 0));
  if (out.size)
    for (const v of [r.party, r.independents])
      for (let c = 0; c < NCAT; c++)
        for (const gone of out) {
          const freed = v[c * P + gone];
          if (!freed) continue;
          v[c * P + gone] = 0;
          const to = all.map((p, j) => (out.has(j) ? 0 : Math.max(v[c * P + j], 0.005) * Math.exp(-NEAR * 2.5 * dist(p.pos, all[gone].pos))));
          const sum = to.reduce((a, b) => a + b, 0);
          if (sum > 0) for (let j = 0; j < P; j++) v[c * P + j] += (freed * to[j]) / sum;
        }
  return { room: r, all, P };
}

/** as percents aligned with `parties`, from fractions aligned with `all` */
const aligned = (parties: PartyDef[], all: PartyDef[], v: ArrayLike<number>, at = 0) => parties.map((p) => {
  const j = all.findIndex((q) => q.id === p.id);
  return j < 0 ? 0 : v[at + j] * 100;
});

/**
 * Each candidate's share (%) in a state (or in an area of it made up as `comp`), aligned with s.parties, and the
 * ballots cast against the usual turnout.
 */
export function primaryVote(s: Settings, state: string, comp?: ArrayLike<number> | null): { shares: number[]; factor: number } {
  const { room: r, all, P } = room(s, state, comp);
  let v = mix(r, P);
  let factor = 1;
  // Advanced mode: voters a group adds (or loses) vote as that group does
  if (s.advanced && s.groupTurnout) {
    const base = v;
    const out = base.slice();
    const everyone = new Set<number>();
    for (const d of DIMENSIONS) {
      const cats = CATEGORIES.map(([cat, dim], c) => ({ cat, dim, c })).filter((x) => x.dim === d);
      const weight = (c: number) => r.el.party[c] * (1 - r.el.share) + r.el.independents[c] * r.el.share;
      const rows = cats.map((x) => ({ c: x.c, w: weight(x.c), m: groupTurnoutOf(s, x.cat) })).filter((x) => x.w > 0);
      if (!rows.length) continue;
      if (rows.every((x) => x.m === rows[0].m)) {
        everyone.add(rows[0].m);
        continue;
      }
      const tot = rows.reduce((a, x) => a + x.w, 0);
      const more = rows.reduce((a, x) => a + x.w * x.m, 0) / tot;
      factor *= more;
      for (let j = 0; j < P; j++) {
        let moved = 0;
        let was = 0;
        for (const x of rows) {
          // a group's choice, the party's voters and the independents in it together
          const g = (r.party[x.c * P + j] * r.el.party[x.c] * (1 - r.el.share) + r.independents[x.c * P + j] * r.el.independents[x.c] * r.el.share) / x.w;
          was += (x.w / tot) * g;
          moved += ((x.w * x.m) / tot) * g;
        }
        if (was > 0) out[j] *= moved / more / was;
      }
    }
    for (const m of everyone) factor *= m;
    const t = out.reduce((a, b) => a + b, 0);
    v = t > 0 && factor > 0 ? out.map((x) => x / t) : base.map(() => 0);
  }
  const shares = aligned(s.parties, all, v);
  // a uniform swing, in points; then each candidate's own supporters' turnout
  s.parties.forEach((p, j) => {
    if (!s.removed.includes(p.id) && s.tweaks[p.id]) shares[j] = Math.max(0, shares[j] + s.tweaks[p.id]);
  });
  if (s.advanced && s.baseTurnout) {
    const t = shares.map((x, j) => x * groupTurnoutOf({ groupTurnout: s.baseTurnout, advanced: true }, s.parties[j].id));
    const sum = t.reduce((a, b) => a + b, 0);
    const was = shares.reduce((a, b) => a + b, 0);
    if (was > 0) factor *= sum / was;
    shares.splice(0, shares.length, ...t);
  }
  const sum = shares.reduce((a, b) => a + b, 0);
  return { shares: sum > 0 ? shares.map((x) => (x / sum) * 100) : shares, factor };
}

/** The exit poll of a state's primary: how each group voted, and its part of the electorate. */
export function primaryPoll(s: Settings, state: string): Record<DimensionId, ExitRow[]> {
  const { room: r, all, P } = room(s, state);
  const out = {} as Record<DimensionId, ExitRow[]>;
  for (const d of DIMENSIONS) {
    const rows: ExitRow[] = [];
    let tot = 0;
    CATEGORIES.forEach(([cat, dim], c) => {
      if (dim !== d) return;
      const a = r.el.party[c] * (1 - r.el.share);
      const b = r.el.independents[c] * r.el.share;
      const m = s.advanced ? groupTurnoutOf(s, cat) : 1;
      const g = new Array<number>(P);
      for (let j = 0; j < P; j++) g[j] = a + b > 0 ? (r.party[c * P + j] * a + r.independents[c * P + j] * b) / (a + b) : 0;
      rows.push({ cat, weight: (a + b) * m, shares: aligned(s.parties, all, g) });
      tot += (a + b) * m;
    });
    for (const x of rows) x.weight /= tot || 1;
    out[d] = rows;
  }
  return out;
}
