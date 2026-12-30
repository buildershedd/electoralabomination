// How many people vote in a place: as many as really did in the election it starts from, or its
// people at a usual turnout where there's no record.
import type { EntityDef } from "./types.ts";

/** votes cast per resident where the starting election has none on record */
export const TURNOUT = 0.465;
/** how many residents can vote, roughly: what "turnout" is a share of (the US VEP is about 70%) */
export const ELIGIBLE = 0.72;
export const ballotsCast = (e: Pick<EntityDef, "pop" | "votes">) => e.votes ?? e.pop * TURNOUT;
