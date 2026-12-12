// Advanced mode: move one precinct off its state's share, and off its state's preferences.
import { useMemo, useState } from "react";
import type { Settings, Vec3 } from "../engine/types.ts";
import { divergeFromState } from "../engine/diverge.ts";
import { barredIn } from "../engine/ballot.ts";
import { update, useApp } from "../state/store.ts";
import { geo, getUnits, useGeo } from "../state/geostore.ts";
import { sim } from "./context.ts";
import { ENTITIES } from "../data/base.ts";
import { num, pct, signed } from "./util.ts";
import { t } from "../i18n/core.ts";

const AXES = [
  { k: 0, name: "axis.economy" },
  { k: 1, name: "axis.foreign" },
  { k: 2, name: "axis.culture" },
] as const;

function setDiv(place: string, idx: string, party: string, v: number) {
  update((s) => {
    const placeRows = { ...(s.precinctDiv?.[place] ?? {}) };
    const row = { ...(placeRows[idx] ?? {}) };
    if (v) row[party] = v;
    else delete row[party];
    if (Object.keys(row).length) placeRows[idx] = row;
    else delete placeRows[idx];
    const precinctDiv = { ...(s.precinctDiv ?? {}) };
    if (Object.keys(placeRows).length) precinctDiv[place] = placeRows;
    else delete precinctDiv[place];
    return { precinctDiv: Object.keys(precinctDiv).length ? precinctDiv : undefined };
  }, `px:${place}:${idx}:${party}`);
}

function setPref(place: string, idx: string, k: number, v: number) {
  update((s) => {
    const placeRows = { ...(s.precinctPref?.[place] ?? {}) };
    const row = [...(placeRows[idx] ?? [0, 0, 0])] as Vec3;
    row[k] = v;
    if (row.some((n) => n)) placeRows[idx] = row;
    else delete placeRows[idx];
    const precinctPref = { ...(s.precinctPref ?? {}) };
    if (Object.keys(placeRows).length) precinctPref[place] = placeRows;
    else delete precinctPref[place];
    return { precinctPref: Object.keys(precinctPref).length ? precinctPref : undefined };
  }, `pf:${place}:${idx}:${k}`);
}

function clearPrecinct(place: string, idx: string) {
  update((s) => {
    const div = { ...(s.precinctDiv ?? {}) };
    const pref = { ...(s.precinctPref ?? {}) };
    if (div[place]) {
      const rows = { ...div[place] };
      delete rows[idx];
      if (Object.keys(rows).length) div[place] = rows;
      else delete div[place];
    }
    if (pref[place]) {
      const rows = { ...pref[place] };
      delete rows[idx];
      if (Object.keys(rows).length) pref[place] = rows;
      else delete pref[place];
    }
    return {
      precinctDiv: Object.keys(div).length ? div : undefined,
      precinctPref: Object.keys(pref).length ? pref : undefined,
    };
  });
}

/** What this precinct would cast, from the state's share plus the divergences set so far. */
function preview(place: string, idx: string, stateShares: number[], s: Settings): number[] | null {
  const pts = s.precinctDiv?.[place]?.[idx];
  const pref = s.precinctPref?.[place]?.[idx];
  if (!pts && !pref) return null;
  const e = sim.entities.find((x) => x.id === place);
  let prefDelta: number[] | undefined;
  if (e && pref && pref.some((v) => v)) {
    const prep = sim.model.prepare(e, s);
    const at = sim.model.evaluate(prep, [...e.pos]);
    const shifted = e.pos.map((v, i) => Math.max(-3.5, Math.min(3.5, v + pref[i])));
    const moved = sim.model.evaluate(prep, shifted);
    prefDelta = moved.map((v, j) => v - at[j]);
  }
  return divergeFromState(stateShares, s.parties, pts, prefDelta);
}

