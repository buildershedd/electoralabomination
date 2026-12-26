// Display preferences: language and theme, kept in this browser.
import { useSyncExternalStore } from "react";
import { detectLang, LANGS, setLang, setScript, type Lang } from "../i18n/core.ts";
import { applyTheme, followsDevice, isThemePick, resolveTheme, systemTheme, type DarkMode, type Theme, type ThemePick } from "../theme/themes.ts";
import { isLayout, withLayout, type LayoutId } from "../theme/layouts.ts";
import { initStyles, openStyleFile, setStyleMessage, STYLE_EXT } from "../theme/elabstyle.ts";

export interface Prefs {
  lang: Lang;
  /** Chinese in tone-marked Pinyin */
  pinyin: boolean;
  /** Chinese numerals (〇一二三, ＋ － ％) instead of Arabic digits */
  zhNum: boolean;
  /** Latin inscription spelling. Off keeps the catalog's own letters. */
  inscription: boolean;
  /** Latin numbers in Roman numerals. Off writes Arabic digits. */
  roman: boolean;
  theme: ThemePick;
  /** how the page is arranged: the theme's own way, or one of the layouts any theme can have */
  layout: LayoutId;
  /** the settings (ballot) panel is shown */
  panel: boolean;
  /** dark mode: follow the device, or switched on or off by hand */
  dark: DarkMode;
  /** 3.6: the election map's view: the classic map, the world laid flat, or a globe */
  mapView?: "flat" | "globe";
  /** 3.6: the flat and globe views draw the land that isn't on the map (grey); off leaves only the sea */
  otherLand?: boolean;
  /** real constituencies on the map of a whole country (Britain, Germany, Japan, South Korea) */
  seats?: boolean;
  /** the page shows through the sea and the globe, in the themes that offer it (canSeeThrough) */
  clearMap?: boolean;
}
const KEY = "ea-prefs";

/** the page is served from this computer (a dev server, a preview, a file), not the website */
function runsLocally(): boolean {
  try {
    if (location.protocol === "file:") return true;
    const h = location.hostname;
    return h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h === "::1" || h === "0.0.0.0" || h.endsWith(".localhost") || h === "";
  } catch {
    return true;
  }
}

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
  let pinyin = saved.pinyin === true;
  let langRaw: unknown = urlLang ?? saved.lang;
  // Pinyin used to be its own language. An old choice, or ?lang=py, is Chinese with the switch on.
  if (urlLang === "py" || (!urlLang && (saved.lang as string | undefined) === "py")) {
    pinyin = true;
    langRaw = "zh";
  }
  return {
    lang: okLang(langRaw) ? langRaw : detectLang(),
    pinyin,
    zhNum: saved.zhNum === true,
    inscription: saved.inscription !== false,
    roman: saved.roman !== false,
    // the apps start in their system's own look (Android Material You, Windows Fluent, Linux
    // Libadwaita, macOS Liquid Glass), light or dark as the device is; the website in Election Night;
    // run locally (a dev server, a file), "Match device"
    theme: isThemePick(saved.theme) ? saved.theme : (systemTheme() ?? (runsLocally() ? "auto" : "night")),
    layout: isLayout(saved.layout) ? saved.layout : "theme",
    panel: saved.panel !== false,
    dark: saved.dark === "on" || saved.dark === "off" ? saved.dark : "auto",
    mapView: saved.mapView === "globe" ? "globe" : "flat",
    otherLand: saved.otherLand !== false,
    seats: saved.seats !== false,
    clearMap: saved.clearMap === true,
  };
}

let prefs: Prefs = { lang: "en", pinyin: false, zhNum: false, inscription: true, roman: true, theme: "auto", layout: "theme", panel: true, dark: "auto" };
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
  theme = withLayout(resolveTheme(prefs.theme, osDark, prefs.dark), prefs.layout);
  applyTheme(theme);
}

/** Read saved preferences and apply them before the first render. */
export function initPrefs() {
  // theme files kept in this browser, so a saved pick of one of their themes still resolves
  initStyles();
  prefs = read();
  // dropping an .elabstyle file anywhere on the page loads it
  window.addEventListener("drop", (e) => {
    const f = e.dataTransfer?.files?.[0];
    if (!f || !f.name.toLowerCase().endsWith(STYLE_EXT)) return;
    e.preventDefault();
    void openStyleFile(f, (pick) => setPrefs({ theme: pick })).then(setStyleMessage);
  });
  const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
  osDark = mq?.matches ?? false;
  mq?.addEventListener?.("change", () => {
    osDark = mq.matches;
    if (prefs.dark === "auto" && followsDevice(prefs.theme)) {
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
  setScript({ pinyin: prefs.pinyin, zhNumerals: prefs.zhNum, inscription: prefs.inscription, roman: prefs.roman });
  refreshTheme();
}

export function setPrefs(patch: Partial<Prefs>) {
  prefs = { ...prefs, ...patch };
  if (patch.lang) setLang(prefs.lang);
  if (patch.lang || patch.pinyin !== undefined || patch.zhNum !== undefined || patch.inscription !== undefined || patch.roman !== undefined) {
    setScript({ pinyin: prefs.pinyin, zhNumerals: prefs.zhNum, inscription: prefs.inscription, roman: prefs.roman });
  }
  if (patch.theme || patch.dark || patch.layout) refreshTheme();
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
/** the theme without the chosen layout, as a theme file keeps it */
export const baseTheme = () => resolveTheme(prefs.theme, osDark, prefs.dark);
/** Switch dark mode on or off. Landing back where the device is hands it back to the device. */
export function setDark(on: boolean) {
  setPrefs({ dark: on === osDark ? "auto" : on ? "on" : "off" });
}
