// Fits EXIT_CAL in src/data/issues.ts: the per-group offsets that make the advanced model's exit
// poll for the default 2024 parties match the real 2024 exit polls (EXIT_2024) across the country.
// Run: node --experimental-strip-types tools/fit-exit-poll.ts   (prints the table to paste in)
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { Simulator } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { exitPoll } from "../src/engine/issues.ts";
import { CATEGORIES, DIMENSIONS, EXIT_2024, EXIT_CAL, type CategoryId } from "../src/data/issues.ts";
import { stateComposition } from "../src/data/demography.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const s = { ...DEFAULT_SETTINGS, advanced: true };
const run = sim.run(s);
const D = run.parties.findIndex((p) => p.id === "D");
const R = run.parties.findIndex((p) => p.id === "R");
const logit = (x: number) => Math.log(x / (1 - x));
const states = run.entities.filter((e) => e.id.length === 2 && e.shares.length).map((e) => ({ e, comp: stateComposition(e.id, "2020"), w: ENTITIES.find((x) => x.id === e.id)!.pop }));

function national(): Record<string, number> {
  const sum: Record<string, { d: number; r: number }> = {};
  for (const { e, comp, w } of states) {
    if (!comp) continue;
    const ep = exitPoll(comp, e.shares, s, "2024");
    for (const d of DIMENSIONS) for (const r of ep[d]) {
      const k = (sum[r.cat] ??= { d: 0, r: 0 });
      k.d += r.shares[D] * r.weight * w;
      k.r += r.shares[R] * r.weight * w;
    }
  }
  return Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, v.d / (v.d + v.r)]));
}
for (let it = 0; it < 40; it++) {
  const got = national();
  for (const [cat] of CATEGORIES) {
    const [h, t] = EXIT_2024[cat as CategoryId];
    EXIT_CAL[cat as CategoryId] += 0.8 * (logit(h / (h + t)) - logit(got[cat]));
  }
}
// only the gaps inside a split mean anything (each place's own constant takes up the rest), so keep each split centred
for (const d of DIMENSIONS) {
  const cats = CATEGORIES.filter(([, dim]) => dim === d).map(([c]) => c as CategoryId);
  const i = (c: CategoryId) => CATEGORIES.findIndex(([x]) => x === c);
  const weight = (c: CategoryId) => states.reduce((a, x) => a + (x.comp ? x.comp[i(c)] * x.w : 0), 0);
  const mean = cats.reduce((a, c) => a + EXIT_CAL[c] * weight(c), 0) / cats.reduce((a, c) => a + weight(c), 0);
  for (const c of cats) EXIT_CAL[c] -= mean;
}
const got = national();
let worst = 0;
for (const [cat] of CATEGORIES) {
  const [h, t] = EXIT_2024[cat as CategoryId];
  worst = Math.max(worst, Math.abs(got[cat] - h / (h + t)));
}
console.error("worst two-party miss", (worst * 100).toFixed(2), "points");
console.log(JSON.stringify(Object.fromEntries(Object.entries(EXIT_CAL).map(([k, v]) => [k, +v.toFixed(3)]))));
