// Advanced mode's issue model. Each voter group (data/issues.ts) has a preferred stance and an
// importance for each issue; a party's appeal to a group falls with the squared distance between
// its stances and the group's preferences, weighted by how much the issue matters in the era (and
// by the user's own weights). In Advanced mode this REPLACES the three ideology axes: each place
// votes as a mix of its voter groups, each group choosing by issue appeal plus the place's party
// constants (fitted so the era's default parties, at their default stances, reproduce the place's
// result). The axes then only matter as the starting point for a stance nobody has set.
import { hasUS, regionOf } from "../data/regions.ts";
import type { PartyDef, Settings } from "./types.ts";
import { CATEGORIES, DIMENSIONS, EXIT_CAL, ISSUES, NCAT, bandOf, eraIssues, stanceFromAxes, type CategoryId, type DimensionId, type IssueId } from "../data/issues.ts";

/** logit points per unit of appeal: how strongly an issue change moves the vote */
export const ISSUE_PULL = 0.4;
const NDIM = DIMENSIONS.length;
/** how far apart groups vote in the exit polls: the spread of the lead between the top two parties, in logit points */
const EXIT_GAP = 0.85;
const I = ISSUES.length;

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** a party's default stance on an issue: its era's real stance where given, else from its axes */
export const defaultStance = (p: PartyDef, iss: IssueId) => {
  const b = p.issueBase?.[iss];
  return num(b) ? b : stanceFromAxes(p.pos, iss);
};
/** a party's stance on every issue: set by hand, or its default */
export function stancesOf(p: PartyDef): number[] {
  return ISSUES.map((iss) => {
    const v = p.stances?.[iss];
    return num(v) ? Math.max(-3, Math.min(3, v)) : defaultStance(p, iss);
  });
}
/** the user's weight for an issue (1 = as much as it mattered that year) */
export const issueWeight = (s: Pick<Settings, "issueWeight">, iss: IssueId) => {
  const v = s.issueWeight?.[iss];
  return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(3, v)) : 1;
};

/** the splits of the vote that count on a scenario's map: race and religion are American tables, for maps with the United States on them */
export const dimensionsOn = (s: Pick<Settings, "region" | "expanded">): readonly DimensionId[] => (hasUS(regionOf(s)) ? DIMENSIONS : DIMENSIONS.filter((d) => d !== "race" && d !== "religion"));

/** a turnout multiplier on 0…2, in tenths (1 = the usual turnout) */
export const turnoutMul = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(2, Math.round(v * 10) / 10)) : 1);

const CAT_SET = new Set<string>(CATEGORIES.map(([c]) => c));

/** how many of one party's own voters turn out; ignored outside Advanced mode */
export const baseTurnoutOf = (s: Pick<Settings, "baseTurnout" | "advanced">, id: string) => (s.advanced ? turnoutMul(s.baseTurnout?.[id]) : 1);
/** how many of one voter group turn out; ignored outside Advanced mode */
export const groupTurnoutOf = (s: Pick<Settings, "groupTurnout" | "advanced">, cat: string) => (s.advanced ? turnoutMul(s.groupTurnout?.[cat]) : 1);

export const baseTurnoutTouched = (s: Pick<Settings, "baseTurnout" | "advanced">) =>
  !!s.advanced && !!s.baseTurnout && Object.values(s.baseTurnout).some((v) => turnoutMul(v) !== 1);
export const groupTurnoutTouched = (s: Pick<Settings, "groupTurnout" | "advanced">) =>
  !!s.advanced && !!s.groupTurnout && Object.entries(s.groupTurnout).some(([k, v]) => CAT_SET.has(k) && turnoutMul(v) !== 1);

/**
 * Reweight a place's makeup by group turnout, inside each dimension, so a group that turns out
 * more is a larger share of that split. The ballot factor is the average of those dimensions
 * (1 when nothing moves). A dimension nobody from turns out keeps its shape and counts as 0.
 */
