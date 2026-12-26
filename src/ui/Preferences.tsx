// Preferences: everything that isn't about the election. Theme, layout, dark mode, language, sounds, effects and
// theme files, in one window that every theme's bar, menu or ribbon opens.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { t } from "../i18n/core.ts";
import { baseTheme, setPrefs, usePrefs } from "../state/prefs.ts";
import { customPicks, hasDarkMode, resolveTheme, THEME_PICKS, type DarkMode, type Theme, type ThemePick } from "../theme/themes.ts";
import { LAYOUTS, type LayoutId } from "../theme/layouts.ts";
import { exportStyle, onStyles, pickStyleFile, removeStyle, setStyleMessage, themeName, useStyleMessage } from "../theme/elabstyle.ts";
import { canDetectGtk, pickGtkTheme, useSystemGtk } from "../theme/gtk.ts";
import { LangPick, ScriptToggles, SoundToggle } from "./Display.tsx";
import { setLighter, useLighter } from "./night/Night.tsx";
import { Ico } from "./Ico.tsx";
import { Tip } from "./Tip.tsx";

let open = false;
const subs = new Set<() => void>();
const set = (v: boolean) => {
  open = v;
  subs.forEach((f) => f());
};
export const openPreferences = () => set(true);

export function PrefsButton({ className = "prefs-btn" }: { className?: string }) {
  return (
    <button type="button" className={className} onClick={openPreferences}>
      <Ico n="more" /><span className="vb-t">{t("prefs.title")}</span>
    </button>
  );
}
export function PreferencesLayer() {
  const on = useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => open, () => false);
  return on ? <Preferences close={() => set(false)} /> : null;
}

/** a theme in small: its page, its panel, its lines and its own accent */
function Swatch({ th }: { th: Theme }) {
  const c = th.c;
  return (
    <svg className="pf-sw" viewBox="0 0 96 60" aria-hidden="true">
      <rect width="96" height="60" fill={c.bg} />
      <rect width="96" height="11" fill={c.panel} />
      <rect y="11" width="96" height="1" fill={c.line} />
      <rect x="6" y="3.5" width="26" height="4" fill={c.ink} />
      <rect x="6" y="18" width="24" height="36" fill={c.ballot} stroke={c.line} strokeWidth="1" />
      {[23, 30, 37].map((y, i) => <rect key={y} x="10" y={y} width={i === 1 ? 16 : 13} height="2.5" fill={i === 1 ? c.focus : c.ink2} />)}
      <rect x="36" y="18" width="38" height="5" fill={c.ink} />
      <rect x="36" y="27" width="54" height="27" fill={c.tile} />
      <rect x="36" y="27" width="54" height="3" fill={c.rule} />
    </svg>
  );
}
/** where a layout puts the settings (filled), the map and the results */
function Diagram({ id }: { id: LayoutId }) {
  const box = (x: number, y: number, w: number, h: number, on = false, k = "") => <rect key={`${x},${y}${k}`} x={x} y={y} width={w} height={h} className={on ? "on" : undefined} />;
  const draw: Record<LayoutId, ReactNode> = {
    theme: <path d="M34 42 46 16h4l12 26M39 33h18" fill="none" className="ln" />,
    ribbon: [box(4, 4, 88, 16, true), box(4, 24, 56, 32), box(64, 24, 28, 32)],
    classic: [box(4, 4, 42, 10, true), box(50, 4, 42, 10, true), box(4, 17, 42, 10, true, "b"), box(50, 17, 42, 10, true, "b"), box(4, 31, 88, 25)],
    mac: [box(4, 4, 22, 52, true), box(30, 4, 38, 52), box(72, 4, 20, 52)],
    ballot: [box(4, 14, 24, 42, true), box(4, 4, 88, 6), box(32, 14, 60, 24), box(32, 42, 60, 14)],
  };
  return <svg className="pf-dia" viewBox="0 0 96 60" aria-hidden="true">{draw[id]}</svg>;
}

