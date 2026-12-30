// Advanced mode: the Issues tab (Simple or Advanced, how much each issue matters, each party's
// stances) and the exit polls (how each group voted, nationally and in a state).
import { useContext, useMemo, useState } from "react";
import type { PartyDef, Settings } from "../engine/types.ts";
import { CATEGORIES, DIMENSIONS, ISSUES, eraIssues, type DimensionId, type IssueId } from "../data/issues.ts";
import { defaultStance, dimensionsOn, exitPoll, issueWeight, stancesOf, type ExitRow } from "../engine/issues.ts";
import { withTickets } from "../engine/tickets.ts";
import { WinSection } from "./PopWindow.tsx";
import { Tip } from "./Tip.tsx";
import { RIB_ICON } from "./Ribbon.tsx";
import { stateComposition } from "../data/demography.ts";
import { primaryPoll } from "../engine/primaryVote.ts";
import { decadeOf } from "../data/decades.ts";
import { slateKey } from "../data/eras.ts";
import { update, useApp } from "../state/store.ts";
import { localParty, t, type Key } from "../i18n/core.ts";
import { Contest, Oval } from "./Ballot.tsx";
import { RunCtx } from "./context.ts";
import { Symbol } from "./Symbol.tsx";
import { cssColor, pct, signed } from "./util.ts";

const slateOf = (s: Settings) => {
  const d = decadeOf(s.decade).id;
  return slateKey(d, s.year);
};

const shownMul = (map: Partial<Record<string, number>> | undefined, id: string) => {
  const v = map?.[id];
  return typeof v === "number" && Number.isFinite(v) ? v : 1;
};
const turnDirty = (s: Settings) => !!(s.baseTurnout && Object.keys(s.baseTurnout).length) || !!(s.groupTurnout && Object.keys(s.groupTurnout).length);

export function chooseAdvanced(on: boolean) {
  update(() => ({ advanced: on || undefined }));
}

