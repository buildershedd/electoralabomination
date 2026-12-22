// The race picker some themes put at the top: one pill per chamber, each with its own result.
// The chambers not on screen are worked out just after the page draws, so they never hold it up.
import { useContext, useEffect, useState } from "react";
import type { Chamber, RunResult } from "../engine/types.ts";
import { withTickets } from "../engine/tickets.ts";
import { useGeo } from "../state/geostore.ts";
import { useTheme } from "../state/prefs.ts";
import { localParty, t } from "../i18n/core.ts";
import { RunCtx, sim } from "./context.ts";
import { chooseChamber, SYSTEMS } from "./Ballot.tsx";
import { colorOf, fmt } from "./util.ts";

const CHAMBERS: Chamber[] = ["president", "house", "senate"];
type Sum = { sides: { short: string; n: number; color: string }[]; majority: number; total: number; won: number };

function summarize(r: RunResult, dark: boolean): Sum {
  const lead = r.totals
    .map((v, j) => [v, j])
    .filter(([v]) => v > 0)
    .sort((a, b) => b[0] - a[0])
    .slice(0, 2)
    .map(([, j]) => j)
    .sort((a, b) => r.parties[a].pos[0] - r.parties[b].pos[0]);
  const sides = lead.map((j) => ({ short: localParty(r.parties[j]).short, n: r.totals[j], color: colorOf(r.parties[j], dark) }));
  const won = sides.findIndex((x) => x.n >= r.majority);
  return { sides, majority: r.majority, total: r.totalSeats || 1, won };
}

export default function RacePicker() {
  const { run, settings } = useContext(RunCtx);
  const th = useTheme();
  const g = useGeo();
  const [other, setOther] = useState<Partial<Record<Chamber, Sum>>>({});
  useEffect(() => {
    // the other races, one at a time and a little at a time, once the page has settled
    const out: Partial<Record<Chamber, Sum>> = {};
    const todo = CHAMBERS.filter((c) => c !== settings.chamber);
    let id = setTimeout(function go() {
      const c = todo[0];
      const r = sim.run(withTickets({ ...settings, chamber: c, system: SYSTEMS[c].includes(settings.system) ? settings.system : SYSTEMS[c][0] }), { count: false, budget: "own" });
      if (!sim.unfinished) {
        out[c] = summarize(r, th.dark);
        todo.shift();
      }
      if (todo.length) id = setTimeout(go, 40);
      else setOther(out);
    }, 40);
    return () => clearTimeout(id);
  }, [settings, g.version, g.status, th.dark]);
  const sums: Partial<Record<Chamber, Sum>> = { ...other, [settings.chamber]: summarize(run, th.dark) };
  return (
    <div className="race-picker" role="radiogroup" aria-label={t("chamber.q")}>
      {CHAMBERS.map((c) => {
        const s = sums[c];
        return (
          <button key={c} type="button" role="radio" aria-checked={settings.chamber === c} className="race-pill" onClick={() => chooseChamber(c)}>
            <b>{t(`race.${c}`)}</b>
            {s && s.sides[0] && (
              <span className="rp-score" dir="ltr">
                <span className={s.won === 0 ? "rp-n won" : "rp-n"}>
                  {s.sides[0].short} <strong>{fmt(s.sides[0].n)}</strong>
                  {s.won === 0 && <i className="rp-check">✓</i>}
                </span>
                <span className="rp-bar" aria-hidden="true">
                  {s.sides.map((x, k) => (
                    <i key={k} style={{ width: `${(x.n / s.total) * 100}%`, background: x.color }} />
                  ))}
                  <em style={{ left: `${(s.majority / s.total) * 100}%` }} />
                </span>
                {s.sides[1] && (
                  <span className={s.won === 1 ? "rp-n won" : "rp-n"}>
                    {s.sides[1].short} <strong>{fmt(s.sides[1].n)}</strong>
                    {s.won === 1 && <i className="rp-check">✓</i>}
                  </span>
                )}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
