import { ExitPoll } from "./Issues.tsx";
import { statusOf } from "../data/expandedDecades.ts";
import { decadeOf } from "../data/decades.ts";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import type { DistrictResult, EntityResult, PartyDef, RunResult, Settings } from "../engine/types.ts";
import { select, useApp } from "../state/store.ts";
import { setUi, useUi } from "../state/hover.ts";
import { RunCtx, sim } from "./context.ts";
import { colorOf, cssColor, fmt, ideologicalOrder, num, pct, useDark } from "./util.ts";
import { t, type Key } from "../i18n/core.ts";
import { Symbol } from "./Symbol.tsx";
import IdeologyChart from "./IdeologyChart.tsx";
import { getPlan, getUnits, useGeo } from "../state/geostore.ts";
import { ENTITIES } from "../data/base.ts";
import Precincts from "./Precincts.tsx";
import { seatName } from "./seatNames.ts";
import { Tip } from "./Tip.tsx";
import BallotCount from "./Count.tsx";
import { leadIn, ranked } from "../engine/ballots.ts";

const EXPANDED = new Set(ENTITIES.filter((x) => x.kind === "expanded").map((x) => x.id));

function Ladder({ districts, parties, drawn, seat }: { districts: DistrictResult[]; parties: PartyDef[]; drawn: boolean; /** a real constituency's name */ seat: (i: number) => string | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const dark = useDark();
  const [tip, setTip] = useState<{ x: number; y: number; i: number } | null>(null);
  // order left → right by lean; keep each district's own number when maps are drawn
  const order = districts.map((d, i) => ({ d, i, lean: d.winner >= 0 ? (parties[d.winner].pos[0] <= 0 ? 1 : -1) * d.margin : 0 })).sort((a, b) => b.lean - a.lean);
  const ds = order.map((o) => o.d);
  const idx = order.map((o, k) => (drawn ? o.i + 1 : k + 1));
  const n = ds.length;
  const layout = useRef({ cols: 1, cell: 10, gap: 2, bars: false, W: 300, H: 60 });

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const draw = () => {
      const W = c.parentElement!.clientWidth;
      const bars = n > 160;
      let cols = 1;
      let cell = 10;
      let H = 56;
      const gap = n > 60 ? 1 : 2;
      if (!bars) {
        cell = Math.min(34, Math.max(9, Math.floor(Math.sqrt((W * 120) / n)) - gap));
        cols = Math.max(1, Math.floor((W + gap) / (cell + gap)));
        H = Math.ceil(n / cols) * (cell + gap);
      }
      layout.current = { cols, cell, gap, bars, W, H };
      const dpr = window.devicePixelRatio || 1;
      c.width = W * dpr;
      c.height = H * dpr;
      c.style.width = `${W}px`;
      c.style.height = `${H}px`;
      const g = c.getContext("2d")!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      const alpha = (m: number) => 0.3 + 0.7 * Math.min(1, m / 0.3);
      if (bars) {
        for (let x = 0; x < W; x++) {
          const i0 = Math.floor((x / W) * n);
          const i1 = Math.max(i0 + 1, Math.floor(((x + 1) / W) * n));
          const count = new Map<number, number>();
          let m = 0;
          for (let i = i0; i < i1; i++) {
            count.set(ds[i].winner, (count.get(ds[i].winner) ?? 0) + 1);
            m += ds[i].margin;
          }
          const w = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
          g.globalAlpha = alpha(m / (i1 - i0));
          g.fillStyle = w >= 0 ? colorOf(parties[w], dark) : "#888";
          g.fillRect(x, 0, 1, H);
        }
      } else {
        ds.forEach((d, i) => {
          const x = (i % cols) * (cell + gap);
          const y = Math.floor(i / cols) * (cell + gap);
          g.globalAlpha = alpha(d.margin);
          g.fillStyle = d.winner >= 0 ? colorOf(parties[d.winner], dark) : "#888";
          g.beginPath();
          g.roundRect(x, y, cell, cell, Math.min(3, cell / 4));
          g.fill();
        });
      }
      g.globalAlpha = 1;
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(c.parentElement!);
    return () => ro.disconnect();
  }, [ds, n, parties, dark]);

  const hit = (e: React.MouseEvent) => {
    const b = ref.current!.getBoundingClientRect();
    const x = e.clientX - b.left;
    const y = e.clientY - b.top;
    const L = layout.current;
    let i: number;
    if (L.bars) i = Math.min(n - 1, Math.floor((x / L.W) * n));
    else {
      const col = Math.floor(x / (L.cell + L.gap));
      const row = Math.floor(y / (L.cell + L.gap));
      i = row * L.cols + col;
      if (col >= L.cols || i >= n) return setTip(null);
    }
    setTip({ x, y, i });
    if (drawn) setUi({ hover: order[i].i });
  };
  const d = tip ? ds[tip.i] : null;
  return (
    <div className="ladder" dir="ltr">
      <canvas
        ref={ref}
        onMouseMove={hit}
        onMouseLeave={() => {
          setTip(null);
          setUi({ hover: null });
        }}
        onClick={() => tip && drawn && setUi({ zoomed: order[tip.i].i })}
        style={{ cursor: drawn ? "pointer" : "default" }}
        aria-hidden="true"
      />
      {tip && d && (
        <div className="tip" style={{ left: Math.min(tip.x + 12, layout.current.W - 200), top: tip.y + 14 }}>
          <b>{seat(order[tip.i].i) ?? t("sp.districtOf", { n: idx[tip.i], m: n })}</b>
          <span>{d.winner >= 0 ? t("gm.by", { party: parties[d.winner].short, m: num(d.margin * 100) }) : t("sp.noWinner")}</span>
          {d.shares.length > 0 &&
            d.shares
              .map((v, j) => [v, j])
              .filter(([v]) => v > 0.005)
              .sort((a, b) => b[0] - a[0])
              .slice(0, 3)
              .map(([v, j]) => (
                <span key={j} className="tip-row">
                  <i style={{ background: cssColor(parties[j]) }} />
                  {parties[j].short}
                  {d.votes ? ` ${fmt(d.votes[j])}` : ""} <em>{pct(v * 100)}</em>
                </span>
              ))}
        </div>
      )}
      <div className="ladder-axis" aria-hidden="true">
        <span>{t("sp.mostLeft")}</span>
        <span>{t("sp.mostRight")}</span>
      </div>
    </div>
  );
}

