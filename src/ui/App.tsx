import { ExitPoll } from "./Issues.tsx";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { history, geo, provider, refresh, useGeo, wantFirst, TOTAL_STATES } from "../state/geostore.ts";
import { countOn, workBehind } from "./background.ts";
import MainMenu from "./MainMenu.tsx";
import { Logo, TabIcon } from "./Logo.tsx";
import WorldCanvas from "./WorldCanvas.tsx";
import { districtsAvailable, type Layer } from "./GeoMap.tsx";
import { useApp } from "../state/store.ts";
import { setUi, useUi } from "../state/hover.ts";
import { getRealDE, getRealUK, loadGeo } from "../state/geostore.ts";
import { RunCtx, sim, type RunInfo } from "./context.ts";
import type { RunResult } from "../engine/types.ts";
import Ballot from "./Ballot.tsx";
import Tally, { Headline, SeatBar } from "./Summary.tsx";
import StatePanel from "./StatePanel.tsx";
import Hemicycle from "./Hemicycle.tsx";
import Canvass from "./Canvass.tsx";
import { chamberName, colorOf } from "./util.ts";
import { withTickets } from "../engine/tickets.ts";
import TicketCards from "./Tickets.tsx";
import Coalition from "./Coalition.tsx";
import Crawl from "./Crawl.tsx";
import StatePage from "./StatePage.tsx";
import RacePicker from "./RacePicker.tsx";
import TtyBar from "./TtyBar.tsx";
import TerminalApp from "./tty/TerminalApp.tsx";
import RedmondApp from "./redmond/RedmondApp.tsx";
import { NightButton, NightLayer, useNightPick } from "./night/Night.tsx";
import { claimLive, liveHeadline, liveNight, liveRun, useLive, useLiveNow } from "./live/live.ts";
import { canSeeThrough } from "../theme/themes.ts";
import { LiveBar, LiveButton } from "./live/LiveBar.tsx";
import { NIGHT_END } from "../engine/night.ts";
import { hiddenFor, resultKey, revealMystery, setMystery, useMystery } from "../state/mystery.ts";
import { InfoboxButton, InfoboxLayer } from "./Infobox.tsx";
import { BordersButton, BordersLayer } from "./Borders.tsx";
import { localizeRun, t } from "../i18n/core.ts";
import { setPrefs, usePrefs, useTheme } from "../state/prefs.ts";
import { installScenarioDrop } from "./scenarioFile.ts";
import { Display, togglePanel } from "./Display.tsx";
import { Qat } from "./Ribbon.tsx";
import { WizardHost } from "./Wizard.tsx";
import { WindowChrome } from "./WindowChrome.tsx";
import { MapRefToggles } from "./mapref.tsx";
export { togglePanel };

/** Text with *italic* spans. */
function rich(s: string) {
  return s.split(/\*([^*]+)\*/).map((part, i) => (i % 2 ? <i key={i}>{part}</i> : part));
}

/** Mystery: keep the results hidden until election night is over */
function MysteryToggle() {
  const m = useMystery();
  return (
    <label className="mystery-toggle">
      <input type="checkbox" checked={m.on} onChange={(e) => setMystery(e.target.checked)} />
      <span>
        <b>{t("mys.label")}</b> <span className="night-note">{t("mys.note")}</span>
      </span>
    </label>
  );
}

/** what stands where the results would be while they're a mystery */
function Veil() {
  return (
    <section className="mystery-veil" aria-live="polite">
      <h2>{t("mys.hiddenTitle")}</h2>
      <p>{t("mys.hiddenBody")}</p>
      <button type="button" className="ib-btn" onClick={() => setMystery(false)}>
        {t("mys.show")}
      </button>
    </section>
  );
}

