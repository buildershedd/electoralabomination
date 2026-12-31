// The general election's count as it comes in: Real Time Election on this page, and the broadcast of it.
// Both keep the server's time; neither is ever sent a vote that hasn't been counted.
import { useEffect, useMemo, useRef, useState } from "react";
import { nightAt, type Night } from "../../engine/night.ts";
import { toNight } from "../../engine/weeklyCount.ts";
import { initials } from "../../engine/weekly.ts";
import { DEFAULT_SETTINGS } from "../../engine/defaults.ts";
import type { PartyDef, Settings } from "../../engine/types.ts";
import { getCount, weeklyUrl, type PublicCount, type RaceCount } from "../../state/weekly.ts";
import { useTheme } from "../../state/prefs.ts";
import { useWorldGeo } from "../../state/geostore.ts";
import { fmt, pct, setDelegateWords, t } from "../../i18n/core.ts";
import { MiniMap } from "../MiniMap.tsx";
import { NightView, clockText, type Feed } from "../night/Night.tsx";
import { RunCtx, sim, type RunInfo } from "../context.ts";
import { partyName, place } from "./Weekly.tsx";

/** how often the count is asked for */
const AGAIN = 20_000;
/** the broadcast runs this far behind the count, so that what it says about a minute is all in */
const BEHIND = 2;

/** a place's name; "abroad" is a place in a primary */
const placeName = (id: string) => (id === "abroad" ? t("wk.abroad") : place(id));

