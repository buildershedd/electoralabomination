// Simulate: the scenario run a thousand times (engine/odds.ts). The page then shows the average of the runs, on the
// map and in every figure, until the player goes back to the one result or changes something. The odds and ranges are
// in a window (SimulateDialog.tsx), loaded when it is first opened.
import { lazy, Suspense, useContext, useEffect, useState, useSyncExternalStore } from "react";
import type { Odds } from "../engine/odds.ts";
import type { RunResult } from "../engine/types.ts";
import { fmt, pct, shownName, t } from "../i18n/core.ts";
import { RunCtx, type RunInfo } from "./context.ts";
import { plural } from "./util.ts";
import { Tip } from "./Tip.tsx";
import { Ico } from "./Ico.tsx";

const Dialog = lazy(() => import("./SimulateDialog.tsx"));
/** as in engine/odds.ts, which is only loaded with the first run */
const RUNS = 1000;
/** the usual polling miss it starts with, points of margin */
const USUAL = 3;

interface Sim {
  /** the result it was asked for (RunInfo.key), null: off */
  key: string | null;
  open: boolean;
  size: number;
}
let sim: Sim = { key: null, open: false, size: USUAL };
const subs = new Set<() => void>();
const set = (p: Partial<Sim>) => {
  sim = { ...sim, ...p };
  subs.forEach((f) => f());
};
export const useSim = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    () => sim,
    () => sim,
  );
export const setSimSize = (size: number) => set({ size });
export const showOdds = (open: boolean) => set({ open });
/** the menus' Simulate: the runs, and their window */
export const openSimulate = (key: string) => set({ key, open: true });
export const stopSimulate = () => set({ key: null, open: false });
export const simulateNote = () => t("sim.note", { n: RUNS });

/** The page's result: the average of the runs once Simulate has them, else `base`. */
export function useAverage(base: RunInfo, allowed: boolean): RunInfo {
  const { key, size } = useSim();
  const on = allowed && key === base.key;
  const [got, setGot] = useState<{ of: RunResult; size: number; odds: Odds; run: RunResult } | null>(null);
  useEffect(() => {
    if (!on) {
      setGot(null);
      return;
    }
    let id = 0;
    let off = false;
    void Promise.all([import("../engine/odds.ts"), import("../engine/primary.ts")]).then(([{ OddsRunner }, { PrimaryOdds }]) => {
      if (off) return;
      const r = base.settings.primary ? new PrimaryOdds(base.run, base.settings, { size }) : new OddsRunner(base.run, base.settings, { size });
      let shown = performance.now();
      const go = () => {
        const all = r.step(25);
        // a big House takes a while: its page fills in once a second, the rest appear in one go
        if (all || performance.now() - shown > 1000) {
          shown = performance.now();
          setGot({ of: base.run, size, odds: r.result(), run: r.average() });
        }
        if (!all) id = window.setTimeout(go);
      };
      // a slider on the move doesn't start a run at every step
      id = window.setTimeout(go, 60);
    });
    return () => {
      off = true;
      window.clearTimeout(id);
    };
  }, [on, base.run, base.settings, size]);
  // the last average stands while a new polling miss is worked out, so the page doesn't jump back and forth
  return on && got && got.of === base.run ? { ...base, run: got.run, sim: { odds: got.odds, actual: base.run } } : base;
}

/** "Republican: a majority in 662 of 1,000 runs", over the averages */
export function averageHeadline({ run, settings, sim: s }: RunInfo): { title: string; sub: string } | undefined {
  if (!s) return undefined;
  const { wins, runs, hung } = s.odds;
  const j = wins.indexOf(Math.max(...wins));
  const sub = t("sim.sub", { n: fmt(runs) });
  if (hung > wins[j]) return { title: `${t("ib.none")}: ${pct((hung / runs) * 100, 0)}`, sub };
  const name = (settings.chamber === "president" && shownName(settings.tickets[run.parties[j].id]?.pres.name.trim() ?? "")) || plural(run.parties[j]);
  return { title: t("sim.head", { name, p: pct((wins[j] / runs) * 100, 0) }), sub };
}

export function SimulateButtons() {
  const { key, sim: on } = useContext(RunCtx);
  return (
    <span className="sim-btns">
      {/* the same button goes there and back, so it keeps the focus and its place */}
      <button type="button" className="ib-btn sim-btn" onClick={() => (on ? stopSimulate() : set({ key }))}>
        <Ico n="seats" /><Tip text={on ? undefined : simulateNote()}>{t(on ? "sim.back" : "sim.button")}</Tip>
      </button>
      {on && <button type="button" className="ib-btn sim-more" onClick={() => showOdds(true)}>{t("sim.more")}</button>}
    </span>
  );
}
export function SimulateLayer() {
  return useSim().open ? <Suspense fallback={null}><Dialog close={() => showOdds(false)} /></Suspense> : null;
}
