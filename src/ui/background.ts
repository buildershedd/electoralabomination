// Work done between frames, so the page never stops for it: a big joined-up map's districts (a
// government template's one state of 164,000 precincts takes several seconds), and the places a run
// had no time to count (Simulator.budget). The Mac app's engine doesn't use this: its runs are off
// the main thread already.
import type { Plan } from "../engine/redistrict.ts";
import type { PlanJob, Simulator } from "../engine/simulate.ts";
import type { RunResult, Settings } from "../engine/types.ts";

const PHONE = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
/** how long one piece of work may hold the page (ms), and the gap after it */
const SLICE = 10;
const GAP = PHONE ? 8 : 2;
/** first-time work in one run (ms) */
const RUN = 30;
/** while places are still being counted, the page is brought up to date this often (ms) */
const SHOW = 1500;

/** Let `sim` leave its long work to the page; `refresh` runs the election again with what's done. */
export function workBehind(sim: Simulator, refresh: () => void) {
  const jobs: PlanJob[] = [];
  let busy = false;
  let shown = 0;
  const work = () => {
    const job = jobs[0];
    if (!job) {
      busy = false;
      return;
    }
    let plan: Plan | null = null;
    let left = sim.wanted(job);
    if (left) {
      const t0 = performance.now();
      try {
        do {
          const r = job.steps.next();
          if (r.done) {
            plan = r.value;
            left = false;
          }
        } while (left && performance.now() - t0 < SLICE);
      } catch (err) {
        // (a map that can't be drawn stays on the model's seats; the job is kept so it isn't tried again)
        console.warn("district map:", err);
        left = false;
      }
    }
    if (!left) {
      jobs.shift();
      if (plan) {
        sim.finish(job, plan);
        // shown at once when it's the last, now and then while there are more
        if (!jobs.length || performance.now() - shown > SHOW) {
          shown = performance.now();
          refresh();
        }
      }
    }
    setTimeout(work, GAP);
  };
  sim.later = (job) => {
    jobs.push(job);
    if (busy) return;
    busy = true;
    setTimeout(work, GAP);
  };
  sim.budget = RUN;
}

/** Go on with what the page's last run left (`sim.unfinished`), then have it run again. Returns a
 *  stop. `ahead`: count for a page that isn't open yet (the main menu is), at an easy pace. */
export function countOn(sim: Simulator, settings: Settings, refresh: (run: RunResult) => void, ahead = false): () => void {
  if (!ahead && !sim.unfinished) return () => undefined;
  const gap = ahead ? 150 : PHONE ? 40 : 16;
  const t0 = performance.now();
  // first the places to count, then whole runs (which draw the small maps still to be drawn)
  let counting = true;
  let timer = setTimeout(function go() {
    if (counting && (ahead || performance.now() - t0 < SHOW)) counting = sim.countMore(settings);
    else {
      const run = sim.run(settings);
      if (!sim.unfinished || (!ahead && performance.now() - t0 > SHOW)) {
        refresh(run);
        if (ahead) timer = setTimeout(function warm() {
          if (sim.warm(settings, 12)) timer = setTimeout(warm, gap);
        }, gap);
        return;
      }
    }
    timer = setTimeout(go, gap);
  }, gap);
  return () => clearTimeout(timer);
}
