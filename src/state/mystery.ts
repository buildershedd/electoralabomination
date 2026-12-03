// Mystery: the page keeps the results to itself until the election night is over (the broadcast or
// the real-time results page reaching the end), or until Mystery is switched off. Revealing is for
// one result: change the settings or resimulate and it's a mystery again.
import { useSyncExternalStore } from "react";

interface Mystery {
  on: boolean;
  /** the result that has been revealed (its key), if any */
  revealed: string | null;
}
const KEY = "ea-mystery";
let m: Mystery = { on: false, revealed: null };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

/** read the saved choice once the page is in the browser */
export function loadMystery() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    m = { on: !!s.on, revealed: typeof s.revealed === "string" ? s.revealed : null };
  } catch {
    /* storage unavailable */
  }
  emit();
}
function set(p: Partial<Mystery>) {
  m = { ...m, ...p };
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    /* storage unavailable */
  }
  emit();
}
export const setMystery = (on: boolean) => set({ on, revealed: on ? null : m.revealed });
export const mysteryOn = () => m.on;
/** the night for this result is over: show it */
export const revealMystery = (key: string) => {
  if (m.on && m.revealed !== key) set({ revealed: key });
};
const snap = () => m;
export const useMystery = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    snap,
    snap,
  );
/** are the results hidden right now, for the result with this key? */
export const hiddenFor = (s: Mystery, key: string) => s.on && s.revealed !== key;

/** a short key for one result: the settings and the resimulation count */
export function resultKey(settings: unknown, nonce: number): string {
  const s = JSON.stringify(settings) + "#" + nonce;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
