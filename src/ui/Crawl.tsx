/** Election night's strip along the bottom of the page: the score, always in sight, and every place's result
 *  going by. The same results are on the page itself, so screen readers skip the strip. */
import { toPageTop } from "./pageScroll.ts";
import { useContext, useMemo, useState, type CSSProperties } from "react";
import { fmt, num, t } from "../i18n/core.ts";
import { RunCtx } from "./context.ts";
import { select } from "../state/store.ts";
import { chamberName, cssColor, ideologicalOrder } from "./util.ts";

const KEY = "ea-crawl";
const wasStill = () => {
  try {
    return localStorage.getItem(KEY) === "still";
  } catch {
    return false;
  }
};
/** the most places in the strip: a world of countries would take a quarter of an hour to pass */
const MOST = 72;
/** enough of them to fill the widest window */
const FULL = 20;

export default function Crawl() {
  const { run, settings } = useContext(RunCtx);
  const [still, setStill] = useState(wasStill);
  const president = settings.chamber === "president";
  const paint = (j: number) => ({ ["--party" as string]: cssColor(run.parties[j]) }) as CSSProperties;

  const lead = useMemo(() => {
    const top = run.parties.map((_, j) => j).filter((j) => run.totals[j] > 0).sort((a, b) => run.totals[b] - run.totals[a]).slice(0, 3);
    return ideologicalOrder(run.parties).filter((j) => top.includes(j));
  }, [run]);

  const items = useMemo(() => {
    const list = run.entities.filter((e) => e.total > 0 && !(e.live && !e.liveIn));
    const kept = list.length > MOST ? [...list].sort((a, b) => b.total - a.total).slice(0, MOST) : list;
    return [...kept]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((e) => {
        const by = e.shares.map((_, j) => j).sort((a, b) => e.shares[b] - e.shares[a]);
        const seats = e.seats.map((_, j) => j).filter((j) => e.seats[j] > 0).sort((a, b) => e.seats[b] - e.seats[a]).slice(0, 3);
        const marks = president || !seats.length
          ? by.length > 1 ? [{ j: by[0], text: `${run.parties[by[0]].short} +${num(e.shares[by[0]] - e.shares[by[1]])}` }] : []
          : seats.map((j) => ({ j, text: `${run.parties[j].short} ${fmt(e.seats[j])}` }));
        return { id: e.id, name: e.name, n: president ? fmt(e.total) : "", marks };
      });
  }, [run, president]);

  // a few places come round more than once, so that the strip is always full
  const turns = still ? 1 : Math.max(1, Math.ceil(FULL / Math.max(1, items.length)));
  const row = (copy: number) => (
    <span className="cr-row" key={copy}>
      {Array.from({ length: turns }, () => items).flat().map((x, k) => (
        <button type="button" tabIndex={-1} key={`${x.id}.${k}`} onClick={() => { select(x.id); toPageTop(); }}>
          <b>{x.name}</b>
          {x.n && <i>{x.n}</i>}
          {x.marks.map((m) => <em key={m.j} style={paint(m.j)}>{m.text}</em>)}
        </button>
      ))}
    </span>
  );
  const flip = () => {
    setStill(!still);
    try {
      localStorage.setItem(KEY, still ? "moving" : "still");
    } catch { /* this visit only */ }
  };

  return (
    <div className={still ? "crawl still" : "crawl"} dir="ltr">
      <div className="cr-score" aria-hidden="true">
        <span className="cr-name">{chamberName(settings)}</span>
        {lead.map((j) => (
          <span key={j} className={run.totals[j] >= run.majority ? "cr-side won" : "cr-side"} style={paint(j)}>
            {run.parties[j].short} <b>{fmt(run.totals[j])}</b>
          </span>
        ))}
        <span className="cr-goal">{t("live.toWin", { n: fmt(run.majority) })}</span>
      </div>
      <div className="cr-window" aria-hidden="true">
        {items.length > 0 && <div className="cr-belt" style={{ ["--dur" as string]: `${items.length * turns * 3.4}s` }}>{row(0)}{!still && row(1)}</div>}
      </div>
      <button type="button" className="cr-stop" onClick={flip}>{t(still ? "live.resume" : "live.pause")}</button>
    </div>
  );
}
