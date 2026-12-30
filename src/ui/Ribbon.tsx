// Aero's Windows 7 ribbon parts: the File tab and its menu, the Quick Access Toolbar in
// the title bar, the caption buttons and the View tab. The icons are pictures from public/icons/aero.css
// (whose they are: tools/icons/aero/SOURCES.md).
import { openFeed } from "./feed/open.ts";
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { resimulate, undo, useApp } from "../state/store.ts";
import { whenPicturesReady } from "../state/pictures.ts";
import { saveScenarioFile } from "./scenarioFile.ts";
import { usePopFocus } from "./popFocus.ts";
import { t } from "../i18n/core.ts";
import { Logo } from "./Logo.tsx";
import { openPreferences } from "./Preferences.tsx";
import { openWizard } from "./Wizard.tsx";
import { MysteryToggle } from "./Mystery.tsx";
import { openNight } from "./night/Night.tsx";
import { useLive } from "./live/live.ts";
import { toggleLive } from "./live/LiveBar.tsx";
import { RunCtx } from "./context.ts";
import { openInfobox } from "./Infobox.tsx";
import { openSimulate, simulateNote } from "./Simulate.tsx";
import { openBorders } from "./Borders.tsx";
import { useGeo } from "../state/geostore.ts";

/** one of Aero's icons, by its name in public/icons/aero.css; `small` is its 16-pixel drawing; `rb` is the same
 *  thing's icon on the other themes' ribbon (public/icons/ribbon) */
const ico = (name: string, small?: string, rb?: string) => (size = 16) => (
  <span className="rib-ico" aria-hidden="true" style={{ width: size, height: size, backgroundImage: `var(--ico-${size <= 16 && small ? small : name})`, ["--rb" as string]: `var(--rb-${rb ?? name})` }} />
);

export const RIB_ICON = {
  save: ico("save", "save16"),
  open: ico("open"),
  link: ico("link"),
  reset: ico("reset"),
  undo: ico("undo", "undo16"),
  dice: ico("seal", undefined, "resim"),
  seats: ico("seats", undefined, "sim"),
  elections: ico("ballotbox", undefined, "elections"),
  map: ico("map"),
  clock: ico("clock"),
  plus: ico("plus"),
  sliders: ico("sliders", "sliders16", "prefs"),
  scales: ico("scales"),
  people: ico("stances"),
  credits: ico("credits", "credits16"),
  infobox: ico("infobox"),
  borders: ico("mapedit", undefined, "borders"),
  // the main menu's (Backstage.tsx)
  menuOpen: ico("folder", "open16"),
  page: ico("doc", "doc16"),
  gear: ico("gear16"),
  home: ico("home16"),
  exit: ico("exit16"),
  help: ico("help16"),
};

export interface AppMenuItem {
  id: string;
  label: string;
  icon: ReactNode;
  run: () => void;
  disabled?: boolean;
}