/** give the simulation the map once it has loaded */
function attachMap() {
  if (!geo || sim.geo) return;
  sim.geo = geo;
  sim.plans = provider;
  // 3.6: Germany's and Britain's real constituencies, for their templates on their maps
  const UK = new Set(["EN", "CW", "SL", "WL", "NI"]);
  sim.realDistricts = {
    count: (id) => (id.startsWith("DE") ? (getRealDE()?.count.get(id) ?? 0) : UK.has(id) ? (getRealUK()?.count.get(id) ?? 0) : 0),
    assign: (id) => (id.startsWith("DE") ? (getRealDE()?.assign.get(id) ?? null) : UK.has(id) ? (getRealUK()?.assign.get(id) ?? null) : null),
    nation: (id) => (UK.has(id) ? (getRealUK()?.nation.get(id) ?? null) : null),
  };
  sim.history = history;
  workBehind(sim, refresh);
}

/** the winning party's colour, for themes that tint the page with it (--win) */
function tintPage(r: RunResult, dark: boolean, hidden: boolean) {
  let j = -1;
  r.totals.forEach((v, k) => (j < 0 || v > r.totals[j] ? (j = k) : 0));
  const root = document.documentElement.style;
  if (!hidden && j >= 0 && r.totals[j] >= r.majority && r.totals[j] > 0) root.setProperty("--win", colorOf(r.parties[j], dark));
  else root.removeProperty("--win");
}

let lastNonce = 0;

