// Advanced mode: move a place off the country, and a county, district, or precinct off that place.
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Vec3 } from "../engine/types.ts";
import { divergeFromState } from "../engine/diverge.ts";
import { barredIn } from "../engine/ballot.ts";
import { update, useApp, select } from "../state/store.ts";
import { geo, getAdmin, getUnits, useGeo } from "../state/geostore.ts";
import { setUi, useUi, type MapFocus } from "../state/hover.ts";
import { cutBy } from "./openPlace.ts";
import { withTickets } from "../engine/tickets.ts";
import { sim, RunCtx } from "./context.ts";
import { ENTITIES } from "../data/base.ts";
import { num, pct, signed } from "./util.ts";
import { t } from "../i18n/core.ts";
import { seatName } from "./seatNames.ts";
import { Tip } from "./Tip.tsx";

const AXES = [
  { k: 0, name: "axis.economy" },
  { k: 1, name: "axis.foreign" },
  { k: 2, name: "axis.culture" },
] as const;

function SelectButton({ kind, view }: { kind: MapFocus["kind"]; view?: "districts" | "counties" | "precincts" }) {
  const on = useUi((u) => u.selecting === kind);
  return (
    <button
      type="button"
      className="chip px-select"
      aria-pressed={on}
      onClick={() => {
        if (kind === "state") {
          setUi({ selecting: on ? null : "state", zoomed: null, hover: null });
          if (!on) select(null);
          return;
        }
        setUi({ selecting: on ? null : kind, ...(view ? { view, zoomed: null } : {}) });
      }}
    >
      {t("px.select")}
    </button>
  );
}

type Bag = "stateDiv" | "countyDiv" | "districtDiv" | "precinctDiv";
type PrefBag = "statePref" | "countyPref" | "districtPref" | "precinctPref";

function setPoints(bag: Bag, place: string, idx: string | null, party: string, v: number) {
  update((s) => {
    const next = { ...(s[bag] ?? {}) } as Record<string, unknown>;
    if (idx === null) {
      const row = { ...((next[place] as Record<string, number> | undefined) ?? {}) };
      if (v) row[party] = v;
      else delete row[party];
      if (Object.keys(row).length) next[place] = row;
      else delete next[place];
    } else {
      const placeRows = { ...((next[place] as Record<string, Record<string, number>> | undefined) ?? {}) };
      const row = { ...(placeRows[idx] ?? {}) };
      if (v) row[party] = v;
      else delete row[party];
      if (Object.keys(row).length) placeRows[idx] = row;
      else delete placeRows[idx];
      if (Object.keys(placeRows).length) next[place] = placeRows;
      else delete next[place];
    }
    return { [bag]: Object.keys(next).length ? next : undefined };
  }, `px:${bag}:${place}:${idx ?? ""}:${party}`);
}

function setLean(bag: PrefBag, place: string, idx: string | null, k: number, v: number) {
  update((s) => {
    const next = { ...(s[bag] ?? {}) } as Record<string, unknown>;
    const write = (cur: Vec3 | undefined) => {
      const row = [...(cur ?? [0, 0, 0])] as Vec3;
      row[k] = v;
      return row.some((n) => n) ? row : undefined;
    };
    if (idx === null) {
      const row = write(next[place] as Vec3 | undefined);
      if (row) next[place] = row;
      else delete next[place];
    } else {
      const placeRows = { ...((next[place] as Record<string, Vec3> | undefined) ?? {}) };
      const row = write(placeRows[idx]);
      if (row) placeRows[idx] = row;
      else delete placeRows[idx];
      if (Object.keys(placeRows).length) next[place] = placeRows;
      else delete next[place];
    }
    return { [bag]: Object.keys(next).length ? next : undefined };
  }, `pf:${bag}:${place}:${idx ?? ""}:${k}`);
}

