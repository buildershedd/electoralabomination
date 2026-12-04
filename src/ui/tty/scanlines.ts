// Scanlines over the Terminal theme, off until switched on. Remembered in this browser.
import { useSyncExternalStore } from "react";

let on = (() => {
  try {
    return localStorage.getItem("ea-tty-scan") === "on";
  } catch {
    return false;
  }
})();
const subs = new Set<() => void>();

function apply() {
  if (typeof document === "undefined") return;
  if (on) document.documentElement.dataset.scan = "on";
  else delete document.documentElement.dataset.scan;
}

export function onScanlines(fn: () => void) {
  subs.add(fn);
  return () => subs.delete(fn);
}
export const scanlinesOn = () => on;
export function setScanlines(v: boolean) {
  on = v;
  try {
    localStorage.setItem("ea-tty-scan", v ? "on" : "off");
  } catch {
    /* storage unavailable */
  }
  apply();
  subs.forEach((f) => f());
}
export function useScanlines(): boolean {
  return useSyncExternalStore(onScanlines, scanlinesOn, () => false);
}

apply();
