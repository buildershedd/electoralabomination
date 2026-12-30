import { toPageTop } from "./pageScroll.ts";
import { FeedButton, FeedLayer } from "./feed/Feed.tsx";
import { ExitPoll } from "./Issues.tsx";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { constituencies, history, geo, provider, refresh, useGeo, wantFirst, TOTAL_STATES } from "../state/geostore.ts";
import { countOn, workBehind } from "./background.ts";
import MainMenu from "./MainMenu.tsx";
import { Logo, TabIcon } from "./Logo.tsx";
import WorldCanvas from "./WorldCanvas.tsx";
import { useApp } from "../state/store.ts";
import { placeOpened, setUi, useUi } from "../state/hover.ts";
import { shownParts } from "./openPlace.ts";
import { PlaceTools } from "./PlaceTools.tsx";
import { realSeats } from "./seatNames.ts";
import { loadGeo } from "../state/geostore.ts";
import { RunCtx, sim, type RunInfo } from "./context.ts";
import type { RunResult } from "../engine/types.ts";
import Ballot from "./Ballot.tsx";
import Tally, { Headline, SeatBar } from "./Summary.tsx";
import StatePanel from "./StatePanel.tsx";
import Hemicycle from "./Hemicycle.tsx";
import Canvass from "./Canvass.tsx";
import { finding, chamberName, colorOf } from "./util.ts";
import { withTickets } from "../engine/tickets.ts";
import TicketCards from "./Tickets.tsx";
import Coalition from "./Coalition.tsx";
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
import { averageHeadline, SimulateButtons, SimulateLayer, useAverage } from "./Simulate.tsx";
import { PreferencesPage, scrollBefore, usePreferencesOpen } from "./Preferences.tsx";
import { LayoutPage } from "./Layouts.tsx";
import GovernmentPanel from "./Government.tsx";
import { BordersButton, BordersLayer } from "./Borders.tsx";
import { localizeRun, t } from "../i18n/core.ts";
import { setPrefs, usePrefs, useTheme } from "../state/prefs.ts";
import Crawl from "./Crawl.tsx";
import { installScenarioDrop } from "./scenarioFile.ts";
import { AquaTools, Display, MenuClock } from "./Display.tsx";
import { Drawer } from "./Drawer.tsx";
import { togglePanel, useDrawer } from "../state/drawer.ts";
import { CaptionButtons, Qat } from "./Ribbon.tsx";
import { WizardHost } from "./Wizard.tsx";
import { WindowChrome } from "./WindowChrome.tsx";
import { MapRefToggles } from "./mapref.tsx";
import { MysteryToggle } from "./Mystery.tsx";
import { useTip } from "./Tip.tsx";
import { Ico } from "./Ico.tsx";
export { togglePanel };

