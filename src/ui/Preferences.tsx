// Preferences: everything that isn't about the election. Theme, layout, dark mode, language, sounds, effects and
// theme files, on a page that every theme's bar, menu or ribbon opens.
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
import { ReleaseList } from "./ReleaseNotes.tsx";
import { RELEASE_VERSION } from "../state/release.ts";
import { playIntro } from "../state/intro.ts";
import { Tip } from "./Tip.tsx";

// A page of its own, in place of the map's or the main menu's. It takes an entry in the browser's history, so the
// back button (Android's too) leaves it as its own does.
let open = false;
let from = { y: 0, focus: null as HTMLElement | null };
const subs = new Set<() => void>();
const set = (v: boolean) => {
  open = v;
  subs.forEach((f) => f());
};
if (typeof window !== "undefined") window.addEventListener("popstate", () => open && set(false));
export const openPreferences = () => {
  if (open) return;
  from = { y: window.scrollY, focus: null };
  try {
    history.pushState({ eaPrefs: true }, "");
  } catch {
    /* a page that can't keep history still opens */
  }
  set(true);
};
const leave = () => {
  if ((history.state as { eaPrefs?: boolean } | null)?.eaPrefs) history.back();
  else set(false);
};
export const usePreferencesOpen = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => open, () => false);
/** where the page under Preferences was scrolled to */
export const scrollBefore = () => from.y;

export function PrefsButton({ className = "prefs-btn" }: { className?: string }) {
  return (
    <button type="button" className={className} onClick={openPreferences}>
      <Ico n="more" /><span className="vb-t">{t("prefs.title")}</span>
    </button>
  );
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
    neo: [box(4, 4, 28, 14, true), box(36, 4, 24, 14), box(64, 4, 28, 14, true), box(4, 21, 88, 5, true, "b"), box(4, 30, 60, 26), box(68, 30, 24, 26)],
    ribbon: [box(4, 4, 88, 16, true), box(4, 24, 56, 32), box(64, 24, 28, 32)],
    classic: [box(4, 4, 42, 10, true), box(50, 4, 42, 10, true), box(4, 17, 42, 10, true, "b"), box(50, 17, 42, 10, true, "b"), box(4, 31, 88, 25)],
    mac: [box(4, 4, 22, 52, true), box(30, 4, 38, 52), box(72, 4, 20, 52)],
    ballot: [box(4, 14, 24, 42, true), box(4, 4, 88, 6), box(32, 14, 60, 24), box(32, 42, 60, 14)],
    command: [box(4, 4, 88, 6, false, "s"), box(4, 13, 34, 37, true), box(42, 13, 50, 37), box(4, 53, 88, 3, true, "k")],
  };
  return <svg className="pf-dia" viewBox="0 0 96 60" aria-hidden="true">{draw[id]}</svg>;
}

