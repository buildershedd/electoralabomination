// A state's (or a district's) own page, for themes that open places as pages instead of zooming
// in place. Each theme brings its own way in: a plain page, a page turn, an unrolling scroll,
// a flipped card, a loading screen or a colour wipe (see `open` in src/theme/themes.ts).
import { useContext, useEffect, useMemo, useState } from "react";
import { select, useApp } from "../state/store.ts";
import { setUi, useUi } from "../state/hover.ts";
import { geo, useGeo } from "../state/geostore.ts";
import { useTheme } from "../state/prefs.ts";
import { compareNames, t } from "../i18n/core.ts";
import { featureName } from "../i18n/gazetteer.ts";
import { MapRefToggles } from "./mapref.tsx";
import { ENTITIES } from "../data/base.ts";
import { RunCtx } from "./context.ts";
import GeoMap, { allCountyResults } from "./GeoMap.tsx";
import StatePanel from "./StatePanel.tsx";
import { SeatBar } from "./Summary.tsx";
import { ResultTable } from "./ResultTable.tsx";
import { chamberName, colorOf, fmt, num } from "./util.ts";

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
                  </td>
                  <td>{fmt(c.t)}</td>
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

export default function StatePage() {
  const { run, settings } = useContext(RunCtx);
  const th = useTheme();
  useGeo();
  const id = useApp((s) => s.selected)!;
  const zoomed = useUi((u) => u.zoomed);
  const e = run.entities.find((x) => x.id === id);
  const district = e?.districts && zoomed !== null ? e.districts[zoomed] : null;
  const key = `${id}:${zoomed ?? ""}`;
  const [loading, setLoading] = useState(th.open === "load" && !reduceMotion());
  useEffect(() => {
    window.scrollTo({ top: 0 });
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
  const back = () => {
    if (district) setUi({ zoomed: null });
    else {
      setUi({ zoomed: null, hover: null });
      select(null);
    }
  };
  if (loading) return <Loader label={t("page.loading", { name: district ? `${e.name} ${fmt(zoomed! + 1)}` : e.name })} />;
  const pc = e.plurality >= 0 ? colorOf(run.parties[e.plurality], th.dark) : th.c.tile;
  return (
    <>
    {th.open === "wipe" && <div className="page-wipe" key={`w-${key}`} style={{ ["--pc" as string]: pc }} aria-hidden="true" />}
    <div className={`state-page open-${th.open}`} key={key} style={{ ["--pc" as string]: pc }}>
      <header className="page-head">
        <button type="button" className="page-back" onClick={back}>
          ‹ {district ? t("gm.backTo", { name: e.name }) : t("gm.backUS")}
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
              <span>{t("sp.districtOf", { n: zoomed! + 1, m: e.districts!.length })}</span>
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
            <ResultTable shares={shares} seats={district ? null : e.seats} turnout={!district && fips ? geo?.stateVotes.get(fips)?.[2] : undefined} parties={run.parties} settings={settings} winner={district ? district.winner : e.plurality} limit={8} />
          </section>
          <section className="page-card balance-card">
            <h3>{t("page.balance")}</h3>
            <p className="sub-note">{race}</p>
            <SeatBar compact />
          </section>
        </div>
        <div className="page-map">
          <MapRefToggles />
          <GeoMap layer="states" />
        </div>
      </div>
      <StatePanel />
      {!district && fips && <CountyTable fips={fips} />}
    </div>
    </>
  );
}
