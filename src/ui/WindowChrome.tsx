// The desktop window's own title bar. The system frame is off (desktop/main.cjs); these
// buttons minimize, maximize and close, and themes-chrome.css dresses them as each theme's
// system drew its caption: where a theme paints its own window title bar (Aero's ribbon, the
// Windows 2000 console, Windows 11, GNOME), the buttons sit in that bar instead of a second one.
import { Logo } from "./Logo.tsx";
import { useEffect, useState } from "react";
import { t } from "../i18n/core.ts";
import { blurShape, topBar } from "./blurShape.ts";

interface EaWindow {
  minimize: () => void;
  toggleMax: () => void;
  close: () => void;
  maximized: () => Promise<boolean>;
  focused?: () => Promise<boolean>;
  setOnMaximized: (fn: (v: boolean) => void) => void;
  setOnFocus?: (fn: (v: boolean) => void) => void;
  material?: (kind: string) => Promise<string>;
  seeThrough?: () => Promise<boolean>;
  look?: (theme: string) => void;
  blurBehind?: (shape: number[]) => void;
}

/** Which themes show the desktop through the window: the glass ones (Aero, View, Liquid Glass). */
function materialFor(root: HTMLElement): "blur" | "none" {
  const theme = root.dataset.theme ?? "";
  const family = root.dataset.family ?? "";
  return theme === "aero" || theme === "view" || family === "glass" ? "blur" : "none";
}

function api(): EaWindow | null {
  const w = (globalThis as { eaWindow?: EaWindow }).eaWindow;
  return w && typeof w.minimize === "function" ? w : null;
}

export function WindowChrome() {
  const win = api();
  const [max, setMax] = useState(false);
  const [hot, setHot] = useState(true);
  useEffect(() => {
    if (!win) return;
    win.setOnMaximized(setMax);
    void win.maximized().then(setMax);
    win.setOnFocus?.(setHot);
    void win.focused?.().then(setHot);
    return () => {
      win.setOnMaximized(() => {});
      win.setOnFocus?.(() => {});
    };
  }, [win]);
  // see-through themes: ask the window for its material whenever the theme changes, and mark the
  // page with what it gets (desk-blur on macOS and KDE) so it leaves its own backdrop clear. KDE is also told
  // which part of the window that is, as often as it changes
  useEffect(() => {
    if (!win?.material) return;
    const root = document.documentElement;
    void win.seeThrough?.().then((on) => root.classList.toggle("ea-see", !!on), () => {});
    let asked = "", told = "", soon = 0;
    const shape = () => {
      soon = 0;
      const now = root.classList.contains("desk-blur") ? blurShape(innerWidth, innerHeight, topBar(document)) : [];
      if (now.join() === told) return;
      told = now.join();
      win.blurBehind?.(now);
    };
    const reshape = () => {
      soon ||= requestAnimationFrame(shape);
    };
    const sync = () => {
      win.look?.(root.dataset.theme ?? "");
      const want = materialFor(root);
      if (want === asked) return;
      asked = want;
      void win.material!(want).then((got) => {
        if (asked !== want) return;
        root.classList.remove("desk-blur", "desk-clear", "desk-kde");
        if (got === "blur" || got === "clear") root.classList.add(`desk-${got}`);
        if (got === "blur" && /linux/i.test(navigator.userAgent)) root.classList.add("desk-kde");
        reshape();
      }, () => {});
    };
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-family", "data-mode"] });
    // the window's size, the page's scroll bar, and another page with another title bar
    const ro = new ResizeObserver(reshape);
    ro.observe(root);
    const pages = new MutationObserver(reshape);
    for (const el of [document.body, document.getElementById("root")]) if (el) pages.observe(el, { childList: true });
    addEventListener("resize", reshape);
    return () => {
      mo.disconnect();
      ro.disconnect();
      pages.disconnect();
      removeEventListener("resize", reshape);
      cancelAnimationFrame(soon);
    };
  }, [win]);
  useEffect(() => {
    if (!win) return;
    document.documentElement.classList.toggle("ea-blur", !hot);
  }, [win, hot]);
  if (!win) return null;
  if (typeof document !== "undefined") document.documentElement.classList.add("ea-desk");
  return (
    <div
      className="ea-chrome"
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        win.toggleMax();
      }}
    >
      <Logo size={16} className="ea-chrome-icon" />
      <span className="ea-chrome-title">{t("app.title")}</span>
      <div className="ea-chrome-btns">
        <button type="button" className="ea-min" aria-label={t("chrome.min")} onClick={() => win.minimize()}>
          <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1 7.5h8" /></svg>
        </button>
        <button type="button" className="ea-max" aria-label={t(max ? "chrome.restore" : "chrome.max")} onClick={() => win.toggleMax()}>
          {max ? (
            <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M3 1.5h5.5V7M1.5 3.5h5.5V9h-5.5z" /></svg>
          ) : (
            <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 1.5h7v7h-7z" /></svg>
          )}
        </button>
        <button type="button" className="ea-close" aria-label={t("chrome.close")} onClick={() => win.close()}>
          <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2L2 8" /></svg>
        </button>
      </div>
    </div>
  );
}