export function reweightComp(comp: ArrayLike<number>, s: Pick<Settings, "groupTurnout" | "advanced">): { comp: ArrayLike<number>; factor: number } {
  if (!groupTurnoutTouched(s)) return { comp, factor: 1 };
  const out = new Float64Array(comp.length);
  let acc = 0;
  let n = 0;
  let moved = false;
  for (const dim of DIMENSIONS) {
    let sum = 0;
    let wsum = 0;
    const idx: number[] = [];
    for (let c = 0; c < NCAT; c++) {
      if (CATEGORIES[c][1] !== dim) continue;
      idx.push(c);
      const share = comp[c] || 0;
      sum += share;
      wsum += share * groupTurnoutOf(s, CATEGORIES[c][0]);
    }
    if (sum < 1e-12 || wsum < 1e-12) {
      for (const c of idx) out[c] = comp[c] || 0;
      if (sum >= 1e-12) n++;
      continue;
    }
    acc += wsum / sum;
    n++;
    for (const c of idx) {
      const next = ((comp[c] || 0) * groupTurnoutOf(s, CATEGORIES[c][0]) * sum) / wsum;
      if (Math.abs(next - (comp[c] || 0)) > 1e-12) moved = true;
      out[c] = next;
    }
  }
  return { comp: moved ? out : comp, factor: n ? acc / n : 1 };
}

/**
 * Group turnout. Voters a group adds (or loses) vote the way that group votes in this place (the exit
 * poll's figures), so 50% more of a group that splits 86–12 moves the result by exactly that many
 * such voters. `factor` is the ballots cast against the usual turnout. Splits of the electorate
 * (age, race…) compound; the same change made to everyone in several splits counts once.
 */
export function applyGroupTurnout(shares: number[], comp: ArrayLike<number>, s: Pick<Settings, "parties" | "issueWeight" | "groupTurnout" | "advanced" | "region" | "expanded">, slate: string): { shares: number[]; factor: number } {
  if (!groupTurnoutTouched(s)) return { shares, factor: 1 };
  const total = shares.reduce((a, b) => a + b, 0);
  if (total <= 1e-12) return { shares, factor: 1 };
  const base = shares.map((v) => (v / total) * 100);
  const poll = exitPoll(comp, base, { ...s, groupTurnout: undefined }, slate);
  const out = base.slice();
  let factor = 1;
  const everyone = new Set<number>();
  for (const dim of dimensionsOn(s)) {
    const rows = poll[dim].map((r) => ({ r, m: groupTurnoutOf(s, r.cat) })).filter((x) => x.r.weight > 0);
    if (!rows.length) continue;
    const k = rows.reduce((a, x) => a + (x.m - 1) * x.r.weight, 0);
    if (rows.every((x) => x.m === rows[0].m)) {
      everyone.add(rows[0].m);
      continue;
    }
    factor *= 1 + k;
    for (let j = 0; j < out.length; j++) {
      if (base[j] <= 0) continue;
      const added = rows.reduce((a, x) => a + (x.m - 1) * x.r.weight * x.r.shares[j], 0);
      out[j] *= Math.max(0, base[j] + added) / (base[j] * Math.max(1e-9, 1 + k));
    }
  }
  for (const m of everyone) factor *= m;
  const sum = out.reduce((a, b) => a + b, 0);
  if (factor <= 1e-9 || sum <= 1e-12) return { shares: shares.map(() => 0), factor: 0 };
  return { shares: out.map((v) => (v / sum) * total), factor };
}

/**
 * Apply each party's own turnout to shares that already include swing. The percents still add up
 * to the same total; the factor is how many ballots that is against the usual turnout. Every
 * party at the same multiplier leaves the shares untouched.
 */