/** Settings: Simple or Advanced, and in Advanced the issues and the parties' stances. */
export function IssuesContest() {
  const s = useApp((st) => st.settings);
  const [pid, setPid] = useState<string>("");
  const removed = new Set(s.removed);
  const parties = s.parties.filter((p) => !removed.has(p.id));
  const party = parties.find((p) => p.id === pid) ?? parties[0];
  const era = eraIssues(slateOf(s));
  const setWeight = (iss: IssueId, v: number) => update((st) => ({ issueWeight: { ...st.issueWeight, [iss]: Math.round(v * 10) / 10 } }), `iw:${iss}`);
  const setMul = (key: "baseTurnout" | "groupTurnout", id: string, v: number, group: string) =>
    update((st) => {
      const next = { ...(st[key] ?? {}) };
      const n = Math.max(0, Math.min(2, Math.round(v * 10) / 10));
      if (n === 1) delete next[id];
      else next[id] = n;
      return { [key]: Object.keys(next).length ? next : undefined };
    }, group);
  const setStance = (p: PartyDef, iss: IssueId, v: number) =>
    update((st) => ({ parties: st.parties.map((x) => (x.id === p.id ? { ...x, stances: { ...x.stances, [iss]: Math.round(v * 10) / 10 } } : x)) }), `st:${p.id}:${iss}`);
  const resetParty = (p: PartyDef) =>
    update((st) => ({ parties: st.parties.map((x) => {
      if (x.id !== p.id) return x;
      const { stances: _s, ...rest } = x;
      return rest;
    }) }));
  return (
    <Contest id="issues" title={t("iss.q")} tip={t("iss.note")}>
      <div className="opts">
        <Oval name="model" ico="axes" checked={!s.advanced} onChange={() => chooseAdvanced(false)} label={t("iss.simple")} desc={t("iss.simpleD")} />
        <Oval name="model" ico="people" checked={!!s.advanced} onChange={() => chooseAdvanced(true)} label={t("iss.advanced")} desc={t("iss.advancedD")} />
      </div>
      {s.advanced && (
        <>
          <WinSection label={t("iss.weightQ")} icon={RIB_ICON.scales(32)}>
          <h4 className="iss-sub"><Tip text={t("iss.weightNote")}>{t("iss.weightQ")}</Tip></h4>
          <ul className="iss-list">
            {ISSUES.map((iss) => {
              const w = issueWeight(s, iss);
              const id = `iw-${iss}`;
              return (
                <li key={iss} className="ed-row">
                  <label htmlFor={id}>
                    {t(`iss.${iss}` as Key)}
                    <span className="iss-era" title={t("iss.eraTitle")}>{t("iss.era", { p: pct(era.salience[iss] * 100, 0) })}</span>
                  </label>
                  <div className="axis-line">
                    <input id={id} type="range" min={0} max={3} step={0.1} value={w} onChange={(e) => setWeight(iss, Number(e.target.value))} />
                    <output htmlFor={id}>×{w.toFixed(1)}</output>
                  </div>
                </li>
              );
            })}
          </ul>
          </WinSection>
          <WinSection label={t("iss.turnQ")} icon={RIB_ICON.sliders(32)}>
            <h4 className="iss-sub"><Tip text={t("iss.turnNote")}>{t("iss.turnQ")}</Tip></h4>
            <h4 className="iss-sub">{t("iss.turnBase")}</h4>
            <ul className="iss-list">
              {parties.map((p) => {
                const v = shownMul(s.baseTurnout, p.id);
                const id = `bt-${p.id}`;
                return (
                  <li key={p.id} className="ed-row">
                    <label htmlFor={id}>{localParty(p).name}</label>
                    <div className="axis-line">
                      <input id={id} type="range" min={0} max={2} step={0.1} value={v} onChange={(e) => setMul("baseTurnout", p.id, Number(e.target.value), `bt:${p.id}`)} />
                      <output htmlFor={id}>×{v.toFixed(1)}</output>
                    </div>
                  </li>
                );
              })}
            </ul>
            <h4 className="iss-sub">{t("iss.turnGroups")}</h4>
            {dimensionsOn(s).map((dim) => (
              <div key={dim}>
                <h4 className="iss-sub">{t(`ex.dim.${dim}` as Key)}</h4>
                <ul className="iss-list">
                  {CATEGORIES.filter(([, d]) => d === dim).map(([cat]) => {
                    const v = shownMul(s.groupTurnout, cat);
                    const id = `gt-${cat}`;
                    return (
                      <li key={cat} className="ed-row">
                        <label htmlFor={id}>{t(`ex.cat.${cat}` as Key)}</label>
                        <div className="axis-line">
                          <input id={id} type="range" min={0} max={2} step={0.1} value={v} onChange={(e) => setMul("groupTurnout", cat, Number(e.target.value), `gt:${cat}`)} />
                          <output htmlFor={id}>×{v.toFixed(1)}</output>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            <div className="ed-actions">
              <button type="button" onClick={() => update({ baseTurnout: undefined, groupTurnout: undefined })} disabled={!turnDirty(s)}>
                {t("iss.turnReset")}
              </button>
            </div>
          </WinSection>
          {party && (
            <>
              <WinSection label={t("iss.stanceQ")} icon={RIB_ICON.people(32)}>
              <h4 className="iss-sub">{t("iss.stanceQ")}</h4>
              <div className="tpl-row">
                <label htmlFor="iss-party">{t("iss.party")}</label>
                <select id="iss-party" value={party.id} onChange={(e) => setPid(e.target.value)}>
                  {parties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {localParty(p).name}
                    </option>
                  ))}
                </select>
              </div>
              <ul className="iss-list">
                {ISSUES.map((iss, i) => {
                  const v = stancesOf(party)[i];
                  const d = defaultStance(party, iss);
                  const id = `st-${iss}`;
                  return (
                    <li key={iss} className="ed-row">
                      <label htmlFor={id}>{t(`iss.${iss}` as Key)}</label>
                      <div className="axis">
                        <div className="axis-line">
                          <input id={id} type="range" min={-3} max={3} step={0.1} value={v} onChange={(e) => setStance(party, iss, Number(e.target.value))} aria-describedby={`${id}-d`} />
                          <output htmlFor={id}>{signed(v, 1)}</output>
                        </div>
                        <span className="axis-ends" aria-hidden="true">
                          <span>{t(`iss.${iss}.lo` as Key)}</span>
                          <span>{t(`iss.${iss}.hi` as Key)}</span>
                        </span>
                        <span id={`${id}-d`} className="sub-note">{t("iss.default", { v: signed(d, 1) })}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="ed-actions">
                <button type="button" onClick={() => resetParty(party)} disabled={!party.stances}>
                  {t("iss.reset")}
                </button>
              </div>
              </WinSection>
            </>
          )}
        </>
      )}
    </Contest>
  );
}

function Poll({ rows, parties }: { rows: Record<DimensionId, ExitRow[]>; parties: PartyDef[] }) {
  const [dim, setDim] = useState<DimensionId>("race");
  const list = rows[dim];
  // the parties that matter here: the top three overall
  const top = parties
    .map((p, j) => ({ p, j, v: list.reduce((a, r) => a + r.shares[j] * r.weight, 0) }))
    .filter((x) => x.v >= 0.5)
    .sort((a, b) => b.v - a.v)
    .slice(0, 3);
  return (
    <div className="exit">
      <div className="seg exit-dims" role="radiogroup" aria-label={t("ex.by")}>
        {DIMENSIONS.map((d) => (
          <button key={d} type="button" role="radio" aria-checked={dim === d} onClick={() => setDim(d)}>
            {t(`ex.dim.${d}` as Key)}
          </button>
        ))}
      </div>
      <table className="exit-table">
        <thead>
          <tr>
            <th scope="col">{t("ex.group")}</th>
            <th scope="col">{t("ex.share")}</th>
            {top.map(({ p }) => (
              <th key={p.id} scope="col" title={localParty(p).name}>
                <Symbol party={p} /> {localParty(p).short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {list.map((r) => (
            <tr key={r.cat}>
              <th scope="row">{t(`ex.cat.${r.cat}` as Key)}</th>
              <td>{pct(r.weight * 100, 0)}</td>
              {top.map(({ p, j }) => (
                <td key={p.id}>
                  <span className="exit-bar" style={{ width: `${Math.round(r.shares[j])}%`, background: cssColor(p) }} />
                  {pct(r.shares[j], 0)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** How each group voted: in one state (place) or across the country. */
export function ExitPoll({ place }: { place?: string }) {
  const { run, settings } = useContext(RunCtx);
  const slate = slateOf(settings);
  const decade = decadeOf(settings.decade).id;
  // the tickets' stances and who the candidates are show in the groups' votes
  const eff = useMemo(() => withTickets(settings), [settings]);
  const rows = useMemo(() => {
    if (!settings.advanced) return null;
    const P = run.parties.length;
    const states = run.entities.filter((e) => (place ? e.id === place : e.id.length === 2) && e.shares.length);
    const sum = {} as Record<DimensionId, ExitRow[]>;
    let any = false;
    for (const e of states) {
      const comp = stateComposition(e.id, decade);
      if (!comp) continue;
      // a primary's voters are the party's own, with their own choices
      const ep = eff.primary ? primaryPoll(eff, e.id) : exitPoll(comp, e.shares, eff, slate);
      const w = e.cast ?? e.total ?? 1;
      for (const d of DIMENSIONS) {
        sum[d] ??= ep[d].map((r) => ({ cat: r.cat, weight: 0, shares: new Array(P).fill(0) }));
        ep[d].forEach((r, k) => {
          const row = sum[d][k];
          row.weight += r.weight * w;
          for (let j = 0; j < P; j++) row.shares[j] += r.shares[j] * r.weight * w;
        });
      }
      any = true;
    }
    if (!any) return null;
    for (const d of DIMENSIONS) {
      const tot = sum[d].reduce((a, r) => a + r.weight, 0) || 1;
      for (const r of sum[d]) {
        for (let j = 0; j < P; j++) r.shares[j] /= r.weight || 1;
        r.weight /= tot;
      }
    }
    return sum;
  }, [run, eff, slate, decade, place, settings.advanced]);
  if (!rows) return null;
  return place ? (
    <div className="exitpoll in-panel">
      <h4 className="sp-sub">{t("ex.title")}</h4>
      <Poll rows={rows} parties={run.parties} />
    </div>
  ) : (
    <section className="exitpoll" aria-labelledby="ex-h">
      <h2 id="ex-h">{t("ex.titleNation")}</h2>
      <p className="sub-note">{t("ex.note")}</p>
      <Poll rows={rows} parties={run.parties} />
    </section>
  );
}

/** the categories, for anything that lists them */
export const CATEGORY_IDS = CATEGORIES.map(([c]) => c);

/** a place's vote makeup in one line (Advanced mode tooltips): the largest groups by race, then degree, age and faith */
export function Makeup({ comp }: { comp: ArrayLike<number> | null }) {
  const { settings } = useContext(RunCtx);
  if (!settings.advanced || !comp) return null;
  const at = (cat: string) => CATEGORIES.findIndex(([c]) => c === cat);
  const race = (["white", "black", "hispanic", "asian"] as const).map((c) => [c, comp[at(c)]] as const).filter(([, v]) => v >= 0.05);
  const faith = (["evangelical", "mainline", "blackProtestant", "catholic", "lds", "jewish", "none"] as const).map((c) => [c, comp[at(c)]] as const).sort((a, b) => b[1] - a[1])[0];
  const parts = [...race.map(([c, v]) => `${t(`ex.cat.${c}` as Key)} ${pct(v * 100, 0)}`), `${t("ex.cat.college")} ${pct(comp[at("college")] * 100, 0)}`, `${t("ex.cat.senior")} ${pct(comp[at("senior")] * 100, 0)}`, `${t(`ex.cat.${faith[0]}` as Key)} ${pct(faith[1] * 100, 0)}`];
  return <span className="tip-makeup" title={t("ex.makeupTitle")}>{parts.join(" · ")}</span>;
}