function writeUnits(bag: "countyDiv" | "districtDiv" | "precinctDiv", place: string, idxs: string[], party: string, v: number) {
  update((s) => {
    const next = { ...(s[bag] ?? {}) } as Record<string, Record<string, Record<string, number>>>;
    const placeRows = { ...(next[place] ?? {}) };
    for (const idx of idxs) {
      const row = { ...(placeRows[idx] ?? {}) };
      if (v) row[party] = v;
      else delete row[party];
      if (Object.keys(row).length) placeRows[idx] = row;
      else delete placeRows[idx];
    }
    if (Object.keys(placeRows).length) next[place] = placeRows;
    else delete next[place];
    return { [bag]: Object.keys(next).length ? next : undefined };
  }, `px:${bag}:${place}:${idxs[0] ?? ""}:${party}`);
}

function writeLeans(bag: "countyPref" | "districtPref" | "precinctPref", place: string, idxs: string[], k: number, v: number) {
  update((s) => {
    const next = { ...(s[bag] ?? {}) } as Record<string, Record<string, Vec3>>;
    const placeRows = { ...(next[place] ?? {}) };
    for (const idx of idxs) {
      const row = [...(placeRows[idx] ?? [0, 0, 0])] as Vec3;
      row[k] = v;
      if (row.some((n) => n)) placeRows[idx] = row;
      else delete placeRows[idx];
    }
    if (Object.keys(placeRows).length) next[place] = placeRows;
    else delete next[place];
    return { [bag]: Object.keys(next).length ? next : undefined };
  }, `pf:${bag}:${place}:${idxs[0] ?? ""}:${k}`);
}

function clearUnits(bag: "countyDiv" | "districtDiv" | "precinctDiv", pref: "countyPref" | "districtPref" | "precinctPref", place: string, idxs: string[]) {
  update((s) => {
    const points = { ...(s[bag] ?? {}) } as Record<string, Record<string, unknown>>;
    const leans = { ...(s[pref] ?? {}) } as Record<string, Record<string, unknown>>;
    for (const box of [points, leans]) {
      const rows = { ...(box[place] ?? {}) };
      for (const idx of idxs) delete rows[idx];
      if (Object.keys(rows).length) box[place] = rows;
      else delete box[place];
    }
    return {
      [bag]: Object.keys(points).length ? points : undefined,
      [pref]: Object.keys(leans).length ? leans : undefined,
    };
  });
}

/** Keep a map pick in the short list, even when the search or the cut would hide it. */
function pin<T>(rows: T[], picked: T | undefined, same: (row: T) => boolean, n = 40): T[] {
  const slice = rows.slice(0, n);
  if (picked && !slice.some(same)) return [picked, ...slice.slice(0, n - 1)];
  return slice;
}

function clearBag(bag: Bag, pref: PrefBag, place: string, idx: string | null) {
  update((s) => {
    const points = { ...(s[bag] ?? {}) } as Record<string, unknown>;
    const leans = { ...(s[pref] ?? {}) } as Record<string, unknown>;
    const drop = (box: Record<string, unknown>) => {
      if (idx === null) delete box[place];
      else if (box[place] && typeof box[place] === "object") {
        const rows = { ...(box[place] as Record<string, unknown>) };
        delete rows[idx];
        if (Object.keys(rows).length) box[place] = rows;
        else delete box[place];
      }
    };
    drop(points);
    drop(leans);
    return {
      [bag]: Object.keys(points).length ? points : undefined,
      [pref]: Object.keys(leans).length ? leans : undefined,
    };
  });
}

