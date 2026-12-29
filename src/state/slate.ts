// Another country's slate of parties (or the American ones back), as settings. The web app, the set-up
// window, the terminal and the Mac app all apply it from here.
import type { PartyDef, Settings, Ticket, Vec3 } from "../engine/types.ts";
import { DEFAULT_SETTINGS } from "../engine/defaults.ts";
import { NATIVE, TEMPLATES, templateLeaders, type PartyTemplate } from "../data/templates.ts";
import { CLIMATE } from "../data/candidates.ts";
import { eraParties, generalBaseline, isGeneralElection, templateSettings } from "../data/eras.ts";
import { decadeOf } from "../data/decades.ts";
import { isoOf, regionOf } from "../data/regions.ts";
import { lang } from "../i18n/core.ts";

const copy = (p: PartyDef): PartyDef => ({ ...p, pos: [...p.pos] as Vec3, imp: [...p.imp] as Vec3 });

/** in the slate's own language, its parties go by their own names */
function localName(p: PartyDef, id: string): PartyDef {
  const nat = NATIVE[id];
  const n = nat && nat.lang === lang().id ? nat.names[p.id] : undefined;
  if (!n) return p;
  const { plural: _plural, ...rest } = p;
  return { ...rest, name: n[0], short: n[1] };
}

/** the map in these settings is the slate's own country */
export function atHome(s: Pick<Settings, "region" | "expanded" | "customPlaces">, tpl: PartyTemplate): boolean {
  const r = regionOf(s);
  if (r === "uk") return tpl.iso === "GBR";
  if (r === "de") return tpl.iso === "DEU";
  return r === "custom" && !!s.customPlaces?.length && s.customPlaces.every((id) => isoOf(id) === tpl.iso);
}

/** the voting system and chamber the slate's election really had */
export function homeRules(tpl: PartyTemplate): Partial<Settings> {
  const y = tpl.sys;
  if (!y) return {};
  return {
    chamber: "house",
    system: y.system,
    ballot: y.ballot,
    threshold: y.threshold,
    ...(y.prFormula ? { prFormula: y.prFormula } : {}),
    houseSize: y.seats,
    majorEffect: 1,
    gov: tpl.id === "uk" || tpl.id === "de" ? tpl.id : undefined,
  };
}

/** Swap in a slate, keeping the map. On its own country's map it brings that country's voting system too. */
export function slateSettings(id: string, s: Settings): Partial<Settings> | null {
  const tpl = TEMPLATES.find((x) => x.id === id);
  if (!tpl) return null;
  const clear = { majors: ["D", "R"], tweaks: {} };
  // back to American parties: the ones of the scenario's own era
  if (id === "us") return { ...clear, parties: eraParties(decadeOf(s.decade).id, s.year), removed: [], heirs: undefined, template: undefined, leaders: undefined, ...climateOf({ year: s.year }) };
  const us = DEFAULT_SETTINGS.parties.map(copy);
  return {
    ...clear,
    // the American parties stay in the list, off the ballot
    parties: [...us, ...tpl.parties.map((p) => localName(copy(p), id))],
    removed: us.map((p) => p.id),
    heirs: { ...tpl.heirs },
    template: id,
    year: undefined,
    leaders: templateLeaders(id),
    tickets: ownTickets(s.tickets),
    ...climateOf({ template: id }),
    ...(atHome(s, tpl) ? homeRules(tpl) : {}),
  };
}

/** Votes start from the real result of a past election or another country's (a past decade's is its own
 *  starting election); today's and later decades, from the ideology model. */
export const startsFrom = (s: Pick<Settings, "year" | "template" | "decade">): Settings["baseline"] => {
  if (s.template === "blank") return "ideology";
  if (isGeneralElection(s.year)) return generalBaseline(s.year);
  const d = decadeOf(s.decade).id;
  return s.year || (s.template && s.template !== "us") || (d !== "2020" && d !== "2030") ? "2024" : "ideology";
};

/** the mood and the party in power a preset's election was held under (all unset without one) */
export function climateOf(s: Pick<Settings, "year" | "template">): Pick<Settings, "mood" | "incumbent" | "running"> {
  const c = CLIMATE[String(s.year ?? s.template)];
  return { mood: c?.mood, incumbent: c?.incumbent, running: c?.running };
}

/** the tickets that aren't a past election's own (those go with it) */
export const ownTickets = (t: Record<string, Ticket>): Record<string, Ticket> => Object.fromEntries(Object.entries(t).filter(([, x]) => !x.baked));

/** The race as it opened: the same map, chamber and voting system, with nothing about the parties or the voters changed. */
export function openingOf(s: Settings): Settings {
  const past = s.year ? templateSettings(s.year) : null;
  const slate = !past && startsFrom(s) === "2024" && s.template ? slateSettings(s.template, s) : null;
  const at: Settings = {
    ...DEFAULT_SETTINGS,
    ...(s.decade ? { decade: s.decade, parties: eraParties(decadeOf(s.decade).id) } : {}),
    ...past,
    ...slate,
    region: s.region,
    expanded: s.expanded,
    customPlaces: s.customPlaces,
    borders: s.borders,
    chamber: s.chamber,
    system: s.system,
    ballot: s.ballot,
    stvSeats: s.stvSeats,
    houseSize: s.houseSize,
    prFormula: s.prFormula,
    threshold: s.threshold,
    gov: s.gov,
    splitMeNe: s.splitMeNe,
    tickets: {},
    leaders: undefined,
    mood: undefined,
    incumbent: undefined,
    running: undefined,
  };
  return { ...at, baseline: startsFrom(at) };
}
