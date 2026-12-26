// A state's (or a district's) own page, for themes that open places as pages instead of zooming
// in place. Each theme brings its own way in: a plain page, a page turn, an unrolling scroll,
// a flipped card, a loading screen or a colour wipe (see `open` in src/theme/themes.ts).
import { toPageTop } from "./pageScroll.ts";
import { useContext, useEffect, useMemo, useState } from "react";
import { select, useApp } from "../state/store.ts";
import { setUi, useUi } from "../state/hover.ts";
import { geo, useGeo, getAdmin, getUnits, ensurePlace } from "../state/geostore.ts";
import { usePrefs, useTheme } from "../state/prefs.ts";
import { compareNames, t } from "../i18n/core.ts";
import { featureName } from "../i18n/gazetteer.ts";
import { MapRefToggles } from "./mapref.tsx";
import { ENTITIES } from "../data/base.ts";
import { RunCtx, sim } from "./context.ts";
import { allCountyResults, kindLabel, rollAbs, rollShares } from "./GeoMap.tsx";
import WorldCanvas from "./WorldCanvas.tsx";
import { PlaceTools } from "./PlaceTools.tsx";
import { joinedPlaces } from "./joinedLand.ts";
import StatePanel from "./StatePanel.tsx";
import { SeatBar } from "./Summary.tsx";
import { ResultTable } from "./ResultTable.tsx";
import { chamberName, colorOf, fmt, num, pct } from "./util.ts";
import { withTickets } from "../engine/tickets.ts";
import { seatName } from "./seatNames.ts";
import { Ico } from "./Ico.tsx";

const FIPS = new Map(ENTITIES.filter((e) => e.fips).map((e) => [e.id, e.fips!]));
const reduceMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The loading screen some themes show before a page (a progress bar that fills). */
function Loader({ label }: { label: string }) {
  const [p, setP] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setP((x) => Math.min(100, x + 9 + Math.random() * 14)), 60);
    return () => clearInterval(id);
  }, []);
  const cells = 30;
  const on = Math.round((p / 100) * cells);
  return (
    <div className="page-loader" role="status" aria-live="polite">
      <span>{label}</span>
      <span className="pl-bar" aria-hidden="true">
        [{"#".repeat(on)}
        {".".repeat(cells - on)}] {Math.round(p)}%
      </span>
    </div>
  );
}

