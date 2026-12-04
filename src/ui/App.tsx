import { ExitPoll } from "./Issues.tsx";
import { useEffect, useMemo, useState } from "react";
import { history, beginRun, endRun, geo, provider, useGeo, TOTAL_STATES } from "../state/geostore.ts";
import GeoMap, { districtsAvailable, type Layer } from "./GeoMap.tsx";
import { resimulate, useApp } from "../state/store.ts";
import { setUi, useUi } from "../state/hover.ts";
import { loadGeo } from "../state/geostore.ts";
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
import { localizeRun, LANGS, t, type Lang } from "../i18n/core.ts";
import { getPrefs, setDark, setPrefs, usePrefs, useTheme } from "../state/prefs.ts";
import { hasDarkMode, THEME_PICKS, type ThemePick } from "../theme/themes.ts";
import { installScenarioDrop } from "./scenarioFile.ts";
import { setSound } from "./tty/keys.ts";
import { uiSound, useUiSound } from "./uiSound.ts";

/** Text with *italic* spans. */
function rich(s: string) {
  return s.split(/\*([^*]+)\*/).map((part, i) => (i % 2 ? <i key={i}>{part}</i> : part));
}

/** Show or hide the settings panel. */
export const togglePanel = () => setPrefs({ panel: !getPrefs().panel });