function LevelEditor({
  place,
  idx,
  parent,
  points,
  pref,
  onPoint,
  onPref,
  onClear,
}: {
  place: string;
  idx: string | null;
  parent: number[];
  points: Record<string, number> | undefined;
  pref: Vec3 | undefined;
  onPoint: (party: string, v: number) => void;
  onPref: (k: number, v: number) => void;
  onClear: () => void;
}) {
  // (a primary's voters have no place on the three axes to move: its candidates' groups do that)
  const primary = useApp((st) => !!st.settings.primary);
  const s = useApp((st) => st.settings);
  const parties = s.parties.filter((p) => !barredIn(p, place, s));
  const e = sim.entities.find((x) => x.id === place);
  let prefDelta: number[] | undefined;
  if (e && pref?.some((v) => v)) {
    const prep = sim.model.prepare(e, s);
    const at = sim.model.evaluate(prep, [...e.pos]);
    const moved = sim.model.evaluate(prep, e.pos.map((v, i) => Math.max(-3.5, Math.min(3.5, v + pref[i]))));
    prefDelta = moved.map((v, j) => v - at[j]);
  }
  const result = points || pref?.some((v) => v) ? divergeFromState(parent, s.parties, points, prefDelta) : null;
  const name = ENTITIES.find((x) => x.id === place)?.name ?? place;
  return (
    <div className="px-edit">
      {parties.map((p) => {
        const j = s.parties.findIndex((x) => x.id === p.id);
        const v = points?.[p.id] ?? 0;
        const got = result ? result[j] : parent[j];
        return (
          <div className="ed-row" key={p.id}>
            <label htmlFor={`px-${place}-${idx ?? "s"}-${p.id}`}>{p.short}</label>
            <div className="axis">
              <div className="axis-line">
                <input
                  id={`px-${place}-${idx ?? "s"}-${p.id}`}
                  type="range"
                  min={-30}
                  max={30}
                  step={0.5}
                  value={v}
                  aria-label={t("px.divAria", { name: p.name, place: name })}
                  onChange={(ev) => onPoint(p.id, Math.max(-30, Math.min(30, Math.round(Number(ev.target.value) * 10) / 10)))}
                />
                <output>{v > 0 ? "+" : v < 0 ? "−" : "±"}{num(Math.abs(v))}</output>
              </div>
              <span className="axis-ends">
                <span>{t("px.state", { p: pct(parent[j] ?? 0) })}</span>
                <span>{t("px.here", { p: pct(got ?? 0) })}</span>
              </span>
            </div>
          </div>
        );
      })}
      {!primary && <>
      <p className="ed-label">{t("px.pref")}</p>
      {AXES.map((a) => {
        const v = pref?.[a.k] ?? 0;
        return (
          <div className="ed-row" key={a.k}>
            <label htmlFor={`pf-${place}-${idx ?? "s"}-${a.k}`}>{t(a.name)}</label>
            <div className="axis">
              <div className="axis-line">
                <input id={`pf-${place}-${idx ?? "s"}-${a.k}`} type="range" min={-1.5} max={1.5} step={0.1} value={v} onChange={(ev) => onPref(a.k, Math.round(Number(ev.target.value) * 10) / 10)} />
                <output>{signed(v, 1)}</output>
              </div>
            </div>
          </div>
        );
      })}
      </>}
      <button type="button" className="chip" onClick={onClear}>{t("px.clear")}</button>
    </div>
  );
}

