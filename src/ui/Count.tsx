// How a race with more on its ballot than one name was decided: the count round by round, the approvals or the
// scores. Worked out from the first choices when it is shown (engine/ballots.ts).
import { useContext, useMemo } from "react";
import type { EntityResult } from "../engine/types.ts";
import { countRace, countStv, viewsOf, type Round } from "../engine/ballots.ts";
import { t } from "../i18n/core.ts";
import { RunCtx } from "./context.ts";
import { cssColor, fmt, num, pct } from "./util.ts";
import { Tip } from "./Tip.tsx";

/** the count of the open place, or of one of its districts (under the single transferable vote, of that district's area) */
export default function BallotCount({ e, district }: { e: EntityResult; district: number | null }) {
  const { run, settings, live, sim } = useContext(RunCtx);
  const d = district !== null ? e.districts?.[district] : undefined;
  const area = d?.area ?? (e.areas?.length === 1 ? e.areas[0] : undefined);
  const stv = settings.system === "stv";
  const got = useMemo(() => {
    const v = viewsOf(run.parties);
    if (stv) {
      if (e.areas && !area) return null;
      const c = countStv(area?.shares ?? e.shares, area ? area.members.length : e.total, v, true);
      return { rounds: c.rounds, winner: -1, seats: c.seats };
    }
    const shares = d ? d.shares : e.race ? e.shares : [];
    if (!settings.ballot || !shares.length) return null;
    const c = countRace(settings.ballot, shares, v, true);
    return { rounds: c.rounds, winner: c.winner, seats: null };
  }, [run.parties, stv, area, d, e, settings.ballot]);
  // a count still coming in has no rounds yet, and the average of many runs never had any
  if (!got?.rounds.length || live || sim) return null;
  const { rounds, winner, seats } = got;
  const one = settings.ballot === "approval" || settings.ballot === "score";
  const last = rounds[rounds.length - 1];
  const inIt = (r: Round, j: number, k: number) => k === 0 || !rounds.slice(0, k).some((x) => x.out.includes(j)) || (!!r.seats?.[j] && r.votes[j] > 0);
  const rows = run.parties.map((_, j) => j).filter((j) => rounds[0].votes[j] > (one ? 0 : 0.0005)).sort((a, b) => {
    // whoever lasted longest first
    const out = (j: number) => rounds.findIndex((r) => r.out.includes(j));
    const [x, y] = [out(a), out(b)];
    return (y < 0 ? 99 : y) - (x < 0 ? 99 : x) || last.votes[b] - last.votes[a] || rounds[0].votes[b] - rounds[0].votes[a];
  });
  const score = !stv && settings.ballot === "score";
  const n = area ? e.areas!.indexOf(area) + 1 : 0;
  return (
    <section className="count">
      <h4><Tip text={t("rb.note")}>{t("rb.count")}{area && e.areas!.length > 1 && ` · ${t("rb.area", { n, m: e.areas!.length })}`}</Tip></h4>
      <div className="count-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">{t("tally.party")}</th>
              {rounds.map((_, k) => <th scope="col" key={k}>{one && !stv ? t(score ? "rb.points" : "rb.approve") : t("rb.round", { n: k + 1 })}</th>)}
              {seats && <th scope="col">{t("tally.seats")}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((j) => (
              <tr key={j} className={j === winner || seats?.[j] ? "won" : undefined}>
                <th scope="row"><span className="sw" style={{ background: cssColor(run.parties[j]) }} aria-hidden="true" />{run.parties[j].short}</th>
                {rounds.map((r, k) => <td key={k} className={r.out.includes(j) ? "out" : undefined}>{inIt(r, j, k) ? (score ? num(r.votes[j], 2) : pct(r.votes[j] * 100)) : ""}</td>)}
                {seats && <td>{seats[j] ? fmt(seats[j]) : ""}</td>}
              </tr>
            ))}
            {last.spent > 0.0005 && (
              <tr className="spent">
                <th scope="row">{t("rb.spent")}</th>
                {rounds.map((r, k) => <td key={k}>{r.spent > 0.0005 ? pct(r.spent * 100) : ""}</td>)}
                {seats && <td />}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
