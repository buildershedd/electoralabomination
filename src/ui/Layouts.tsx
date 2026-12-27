// The layouts any theme can have (theme/layouts.ts): the page's parts in Ribbon's, Classic's, a Mac window's or the
// Ballot's arrangement. Their classes are their own (layouts.css), so a theme's rules for its own arrangement don't
// reach them, while its colours, type and controls do.
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { resimulate, undo, useApp } from "../state/store.ts";
import { whenPicturesReady } from "../state/pictures.ts";
import { setPrefs, usePrefs } from "../state/prefs.ts";
import type { LayoutId } from "../theme/layouts.ts";
import { t } from "../i18n/core.ts";
import Ballot from "./Ballot.tsx";
import { Ico } from "./Ico.tsx";
import { Logo } from "./Logo.tsx";
import { CommandLayout } from "./Command.tsx";
import { NeoLayout } from "./Neo.tsx";
import { PrefsButton } from "./Preferences.tsx";
import { saveScenarioFile } from "./scenarioFile.ts";
import { openWizard } from "./Wizard.tsx";

export interface Parts {
  head: ReactNode;
  tickets: ReactNode;
  extras: ReactNode;
  map: ReactNode;
  chamber: ReactNode;
  tools: ReactNode;
  about: ReactNode;
  live: ReactNode;
  /** the headline alone, for a layout that sets it its own way; null while the result is hidden */
  say: { title: string; sub: string } | null;
  /** the seats in a thin bar */
  seats: ReactNode;
}

const phone = typeof matchMedia === "function" ? matchMedia("(max-width: 859.98px)") : null;
/** a screen for one column: every layout has its phone version */
const usePhone = () =>
  useSyncExternalStore(
    (f) => {
      phone?.addEventListener("change", f);
      return () => phone?.removeEventListener("change", f);
    },
    () => !!phone?.matches,
    () => false,
  );

const Title = () => (
  <div className="lay-title">
    <Logo form="arch" size={36} />
    <h1>{t("app.title")}</h1>
  </div>
);

/** `panel`: the button that shows and hides the settings, where the layout has one */
function Commands({ panel = false }: { panel?: boolean }) {
  const shown = usePrefs().panel;
  return (
    <div className="lay-cmds">
      {panel && (
        <button type="button" className="ib-btn" aria-controls="ballot" aria-expanded={shown} onClick={() => setPrefs({ panel: !shown })}>
          <Ico n="panel" />{t(shown ? "view.hide" : "view.show")}
        </button>
      )}
      <button type="button" className="ib-btn" title={t("view.resimTitle")} onClick={resimulate}><Ico n="resim" />{t("view.resim")}</button>
      <button type="button" className="ib-btn" onClick={openWizard}><Ico n="setup" />{t("wiz.open")}</button>
      <PrefsButton className="ib-btn" />
    </div>
  );
}

function BallotLayout({ p, small }: { p: Parts; small: boolean }) {
  const shown = usePrefs().panel;
  return (
    <>
      <header className="lay-head"><Title /><Commands panel /></header>
      {p.live}
      {small && p.seats}
      <main className={shown ? "lay-main" : "lay-main alone"}>
        <div className="lay-a">{p.head}{p.tickets}{p.extras}{p.map}</div>
        {shown && <aside className="lay-side"><Ballot /></aside>}
        <div className="lay-b">{p.chamber}{p.tools}{p.about}</div>
      </main>
    </>
  );
}

function ClassicLayout({ p, small }: { p: Parts; small: boolean }) {
  const shown = usePrefs().panel;
  return (
    <>
      <header className="lay-head"><Title /><Commands panel /></header>
      {p.live}
      {/* a phone has the cards folded, or the results would be ten screens down */}
      {shown && <section className="lay-cards"><Ballot mode={small ? "accordion" : undefined} /></section>}
      {small && p.seats}
      <main className="lay-main">
        <div className="lay-a">{p.head}{p.tickets}{p.extras}{p.map}</div>
        <div className="lay-b">{p.chamber}{p.tools}{p.about}</div>
      </main>
    </>
  );
}

