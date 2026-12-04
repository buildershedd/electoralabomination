// Aero's Windows 7 ribbon parts: the application button and its menu, the Quick Access Toolbar in
// the title bar, and the View tab. The icons are drawn here, in the spirit of the era, not copied.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { resimulate, undo, useApp } from "../state/store.ts";
import { whenPicturesReady } from "../state/pictures.ts";
import { saveScenarioFile } from "./scenarioFile.ts";
import { t } from "../i18n/core.ts";
import { DarkToggle, LangPick, SoundToggle, ThemePickSelect } from "./Display.tsx";

const svg = (body: ReactNode, size = 16) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    {body}
  </svg>
);

/** small and large icons: a document, a floppy disk, a folder, a chain link, a reset arrow, an undo arrow, dice */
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
  save: (s?: number) =>
    svg(
      <>
        <rect x="4" y="4" width="24" height="24" rx="2" fill="#3b6fc4" stroke="#1f4688" strokeWidth="1.5" />
        <rect x="9" y="4" width="14" height="9" fill="#e9eef5" stroke="#1f4688" strokeWidth="1" />
        <rect x="18" y="6" width="3" height="5" fill="#3b6fc4" />
        <rect x="8" y="17" width="16" height="11" fill="#fff" stroke="#1f4688" strokeWidth="1" />
        <path d="M11 21h10M11 24h10" stroke="#9fb3cf" strokeWidth="1.2" />
      </>,
      s,
    ),
  open: (s?: number) =>
    svg(
      <>
        <path d="M3 8h9l3 3h12v15H3z" fill="#f2c94c" stroke="#b8862b" strokeWidth="1.5" />
        <path d="M3 26l4-11h23l-4 11z" fill="#f8dc7c" stroke="#b8862b" strokeWidth="1.5" />
      </>,
      s,
    ),
  link: (s?: number) =>
    svg(
      <g fill="none" stroke="#3a6db5" strokeWidth="3" strokeLinecap="round">
        <path d="M14 18a5 5 0 0 0 7 0l5-5a5 5 0 0 0-7-7l-2 2" />
        <path d="M18 14a5 5 0 0 0-7 0l-5 5a5 5 0 0 0 7 7l2-2" />
      </g>,
      s,
    ),
  reset: (s?: number) =>
    svg(
      <>
        <path d="M25 16a9 9 0 1 1-3-6.7" fill="none" stroke="#2f8a3a" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M18 4l6 5-7 3z" fill="#2f8a3a" />
      </>,
      s,
    ),
  undo: (s?: number) =>
    svg(
      <>
        <path d="M10 13h11a6 6 0 0 1 0 12h-6" fill="none" stroke="#2c5aa0" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M4 13l8-7v14z" fill="#2c5aa0" />
      </>,
      s,
    ),
  sliders: (s?: number) =>
    svg(
      <>
        {[8, 16, 24].map((y, i) => (
          <g key={y}>
            <path d={`M4 ${y}h24`} stroke="#6f86a6" strokeWidth="2" strokeLinecap="round" />
            <rect x={[18, 8, 14][i] - 3} y={y - 4} width="6" height="8" rx="1.5" fill="#fff" stroke="#2c5aa0" strokeWidth="1.6" />
          </g>
        ))}
      </>,
      s,
    ),
  scales: (s?: number) =>
    svg(
      <>
        <path d="M16 4v23M8 27h16M5 9h22" stroke="#6b5a2e" strokeWidth="2" strokeLinecap="round" />
        <path d="M5 9l-3 8h6zM27 9l-3 8h6z" fill="#f2c94c" stroke="#9c7a1e" strokeWidth="1.2" strokeLinejoin="round" />
        <circle cx="16" cy="4" r="2" fill="#9c7a1e" />
      </>,
      s,
    ),
  people: (s?: number) =>
    svg(
      <>
        <circle cx="11" cy="10" r="4.5" fill="#5b8fd6" stroke="#2c5aa0" strokeWidth="1.2" />
        <path d="M3 26c0-5 3.6-8 8-8s8 3 8 8z" fill="#5b8fd6" stroke="#2c5aa0" strokeWidth="1.2" />
        <circle cx="22" cy="11" r="4" fill="#e07a5f" stroke="#a54a32" strokeWidth="1.2" />
        <path d="M16 26c0-4.5 2.7-7.5 6-7.5s7 3 7 7.5z" fill="#e07a5f" stroke="#a54a32" strokeWidth="1.2" />
      </>,
      s,
    ),
  dice: (s?: number) =>
    svg(
      <>
        <rect x="4" y="4" width="24" height="24" rx="5" fill="#fff" stroke="#5a7ba6" strokeWidth="1.8" />
        {[
          [10, 10],
          [22, 10],
          [16, 16],
          [10, 22],
          [22, 22],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="2.4" fill="#c0392b" />
        ))}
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

/** The View tab: Resimulate, language, theme, dark mode and sounds */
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
      <Group caption={t("disp.language")}>
        <LangPick bare />
      </Group>
      <Group caption={t("disp.theme")} className="rib-stack">
        <ThemePickSelect bare />
        <DarkToggle />
        <SoundToggle />
      </Group>
    </div>
  );
}