type Pane = "look" | "layout" | "lang" | "sound" | "files" | "news";
export function PreferencesPage() {
  const [pane, setPane] = useState<Pane>("look");
  const prefs = usePrefs();
  const msg = useStyleMessage();
  const lighter = useLighter();
  const [, bump] = useState(0);
  useEffect(() => onStyles(() => bump((n) => n + 1)), []);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    head.current?.focus({ preventScroll: true });
    // a phone's strip of themes opens on the one in use
    const strip = document.querySelector<HTMLElement>(".pf-cards");
    const on = strip?.querySelector<HTMLElement>(".pf-card:has(input:checked)");
    if (strip && on) strip.scrollLeft = on.offsetLeft - strip.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2;
    const k = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && leave();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  const files = customPicks();
  const osDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  const use = (p: ThemePick) => setPrefs({ theme: p });
  const said = (p: Promise<string | null>) => void p.then((m) => m && setStyleMessage(m));
  const card = (name: string, on: boolean, pick: () => void, pic: ReactNode, label: string, key: string) => (
    <label key={key} className="pf-card">
      <input type="radio" name={name} checked={on} onChange={pick} />
      {pic}
      <span>{label}</span>
    </label>
  );
  const theme = (id: ThemePick, name: string) => card("pf-theme", prefs.theme === id, () => use(id), <Swatch th={resolveTheme(id, osDark, prefs.dark)} />, name, id);
  const can = hasDarkMode(prefs.theme);
  const base = baseTheme();
  const file = (label: string, run: () => void) => <button type="button" className="pf-row pf-act" onClick={run}><span>{label}</span></button>;
  const panes: { id: Pane; name: string; body: ReactNode }[] = [
    {
      id: "look", name: t("prefs.look"), body: (
        <>
          <div className="pf-group" role="radiogroup" aria-label={t("disp.theme")}>
            <div className="pf-row"><b>{t("disp.theme")}</b></div>
            <div className="pf-cards">
              {THEME_PICKS.map((x) => theme(x.id, t(x.label)))}
              {files.map((x) => theme(x.style!, themeName(x)))}
            </div>
          </div>
          <div className="pf-group">
            <div className="pf-row">
              <Tip text={can ? undefined : t("disp.darkNone")}>{t("disp.dark")}</Tip>
              <div className="seg" role="radiogroup" aria-label={t("disp.dark")}>
                {(["auto", "on", "off"] as DarkMode[]).map((m) => (
                  <button key={m} type="button" role="radio" aria-checked={prefs.dark === m} disabled={!can} onClick={() => setPrefs({ dark: m })}>
                    {t(m === "auto" ? "theme.auto" : m === "on" ? "prefs.on" : "prefs.off")}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </>
      ),
    },
    {
      id: "layout", name: t("prefs.layout"), body: (
        <div className="pf-group" role="radiogroup" aria-label={t("prefs.layout")}>
          <p className="pf-note">{t("prefs.layoutNote")}</p>
          <div className="pf-cards pf-lay">
            {LAYOUTS.map((id) => card("pf-layout", prefs.layout === id, () => setPrefs({ layout: id }), <Diagram id={id} />, t(`lay.${id}`), id))}
          </div>
        </div>
      ),
    },
    { id: "lang", name: t("disp.language"), body: <div className="pf-group pf-labels"><LangPick /><ScriptToggles /></div> },
    {
      id: "sound", name: t("prefs.sound"), body: (
        <div className="pf-group pf-labels">
          <SoundToggle />
          <label className="dark-toggle">
            <input type="checkbox" role="switch" checked={lighter} onChange={(e) => setLighter(e.target.checked)} />
            <span>{t("nb.lite")}</span>
          </label>
        </div>
      ),
    },
    {
      id: "files", name: t("style.group"), body: (
        <>
          <div className="pf-group">
            {file(t("style.load"), () => said(pickStyleFile(use)))}
            {file(t("style.export"), () => exportStyle(base))}
            {prefs.theme.startsWith("style:") && file(t("style.remove"), () => {
              const name = themeName(base);
              removeStyle(prefs.theme);
              setPrefs({ theme: "auto" });
              setStyleMessage(t("style.removed", { name }));
            })}
          </div>
          <div className="pf-group">
            {canDetectGtk() && file(t("style.gtk"), () => void useSystemGtk(use, use).then(setStyleMessage))}
            {file(t("style.gtkFolder"), () => said(pickGtkTheme(use, true)))}
            {file(t("style.gtkCss"), () => said(pickGtkTheme(use, false)))}
          </div>
          {msg && <p className="pf-note" role="status">{msg}</p>}
        </>
      ),
    },
    {
      id: "news", name: t("rel.title"), body: (
        <div className="pf-group pf-news">
          <p className="pf-note">{t("rel.version", { version: RELEASE_VERSION })}</p>
          <ReleaseList />
          <div className="pf-group">{file(t("intro.watch"), playIntro)}</div>
        </div>
      ),
    },
  ];
  return (
    <div className="pf">
      <header className="pf-head">
        <button type="button" className="ib-btn" onClick={leave}><Ico n="back" />{t("wiz.back")}</button>
        <h1 ref={head} tabIndex={-1}>{t("prefs.title")}</h1>
      </header>
      <div className="pf-panel">
        <nav className="pf-nav" aria-label={t("prefs.title")}>
          {panes.map((x) => (
            <button key={x.id} type="button" aria-current={pane === x.id ? "page" : undefined} onClick={() => setPane(x.id)}>{x.name}</button>
          ))}
        </nav>
        <main>
          {/* a phone has them all, one after another; a wider screen the one picked at the side */}
          {panes.map((x) => (
            <section key={x.id} className={pane === x.id ? "pf-pane on" : "pf-pane"} aria-labelledby={`pf-${x.id}`}>
              <h2 id={`pf-${x.id}`}>{x.name}</h2>
              {x.body}
            </section>
          ))}
        </main>
      </div>
    </div>
  );
}