function CountyTable({ fips }: { fips: string }) {
  const { run, settings } = useContext(RunCtx);
  const th = useTheme();
  const [limit, setLimit] = useState(40);
  const rows = useMemo(() => {
    if (!geo) return [];
    const res = allCountyResults(geo, run, settings);
    return (geo.byState.get(fips) ?? [])
      .map((ci) => ({ c: geo!.counties[ci], r: res.get(ci) }))
      .filter((x) => x.c && x.r)
      .sort((a, b) => compareNames(a.c.name, b.c.name));
  }, [run, settings, fips]);
  if (!rows.length) return null;
  return (
    <section className="page-card counties-card">
      <h3>{t("page.counties")}</h3>
      <div className="scroll">
        <table className="county-table">
          <thead>
            <tr>
              <th scope="col">{t("page.county")}</th>
              <th scope="col">{t("page.leader")}</th>
              <th scope="col">{t("tally.votes")}</th>
              <th scope="col">{t("page.people")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map(({ c, r }) => {
              const p = run.parties[r!.win];
              return (
                <tr key={c.fips}>
                  <th scope="row">{featureName(c.name)}</th>
                  <td className="ct-lead" style={{ ["--pc" as string]: colorOf(p, th.dark) }}>
                    {p.short} +{num(r!.margin * 100)}
                    {r!.ballots != null ? ` · ${fmt(r!.s[r!.win] * r!.ballots)}` : ""}
                  </td>
                  <td>{r!.ballots != null ? fmt(r!.ballots) : fmt(c.t)}</td>
                  <td>{fmt(c.pop)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {limit < rows.length && (
        <button type="button" className="more" onClick={() => setLimit((l) => l + 200)}>
          {t("page.more", { n: rows.length - limit })}
        </button>
      )}
    </section>
  );
}

function PrecinctTable({ id }: { id: string }) {
  const { run, settings } = useContext(RunCtx);
  const th = useTheme();
  const g = useGeo();
  const [limit, setLimit] = useState(40);
  const e = run.entities.find((x) => x.id === id);
  const rows = useMemo(() => {
    ensurePlace(id);
    const ad = getAdmin(id);
    const units = getUnits(id);
    const def = sim.entities.find((x) => x.id === id);
    if (!ad || !units || !def || !e) return [];
    const us = sim.unitShares(def, units, withTickets(settings), e.shares);
    const P = run.parties.length;
    return ad.precincts
      .map((pr, i) => {
        const abs = rollAbs(us, units.pop, pr.units, P);
        const sh = abs.votes ?? rollShares(units.t, units.pop, us.s, pr.units, P);
        let win = 0;
        let top = -1;
        let second = 0;
        let tot = 0;
        const counted = !!abs.votes;
        for (let j = 0; j < sh.length; j++) tot += sh[j];
        for (let j = 0; j < sh.length; j++) {
          const x = counted ? (tot > 0 ? sh[j] / tot : 0) : sh[j];
          if (x > top) {
            second = Math.max(second, top);
            top = x;
            win = j;
          } else if (x > second) second = x;
        }
        return { i, name: pr.name, kind: pr.kind, pop: abs.pop, cast: abs.cast, votes: abs.votes, win, top, margin: Math.max(0, top - second) };
      })
      .sort((a, b) => compareNames(a.name, b.name));
  }, [id, run, settings, e, g.version]);
  if (!rows.length) return null;
  return (
    <section className="page-card counties-card">
      <h3>{t("page.precincts")}</h3>
      <div className="scroll">
        <table className="county-table">
          <thead>
            <tr>
              <th scope="col">{t("page.precinct")}</th>
              <th scope="col">{t("page.kind")}</th>
              <th scope="col">{t("page.leader")}</th>
              <th scope="col">{t("tally.votes")}</th>
              <th scope="col">{t("page.people")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((row) => {
              const p = run.parties[row.win];
              return (
                <tr key={row.i}>
                  <th scope="row">{featureName(row.name)}</th>
                  <td>{kindLabel(row.kind)}</td>
                  <td className="ct-lead" style={{ ["--pc" as string]: p ? colorOf(p, th.dark) : undefined }}>
                    {p && row.top > 0 ? (
                      <>
                        {p.short} +{num(row.margin * 100)}
                        {row.votes ? ` · ${fmt(row.votes[row.win])}` : ""} · {pct(row.top * 100)}
                      </>
                    ) : (
                      "–"
                    )}
                  </td>
                  <td>{row.votes ? fmt(row.cast) : "–"}</td>
                  <td>{fmt(row.pop)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {limit < rows.length && (
        <button type="button" className="more" onClick={() => setLimit((l) => l + 200)}>
          {t("page.morePrecincts", { n: rows.length - limit })}
        </button>
      )}
    </section>
  );
}

export default function StatePage() {
  const { run, settings } = useContext(RunCtx);
  const th = useTheme();
  useGeo();
  const id = useApp((s) => s.selected)!;
  const zoomed = useUi((u) => u.zoomed);
  const e = run.entities.find((x) => x.id === id);
  // a place joined from others (a country under a government template) is drawn on the world's map
  const joined = useMemo(() => !!joinedPlaces(id, settings), [id, settings, run]);
  const prefs = usePrefs();
  const district = e?.districts && zoomed !== null ? e.districts[zoomed] : null;
  const key = `${id}:${zoomed ?? ""}`;
  const [loading, setLoading] = useState(th.open === "load" && !reduceMotion());
  useEffect(() => {
    toPageTop();
    if (th.open !== "load" || reduceMotion()) return;
    setLoading(true);
    const timer = setTimeout(() => setLoading(false), 750);
    return () => clearTimeout(timer);
  }, [key, th.open]);
  if (!e) return null;
  const fips = FIPS.get(e.id);
  const race = chamberName(settings);
  const title = district ? `${e.name} ${fmt(zoomed! + 1)} · ${race}` : `${e.name} · ${race}`;
  const shares = district ? district.shares.map((v) => v * 100) : e.shares;
  const backTo = district ? t("gm.backTo", { name: e.name }) : t(settings.expanded ? "gm.backWhole" : "gm.backUS");
  const back = () => {
    if (district) setUi({ zoomed: null });
    else {
      setUi({ zoomed: null, hover: null });
      select(null);
    }
  };
  const tools = (
    <div className="map-tools">
      <PlaceTools back={false} />
      <MapRefToggles />
    </div>
  );
  if (loading) return <Loader label={t("page.loading", { name: district ? `${e.name} ${fmt(zoomed! + 1)}` : e.name })} />;
  const pc = e.plurality >= 0 ? colorOf(run.parties[e.plurality], th.dark) : th.c.tile;
  return (
    <>
    {th.open === "wipe" && <div className="page-wipe" key={`w-${key}`} style={{ ["--pc" as string]: pc }} aria-hidden="true" />}
    <div className={`state-page open-${th.open}`} key={key} style={{ ["--pc" as string]: pc }}>
      <header className="page-head">
        <button type="button" className="page-back" title={th.id === "aero" ? backTo : undefined} onClick={back}>
          <Ico n="back" />
          <span className="pb-mark" aria-hidden="true">‹ </span>
          <span className="pb-text">{backTo}</span>
        </button>
        <h2>{title}</h2>
        <nav className="page-crumbs" aria-label={t("page.crumbs")}>
          <button type="button" onClick={() => (setUi({ zoomed: null, hover: null }), select(null))}>
            {race}
          </button>
          <span aria-hidden="true">›</span>
          {district ? (
            <>
              <button type="button" onClick={() => setUi({ zoomed: null })}>
                {e.name}
              </button>
              <span aria-hidden="true">›</span>
              <span>{seatName(e, zoomed!) ?? t("sp.districtOf", { n: zoomed! + 1, m: e.districts!.length })}</span>
            </>
          ) : (
            <span>{e.name}</span>
          )}
        </nav>
      </header>
      <div className="page-grid">
        <div className="page-main">
          <section className="page-card">
            <h3>{t(settings.chamber === "president" && !district ? "page.candidates" : "page.results")}</h3>
            <ResultTable shares={shares} seats={district ? null : e.seats} votes={district ? district.votes : e.counted} turnout={!district && !e.counted && fips ? geo?.stateVotes.get(fips)?.[2] : undefined} parties={run.parties} settings={settings} winner={district ? district.winner : e.plurality} margin={district ? (settings.ballot && !district.area ? district.margin : undefined) : e.race?.margin} limit={8} />
          </section>
          <section className="page-card balance-card">
            <h3>{t("page.balance")}</h3>
            <p className="sub-note">{race}</p>
            <SeatBar compact />
          </section>
        </div>
        <div className="page-map">
          {th.id !== "ddhq" && tools}
          <WorldCanvas mode={prefs.mapView === "globe" ? "globe" : "flat"} />
          {th.id === "ddhq" && tools}
        </div>
      </div>
      <StatePanel />
      {!district && !joined && fips && <CountyTable fips={fips} />}
      {!district && !joined && ENTITIES.some((x) => x.id === e.id && x.kind === "expanded") && <PrecinctTable id={e.id} />}
    </div>
    </>
  );
}
