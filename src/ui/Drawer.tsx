// Android's navigation drawer, and Windows' overlay pane: on a screen too narrow for the settings beside
// the results, they slide in from the side over the page, opened by the bar's three lines. Whether it is
// open isn't kept: a page always starts with it closed.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTheme } from "../state/prefs.ts";
import Ballot from "./Ballot.tsx";

const mq = typeof matchMedia === "function" ? matchMedia("(max-width: 999.98px)") : null;
const subs = new Set<() => void>();
let open = false;
export function setDrawer(on: boolean) {
  if (on === open) return;
  open = on;
  for (const f of subs) f();
}
const sub = (f: () => void) => {
  subs.add(f);
  mq?.addEventListener("change", f);
  return () => {
    subs.delete(f);
    mq?.removeEventListener("change", f);
  };
};

/** null where the settings stand in the page; otherwise whether the drawer is open */
export function useDrawer(): boolean | null {
  const has = /^(material|marshmallow|holo|fluent)(-|$)/.test(useTheme().id);
  const state = useSyncExternalStore(sub, () => (mq?.matches ? (open ? 2 : 1) : 0), () => 0);
  return has && state ? state === 2 : null;
}

export function Drawer({ show }: { show: boolean }) {
  const [kept, setKept] = useState(show); // stays while it slides out
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!show) {
      const id = setTimeout(() => setKept(false), 260);
      return () => clearTimeout(id);
    }
    setKept(true);
    const from = document.activeElement as HTMLElement | null;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawer(false);
    };
    document.addEventListener("keydown", esc);
    document.documentElement.classList.add("drawer-open");
    box.current?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("keydown", esc);
      document.documentElement.classList.remove("drawer-open");
      from?.focus?.({ preventScroll: true });
    };
  }, [show]);
  useEffect(() => () => setDrawer(false), []);
  if (!show && !kept) return null;
  return (
    <div className={show ? "drawer on" : "drawer"}>
      <div className="drawer-scrim" onClick={() => setDrawer(false)} />
      <div className="drawer-box" ref={box} tabIndex={-1}>
        <Ballot />
      </div>
    </div>
  );
}
