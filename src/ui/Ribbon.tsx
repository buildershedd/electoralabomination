// Aero's Windows 7 ribbon parts: the application button and its menu, the Quick Access Toolbar in
// the title bar, and the View tab. The icons are drawn here, in the spirit of the era, not copied.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { resimulate, undo, useApp } from "../state/store.ts";
import { whenPicturesReady } from "../state/pictures.ts";
import { saveScenarioFile } from "./scenarioFile.ts";
import { t } from "../i18n/core.ts";
import { DarkToggle, LangPick, ScriptToggles, SoundToggle, ThemePickSelect } from "./Display.tsx";
import { openWizard } from "./Wizard.tsx";
import { openInfobox } from "./Infobox.tsx";
import { openBorders } from "./Borders.tsx";
import { useGeo } from "../state/geostore.ts";

const svg = (body: ReactNode, size = 16) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    {body}
  </svg>
);

/** a ribbon icon: a Farm-Fresh icon (FatCow, CC BY 3.0) set as a CSS variable in themes-win.css */
const ico = (name: string, small?: string) => (size = 16) => (
  <span className="rib-ico" aria-hidden="true" style={{ width: size, height: size, backgroundImage: `var(--ico-${size <= 16 && small ? small : name})` }} />
);

/** the icons: the application button's page is drawn here; the rest are the icon set's */
export const RIB_ICON = {
  doc: (s?: number) =>
    svg(
      <>
        <path d="M7 3h13l6 6v20H7z" fill="#fff" stroke="#5a7ba6" strokeWidth="1.5" />
        <path d="M20 3v6h6" fill="#dbe8f7" stroke="#5a7ba6" strokeWidth="1.5" />
        <path d="M11 15h11M11 19h11M11 23h7" stroke="#8aa6c8" strokeWidth="1.5" />
      </>,
      s,
    ),
  save: ico("save", "save16"),
  open: ico("open"),
  link: ico("link"),
  reset: ico("reset"),
  undo: ico("undo", "undo16"),
  dice: ico("dice"),
  sliders: ico("sliders"),
  scales: ico("scales"),
  people: ico("stances"),
  credits: ico("credits"),
  infobox: ico("vcard", "vcard16"),
  borders: ico("mapedit", "mapedit16"),
  wizard: (s?: number) =>
    svg(
      <>
        <path d="M16 3l8 12H8z" fill="#3b78d8" stroke="#1d4c9e" strokeWidth="1.2" />
        <path d="M9 15h14v3.2H9z" fill="#f0d060" stroke="#a07820" strokeWidth="1" />
        <path d="M23.2 6.2l.9 1.8 2 .3-1.4 1.4.3 2-1.8-.9-1.8.9.3-2-1.4-1.4 2-.3z" fill="#ffe36b" />
      </>,
      s,
    ),
};

export interface AppMenuItem {
  id: string;
  label: string;
  icon: ReactNode;
  run: () => void;
  disabled?: boolean;
}

/** The blue application button at the start of the tabs, and the menu it drops down */
export function RibbonAppMenu({ items }: { items: AppMenuItem[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e instanceof MouseEvent && box.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <div className="rib-app" ref={box}>
      <button type="button" className="rib-app-btn" aria-haspopup="menu" aria-expanded={open} aria-label={t("rib.file")} title={t("rib.file")} onClick={() => setOpen(!open)}>
        {RIB_ICON.doc(16)}
        <span className="rib-app-arrow" aria-hidden="true" />
      </button>
      {open && (
        <div className="rib-app-menu" role="menu" aria-label={t("rib.file")}>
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
            <span className="rib-app-credit">Icons: Farm-Fresh Web Icons, FatCow (CC BY 3.0)</span>
          </div>
        </div>
      )}
    </div>
  );
}

/** The Quick Access Toolbar beside the title: Save and Undo */
export function Qat() {
  const canUndo = useApp((st) => st.past.length > 0);
  return (
    <div className="qat" role="toolbar" aria-label={t("rib.qat")}>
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

/** The View tab: Resimulate, Create infobox, Edit borders, language, theme, dark mode and sounds */
export function RibbonView() {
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
      </Group>
      <RibbonTools />
      <Group caption={t("disp.language")}>
        <LangPick bare />
        <ScriptToggles />
      </Group>
      <Group caption={t("disp.theme")} className="rib-stack">
        <ThemePickSelect bare />
        <DarkToggle />
        <SoundToggle />
      </Group>
    </div>
  );
}