export function applyBaseTurnout(shares: number[], parties: { id: string; zeal?: number }[], s: Pick<Settings, "baseTurnout" | "advanced">): { shares: number[]; factor: number } {
  const zeal = parties.some((p) => (p.zeal ?? 1) !== 1);
  if (!baseTurnoutTouched(s) && !zeal) return { shares, factor: 1 };
  const ts = parties.map((p) => baseTurnoutOf(s, p.id) * (p.zeal ?? 1));
  const w = shares.map((sh, j) => sh * (ts[j] ?? 1));
  const num = w.reduce((a, b) => a + b, 0);
  const den = shares.reduce((a, b) => a + b, 0);
  if (den <= 1e-12) return { shares, factor: 1 };
  if (num <= 1e-12) return { shares: shares.map(() => 0), factor: 0 };
  const factor = num / den;
  if (ts.every((t) => t === ts[0])) return { shares, factor };
  return { shares: w.map((v) => (v / num) * den), factor };
}

/** appeal of each party to each category: [category * P + party] */
export function appeal(parties: PartyDef[], slate: string, weights: number[], useStances: boolean): Float64Array {
  const era = eraIssues(slate);
  const P = parties.length;
  const out = new Float64Array(NCAT * P);
  const st = parties.map((p) => (useStances ? stancesOf(p) : ISSUES.map((iss) => defaultStance(p, iss))));
  for (let c = 0; c < NCAT; c++)
    for (let j = 0; j < P; j++) {
      let u = 0;
      for (let i = 0; i < I; i++) {
        const d = st[j][i] - era.pref[c * I + i];
        u -= era.salience[ISSUES[i]] * weights[i] * era.imp[c * I + i] * d * d;
      }
      out[c * P + j] = u / 9;
    }
  return out;
}

let memo: { parties: PartyDef[]; w: string; slate: string; d: Float64Array } | null = null;
/** the change in appeal from the default, per category and party, times ISSUE_PULL */
export function categoryDeltas(s: Pick<Settings, "parties" | "issueWeight">, slate: string): Float64Array {
  const w = ISSUES.map((iss) => issueWeight(s, iss));
  const wk = w.join(",");
  if (memo && memo.parties === s.parties && memo.w === wk && memo.slate === slate) return memo.d;
  const cur = appeal(s.parties, slate, w, true);
  const def = appeal(s.parties, slate, ISSUES.map(() => 1), false);
  const d = new Float64Array(cur.length);
  for (let k = 0; k < d.length; k++) d[k] = ISSUE_PULL * (cur[k] - def[k]);
  memo = { parties: s.parties, w: wk, slate, d };
  return d;
}

/** a place's shift per party (logit), from its makeup: each dimension is a full split of the vote */
export function placeShift(comp: ArrayLike<number>, deltas: Float64Array, P: number): Float64Array {
  const out = new Float64Array(P);
  for (let c = 0; c < NCAT; c++) {
    const w = comp[c] / NDIM;
    if (!w) continue;
    for (let j = 0; j < P; j++) out[j] += w * deltas[c * P + j];
  }
  return out;
}

/**
 * Share of the vote for each party in a place of makeup `comp`: every voter group picks by its own
 * utility (party constant + scale x appeal), and the groups are added up by their share of the vote
 * (each of the five dimensions is a full split, so each counts a fifth).
 */
export function groupShares(comp: ArrayLike<number>, alpha: ArrayLike<number>, u: Float64Array, scale: number, aff?: Float64Array | null): number[] {
  const P = alpha.length;
  const out = new Array(P).fill(0);
  const e = new Float64Array(P);
  for (let c = 0; c < NCAT; c++) {
    const w = comp[c] / NDIM;
    if (!w) continue;
    let max = -Infinity;
    for (let j = 0; j < P; j++) {
      e[j] = alpha[j] + scale * u[c * P + j] + (aff ? aff[c * P + j] : 0);
      if (e[j] > max) max = e[j];
    }
    let t = 0;
    for (let j = 0; j < P; j++) t += e[j] = Math.exp(e[j] - max);
    for (let j = 0; j < P; j++) out[j] += (w * e[j]) / t;
  }
  const tot = out.reduce((a, b) => a + b, 0) || 1;
  return out.map((v) => v / tot);
}

