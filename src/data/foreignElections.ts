// The real elections behind the party templates, for the gallery (web) and the election menu (native apps).
import type { Region } from "./regions.ts";

/** year, country, region (or the country's places), winner */
export const FOREIGN_ELECTIONS: Record<string, { year: number; iso: string; region?: Region; winner: string }> = {
  uk: { year: 2024, iso: "GBR", region: "uk", winner: "uk-lab" },
  de: { year: 2025, iso: "DEU", region: "de", winner: "de-cdu" },
  jp: { year: 2024, iso: "JPN", winner: "jp-ldp" },
  kr: { year: 2024, iso: "KOR", winner: "kr-dpk" },
  il: { year: 2022, iso: "ISR", winner: "il-likud" },
  ru: { year: 2021, iso: "RUS", winner: "ru-ur" },
  au: { year: 2025, iso: "AUS", winner: "au-alp" },
  fr: { year: 2024, iso: "FRA", winner: "fr-nfp" },
  ca: { year: 2025, iso: "CAN", winner: "ca-lpc" },
  es26: { year: 2026, iso: "ESP", winner: "es-pp" },
  weimar: { year: 1932, iso: "DEU", region: "de", winner: "wm-nsdap" },
  it24: { year: 1924, iso: "ITA", winner: "it-ln" },
};
