// Cities, towns and roads are view chrome, not part of a scenario or a share link.
import { useSyncExternalStore } from "react";
import { t } from "../i18n/core.ts";
import { Ico } from "./Ico.tsx";

export type RefKey = "cities" | "towns" | "roads";
export type RefToggles = Record<RefKey, boolean>;

const KEY = "ea-map-ref";
let v: RefToggles = { cities: false, towns: false, roads: false };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

if (typeof window !== "undefined") {
  queueMicrotask(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || "{}") as Partial<RefToggles>;
      v = { cities: s.cities ?? false, towns: s.towns ?? false, roads: s.roads ?? false };
      emit();
    } catch {
      /* keep the defaults */
    }
  });
}

export function toggleRef(k: RefKey) {
  v = { ...v, [k]: !v[k] };
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* private mode */
  }
  emit();
}

export function useMapRef(): RefToggles {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => v,
    () => v,
  );
}

/** The three map switches. Shared by the main map and a place opened as a page. */
export function MapRefToggles() {
  const refs = useMapRef();
  return (
    <div className="seg" role="group" aria-label={t("map.reference")}>
      <button type="button" className="chip" aria-pressed={refs.cities} onClick={() => toggleRef("cities")}><Ico n="cities" />{t("map.cities")}</button>
      <button type="button" className="chip" aria-pressed={refs.towns} onClick={() => toggleRef("towns")}><Ico n="towns" />{t("map.towns")}</button>
      <button type="button" className="chip" aria-pressed={refs.roads} onClick={() => toggleRef("roads")}><Ico n="roads" />{t("map.roads")}</button>
    </div>
  );
}
