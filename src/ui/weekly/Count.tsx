// The general election's count as it comes in: Real Time Election on this page, and the broadcast of it.
// Both keep the server's time; neither is ever sent a vote that hasn't been counted.
import { useEffect, useMemo, useRef, useState } from "react";
import { nightAt, type Night } from "../../engine/night.ts";
import { toNight } from "../../engine/weeklyCount.ts";
import { DEFAULT_SETTINGS } from "../../engine/defaults.ts";
import type { PartyDef, Settings } from "../../engine/types.ts";
import { getCount, weeklyUrl, type PublicCount } from "../../state/weekly.ts";
import { useTheme } from "../../state/prefs.ts";
import { useWorldGeo } from "../../state/geostore.ts";
import { fmt, pct, t } from "../../i18n/core.ts";
import { MiniMap } from "../MiniMap.tsx";
import { NightView, clockText, type Feed } from "../night/Night.tsx";
import { RunCtx, sim, type RunInfo } from "../context.ts";
import { place } from "./Weekly.tsx";

/** how often the count is asked for */
const AGAIN = 20_000;
/** the broadcast runs this far behind the count, so that what it says about a minute is all in */
const BEHIND = 2;

export function Count() {
  const [count, setCount] = useState<PublicCount | null>(null);
  const [watching, setWatching] = useState(false);
  /** the server's minute, and when it was said */
  const at = useRef({ t: 0, when: 0 });
  useEffect(() => {
    let live = true;
    const load = () =>
      void getCount().then(
        (c) => {
          if (!live || !c) return;
          at.current = { t: c.frame.t, when: Date.now() };
          // the same count again keeps the page (and the broadcast) as it is
          setCount((old) => (old && sign(old) === sign(c) ? old : c));
        },
        () => {},
      );
    load();
    const timer = setInterval(load, AGAIN);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);
  if (!count) return null;
  return (
    <section>
      <Board count={count} />
      <div className="ed-actions">
        <button type="button" className="btn primary" onClick={() => setWatching(true)}>{t("nb.watch")}</button>
      </div>
      {watching && <Broadcast count={count} now={at} close={() => setWatching(false)} />}
    </section>
  );
}
/** what would make the page draw again */
const sign = (c: PublicCount) => `${c.week}|${c.done}|${c.frame.winner}|${c.candidates.map((x) => x.id).join()}|${c.frame.contests.map((x) => `${x.steps.length}${x.callAt === null ? "" : "c"}${x.total ? "t" : ""}`).join()}`;

const partiesOf = (c: PublicCount): PartyDef[] => c.candidates.map((x) => ({ id: x.id, name: x.partyName, short: x.partyShort, plural: x.partyName, color: x.color, pos: [0, 0, 0], imp: [2, 2, 2] }));
const nightOf = (c: PublicCount) => toNight(c.frame, partiesOf(c), Date.parse(c.week) / 86_400_000);
const nameOf = (c: PublicCount, j: number) => c.candidates[j]?.name ?? "";

/** the headline, the electors and votes, a map and the states */
function Board({ count }: { count: PublicCount }) {
  const feats = useWorldGeo();
  const dark = useTheme().dark;
  const night = useMemo(() => nightOf(count), [count]);
  const now = useMemo(() => nightAt(night, count.frame.t), [night, count]);
  const counted = now.popular.reduce((a, b) => a + b, 0);
  const states = now.contests.filter((x) => x.c.major && x.status !== "open");
  const fills = useMemo(() => {
    const by = new Map(now.contests.filter((x) => x.c.major).map((x) => [x.c.place, x]));
    return (id: string) => {
      const x = by.get(id);
      if (!x) return undefined;
      if (x.status === "called") return count.candidates[x.c.winner]?.color;
      if (x.lead < 0) return dark ? "#6b7079" : "#b8bcc3";
      return `color-mix(in srgb, ${count.candidates[x.lead]?.color} 45%, ${dark ? "#222" : "#fff"})`;
    };
  }, [now, count, dark]);
  const head = count.frame.winner >= 0
    ? t("nb.presWin", { who: nameOf(count, count.frame.winner) })
    : count.done ? t("nb.noMajority", { m: night.majority }) : t("live.counted", { p: pct(now.share * 100, 0) });
  const order = count.candidates.map((_, j) => j).sort((a, b) => now.ev[b] - now.ev[a] || now.popular[b] - now.popular[a]);
  return (
    <>
      <h2 aria-live="polite">{head}</h2>
      <p>{t("live.updated", { time: clockText(count.frame.t) })} · {t("live.toWin", { n: fmt(night.majority) })}</p>
      <ul className="wk-poll wk-tally">
        {order.map((j) => (
          <li key={j} style={{ ["--party" as string]: count.candidates[j].color }}>
            <span>
              {count.candidates[j].pic && <img src={weeklyUrl(count.candidates[j].pic!)} alt="" width={28} height={28} />}
              {nameOf(count, j)}
            </span>
            <b>{t("n.ev", { n: now.ev[j] })} · {pct(counted ? (now.popular[j] / counted) * 100 : 0, 1)}</b>
            <span className="daily-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (now.ev[j] / night.total) * 100)}%`, background: "var(--party)" }} /><b style={{ left: "50%" }} /></span>
          </li>
        ))}
      </ul>
      <div className="daily-map"><MiniMap region="usa" feats={feats} fills={fills} w={520} h={300} /></div>
      <ul className="wk-states">
        {[...states]
          .sort((a, b) => (b.c.callAt ?? 1e9) - (a.c.callAt ?? 1e9) || place(a.c.place).localeCompare(place(b.c.place)))
          .map((x) => (
            <li key={x.c.id} style={{ ["--party" as string]: x.status === "called" ? count.candidates[x.c.winner]?.color : "transparent" }}>
              <span>{place(x.c.place)}</span>
              <span>{t("n.ev", { n: x.c.ev })}</span>
              <span>
                {x.status === "called" ? <b>{nameOf(count, x.c.winner)}</b> : x.lead >= 0 ? nameOf(count, x.lead) : ""}
                {x.status !== "called" && ` ${x.c.turnout ? pct(x.r * 100, 0) : "—"}`}
              </span>
            </li>
          ))}
      </ul>
    </>
  );
}

/** election night's own broadcast, of this count */
function Broadcast({ count, now, close }: { count: PublicCount; now: { current: { t: number; when: number } }; close: () => void }) {
  const night: Night = useMemo(() => nightOf(count), [count]);
  // the scenario the broadcast reads names from: the tickets as registered, on the standard map
  const info = useMemo(() => {
    const parties = partiesOf(count);
    const settings: Settings = {
      ...DEFAULT_SETTINGS, chamber: "president", parties,
      tickets: Object.fromEntries(count.candidates.map((c) => [c.id, { pres: { name: c.name, home: c.home, div: [0, 0, 0] }, vp: { name: c.mate?.name ?? "", home: c.mate?.home ?? null, div: [0, 0, 0] } }])),
    };
    const run = sim.run({ ...DEFAULT_SETTINGS, chamber: "president" });
    return { run: { ...run, parties }, base: run, settings, key: `weekly-${count.week}`, live: null } as unknown as RunInfo;
  }, [count.week, count.candidates.map((c) => c.id).join()]);
  const pics = useMemo(() => Object.fromEntries(count.candidates.flatMap((c) => [[`${c.id}:pres`, c.pic ? weeklyUrl(c.pic) : ""], [`${c.id}:vp`, c.mate?.pic ? weeklyUrl(c.mate.pic) : ""], [`${c.id}:sym`, c.symbol ? weeklyUrl(c.symbol) : ""]].filter(([, v]) => v))), [count.candidates]);
  const minute = useMemo(() => () => Math.max(0, Math.min(count.done ? 480 : now.current.t + (Date.now() - now.current.when) / 60_000 - BEHIND, 480)), [count.done, now]);
  const feed: Feed = { night, pics, minute, close };
  return (
    <RunCtx.Provider value={info}>
      <NightView feed={feed} />
    </RunCtx.Provider>
  );
}
