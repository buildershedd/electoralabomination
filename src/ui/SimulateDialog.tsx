// The scenario a thousand times over: each side's chance, its average and the range most runs fall in.
import { useContext, useEffect, useRef } from "react";
import { placeName, shownName, t } from "../i18n/core.ts";
import { hiddenFor, useMystery } from "../state/mystery.ts";
import { RunCtx } from "./context.ts";
import { cssColor, fmt, num, pct } from "./util.ts";
import { setSimSize, simulateNote, stopSimulate, useSim } from "./Simulate.tsx";
import { Tip } from "./Tip.tsx";

/** a chance, never rounded up to certain or down to none; nothing where there is none */
const chance = (n: number, of: number) => (!n ? "" : n < of ? pct(Math.min(99.9, Math.max(0.1, (n / of) * 100))) : pct(100, 0));

export default function SimulateDialog({ close }: { close: () => void }) {
  const info = useContext(RunCtx);
  const { settings, live, key } = info;
  // the figures are set against the scenario's own result, not the average on the page
  const run = info.sim?.actual ?? info.run;
  const odds = info.sim?.odds;
  const { size } = useSim();
  const mystery = useMystery();
  const hidden = settings.chamber === "president" && hiddenFor(mystery, key);
  const shut = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    shut.current?.focus();
    return () => from?.focus?.();
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key !== "Tab" || !box.current) return;
      const all = [...box.current.querySelectorAll<HTMLElement>("button, input")].filter((x) => x.tabIndex >= 0 && !(x as HTMLInputElement).disabled);
      const end = e.shiftKey ? all[0] : all[all.length - 1];
      if (document.activeElement !== end && box.current.contains(document.activeElement)) return;
      e.preventDefault();
      (e.shiftKey ? all[all.length - 1] : all[0]).focus();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [close]);

  const pres = settings.chamber === "president";
  const house = settings.chamber === "house";
  const order = run.totals.map((_, j) => j).sort((a, b) => run.totals[b] - run.totals[a] || run.votes[b] - run.votes[a]);
  const rows = odds ? order.filter((j) => odds.seats[j].hi > 0 || odds.wins[j] > 0 || run.totals[j] > 0).slice(0, 12) : [];
  const top = Math.max(run.majority * 1.1, ...rows.map((j) => odds!.seats[j].hi * 1.05));
  // the scale starts a little under the lowest figure shown, so near ranges can be told apart
  const from = Math.max(0, Math.min(run.majority, ...rows.map((j) => Math.min(odds!.seats[j].lo, run.totals[j]))) * 0.95 - 1);
  const x = (v: number) => `${((v - from) / (top - from)) * 100}%`;
  const name = (j: number) => (pres && shownName(settings.tickets[run.parties[j].id]?.pres.name.trim() ?? "")) || run.parties[j].name;

  return (
    <div className="ib-root" role="dialog" aria-modal="true" aria-labelledby="sim-title" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="ib-panel sim" ref={box}>
        <div className="ib-titlebar" aria-hidden="true">
          <span>{t("sim.button")}</span>
          <button type="button" tabIndex={-1} className="pw-close" onClick={close}>
            <svg width="10" height="10" viewBox="0 0 10 10"><path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="#fff" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
        </div>
        <div className="ib-tools">
          <h2 id="sim-title"><Tip text={simulateNote()}>{t("sim.more")}</Tip></h2>
          <label className="sim-miss">
            <span>{t("sim.miss")}</span>
            <input type="range" min={0.5} max={8} step={0.5} value={size} disabled={!!live || hidden} onChange={(e) => setSimSize(Number(e.target.value))} />
            <output>±{num(size, 1)}</output>
          </label>
          <button type="button" className="chip" ref={shut} onClick={close}>{t("ib.close")}</button>
        </div>
        {live || hidden ? (
          <p className="sim-wait">{t(live ? "sim.live" : "mys.hiddenTitle")}</p>
        ) : (
          <div className="sim-body">
            <div className="sim-odds" dir="ltr" aria-hidden="true">
              {rows.filter((j) => odds!.wins[j] > 0).sort((a, b) => run.parties[a].pos[0] - run.parties[b].pos[0]).map((j) => (
                <span key={j} style={{ flexGrow: odds!.wins[j], background: cssColor(run.parties[j]) }} />
              ))}
              {(odds?.hung ?? 1) > 0 && <span className="rest" style={{ flexGrow: odds?.hung ?? 1 }} />}
            </div>
            <div className="sim-scroll">
              <table className="sim-table">
                <thead>
                  <tr>
                    <th scope="col">{t("tally.party")}</th>
                    <th scope="col" className="n">{t("sim.win")}</th>
                    {house && <th scope="col" className="n">{t("sim.lead")}</th>}
                    <th scope="col" className="n">{t("sim.avg")}</th>
                    <th scope="col">{t("sim.range")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((j) => {
                    const s = odds!.seats[j];
                    return (
                      <tr key={j}>
                        <th scope="row"><span className="sw" style={{ background: cssColor(run.parties[j]) }} aria-hidden="true" /><span className="wide">{name(j)}</span><span className="brief">{run.parties[j].short}</span></th>
                        <td className="n"><b>{chance(odds!.wins[j], odds!.runs)}</b></td>
                        {house && <td className="n">{chance(odds!.governs[j], odds!.runs)}</td>}
                        <td className="n">{fmt(Math.round(s.mean))}</td>
                        <td className="sim-range">
                          <span className="sim-track" dir="ltr" aria-hidden="true">
                            <i className="maj" style={{ left: x(run.majority) }} />
                            <i className="span" style={{ left: x(s.lo), width: `${((s.hi - s.lo) / (top - from)) * 100}%`, background: cssColor(run.parties[j]) }} />
                            <i className="now" style={{ left: x(run.totals[j]) }} />
                          </span>
                          <span dir="ltr">{fmt(s.lo)}–{fmt(s.hi)}</span>
                        </td>
                      </tr>
                    );
                  })}
                  {odds && odds.hung > 0 && (
                    <tr className="sim-none">
                      <th scope="row">{t("ib.none")}</th>
                      <td className="n"><b>{chance(odds.hung, odds.runs)}</b></td>
                      {house && <td />}
                      <td />
                      <td />
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {odds && odds.tipping.length > 0 && (
              <p className="sim-tip">
                <b>{t("sim.tip")}</b> {odds.tipping.slice(0, 5).map((p) => `${placeName(p.id, run.entities.find((e) => e.id === p.id)?.name ?? p.id)} ${pct(p.share * 100, 0)}`).join(" · ")}
              </p>
            )}
            <div className="sim-foot">
              <button type="button" className="ib-btn" disabled={!info.sim} onClick={stopSimulate}>{t("sim.back")}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
