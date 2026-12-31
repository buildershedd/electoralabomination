// The parties a Weekly Election candidate can run for: the current American ones.
import { BUILTIN_PARTIES } from "./base.ts";
import type { PartyDef } from "../engine/types.ts";

export const WEEKLY_PARTIES: ReadonlyMap<string, PartyDef> = new Map(BUILTIN_PARTIES.map((p) => [p.id, p]));
