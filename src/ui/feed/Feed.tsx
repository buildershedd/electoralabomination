// Election night as it sounds online: a feed of made-up people reacting to the count. A page of its own,
// apart from the broadcast, with its own clock; the same night ends the same way in both.
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { ENTITIES } from "../../data/base.ts";
import { buildNight, NIGHT_END, nightAt, type Contest } from "../../engine/night.ts";
import { withTickets } from "../../engine/tickets.ts";
import { fmt, localParty, num, pct, shownName, t, type Key } from "../../i18n/core.ts";
import { listText } from "../night/hud.tsx";
import { revealMystery } from "../../state/mystery.ts";
import { RunCtx, sim } from "../context.ts";
import { Ico } from "../Ico.tsx";
import { clockText, useNightPick } from "../night/Night.tsx";
import { silhouette } from "../night/maps.ts";
import { seatName } from "../seatNames.ts";
import { buildScript, type Namer } from "../nightScript.ts";
import { cssColor } from "../util.ts";
import { ACCOUNT } from "./accounts.ts";
import { closeFeed, openFeed, useFeedOpen } from "./open.ts";
import { buildFeed, reactions, trending, type Post } from "./script.ts";

export function FeedButton() {
  return (
    <button type="button" className="ib-btn feed-btn" onClick={openFeed}>
      <Ico n="tv" />
      {t("feed.title")}
    </button>
  );
}

export function FeedLayer() {
  const open = useFeedOpen();
  const { settings } = useContext(RunCtx);
  return open && settings.chamber === "president" && !settings.primary ? <Feed /> : null;
}

const SPEEDS = [1, 2, 4, 10];

