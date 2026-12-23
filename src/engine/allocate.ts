import type { PrFormula } from "./types.ts";
import { hash } from "./math.ts";

/**
 * Proportional allocation of `seats` from vote shares.
 * dhondt / sainte-lague = highest averages; hare = largest remainder.
 * Parties under `threshold` % get nothing (unless nobody clears it).
 */
export function proportional(shares: number[], seats: number, formula: PrFormula, threshold = 0): number[] {
  const n = shares.length;
  const out = new Array<number>(n).fill(0);
  if (seats <= 0) return out;
  let eligible = shares.map((v) => v > 0 && v >= threshold);
  if (!eligible.some(Boolean)) eligible = shares.map((v) => v > 0);
  if (!eligible.some(Boolean)) return out;
  const v = shares.map((x, j) => (eligible[j] ? x : 0));

  if (formula === "hare") {
    const total = v.reduce((a, b) => a + b, 0);
    const rems: { j: number; r: number }[] = [];
    let given = 0;
    for (let j = 0; j < n; j++) {
      const exact = (v[j] / total) * seats;
      out[j] = Math.floor(exact);
      given += out[j];
      rems.push({ j, r: exact - out[j] });
    }
    rems.sort((x, y) => y.r - x.r || x.j - y.j);
    for (let i = 0; given < seats; i++, given++) out[rems[i % n].j]++;
    return out;
  }

  // Highest averages. Seed with a safe lower bound so 10k-seat states stay fast.
  const step = formula === "dhondt" ? 1 : 2;
  const total = v.reduce((a, b) => a + b, 0);
  let given = 0;
  if (seats > 50) {
    for (let j = 0; j < n; j++) {
      out[j] = Math.max(0, Math.floor((v[j] / total) * seats) - 2);
      given += out[j];
    }
  }
  while (given < seats) {
    let best = -1;
    let bestQ = -1;
    for (let j = 0; j < n; j++) {
      if (v[j] <= 0) continue;
      const q = v[j] / (step * out[j] + 1);
      if (q > bestQ) {
        bestQ = q;
        best = j;
      }
    }
    out[best]++;
    given++;
  }
  return out;
}

/** Index of the vote leader; dead heats (within a thousandth of a point) broken deterministically by `seed`. */
export function pluralityIndex(shares: number[], seed: string): number {
  let max = 0;
  for (const v of shares) if (v > max) max = v;
  if (max <= 0) return -1;
  const leaders: number[] = [];
  shares.forEach((v, j) => {
    if (Math.abs(v - max) < 1e-3) leaders.push(j);
  });
  return leaders.length === 1 ? leaders[0] : leaders[hash(seed) % leaders.length];
}
