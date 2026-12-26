// 3.6: the map's region, chosen from a menu that replaced the Expanded checkbox. Each region is
// a set of places; "legacy" is the 3.5 Expanded map (the 50 states and its 79 extra places),
// kept so a save or link from before 3.6 opens the same map it was made on.
import { ENTITIES } from "./base.ts";
import { WORLD_BY_ID, WORLD_PLACES } from "./world.ts";

export type Region = "usa" | "uk" | "de" | "na" | "eu" | "cn" | "world" | "legacy" | "custom";
/** the menu, in order (legacy is listed only while it is the one in use) */
export const REGIONS: readonly Region[] = ["usa", "uk", "de", "na", "eu", "cn", "world"];
export const ALL_REGIONS: readonly Region[] = [...REGIONS, "legacy", "custom"];

const sets = new Map<Region, ReadonlySet<string>>();

// 3.6: a map made in the main menu: any places of the world map (US states by their ids)
let custom: ReadonlySet<string> = new Set();
const STATE_SET = new Set(ENTITIES.filter((e) => e.kind === "state").map((e) => e.id));
/** Set the places of the custom map (the store calls this whenever the settings change). */
export function setCustomPlaces(list: readonly string[] | undefined) {
  const next = new Set(list ?? []);
  if (next.size === custom.size && [...next].every((id) => custom.has(id))) return;
  custom = next;
  sets.delete("custom");
}
export const customPlaces = () => custom;
export const isRegion = (v: unknown): v is Region => typeof v === "string" && (ALL_REGIONS as readonly string[]).includes(v);

/** The region of some settings: a save from before 3.6 has none, only the Expanded flag. */
export function regionOf(s: { region?: Region | string; expanded?: boolean } | boolean | Region | undefined | null): Region {
  if (typeof s === "boolean") return s ? "legacy" : "usa";
  if (typeof s === "string") return isRegion(s) ? s : "usa";
  if (!s) return "usa";
  return isRegion(s.region) ? s.region : s.expanded ? "legacy" : "usa";
}

/** the region's map has the 50 states on it */
export const hasUS = (r: Region) => r === "usa" || r === "na" || r === "legacy" || r === "world" || (r === "custom" && [...custom].some((id) => STATE_SET.has(id)));

const OLD = ENTITIES.filter((e) => e.kind === "expanded" && !e.world).map((e) => e.id);
const UK = ["EN", "SL", "WL", "NI", "CW"];
/** the 3.5 Expanded map's places (the 50 states and its 79 others): what an old Expanded save converts to */
export const LEGACY_PLACES: readonly string[] = [...ENTITIES.filter((e) => e.kind === "state").map((e) => e.id), ...OLD];
const NOT_NA = new Set(["VE", "KR", "JP", "KP", "PH", "AS", "GU", "IE", "IS", ...UK]);

/** the extra (non-US-state) places in a region */
export function regionPlaces(r: Region): ReadonlySet<string> {
  let s = sets.get(r);
  if (s) return s;
  const out = new Set<string>();
  switch (r) {
    case "usa":
      break;
    case "legacy":
      OLD.forEach((id) => out.add(id));
      break;
    case "uk":
      UK.forEach((id) => out.add(id));
      break;
    case "de":
      WORLD_PLACES.filter((p) => p.iso === "DEU").forEach((p) => out.add(p.id));
      break;
    case "cn":
      WORLD_PLACES.filter((p) => p.iso === "CHN").forEach((p) => out.add(p.id));
      break;
    case "eu":
      out.add("IE");
      WORLD_PLACES.filter((p) => p.eu).forEach((p) => out.add(p.id));
      break;
    case "na":
      OLD.filter((id) => !NOT_NA.has(id)).forEach((id) => out.add(id));
      WORLD_PLACES.filter((p) => p.cont === "North America").forEach((p) => out.add(p.id));
      break;
    case "custom":
      custom.forEach((id) => STATE_SET.has(id) || out.add(id));
      break;
    case "world":
      OLD.forEach((id) => out.add(id));
      WORLD_PLACES.forEach((p) => out.add(p.id));
      break;
  }
  s = out;
  sets.set(r, s);
  return s;
}