export function Count() {
  const [count, setCount] = useState<PublicCount | null>(null);
  const [party, setParty] = useState("");
  const [watching, setWatching] = useState(false);
  /** the server's minute, and when it was said */
  const at = useRef({ t: 0, when: 0 });
  useEffect(() => {
    let live = true;
    const load = () =>
      void getCount().then(
        (c) => {
          if (!live) return;
          if (!c) return setCount(null);
          at.current = { t: c.races[0].frame.t, when: Date.now() };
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
  // a primary's night has a race for each party
  const race = count.races.find((r) => r.party === party) ?? count.races[0];
  return (
    <section>
      {count.races.length > 1 && (
        <div className="daily-tabs" role="group" aria-label={t("wk.party")}>
          {count.races.map((r) => (
            <button key={r.party} type="button" className="chip" aria-pressed={r === race} onClick={() => setParty(r.party)}>
              {partyName(r.party, r.partyName)}
            </button>
          ))}
        </div>
      )}
      <Board key={race.party} count={count} race={race} />
      <div className="ed-actions">
        <button type="button" className="btn primary" onClick={() => setWatching(true)}>{t("nb.watch")}</button>
      </div>
      {watching && <Broadcast count={count} race={race} now={at} close={() => setWatching(false)} />}
    </section>
  );
}
/** what would make the page draw again */
const sign = (c: PublicCount) => `${c.week}|${c.done}|${c.races.map((r) => `${r.party}|${r.frame.winner}|${r.candidates.map((x) => x.id).join()}|${r.frame.contests.map((x) => `${x.steps.length}${x.callAt === null ? "" : "c"}${x.total ? "t" : ""}`).join()}`).join(";")}`;

// (in a primary they share a party, so each goes by their own name)
const partiesOf = (r: RaceCount): PartyDef[] => r.candidates.map((x) => ({ id: x.id, name: x.partyName, short: r.party ? (x.name.split(" ").pop() ?? x.name) : x.partyShort, plural: x.partyName, color: x.color, pos: [0, 0, 0], imp: [2, 2, 2] }));
const nightOf = (week: string, r: RaceCount) => toNight(r.frame, partiesOf(r), Date.parse(week) / 86_400_000);
const nameOf = (r: RaceCount, j: number) => r.candidates[j]?.name ?? "";

/** the headline, the electors (or delegates) and votes, a map and the states */
function Board({ count, race }: { count: PublicCount; race: RaceCount }) {
  const feats = useWorldGeo();
  const dark = useTheme().dark;
  const night = useMemo(() => nightOf(count.week, race), [count.week, race]);
  const now = useMemo(() => nightAt(night, race.frame.t), [night, race]);
  const counted = now.popular.reduce((a, b) => a + b, 0);
  const states = now.contests.filter((x) => x.c.major && x.status !== "open");
  const fills = useMemo(() => {
    const by = new Map(now.contests.filter((x) => x.c.major).map((x) => [x.c.place, x]));
    return (id: string) => {
      const x = by.get(id);
      if (!x) return undefined;
      if (x.status === "called") return race.candidates[x.c.winner]?.color;
      if (x.lead < 0) return dark ? "#6b7079" : "#b8bcc3";
      return `color-mix(in srgb, ${race.candidates[x.lead]?.color} 45%, ${dark ? "#222" : "#fff"})`;
    };
  }, [now, race, dark]);
  const primary = count.primary;
  const seats = (n: number) => t(primary ? "n.delegates" : "n.ev", { n });
  const head = race.frame.winner >= 0
    ? t(primary ? "wk.nominee" : "nb.presWin", { who: nameOf(race, race.frame.winner) })
    : count.done && !primary ? t("nb.noMajority", { m: night.majority }) : t("live.counted", { p: pct(now.share * 100, 0) });
  const order = race.candidates.map((_, j) => j).sort((a, b) => now.ev[b] - now.ev[a] || now.popular[b] - now.popular[a]);
  return (
    <>
      <h2 aria-live="polite">{head}</h2>
      <p>{t("live.updated", { time: clockText(race.frame.t) })}<br />{t("live.toWin", { n: fmt(night.majority) })}</p>
      <ul className="wk-poll wk-tally">
        {order.map((j) => (
          <li key={j} style={{ ["--party" as string]: race.candidates[j].color }}>
            <span>
              {race.candidates[j].pic ? (
                <img src={weeklyUrl(race.candidates[j].pic!)} alt="" width={28} height={28} />
              ) : (
                <i className="wk-blank wk-small" aria-hidden="true">{initials(nameOf(race, j), race.candidates[j].partyShort)}</i>
              )}
              {nameOf(race, j)}
            </span>
            <span className="wk-figures"><b>{seats(now.ev[j])}</b><span>{pct(counted ? (now.popular[j] / counted) * 100 : 0, 1)}</span></span>
            <span className="daily-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (now.ev[j] / night.total) * 100)}%`, background: "var(--party)" }} /><b style={{ left: "50%" }} /></span>
          </li>
        ))}
      </ul>
      <div className="daily-map" aria-hidden="true"><MiniMap region="usa" feats={feats} fills={fills} w={520} h={300} /></div>
      <ul className="wk-states">
        {[...states]
          .sort((a, b) => (b.c.callAt ?? -1) - (a.c.callAt ?? -1) || placeName(a.c.place).localeCompare(placeName(b.c.place)))
          .map((x) => (
            <li key={x.c.id} style={{ ["--party" as string]: x.status === "called" ? race.candidates[x.c.winner]?.color : "transparent" }}>
              <span>{placeName(x.c.place)}</span>
              <span>{seats(x.c.ev)}</span>
              <span>
                {x.status === "called" ? <b>{nameOf(race, x.c.winner)}</b> : x.lead >= 0 ? nameOf(race, x.lead) : ""}
                {x.status !== "called" && ` ${x.c.turnout ? pct(x.r * 100, 0) : "—"}`}
              </span>
            </li>
          ))}
      </ul>
    </>
  );
}

const asData = async (url: string) => {
  const blob = await (await fetch(url)).blob();
  return new Promise<string>((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => failed(reader.error);
    reader.readAsDataURL(blob);
  });
};

/** election night's own broadcast, of this count */
function Broadcast({ count, race, now, close }: { count: PublicCount; race: RaceCount; now: { current: { t: number; when: number } }; close: () => void }) {
  const night: Night = useMemo(() => nightOf(count.week, race), [count.week, race]);
  useEffect(() => {
    setDelegateWords(count.primary);
    return () => setDelegateWords(false);
  }, [count.primary]);
  const who = race.candidates.map((c) => c.id).join();
  // the scenario the broadcast reads names from: the race's candidates, on the standard map
  const info = useMemo(() => {
    const parties = partiesOf(race);
    const settings: Settings = {
      ...DEFAULT_SETTINGS, chamber: "president", parties,
      tickets: Object.fromEntries(race.candidates.map((c) => [c.id, { pres: { name: c.name, home: c.home, div: [0, 0, 0] }, vp: { name: c.mate?.name ?? "", home: c.mate?.home ?? null, div: [0, 0, 0] } }])),
    };
    const run = sim.run({ ...DEFAULT_SETTINGS, chamber: "president" });
    const abroad = { ...run.entities[0], id: "abroad", name: t("wk.abroad"), districts: null };
    return { run: { ...run, parties, entities: [...run.entities, abroad] }, base: run, settings, key: `weekly-${count.week}-${race.party}`, live: null } as unknown as RunInfo;
  }, [count.week, who]);
  // The broadcast draws pictures on a canvas, so they're read into the page first: one from another
  // address (the apps') would otherwise make the picture unreadable.
  const [pics, setPics] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    const wanted = race.candidates.flatMap((c) => [[`${c.id}:pres`, c.pic], [`${c.id}:vp`, c.mate?.pic], [`${c.id}:sym`, c.symbol]]).filter((x): x is [string, string] => !!x[1]);
    void Promise.all(wanted.map(async ([key, path]) => [key, await asData(weeklyUrl(path)).catch(() => "")])).then((all) => live && setPics(Object.fromEntries(all.filter(([, v]) => v))));
    return () => {
      live = false;
    };
  }, [who]);
  const done = count.done;
  const minute = useMemo(() => () => Math.max(0, Math.min(480, done ? 480 : now.current.t + (Date.now() - now.current.when) / 60_000 - BEHIND)), [done, now]);
  const feed: Feed = { night, pics, minute, close };
  return (
    <RunCtx.Provider value={info}>
      <NightView feed={feed} />
    </RunCtx.Provider>
  );
}
