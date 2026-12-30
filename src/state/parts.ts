// Opening part of a scenario file: every setting belongs to one part, so a file can give its parties
// or its candidates to the scenario on screen and leave the rest alone.
import type { Settings } from "../engine/types.ts";

export const PARTS = ["map", "election", "rules", "parties", "candidates", "voters", "local", "pictures", "night"] as const;
export type Part = (typeof PARTS)[number];

/** (the compiler wants every setting here, so a new one can't be left behind) */
export const PART_OF: Record<Exclude<keyof Settings, "homeSwing">, Exclude<Part, "pictures" | "night">> = {
  region: "map", expanded: "map", customPlaces: "map", gov: "map", borders: "map",
  decade: "election", year: "election", primary: "election", baseline: "election", template: "election",
  chamber: "rules", system: "rules", ballot: "rules", stvSeats: "rules", prFormula: "rules", threshold: "rules", majorEffect: "rules", splitMeNe: "rules", houseSize: "rules",
  parties: "parties", removed: "parties", majors: "parties", heirs: "parties", tweaks: "parties", ballotOff: "parties",
  tickets: "candidates", leaders: "candidates",
  mood: "voters", incumbent: "voters", running: "voters", advanced: "voters", issueWeight: "voters", baseTurnout: "voters", groupTurnout: "voters",
  stateDiv: "local", statePref: "local", countyDiv: "local", countyPref: "local", districtDiv: "local", districtPref: "local", precinctDiv: "local", precinctPref: "local", mapVersion: "local",
};
const KEYS = Object.keys(PART_OF) as (keyof typeof PART_OF)[];

/** the same value however its fields are ordered */
export function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v) ?? "";
}

/** the parts of the settings in which the file differs from what's on screen */
export function differing(file: Settings, mine: Settings): Part[] {
  const out = new Set<Part>();
  for (const k of KEYS) if (stable(file[k]) !== stable(mine[k])) out.add(PART_OF[k]);
  return PARTS.filter((p) => out.has(p));
}

/** Local changes are numbered on the file's own map and election, so they bring those with them. */
export function needed(chosen: ReadonlySet<Part>, file: Settings, mine: Settings): Set<Part> {
  const out = new Set(chosen);
  // a primary's parties are its candidates: it can't be taken, or left, without them
  if (stable(file.primary) !== stable(mine.primary) && (out.has("election") || out.has("parties") || out.has("candidates"))) for (const p of ["election", "parties", "candidates", "rules"] as const) out.add(p);
  if (out.has("local")) {
    const gap = new Set(differing(file, mine));
    for (const p of ["map", "election"] as const) if (gap.has(p)) out.add(p);
  }
  return out;
}

/** `mine` with the chosen parts taken from `file` (still to be cleaned up by the store). */
export function mergeParts(file: Settings, mine: Settings, chosen: ReadonlySet<Part>): Settings {
  const want = needed(chosen, file, mine);
  const out = { ...mine } as unknown as Record<string, unknown>;
  for (const k of KEYS) {
    if (!want.has(PART_OF[k])) continue;
    if (file[k] === undefined) delete out[k];
    else out[k] = file[k];
  }
  delete out.homeSwing;
  // candidates without their parties stay behind
  if (want.has("candidates") && !want.has("parties")) {
    const here = new Set(mine.parties.map((p) => p.id));
    for (const k of ["tickets", "leaders"]) {
      const t = out[k] as Record<string, unknown> | undefined;
      if (t) out[k] = Object.fromEntries(Object.entries(t).filter(([id]) => here.has(id)));
    }
  }
  return out as unknown as Settings;
}

/** candidates whose party isn't in the scenario they'd go into */
export function strangers(file: Settings, result: Settings): string[] {
  const here = new Set(result.parties.map((p) => p.id));
  return [...new Set([...Object.keys(file.tickets ?? {}), ...Object.keys(file.leaders ?? {})])].filter((id) => !here.has(id));
}

/** pictures that belong to the broadcast, not to a party or the infobox */
export const isNightPicture = (key: string) => key.startsWith("nb:");

/** the pictures after a part of a file is opened: the file's added to mine, those of absent parties left out */
export function mergePictures(file: Record<string, string>, mine: Record<string, string>, chosen: ReadonlySet<Part>, parties: readonly string[]): Record<string, string> {
  const here = new Set([...parties, "ib"]);
  const add = Object.entries(file).filter(([k]) => (isNightPicture(k) ? chosen.has("night") : chosen.has("pictures") && here.has(k.split(":")[0])));
  return { ...mine, ...Object.fromEntries(add) };
}