function Preferences({ close }: { close: () => void }) {
  const prefs = usePrefs();
  const msg = useStyleMessage();
  const lighter = useLighter();
  const [, bump] = useState(0);
  useEffect(() => onStyles(() => bump((n) => n + 1)), []);
  const box = useRef<HTMLDivElement>(null);
  const shut = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    shut.current?.focus();
    return () => from?.focus?.();
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) close();
      if (e.key !== "Tab" || !box.current) return;
      const all = [...box.current.querySelectorAll<HTMLElement>("button, input, select")].filter((x) => x.tabIndex >= 0 && !(x as HTMLInputElement).disabled && x.offsetParent);
      const [first, last] = [all[0], all[all.length - 1]];
      const inside = box.current.contains(document.activeElement);
      if (inside && document.activeElement !== (e.shiftKey ? first : last)) return;
      e.preventDefault();
      (e.shiftKey ? last : first)?.focus();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [close]);

  const files = customPicks();
  const osDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  const use = (p: ThemePick) => setPrefs({ theme: p });
  const said = (p: Promise<string | null>) => void p.then((m) => m && setStyleMessage(m));
  const theme = (id: ThemePick, name: string) => (
    <label key={id} className="pf-card">
      <input type="radio" name="pf-theme" checked={prefs.theme === id} onChange={() => use(id)} />
      <Swatch th={resolveTheme(id, osDark, prefs.dark)} />
      <span>{name}</span>
    </label>
  );
  const can = hasDarkMode(prefs.theme);
  const base = baseTheme();
  return (
    <div className="ib-root" role="dialog" aria-modal="true" aria-labelledby="pf-title" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="ib-panel pf" ref={box}>
        <div className="ib-titlebar" aria-hidden="true">
          <span>{t("prefs.title")}</span>
          <button type="button" tabIndex={-1} className="pw-close" onClick={close}>
            <svg width="10" height="10" viewBox="0 0 10 10"><path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="#fff" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
        </div>
        <div className="ib-tools">
          <h2 id="pf-title">{t("prefs.title")}</h2>
          <button type="button" className="chip" ref={shut} onClick={close}>{t("ib.close")}</button>
        </div>
        <div className="pf-body">
          <fieldset>
            <legend>{t("disp.theme")}</legend>
            <div className="pf-cards">
              {THEME_PICKS.map((x) => theme(x.id, t(x.label)))}
              {files.map((x) => theme(x.style!, themeName(x)))}
            </div>
          </fieldset>
          <fieldset>
            <legend><Tip text={t("prefs.layoutNote")}>{t("prefs.layout")}</Tip></legend>
            <div className="pf-cards pf-lay">
              {LAYOUTS.map((id) => (
                <label key={id} className="pf-card">
                  <input type="radio" name="pf-layout" checked={prefs.layout === id} onChange={() => setPrefs({ layout: id })} />
                  <Diagram id={id} />
                  <span>{t(`lay.${id}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset disabled={!can}>
            <legend><Tip text={can ? undefined : t("disp.darkNone")}>{t("disp.dark")}</Tip></legend>
            <div className="seg" role="radiogroup" aria-label={t("disp.dark")}>
              {(["auto", "on", "off"] as DarkMode[]).map((m) => (
                <button key={m} type="button" role="radio" aria-checked={prefs.dark === m} disabled={!can} onClick={() => setPrefs({ dark: m })}>
                  {t(m === "auto" ? "theme.auto" : m === "on" ? "prefs.on" : "prefs.off")}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="pf-rows">
            <LangPick />
            <ScriptToggles />
            <SoundToggle />
            <label className="dark-toggle">
              <input type="checkbox" role="switch" checked={lighter} onChange={(e) => setLighter(e.target.checked)} />
              <span>{t("nb.lite")}</span>
            </label>
          </div>
          <fieldset>
            <legend>{t("style.group")}</legend>
            <div className="pf-files">
              <button type="button" className="ib-btn" onClick={() => said(pickStyleFile(use))}>{t("style.load")}</button>
              <button type="button" className="ib-btn" onClick={() => exportStyle(base)}>{t("style.export")}</button>
              {prefs.theme.startsWith("style:") && (
                <button type="button" className="ib-btn" onClick={() => {
                  const name = themeName(base);
                  removeStyle(prefs.theme);
                  setPrefs({ theme: "auto" });
                  setStyleMessage(t("style.removed", { name }));
                }}>{t("style.remove")}</button>
              )}
              {canDetectGtk() && <button type="button" className="ib-btn" onClick={() => void useSystemGtk(use, use).then(setStyleMessage)}>{t("style.gtk")}</button>}
              <button type="button" className="ib-btn" onClick={() => said(pickGtkTheme(use, true))}>{t("style.gtkFolder")}</button>
              <button type="button" className="ib-btn" onClick={() => said(pickGtkTheme(use, false))}>{t("style.gtkCss")}</button>
            </div>
            {msg && <p className="pf-msg" role="status">{msg}</p>}
          </fieldset>
        </div>
      </div>
    </div>
  );
}
