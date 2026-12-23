// 3.6: government templates — how districts are drawn (US: per state; UK: across each country; Germany: per state, half from lists).
import type { Settings } from "../engine/types.ts";
import { update } from "../state/store.ts";
import { t } from "../i18n/core.ts";
import { regionOf } from "../data/regions.ts";

export function chooseGov(g: "us" | "uk" | "de" | "wu" | "wc") {
  update((s) => {
    const r = regionOf(s);
    if (g === "de") return { gov: g, system: "mmp", threshold: 5, ...(r === "de" ? { houseSize: 630 } : {}) } as Partial<Settings>;
    if (g === "uk") return { gov: g, ...(r === "uk" ? { houseSize: 650 } : {}) } as Partial<Settings>;
    if (g === "wu" || g === "wc") return { gov: g } as Partial<Settings>;
    return { gov: undefined } as Partial<Settings>;
  });
}
export function govNote(s: Settings): string | null {
  if (s.gov === "de" && regionOf(s) === "de" && (s.houseSize === 630 || s.houseSize === 598)) return t("gov.deReal");
  if (s.gov === "uk" && regionOf(s) === "uk" && s.houseSize === 650) return t("gov.ukReal");
  return null;
}
