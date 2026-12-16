import { WORLD_PLACES } from "./world.ts";
// Which country each place on the map belongs to, for the borders editor's country fill.
// US states and DC are "US", and so are the US territories drawn as their own places.
// A place not listed is a country of its own.
const GROUPS: Record<string, readonly string[]> = {
  US: ["PR", "GU", "AS"],
  CA: ["AB", "BC", "MB", "NB", "NL", "NS", "ON", "PE", "QC", "SK", "NT"],
  MX: ["AG", "BJ", "BS", "CP", "CS", "CH", "CF", "CL", "DG", "GT", "GR", "HG", "JA", "MC", "ML", "NA", "NX", "OA", "PU", "QT", "QR", "SP", "SI", "SO", "TB", "TM", "TL", "VZ", "YU", "ZA", "CX", "MX"],
  UK: ["EN", "SL", "WL", "NI", "CW"],
};

const OF = new Map<string, string>();
for (const [country, places] of Object.entries(GROUPS)) for (const p of places) OF.set(p, country);
// 3.6: the world places' countries (split ones by their ISO code; a country of one place is its own id)
const G = GROUPS as Record<string, string[]>;
for (const w of WORLD_PLACES) if (w.split) {
  OF.set(w.id, w.iso);
  (G[w.iso] ??= []).push(w.id);
}

/** The country of an Expanded place (its own id when it is a country by itself). */
export function countryOfPlace(place: string): string {
  return OF.get(place) ?? place;
}

/** The Expanded places of a country (for the US, its territories; its states are counties). */
export function placesOfCountry(country: string): string[] {
  return [...(GROUPS[country] ?? [country])];
}
