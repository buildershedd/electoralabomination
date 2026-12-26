// Whether the settings are open over the page, on a screen too narrow for them beside the results
// (src/ui/Drawer.tsx). Not kept: a page always starts with them closed.
import { useSyncExternalStore } from "react";
import { getPrefs, setPrefs, useTheme } from "./prefs.ts";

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
  const th = useTheme();
  const has = !th.layout && /^(material|marshmallow|holo|fluent|metro|glass|aqua|carbon)(-|$)/.test(th.id);
  const state = useSyncExternalStore(sub, () => (mq?.matches ? (open ? 2 : 1) : 0), () => 0);
  return has && state ? state === 2 : null;
}

/** puts the settings away, wherever they are */
export const closeSettings = () => (open ? setDrawer(false) : setPrefs({ panel: false }));
/** Show or hide the settings panel. */
export const togglePanel = () => setPrefs({ panel: !getPrefs().panel });
