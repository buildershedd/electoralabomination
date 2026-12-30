// The feed's page, open or not. It takes an entry in the browser's history, so back leaves it.
import { useSyncExternalStore } from "react";

let open = false;
const subs = new Set<() => void>();
const set = (v: boolean) => {
  open = v;
  subs.forEach((f) => f());
};
if (typeof window !== "undefined") window.addEventListener("popstate", () => open && set(false));
export function openFeed() {
  if (open) return;
  try {
    history.pushState({ eaFeed: true }, "");
  } catch {
    /* a page that can't keep history still opens */
  }
  set(true);
}
export function closeFeed() {
  if ((history.state as { eaFeed?: boolean } | null)?.eaFeed) history.back();
  else set(false);
}
export const useFeedOpen = () =>
  useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => open,
    () => false,
  );
