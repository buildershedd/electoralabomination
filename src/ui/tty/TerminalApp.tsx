// The Terminal theme as a whole: a text console. A status line along the top, the command line on the
// left (everything the rest of the page does is a command there), the map drawn in ASCII on the right,
// and the function keys along the bottom. Click a place on the map to look it up.
import { useContext, useEffect, type ReactNode } from "react";
import { localParty, t } from "../../i18n/core.ts";
import { useApp } from "../../state/store.ts";
import { RunCtx } from "../context.ts";
import Cli from "../Cli.tsx";
import { chamberName } from "../util.ts";
import AsciiMap, { ascii } from "./AsciiMap.tsx";
import Frame from "./Frame.tsx";
import { setPane, ttyRun, usePane, useZoom, type TtyPane } from "./ttyState.ts";
import { warmKeys } from "./keys.ts";
import { setScanlines, useScanlines } from "./scanlines.ts";
import { vgaPair } from "../../theme/themes.ts";
import { hiddenFor, useMystery } from "../../state/mystery.ts";
import { TtyLiveClock } from "../live/LiveBar.tsx";
import Ballot from "../Ballot.tsx";

// every key types its command out, so you see (and hear) what it does
const KEYS: { k: string; label: Parameters<typeof t>[0]; cmd: string }[] = [
  { k: "F1", label: "tty.help", cmd: "help" },
  { k: "F2", label: "tty.results", cmd: "results" },
  { k: "F3", label: "tty.setup", cmd: "edit" },
  { k: "F4", label: "tty.canvass", cmd: "canvass" },
  { k: "F5", label: "tty.resim", cmd: "resim" },
  { k: "F6", label: "wiz.open", cmd: "setup" },
  { k: "F7", label: "prefs.title", cmd: "prefs" },
  { k: "F8", label: "tty.undo", cmd: "undo" },
  { k: "F9", label: "tty.reset", cmd: "reset" },
  { k: "F10", label: "menu.choose", cmd: "menu" },
  { k: "Esc", label: "tty.back", cmd: "zoom out" },
];

/** the consoles: the command line does everything, and these are the page's own forms and map for what is easier seen */
const PANES: [TtyPane, Parameters<typeof t>[0] | null][] = [["tty", null], ["settings", "lay.settings"], ["map", "map.region"], ["seats", "rd.seats"]];

export default function TerminalApp({ parts }: { parts: { live: ReactNode; extras: ReactNode; map: ReactNode; seats: ReactNode } }) {
  const pane = usePane();
  const info = useContext(RunCtx);
  const s = useApp((st) => st.settings);
  const zoom = useZoom();
  const r = info.run;
  const mystery = useMystery();
  const hidden = s.chamber === "president" && !info.live && hiddenFor(mystery, info.key);
  useEffect(() => {
    void warmKeys();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // a window over the page, or a list open in it, has the keys to itself
      if (e.defaultPrevented || document.querySelector('[role="dialog"], dialog[open], .pf')) return;
      const n = e.altKey && /^F[1-4]$/.test(e.key) ? Number(e.key[1]) : 0;
      if (n) {
        e.preventDefault();
        return setPane(PANES[n - 1][0]);
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape" && pane !== "tty") {
        e.preventDefault();
        return setPane("tty");
      }
      const key = KEYS.find((x) => x.k === e.key || (x.k === "Esc" && e.key === "Escape"));
      if (!key) return;
      e.preventDefault();
      ttyRun(key.cmd);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pane]);
  const order = r.parties.map((_, j) => j).filter((j) => r.totals[j] > 0).sort((a, b) => r.totals[b] - r.totals[a]);
  const scan = useScanlines();
  return (
    <div className="tty-app">
      <header className="tty-status">
        <span className="tty-title">{ascii(t("app.title"))}</span>
        <span>{ascii(chamberName(s))}</span>
        <TtyLiveClock />
        {hidden && <span>{ascii(t("mys.hiddenTitle"))}</span>}
        {!hidden && order.slice(0, 6).map((j) => (
          <span key={j} style={{ color: vgaPair(r.parties[j].color)[0] }}>
            {localParty(r.parties[j]).short} {r.totals[j]}
            {r.totals[j] >= r.majority ? " *" : ""}
          </span>
        ))}
        <span className="tty-need">{ascii(t("app.needed", { n: r.majority }))}</span>
      </header>
      <nav className="tty-tabs" aria-label={t("prefs.layout")}>
        {PANES.map(([id, label], i) => (
          <button key={id} type="button" aria-current={pane === id ? "page" : undefined} onClick={() => setPane(id)}>
            {i + 1}:{label ? ascii(t(label)) : "tty1"}
          </button>
        ))}
      </nav>
      {pane !== "tty" && (
        <main className={`tty-page is-${pane}`}>
          {pane === "settings" ? <Ballot mode="tabs" /> : pane === "map" ? <>{parts.live}{parts.extras}{parts.map}</> : parts.seats}
        </main>
      )}
      {/* the command line keeps what was typed while another console is up */}
      <main className="tty-panes" hidden={pane !== "tty"}>
        <Frame title="tty1" className="tty-cli-frame" label={t("ballot.label")}>
          <Cli app />
        </Frame>
        <Frame title={ascii(zoom ? (r.entities.find((e) => e.id === zoom)?.name ?? zoom) : t("map.region"))} className="tty-map" label={t("map.region")}>
          <AsciiMap run={r} settings={s} zoom={zoom} hidden={hidden} onPick={(id) => ttyRun(`state ${id}`)} />
          <div className="tty-legend">{`# >=20  % >=10  + >=5  : <5 ${ascii(t("tty.marginPts"))}`}</div>
        </Frame>
      </main>
      <footer className="tty-keys">
        {KEYS.map((x) => (
          <button key={x.k} type="button" onClick={() => ttyRun(x.cmd)}>
            <b>{x.k}</b>
            {ascii(t(x.label))}
          </button>
        ))}
        <button type="button" className="tty-scan" aria-pressed={scan} onClick={() => setScanlines(!scan)}>
          <b>{scan ? "[x]" : "[ ]"}</b>
          {ascii(t("tty.scanlines"))}
        </button>
        <span className="tty-leave">{ascii(t("tty.leave"))}</span>
        <a className="tty-dl" href="https://github.com/buildershedd/electoralabomination/releases" target="_blank" rel="noopener noreferrer">{ascii(t("dl.releases"))}</a>
      </footer>
    </div>
  );
}