function Feed() {
  const latest = useContext(RunCtx);
  // the night keeps the count it started with: a map still loading changes the figures a little
  const [{ run, settings, key }] = useState(() => latest);
  const pick = useNightPick();
  const eff = useMemo(() => withTickets(settings), [settings]);
  const night = useMemo(() => buildNight({ run, settings: eff, entities: sim.nightEntities(settings), homeOf: (id) => sim.homeOf(id), seed: pick.seed, miss: pick.miss, errors: true }), [run, eff, pick.seed, pick.miss]);
  const contests = useMemo(() => new Map(night.contests.map((c) => [c.id, c])), [night]);
  const placeOf = useMemo(() => {
    const byId = new Map(run.entities.map((e) => [e.id, e]));
    return (c: Contest) => {
      const e = byId.get(c.place);
      const name = e?.name ?? c.place;
      return c.district === null ? name : (seatName(e, c.district) ?? t("nb.district", { state: name, n: c.district + 1 }));
    };
  }, [run]);
  const who = (party: number) => {
    const p = run.parties[party];
    if (!p) return "";
    return shownName(settings.tickets[p.id]?.pres.name.trim() ?? "") || localParty(p).name;
  };
  const posts = useMemo(() => {
    const iD = run.parties.findIndex((p) => p.id === "D");
    const iR = run.parties.findIndex((p) => p.id === "R");
    const namer: Namer = {
      place: placeOf, who, anchor: "", clock: clockText, pct: (f) => pct(f * 100, 0), pts: (f) => num(f * 100, 1), list: listText,
      prior: (c) => {
        const e = sim.defFor(c.place) ?? ENTITIES.find((x) => x.id === c.place);
        return !e?.r2024 || c.district !== null ? -1 : e.r2024[0] > e.r2024[1] ? iD : iR;
      },
    };
    return buildFeed(night, buildScript(night, namer));
  }, [night]);

  const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [minute, setMinute] = useState(0);
  const [playing, setPlaying] = useState(!still);
  const [speed, setSpeed] = useState(2);
  const [results, setResults] = useState(false);
  /** reading further down: the list holds still at this minute, and says what has come since */
  const [held, setHeld] = useState<number | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setMinute((m) => Math.min(NIGHT_END, m + speed / 4)), 250);
    return () => clearInterval(id);
  }, [playing, speed]);
  useEffect(() => {
    if (minute < NIGHT_END) return;
    setPlaying(false);
    revealMystery(key);
  }, [minute, key]);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    back.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && closeFeed();
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("keydown", esc);
      from?.focus?.();
    };
  }, []);

  const now = nightAt(night, Math.floor(minute));
  const upTo = posts.filter((p) => p.at <= (held ?? minute) && (!results || p.who === "desk"));
  const fresh = held === null ? 0 : posts.filter((p) => p.at > held && p.at <= minute && (!results || p.who === "desk")).length;
  const shown = upTo.slice(-120).reverse();
  const top = () => {
    setHeld(null);
    list.current?.scrollTo({ top: 0 });
  };

  const text = (p: Post) => {
    const c = p.contest ? contests.get(p.contest) : undefined;
    return t(`fd.${p.key}` as Key, { state: c ? placeOf(c) : "", who: p.party === undefined ? "" : who(p.party), ev: c?.ev ?? 0, m: night.majority });
  };
  const hot = trending(night, Math.floor(minute));
  const [left, right] = night.pair;

  return (
    <div className="feed" role="dialog" aria-modal="true" aria-labelledby="feed-title">
      <header className="feed-head">
        <div className="feed-bar">
          <button ref={back} type="button" className="btn" onClick={closeFeed}>{t("menu.back")}</button>
          <h1 id="feed-title">{t("feed.title")}</h1>
          <span className="feed-clock">{clockText(Math.floor(minute))}</span>
        </div>
        <div className="feed-tally">
          {[left, right].map((j) => (
            <span key={j} style={{ ["--party" as string]: cssColor(run.parties[j]) }}>
              {who(j)} <b>{fmt(now.ev[j])}</b>
            </span>
          ))}
          <span>{t("seat.toWin", { n: night.majority })}</span>
        </div>
        <div className="feed-controls">
          <button type="button" className="chip" onClick={() => (minute >= NIGHT_END ? (setMinute(0), setPlaying(true), top()) : setPlaying(!playing))}>
            {t(minute >= NIGHT_END ? "nb.restart" : playing ? "nb.pause" : "nb.play")}
          </button>
          <input type="range" min={0} max={NIGHT_END} step={1} value={Math.floor(minute)} aria-label={t("nb.time")} aria-valuetext={clockText(Math.floor(minute))} onChange={(e) => (setMinute(Number(e.target.value)), top())} />
          <select aria-label={t("nb.speed")} value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {SPEEDS.map((x) => <option key={x} value={x}>{fmt(x)}×</option>)}
          </select>
        </div>
        <div className="feed-controls" role="group">
          <button type="button" className="chip" aria-pressed={!results} onClick={() => setResults(false)}>{t("feed.all")}</button>
          <button type="button" className="chip" aria-pressed={results} onClick={() => setResults(true)}>{t("feed.results")}</button>
        </div>
        {hot.length > 0 && (
          <p className="feed-hot">
            <b>{t("feed.trending")}</b>
            {hot.map((c) => <span key={c.id}>{placeOf(c)}</span>)}
          </p>
        )}
      </header>
      <div className="feed-list" ref={list} onScroll={(e) => {
        const down = e.currentTarget.scrollTop > 40;
        if (down && held === null) setHeld(minute);
        else if (!down && held !== null) setHeld(null);
      }}>
        {fresh > 0 && <button type="button" className="feed-new" onClick={top}>{t("feed.new", { n: fresh })}</button>}
        <ol>
          {shown.map((p) => {
            const a = ACCOUNT.get(p.who)!;
            const to = p.to === undefined ? undefined : posts.find((x) => x.id === p.to);
            const { likes, reposts } = reactions(p, minute);
            const c = p.contest ? contests.get(p.contest) : undefined;
            return (
              <li key={p.id}>
                <span className="feed-face" style={{ background: a.color }} aria-hidden="true">{a.name[0]}</span>
                <article>
                  <p className="feed-by"><b>{a.name}</b> <span>@{a.handle}</span> <time>{clockText(Math.floor(p.at))}</time></p>
                  {to && p.key !== "reply.aged" && <p className="feed-to">{t("feed.replying", { name: ACCOUNT.get(to.who)!.handle })}</p>}
                  <p className="feed-text" dir="auto">{text(p)}</p>
                  {to && p.key === "reply.aged" && (
                    <blockquote><b>{ACCOUNT.get(to.who)!.name}</b> {text(to)}</blockquote>
                  )}
                  {p.card && c && <Card contest={c} name={placeOf(c)} minute={Math.floor(minute)} />}
                  <p className="feed-react"><span>♥ {fmt(likes)}<span className="sr-only"> {t("feed.likes")}</span></span> <span>⇄ {fmt(reposts)}<span className="sr-only"> {t("feed.reposts")}</span></span></p>
                </article>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );

  /** the state's picture and count, as a results account posts it */
  function Card({ contest, name, minute }: { contest: Contest; name: string; minute: number }) {
    const at = useMemo(() => nightAt({ ...night, contests: [contest] }, minute).contests[0], [contest, minute]);
    const pic = useRef<HTMLSpanElement>(null);
    const color = at.lead >= 0 ? run.parties[at.lead].color : "#8a8f98";
    useEffect(() => {
      const c = silhouette(contest.place, color, 96, settings);
      pic.current?.replaceChildren(...(c ? [c] : []));
    }, [contest.place, color]);
    const shares = [left, right].map((j) => ({ j, v: at.r > 0 ? at.shares[j] : 0 }));
    return (
      <div className="feed-card">
        <span className="feed-shape" ref={pic} aria-hidden="true" />
        <div>
          <b>{name}</b>
          {shares.map(({ j, v }) => (
            <span key={j} className="feed-share">
              <span>{run.parties[j].short}</span>
              <i><u style={{ width: `${v * 100}%`, background: run.parties[j].color }} /></i>
              <span>{pct(v * 100)}</span>
            </span>
          ))}
        </div>
      </div>
    );
  }
}
