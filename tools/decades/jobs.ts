// Every (place, district count) the older and projected decades ask for: each decade's
// apportionment at every preset House size, full and half (mixed systems), 50 states and
// Expanded US. The 435-seat House of a decade with a real map uses that map instead.
import { huntingtonHill } from "../../src/engine/apportion.ts";
import { sizePresets } from "../../src/engine/defaults.ts";
import { DECADE_IDS, decadeSeats, entitiesFor, type DecadeId } from "../../src/data/decades.ts";

export interface DecadeJob { decade: DecadeId; expanded: boolean; preset: number; full: boolean; id: string; n: number }
export function decadeJobs(): DecadeJob[] {
  const out: DecadeJob[] = [];
  for (const decade of DECADE_IDS) {
    if (decade === "2020") continue;
    const ents = entitiesFor(decade);
    for (const expanded of [false, true]) {
      const pops = Object.fromEntries(ents.filter((e) => e.kind === "state" || (expanded && e.kind === "expanded")).map((e) => [e.id, e.pop]));
      sizePresets(expanded, decade).forEach((p) => {
        if (p.slot >= 8) return;
        const exact = decadeSeats(decade);
        const house = exact && p.n === 435 && !expanded ? exact : huntingtonHill(pops, Math.max(Object.keys(pops).length, p.n));
        for (const full of [true, false])
          for (const [id, n0] of Object.entries(house)) {
            const n = full ? n0 : Math.ceil(n0 / 2);
            out.push({ decade, expanded, preset: p.slot, full, id, n });
          }
      });
    }
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { existsSync } = await import("node:fs");
  const jobs = decadeJobs();
  const need = new Map<string, number>();
  for (const j of jobs) {
    if (j.n < 2 || j.n > 3000) continue;
    const k = `${j.id}|${j.n}`;
    if (!existsSync(`public/m/${j.id}/${j.n}.bin`)) need.set(k, j.n);
  }
  console.log(jobs.length, "jobs;", need.size, "plans to draw:", [...need.keys()].slice(0, 40).join(" "));
}
