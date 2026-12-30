// The nation's vote by group under the current fit (tools/fit-primary-exits.ts).
import { CATEGORIES, NCAT } from "../data/issues.ts";
import { primaryField } from "../data/primaries.ts";
import type { PrimaryState } from "../data/primaryResults.ts";
import { candidateParty, forgetConstants, primaryPoll, primaryElectorate } from "./primaryVote.ts";
import type { Settings } from "./types.ts";
export function fitRun(field: string, states: Record<string, PrimaryState>, _it: number) {
  forgetConstants();
  const f = primaryField(field)!;
  const parties = f.candidates.map(candidateParty);
  const s = { primary: { field, rules: "real" }, parties, removed: [], tickets: {}, tweaks: {}, chamber: "president" } as unknown as Settings;
  const sum = CATEGORIES.map(() => parties.map(() => 0));
  const weight = new Array<number>(NCAT).fill(0);
  const ind = parties.map(() => 0);
  let indWeight = 0;
  for (const [st, x] of Object.entries(states)) {
    const cast = x.v || x.d * 1000;
    const poll = primaryPoll(s, st);
    const el = primaryElectorate(s, st);
    for (const rows of Object.values(poll))
      for (const r of rows) {
        const c = CATEGORIES.findIndex(([cat]) => cat === r.cat);
        const w = cast * r.weight;
        weight[c] += w;
        r.shares.forEach((v, j) => (sum[c][j] += (w * v) / 100));
      }
    if (el.el.share > 0) {
      indWeight += cast * el.el.share;
      el.independents.forEach((v, j) => (ind[j] += cast * el.el.share * v));
    }
  }
  return {
    groups: Object.fromEntries(CATEGORIES.map(([cat], c) => [cat, Object.fromEntries(parties.map((p, j) => [p.id, sum[c][j] / (weight[c] || 1)]))])) as Record<string, Record<string, number>>,
    independents: Object.fromEntries(parties.map((p, j) => [p.id, ind[j] / (indWeight || 1)])) as Record<string, number>,
  };
}
