/**
 * District simulation for single-member-district systems.
 *
 * Without precinct data, a state's districts are modelled as quantiles of a
 * skewed distribution of two-party margins around the statewide margin:
 *   • spread σ grows with state size (big diverse states have deep-blue cities
 *     and deep-red rural seats; small states are more uniform);
 *   • a positive skew packs the Democratic-leaning tail (urban concentration),
 *     which produces the real-world "natural" Republican efficiency edge.
 * The map is then gerrymandered *once*, against the 2024 baseline, by the party
 * that controlled redistricting in 2021, and kept fixed while votes swing —
 * so big waves can break a gerrymander, as they do in real life.
 * Minor parties vary by district according to which side of the main
 * left–right axis they sit on.
 */
import type { DistrictResult, PartyDef } from "./types.ts";
import { clamp, invNorm } from "./math.ts";
import { pluralityIndex } from "./allocate.ts";

export const SKEW = 0.06;
const MINOR_KAPPA = 0.35;

/** Spread of district margins, growing with state size. Calibrated so that the
 *  2024 baseline gives 230 Trump-won districts (the real number) and a 2020-like
 *  swing gives ~210. */
export function spreadFor(seatsAt435: number): number {
  return clamp(SPREAD_BASE + SPREAD_SLOPE * Math.log(1 + seatsAt435), 0.1, 0.6);
}
export let SPREAD_BASE = 0.18;
export let SPREAD_SLOPE = 0.08;
/** test hook */
export function setSpread(base: number, slope: number) {
  SPREAD_BASE = base;
  SPREAD_SLOPE = slope;
}
const LOGIT_K = 2;
const logistic = (x: number) => 1 / (1 + Math.exp(-x));

/** Two-party margin offsets (fraction, + = favours side A), ascending, mean 0. */
export function naturalOffsets(n: number, sigma: number, skew = SKEW): number[] {
  if (n <= 1) return [0];
  const o = new Array<number>(n);
  let mean = 0;
  for (let i = 0; i < n; i++) {
    const z = invNorm((i + 0.5) / n);
    o[i] = sigma * (z + skew * (z * z - 1));
    mean += o[i];
  }
  mean /= n;
  for (let i = 0; i < n; i++) o[i] -= mean;
  return o;
}

/**
 * Re-draw the districts for `drawerSign` (+1 = side A draws, -1 = side B) with
 * strength g ∈ [0,1], against baseline two-party margin mu0.
 * The ideal plan packs opponents into a few lopsided seats and spreads the
 * drawer's voters to win the rest by a safe margin; the result is a blend
 * of the natural plan and that ideal, so g = 0.3 is a slight gerrymander.
 */
export function gerrymander(offsets: number[], mu0: number, drawerSign: number, g: number): number[] {
  const n = offsets.length;
  if (!drawerSign || g <= 0 || n < 2) return offsets;
  const x = offsets.map((o) => drawerSign * (mu0 + o)).sort((a, b) => a - b);
  const xbar = x.reduce((a, b) => a + b, 0) / n;
  const SAFE = 0.05;
  const xPack = clamp(xbar - 0.5, -0.92, -0.25);
  let k = -1;
  for (let kk = 0; kk < n; kk++) {
    if ((n * xbar - kk * xPack) / (n - kk) >= SAFE) {
      k = kk;
      break;
    }
  }
  if (k < 0) return offsets;
  const rest = (n * xbar - k * xPack) / (n - k);
  const ideal: number[] = [];
  for (let i = 0; i < k; i++) ideal.push(xPack + 0.08 * (k > 1 ? i / (k - 1) - 0.5 : 0));
  for (let j = 0; j < n - k; j++) ideal.push(rest + 0.06 * (n - k > 1 ? j / (n - k - 1) - 0.5 : 0));
  ideal.sort((a, b) => a - b);
  const out = x.map((xi, i) => drawerSign * ((1 - g) * xi + g * ideal[i]) - mu0);
  return out.sort((a, b) => a - b);
}

/**
 * Turn statewide shares (%) + margin offsets into per-district results.
 * a, b = indices of the two parties defining the main axis.
 */
