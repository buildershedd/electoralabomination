// The desktop window's own title bar. The system frame is off (desktop/main.cjs); these
// buttons minimize, maximize and close, and themes-chrome.css dresses them as each theme's
// system drew its caption: where a theme paints its own window title bar (Aero's ribbon, the
// Windows 2000 console, Windows 11, GNOME), the buttons sit in that bar instead of a second one.
import { useEffect, useState } from "react";
import { t } from "../i18n/core.ts";

interface EaWindow {
  minimize: () => void;
  toggleMax: () => void;
  close: () => void;
  maximized: () => Promise<boolean>;
  focused?: () => Promise<boolean>;
  setOnMaximized: (fn: (v: boolean) => void) => void;
  setOnFocus?: (fn: (v: boolean) => void) => void;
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
      <span className="ea-chrome-icon" aria-hidden="true" />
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