/** distance between two parties on the issues (Advanced mode's stand-in for distance on the axes) */
export function stanceDistance(a: PartyDef, b: PartyDef): number {
  const x = stancesOf(a);
  const y = stancesOf(b);
  return x.reduce((acc, v, i) => acc + (v - y[i]) ** 2, 0) / 3;
}

/**
 * Per-category change in utility for the scenario's parties against the era's default parties at
 * their default stances (a party that isn't one of those counts from its own stances), times the
 * era's scale. Used to move districts and counties by their own makeup against their state's.
 */
export function advancedDeltas(s: Pick<Settings, "parties" | "issueWeight">, builtins: PartyDef[], slate: string, scale: number): Float64Array {
  const w = ISSUES.map((iss) => issueWeight(s, iss));
  const cur = appeal(s.parties, slate, w, true);
  const ref = s.parties.map((p) => builtins.find((b) => b.id === p.id) ?? p);
  const def = appeal(ref, slate, ISSUES.map(() => 1), false);
  const P = s.parties.length;
  const d = new Float64Array(cur.length);
  const aff = affinityMatrix(s.parties);
  for (let c = 0; c < NCAT; c++)
    for (let j = 0; j < P; j++) {
      const k = c * P + j;
      if (aff) d[k] += aff[k];
      // a new party has no default to move from: its geography comes from its own appeal against the average party
      d[k] += scale * (ref[j] === s.parties[j] && !builtins.includes(ref[j]) ? cur[k] : cur[k] - def[k]);
    }
  return d;
}

/**
 * Who a candidate is: a candidate from outside the usual mould (white, middle-aged, a man) pulls
 * their own group toward the ticket and costs a little with the usual group. Logit points within
 * that dimension's split of the vote (each dimension counts a fifth, hence the size).
 */
export const IDENTITY = {
  race: { ref: "white", in: 1.5, out: 0.3 },
  age: { ref: "middle", in: 0.5, out: 0.1 },
  sex: { ref: "men", in: 0.6, out: 0.25 },
} as const;
export type IdentityKey = keyof typeof IDENTITY;
/** a candidate's pull with each voter group (category id → logit), scaled by `w` (the running mate counts less) */
export function candidateAffinity(c: Partial<Record<IdentityKey, string>>, w = 1, into: Record<string, number> = {}): Record<string, number> {
  for (const k of Object.keys(IDENTITY) as IdentityKey[]) {
    const g = c[k];
    const id = IDENTITY[k];
    if (!g || g === id.ref) continue;
    into[g] = (into[g] ?? 0) + id.in * w;
    into[id.ref] = (into[id.ref] ?? 0) - id.out * w;
  }
  return into;
}
/** each party's identity pull per category, logit: [category * P + party] (`nudge`: what a point of logit is worth here against Simple mode) */
export function affinityMatrix(parties: PartyDef[], nudge = 1): Float64Array | null {
  if (!parties.some((p) => p.ageCost || (p.affinity && Object.keys(p.affinity).length))) return null;
  const P = parties.length;
  const out = new Float64Array(NCAT * P);
  parties.forEach((p, j) => {
    CATEGORIES.forEach(([cat, dim], c) => {
      const v = p.affinity?.[cat];
      if (num(v)) out[c * P + j] = v;
      // the half of an old (or very young) candidate's cost that isn't everyone's (votes.ts) falls on the youngest and oldest
      if (p.ageCost && dim === "age") out[c * P + j] += nudge * p.ageCost * (cat === "middle" ? 1 : 4.5);
    });
  });
  return out;
}