export function districtResults(
  sharesPct: number[],
  parties: PartyDef[],
  removed: Set<string>,
  offsets: number[],
  a: number,
  b: number,
  keepShares: boolean,
  seed = "",
): DistrictResult[] {
  const S = sharesPct.map((v) => v / 100);
  const n = parties.length;
  const pa = parties[a].pos;
  const pb = parties[b].pos;
  const mid = [0, 1, 2].map((k) => (pa[k] + pb[k]) / 2);
  const dir = [0, 1, 2].map((k) => pa[k] - mid[k]);
  const dlen2 = dir.reduce((s, v) => s + v * v, 0) || 1;
  // correlation of each minor party with side-A lean, in [-1, 1]
  const corr = parties.map((p, j) => {
    if (j === a || j === b || removed.has(p.id)) return 0;
    const dot = [0, 1, 2].reduce((s, k) => s + (p.pos[k] - mid[k]) * dir[k], 0);
    return clamp(dot / dlen2, -1, 1);
  });
  const sAB = S[a] + S[b];
  const t = sAB > 0 ? clamp(S[a] / sAB, 1e-4, 1 - 1e-4) : 0.5;
  // District two-party shares live in logit space (bounded, realistic tails);
  // shift c re-centres them so the districts average to the statewide share.
  const L = Math.log(t / (1 - t));
  let c = 0;
  for (let it = 0; it < 30; it++) {
    let m = 0;
    let dm = 0;
    for (const o of offsets) {
      const q = logistic(L + c + LOGIT_K * o);
      m += q;
      dm += q * (1 - q);
    }
    m /= offsets.length;
    dm /= offsets.length;
    const step = (m - t) / Math.max(dm, 1e-9);
    c -= step;
    if (Math.abs(step) < 1e-10) break;
  }
  let sd = 0;
  for (const o of offsets) sd += o * o;
  sd = Math.sqrt(sd / offsets.length) || 1;

  const out: DistrictResult[] = new Array(offsets.length);
  const sh = new Array<number>(n);
  for (let i = 0; i < offsets.length; i++) {
    const o = offsets[i];
    const z = o / sd;
    let minor = 0;
    for (let j = 0; j < n; j++) {
      if (j === a || j === b || S[j] <= 0) {
        sh[j] = 0;
        continue;
      }
      const kc = MINOR_KAPPA * corr[j];
      sh[j] = S[j] * Math.exp(kc * z - (kc * kc) / 2);
      minor += sh[j];
    }
    if (minor > 0.98) {
      const f = 0.98 / minor;
      for (let j = 0; j < n; j++) if (j !== a && j !== b) sh[j] *= f;
      minor = 0.98;
    }
    const rem = 1 - minor;
    const ti = sAB > 0 ? logistic(L + c + LOGIT_K * o) : 0.5;
    sh[a] = sAB > 0 ? rem * ti : 0;
    sh[b] = sAB > 0 ? rem * (1 - ti) : 0;
    let w = -1;
    let top = -1;
    let second = -1;
    for (let j = 0; j < n; j++) {
      if (sh[j] > top) {
        second = top;
        top = sh[j];
        w = j;
      } else if (sh[j] > second) second = sh[j];
    }
    if (top - second < 1e-5) w = pluralityIndex(sh.map((v) => v * 100), `${seed}${i}`);
    out[i] = { shares: keepShares ? sh.slice() : [], winner: top > 0 ? w : -1, margin: top - Math.max(second, 0) };
  }
  return out;
}

/**
 * Hold a state's districts to the split it really elected: `k` Democratic seats when the state votes
 * `two0` (the Democrats' share of the two-party vote that year). Where the drawn districts would
 * elect a different number, their leans are stretched about the k-th seat, keeping their order, and
 * stay that way as the vote moves.
 */
export function holdToSeats(list: DistrictResult[], iD: number, iR: number, two0: number, k: number): DistrictResult[] {
  const n = list.length;
  if (n < 2 || k < 0 || k > n || !(two0 > 0 && two0 < 1) || list.some((d) => !d.votes)) return list;
  const logit = (p: number) => Math.log(clamp(p, 1e-4, 1 - 1e-4) / (1 - clamp(p, 1e-4, 1 - 1e-4)));
  let allD = 0;
  let allR = 0;
  for (const d of list) {
    allD += d.votes![iD];
    allR += d.votes![iR];
  }
  if (!(allD + allR > 0)) return list;
  const now = logit(allD / (allD + allR));
  const offs = list.map((d) => logit(d.votes![iD] / (d.votes![iD] + d.votes![iR] || 1)) - now);
  // a district went Democratic that year if its lean is above this
  const at = -logit(two0);
  if (offs.filter((o) => o > at).length === k) return list;
  const o = [...offs].sort((a, b) => b - a);
  const mid = k === 0 ? o[0] + 0.05 : k === n ? o[n - 1] - 0.05 : (o[k - 1] + o[k]) / 2;
  const lo = o[n - 1] - 0.15;
  const hi = o[0] + 0.15;
  const loTo = Math.min(lo, at - 0.15);
  const hiTo = Math.max(hi, at + 0.15);
  const move = (x: number) => (x <= mid ? loTo + ((x - lo) * (at - loTo)) / (mid - lo) : at + ((x - mid) * (hiTo - at)) / (hi - mid));
  // the k most Democratic win, even where two districts were all but level
  const rank = offs.map((_, i) => i).sort((a, b) => offs[b] - offs[a]);
  const to = new Array<number>(n);
  rank.forEach((i, r) => (to[i] = r < k ? Math.max(move(offs[i]), at + 0.01) : Math.min(move(offs[i]), at - 0.01)));
  return list.map((d, i) => {
    const two = d.votes![iD] + d.votes![iR];
    const y = 1 / (1 + Math.exp(-(to[i] + now)));
    const votes = d.votes!.slice();
    votes[iD] = Math.round(y * two);
    votes[iR] = Math.round(two - y * two);
    const total = votes.reduce((a, b) => a + b, 0) || 1;
    let winner = -1;
    let top = 0;
    let second = 0;
    votes.forEach((v, j) => {
      if (v > top) {
        second = top;
        top = v;
        winner = j;
      } else if (v > second) second = v;
    });
    return { ...d, votes, shares: d.shares.length ? votes.map((v) => v / total) : d.shares, winner, margin: (top - second) / total };
  });
}