/** Is this place on the map in this region? (Added states, N1…, always are.) */
export function inRegion(r: Region, e: { id: string; kind: string; fips?: string | null }): boolean {
  if (/^N\d+$/.test(e.id)) return true;
  if (r === "custom" && e.kind === "state") return custom.has(e.id);
  if (e.kind === "state" || e.kind === "district") return hasUS(r);
  // Alaska and Hawaii before statehood are Expanded places with a FIPS code: on the maps with the US's extra places
  if (e.fips) return r === "legacy" || r === "na" || r === "world";
  return regionPlaces(r).has(e.id);
}

/** The places of a region, from a list of places (the decade's, or the edited map's). */
export function placesIn<T extends { id: string; kind: string; fips?: string | null }>(r: Region, list: readonly T[]): T[] {
  return list.filter((e) => inRegion(r, e));
}

/** A place's country (ISO 3166 alpha-3): US states, territories and DC are USA. */
export function isoOf(id: string): string {
  const w = WORLD_BY_ID.get(id);
  if (w) return w.iso;
  return OLD_ISO[id] ?? "USA";
}
const OLD_ISO: Record<string, string> = (() => {
  const o: Record<string, string> = {};
  for (const id of ["AB", "BC", "MB", "NB", "NL", "NS", "ON", "PE", "QC", "SK", "NT"]) o[id] = "CAN";
  for (const id of ["AG", "BJ", "BS", "CP", "CS", "CH", "CF", "CL", "DG", "GT", "GR", "HG", "JA", "MC", "ML", "NA", "NX", "OA", "PU", "QT", "QR", "SP", "SI", "SO", "TB", "TM", "TL", "VZ", "YU", "ZA", "CX", "MX"]) o[id] = "MEX";
  for (const id of UK) o[id] = "GBR";
  Object.assign(o, {
    PR: "USA", GU: "USA", AS: "USA", VE: "VEN", CU: "CUB", KR: "KOR", JP: "JPN", KP: "PRK", PH: "PHL", GL: "GRL", DR: "DOM", HT: "HTI", JM: "JAM", BH: "BHS",
    BZ: "BLZ", GM: "GTM", SV: "SLV", HN: "HND", NG: "NIC", CR: "CRI", PN: "PAN", AN: "ATG", BB: "BRB", DM: "DMA", GD: "GRD", KN: "KNA", LC: "LCA",
    VC: "VCT", TT: "TTO", IE: "IRL", IS: "ISL",
  });
  return o;
})();

const FLAG_BY_TEMPLATE: Record<string, string> = { uk: "gb", de: "de", weimar: "de", jp: "jp", kr: "kr", il: "il", ru: "ru", es26: "es", it24: "it", ca: "ca", fr: "fr", au: "au" };
const FLAG_BY_ISO: Record<string, string> = { USA: "us", GBR: "gb", DEU: "de", JPN: "jp", KOR: "kr", ISR: "il", RUS: "ru", ESP: "es", ITA: "it", CHN: "cn", CAN: "ca", MEX: "mx", FRA: "fr", AUS: "au" };
const FLAG_BY_REGION: Record<string, string> = { usa: "us", uk: "gb", de: "de", eu: "eu", cn: "cn" };
/** The country an election is held in, by its flag (public/flags): the template's, else the map's ("world": several). */
export function countryFlag(s: { template?: string; region?: Region; expanded?: boolean; customPlaces?: string[] }): string {
  const r = regionOf(s);
  let f = (s.template && FLAG_BY_TEMPLATE[s.template]) || FLAG_BY_REGION[r];
  if (!f && r === "custom") {
    const isos = new Set((s.customPlaces ?? []).map((id) => isoOf(id)));
    if (isos.size === 1) f = FLAG_BY_ISO[[...isos][0] ?? ""];
  }
  return f ?? "world";
}
