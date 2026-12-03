// Real-time election night: the same night as the broadcast, seen the way you'd follow it on a results
// website, with the votes coming in at the speed of the clock. A minute of night takes a minute unless
// the speed is turned up. The count keeps going while the page is closed (it's kept against the real
// clock), so coming back finds it further on, as a live page would.
import { useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { buildNight, nightAt, NIGHT_END, reported, type Contest, type ContestNow, type Night, type NightNow, type Status } from "../../engine/night.ts";
import { withTickets } from "../../engine/tickets.ts";
import { ENTITIES } from "../../data/base.ts";
import { RunCtx } from "../context.ts";
import { useTheme } from "../../state/prefs.ts";
import { fmt, isLatin, lang, localParty, num, pct, romanInt, t } from "../../i18n/core.ts";
import { colorOf } from "../util.ts";
import { drawNation, useCounties, type MapPal } from "../night/maps.ts";
import { useNames, useNightPick } from "../night/Night.tsx";
import { revealMystery } from "../../state/mystery.ts";
import { ascii } from "../tty/AsciiMap.tsx";

/** how many minutes of night pass per real minute */
export const LIVE_SPEEDS = [1, 2, 5, 10, 30, 60, 120];

// ── the clock, kept in this browser against real time ──────────────────────────
interface LiveClock {
  open: boolean;
  speed: number;
  /** the night's minute at `since` */
  at: number;
  /** real time (ms) when the clock was last set */
  since: number;
  paused: boolean;
  /** which night this clock is counting (a new night starts again at the beginning) */
  key: string;
}
const KEY = "ea-live";
let lc: LiveClock = { open: false, speed: 1, at: 0, since: 0, paused: false, key: "" };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export function loadLive() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    lc = {
      open: false,
      speed: LIVE_SPEEDS.includes(s.speed) ? s.speed : 1,
      at: Number.isFinite(s.at) ? Math.max(0, Math.min(NIGHT_END, s.at)) : 0,
      since: Number.isFinite(s.since) ? s.since : 0,
      paused: !!s.paused,
      key: typeof s.key === "string" ? s.key : "",
    };
  } catch {
    /* storage unavailable */
  }
  emit();
}
function setLive(p: Partial<LiveClock>) {
  lc = { ...lc, ...p };
  try {
    const { open: _open, ...keep } = lc;
    localStorage.setItem(KEY, JSON.stringify(keep));
  } catch {
    /* storage unavailable */
  }
  emit();
}
/** the night's minute right now, by the real clock */
export const liveMinute = (c: LiveClock = lc, now = Date.now()) => (c.paused ? c.at : Math.min(NIGHT_END, c.at + ((now - c.since) / 60000) * c.speed));
/** move the clock to a minute of the night (keeping the speed and whether it's paused) */
const jump = (m: number) => setLive({ at: Math.max(0, Math.min(NIGHT_END, m)), since: Date.now() });
const useLive = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => lc,
    () => lc,
  );
export const openLive = () => setLive({ open: true });

/** the button beside Watch election night */
export function LiveButton() {
  return (
    <div className="live-entry">
      <button type="button" className="ib-btn live-btn" onClick={openLive}>
        {t("live.open")}
      </button>
      <span className="night-note">{t("live.openNote")}</span>
    </div>
  );
}

export function LiveLayer() {
  const c = useLive();
  const { settings } = useContext(RunCtx);
  if (!c.open || settings.chamber !== "president") return null;
  return <LiveView />;
}

/** clock text with seconds, from the night's minute (6:00 PM at minute 0) */
function clockAt(m: number, seconds = true): string {
  const total = Math.floor(m * 60);
  const h24 = (18 + Math.floor(total / 3600)) % 24;
  const mi = Math.floor(total / 60) % 60;
  const se = total % 60;
  if (isLatin()) return `${romanInt(((h24 + 11) % 12) + 1)}:${mi ? romanInt(mi) : "N"} ${h24 >= 12 ? "P.M." : "A.M."}`;
  return new Intl.DateTimeFormat(lang().locale, { hour: "numeric", minute: "2-digit", second: seconds ? "2-digit" : undefined, timeZone: "UTC" }).format(new Date(Date.UTC(2000, 0, 1, h24, mi, se)));
}

