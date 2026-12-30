import { leadIn } from "../engine/ballots.ts";
import { useContext } from "react";
import { select } from "../state/store.ts";
import { RunCtx } from "./context.ts";
import { fmt, num } from "./util.ts";
import { compareNames, t } from "../i18n/core.ts";
import { Symbol } from "./Symbol.tsx";
import { useTheme } from "../state/prefs.ts";

export default function Canvass() {
  const { run, settings } = useContext(RunCtx);
  // Aero's right pane is otherwise empty from here down on a big screen
  const roomy = useTheme().id === "aero" && typeof innerWidth === "number" && innerWidth >= 1500;
  const cols = run.totals
    .map((v, j) => [v, j])
    .filter(([v]) => v > 0)
    .sort((a, b) => b[0] - a[0])
    .slice(0, 4)
    .map(([, j]) => j);
  const showDrawer = run.entities.some((e) => e.districts);
  const rows = run.entities.slice().sort((a, b) => compareNames(a.name, b.name));
  return (
    <details className="canvass" open={roomy || undefined}>
      <summary>{t(settings.expanded ? "canvass.places" : "canvass.states", { n: rows.length })}</summary>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">{t("canvass.state")}</th>
              <th scope="col">{t(settings.primary ? "pri.label" : settings.chamber === "president" ? "canvass.electors" : "canvass.seats")}</th>
              {cols.map((j) => (
                <th scope="col" key={j}>
                  <Symbol party={run.parties[j]} />
                  {run.parties[j].short}
                </th>
              ))}
              <th scope="col">{t("canvass.lead")}</th>
              {showDrawer && <th scope="col">{t("canvass.drawer")}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => {
              const { winner, margin } = leadIn(e);
              return (
                <tr key={e.id} className="row-link" onClick={() => select(e.id)}>
                  <th scope="row">
                    <button type="button" className="linkish">
                      {e.name}
                    </button>
                  </th>
                  <td>{fmt(e.total)}</td>
                  {cols.map((j) => (
                    <td key={j}>{e.seats[j] ? fmt(e.seats[j]) : ""}</td>
                  ))}
                  <td className="nowrap">
                    {winner >= 0 && `${run.parties[winner].short} +${num(margin * 100)}`}
                    {e.counted && winner >= 0 ? ` · ${fmt(e.counted[winner])}` : ""}
                  </td>
                  {showDrawer && <td>{e.districts ? t(e.drawer === "R" ? "canvass.rep" : e.drawer === "D" ? "canvass.dem" : "canvass.fair") : ""}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}