function RibbonLayout({ p, small }: { p: Parts; small: boolean }) {
  const canUndo = useApp((st) => st.past.length > 0);
  return (
    <>
      <header className="lay-head">
        <Title />
        <div className="lay-cmds">
          <button type="button" className="ib-btn" onClick={() => void whenPicturesReady().catch(() => {}).then(saveScenarioFile)}><Ico n="save" />{t("ms.save")}</button>
          <button type="button" className="ib-btn" disabled={!canUndo} onClick={undo}><Ico n="undo" />{t("foot.undo")}</button>
          <button type="button" className="ib-btn" title={t("view.resimTitle")} onClick={resimulate}><Ico n="resim" />{t("view.resim")}</button>
          <button type="button" className="ib-btn" onClick={openWizard}><Ico n="setup" />{t("wiz.open")}</button>
          <PrefsButton className="ib-btn" />
        </div>
      </header>
      {!small && <Ballot />}
      {p.live}
      <main className="lay-main">
        <div className="lay-a">{p.head}{p.tickets}{p.map}</div>
        <div className="lay-b">{p.chamber}{p.about}</div>
      </main>
      {/* on a phone it is Office's: the tabs at the foot of the screen, the open one's commands over them */}
      {small && <Ballot />}
    </>
  );
}

type Pane = "map" | "settings" | "results";
function MacLayout({ p, small }: { p: Parts; small: boolean }) {
  const shown = usePrefs().panel;
  const [pane, setPane] = useState<Pane>("map");
  const [inspector, setInspector] = useState(true);
  const side = small ? pane === "settings" : shown;
  const results = small ? pane === "results" : inspector;
  const middle = !small || pane === "map";
  const tab = (id: Pane, label: string, ico: string) => (
    <button key={id} type="button" role="tab" aria-selected={pane === id} onClick={() => setPane(id)}><Ico n={ico} /><span>{label}</span></button>
  );
  return (
    <>
      <header className="lay-head">
        <Title />
        <Commands panel={!small} />
        {!small && <button type="button" className="ib-btn lay-insp" aria-expanded={inspector} onClick={() => setInspector(!inspector)}><Ico n="seats" />{t("page.results")}</button>}
      </header>
      {p.live}
      <main className={`lay-main${side ? "" : " no-side"}${results ? "" : " no-insp"}`}>
        {side && <aside className="lay-side" aria-label={t("lay.settings")}><Ballot /></aside>}
        {middle && <div className="lay-a">{p.head}{p.tickets}{p.extras}{p.map}</div>}
        {results && <aside className="lay-b" aria-label={t("page.results")}>{p.chamber}{p.tools}{p.about}</aside>}
      </main>
      {small && (
        <nav className="lay-tabs" role="tablist" aria-label={t("prefs.layout")}>
          {tab("map", t("map.region"), "flat")}
          {tab("settings", t("lay.settings"), "panel")}
          {tab("results", t("page.results"), "seats")}
        </nav>
      )}
    </>
  );
}

const DRAW: Partial<Record<LayoutId, (x: { p: Parts; small: boolean }) => ReactNode>> = { neo: NeoLayout, ballot: BallotLayout, classic: ClassicLayout, ribbon: RibbonLayout, mac: MacLayout, command: CommandLayout };

export function LayoutPage({ layout, parts }: { layout: LayoutId; parts: Parts }) {
  const small = usePhone();
  const Page = DRAW[layout]!;
  return (
    <div className={`lay lay-${layout}${small ? " small" : ""}`}>
      <Page p={parts} small={small} />
      <footer className="site-dl">
        <a href="https://github.com/buildershedd/electoralabomination/releases" target="_blank" rel="noopener noreferrer">{t("dl.releases")}</a>
      </footer>
    </div>
  );
}