export default function Precincts({ place, shares }: { place: string; shares: number[] }) {
  const s = useApp((st) => st.settings);
  const g = useGeo();
  const units = getUnits(place);
  const [q, setQ] = useState("");
  const [pick, setPick] = useState<number | null>(null);
  const labels = useMemo(() => {
    if (!units) return [];
    return Array.from({ length: units.n }, (_, i) => {
      if (units.names?.[i]) return units.names[i];
      const ci = units.county[i];
      const county = ci >= 0 ? geo?.counties[ci]?.name : undefined;
      return county ? `${county} · ${i + 1}` : `#${i + 1}`;
    });
  }, [units, g.version]);
  if (!s.advanced) return null;
  const query = q.trim().toLowerCase();
  const shown = labels
    .map((name, i) => ({ name, i }))
    .filter((row) => !query || row.name.toLowerCase().includes(query))
    .slice(0, 40);
  const idx = pick === null ? "" : String(pick);
  const on = pick !== null && labels[pick];
  const result = on ? preview(place, idx, shares, s) : null;
  const parties = s.parties.filter((p) => !barredIn(p, place, s));
  return (
    <section className="px">
      <h4 className="sp-sub">{t("px.title")}</h4>
      <p className="sub-note">{t("px.note")}</p>
      {!units ? (
        <p className="sub-note">{t("px.loading")}</p>
      ) : (
        <>
          <input className="px-find" value={q} placeholder={t("px.find")} aria-label={t("px.find")} onChange={(e) => setQ(e.target.value)} />
          <ul className="px-list">
            {shown.map((row) => {
              const touched = !!(s.precinctDiv?.[place]?.[String(row.i)] || s.precinctPref?.[place]?.[String(row.i)]);
              return (
                <li key={row.i}>
                  <button type="button" className={pick === row.i ? "on" : ""} aria-pressed={pick === row.i} onClick={() => setPick(pick === row.i ? null : row.i)}>
                    {row.name}
                    {touched ? " ·" : ""}
                  </button>
                </li>
              );
            })}
          </ul>
          {labels.length > shown.length && <p className="sub-note">{t("px.more", { n: labels.length - shown.length })}</p>}
        </>
      )}
      {on && pick !== null && (
        <div className="px-edit">
          <p className="ed-label">{labels[pick]}</p>
          {parties.map((p) => {
            const j = s.parties.findIndex((x) => x.id === p.id);
            const v = s.precinctDiv?.[place]?.[idx]?.[p.id] ?? 0;
            const got = result ? result[j] : shares[j];
            return (
              <div className="ed-row" key={p.id}>
                <label htmlFor={`px-${place}-${idx}-${p.id}`}>{p.short}</label>
                <div className="axis">
                  <div className="axis-line">
                    <input
                      id={`px-${place}-${idx}-${p.id}`}
                      type="range"
                      min={-30}
                      max={30}
                      step={0.5}
                      value={v}
                      aria-label={t("px.divAria", { name: p.name, place: ENTITIES.find((e) => e.id === place)?.name ?? place })}
                      onChange={(e) => setDiv(place, idx, p.id, Math.max(-30, Math.min(30, Math.round(Number(e.target.value) * 10) / 10)))}
                    />
                    <output>{v > 0 ? "+" : v < 0 ? "−" : "±"}{num(Math.abs(v))}</output>
                  </div>
                  <span className="axis-ends">
                    <span>{t("px.state", { p: pct(shares[j]) })}</span>
                    <span>{t("px.here", { p: pct(got) })}</span>
                  </span>
                </div>
              </div>
            );
          })}
          <p className="ed-label">{t("px.pref")}</p>
          {AXES.map((a) => {
            const v = s.precinctPref?.[place]?.[idx]?.[a.k] ?? 0;
            return (
              <div className="ed-row" key={a.k}>
                <label htmlFor={`pf-${place}-${idx}-${a.k}`}>{t(a.name)}</label>
                <div className="axis">
                  <div className="axis-line">
                    <input id={`pf-${place}-${idx}-${a.k}`} type="range" min={-1.5} max={1.5} step={0.1} value={v} onChange={(e) => setPref(place, idx, a.k, Math.round(Number(e.target.value) * 10) / 10)} />
                    <output>{signed(v, 1)}</output>
                  </div>
                </div>
              </div>
            );
          })}
          <button type="button" className="chip" onClick={() => clearPrecinct(place, idx)}>
            {t("px.clear")}
          </button>
        </div>
      )}
    </section>
  );
}
