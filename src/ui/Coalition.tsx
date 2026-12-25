// House coalition builder: pick parties from the result, see whether they reach a majority,
// how far apart they sit, and the smallest coalitions that would work.
import { useContext, useMemo, useSyncExternalStore } from "react";
import type { RunResult } from "../engine/types.ts";
import { t, ucfirst } from "../i18n/core.ts";
import { RunCtx } from "./context.ts";
import { cssColor, fmt, ideologicalOrder, num, plural } from "./util.ts";
import { Tip } from "./Tip.tsx";

// the picked parties survive a change of language (which re-mounts the page)
let picked: string[] = [];
const subs = new Set<() => void>();
const setPicked = (ids: string[]) => {
  picked = ids;
  subs.forEach((f) => f());
};
const usePicked = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => picked,
    () => picked,
  );

/** Parties with seats, in left-to-right order. */
const seated = (run: RunResult) => ideologicalOrder(run.parties).filter((j) => run.totals[j] > 0);

/** Every coalition that reaches a majority and would lose it without any one member. */
function minimalWinning(run: RunResult) {
  const all = seated(run);
  // beyond 14 parties, only the biggest 14 are combined (16,384 subsets)
  const pool = all.length > 14 ? all.slice().sort((a, b) => run.totals[b] - run.totals[a]).slice(0, 14) : all;
  const out: { set: number[]; seats: number; spread: number; connected: boolean }[] = [];
  const n = pool.length;
  for (let mask = 1; mask < 1 << n; mask++) {
    const set: number[] = [];
    let seats = 0;
    for (let i = 0; i < n; i++)
      if (mask & (1 << i)) {
        set.push(pool[i]);
        seats += run.totals[pool[i]];
      }
    if (seats < run.majority) continue;
    if (set.some((j) => seats - run.totals[j] >= run.majority)) continue;
    const xs = set.map((j) => run.parties[j].pos[0]);
    const idx = set.map((j) => all.indexOf(j)).sort((a, b) => a - b);
    out.push({ set: set.sort((a, b) => all.indexOf(a) - all.indexOf(b)), seats, spread: Math.max(...xs) - Math.min(...xs), connected: idx[idx.length - 1] - idx[0] === idx.length - 1 });
  }
  // fewest parties first, then the barest majority, then the closest together
  return out.sort((a, b) => a.set.length - b.set.length || a.seats - b.seats || Number(b.connected) - Number(a.connected) || a.spread - b.spread).slice(0, 6);
}

export default function Coalition() {
  const { run } = useContext(RunCtx);
  const ids = usePicked();
  const order = seated(run);
  const sel = order.filter((j) => ids.includes(run.parties[j].id));
  const seats = sel.reduce((a, j) => a + run.totals[j], 0);
  const total = run.totalSeats || 1;
  const spare = seats - run.majority;
  const suggestions = useMemo(() => minimalWinning(run), [run]);
  const range = (k: number) => {
    const xs = sel.map((j) => run.parties[j].pos[k]);
    return xs.length ? Math.max(...xs) - Math.min(...xs) : 0;
  };
  const idx = sel.map((j) => order.indexOf(j));
  const connected = sel.length < 2 || Math.max(...idx) - Math.min(...idx) === sel.length - 1;
  const toggle = (id: string) => setPicked(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  const label = (set: number[]) => set.map((j) => run.parties[j].short).join(" + ");

  return (
    <section className="coalition" aria-labelledby="co-title">
      <h2 id="co-title"><Tip text={t("co.note", { m: run.majority, n: run.totalSeats })}>{t("co.title")}</Tip></h2>
      <div className="co-parties" role="group" aria-label={t("co.title")}>
        {order.map((j) => {
          const p = run.parties[j];
          return (
            <button key={p.id} type="button" className="co-chip" aria-pressed={ids.includes(p.id)} onClick={() => toggle(p.id)}>
              <span className="sw" style={{ background: cssColor(p) }} aria-hidden="true" />
              {p.short} <b>{fmt(run.totals[j])}</b>
            </button>
          );
        })}
      </div>
      <div className="seatbar co-bar" dir="ltr">
        <div className="seatbar-track" role="img" aria-label={t("co.seats", { n: seats })}>
          {sel.map((j) => (
            <span key={j} className="seg" style={{ flexGrow: run.totals[j], background: cssColor(run.parties[j]) }} />
          ))}
          <span className="seg co-rest" style={{ flexGrow: Math.max(0, total - seats) }} />
          <span className="majline" style={{ left: `${(run.majority / total) * 100}%` }} />
        </div>
      </div>
      <p className={`co-verdict ${sel.length ? (spare >= 0 ? "ok" : "short") : ""}`} aria-live="polite">
        {sel.length ? (
          <>
            <b>{t("co.seats", { n: seats })}</b>: {spare >= 0 ? t("co.enough", { x: spare }) : t("co.short", { x: -spare })}
          </>
        ) : (
          // nothing picked: what to do, or that one party needs nobody
          suggestions[0]?.set.length === 1 ? t("co.single", { party: ucfirst(plural(run.parties[suggestions[0].set[0]])) }) : t("co.note", { m: run.majority, n: run.totalSeats })
        )}
      </p>
      {sel.length > 1 && (
        <p className="sub-note">
          {t("co.spread", { e: num(range(0)), c: num(range(2)) })} {t(connected ? "co.connected" : "co.gap")}
        </p>
      )}
      {sel.length > 0 && (
        <button type="button" className="chip" onClick={() => setPicked([])}>
          {t("co.clear")}
        </button>
      )}
      {suggestions.length > 0 && suggestions[0].set.length > 1 && (
        <>
          <h3>{t("co.suggest")}</h3>
          <ol className="co-list">
            {suggestions.map((c) => (
              <li key={c.set.join(",")}>
                <button type="button" onClick={() => setPicked(c.set.map((j) => run.parties[j].id))}>
                  <span className="co-swatches" aria-hidden="true">
                    {c.set.map((j) => (
                      <i key={j} style={{ background: cssColor(run.parties[j]) }} />
                    ))}
                  </span>
                  <span>{label(c.set)}</span>
                  <b>{fmt(c.seats)}</b>
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
