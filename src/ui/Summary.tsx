import { useGovernment } from "./Government.tsx";
import { ranked } from "../engine/ballots.ts";
import { shorts } from "../state/government.ts";
import { useContext, useEffect } from "react";
import { setThemeSeed } from "../theme/fx.ts";
import { RunCtx } from "./context.ts";
import { cssColor, finding, fmt, ideologicalOrder, nationalBallots, num, pct, plural } from "./util.ts";
import { shownName, t, ucfirst } from "../i18n/core.ts";
import { Avatar } from "./Tickets.tsx";
import { defaultLogo } from "../data/logos.ts";
import { Symbol, useSymbol } from "./Symbol.tsx";
import { picKey, usePictures } from "../state/pictures.ts";
import type { PartyDef, Settings } from "../engine/types.ts";
import { Tip } from "./Tip.tsx";

export function SeatBar({ compact = false }: { compact?: boolean }) {
  const { run, settings } = useContext(RunCtx);
  const gov = useGovernment();
  // who governs together stands together, on its leader's side of the bar, under one bracket
  const held = !compact && gov && gov.members.length > 1 ? gov : null;
  const right = !!held && run.parties[held.lead].pos[0] > 0;
  const seated = ideologicalOrder(run.parties).filter((j) => run.totals[j] > 0);
  const order = held ? seated.sort((a, b) => (Number(held.members.includes(a)) - Number(held.members.includes(b))) * (right ? 1 : -1)) : seated;
  const total = run.totalSeats || 1;
  const majPos = (run.majority / total) * 100;
  return (
    <div className={compact ? "seatbar compact" : "seatbar"} dir="ltr">
      {!compact && (
        <div className="seatbar-labels" aria-hidden="true">
          {order.map((j) => {
            const w = (run.totals[j] / total) * 100;
            return (
              <span key={j} style={{ width: `${w}%` }}>
                {w > 9 ? `${run.parties[j].short} ${fmt(run.totals[j])}` : ""}
              </span>
            );
          })}
        </div>
      )}
      <div className="seatbar-track" role="img" aria-label={t("seat.aria", { list: order.map((j) => `${run.parties[j].name} ${fmt(run.totals[j])}`).join(", "), n: run.majority })}>
        {order.map((j) => (
          <span key={j} className="seg" style={{ flexGrow: run.totals[j], background: cssColor(run.parties[j]) }} title={`${run.parties[j].name}: ${fmt(run.totals[j])}`} />
        ))}
        {/* electors not yet projected (real-time election night) */}
        {run.totals.reduce((a, v) => a + v, 0) < total && <span className="seg rest" style={{ flexGrow: total - run.totals.reduce((a, v) => a + v, 0) }} />}
        <span className="majline" style={{ left: `${majPos}%` }} />
      </div>
      {held && (
        <div className={`seatbar-gov${right ? " right" : ""}`} style={{ width: `${(held.seats / total) * 100}%`, ["--party" as string]: cssColor(run.parties[held.lead]) }} aria-hidden="true">
          <span>{shorts(run, held.members)} {fmt(held.seats)}</span>
        </div>
      )}
      {!compact && (
        <div className="seatbar-maj" style={{ paddingLeft: `min(${majPos}%, calc(100% - 9em))` }}>
          {t(settings.chamber === "president" ? "seat.toWin" : "seat.forMajority", { n: run.majority })}
        </div>
      )}
    </div>
  );
}

/** The two leading parties as tiles either side of the majority mark (themes that want it show it). */
function SeatTiles() {
  const { run, base, settings } = useContext(RunCtx);
  const lead = run.totals
    .map((v, j) => [v, j])
    .filter(([v]) => v > 0)
    .sort((a, b) => b[0] - a[0])
    .slice(0, 2)
    .map(([, j]) => j)
    .sort((a, b) => run.parties[a].pos[0] - run.parties[b].pos[0]);
  if (!lead.length) return null;
  const pres = settings.chamber === "president";
  const tile = (j: number, side: "l" | "r") => {
    const p = run.parties[j];
    const d = run.totals[j] - (base.totals[j] ?? 0);
    const who = pres && !settings.primary ? shownName(settings.tickets[p.id]?.pres.name.trim() ?? "") : "";
    return (
      <div className={`st-side ${side}${run.totals[j] >= run.majority ? " won" : ""}`} style={{ ["--party" as string]: cssColor(p) }}>
        <Emblem p={p} settings={settings} className="st-icon" />
        <span className="st-text" dir="auto">
          <span className="st-name">{who || ucfirst(plural(p))}</span>
          <span className="st-num">
            <b>{fmt(run.totals[j])}</b>
            {d !== 0 && (
              <i className={d > 0 ? "up" : "down"} title={t("tally.swings")}>
                {d > 0 ? "+" : "−"}
                {fmt(Math.abs(d))}
              </i>
            )}
          </span>
          <span className="st-unit">{settings.primary ? t("pri.label") : pres ? t("tk.evLabel") : t("tally.seats")}</span>
        </span>
      </div>
    );
  };
  return (
    <div className="seat-tiles" aria-hidden="true" dir="ltr">
      {tile(lead[0], "l")}
      <span className="st-mid">{t(pres ? "seat.toWin" : "seat.forMajority", { n: run.majority })}</span>
      {lead[1] !== undefined && tile(lead[1], "r")}
    </div>
  );
}

