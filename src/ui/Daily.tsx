// The daily challenge's page: three puzzles from today's date. It has its own settings throughout and
// never touches the scenario on screen.
import { useEffect, useMemo, useRef, useState } from "react";
import { applyChanges, changesFor, dayKey, electorsAfter, goalMet, guessPuzzle, MAX_CHANGES, pastElection, runStates, settingsPuzzle, slotOf, spendPuzzle, swung, winnerOf } from "../engine/daily.ts";
import type { RunResult, Settings } from "../engine/types.ts";
import { closeDaily, setDay, streak, useDailyOpen, useDay } from "../state/daily.ts";
import { useWorldGeo } from "../state/geostore.ts";
import { useTheme } from "../state/prefs.ts";
import { placeName, shownName, t, type Key } from "../i18n/core.ts";
import { MiniMap } from "./MiniMap.tsx";
import { sim } from "./context.ts";
import { useInertBehind } from "./inertBehind.ts";
import { cssColor, fmt, num, signed } from "./util.ts";

export function DailyLayer() {
  return useDailyOpen() ? <Daily /> : null;
}

type Tab = "spend" | "settings" | "guess";

function Daily() {
  const [tab, setTab] = useState<Tab>("spend");
  const [today] = useState(() => dayKey());
  const day = useDay(today);
  const [copied, setCopied] = useState(false);
  const back = useRef<HTMLButtonElement>(null);
  const page = useRef<HTMLDivElement>(null);
  useInertBehind(page);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    back.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && closeDaily();
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("keydown", esc);
      from?.focus?.();
    };
  }, []);
  const lines = [
    day.spend?.won !== undefined ? `${t("daily.spend")}: ${day.spend.won}` : "",
    day.settings?.won !== undefined ? `${t("daily.change")}: ${day.settings.won}` : "",
    day.guess?.score !== undefined ? `${t("daily.guess")}: ${day.guess.score}/5` : "",
  ].filter(Boolean);
  const copy = () => void navigator.clipboard?.writeText(`elabs ${today}\n${lines.join("\n")}`).then(() => setCopied(true), () => {});
  const run = streak(today);
  return (
    <div ref={page} className="daily" role="dialog" aria-modal="true" aria-labelledby="daily-title">
      <div className="daily-in">
        <header className="daily-head">
          <button ref={back} type="button" className="btn" onClick={closeDaily}>{t("menu.back")}</button>
          <h1 id="daily-title">{t("daily.title")}</h1>
          <p>{new Date(`${today}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}{run > 1 && <span> · {t("daily.streak", { n: run })}</span>}</p>
        </header>
        <div className="daily-tabs" role="tablist">
          {(["spend", "settings", "guess"] as const).map((x) => (
            <button key={x} type="button" role="tab" aria-selected={tab === x} className="chip" onClick={() => setTab(x)}>
              {t(x === "spend" ? "daily.spend" : x === "settings" ? "daily.change" : "daily.guess")}
              {(x === "spend" ? day.spend?.won : x === "settings" ? day.settings?.won : day.guess?.score) !== undefined && <span aria-label={t("daily.solved")}> ✓</span>}
            </button>
          ))}
        </div>
        {tab === "spend" ? <Spend today={today} /> : tab === "settings" ? <Change today={today} /> : <Guess today={today} />}
        {lines.length > 0 && (
          <div className="ed-actions">
            <button type="button" className="btn" onClick={copy}>{t(copied ? "daily.copied" : "daily.copy")}</button>
          </div>
        )}
      </div>
    </div>
  );
}

/** the states in the colour of who carried them */
function Map_({ run, hide }: { run: RunResult; hide?: ReadonlySet<string> }) {
  const feats = useWorldGeo();
  const dark = useTheme().dark;
  const fills = useMemo(() => {
    const by = new Map(run.entities.map((e) => [e.id, e.plurality]));
    return (id: string) => {
      if (hide?.has(id)) return dark ? "#6b7079" : "#b8bcc3";
      const j = by.get(id);
      return j === undefined || j < 0 ? undefined : cssColor(run.parties[j]).startsWith("var") ? run.parties[j].color : cssColor(run.parties[j]);
    };
  }, [run, hide, dark]);
  return <div className="daily-map"><MiniMap region="usa" feats={feats} fills={fills} w={520} h={300} /></div>;
}

const nameOf = (s: Settings, party: string) => shownName(s.tickets[party]?.pres.name.trim() ?? "") || party;

/** electors against the number needed */
function Tally({ run, party, have, name }: { run: RunResult; party: string; have: number; name: string }) {
  const p = run.parties.find((x) => x.id === party)!;
  return (
    <div className="daily-tally">
      <div className="daily-bar"><i style={{ width: `${(have / run.totalSeats) * 100}%`, background: p.color }} /><b style={{ left: `${(run.majority / run.totalSeats) * 100}%` }} /></div>
      <span>{name}: <strong>{fmt(have)}</strong> / {t("seat.toWin", { n: run.majority })}</span>
    </div>
  );
}

function Spend({ today }: { today: string }) {
  const puzzle = useMemo(() => spendPuzzle(sim, today), [today]);
  const day = useDay(today);
  const points = day.spend?.points ?? {};
  const { run, party, settings, sale } = puzzle;
  const have = electorsAfter(run, party, points);
  const used = Object.values(points).reduce((a, b) => a + b, 0);
  const solved = have >= run.majority;
  const spend = (id: string, n: number) => {
    const next = { ...points };
    const v = Math.max(0, Math.min(99, Math.round(n) || 0));
    if (v) next[id] = v;
    else delete next[id];
    const total = Object.values(next).reduce((a, b) => a + b, 0);
    const win = electorsAfter(run, party, next) >= run.majority;
    // the best score of the day is kept
    setDay(today, { spend: { points: next, won: win ? Math.min(total, day.spend?.won ?? total) : day.spend?.won } });
  };
  // the map as it stands with the points spent
  const shown = useMemo(() => ({
    ...run,
    entities: run.entities.map((e) => (points[e.id] && swung(run, e, party, points[e.id]).won ? { ...e, plurality: run.parties.findIndex((p) => p.id === party) } : e)),
  }), [run, party, points]);
  const name = nameOf(settings, party);
  return (
    <section>
      <h2>{t("daily.goalWin", { name, year: String(puzzle.year) })}</h2>
      <Tally run={run} party={party} have={have} name={name} />
      <p className={solved ? "daily-done" : ""} role="status">
        {t("daily.used", { n: used })} · {t("daily.par", { n: puzzle.par })}{solved && <> · {t("daily.solved")}</>}
      </p>
      <Map_ run={shown} />
      <ul className="daily-states">
        {sale.map((x) => (
          <li key={x.id} className={points[x.id] && points[x.id] >= x.cost ? "won" : ""}>
            <span>{placeName(x.id, x.name)}</span>
            <span>{t("n.ev", { n: x.electors })}</span>
            <span className="daily-behind">{signed(-x.behind, 1)}</span>
            <span className="daily-step">
              <button type="button" aria-label={`${placeName(x.id, x.name)} −1`} disabled={!points[x.id]} onClick={() => spend(x.id, (points[x.id] ?? 0) - 1)}>−</button>
              <input type="number" inputMode="numeric" min={0} max={99} aria-label={placeName(x.id, x.name)} value={points[x.id] ?? ""} onChange={(e) => spend(x.id, Number(e.target.value))} />
              <button type="button" aria-label={`${placeName(x.id, x.name)} +1`} onClick={() => spend(x.id, (points[x.id] ?? 0) + 1)}>+</button>
            </span>
          </li>
        ))}
      </ul>
      {used > 0 && <div className="ed-actions"><button type="button" className="btn" onClick={() => setDay(today, { spend: { points: {}, won: day.spend?.won } })}>{t("foot.reset")}</button></div>}
    </section>
  );
}

/** a change, in words */
function said(code: string, s: Settings): string {
  const [kind, a, ...rest] = code.split(":");
  const b = rest.join(":");
  const side = () => s.parties.find((p) => p.id === a)?.short ?? a;
  if (kind === "mood") return t("daily.mood", { v: signed(Number(a), 0) });
  if (kind === "vp") return t("daily.mate", { party: side(), name: shownName(b) });
  if (kind === "home") return t("daily.home", { name: nameOf(s, a), state: placeName(b, b) });
  if (kind === "turnout") return t(b === "0.5" ? "daily.half" : "daily.more", { group: t(`ex.cat.${a}` as Key) });
  return t(b === "0" ? "daily.off" : "daily.double", { issue: t(`iss.${a}` as Key) });
}

function Change({ today }: { today: string }) {
  const goal = useMemo(() => settingsPuzzle(today), [today]);
  const base = useMemo(() => pastElection(goal.year), [goal]);
  const all = useMemo(() => changesFor(goal.year), [goal]);
  const day = useDay(today);
  const picks = day.settings?.picks ?? [];
  const run = useMemo(() => runStates(sim, applyChanges(base, picks)), [base, picks]);
  const met = goalMet(run, goal);
  useEffect(() => {
    if (met && picks.length && (day.settings?.won === undefined || picks.length < day.settings.won)) setDay(today, { settings: { picks, won: picks.length } });
  }, [met, picks, day.settings?.won, today]);
  const name = nameOf(base, goal.party);
  const state = goal.state ? placeName(goal.state, run.entities.find((e) => e.id === goal.state)?.name ?? goal.state) : "";
  const set = (i: number, code: string) => {
    const next = [...picks];
    if (code) next[i] = code;
    else next.splice(i, 1);
    setDay(today, { settings: { picks: next.filter(Boolean), won: day.settings?.won } });
  };
  const at = goal.state ? run.entities.find((e) => e.id === goal.state) : null;
  const mine = run.parties.findIndex((p) => p.id === goal.party);
  return (
    <section>
      <h2>{goal.state ? t("daily.goalFlip", { name, state, year: String(goal.year) }) : t("daily.goalWin", { name, year: String(goal.year) })}</h2>
      {at ? (
        <p>{state}: <strong>{signed(at.shares[mine] - Math.max(...at.shares.filter((_, j) => j !== mine)), 1)}</strong></p>
      ) : (
        <Tally run={run} party={goal.party} have={run.totals[mine]} name={name} />
      )}
      <p className={met ? "daily-done" : ""} role="status">{t("daily.moves", { n: picks.length, of: MAX_CHANGES })} · {t(met ? "daily.solved" : "daily.notYet")}</p>
      <div className="daily-picks">
        {Array.from({ length: Math.min(MAX_CHANGES, picks.length + 1) }, (_, i) => (
          <select key={i} aria-label={`${t("daily.change")} ${i + 1}`} value={picks[i] ?? ""} onChange={(e) => set(i, e.target.value)}>
            <option value="">—</option>
            {all.filter((c) => c === picks[i] || !picks.some((p) => slotOf(p) === slotOf(c))).map((c) => (
              <option key={c} value={c}>{said(c, base)}</option>
            ))}
          </select>
        ))}
      </div>
      <Map_ run={run} />
    </section>
  );
}

function Guess({ today }: { today: string }) {
  const puzzle = useMemo(() => guessPuzzle(sim, today), [today]);
  const base = useMemo(() => pastElection(puzzle.year), [puzzle]);
  const before = useMemo(() => runStates(sim, base), [base]);
  const after = useMemo(() => runStates(sim, applyChanges(base, puzzle.changes)), [base, puzzle]);
  const day = useDay(today);
  const picks = day.guess?.picks ?? {};
  const score = day.guess?.score;
  const done = score !== undefined;
  const hide = useMemo(() => new Set(after.entities.map((e) => e.id)), [after]);
  const lock = () => setDay(today, { guess: { picks, score: puzzle.states.filter((x) => picks[x.id] === x.winner).length } });
  return (
    <section>
      <h2>{t("daily.carries")}</h2>
      <p>{puzzle.year}</p>
      <ul className="daily-changes">{puzzle.changes.map((c) => <li key={c}>{said(c, base)}</li>)}</ul>
      <ul className="daily-guess">
        {puzzle.states.map((x) => (
          <li key={x.id} className={done ? (picks[x.id] === x.winner ? "won" : "lost") : ""}>
            <span>{placeName(x.id, x.name)}</span>
            <span role="radiogroup" aria-label={placeName(x.id, x.name)}>
              {(["D", "R"] as const).map((side) => (
                <button key={side} type="button" role="radio" aria-checked={picks[x.id] === side} className="chip" disabled={done} style={{ ["--party" as string]: before.parties.find((p) => p.id === side)?.color }} onClick={() => setDay(today, { guess: { picks: { ...picks, [x.id]: side } } })}>
                  {nameOf(base, side).split(" ").pop()}
                </button>
              ))}
            </span>
            {done && <b style={{ color: after.parties.find((p) => p.id === x.winner)?.color }}>{num(Math.abs(marginOf(after, x.id)))}</b>}
          </li>
        ))}
      </ul>
      {done ? (
        <p className="daily-done" role="status">{t("daily.score", { n: score, of: puzzle.states.length })} · {nameOf(base, winnerOf(after))} {fmt(Math.max(...after.totals))}</p>
      ) : (
        <div className="ed-actions"><button type="button" className="btn primary" disabled={puzzle.states.some((x) => !picks[x.id])} onClick={lock}>{t("daily.lock")}</button></div>
      )}
      <Map_ run={before} hide={done ? undefined : hide} />
      {done && <Map_ run={after} />}
    </section>
  );
}
function marginOf(run: RunResult, state: string): number {
  const e = run.entities.find((x) => x.id === state)!;
  const s = [...e.shares].sort((a, b) => b - a);
  return s[0] - (s[1] ?? 0);
}