/** every moment something new appears: polls closing, a batch of votes, a call */
interface Update {
  at: number;
  c: Contest;
  kind: "close" | "batch" | "call";
}
function updatesOf(night: Night): Update[] {
  const out: Update[] = [];
  for (const c of night.contests) {
    if (!c.major) continue;
    out.push({ at: c.close, c, kind: "close" });
    // a batch that doesn't move the rounded share counted isn't news
    let shown = -1;
    for (const b of c.batches) {
      if (b <= 0) continue;
      const at = c.close + Math.min(1, b) * c.dur;
      const p = Math.round(reported(c, at + 1e-6) * 100);
      if (p === shown) continue;
      shown = p;
      out.push({ at, c, kind: "batch" });
    }
    if (c.callAt !== null) out.push({ at: c.callAt, c, kind: "call" });
  }
  return out.sort((a, b) => a.at - b.at);
}

type Filter = "all" | "uncalled" | "close";
type Sort = "name" | "ev" | "in";

function LiveView() {
  const { run, settings, key } = useContext(RunCtx);
  const c = useLive();
  const th = useTheme();
  const tty = th.id === "terminal";
  const pick = useNightPick();
  const eff = useMemo(() => withTickets(settings), [settings]);
  const night = useMemo(() => buildNight({ run, settings: eff, entities: ENTITIES, seed: pick.seed, miss: pick.miss }), [run, eff, pick.seed, pick.miss]);
  const names = useNames(settings, run.parties);
  const nightKey = `${key}|${pick.seed}|${pick.miss}`;
  const byId = useMemo(() => new Map(run.entities.map((e) => [e.id, e.name])), [run]);
  const placeName = (x: Contest) => (x.district === null ? (byId.get(x.place) ?? x.place) : t("nb.district", { state: byId.get(x.place) ?? x.place, n: x.district + 1 }));
  const updates = useMemo(() => updatesOf(night), [night]);

  // a different night from the one this clock was counting starts again at the beginning
  useEffect(() => {
    if (c.key !== nightKey) setLive({ key: nightKey, at: 0, since: Date.now(), paused: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nightKey]);

  // the page refreshes about once a second (more often when the clock runs fast)
  const [, setTick] = useState(0);
  useEffect(() => {
    if (c.paused) return;
    const id = setInterval(() => setTick((n) => n + 1), c.speed >= 30 ? 250 : 1000);
    return () => clearInterval(id);
  }, [c.paused, c.speed]);
  // until the clock has been set for this night, it stands at the start
  const ours = c.key === nightKey && c.since > 0;
  const minute = ours ? liveMinute(c) : 0;
  const now = useMemo(() => nightAt(night, minute), [night, minute]);
  const done = ours && minute >= NIGHT_END;
  useEffect(() => {
    if (done) revealMystery(key);
  }, [done, key]);

  const setSpeed = (s: number) => setLive({ speed: s, at: liveMinute(), since: Date.now() });
  const togglePause = () => (c.paused ? setLive({ paused: false, since: Date.now() }) : setLive({ paused: true, at: liveMinute() }));
  // the next thing to happen: an update, or after the last one the close of the night
  const nextAt = updates.find((u) => u.at > minute + 1e-6)?.at ?? (minute < NIGHT_END ? NIGHT_END : null);
  const nextUpdate = nextAt !== null;
  const skip = () => nextAt !== null && jump(Math.min(NIGHT_END, nextAt + 1 / 120));
  const close = () => setLive({ open: false });

  // the last update shown, and when the page last changed
  const shown = useMemo(() => updates.filter((u) => u.at <= minute).slice(-14).reverse(), [updates, minute]);
  const lastAt = shown[0]?.at ?? null;

  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("ev");
  const [q, setQ] = useState("");
  const rows = useMemo(() => {
    let list = now.contests.filter((x) => x.c.major || x.c.district !== null);
    if (filter === "uncalled") list = list.filter((x) => x.status !== "called");
    if (filter === "close") list = list.filter((x) => x.status === "close" || (x.r > 0 && x.status !== "called" && x.margin < 0.05));
    const qq = q.trim().toLowerCase();
    if (qq) list = list.filter((x) => placeName(x.c).toLowerCase().includes(qq) || x.c.place.toLowerCase() === qq);
    const by: Record<Sort, (a: ContestNow, b: ContestNow) => number> = {
      name: (a, b) => placeName(a.c).localeCompare(placeName(b.c), lang().locale),
      ev: (a, b) => b.c.ev - a.c.ev || placeName(a.c).localeCompare(placeName(b.c), lang().locale),
      in: (a, b) => b.r - a.r || b.c.ev - a.c.ev,
    };
    return [...list].sort(by[sort]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, filter, sort, q, byId]);

  // parties in the race: everyone with electors at the end or a real share of the vote
  const order = useMemo(() => {
    const total = night.contests.reduce((a, x) => (x.major ? a + x.turnout : a), 0);
    const fin = night.parties.map((_, j) => night.contests.reduce((a, x) => (x.major ? a + x.final[j] * x.turnout : a), 0));
    return night.parties
      .map((_, j) => j)
      .filter((j) => night.finalEV[j] > 0 || fin[j] / total >= 0.01)
      .sort((a, b) => fin[b] - fin[a]);
  }, [night]);
  const counted = now.popular.reduce((a, b) => a + b, 0);

  const firstClose = updates.find((u) => u.kind === "close")?.at ?? 60;
  const head = done || now.won
    ? night.winner >= 0
      ? t("nb.presWin", { who: names.screen(night.winner) })
      : t("nb.noMajority", { m: night.majority })
    : minute < firstClose
      ? t("live.firstClose", { time: clockAt(firstClose, false) })
      : (() => {
          const j = now.ev.indexOf(Math.max(...now.ev));
          return now.ev[j] > 0 ? t("live.leads", { who: names.screen(j), n: fmt(now.ev[j]) }) : t("live.tooEarly");
        })();
  const status = (s: Status) => t(s === "called" ? "live.stCalled" : s === "close" ? "live.stClose" : s === "open" ? "live.stOpen" : "live.stEarly");
  const short = (j: number) => localParty(night.parties[j]).short;
  const updateText = (u: Update) =>
    u.kind === "call"
      ? t("nb.winsState", { who: names.screen(u.c.winner), state: placeName(u.c) })
      : u.kind === "close"
        ? t("live.upClose", { state: placeName(u.c) })
        : t("live.upIn", { state: placeName(u.c), p: pct(Math.round(reported(u.c, u.at + 1e-6) * 100), 0) });

  const controls = (
    <div className="lv-controls">
      <button type="button" onClick={togglePause} aria-pressed={c.paused}>
        {t(c.paused ? "live.resume" : "live.pause")}
      </button>
      <label>
        <span>{t("live.speed")}</span>
        <select value={c.speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {LIVE_SPEEDS.map((s) => (
            <option key={s} value={s}>
              {s === 1 ? t("live.realtime") : `${num(s, 0)}×`}
            </option>
          ))}
        </select>
      </label>
      <button type="button" onClick={skip} disabled={!nextUpdate}>
        {t("live.skip")}
      </button>
      <button type="button" onClick={() => setLive({ at: 0, since: Date.now() })}>
        {t("live.restart")}
      </button>
      <button type="button" className="lv-close" onClick={close}>
        {t("live.close")}
      </button>
    </div>
  );

  // Escape closes
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", f);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", f);
      document.body.style.overflow = prev;
    };
  }, []);

  if (tty)
    return (
      <div className="lv-root lv-tty" role="dialog" aria-modal="true" aria-label={t("live.title")}>
        <TextPage
          {...{ night, now, minute, done, order, names, short, head, shown, updateText, rows, placeName, status, counted, controls, lastAt }}
        />
      </div>
    );

  return (
    <div className="lv-root" role="dialog" aria-modal="true" aria-label={t("live.title")}>
      <header className="lv-top">
        <div className="lv-brand">
          <span className={`lv-badge${done ? " final" : ""}`}>{done ? t("live.final") : t("live.live")}</span>
          <h2>{t("live.title")}</h2>
        </div>
        <p className="lv-updated" aria-live="off">
          {t("live.updated", { time: clockAt(minute) })}
          {lastAt !== null && <span> · {t("live.lastBatch", { time: clockAt(lastAt, false) })}</span>}
        </p>
        {controls}
      </header>
      <main className="lv-page">
        <section className="lv-head" aria-live="polite">
          <h3>{head}</h3>
          <p>{t("live.counted", { p: pct(now.share * 100, 0) })}</p>
        </section>

        <section className="lv-ev" aria-label={t("live.ev")}>
          <EvBar night={night} now={now} order={order} />
          <p className="lv-towin">{t("live.toWin", { n: fmt(night.majority) })}</p>
        </section>

        <section className="lv-cands">
          <table>
            <thead>
              <tr>
                <th scope="col">{t("live.colCand")}</th>
                <th scope="col" className="n">{t("live.ev")}</th>
                <th scope="col" className="n">{t("live.colVotes")}</th>
                <th scope="col" className="n">%</th>
              </tr>
            </thead>
            <tbody>
              {order.map((j) => (
                <tr key={j}>
                  <th scope="row">
                    <span className="lv-chip" style={{ background: colorOf(night.parties[j], th.dark) }} />
                    <b>{names.screen(j)}</b> <span className="lv-party">{localParty(night.parties[j]).name}</span>
                    {(done || now.won) && night.winner === j && <span className="lv-check"> ✓</span>}
                  </th>
                  <td className="n">{fmt(now.ev[j])}</td>
                  <td className="n">{fmt(now.popular[j])}</td>
                  <td className="n">{counted ? pct((now.popular[j] / counted) * 100, 1) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="lv-mapsec" aria-label={t("live.map")}>
          <LiveMap night={night} now={now} expanded={!!settings.expanded} />
          <ul className="lv-legend">
            <li><span className="sw called" style={{ background: `linear-gradient(90deg, ${colorOf(night.parties[night.pair[0]], th.dark)} 50%, ${colorOf(night.parties[night.pair[1]], th.dark)} 50%)` }} />{t("live.stCalled")}</li>
            <li><span className="sw lead" />{t("live.legendCounting")}</li>
            <li><span className="sw open" />{t("live.stOpen")}</li>
            <li><span className="sw tight" />{t("live.stClose")}</li>
          </ul>
        </section>

        <section className="lv-feed">
          <h3>{t("live.updates")}</h3>
          {shown.length ? (
            <ol>
              {shown.map((u, i) => (
                <li key={`${u.c.id}-${u.kind}-${u.at}`} className={`${u.kind}${i === 0 && minute - u.at < 2 ? " fresh" : ""}`}>
                  <time>{clockAt(u.at, false)}</time> {updateText(u)}
                </li>
              ))}
            </ol>
          ) : (
            <p>{t("live.noUpdates")}</p>
          )}
        </section>

        <section className="lv-states">
          <div className="lv-states-head">
            <h3>{t("live.states")}</h3>
            <div className="lv-filters" role="radiogroup" aria-label={t("live.states")}>
              {(["all", "uncalled", "close"] as Filter[]).map((f) => (
                <button key={f} type="button" role="radio" aria-checked={filter === f} onClick={() => setFilter(f)}>
                  {t(f === "all" ? "live.fAll" : f === "uncalled" ? "live.fUncalled" : "live.fClose")}
                </button>
              ))}
            </div>
            <label className="lv-sort">
              <span>{t("live.sort")}</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                <option value="ev">{t("live.ev")}</option>
                <option value="in">{t("live.colIn")}</option>
                <option value="name">{t("live.colState")}</option>
              </select>
            </label>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("live.search")} aria-label={t("live.search")} />
          </div>
          <table className="lv-table">
            <thead>
              <tr>
                <th scope="col">{t("live.colState")}</th>
                <th scope="col" className="n">{t("live.ev")}</th>
                <th scope="col" className="n">{t("live.colIn")}</th>
                <th scope="col">{t("live.colLead")}</th>
                <th scope="col">{t("live.colStatus")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => {
                const top = x.lead;
                const ranked = x.shares.map((v, j) => [v, j] as const).sort((a, b) => b[0] - a[0]).slice(0, 2);
                return (
                  <tr key={x.c.id} className={`st-${x.status}`}>
                    <th scope="row">{placeName(x.c)}</th>
                    <td className="n">{x.c.ev}</td>
                    <td className="n">
                      <span className="lv-in"><span style={{ width: `${Math.round(x.r * 100)}%` }} /></span>
                      {x.r > 0 ? pct(x.r * 100, 0) : "–"}
                    </td>
                    <td>
                      {x.r > 0 && top >= 0 ? (
                        <span className="lv-lead">
                          <span className="lv-chip" style={{ background: colorOf(night.parties[top], th.dark) }} />
                          {short(top)} +{num(x.margin * 100, 1)}
                          <span className="lv-shares">
                            {" "}({ranked.map(([v, j]) => `${short(j)} ${pct(v * 100, 1)}`).join(", ")})
                          </span>
                        </span>
                      ) : (
                        "–"
                      )}
                    </td>
                    <td>
                      {x.status === "called" && x.c.winner >= 0 ? (
                        <span className="lv-called">
                          <span className="lv-chip" style={{ background: colorOf(night.parties[x.c.winner], th.dark) }} />
                          {short(x.c.winner)} ✓
                        </span>
                      ) : (
                        status(x.status)
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}

function EvBar({ night, now, order }: { night: Night; now: NightNow; order: number[] }) {
  const th = useTheme();
  const total = night.total;
  // called electors from each end: the first party from the left, the second from the right
  const [a, b] = night.pair;
  const mid = order.filter((j) => j !== a && j !== b);
  const seg = (j: number) => (now.ev[j] ? <span key={j} style={{ width: `${(now.ev[j] / total) * 100}%`, background: colorOf(night.parties[j], th.dark) }} title={`${localParty(night.parties[j]).short} ${now.ev[j]}`} /> : null);
  return (
    <div className="lv-bar">
      <div className="lv-bar-fill">
        {seg(a)}
        {mid.map(seg)}
        <span className="lv-bar-gap" />
        {seg(b)}
      </div>
      <span className="lv-bar-mid" style={{ left: `${(night.majority / total) * 100}%` }} aria-hidden="true" />
      <div className="lv-bar-nums">
        <b style={{ color: colorOf(night.parties[a], th.dark) }}>{localParty(night.parties[a]).short} {fmt(now.ev[a])}</b>
        <b style={{ color: colorOf(night.parties[b], th.dark) }}>{fmt(now.ev[b])} {localParty(night.parties[b]).short}</b>
      </div>
    </div>
  );
}

function LiveMap({ night, now, expanded }: { night: Night; now: NightNow; expanded: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const counties = useCounties(night);
  const th = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(800);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setW(Math.max(280, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const h = Math.round(w * 0.6);
  useEffect(() => {
    const el = cv.current;
    const g = el?.getContext("2d");
    if (!el || !g) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    el.width = w * dpr;
    el.height = h * dpr;
    const pal: MapPal = { bg: th.c.panel, grey: th.c.tie, open: th.c.tile, line: th.c.panel, line2: th.c.line, close: th.c.ink };
    drawNation(g, el.width, el.height, night, now, counties, expanded, pal);
  }, [night, now, counties, expanded, w, h, th]);
  return (
    <div ref={box} className="lv-map">
      <canvas ref={cv} style={{ width: w, height: h }} role="img" aria-label={t("live.map")} />
    </div>
  );
}

// ── the Terminal theme: the same page as plain text ───────────────────────────
interface TextProps {
  night: Night;
  now: NightNow;
  minute: number;
  done: boolean;
  order: number[];
  names: { screen: (j: number) => string };
  short: (j: number) => string;
  head: string;
  shown: Update[];
  updateText: (u: Update) => string;
  rows: ContestNow[];
  placeName: (c: Contest) => string;
  status: (s: Status) => string;
  counted: number;
  controls: ReactNode;
  lastAt: number | null;
}
const pad = (s: string, n: number) => (s.length >= n ? s.slice(0, n - 1) + " " : s + " ".repeat(n - s.length));
const lpad = (s: string, n: number) => (s.length >= n ? s : " ".repeat(n - s.length) + s);
function TextPage(p: TextProps) {
  const { night, now } = p;
  const bar = (v: number, of: number, n: number) => "[" + "#".repeat(Math.round((v / of) * n)).padEnd(n, ".") + "]";
  const lines: string[] = [];
  lines.push(`[${p.done ? t("live.final") : t("live.live")}] ${t("live.title")} - ${t("live.updated", { time: clockAt(p.minute) })}`);
  lines.push("=".repeat(72));
  lines.push(p.head);
  lines.push(t("live.counted", { p: pct(now.share * 100, 0) }) + "   " + t("live.toWin", { n: fmt(night.majority) }));
  lines.push("");
  for (const j of p.order) {
    const share = p.counted ? (now.popular[j] / p.counted) * 100 : 0;
    lines.push(`${pad(p.short(j), 7)}${bar(now.ev[j], night.total, 20)} ${lpad(fmt(now.ev[j]), 4)}  ${lpad(fmt(now.popular[j]), 12)}  ${lpad(p.counted ? pct(share, 1) : "-", 6)}  ${p.names.screen(j)}${(p.done || now.won) && night.winner === j ? " *" : ""}`);
  }
  lines.push("");
  lines.push(t("live.updates"));
  lines.push("-".repeat(72));
  if (!p.shown.length) lines.push("  " + t("live.noUpdates"));
  for (const u of p.shown.slice(0, 8)) lines.push(`  ${pad(clockAt(u.at, false), 10)}${p.updateText(u)}`);
  lines.push("");
  // columns as wide as their headings
  const evW = Math.max(4, t("live.ev").length);
  const inW = Math.max(7, t("live.colIn").length);
  lines.push(`${pad(t("live.colState"), 24)}${lpad(t("live.ev"), evW)} ${lpad(t("live.colIn"), inW)}  ${pad(t("live.colLead"), 16)}${t("live.colStatus")}`);
  lines.push("-".repeat(24 + evW + inW + 22 + 12));
  for (const x of p.rows) {
    const lead = x.r > 0 && x.lead >= 0 ? `${p.short(x.lead)} +${num(x.margin * 100, 1)}` : "-";
    const st = x.status === "called" && x.c.winner >= 0 ? `${p.short(x.c.winner)} *` : p.status(x.status);
    lines.push(`${pad(p.placeName(x.c), 24)}${lpad(String(x.c.ev), evW)} ${lpad(x.r > 0 ? pct(x.r * 100, 0) : "-", inW)}  ${pad(lead, 16)}${st}`);
  }
  return (
    <>
      {p.controls}
      <pre className="lv-text">{ascii(lines.join("\n"))}</pre>
    </>
  );
}
