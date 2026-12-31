// Aero's main menu: the File page of the 2010 office suite, in an Aero window. The tabs lead to the page;
// on the left the commands; in the middle the maps and the template elections as documents; on the right the
// one picked, with Create under it. The icons are Aero's (public/icons/aero.css), the sheets of paper and
// the ribbon of blue in the corner are drawn in themes-platform.css.
import { useState, type ReactNode } from "react";
import { t, type Key } from "../i18n/core.ts";
import { whenPicturesReady } from "../state/pictures.ts";
import { RELEASE_VERSION } from "../state/release.ts";
import { useApp } from "../state/store.ts";
import { saveScenarioFile } from "./scenarioFile.ts";
import { setPrefs } from "../state/prefs.ts";
import { openTab } from "./Ballot.tsx";
import type { ElectionEntry } from "./ElectionGallery.tsx";
import { Logo } from "./Logo.tsx";
import { ReleaseList } from "./ReleaseNotes.tsx";
import { RIB_ICON } from "./Ribbon.tsx";

interface Props<C extends string> {
  choices: C[];
  sel: C;
  choose: (c: C) => () => void;
  go: (c: C) => void;
  nameOf: (c: C) => string;
  descOf: (c: C) => string;
  pic: (c: C, o?: { w?: number; h?: number }) => ReactNode;
  epic: (e: ElectionEntry, w: number, h: number) => ReactNode;
  elections: ElectionEntry[];
  startElection: (e: ElectionEntry) => void;
  importFile: () => void;
  onClose: () => void;
  prefs: ReactNode;
  links: ReactNode;
  note: ReactNode;
}
import { openDaily } from "../state/daily.ts";
import { openWeekly } from "../state/weekly.ts";

const exit = () => (globalThis as { eaWindow?: { close?: () => void } }).eaWindow?.close;

