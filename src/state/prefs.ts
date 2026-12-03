// Display preferences: language and theme, kept in this browser.
import { useSyncExternalStore } from "react";
import { detectLang, LANGS, setLang, type Lang } from "../i18n/core.ts";
import { applyTheme, followsDevice, resolveTheme, THEME_PICKS, type Theme, type ThemePick } from "../theme/themes.ts";

export interface Prefs {
  lang: Lang;
  theme: ThemePick;
  /** the settings (ballot) panel is shown */
  panel: boolean;
}
const KEY = "ea-prefs";

function read(): Prefs {
  let saved: Partial<Prefs> = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    /* storage unavailable */
  }
  // ?lang=xx in the address wins (handy for sharing a translated view)
  let urlLang: string | null = null;
  try {
    urlLang = new URLSearchParams(location.search).get("lang");
  } catch {
    /* no location */
  }
  const okLang = (x: unknown): x is Lang => LANGS.some((l) => l.id === x);
  return {
    lang: okLang(urlLang) ? urlLang : okLang(saved.lang) ? saved.lang : detectLang(),
    theme: THEME_PICKS.some((x) => x.id === saved.theme) ? (saved.theme as ThemePick) : "auto",
    panel: saved.panel !== false,
  };
}

let prefs: Prefs = { lang: "en", theme: "auto", panel: true };
let osDark = false;
let theme: Theme = resolveTheme("auto", false);
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* storage unavailable */
  }
}
function refreshTheme() {
  theme = resolveTheme(prefs.theme, osDark);
  applyTheme(theme);
}

/** Read saved preferences and apply them before the first render. */
export function initPrefs() {
  prefs = read();
  const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
  osDark = mq?.matches ?? false;
  mq?.addEventListener?.("change", () => {
    osDark = mq.matches;
    if (followsDevice(prefs.theme)) {
      refreshTheme();
      emit();
    }
  });
  // canvas text waits for the theme's fonts: redraw when they arrive
  window.addEventListener("ea-fonts", () => {
    theme = { ...theme };
    emit();
  });
  setLang(prefs.lang);
  refreshTheme();
}

export function setPrefs(patch: Partial<Prefs>) {
  prefs = { ...prefs, ...patch };
  if (patch.lang) setLang(prefs.lang);
  if (patch.theme) refreshTheme();
  save();
  emit();
}

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};
const prefsSnap = () => prefs;
const themeSnap = () => theme;
export const usePrefs = () => useSyncExternalStore(subscribe, prefsSnap, prefsSnap);
/** The theme in use, with its canvas colours; re-renders when it changes. */
export const useTheme = () => useSyncExternalStore(subscribe, themeSnap, themeSnap);
export const currentTheme = () => theme;
export const getPrefs = () => prefs;