export interface Race { id: string; name: string; label: string; m: number; w: number; v: number | null; /** seats or electors it settles */ n: number; /** the vote there, as fractions */ shares: number[] }
/** every race, the closest first */
export function closestRaces(run: RunResult, settings: Settings): Race[] {
  const races: Race[] = [];
  /** the winning margin in votes, where the precincts are counted */
  const lead = (votes: number[] | undefined, shares: number[], w: number) => {
    if (!votes || w < 0) return null;
    const second = shares.map((x, j) => [x, j]).filter(([, j]) => j !== w).sort((a, b) => b[0] - a[0])[0]?.[1];
    return Math.round((votes[w] ?? 0) - (second !== undefined ? (votes[second] ?? 0) : 0));
  };
  for (const e of run.entities) {
    // real-time election night: nothing to compare until votes are counted
    if (e.live && !e.liveIn) continue;
    if (e.areas) {
      // several seats elected together: how near the best loser came to the last of them
      e.areas.forEach((a, i) => a.last >= 0 && races.push({ id: e.id, name: e.name, label: e.areas!.length > 1 ? t("rb.area", { n: i + 1, m: e.areas!.length }) : t("sp.statewide"), m: a.margin, w: a.last, v: null, n: a.members.length, shares: a.shares }));
    } else if (e.districts) {
      const n = e.districts.length;
      e.districts.forEach((d, i) => d.winner >= 0 && races.push({ id: e.id, name: e.name, label: seatName(e, i) ?? t("sp.districtOf", { n: e.drawn ? i + 1 : n - i, m: n }), m: d.margin, w: d.winner, v: ranked(settings) ? null : lead(d.votes, d.shares, d.winner), n: 1, shares: d.final ?? (d.shares.length ? d.shares : e.shares.map((x) => x / 100)) }));
    } else if (e.total > 0) {
      const { winner, margin } = leadIn(e);
      if (winner >= 0) races.push({ id: e.id, name: e.name, label: t("sp.statewide"), m: margin, w: winner, v: e.race ? null : lead(e.counted, e.shares, winner), n: e.total, shares: e.shares.map((x) => x / 100) });
    }
  }
  return races.sort((a, b) => a.m - b.m);
}

