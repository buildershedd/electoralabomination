// The Command layout: the Terminal theme's arrangement for any theme. A status line, the command line down the left
// (tty/TerminalApp.tsx has the same one), the results beside it, and function keys that type their commands out.
import { useContext, useEffect } from "react";
import { localParty, t } from "../i18n/core.ts";
import { select, useApp } from "../state/store.ts";
import { useTheme } from "../state/prefs.ts";
import { hiddenFor, useMystery } from "../state/mystery.ts";
import { RunCtx } from "./context.ts";
import Cli from "./Cli.tsx";
import { TtyLiveClock } from "./live/LiveBar.tsx";
import { setPane, ttyRun, usePane, useZoom } from "./tty/ttyState.ts";
import Ballot from "./Ballot.tsx";
import { warmKeys } from "./tty/keys.ts";
import { chamberName, colorOf, fmt } from "./util.ts";
import { openWizard } from "./Wizard.tsx";
import type { Parts } from "./Layouts.tsx";

const KEYS: { k: string; label: Parameters<typeof t>[0]; cmd: string }[] = [
  { k: "F1", label: "tty.help", cmd: "help" },
  { k: "F2", label: "tty.results", cmd: "results" },
  { k: "F3", label: "tty.setup", cmd: "edit" },
  { k: "F4", label: "tty.canvass", cmd: "canvass" },
  { k: "F5", label: "tty.resim", cmd: "resim" },
  { k: "F6", label: "wiz.open", cmd: "" },
  { k: "F7", label: "prefs.title", cmd: "prefs" },
  { k: "F8", label: "tty.undo", cmd: "undo" },
  { k: "F9", label: "tty.reset", cmd: "reset" },
  { k: "F10", label: "menu.choose", cmd: "menu" },
];

/** a key with no command of its own opens Set up */
const press = (cmd: string) => (cmd ? ttyRun(cmd) : openWizard());

export function CommandLayout({ p, small }: { p: Parts; small: boolean }) {
  const info = useContext(RunCtx);
  const th = useTheme();
  const s = useApp((st) => st.settings);
  const picked = useApp((st) => st.selected);
  const zoom = useZoom();
  // the console on the left is the command line or the settings; the map and the seats always stand beside it
  const settings = usePane() === "settings";
  const mystery = useMystery();
  const r = info.run;
  const hidden = s.chamber === "president" && !info.live && hiddenFor(mystery, info.key);
  useEffect(() => {
    void warmKeys();
  }, []);
  // "zoom PA" opens the place on the map
  useEffect(() => {
    if (zoom) select(zoom);
    return () => select(null);
  }, [zoom]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = KEYS.find((x) => x.k === e.key);
      // Preferences and the windows over the page have keys of their own
      if (!key || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[role="dialog"], dialog[open], .pf')) return;
      e.preventDefault();
      press(key.cmd);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const order = r.parties.map((_, j) => j).filter((j) => r.totals[j] > 0).sort((a, b) => r.totals[b] - r.totals[a]);
  return (
    <>
      <header className="cmd-status">
        <h1>{t("app.title")}</h1>
        <span>{chamberName(s)}</span>
        <TtyLiveClock />
        {hidden && <span>{t("mys.hiddenTitle")}</span>}
        {!hidden && order.slice(0, 6).map((j) => (
          <span key={j} style={{ "--party": colorOf(r.parties[j], th.dark) } as React.CSSProperties}>
            <i aria-hidden="true" />
            {localParty(r.parties[j]).short} {fmt(r.totals[j])}
            {r.totals[j] >= r.majority ? " *" : ""}
          </span>
        ))}
        <span className="cmd-need">{t("app.needed", { n: r.majority })}</span>
      </header>
      <main className="cmd-panes">
        <section className="cmd-box cmd-con" aria-label={t("ballot.label")}>
          <nav className="cmd-tabs" aria-label={t("ballot.label")}>
            <button type="button" aria-current={settings ? undefined : "page"} onClick={() => setPane("tty")}>tty1</button>
            <button type="button" aria-current={settings ? "page" : undefined} onClick={() => setPane("settings")}>{t("lay.settings")}</button>
          </nav>
          {settings && <div className="cmd-set"><Ballot mode="tabs" /></div>}
          <div className="cmd-cli" hidden={settings}><Cli app rich /></div>
        </section>
        <section className="cmd-box cmd-view" aria-label={t("page.results")}>
          <h2 aria-hidden="true">{picked ? (r.entities.find((e) => e.id === picked)?.name ?? picked) : t("page.results")}</h2>
          <div className="cmd-scroll">
            {p.live}
            {p.head}
            {p.tickets}
            {p.extras}
            {p.map}
            {p.chamber}
            {p.tools}
            {p.about}
          </div>
        </section>
      </main>
      <footer className="cmd-keys">
        {KEYS.map((x) => (
          <button key={x.k} type="button" onClick={() => press(x.cmd)}>
            {!small && <b>{x.k}</b>}
            {t(x.label)}
          </button>
        ))}
        <a href="https://github.com/buildershedd/electoralabomination/releases" target="_blank" rel="noopener noreferrer">{t("dl.releases")}</a>
      </footer>
    </>
  );
}