/** whether Advanced mode changes anything (any stance set or weight moved) */
export const issuesTouched = (s: Pick<Settings, "parties" | "issueWeight">) =>
  s.parties.some((p) => p.stances && Object.keys(p.stances).length) || ISSUES.some((iss) => issueWeight(s, iss) !== 1);

export interface ExitRow {
  cat: CategoryId;
  /** the category's share of the vote */
  weight: number;
  /** % for each party (aligned with the parties) */
  shares: number[];
}
/** How each category voted in a place: its appeal for each party, calibrated to the place's result. */
export function exitPoll(comp: ArrayLike<number>, shares: number[], s: Pick<Settings, "parties" | "issueWeight" | "groupTurnout" | "advanced">, slate: string): Record<DimensionId, ExitRow[]> {
  const use = reweightComp(comp, s).comp;
  const P = s.parties.length;
  const w = ISSUES.map((iss) => issueWeight(s, iss));
  const u = appeal(s.parties, slate, w, true);
  const aff = affinityMatrix(s.parties);
  const target = shares.map((v) => Math.max(v, 0) / 100);
  // scale the group gaps to the era: the spread between the two leading parties' appeal across the
  // electorate is set to a fixed size, so a year that turned on one issue still shows real gaps
  const order = target.map((v, j) => [v, j]).sort((x, y) => y[0] - x[0]);
  const [j1, j2] = [order[0]?.[1] ?? 0, order[1]?.[1] ?? 0];
  let m = 0;
  let ms = 0;
  for (let c = 0; c < NCAT; c++) m += (use[c] / NDIM) * (u[c * P + j1] - u[c * P + j2]);
  for (let c = 0; c < NCAT; c++) ms += (use[c] / NDIM) * (u[c * P + j1] - u[c * P + j2] - m) ** 2;
  const spread = j1 === j2 ? 0 : Math.min(3, EXIT_GAP / Math.max(Math.sqrt(ms), 1e-6));
  // today's groups lean as the 2024 exit polls found, beyond what their issue positions explain
  const jD = s.parties.findIndex((p) => p.id === "D");
  const jR = s.parties.findIndex((p) => p.id === "R");
  const cal = bandOf(slate) === "today" ? CATEGORIES.map(([cat]) => EXIT_CAL[cat]) : null;
  const calOf = (c: number, j: number) => (!cal ? 0 : j === jD ? cal[c] / 2 : j === jR ? -cal[c] / 2 : 0);
  const out = {} as Record<DimensionId, ExitRow[]>;
  for (const dim of DIMENSIONS) {
    const cats = CATEGORIES.map(([cat, d], c) => ({ cat, d, c })).filter((x) => x.d === dim);
    const tot = cats.reduce((a, x) => a + use[x.c], 0) || 1;
    const wts = cats.map((x) => use[x.c] / tot);
    // group gaps from appeal, scaled so they read like real gaps; a per-party constant matches the place
    const a = new Float64Array(P);
    let rows = cats.map(() => new Float64Array(P));
    for (let it = 0; it < 40; it++) {
      rows = cats.map((x) => {
        const r = new Float64Array(P);
        let t = 0;
        for (let j = 0; j < P; j++) t += r[j] = target[j] > 0 ? Math.exp(a[j] + spread * u[x.c * P + j] + (aff ? aff[x.c * P + j] : 0) + calOf(x.c, j)) : 0;
        for (let j = 0; j < P; j++) r[j] /= t || 1;
        return r;
      });
      for (let j = 0; j < P; j++) {
        if (target[j] <= 0) continue;
        const avg = rows.reduce((acc, r, k) => acc + r[j] * wts[k], 0);
        a[j] += Math.log(target[j] / Math.max(avg, 1e-9));
      }
    }
    out[dim] = cats.map((x, k) => ({ cat: x.cat, weight: wts[k], shares: Array.from(rows[k], (v) => v * 100) }));
  }
  return out;
}