/** The blue File tab at the start of the tabs, the same as the main menu's (Backstage.tsx), and the menu it drops down */
export function RibbonAppMenu({ items }: { items: AppMenuItem[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      const t = e.target as Node;
      if (e instanceof MouseEvent && (box.current?.contains(t) || menu.current?.contains(t))) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  useLayoutEffect(() => {
    if (!open) return;
    const el = menu.current;
    const anchor = box.current;
    if (!el || !anchor) return;
    const place = () => {
      const b = anchor.getBoundingClientRect();
      el.style.top = `${Math.round(b.bottom)}px`;
      el.style.left = `${Math.round(Math.max(8, Math.min(b.left, window.innerWidth - el.offsetWidth - 8)))}px`;
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);
  const shut = useCallback(() => setOpen(false), []);
  usePopFocus(open, menu, box, shut);
  return (
    <div className="rib-app" ref={box}>
      <button type="button" className="rib-app-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {t("rib.file")}
      </button>
      {open && createPortal(
        <div className="rib-app-menu" ref={menu} role="menu" aria-label={t("rib.file")} style={{ position: "fixed", zIndex: 80, right: "auto" }}>
          <div className="rib-app-items">
            {items.map((x) => (
              <button
                key={x.id}
                type="button"
                role="menuitem"
                disabled={x.disabled}
                onClick={() => {
                  setOpen(false);
                  x.run();
                }}
              >
                {x.icon}
                <span>{x.label}</span>
              </button>
            ))}
          </div>
          <div className="rib-app-side" aria-hidden="true">
            <p>{t("app.title")}</p>
            <span>{t("file.drop")}</span>
            <span className="rib-app-credit">Icons: Microsoft (MIT), Farm-Fresh Web Icons by FatCow (CC BY 3.0), Oxygen by KDE (LGPL 3)</span>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

/** The Quick Access Toolbar beside the title: Save and Undo */
export function Qat() {
  const canUndo = useApp((st) => st.past.length > 0);
  return (
    <div className="qat" role="toolbar" aria-label={t("rib.qat")}>
      <Logo size={18} className="qat-icon" />
      <button type="button" title={t("file.save")} aria-label={t("file.save")} onClick={() => void whenPicturesReady().catch(() => {}).then(saveScenarioFile)}>
        {RIB_ICON.save(16)}
      </button>
      <button type="button" title={t("foot.undo")} aria-label={t("foot.undo")} disabled={!canUndo} onClick={undo}>
        {RIB_ICON.undo(16)}
      </button>
      <button type="button" className="qat-wiz" title={t("wiz.open")} onClick={openWizard}>
        {RIB_ICON.sliders(16)}
        <span>{t("wiz.open")}</span>
      </button>
    </div>
  );
}

/** The window's caption buttons in a browser: full screen, and the X leaves the map for the main menu. The desktop app has its own (WindowChrome.tsx). */
export function CaptionButtons() {
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  if ("eaWindow" in globalThis) return null;
  const can = typeof document !== "undefined" && document.fullscreenEnabled;
  const fullLabel = t(full ? "mv.fullOff" : "mv.fullOn");
  return (
    <div className="cap-btns">
      <span className="cap-min" aria-hidden="true" />
      <button type="button" className="cap-max" disabled={!can} aria-label={fullLabel} title={fullLabel} onClick={() => void (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})} />
      <button type="button" className="cap-close" aria-label={t("menu.choose")} title={t("menu.choose")} onClick={() => window.dispatchEvent(new Event("ea:mainmenu"))} />
    </div>
  );
}

/** The arrows at the band's ends while there is more of the ribbon that way, as on a narrow Windows 7 window */
export function RibbonScroll({ tab }: { tab: string }) {
  const me = useRef<HTMLSpanElement>(null);
  const [more, setMore] = useState({ back: false, on: false });
  useEffect(() => {
    const band = me.current?.previousElementSibling as HTMLElement | null;
    if (!band) return;
    const look = () => {
      const at = Math.abs(band.scrollLeft);
      const back = at > 2;
      const on = at < band.scrollWidth - band.clientWidth - 2;
      setMore((m) => (m.back === back && m.on === on ? m : { back, on }));
    };
    band.scrollTo({ left: 0 });
    look();
    const size = new ResizeObserver(look);
    size.observe(band);
    for (const c of band.children) size.observe(c);
    band.addEventListener("scroll", look, { passive: true });
    return () => {
      size.disconnect();
      band.removeEventListener("scroll", look);
    };
  }, [tab]);
  const go = (dir: number) => {
    const band = me.current?.previousElementSibling as HTMLElement;
    const way = getComputedStyle(band).direction === "rtl" ? -dir : dir;
    band.scrollBy({ left: way * band.clientWidth * 0.7, behavior: "smooth" });
  };
  // the keyboard reaches everything in the band already: these are for a pointer or a finger
  return (
    <span ref={me} aria-hidden="true">
      {more.back && <button type="button" tabIndex={-1} aria-hidden="true" className="rib-more back" onClick={() => go(-1)} />}
      {more.on && <button type="button" tabIndex={-1} aria-hidden="true" className="rib-more" onClick={() => go(1)} />}
    </span>
  );
}

/** One ribbon group: its controls, and its name underneath */
function Group({ caption, children, className = "" }: { caption: string; children: ReactNode; className?: string }) {
  return (
    <div className={`rib-group ${className}`} role="group" aria-label={caption}>
      <div className="rib-group-body">{children}</div>
      <div className="rib-caption">{caption}</div>
    </div>
  );
}

/** Create infobox and Edit borders: under the results on other themes, a ribbon group here */
function RibbonTools() {
  const g = useGeo();
  return (
    <Group caption={t("rib.tools")}>
      <button type="button" className="rib-large" onClick={openInfobox}>
        {RIB_ICON.infobox(32)}
        <span>{t("ib.button")}</span>
      </button>
      <button type="button" className="rib-large" disabled={g.status !== "ready"} onClick={openBorders}>
        {RIB_ICON.borders(32)}
        <span>{t("bd.button")}</span>
      </button>
    </Group>
  );
}

/** The Home tab's last group, for the presidency: the two election nights, and Mystery */
export function RibbonNight() {
  const { on } = useLive();
  return (
    <div className="contest rib-night">
      <Group caption={t("nb.show")}>
        <button type="button" className="rib-large" title={t("nb.watchNote")} onClick={openNight}>
          <span className="rib-go" aria-hidden="true">➜</span>
          <span>{t("nb.watch")}</span>
        </button>
        <button type="button" className="rib-large" title={t("live.openNote")} aria-pressed={on} onClick={() => toggleLive(on)}>
          {RIB_ICON.clock(32)}
          <span>{t(on ? "live.leave" : "live.open")}</span>
        </button>
        <button type="button" className="rib-large" onClick={openFeed}>
          {RIB_ICON.clock(32)}
          <span>{t("feed.title")}</span>
        </button>
        <MysteryToggle />
      </Group>
    </div>
  );
}

/** The View tab: Resimulate, Create infobox, Edit borders and Preferences */
export function RibbonView() {
  const { key } = useContext(RunCtx);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const id = setTimeout(() => setDone(false), 1800);
    return () => clearTimeout(id);
  }, [done]);
  return (
    <div className="contest rib-view" id="c-view" role="tabpanel" aria-labelledby="tab-view">
      <Group caption={t("rib.results")}>
        <button
          type="button"
          className="rib-large"
          title={t("view.resimTitle")}
          onClick={() => {
            resimulate();
            setDone(true);
          }}
        >
          {RIB_ICON.dice(32)}
          <span>{t(done ? "view.resimDone" : "view.resim")}</span>
        </button>
        <button type="button" className="rib-large" title={simulateNote()} onClick={() => openSimulate(key)}>
          {RIB_ICON.seats(32)}
          <span>{t("sim.button")}</span>
        </button>
      </Group>
      <RibbonTools />
      <Group caption={t("prefs.look")}>
        <button type="button" className="rib-large" onClick={openPreferences}>
          {RIB_ICON.sliders(32)}
          <span>{t("prefs.title")}</span>
        </button>
      </Group>
    </div>
  );
}
