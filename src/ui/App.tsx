import { ExitPoll } from "./Issues.tsx";
import { useEffect, useMemo, useState } from "react";
import { history, beginRun, endRun, geo, provider, useGeo, TOTAL_STATES } from "../state/geostore.ts";
import MainMenu from "./MainMenu.tsx";
import WorldCanvas from "./WorldCanvas.tsx";
import { classicOnly, regionOf, worldOnly } from "../data/regions.ts";
import GeoMap, { districtsAvailable, type Layer } from "./GeoMap.tsx";
import { useApp } from "../state/store.ts";
import { setUi, useUi } from "../state/hover.ts";
import { getRealDE, getRealUK, loadGeo } from "../state/geostore.ts";
import { RunCtx, sim } from "./context.ts";
import Ballot from "./Ballot.tsx";
import Tally, { Headline, SeatBar } from "./Summary.tsx";
import StatePanel from "./StatePanel.tsx";
import Hemicycle from "./Hemicycle.tsx";
import Canvass from "./Canvass.tsx";
import { chamberName, colorOf } from "./util.ts";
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

let lastNonce = 0;

export default function App() {
  const settings = useApp((s) => s.settings);
  const nonce = useApp((s) => s.nonce);
  const g = useGeo();
  const prefs = usePrefs();
  // 3.6: the main menu opens with the app (not when a shared link opened a map)
  const [menu, setMenu] = useState(() => !location.hash.slice(1));
  useEffect(() => {
    const open = () => setMenu(true);
    window.addEventListener("ea:mainmenu", open);
    return () => window.removeEventListener("ea:mainmenu", open);
  }, []);
  const base = useMemo(() => {
    if (nonce !== lastNonce) {
      lastNonce = nonce;
      sim.reset();
    }
    if (g.status === "ready" && geo && !sim.geo) {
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
    }
    beginRun();
    const eff = withTickets(settings);
    const run = sim.run(eff);
    const base = Object.keys(settings.tweaks).some((k) => settings.tweaks[k]) ? sim.run({ ...eff, tweaks: {} }, { count: false }) : run;
    endRun();
    return { run: localizeRun(run), base, settings, key: resultKey(settings, nonce), live: null };
  }, [settings, g.status, g.version, nonce, prefs.pinyin, prefs.inscription]);
  // real-time election night: the same page, showing the count so far
  const liveState = useLive();
  const pick = useNightPick();
  const isPres = settings.chamber === "president";
  const night = useMemo(() => (liveState.on && isPres ? liveNight(base.run, settings, pick.seed, pick.miss) : null), [liveState.on, isPres, base, settings, pick.seed, pick.miss]);
  const nightKey = `${base.key}|${pick.seed}|${pick.miss}`;
  useEffect(() => {
    if (night) claimLive(nightKey);
  }, [night, nightKey]);
  const liveNow = useLiveNow(night && liveState.key === nightKey ? night : null);
  const info = useMemo(() => (night && liveNow ? { ...base, run: liveRun(base.run, liveNow), live: { night, now: liveNow } } : base), [base, night, liveNow]);
  useEffect(() => {
    if (liveNow && liveNow.t >= NIGHT_END) revealMystery(base.key);
  }, [liveNow, base.key]);
  useEffect(installScenarioDrop, []);
  const [layer, setLayer] = useState<Layer>("states");
  const selecting = useUi((u) => u.selecting);
  const selected = useApp((s) => s.selected);
  const stateView = useUi((u) => u.view);
  const selHasDistricts = !!info.run.entities.find((e) => e.id === selected)?.districts;
  const geoOk = g.status === "ready";
  const canDistricts = districtsAvailable(info.run);
  const hasDistricts = info.run.entities.some((e) => e.districts);
  const effLayer: Layer = layer === "districts" && !canDistricts ? "states" : layer;
  const mystery = useMystery();
  const hidden = settings.chamber === "president" && !info.live && hiddenFor(mystery, info.key);
  // the winning party's colour, for themes that tint the page with it (--win)
  const th = useTheme();
  useEffect(() => {
    const r = info.run;
    let j = -1;
    r.totals.forEach((v, k) => (j < 0 || v > r.totals[j] ? (j = k) : 0));
    const root = document.documentElement.style;
    if (!hidden && j >= 0 && r.totals[j] >= r.majority && r.totals[j] > 0) root.setProperty("--win", colorOf(r.parties[j], th.dark));
    else root.removeProperty("--win");
  }, [info.run, th, hidden]);
  const paged = !!selected && th.open !== "zoom" && !hidden;
  const panel = prefs.panel;
  const ribbon = th.ballot === "ribbon";
  // the settings above the results, full width (Aero's ribbon, Version 1's cards)
  const top = ribbon || !!th.ballotTop;
  const racePills = !!th.moved?.includes("chamber");
  // a new state starts unzoomed, coloured by district
  useEffect(() => setUi({ zoomed: null, hover: null }), [selected]);


  // 3.6: classic, flat or globe. The classic map can't hold a region that mixes the 3.5 places with
  // the world's (the EU, the world): those open flat.
  const regionNow = regionOf(settings);
  const classicOk = classicOnly(regionNow) || worldOnly(regionNow);
  const mapView = prefs.mapView === "classic" && !classicOk ? "flat" : (prefs.mapView ?? "classic");
  const mapJsx = (
          <section className="mapsec" aria-label={t("map.region")}>
            <div className="map-col">
              <div className="map-tools">
                {!selected && geoOk && (
                  <div className="seg map-views" role="radiogroup" aria-label={t("view.label")}>
                    {(["classic", "flat", "globe"] as const).map((v) => (
                      <button key={v} type="button" role="radio" aria-checked={mapView === v} disabled={v === "classic" && !classicOk} onClick={() => setPrefs({ mapView: v })}>{t(`view.${v}`)}</button>
                    ))}
                  </div>
                )}
                {geoOk && mapView !== "classic" && (
                  <div className="seg" role="group" aria-label={t("view.otherLandD")}>
                    <button type="button" className="chip" aria-pressed={prefs.otherLand !== false} title={t("view.otherLandD")} onClick={() => setPrefs({ otherLand: prefs.otherLand === false })}>
                      {t("view.otherLand")}
                    </button>
                  </div>
                )}
                {!selected && geoOk && mapView === "classic" && (
                  <div className="seg" role="radiogroup" aria-label={t("map.layer")}>
                    <button type="button" role="radio" aria-checked={effLayer === "states"} onClick={() => setLayer("states")}>{t("map.states")}</button>
                    <button type="button" role="radio" aria-checked={effLayer === "counties"} onClick={() => setLayer("counties")}>{t("map.counties")}</button>
                    <button type="button" role="radio" aria-checked={effLayer === "districts"} onClick={() => setLayer("districts")} disabled={!canDistricts}>{t("map.districts")}</button>
                  </div>
                )}
                {settings.advanced && !selected && geoOk && (
                  <button
                    type="button"
                    className={selecting === (effLayer === "counties" ? "county" : effLayer === "districts" ? "district" : "state") ? "px-select on" : "px-select"}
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
              {geoOk && mapView !== "classic" ? (
                <WorldCanvas mode={mapView} />
              ) : geoOk ? (
                <GeoMap layer={effLayer} />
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
                {!selected && mapView !== "classic"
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
  // 3.6: the main menu is a page of its own
  if (menu)
    return (
      <RunCtx.Provider value={info}>
        <MainMenu onClose={() => setMenu(false)} />
      </RunCtx.Provider>
    );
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
          <Ballot />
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
