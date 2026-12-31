// The parties a Weekly Election candidate can run for: the real ones elabs knows, American ones first.
import { BUILTIN_PARTIES } from "./base.ts";
import { ERA_PARTIES } from "./eras.ts";
import { TEMPLATES } from "./templates.ts";
import type { PartyDef } from "../engine/types.ts";

const all = new Map<string, PartyDef>();
for (const p of [...BUILTIN_PARTIES, ...ERA_PARTIES.values(), ...TEMPLATES.flatMap((t) => t.parties)])
  if (!all.has(p.id) && !p.id.endsWith("-oth") && !p.lump) all.set(p.id, p);
export const WEEKLY_PARTIES: ReadonlyMap<string, PartyDef> = all;