function Closest() {
  const { run, settings } = useContext(RunCtx);
  const races = closestRaces(run, settings);
  return (
    <div className="closest">
      <h3><Tip text={t("sp.closestNote")}>{t("sp.closest")}</Tip></h3>
      <ol>
        {races.slice(0, 8).map((r, k) => (
          <li key={k} style={{ ["--party" as string]: cssColor(run.parties[r.w]) }}>
            <button type="button" onClick={() => select(r.id)}>
              <span className="sw" style={{ background: cssColor(run.parties[r.w]) }} aria-hidden="true" />
              <span className="cl-name">{r.name}</span>
              <span className="cl-where">{r.label}</span>
              <span className="cl-m">
                {run.parties[r.w].short} +{num(r.m * 100)}
                {r.v !== null && <small className="cl-v">{t("sp.byVotes", { n: fmt(r.v) })}</small>}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

type Sort = "number" | "closest" | "left" | "right";

/** What the units are called, for places that don't use precincts */
const UNIT_NOUN: Record<string, Key> = {
  AB: "unit.pd", BC: "unit.pd", MB: "unit.pd", NB: "unit.pd", NL: "unit.pd", NS: "unit.pd", ON: "unit.pd", PE: "unit.pd", QC: "unit.pd", SK: "unit.pd", NT: "unit.pd",
  PR: "unit.PR", GU: "unit.GU", AS: "unit.AS", JP: "unit.municipalities", KR: "unit.KR", KP: "unit.KP", PH: "unit.PH", CU: "unit.municipios", VE: "unit.municipios", GL: "unit.municipalities",
};

/** Every district's vote, in a list that follows the map. */
function DistrictList({ e, parties, drawn }: { e: EntityResult; parties: PartyDef[]; drawn: boolean }) {
  const ds = e.districts!;
  const plan = getPlan(e.planKey) ?? (e.planKey ? sim.planByKey(e.planKey)?.plan : undefined);
  const focus = useUi((u) => u.focus);
  const selecting = useUi((u) => u.selecting);
  const hover = useUi((u) => u.hover);
  const zoomed = useUi((u) => u.zoomed);
  const [sort, setSort] = useState<Sort>("number");
  const [limit, setLimit] = useState(60);
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => setLimit(60), [e.id]);
  const order = useMemo(() => {
    const idx = ds.map((_, i) => i);
    const lean = (i: number) => (ds[i].winner >= 0 ? (parties[ds[i].winner].pos[0] <= 0 ? -1 : 1) * ds[i].margin : 0);
    if (sort === "closest") idx.sort((a, b) => ds[a].margin - ds[b].margin);
    if (sort === "left") idx.sort((a, b) => lean(a) - lean(b));
    if (sort === "right") idx.sort((a, b) => lean(b) - lean(a));
    return idx;
  }, [ds, parties, sort]);
  // keep the hovered or zoomed district in view
  const focusIdx = zoomed ?? hover;
  useEffect(() => {
    if (focusIdx === null) return;
    const pos = order.indexOf(focusIdx);
    if (pos >= limit) setLimit(Math.ceil((pos + 1) / 60) * 60);
    // scroll the list only (scrollIntoView would move the whole page)
    const ol = listRef.current;
    const el = ol?.querySelector(`[data-d="${focusIdx}"]`) as HTMLElement | null;
    if (ol && el) {
      const top = el.offsetTop - ol.offsetTop;
      if (top < ol.scrollTop) ol.scrollTop = top;
      else if (top + el.offsetHeight > ol.scrollTop + ol.clientHeight) ol.scrollTop = top + el.offsetHeight - ol.clientHeight;
    }
  }, [focusIdx, order, limit]);
  return (
    <div className="dlist">
      <div className="dlist-head">
        <button type="button" className={selecting === "district" ? "chip px-select on" : "chip px-select"} aria-pressed={selecting === "district"} onClick={() => setUi({ selecting: selecting === "district" ? null : "district", view: "districts" })}>
          {t("px.select")}
        </button>
        <label>
          {t("sp.order")}{" "}
          <select value={sort} onChange={(ev) => setSort(ev.target.value as Sort)}>
            <option value="number">{t("sp.byNumber")}</option>
            <option value="closest">{t("sp.closestFirst")}</option>
            <option value="left">{t("sp.leftFirst")}</option>
            <option value="right">{t("sp.rightFirst")}</option>
          </select>
        </label>
      </div>
      <ol ref={listRef} style={{ position: "relative" }} onMouseLeave={() => setUi({ hover: null })}>
        {order.slice(0, limit).map((i) => {
          const d = ds[i];
          const top = d.shares.length
            ? d.shares
                .map((v, j) => [v, j])
                .filter(([v]) => v > 0.004)
                .sort((a, b) => b[0] - a[0])
            : [];
          const seat = seatName(e, i);
          return (
            <li key={i} data-d={i} className={(hover === i || (focus?.kind === "district" && focus.n === i) ? "hot " : "") + (zoomed === i ? "on" : "")}>
              <button
                type="button"
                disabled={!drawn}
                onMouseEnter={() => drawn && setUi({ hover: i })}
                onFocus={() => drawn && setUi({ hover: i })}
                onClick={() => {
                  if (!drawn) return;
                  if (selecting === "district") setUi({ focus: { kind: "district", n: i }, view: "districts", hover: i });
                  else setUi({ zoomed: zoomed === i ? null : i });
                }}
                aria-label={(seat ? `${seat}. ` : "") + (d.winner >= 0 ? t("sp.distAria", { n: i + 1, party: parties[d.winner].name, m: num(d.margin * 100) }) : t("sp.distAriaNone", { n: i + 1 }))}
              >
                <span className="dl-num">{drawn ? fmt(i + 1) : "·"}</span>
                <span className="dl-bar" aria-hidden="true">
                  {top.map(([v, j]) => (
                    <i key={j} style={{ width: `${v * 100}%`, background: cssColor(parties[j]) }} />
                  ))}
                </span>
                <span className="dl-win">
                  {d.winner >= 0 ? (
                    <>
                      <span className="sw" style={{ background: cssColor(parties[d.winner]) }} aria-hidden="true" />
                      {parties[d.winner].short}{!d.area && ` +${num(d.margin * 100)}`}
                    </>
                  ) : (
                    "–"
                  )}
                </span>
                <span className="dl-shares">
                  {seat && <b>{seat}</b>}
                  {seat && top.length ? " · " : ""}
                  {top.slice(0, 3).map(([v, j]) => `${parties[j].short}${d.votes ? ` ${fmt(d.votes[j])}` : ""} ${pct(v * 100)}`).join(" · ")}
                  {plan && plan.n === ds.length ? ` · ${t("sp.people", { n: plan.dPop[i] })}` : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {limit < ds.length && (
        <button type="button" className="more" onClick={() => setLimit((l) => l + 120)}>
          {t("sp.more", { n: ds.length - limit })}
        </button>
      )}
    </div>
  );
}

export default function StatePanel() {
  const { run, settings } = useContext(RunCtx);
  const g = useGeo();
  const id = useApp((s) => s.selected);
  const zoomed = useUi((u) => u.zoomed);
  const e = run.entities.find((x) => x.id === id);
  if (!e) return <aside className="statepanel"><Closest /></aside>;
  const order = ideologicalOrder(run.parties).filter((j) => e.seats[j] > 0 || e.shares[j] >= 0.5);
  const drawer = e.drawer === "R" || e.drawer === "D" ? e.drawer : null;
  const dCount = e.districts?.length ?? 0;
  // edited states' and hand-drawn maps are made by the engine itself
  const own = !getPlan(e.planKey) && e.planKey ? sim.planByKey(e.planKey) : null;
  const units = getUnits(e.id) ?? own?.units;
  const plan = getPlan(e.planKey) ?? own?.plan;
  const stats = plan?.stats;
  const hand = !!e.planKey?.startsWith("H");
  /** how the place's district map was made; "" while it isn't in */
  const made =
    stats?.real === "uk" || stats?.real === "de"
      ? `${t(stats.real === "uk" ? "gov.ukReal" : "gov.deReal")}.`
      : stats?.real === "au"
        ? `${t("sp.auReal")}.`
      : stats?.real === "fr"
        ? `${t("sp.frReal")}.`
      : stats?.real === "ca"
        ? `${t("sp.caReal")}.`
        : stats?.real
          ? t("sp.real")
        : hand
          ? t("sp.hand", { p: pct((stats?.maxDev ?? 0) * 100) })
          : e.drawn
            ? t(own ? "sp.editedDrawn" : "sp.drawn", { n: units?.n ?? 0, units: t(UNIT_NOUN[e.id] ?? "unit.precincts") }) +
              (drawer ? t(drawer === "R" ? "sp.leanR" : "sp.leanD", { basis: e.drawerBasis ?? "" }) : e.drawerBasis ? t("sp.fairBasis", { basis: e.drawerBasis }) : t("sp.fair")) +
              (stats && stats.maxDev > 0 ? t(EXPANDED.has(e.id) ? "sp.statsRegions" : "sp.statsCounties", { p: pct(stats.maxDev * 100), n: stats.countiesSplit }) + (stats.maps > 1 ? t("sp.best", { n: stats.maps }) : "") : "") +
              "."
            : "";
  return (
    <aside className="statepanel" aria-label={t("sp.details", { name: e.name })}>
      <div className="sp-head">
        <h3>{e.name}</h3>
        <button
          type="button"
          className="close"
          onClick={() => {
            setUi({ hover: null, zoomed: null });
            select(null);
          }}
          aria-label={t("sp.closeAria")}
        >
          {t("sp.close")}
        </button>
      </div>
      <p className="sp-total">
        {t(settings.chamber === "president" ? "n.ev" : "n.seats", { n: e.total })}
        {e.overhang > 0 && `, ${t("sp.overhang", { n: e.overhang })}`}
        {!!e.uncovered && `, ${t("sp.uncovered", { n: e.uncovered })}`}
      </p>
      {(() => {
        const st = statusOf(e.id, decadeOf(settings.decade).id);
        return st && settings.expanded ? <p className="sp-status">{t("exp.then", { status: t(`exp.st.${st}` as Key) })}</p> : null;
      })()}
      {e.live && (
        <p className={`sp-live ${e.live}`}>
          <b>{t(e.live === "called" ? "live.stCalled" : e.live === "open" ? "live.stOpen" : "live.stCounting")}</b>
          {e.live !== "open" && <span> · {t("live.counted", { p: pct((e.liveIn ?? 0) * 100, 0) })}</span>}
        </p>
      )}
      <div className="seatbar compact" dir="ltr">
        <div className="seatbar-track">
          {order.filter((j) => e.seats[j] > 0).map((j) => (
            <span key={j} className="seg" style={{ flexGrow: e.seats[j], background: cssColor(run.parties[j]) }} />
          ))}
        </div>
      </div>
      <Precincts place={e.id} shares={e.shares} />
      <h4 className="sp-sub">{t("sp.howVoted", { name: e.name })}</h4>
      <table className="sp-table">
        <thead>
          <tr>
            <th scope="col">{t("sp.party")}</th>
            <th scope="col">{t(ranked(settings) ? "rb.first" : "sp.votes")}</th>
            <th scope="col">{t(e.listSeats ? "sp.district" : "sp.seats")}</th>
            {e.listSeats && <th scope="col">{t(settings.system === "mmp" ? "sp.topup" : "sp.list")}</th>}
          </tr>
        </thead>
        <tbody>
          {order.map((j) => (
            <tr key={j}>
              <th scope="row">
                <Symbol party={run.parties[j]} />
                {run.parties[j].name}
              </th>
              <td className="nowrap">{e.counted ? `${fmt(e.counted[j])} · ${pct(e.shares[j])}` : pct(e.shares[j])}</td>
              <td className="strong">{fmt(e.seats[j] - (e.listSeats?.[j] ?? 0))}</td>
              {e.listSeats && <td className="strong">{fmt(e.listSeats[j])}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <BallotCount e={e} district={zoomed} />
      <ExitPoll place={e.id} />
      {e.districts && (
        <>
          <h4><Tip text={made && `${made}\n${t("sp.hover")}`}>{t("sp.howDistricts", { n: dCount })}</Tip></h4>
          {!made && <p className="sub-note">{t(g.status === "ready" ? "sp.loadingPlan" : "sp.simulated")}</p>}
          <DistrictList e={e} parties={run.parties} drawn={e.drawn} />
          <h4>{t("sp.leftToRight")}</h4>
          <Ladder districts={e.districts} parties={run.parties} drawn={e.drawn} seat={(i) => seatName(e, i)} />
          {e.districts.some((d) => d.pos) && (
            <>
              <h4><Tip text={t("sp.whereSitNote")}>{t("sp.whereSit")}</Tip></h4>
              <IdeologyChart districts={e.districts} parties={run.parties} removed={settings.removed} />
            </>
          )}
        </>
      )}
    </aside>
  );
}
