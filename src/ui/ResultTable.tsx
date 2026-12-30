// A race's results as a table: candidates (Electoral College) or parties, votes, share, seats.
// Used by the Decision Maker hover card and by the state and district pages.
import type { PartyDef, Settings } from "../engine/types.ts";
import { shownName, t } from "../i18n/core.ts";
import { useTheme } from "../state/prefs.ts";
import { Avatar } from "./Tickets.tsx";
import { colorOf, fmt, num, pct } from "./util.ts";
import { Symbol } from "./Symbol.tsx";
import { ranked } from "../engine/ballots.ts";

export function ResultTable({ shares, seats, turnout, votes, parties, settings, winner, margin, limit = 5, foot = true }: { /** a race that more than first choices decided: its winner's lead at the end */ margin?: number; shares: number[]; seats?: number[] | null; turnout?: number; votes?: number[]; parties: PartyDef[]; settings: Settings; winner: number; limit?: number; foot?: boolean }) {
  const th = useTheme();
  const pres = settings.chamber === "president";
  const rows = shares
    .map((v, j) => [v, j])
    .filter(([v]) => v >= 0.05)
    .sort((x, y) => y[0] - x[0])
    .slice(0, limit);
  const seatCol = !!seats && (!pres || seats.filter((x) => x > 0).length > 1);
  const counted = !!(votes && votes.length === shares.length);
  const showVotes = counted || !!turnout;
  const lead = rows.length > 1 ? rows[0][0] - rows[1][0] : rows[0]?.[0] ?? 0;
  return (
    <div className="rtable">
      <table>
        <thead>
          <tr>
            <th scope="col">{t(pres ? "tip.candidate" : "tally.party")}</th>
            {pres && <th scope="col">{t("tally.party")}</th>}
            {showVotes && <th scope="col">{t(ranked(settings) ? "rb.first" : "tally.votes")}</th>}
            <th scope="col">{t("tip.pct")}</th>
            {seatCol && <th scope="col">{t(settings.primary ? "pri.label" : pres ? "canvass.electors" : "tally.seats")}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(([v, j]) => {
            const p = parties[j];
            const tk = pres ? settings.tickets[p.id] : undefined;
            const name = pres ? shownName(tk?.pres.name.trim() ?? "") || t("tk.unnamed", { party: p.name }) : p.name;
            const win = j === winner;
            return (
              <tr key={j} className={win ? "win" : ""} style={{ ["--pc" as string]: colorOf(p, th.dark) }}>
                <th scope="row">
                  {pres ? <Avatar party={p} role="pres" name={tk?.pres.name ?? ""} size={22} /> : <Symbol party={p} className="rt-dot" />}
                  <span className="rt-name">{name}</span>
                  {win && (
                    <span className="rt-check" aria-label={t("tk.winner")}>
                      ✓
                    </span>
                  )}
                </th>
                {pres && <td>{p.short}</td>}
                {showVotes && <td>{counted ? fmt(votes![j]) : fmt((v / 100) * turnout!)}</td>}
                <td>{pct(v, 2)}</td>
                {seatCol && <td>{fmt(seats![j])}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      {foot && rows[0] && (
        <div className="rt-foot">
          <span>
            {margin !== undefined && winner >= 0 ? `${parties[winner].short} +${num(margin * 100)}` : `${parties[rows[0][1]].short} +${num(lead)}`}
            {!counted && turnout ? ` · ${t("tip.est")}` : ""}
          </span>
          <span className="rt-bar" aria-hidden="true">
            {rows.map(([v, j]) => (
              <i key={j} style={{ width: `${v}%`, background: colorOf(parties[j], th.dark) }} />
            ))}
          </span>
        </div>
      )}
    </div>
  );
}
