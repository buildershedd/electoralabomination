// The player's side of Weekly Elections: whether its page is open, and the calls to the server.
import { useSyncExternalStore } from "react";
import type { PublicCandidate, PublicCount, PublicState, RaceCount, RegisterError, VoteError, Where } from "../lib/weekly.server.ts";

export type { PublicCandidate, PublicCount, PublicState, RaceCount, RegisterError, VoteError, Where };

/** The site itself asks its own address; the apps, which serve their own pages, ask the site's
 *  (mobile/web/main.tsx sets it). */
const base = () => (globalThis as { __WEEKLY_SITE__?: string }).__WEEKLY_SITE__ ?? "";
// (the apps carry the site's own files, the first tickets' pictures among them; what was uploaded they fetch)
export const weeklyUrl = (path: string) => (path.startsWith("/api/") ? base() + path : path);

async function call<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(weeklyUrl(`/api/weekly/${path}`), body === undefined ? undefined : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const out = (await r.json()) as T & { error?: string };
  // (a refused vote is an answer too)
  if (!r.ok && !(out && typeof out === "object" && "ok" in out)) throw new Error(out?.error ?? String(r.status));
  return out;
}

const KEY = "ea-weekly-device";
let device = "";
/** this browser's own name, for one vote each; nothing about its owner */
export function deviceId(): string {
  if (device) return device;
  try {
    device = localStorage.getItem(KEY) ?? "";
  } catch {
    /* storage unavailable: a name for this visit */
  }
  if (!device) {
    device = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    try {
      localStorage.setItem(KEY, device);
    } catch {
      /* kept for this visit */
    }
  }
  return device;
}

export const getState = () => call<PublicState>("state");
export const getCount = () => call<{ count: PublicCount | null }>("count").then((r) => r.count);
export const getMe = () => call<Where & { voted: boolean; registered: boolean }>(`me?device=${deviceId()}`);
export const castVote = (choice: string, state: string | null, district: number | null) => call<{ ok: boolean; error?: VoteError }>("vote", { device: deviceId(), choice, state, district });
export interface Campaign {
  name: string;
  pronoun: string;
  party: string;
  home: string;
  bio: string;
  policies: string;
  pic: string;
}
export const announce = (c: Campaign) => call<{ ok: boolean; id?: string; error?: RegisterError }>("register", { device: deviceId(), ...c });
const VOTED = "ea-weekly-voted";
const election = (s: PublicState) => `${s.week}|${s.phase}`;
/** whether this browser has voted in what is on now, as it remembers it (the server has the say) */
export function votedIn(s: PublicState): boolean {
  try {
    return localStorage.getItem(VOTED) === election(s);
  } catch {
    return false;
  }
}
export function rememberVote(s: PublicState) {
  try {
    localStorage.setItem(VOTED, election(s));
  } catch {
    /* storage unavailable */
  }
}
export const reportCandidate = (id: string) => call<{ ok: boolean }>("report", { device: deviceId(), id });
export const adminCall = (password: string, action: "list" | "remove" | "restore", id?: string) => call<{ candidates: { id: string; name: string; party: string; removed: boolean; reports: number }[] }>("admin", { password, action, id });

// the page, open or not: it takes an entry in the browser's history, so back leaves it
let open = false;
const openers = new Set<() => void>();
const set = (v: boolean) => {
  open = v;
  openers.forEach((f) => f());
};
if (typeof window !== "undefined") window.addEventListener("popstate", () => open && set(false));
export function openWeekly() {
  if (open) return;
  try {
    history.pushState({ eaWeekly: true }, "");
  } catch {
    /* a page that can't keep history still opens */
  }
  set(true);
}
export function closeWeekly() {
  if ((history.state as { eaWeekly?: boolean } | null)?.eaWeekly) history.back();
  else set(false);
}
export const useWeeklyOpen = () =>
  useSyncExternalStore(
    (f) => (openers.add(f), () => void openers.delete(f)),
    () => open,
    () => false,
  );