/** Text with *italic* spans. */
function rich(s: string) {
  return s.split(/\*([^*]+)\*/).map((part, i) => (i % 2 ? <i key={i}>{part}</i> : part));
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
  sim.realDistricts = constituencies;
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
    toPageTop();
  }, [menu]);
  // Preferences stands in for either page; leaving it goes back to where that one was scrolled
  const prefs = usePreferencesOpen();
  const had = useRef(prefs);
  useLayoutEffect(() => {
    if (had.current === prefs) return;
    had.current = prefs;
    if (prefs) return toPageTop();
    const id = requestAnimationFrame(() => window.scrollTo({ top: scrollBefore(), behavior: "instant" }));
    return () => cancelAnimationFrame(id);
  }, [prefs]);
  return (
    <>
      {prefs ? <><PreferencesPage /><WindowChrome /></> : menu ? <MenuPage onClose={() => setMenu(false)} /> : <MainPage />}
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
      {/* the desktop window has no frame of the system's: without this it can't be closed or moved from here */}
      <WindowChrome />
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
      sim.reset(nonce);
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
  const mystery = useMystery();
  const averaged = useAverage(base, !night && !(isPres && hiddenFor(mystery, base.key)));
  const info: RunInfo = useMemo(() => (night && liveNow ? { ...base, run: liveRun(base.run, liveNow), live: { night, now: liveNow } } : averaged), [averaged, base, night, liveNow]);
  useEffect(() => {
    if (liveNow && liveNow.t >= NIGHT_END) revealMystery(base.key);
  }, [liveNow, base.key]);
  const selecting = useUi((u) => u.selecting);
  const selected = useApp((s) => s.selected);
  useEffect(() => wantFirst(selected), [selected]);
  // what the open place shows of itself (PlaceTools.tsx has the choice)
  const stateView = shownParts(info.run.entities.find((e) => e.id === selected), useUi((u) => u.view), settings);
  const geoOk = g.status === "ready";
  const hasDistricts = info.run.entities.some((e) => e.districts);
  const hidden = settings.chamber === "president" && !info.live && hiddenFor(mystery, info.key);
  const th = useTheme();
  useEffect(() => tintPage(info.run, th.dark, hidden), [info.run, th, hidden]);
  const paged = !!selected && th.open !== "zoom" && !hidden;
  const drawer = useDrawer();
  const panel = drawer === null && prefs.panel;
  const ribbon = th.ballot === "ribbon";
  const fluent = th.id.startsWith("fluent");
  const metro = th.id === "metro";
  const glass = th.id.startsWith("glass");
  const aqua = th.id === "aqua";
  // the settings above the results, full width (Aero's ribbon, Version 1's cards)
  const top = ribbon || !!th.ballotTop;
  const racePills = !!th.moved?.includes("chamber");
  // a new state starts unzoomed, coloured by district
  useEffect(() => placeOpened(selected), [selected]);


  // flat or globe (3.6 had a classic map too; it's gone)
  const mapView = prefs.mapView === "globe" ? "globe" : "flat";
  // adding land: a click on land off the map puts it on (WorldCanvas)
  const [adding, setAdding] = useState(false);
  // a country with its real constituencies: they can be shown on its map
  const hasSeats = info.run.entities.some((e) => e.districts && realSeats(e));
  // what is still coming in, said in the map's corner: a line among the tools pushed the map down
  const loadingNote =
    info.run.pending > 0
      ? t("map.loadingPlans", { n: info.run.pending })
      : g.precinctStates < TOTAL_STATES
        ? t("map.loadingPrecincts", { a: g.precinctStates, b: TOTAL_STATES })
        : g.busy > 0 && hasDistricts
          ? t("map.loadingPlansShort")
          : "";
  /** the line under the map says what its colours mean; how to move about is its note */
  const keyed = !!selected || (hasSeats && prefs.seats !== false);
  const howTo = useTip(t(!selected ? "key.world" : stateView === "districts" ? "key.navDistricts" : "key.nav"));
  // Aero has these on its ribbon's Home tab
  const pres = settings.chamber === "president";
  const extrasJsx = !ribbon && (
    <div className="extras-row">
      {pres && !settings.primary && <NightButton />}
      {pres && !settings.primary && <FeedButton />}
      {pres && <LiveButton />}
      {!hidden && !info.live && <SimulateButtons />}
      {pres && !settings.primary && <MysteryToggle />}
    </div>
  );
  // Decision Maker: the map comes straight after the tickets, and these stand under it
  const below = th.id === "ddhq" && !th.layout;
  const toolsJsx = (
    <div className="map-tools">
      {selected && geoOk && <PlaceTools />}
      {/* the tools stand there while the map loads, so nothing moves when it comes in */}
      {!selected && (
        <div className="seg map-views" role="radiogroup" aria-label={t("view.label")} {...(keyed ? {} : howTo.props)}>
          {!keyed && howTo.note}
          {(["flat", "globe"] as const).map((v) => (
            <button key={v} type="button" role="radio" aria-checked={mapView === v} onClick={() => setPrefs({ mapView: v })}><Ico n={v} />{t(`view.${v}`)}</button>
          ))}
        </div>
      )}
      {(geoOk || !selected) && (
        <>
        <button type="button" className="chip" disabled={!geoOk} aria-pressed={adding} title={t("view.addLandD")} onClick={() => setAdding((v) => !v)}>
          <Ico n="add" />{t("view.addLand")}
        </button>
        <div className="seg" role="group" aria-label={t("view.otherLandD")}>
          <button type="button" className="chip" aria-pressed={prefs.otherLand !== false} title={t("view.otherLandD")} onClick={() => setPrefs({ otherLand: prefs.otherLand === false })}>
            <Ico n="land" />{t("view.otherLand")}
          </button>
          {hasSeats && !selected && (
            <button type="button" className="chip" aria-pressed={prefs.seats !== false} title={t("key.districts")} onClick={() => setPrefs({ seats: prefs.seats === false })}>
              <Ico n="seats" />{t("map.districts")}
            </button>
          )}
          {canSeeThrough(th) && (
            <button type="button" className="chip" aria-pressed={prefs.clearMap === true} title={t("view.clearD")} onClick={() => setPrefs({ clearMap: !prefs.clearMap })}>
              <Ico n="clear" />{t("view.clear")}
            </button>
          )}
        </div>
        </>
      )}
      {!selected && (
        <button type="button" disabled={!geoOk} className={selecting === "state" ? "chip px-select on" : "chip px-select"} aria-pressed={selecting === "state"} onClick={() => setUi({ selecting: selecting === "state" ? null : "state" })}>
          <Ico n="select" />{t("px.select")}
        </button>
      )}
      {(geoOk || !selected) && <MapRefToggles />}
    </div>
  );
  const mapJsx = (
          <section className="mapsec" aria-label={t("map.region")}>
            <div className="map-col">
              {!below && toolsJsx}
              {geoOk ? (
                <WorldCanvas mode={mapView} adding={adding} note={loadingNote} />
              ) : g.status === "failed" ? (
                <div className="map-failed" role="alert">
                  <p>
                    <b>{t("map.failedTitle")}</b> ({g.error ?? t("map.failedNoReason")}). {t("map.failedBody")}
                  </p>
                  <button type="button" onClick={() => loadGeo()}>{t("map.tryAgain")}</button>
                </div>
              ) : (
                <div className={`mapview worldview map-loading ${mapView}`} aria-live="polite">{t("map.loadingCounties")}</div>
              )}
              {/* what the colours mean; moving a map needs no telling */}
              {keyed && (
                <p className="map-key noted" {...howTo.props}>
                  {t(!selected ? "key.districts" : stateView === "counties" ? "key.selCounties" : stateView === "districts" ? "key.selDistricts" : "key.selPrecincts")}
                  {howTo.note}
                </p>
              )}
              {below && toolsJsx}
              {below && extrasJsx}
            </div>
            <StatePanel />
          </section>
  );
  const chamberJsx = (
    <>
          <section className="chamber">
            <Tally />
            {/* Neo has its bar of places instead */}
            {th.layout !== "neo" && <Hemicycle />}
          </section>
          <GovernmentPanel />
          {settings.chamber === "house" && <Coalition />}
          <Canvass />
          <ExitPoll />
    </>
  );
  // folded away: it's long, and nobody needs it to use the page
  const about = (open: boolean) => (
          <details className="canvass model" open={open}>
            <summary>{t("about.title")}</summary>
            <div className="about-cols">
              {(["votes", "real", "districts", "expanded", "seats"] as const).map((k) => (
                <p key={k}>
                  <b>{t(`about.${k}Head`)}</b> {rich(t(`about.${k}`))}{k === "real" && <> {t("about.jpkr")}</>}
                </p>
              ))}
            </div>
          </details>
  );
  const told = info.live ? liveHeadline(info.live.night, info.live.now, settings) : averageHeadline(info);
  const headJsx = !hidden && <Headline live={told} />;

  // Redmond: a management console window (console tree, results pane, actions pane)
  if (th.id === "redmond" && !th.layout)
    return (
      <RunCtx.Provider value={info}>
        <RedmondApp
          parts={{ head: headJsx, tickets: !hidden && settings.chamber === "president" && !settings.primary ? <TicketCards /> : null, extras: extrasJsx, map: hidden ? <Veil /> : mapJsx, chamber: hidden ? <Veil /> : chamberJsx, about: about(true), live: info.live ? <LiveBar /> : null, seats: hidden ? null : <SeatBar compact /> }}
        />
        <RunCtx.Provider value={base}>
          <NightLayer />
        </RunCtx.Provider>
        <InfoboxLayer />
        <SimulateLayer />
        <FeedLayer />
        <BordersLayer />
        <WizardHost />
        <WindowChrome />
      </RunCtx.Provider>
    );

  // the Terminal theme is a text console of its own: a command line and an ASCII map
  if (th.id === "terminal" && !th.layout)
    return (
      <RunCtx.Provider value={info}>
        <TerminalApp parts={{ live: info.live ? <LiveBar /> : null, extras: extrasJsx, map: hidden ? <Veil /> : mapJsx, seats: hidden ? <Veil /> : <>{chamberJsx}{about(false)}</> }} />
        <RunCtx.Provider value={base}>
          <NightLayer />
        </RunCtx.Provider>
        <InfoboxLayer />
        <SimulateLayer />
        <FeedLayer />
        <BordersLayer />
        <WizardHost />
        <WindowChrome />
      </RunCtx.Provider>
    );

  // a layout picked in Preferences: the same parts, arranged its way
  if (th.layout)
    return (
      <RunCtx.Provider value={info}>
        <LayoutPage
          layout={th.layout}
          parts={{
            head: headJsx, tickets: !hidden && pres && !settings.primary ? <TicketCards /> : null, extras: extrasJsx, map: hidden ? <Veil /> : mapJsx, chamber: hidden ? null : chamberJsx,
            tools: <div className="extras-row ib-row"><InfoboxButton /><BordersButton /></div>, about: about(false), live: info.live ? <LiveBar /> : null,
            say: hidden ? null : (told ?? finding(info.run, settings)),
            seats: <div className="sticky-bar" aria-hidden="true"><span>{chamberName(settings)}</span>{!hidden && <SeatBar compact />}<span>{t("app.needed", { n: info.run.majority })}</span></div>,
          }}
        />
        <WizardHost />
        <RunCtx.Provider value={base}>
          <NightLayer />
        </RunCtx.Provider>
        <InfoboxLayer />
        <SimulateLayer />
        <FeedLayer />
        <BordersLayer />
        <WindowChrome />
      </RunCtx.Provider>
    );

  return (
    <RunCtx.Provider value={info}>
      <header className="masthead">
        {ribbon && <Qat />}
        {fluent && <Display part="pane" />}
        <div className="mast-text">
          <Logo form="arch" size={44} />
          <h1>{t("app.title")}</h1>
        </div>
        {ribbon && <CaptionButtons />}
        {!fluent && !metro && !glass && <Display part={aqua ? "menu" : undefined} />}
        {aqua && <MenuClock />}
      </header>
      {/* Windows 8: the commands in the app bar along the bottom, with the seats */}
      {metro && <Display />}
      {/* Liquid Glass: a Mac's sidebar button and toolbar, or a phone's bar at the bottom, afloat over the page */}
      {glass && (drawer === null ? <><Display part="pane" /><Display part="commands" /></> : <Display />)}
      {top && (ribbon || panel) && <Ballot />}
      <div className={info.live ? "top-stack" : "top-plain"}>
        {info.live && <LiveBar />}
        <div className="sticky-bar" aria-hidden="true">
          {ribbon && <Logo size={34} className="tb-icon" />}
          {/* Aqua: the Dock, with the app running in it */}
          {aqua && <Logo size={48} className="dock-app" />}
          {/* Aero: the window's button on the taskbar holds the name and the seats */}
          {ribbon ? (
            <span className="tb-task">
              <span>{chamberName(settings)}</span>
              {!hidden && <SeatBar compact />}
            </span>
          ) : (
            <>
              <span>{chamberName(settings)}</span>
              {!hidden && <SeatBar compact />}
            </>
          )}
          <span>{t("app.needed", { n: info.run.majority })}</span>
        </div>
      </div>
      <main className={`layout${paged ? " paged" : ""}${panel && !top ? "" : " no-ballot"}`}>
        {aqua && <AquaTools />}
        {paged ? (
          <div className="results top">
            {fluent && <Display part="commands" />}
            {racePills && <RacePicker />}
            <StatePage />
          </div>
        ) : (
        <div className="results top">
          {fluent && <Display part="commands" />}
          {racePills && <RacePicker />}
          {headJsx}
          {!hidden && settings.chamber === "president" && !settings.primary && <TicketCards />}
          {!below && extrasJsx}
          {hidden ? <Veil /> : mapJsx}
          {hidden && below && extrasJsx}
        </div>
        )}
        {!top && panel && (
          // (Alternative Network sets the ballot in a slot of its own)
          th.id === "altnet" ? <div className="ballot-slot"><Ballot /></div> : <Ballot />
        )}
        {!paged && !hidden && (
        <div className="results bottom">
          {chamberJsx}
          {th.ballot !== "ribbon" && (
            <div className="extras-row ib-row">
              <InfoboxButton />
              <BordersButton />
            </div>
          )}
          {about(false)}
        </div>
        )}
      </main>
      {drawer !== null && <Drawer show={drawer} />}
      <footer className="site-dl">
        <a href="https://github.com/buildershedd/electoralabomination/releases" target="_blank" rel="noopener noreferrer">{t("dl.releases")}</a>
      </footer>
      {th.id === "altnet" && !hidden && <Crawl />}
      {th.vga && <TtyBar />}
      <WizardHost />
      <RunCtx.Provider value={base}>
        <NightLayer />
      </RunCtx.Provider>
      <InfoboxLayer />
      <SimulateLayer />
        <FeedLayer />
      <BordersLayer />
      {/* last, so its buttons' no-drag area is laid over any title bar the page paints (Electron takes
          drag areas in page order: a later drag area would swallow the buttons' clicks) */}
      <WindowChrome />
    </RunCtx.Provider>
  );
}