// 3.6: the main menu opens with the app (not when a shared link opened a map)
export default function App() {
  const [menu, setMenu] = useState(() => !location.hash.slice(1));
  useEffect(() => {
    const open = () => setMenu(true);
    window.addEventListener("ea:mainmenu", open);
    return () => window.removeEventListener("ea:mainmenu", open);
  }, []);
  useEffect(installScenarioDrop, []);
  // each page starts at its top (a map picked from down the menu opened halfway down its page)
  const was = useRef(menu);
  useLayoutEffect(() => {
    if (was.current === menu) return;
    was.current = menu;
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [menu]);
  return (
    <>
      {menu ? <MenuPage onClose={() => setMenu(false)} /> : <MainPage />}
      <TabIcon />
    </>
  );
}

/** The main menu, a page of its own. No election is run behind it: that froze a phone for seconds as the app opened. */
function MenuPage({ onClose }: { onClose: () => void }) {
  const settings = useApp((s) => s.settings);
  // the world map the menu's own map picker draws on: nobody's results
  const info = useMemo<RunInfo>(() => {
    const run: RunResult = { parties: settings.parties, entities: [], totals: [], totalSeats: 0, majority: 1, votes: [], pending: 0 };
    return { run, base: run, settings, key: "menu", live: null };
  }, [settings]);
  return (
    <RunCtx.Provider value={info}>
      <MainMenu onClose={onClose} />
      <CountAhead />
    </RunCtx.Provider>
  );
}

/** Behind the main menu, once the map's files are in and the page is still: the places are counted a
 *  few at a time, so the map opens with its results (and the page takes the winner's tint). */
function CountAhead() {
  const settings = useApp((s) => s.settings);
  const nonce = useApp((s) => s.nonce);
  const g = useGeo();
  const th = useTheme();
  const mystery = useMystery();
  const ready = g.status === "ready" && g.precinctStates >= TOTAL_STATES;
  useEffect(() => {
    if (!ready) return;
    attachMap();
    let stop: () => void = () => undefined;
    const wait = setTimeout(() => {
      stop = countOn(sim, withTickets(settings), (run) => tintPage(run, th.dark, settings.chamber === "president" && hiddenFor(mystery, resultKey(settings, nonce))), true);
    }, 1200);
    return () => {
      clearTimeout(wait);
      stop();
    };
  }, [ready, settings, nonce, th, mystery]);
  return null;
}

function MainPage() {
  const settings = useApp((s) => s.settings);
  const nonce = useApp((s) => s.nonce);
  const g = useGeo();
  const prefs = usePrefs();
  const base = useMemo(() => {
    if (nonce !== lastNonce) {
      lastNonce = nonce;
      sim.reset();
    }
    if (g.status === "ready") attachMap();
    const eff = withTickets(settings);
    const run = sim.run(eff);
    const base = Object.keys(settings.tweaks).some((k) => settings.tweaks[k]) ? sim.run({ ...eff, tweaks: {} }, { count: false, budget: "shared" }) : run;
    return { run: localizeRun(run), base, settings, key: resultKey(settings, nonce), live: null };
  }, [settings, g.status, g.version, nonce, prefs.pinyin, prefs.inscription]);
  // places the run had no time to count are counted between frames
  useEffect(() => countOn(sim, withTickets(settings), refresh), [base, settings]);
  // real-time election night: the same page, showing the count so far
  const liveState = useLive();
  const pick = useNightPick();
  const isPres = settings.chamber === "president";
  const night = useMemo(() => (liveState.on && isPres ? liveNight(base.run, settings, pick.seed, pick.miss) : null), [liveState.on, isPres, base, settings, pick.seed, pick.miss]);
  // a different polling miss recounts the same night where the clock stands; a re-roll starts a new one
  const nightKey = `${base.key}|${pick.seed}`;
  useEffect(() => {
    if (night) claimLive(nightKey);
  }, [night, nightKey]);
  const liveNow = useLiveNow(night && liveState.key === nightKey ? night : null);
  const info = useMemo(() => (night && liveNow ? { ...base, run: liveRun(base.run, liveNow), live: { night, now: liveNow } } : base), [base, night, liveNow]);
  useEffect(() => {
    if (liveNow && liveNow.t >= NIGHT_END) revealMystery(base.key);
  }, [liveNow, base.key]);
  // the map shows states (the classic map had county and district layers too)
  const layer = "states" as Layer;
  const selecting = useUi((u) => u.selecting);
  const selected = useApp((s) => s.selected);
  useEffect(() => wantFirst(selected), [selected]);
  const stateView = useUi((u) => u.view);
  const selHasDistricts = !!info.run.entities.find((e) => e.id === selected)?.districts;
  const geoOk = g.status === "ready";
  const canDistricts = districtsAvailable(info.run);
  const hasDistricts = info.run.entities.some((e) => e.districts);
  const effLayer: Layer = layer === "districts" && !canDistricts ? "states" : layer;
  const mystery = useMystery();
  const hidden = settings.chamber === "president" && !info.live && hiddenFor(mystery, info.key);
  const th = useTheme();
  useEffect(() => tintPage(info.run, th.dark, hidden), [info.run, th, hidden]);
  const paged = !!selected && th.open !== "zoom" && !hidden;
  const panel = prefs.panel;
  const ribbon = th.ballot === "ribbon";
  // the settings above the results, full width (Aero's ribbon, Version 1's cards)
  const top = ribbon || !!th.ballotTop;
  const racePills = !!th.moved?.includes("chamber");
  // a new state starts unzoomed, coloured by district
  useEffect(() => setUi({ zoomed: null, hover: null }), [selected]);


  // flat or globe (3.6 had a classic map too; it's gone)
  const mapView = prefs.mapView === "globe" ? "globe" : "flat";
  // adding land: a click on land off the map puts it on (WorldCanvas)
  const [adding, setAdding] = useState(false);
  const mapJsx = (
          <section className="mapsec" aria-label={t("map.region")}>
            <div className="map-col">
              <div className="map-tools">
                {!selected && geoOk && (
                  <div className="seg map-views" role="radiogroup" aria-label={t("view.label")}>
                    {(["flat", "globe"] as const).map((v) => (
                      <button key={v} type="button" role="radio" aria-checked={mapView === v} onClick={() => setPrefs({ mapView: v })}>{t(`view.${v}`)}</button>
                    ))}
                  </div>
                )}
                {geoOk && (
                  <>
                  <button type="button" className="chip" aria-pressed={adding} title={t("view.addLandD")} onClick={() => setAdding((v) => !v)}>
                    {t("view.addLand")}
                  </button>
                  <div className="seg" role="group" aria-label={t("view.otherLandD")}>
                    <button type="button" className="chip" aria-pressed={prefs.otherLand !== false} title={t("view.otherLandD")} onClick={() => setPrefs({ otherLand: prefs.otherLand === false })}>
                      {t("view.otherLand")}
                    </button>
                    {canSeeThrough(th) && (
                      <button type="button" className="chip" aria-pressed={prefs.clearMap === true} title={t("view.clearD")} onClick={() => setPrefs({ clearMap: !prefs.clearMap })}>
                        {t("view.clear")}
                      </button>
                    )}
                  </div>
                  </>
                )}
                {!selected && geoOk && (
                  <button
                    type="button"
                    className={selecting === (effLayer === "counties" ? "county" : effLayer === "districts" ? "district" : "state") ? "chip px-select on" : "chip px-select"}
                    aria-pressed={selecting === (effLayer === "counties" ? "county" : effLayer === "districts" ? "district" : "state")}
                    onClick={() => {
                      const kind = effLayer === "counties" ? "county" : effLayer === "districts" ? "district" : "state";
                      setUi({ selecting: selecting === kind ? null : kind });
                    }}
                  >
                    {t("px.select")}
                  </button>
                )}
                {geoOk && <MapRefToggles />}
                {info.run.pending > 0 ? (
                  <span className="drawing">{t("map.loadingPlans", { n: info.run.pending })}</span>
                ) : geoOk && g.precinctStates < TOTAL_STATES ? (
                  <span className="drawing">{t("map.loadingPrecincts", { a: g.precinctStates, b: TOTAL_STATES })}</span>
                ) : g.busy > 0 && hasDistricts ? (
                  <span className="drawing">{t("map.loadingPlansShort")}</span>
                ) : null}
              </div>
              {geoOk ? (
                <WorldCanvas mode={mapView} adding={adding} />
              ) : g.status === "failed" ? (
                <div className="map-failed" role="alert">
                  <p>
                    <b>{t("map.failedTitle")}</b> ({g.error ?? t("map.failedNoReason")}). {t("map.failedBody")}
                  </p>
                  <button type="button" onClick={() => loadGeo()}>{t("map.tryAgain")}</button>
                </div>
              ) : (
                <div className="map-loading" aria-live="polite">{t("map.loadingCounties")}</div>
              )}
              <p className="map-key">
                {!selected
                  ? t("key.world")
                  : selected
                  ? `${t(stateView === "counties" ? "key.selCounties" : selHasDistricts && stateView === "districts" ? "key.selDistricts" : "key.selPrecincts")} ${t(selHasDistricts && stateView === "districts" ? "key.navDistricts" : "key.nav")}`
                  : effLayer === "states"
                    ? t(settings.expanded ? "key.places" : "key.states")
                    : effLayer === "counties"
                      ? t("key.counties")
                      : t("key.districts")}
                {!selected && layer === "districts" && !canDistricts && " " + (hasDistricts ? t("key.noNational", { n: 5000 }) : t("key.noDistricts"))}
              </p>
            </div>
            <StatePanel />
          </section>
  );
  const chamberJsx = (
    <>
          <section className="chamber">
            <Tally />
            <Hemicycle />
          </section>
          {settings.chamber === "house" && <Coalition />}
          <Canvass />
          <ExitPoll />
    </>
  );
  const aboutJsx = (
          <section className="about">
            <h2>{t("about.title")}</h2>
            <div className="about-cols">
              {(["votes", "districts", "expanded", "seats"] as const).map((k) => (
                <p key={k}>
                  <b>{t(`about.${k}Head`)}</b> {rich(t(`about.${k}`))}
                </p>
              ))}
            </div>
          </section>
  );
  const headJsx = !hidden && <Headline live={info.live ? liveHeadline(info.live.night, info.live.now, settings) : undefined} />;
  const extrasJsx = settings.chamber === "president" && (
    <div className="extras-row">
      <NightButton />
      <LiveButton />
      <MysteryToggle />
    </div>
  );

  // Redmond: a management console window (console tree, results pane, actions pane)
  if (th.id === "redmond")
    return (
      <RunCtx.Provider value={info}>
        <RedmondApp
          parts={{ head: headJsx, tickets: !hidden && settings.chamber === "president" ? <TicketCards /> : null, extras: extrasJsx, map: hidden ? <Veil /> : mapJsx, chamber: hidden ? <Veil /> : chamberJsx, about: aboutJsx, live: info.live ? <LiveBar /> : null }}
        />
        <RunCtx.Provider value={base}>
          <NightLayer />
        </RunCtx.Provider>
        <InfoboxLayer />
        <BordersLayer />
        <WizardHost />
        <WindowChrome />
      </RunCtx.Provider>
    );

  // the Terminal theme is a text console of its own: a command line and an ASCII map
  if (th.id === "terminal")
    return (
      <RunCtx.Provider value={info}>
        <TerminalApp />
        <RunCtx.Provider value={base}>
          <NightLayer />
        </RunCtx.Provider>
        <InfoboxLayer />
        <BordersLayer />
        <WizardHost />
        <WindowChrome />
      </RunCtx.Provider>
    );

  return (
    <RunCtx.Provider value={info}>
      <header className="masthead">
        {ribbon && <Qat />}
        <div className="mast-text">
          <Logo size={44} />
          <h1>{t("app.title")}</h1>
        </div>
        <Display />
      </header>
      {top && (ribbon || panel) && <Ballot />}
      <div className={info.live ? "top-stack" : "top-plain"}>
        {info.live && <LiveBar />}
        <div className="sticky-bar" aria-hidden="true">
          <span>{chamberName(settings)}</span>
          {!hidden && <SeatBar compact />}
          <span>{t("app.needed", { n: info.run.majority })}</span>
        </div>
      </div>
      <main className={`layout${paged ? " paged" : ""}${panel && !top ? "" : " no-ballot"}`}>
        {paged ? (
          <div className="results top">
            {racePills && <RacePicker />}
            <StatePage />
          </div>
        ) : (
        <div className="results top">
          {racePills && <RacePicker />}
          {headJsx}
          {!hidden && settings.chamber === "president" && <TicketCards />}
          {extrasJsx}
          {hidden ? <Veil /> : mapJsx}
        </div>
        )}
        {!top && (panel ? (
          // Election Night's settings follow the page beside the map and stop where it ends: that takes a
          // box of its own (browsers let a grid item that follows the page run on over the rows below it)
          th.id === "night" ? <div className="ballot-slot"><Ballot /></div> : <Ballot />
        ) : (
          <button type="button" className="ballot-reopen" aria-controls="ballot" aria-expanded={false} onClick={togglePanel}>
            <span>{t("view.show")}</span>
          </button>
        ))}
        {!paged && !hidden && (
        <div className="results bottom">
          {chamberJsx}
          {th.ballot !== "ribbon" && (
            <div className="extras-row ib-row">
              <InfoboxButton />
              <BordersButton />
            </div>
          )}
          {aboutJsx}
        </div>
        )}
      </main>
      <footer className="site-dl">
        <a href="https://github.com/buildershedd/electoralabomination/releases" target="_blank" rel="noopener noreferrer">{t("dl.releases")}</a>
      </footer>
      {th.vga && <TtyBar />}
      {th.id === "night" && !hidden && <Crawl />}
      <WizardHost />
      <RunCtx.Provider value={base}>
        <NightLayer />
      </RunCtx.Provider>
      <InfoboxLayer />
      <BordersLayer />
      {/* last, so its buttons' no-drag area is laid over any title bar the page paints (Electron takes
          drag areas in page order: a later drag area would swallow the buttons' clicks) */}
      <WindowChrome />
    </RunCtx.Provider>
  );
}
