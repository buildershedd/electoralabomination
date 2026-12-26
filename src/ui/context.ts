import { createContext } from "react";
import type { RunResult, Settings } from "../engine/types.ts";
import type { Odds } from "../engine/odds.ts";
import type { Night, NightNow } from "../engine/night.ts";
import { Simulator } from "../engine/simulate.ts";
import { ENTITIES, BUILTIN_PARTIES } from "../data/base.ts";

export const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);

export interface RunInfo {
  run: RunResult;
  /** same scenario without party swings, for "change" figures */
  base: RunResult;
  settings: Settings;
  /** identifies this result (the settings and the resimulation count), for Mystery */
  key: string;
  /** real-time election night: the night being counted and the count so far (null otherwise) */
  live: { night: Night; now: NightNow } | null;
  /** Simulate is on: `run` is the average of its runs, `actual` the scenario's own result (absent otherwise) */
  sim?: { odds: Odds; actual: RunResult };
}

export const RunCtx = createContext<RunInfo>(null as unknown as RunInfo);