export function Backstage<C extends string>(p: Props<C>) {
  const [pane, setPane] = useState<"new" | "help" | "options">("new");
  const [query, setQuery] = useState("");
  const [tpl, setTpl] = useState<ElectionEntry | null>(null); // a template election, when one is picked instead of a map
  const president = useApp((s) => s.settings.chamber === "president");
  const tabs: [string, Key][] = [
    ["home", "rib.home"], ["rules", "rib.rules"], ["voters", "rib.voters"], ["parties", "tab.parties"],
    president ? ["tickets", "tab.tickets"] : ["leaders", "ld.leader"], ["view", "rib.view"],
  ];
  const found = p.elections.filter((e) => !query || `${e.title} ${e.sub}`.toLowerCase().includes(query.toLowerCase()));
  const pick = (c: C) => () => {
    setTpl(null);
    p.choose(c)();
  };
  const create = () => (tpl ? p.startElection(tpl) : p.go(p.sel));
  const nav = (id: typeof pane, label: string, icon?: ReactNode) => (
    <button type="button" className={`${icon ? "mm-bs-cmd" : ""}${pane === id ? " on" : ""}`} aria-current={pane === id} onClick={() => setPane(id)}>{icon}{label}</button>
  );
  /** a sheet of paper with a picture laid on it; `many` puts more sheets behind */
  const doc = (body: ReactNode, many = false, extra = "") => <span className={`mm-bs-doc${many ? " many" : ""}${extra}`}>{body}</span>;
  const quit = exit();

  return (
    <div className="mm-bs-win">
      <div className="mm-bs-title"><Logo form="arch" size={18} />{t("menu.title")}</div>
      <div className="mm-bs-tabs">
        <span className="mm-bs-file" aria-current="page">{t("rib.file")}</span>
        {tabs.map(([id, label]) => (
          <button key={id} type="button" onClick={() => { openTab(id); setPrefs({ panel: true }); p.onClose(); }}>{t(label)}</button>
        ))}
        <button type="button" className="mm-bs-help" aria-label={t("ms.help")} title={t("ms.help")} onClick={() => setPane("help")}>{RIB_ICON.help(16)}</button>
      </div>
      <div className="mm-bs-body">
        <nav className="mm-bs-nav" aria-label={t("menu.title")}>
          <button type="button" className="mm-bs-cmd" onClick={() => void whenPicturesReady().catch(() => {}).then(saveScenarioFile)}>{RIB_ICON.save(16)}{t("ms.save")}</button>
          <button type="button" className="mm-bs-cmd" onClick={p.importFile}>{RIB_ICON.menuOpen(16)}{t("ms.open")}</button>
          <button type="button" className="mm-bs-cmd" onClick={openDaily}>{RIB_ICON.menuOpen(16)}{t("daily.title")}</button>
          <button type="button" className="mm-bs-cmd" onClick={openWeekly}>{RIB_ICON.menuOpen(16)}{t("wk.title")}</button>
          {nav("new", t("ms.new"))}
          {nav("help", t("ms.help"))}
          {nav("options", t("ms.options"), RIB_ICON.gear(16))}
          {quit && <button type="button" className="mm-bs-cmd" onClick={() => quit()}>{RIB_ICON.exit(16)}{t("ms.exit")}</button>}
        </nav>
        {pane === "options" ? (
          <section className="mm-bs-main mm-bs-options">
            <h2 className="mm-bs-head">{t("ms.options")}</h2>
            {p.prefs}
          </section>
        ) : pane === "help" ? (
          <section className="mm-bs-main mm-bs-options">
            <h2 className="mm-bs-head">{t("ms.help")}</h2>
            <div className="mm-bs-links">{p.links}</div>
            <h2 className="mm-bs-head">{t("rel.title")}</h2>
            <p>{t("rel.version", { version: RELEASE_VERSION })}</p>
            <ReleaseList />
          </section>
        ) : (
          <>
            <section className="mm-bs-main">
              <h2 className="mm-bs-head">{t("ms.available")}</h2>
              <div className="mm-bs-path" aria-hidden="true">
                <i className="mm-bs-arrow" /><i className="mm-bs-arrow next" />
                {RIB_ICON.home(16)}
                <span>{t("ms.home")}</span>
              </div>
              <div className="mm-bs-grid" role="listbox" aria-label={t("menu.choose")}>
                {p.choices.map((c) => (
                  <button key={c} type="button" role="option" aria-selected={!tpl && p.sel === c} data-picked={!tpl && p.sel === c} className={`mm-bs-tpl${!tpl && p.sel === c ? " on" : ""}`} onClick={pick(c)} onDoubleClick={() => p.go(c)}>
                    {doc(p.pic(c, { w: 58, h: 40 }), c === "custom", c === "custom" ? " new" : "")}
                    <span>{p.nameOf(c)}</span>
                  </button>
                ))}
                <button type="button" className="mm-bs-tpl" onClick={p.importFile}>
                  {doc(RIB_ICON.menuOpen(48), false, " folder")}
                  <span>{t("menu.import")}</span>
                </button>
              </div>
              <form
                className="mm-bs-section"
                onSubmit={(e) => {
                  e.preventDefault();
                  (e.currentTarget.nextElementSibling?.querySelector("button") as HTMLElement | null)?.focus();
                }}
              >
                <span>{t("eg.button")}</span>
                <input type="search" value={query} placeholder={t("ms.searchShort")} aria-label={t("eg.button")} onChange={(e) => setQuery(e.target.value)} />
                <button type="submit" aria-label={t("ms.searchShort")} title={t("ms.searchShort")} />
              </form>
              <div className="mm-bs-grid" role="listbox" aria-label={t("eg.button")}>
                {found.map((e) => (
                  <button key={e.key} type="button" role="option" aria-selected={tpl?.key === e.key} className={`mm-bs-tpl${tpl?.key === e.key ? " on" : ""}`} onClick={() => setTpl(e)} onDoubleClick={() => p.startElection(e)}>
                    {doc(p.epic(e, 58, 40), true)}
                    <span>{e.title}</span>
                  </button>
                ))}
              </div>
            </section>
            <aside className="mm-bs-preview">
              <h2>{tpl ? tpl.title : p.nameOf(p.sel)}</h2>
              <div className="mm-bs-page">
                {tpl ? <div key={tpl.key}>{p.epic(tpl, 196, 134)}</div> : <div key={p.sel}>{p.pic(p.sel, { w: 196, h: 134 })}</div>}
                <p>{tpl ? tpl.sub : p.descOf(p.sel)}</p>
              </div>
              <button type="button" className="mm-bs-create" onClick={create}>
                {RIB_ICON.page(32)}
                <span>{t("ms.create")}</span>
              </button>
            </aside>
          </>
        )}
      </div>
      {p.note}
    </div>
  );
}
