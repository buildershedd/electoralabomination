import { createContext } from "react";
import type { RunResult, Settings } from "../engine/types.ts";
import { Simulator } from "../engine/simulate.ts";
import { ENTITIES, BUILTIN_PARTIES } from "../data/base.ts";

export const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);

export interface RunInfo {
  run: RunResult;
  /** same scenario without party swings, for "change" figures */
  base: RunResult;
  settings: Settings;
}

export const RunCtx = createContext<RunInfo>(null as unknown as RunInfo);