/** Language and theme pickers in the masthead, with the panel switch and Resimulate. */
function Display() {
  const prefs = usePrefs();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const id = setTimeout(() => setDone(false), 1800);
    return () => clearTimeout(id);
  }, [done]);
  return (
    <div className="display">
      <div className="view-btns">
        <button type="button" className="panel-btn" aria-controls="ballot" aria-expanded={prefs.panel} onClick={togglePanel}>
          {t(prefs.panel ? "view.hide" : "view.show")}
        </button>
        <button
          type="button"
          className="resim-btn"
          title={t("view.resimTitle")}
          onClick={() => {
            resimulate();
            setDone(true);
          }}
        >
          {t(done ? "view.resimDone" : "view.resim")}
        </button>
        <span className="sr-only" aria-live="polite">{done ? t("view.resimDone") : ""}</span>
      </div>
      <label>
        <span>{t("disp.language")}</span>
        <select value={prefs.lang} onChange={(e) => setPrefs({ lang: e.target.value as Lang })}>
          {LANGS.map((l) => (
            <option key={l.id} value={l.id} lang={l.id === "oe" ? "ang" : l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>{t("disp.theme")}</span>
        <select value={prefs.theme} onChange={(e) => setPrefs({ theme: e.target.value as ThemePick })}>
          {THEME_PICKS.map((x) => (
            <option key={x.id} value={x.id}>
              {t(x.label)}
            </option>
          ))}
        </select>
      </label>
      <DarkToggle />
      <SoundToggle />
    </div>
  );
}

/** Sounds: the theme's clicks, and the Terminal keyboard. Off stays off. */
function SoundToggle() {
  const on = useUiSound();
  return (
    <label className="dark-toggle" data-nosound>
      <input
        type="checkbox"
        role="switch"
        checked={on}
        onChange={(e) => {
          setSound(e.target.checked);
          if (e.target.checked) uiSound("click");
        }}
      />
      <span>{t("disp.sound")}</span>
    </label>
  );
}

/** Dark mode: on or off by hand, for themes that come in both */
function DarkToggle() {
  const prefs = usePrefs();
  const th = useTheme();
  const can = hasDarkMode(prefs.theme);
  return (
    <label className={`dark-toggle${can ? "" : " off"}`} title={can ? undefined : t("disp.darkNone")}>
      <input type="checkbox" role="switch" checked={th.dark} disabled={!can} onChange={(e) => setDark(e.target.checked)} />
      <span>{t("disp.dark")}</span>
    </label>
  );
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
  const base = useMemo(() => {
    if (nonce !== lastNonce) {
      lastNonce = nonce;
      sim.reset();
    }
    if (g.status === "ready" && geo && !sim.geo) {
      sim.geo = geo;
      sim.plans = provider;
      sim.history = history;
    }
    beginRun();
    const eff = withTickets(settings);
    const run = sim.run(eff);
    const base = Object.keys(settings.tweaks).some((k) => settings.tweaks[k]) ? sim.run({ ...eff, tweaks: {} }) : run;
    endRun();
    return { run: localizeRun(run), base, settings, key: resultKey(settings, nonce), live: null };
  }, [settings, g.status, g.version, nonce]);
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
  const panel = usePrefs().panel;
  const ribbon = th.id === "aero";
  const racePills = !!th.moved?.includes("chamber");
  // a new state starts unzoomed, coloured by district
  useEffect(() => setUi({ zoomed: null, hover: null }), [selected]);


  const mapJsx = (
          <section className="mapsec" aria-label={t("map.region")}>
            <div className="map-col">
              <div className="map-tools">
                {!selected && geoOk && (
                  <div className="seg" role="radiogroup" aria-label={t("map.layer")}>
                    <button type="button" role="radio" aria-checked={effLayer === "states"} onClick={() => setLayer("states")}>{t("map.states")}</button>
                    <button type="button" role="radio" aria-checked={effLayer === "counties"} onClick={() => setLayer("counties")}>{t("map.counties")}</button>
                    <button type="button" role="radio" aria-checked={effLayer === "districts"} onClick={() => setLayer("districts")} disabled={!canDistricts}>{t("map.districts")}</button>
                  </div>
                )}
                {info.run.pending > 0 ? (
                  <span className="drawing">{t("map.loadingPlans", { n: info.run.pending })}</span>
                ) : geoOk && g.precinctStates < TOTAL_STATES ? (
                  <span className="drawing">{t("map.loadingPrecincts", { a: g.precinctStates, b: TOTAL_STATES })}</span>
                ) : g.busy > 0 && hasDistricts ? (
                  <span className="drawing">{t("map.loadingPlansShort")}</span>
                ) : null}
              </div>
              {geoOk ? (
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
                {selected
                  ? `${t(selHasDistricts && stateView === "districts" ? "key.selDistricts" : "key.selPrecincts")} ${t(selHasDistricts && stateView === "districts" ? "key.navDistricts" : "key.nav")}`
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
      </RunCtx.Provider>
    );

  return (
    <RunCtx.Provider value={info}>
      <header className="masthead">
        <div className="mast-text">
          <h1>{t("app.title")}</h1>
          <p>{t("app.tagline")}</p>
        </div>
        <Display />
      </header>
      {ribbon && <Ballot />}
      <div className={info.live ? "top-stack" : "top-plain"}>
        {info.live && <LiveBar />}
        <div className="sticky-bar" aria-hidden="true">
          <span>{chamberName(settings)}</span>
          {!hidden && <SeatBar compact />}
          <span>{t("app.needed", { n: info.run.majority })}</span>
        </div>
      </div>
      <main className={`layout${paged ? " paged" : ""}${panel && !ribbon ? "" : " no-ballot"}`}>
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
        {!ribbon && (panel ? (
          <Ballot />
        ) : (
          <button type="button" className="ballot-reopen" aria-controls="ballot" aria-expanded={false} onClick={togglePanel}>
            <span>{t("view.show")}</span>
          </button>
        ))}
        {!paged && !hidden && (
        <div className="results bottom">
          {chamberJsx}
          <div className="extras-row ib-row">
            <InfoboxButton />
          </div>
          {aboutJsx}
        </div>
        )}
      </main>
      {th.vga && <TtyBar />}
      <RunCtx.Provider value={base}>
        <NightLayer />
      </RunCtx.Provider>
      <InfoboxLayer />
    </RunCtx.Provider>
  );
}