export default function Precincts({ place, shares }: { place: string; shares: number[] }) {
  const s = useApp((st) => st.settings);
  const { run } = useContext(RunCtx);
  const g = useGeo();
  const focus = useUi((u) => u.focus);
  // an edited state (or a new one): the counties and precincts it holds now, in their own order
  const eff = useMemo(() => withTickets(s), [s]);
  const cut = useMemo(() => cutBy(place, eff), [eff, place]);
  const units = (cut ? sim.unitsFor(place, eff)?.units : undefined) ?? getUnits(place);
  const [q, setQ] = useState("");
  const [cq, setCq] = useState("");
  const country = run.national ?? shares;
  const entity = run.entities.find((e) => e.id === place);
  const fips = ENTITIES.find((e) => e.id === place)?.fips;
  const counties = useMemo(() => {
    const ids = cut ? [...(cut.counties.get(place) ?? []), ...(cut.partial.get(place) ?? [])] : fips && geo ? (geo.byState.get(fips) ?? []) : [];
    if (ids.length) return ids.map((ci) => ({ ci, name: geo?.counties[ci]?.name ?? `#${ci}` }));
    const ad = getAdmin(place);
    return ad ? ad.counties.map((c, ci) => ({ ci, name: c.name })) : [];
  }, [fips, g.version, place, cut]);
  const labels = useMemo(() => {
    if (!units) return [];
    return Array.from({ length: units.n }, (_, i) => {
      if (units.names?.[i]) return units.names[i];
      const ci = units.county[i];
      const county = ci >= 0 ? geo?.counties[ci]?.name : undefined;
      return county ? `${county} · ${i + 1}` : `#${i + 1}`;
    });
  }, [units, g.version]);
  const box = useRef<HTMLElement>(null);
  const precinctOn = focus?.kind === "precinct" ? focus.n : null;
  const countyOn = focus?.kind === "county" ? focus.n : null;
  const districtOn = focus?.kind === "district" ? focus.n : null;
  useEffect(() => {
    const el = box.current?.querySelector(".px-list button.on") as HTMLElement | null;
    const ol = el?.closest(".px-list") as HTMLElement | null;
    if (!ol || !el) return;
    const top = el.offsetTop - ol.offsetTop;
    if (top < ol.scrollTop) ol.scrollTop = top;
    else if (top + el.offsetHeight > ol.scrollTop + ol.clientHeight) ol.scrollTop = top + el.offsetHeight - ol.clientHeight;
  }, [countyOn, districtOn, precinctOn, q, cq]);
  const query = q.trim().toLowerCase();
  const unitRows = labels.map((name, i) => ({ name, i })).filter((row) => !query || row.name.toLowerCase().includes(query));
  const unitPick = precinctOn !== null && precinctOn >= 0 && precinctOn < labels.length ? { name: labels[precinctOn], i: precinctOn } : undefined;
  const shown = pin(unitRows, unitPick, (row) => row.i === precinctOn);
  const cquery = cq.trim().toLowerCase();
  const countyRows = counties.filter((c) => !cquery || c.name.toLowerCase().includes(cquery));
  const countyPick = countyOn !== null ? counties.find((c) => c.ci === countyOn) : undefined;
  const cshown = pin(countyRows, countyPick, (c) => c.ci === countyOn);
  const admin = precinctOn !== null && precinctOn <= -2 ? getAdmin(place)?.precincts[-precinctOn - 2] : undefined;
  const members = admin?.units.map(String) ?? [];
  const member0 = members[0];
  return (
    <section className="px" ref={box}>
      <h4 className="sp-sub"><Tip text={t("px.note")}>{t("px.title")}</Tip></h4>

      <div className="px-head">
        <h5>{t("px.stateTitle")}</h5>
        <SelectButton kind="state" />
      </div>
      <LevelEditor
          place={place}
          idx={null}
          parent={country}
          points={s.stateDiv?.[place]}
          pref={s.statePref?.[place]}
          onPoint={(party, v) => setPoints("stateDiv", place, null, party, v)}
          onPref={(k, v) => setLean("statePref", place, null, k, v)}
          onClear={() => clearBag("stateDiv", "statePref", place, null)}
      />

      <div className="px-head">
        <h5>{t("px.counties")}</h5>
        <SelectButton kind="county" view="counties" />
      </div>
      <input className="px-find" value={cq} placeholder={t("px.findCounty")} aria-label={t("px.findCounty")} onChange={(e) => setCq(e.target.value)} />
      <ul className="px-list">
        {cshown.map((c) => (
          <li key={c.ci}>
            <button type="button" className={countyOn === c.ci ? "on" : ""} aria-pressed={countyOn === c.ci} onClick={() => setUi({ focus: { kind: "county", n: c.ci }, view: "counties" })}>
              {c.name}
              {s.countyDiv?.[place]?.[String(c.ci)] || s.countyPref?.[place]?.[String(c.ci)] ? " ·" : ""}
            </button>
          </li>
        ))}
      </ul>
      {countyOn !== null && (
        <>
          <p className="px-picked">{countyPick?.name ?? `#${countyOn}`}</p>
          <LevelEditor
            place={place}
            idx={String(countyOn)}
            parent={shares}
            points={s.countyDiv?.[place]?.[String(countyOn)]}
            pref={s.countyPref?.[place]?.[String(countyOn)]}
            onPoint={(party, v) => setPoints("countyDiv", place, String(countyOn), party, v)}
            onPref={(k, v) => setLean("countyPref", place, String(countyOn), k, v)}
            onClear={() => clearBag("countyDiv", "countyPref", place, String(countyOn))}
          />
        </>
      )}

      {!!entity?.districts?.length && (
        <>
          <div className="px-head">
            <h5>{t("px.districts")}</h5>
            <SelectButton kind="district" view="districts" />
          </div>
          <ul className="px-list">
            {entity.districts.map((_, i) => (
              <li key={i}>
                <button type="button" className={districtOn === i ? "on" : ""} aria-pressed={districtOn === i} onClick={() => setUi({ focus: { kind: "district", n: i }, view: "districts", hover: i })}>
                  {seatName(entity, i) ?? t("bd.district", { n: i + 1 })}
                  {s.districtDiv?.[place]?.[String(i)] || s.districtPref?.[place]?.[String(i)] ? " ·" : ""}
                </button>
              </li>
            ))}
          </ul>
          {districtOn !== null && (
            <>
              <p className="px-picked">{seatName(entity, districtOn) ?? t("bd.district", { n: districtOn + 1 })}</p>
              <LevelEditor
                place={place}
                idx={String(districtOn)}
                parent={shares}
                points={s.districtDiv?.[place]?.[String(districtOn)]}
                pref={s.districtPref?.[place]?.[String(districtOn)]}
                onPoint={(party, v) => setPoints("districtDiv", place, String(districtOn), party, v)}
                onPref={(k, v) => setLean("districtPref", place, String(districtOn), k, v)}
                onClear={() => clearBag("districtDiv", "districtPref", place, String(districtOn))}
              />
            </>
          )}
        </>
      )}

      <div className="px-head">
        <h5>{t("px.precincts")}</h5>
        <SelectButton kind="precinct" view="precincts" />
      </div>
      {!units ? (
        <p className="sub-note">{t("px.loading")}</p>
      ) : (
        <>
          <input className="px-find" value={q} placeholder={t("px.find")} aria-label={t("px.find")} onChange={(e) => setQ(e.target.value)} />
          <ul className="px-list">
            {shown.map((row) => (
              <li key={row.i}>
                <button type="button" className={precinctOn === row.i ? "on" : ""} aria-pressed={precinctOn === row.i} onClick={() => setUi({ focus: { kind: "precinct", n: row.i }, view: "precincts" })}>
                  {row.name}
                  {s.precinctDiv?.[place]?.[String(row.i)] || s.precinctPref?.[place]?.[String(row.i)] ? " ·" : ""}
                </button>
              </li>
            ))}
          </ul>
          {labels.length > shown.length && <p className="sub-note">{t("px.more", { n: labels.length - shown.length })}</p>}
        </>
      )}
      {admin && members.length > 0 ? (
        <>
          <p className="px-picked">{admin.name}</p>
          <LevelEditor
            place={place}
            idx={`a${-precinctOn! - 2}`}
            parent={shares}
            points={s.precinctDiv?.[place]?.[member0]}
            pref={s.precinctPref?.[place]?.[member0]}
            onPoint={(party, v) => writeUnits("precinctDiv", place, members, party, v)}
            onPref={(k, v) => writeLeans("precinctPref", place, members, k, v)}
            onClear={() => clearUnits("precinctDiv", "precinctPref", place, members)}
          />
        </>
      ) : precinctOn !== null && precinctOn >= 0 ? (
        <>
          <p className="px-picked">{labels[precinctOn] ?? `#${precinctOn + 1}`}</p>
          <LevelEditor
            place={place}
            idx={String(precinctOn)}
            parent={shares}
            points={s.precinctDiv?.[place]?.[String(precinctOn)]}
            pref={s.precinctPref?.[place]?.[String(precinctOn)]}
            onPoint={(party, v) => setPoints("precinctDiv", place, String(precinctOn), party, v)}
            onPref={(k, v) => setLean("precinctPref", place, String(precinctOn), k, v)}
            onClear={() => clearBag("precinctDiv", "precinctPref", place, String(precinctOn))}
          />
        </>
      ) : null}
    </section>
  );
}
