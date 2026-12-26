// Who governs the House in a result: the government that forms by itself, or the one the player negotiated.
import type { RunResult } from "../engine/types.ts";
import { formGovernment, type Government } from "../engine/government.ts";
import { fmt, t } from "../i18n/core.ts";

const formed = new WeakMap<RunResult, Government>();
/** agreed in the talks; it lasts as long as this result does */
const agreed = new WeakMap<RunResult, Government>();
const subs = new Set<() => void>();
let changes = 0;
export const governmentChanges = () => changes;
export const watchGovernment = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

export function governmentOf(run: RunResult): Government {
  const made = agreed.get(run);
  if (made) return made;
  let g = formed.get(run);
  if (!g) formed.set(run, (g = formGovernment(run.parties, run.totals, run.majority)));
  return g;
}
export const agreedOn = (run: RunResult) => agreed.has(run);
export function agree(run: RunResult, g: Government | null) {
  if (g) agreed.set(run, g);
  else agreed.delete(run);
  changes++;
  subs.forEach((f) => f());
}
export const shorts = (run: RunResult, js: number[]) => js.map((j) => run.parties[j].short).join(" + ");
/** "Coalition: CDU + SPD (328)." Nothing for a party that has a majority alone. */
export function governmentLine(run: RunResult, g: Government): string {
  if (g.kind === "none") return t("gov.none");
  if (g.kind === "alone") return "";
  return t(g.kind === "minority" ? "gov.minority" : "gov.coalition", { list: shorts(run, g.members), n: fmt(g.seats) });
}
