// 3.6: government templates — how districts are drawn (US: per state; UK: across each country; Germany: per state, half from lists).
import type { Settings } from "../engine/types.ts";
import { update } from "../state/store.ts";
import { t } from "../i18n/core.ts";
import { regionOf } from "../data/regions.ts";

export function chooseGov(g: "us" | "uk" | "de") {
  update((s) => (g === "de" ? { gov: g, system: "mmp", threshold: 5 } : { gov: g === "us" ? undefined : g }) as Partial<Settings>);
}
export function govNote(s: Settings): string | null {
  if (s.gov === "uk" && regionOf(s) === "uk" && s.system !== "pr") return t("gov.ukReal");
  return null;
}