/** A party's tile: the nominee's picture in a presidential race, else its election symbol (or a chosen one). */
function Emblem({ p, settings, className }: { p: PartyDef; settings: Settings; className: string }) {
  const pics = usePictures();
  const chosen = useSymbol(p.id);
  const mark = chosen || defaultLogo(p.id);
  const tk = settings.chamber === "president" ? settings.tickets[p.id] : undefined;
  if (tk && (tk.pres.name.trim() || pics[picKey(p.id, "pres")]))
    return (
      <span className={`${className} face`} style={{ background: cssColor(p) }} aria-hidden="true">
        <Avatar party={p} role="pres" name={tk.pres.name} size={96} />
      </span>
    );
  return (
    <span className={className} style={{ background: cssColor(p) }} aria-hidden="true">
      {mark ? <Symbol party={p} className="emblem-sym" onTile /> : p.short}
    </span>
  );
}

/** the headline; real-time election night passes its own words while the count goes on */
export function Headline({ live }: { live?: { title: string; sub: string } } = {}) {
  const { run, settings } = useContext(RunCtx);
  const f = live ?? finding(run, settings);
  let w = -1;
  run.totals.forEach((v, k) => (w < 0 || v > run.totals[w] ? (w = k) : 0));
  const winner = w >= 0 && run.totals[w] >= run.majority && run.totals[w] > 0 ? run.parties[w] : null;
  // Material You takes its colours from the leading party, as Android takes them from the wallpaper
  const lead = w >= 0 && run.totals[w] > 0 ? run.parties[w].color : "";
  useEffect(() => {
    if (lead) setThemeSeed(lead);
  }, [lead]);
  return (
    <section className="summary" aria-live="polite">
      {winner && <Emblem p={winner} settings={settings} className="win-emblem" />}
      {/* a new line while the count goes on comes in afresh */}
      <h2 className="finding" key={live ? f.title : "result"}>{f.title}</h2>
      <p className="finding-sub">{f.sub}</p>
      <SeatTiles />
      <SeatBar />
    </section>
  );
}

export default function Tally() {
  const { run, base, settings } = useContext(RunCtx);
  const order = ideologicalOrder(run.parties);
  const shown = order.filter((j) => run.totals[j] > 0 || run.votes[j] >= 1);
  // Gallagher least-squares index of disproportionality
  const ballots = nationalBallots(run);
  const gallagher = Math.sqrt(0.5 * run.parties.reduce((a, _, j) => a + (run.votes[j] - (run.totals[j] / (run.totalSeats || 1)) * 100) ** 2, 0));
  const changed = run.totals.reduce((a, v, j) => a + Math.abs(v - (base.totals[j] ?? 0)), 0) / 2;
  const overhang = run.entities.reduce((a, e) => a + e.overhang, 0);

  return (
    <section className="tallysec" aria-label={t("tally.label")}>
      {/* a narrow column scrolls the table sideways instead of pushing the page wider */}
      <div className="tally-scroll">
      <table className="tally">
        <thead>
          <tr>
            <th scope="col">{t("tally.party")}</th>
            <th scope="col">{t(ranked(settings) ? "rb.first" : "tally.votes")}</th>
            <th scope="col">{t("tally.seats")}</th>
            <th scope="col">{t("tally.share")}</th>
            {changed > 0 && <th scope="col">{t("tally.swings")}</th>}
          </tr>
        </thead>
        <tbody>
          {shown.map((j) => {
            const d = run.totals[j] - (base.totals[j] ?? 0);
            return (
              <tr key={j} style={{ ["--party" as string]: cssColor(run.parties[j]) }}>
                <th scope="row">
                  <Symbol party={run.parties[j]} />
                  {run.parties[j].name}
                </th>
                <td>{ballots ? `${fmt(ballots[j])} · ${pct(run.votes[j])}` : pct(run.votes[j])}</td>
                <td className="strong">{fmt(run.totals[j])}</td>
                <td>{pct((run.totals[j] / (run.totalSeats || 1)) * 100)}</td>
                {changed > 0 && <td className={d > 0 ? "up" : d < 0 ? "down" : ""}>{d === 0 ? "" : `${d > 0 ? "+" : "−"}${fmt(Math.abs(d))}`}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
      <dl className="figs">
        <div>
          <dt><Tip text={t("fig.gallagherNote")}>{t("fig.gallagher")}</Tip></dt>
          <dd>{num(gallagher)}</dd>
        </div>
        {changed > 0 && (
          <div>
            <dt><Tip text={t("fig.movedNote")}>{t("fig.moved")}</Tip></dt>
            <dd>{fmt(changed)}</dd>
          </div>
        )}
        {overhang > 0 && (
          <div>
            <dt><Tip text={t("fig.overhangNote")}>{t("fig.overhang")}</Tip></dt>
            <dd>{fmt(overhang)}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}
