// A state's delegates from its vote, by the party's rules.
import { proportional } from "./allocate.ts";

export type DelegateRule = [kind: "pr" | "most" | "wta" | "district", threshold: number];

/** Democrats everywhere: by share among those with 15% (the states split part of it by district too,
 *  which this takes statewide). */
export const DEMOCRATIC_RULE: DelegateRule = ["pr", 15];

const leader = (shares: number[]) => shares.reduce((best, v, j) => (v > (shares[best] ?? -1) ? j : best), 0);

/**
 * `shares` in %, one per candidate. `skip` marks the line of small candidates, which wins nothing.
 * `districts`: who leads each congressional district (for "district"; three delegates each, the rest
 * to the state's leader).
 */
export function delegates(shares: number[], seats: number, rule: DelegateRule, skip: boolean[] = [], districts?: number[]): number[] {
  const v = shares.map((x, j) => (skip[j] ? 0 : x));
  const out = new Array<number>(v.length).fill(0);
  if (seats <= 0 || !v.some((x) => x > 0)) return out;
  const [kind, cut] = rule;
  const top = leader(v);
  if (kind === "wta" || (kind === "most" && v[top] > 50)) {
    out[top] = seats;
    return out;
  }
  if (kind === "district" && districts?.length) {
    const by = Math.min(seats, districts.length * 3);
    for (let i = 0; i < by; i++) out[districts[Math.floor(i / 3)] ?? top]++;
    out[top] += seats - by;
    return out;
  }
  if (kind === "district") {
    out[top] = seats;
    return out;
  }
  return proportional(v, seats, "hare", cut);
}
