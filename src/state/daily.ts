// What the player has done with each day's puzzles, kept in this browser.
import { useSyncExternalStore } from "react";
import { dayKey } from "../engine/daily.ts";

export interface Day {
  /** points spent by state; `won`: the points it was won with */
  spend?: { points: Record<string, number>; won?: number };
  settings?: { picks: string[]; won?: number };
  guess?: { picks: Record<string, "D" | "R">; score?: number };
}
const KEY = "ea-daily";
const KEEP = 60;
let days: Record<string, Day> = {};
let loaded = false;
const subs = new Set<() => void>();

function load() {
  if (loaded || typeof localStorage === "undefined") return;
  loaded = true;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (raw && typeof raw === "object") days = raw;
  } catch {
    /* a damaged record starts again */
  }
}
export function setDay(day: string, patch: Partial<Day>) {
  load();
  const all = { ...days, [day]: { ...days[day], ...patch } };
  days = Object.fromEntries(Object.entries(all).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, KEEP));
  try {
    localStorage.setItem(KEY, JSON.stringify(days));
  } catch {
    /* storage unavailable: kept for this visit */
  }
  subs.forEach((f) => f());
}
const none: Day = {};
/** (for the native apps, which aren't React) */
export const getDay = (day: string): Day => (load(), days[day] ?? none);
export const useDay = (day: string) =>
  useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => (load(), days[day] ?? none),
    () => none,
  );

const solved = (d: Day | undefined) => !!d && (d.spend?.won !== undefined || d.settings?.won !== undefined || d.guess?.score !== undefined);
/** days in a row, up to today (or yesterday, while today's are untouched), with a puzzle finished */
export function streak(today: string): number {
  load();
  const at = new Date(`${today}T12:00:00`);
  if (!solved(days[today])) at.setDate(at.getDate() - 1);
  let n = 0;
  while (solved(days[dayKey(at)])) {
    n++;
    at.setDate(at.getDate() - 1);
  }
  return n;
}

// the page, open or not: it takes an entry in the browser's history, so back leaves it
let open = false;
const openers = new Set<() => void>();
const set = (v: boolean) => {
  open = v;
  openers.forEach((f) => f());
};
if (typeof window !== "undefined") window.addEventListener("popstate", () => open && set(false));
export function openDaily() {
  if (open) return;
  try {
    history.pushState({ eaDaily: true }, "");
  } catch {
    /* a page that can't keep history still opens */
  }
  set(true);
}
export function closeDaily() {
  if ((history.state as { eaDaily?: boolean } | null)?.eaDaily) history.back();
  else set(false);
}
export const useDailyOpen = () =>
  useSyncExternalStore(
    (f) => (openers.add(f), () => void openers.delete(f)),
    () => open,
    () => false,
  );
