// Android's navigation drawer, and Windows' overlay pane: on a screen too narrow for the settings beside
// the results, they slide in from the side over the page, opened by the bar's three lines. Metro's come from the right edge, as Windows 8's settings did, and Liquid Glass's
// are a sheet from the bottom, as an iPhone's are; Mac OS X had drawers of its own.
import { useEffect, useRef, useState } from "react";
import { setDrawer } from "../state/drawer.ts";
import Ballot from "./Ballot.tsx";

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
