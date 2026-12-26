// Real-time election night: the normal page, but with the results coming in. The same night as the
// broadcast (same seed and polling miss) is counted at the speed of the clock, a minute of night per
// real minute unless sped up, and the whole page (headline, map, state pages, tallies) shows the count
// so far: called places in full colour, places still counting in their leader's lighter shade, places
// whose polls are still open blank. The clock is kept against real time in this browser, so the count
// goes on while the page is closed, as a live results site would.
import { useEffect, useState, useSyncExternalStore } from "react";
import { buildNight, nightAt, NIGHT_END, reported, sharesAt, type Contest, type Night, type NightNow } from "../../engine/night.ts";
import type { EntityResult, RunResult, Settings } from "../../engine/types.ts";
import { withTickets } from "../../engine/tickets.ts";
import { sim } from "../context.ts";
import { fmt, isLatin, lang, num, pct, romanInt, romanNumerals, shownName, t } from "../../i18n/core.ts";

/** how many minutes of night pass per real minute */
export const LIVE_SPEEDS = [1, 2, 5, 10, 30, 60, 120];

// ── the clock, kept in this browser against real time ──────────────────────────
interface LiveClock {
  /** real-time mode is on */
  on: boolean;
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
let lc: LiveClock = { on: false, speed: 1, at: 0, since: 0, paused: false, key: "" };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export function loadLive() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    lc = {
      on: !!s.on,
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
    localStorage.setItem(KEY, JSON.stringify(lc));
  } catch {
    /* storage unavailable */
  }
  emit();
}
/** the night's minute right now, by the real clock */
export const liveMinute = (c: LiveClock = lc, now = Date.now()) => (c.since <= 0 ? 0 : c.paused ? c.at : Math.min(NIGHT_END, c.at + ((now - c.since) / 60000) * c.speed));
export const useLive = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => lc,
    () => lc,
  );
export const liveOn = () => lc.on;
/** switch real-time mode on (carrying on where the clock was, if it was counting this night) */
export const startLive = () => setLive({ on: true });
export const stopLive = () => setLive({ on: false });
export const setLiveSpeed = (s: number) => setLive({ speed: s, at: liveMinute(), since: Date.now() });
export const toggleLivePause = () => (lc.paused ? setLive({ paused: false, since: Date.now() }) : setLive({ paused: true, at: liveMinute() }));
export const restartLive = () => setLive({ at: 0, since: Date.now() });
/** move the clock to a minute of the night (keeping the speed and whether it's paused) */
export const jumpLive = (m: number) => setLive({ at: Math.max(0, Math.min(NIGHT_END, m)), since: Date.now() });
/** this clock counts the night with this key; a different night starts again from 6 PM */
export function claimLive(key: string) {
  if (lc.key !== key || lc.since <= 0) setLive({ key, at: 0, since: Date.now(), paused: false });
}

/** the night real-time mode counts: the broadcast's night for these results */
export function liveNight(run: RunResult, settings: Settings, seed: number, miss: number): Night {
  return buildNight({ run, settings: withTickets(settings), entities: sim.nightEntities(settings), homeOf: (id) => sim.homeOf(id), seed, miss });
}

// ── what's new: polls closing, batches of votes, calls ─────────────────────────
export interface Update {
  at: number;
  c: Contest;
  kind: "close" | "batch" | "call";
}
const updateCache = new WeakMap<Night, Update[]>();
export function updatesOf(night: Night): Update[] {
  const hit = updateCache.get(night);
  if (hit) return hit;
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
  out.sort((a, b) => a.at - b.at);
  updateCache.set(night, out);
  return out;
}
/** the next moment something happens after minute m (the end of the night after the last update) */
export function nextUpdateAt(night: Night, m: number): number | null {
  const u = updatesOf(night).find((x) => x.at > m + 1e-6);
  return u ? u.at : m < NIGHT_END ? NIGHT_END : null;
}
export const skipLive = (night: Night) => {
  const at = nextUpdateAt(night, liveMinute());
  if (at !== null) jumpLive(Math.min(NIGHT_END, at + 1 / 120));
};

/** The count at the current minute, re-made only when something on the page would change (a batch
 *  arrives or a place is called), not every second. */
export function useLiveNow(night: Night | null): NightNow | null {
  const c = useLive();
  const [now, setNow] = useState<NightNow | null>(null);
  useEffect(() => {
    if (!night || !c.on) {
      setNow(null);
      return;
    }
    let sig = "";
    const step = () => {
      const n = nightAt(night, liveMinute());
      const s = n.contests.map((x) => `${Math.round(x.r * 1000)}${x.status[0]}`).join("") + (n.won ? "w" : "") + (n.t >= NIGHT_END ? "e" : "");
      if (s !== sig) {
        sig = s;
        setNow(n);
      }
    };
    step();
    if (c.paused) return;
    const id = setInterval(step, c.speed >= 30 ? 250 : 1000);
    return () => clearInterval(id);
  }, [night, c.on, c.paused, c.speed, c.at, c.since]);
  return now;
}

/** The page's results at this point in the count: electors only where a place has been called, vote
 *  shares as counted so far, places still voting with no result. */
export function liveRun(run: RunResult, now: NightNow): RunResult {
  const P = run.parties.length;
  const byPlace = new Map<string, NightNow["contests"]>();
  for (const x of now.contests) (byPlace.get(x.c.place) ?? byPlace.set(x.c.place, []).get(x.c.place)!).push(x);
  const entities: EntityResult[] = run.entities.map((e) => {
    const list = byPlace.get(e.id);
    if (!list) return e;
    const whole = list.find((x) => x.c.district === null) ?? list[0];
    const seats = new Array<number>(P).fill(0);
    let called = 0;
    for (const x of list) {
      if (x.status !== "called") continue;
      called++;
      x.c.alloc.forEach((v, j) => (seats[j] += v));
    }
    const counting = whole.r > 0;
    const shares = counting ? whole.shares.map((v) => v * 100) : new Array<number>(P).fill(0);
    // most electors so far; with none called yet, whoever leads the count (drawn in a light shade)
    let pl = -1;
    seats.forEach((v, j) => (v > 0 && (pl < 0 || v > seats[pl]) ? (pl = j) : 0));
    if (pl < 0 && counting) pl = whole.lead;
    const districts = e.districts
      ? e.districts.map((d, i) => {
          const x = list.find((y) => y.c.district === i);
          if (!x || x.r <= 0) return { ...d, shares: d.shares.map(() => 0), winner: -1, margin: 0 };
          return { ...d, shares: sharesAt(x.c, x.r), winner: x.status === "called" ? x.c.winner : -1, margin: x.margin };
        })
      : null;
    const state: EntityResult["live"] = called === list.length ? "called" : counting || called ? "counting" : "open";
    return { ...e, race: undefined, seats, shares, districts, plurality: pl, tiedParties: [], live: state, liveIn: whole.r };
  });
  const counted = now.popular.reduce((a, b) => a + b, 0);
  return {
    ...run,
    entities,
    totals: now.ev.slice(),
    votes: counted ? now.popular.map((v) => (v / counted) * 100) : run.votes.map(() => 0),
  };
}

/** clock text with seconds, from the night's minute (6:00 PM at minute 0) */
export function liveClock(m: number, seconds = true): string {
  const total = Math.floor(m * 60);
  const h24 = (18 + Math.floor(total / 3600)) % 24;
  const mi = Math.floor(total / 60) % 60;
  const se = total % 60;
  if (isLatin()) {
    const two = (n: number) => String(n).padStart(2, "0");
    return `${fmt(((h24 + 11) % 12) + 1)}:${romanNumerals() ? romanInt(mi) : two(mi) + (seconds ? `:${two(se)}` : "")} ${h24 >= 12 ? "P.M." : "A.M."}`;
  }
  return new Intl.DateTimeFormat(lang().locale, { hour: "numeric", minute: "2-digit", second: seconds ? "2-digit" : undefined, timeZone: "UTC" }).format(new Date(Date.UTC(2000, 0, 1, h24, mi, se)));
}

const candName = (night: Night, settings: Settings, j: number) => shownName(settings.tickets[night.parties[j]?.id]?.pres.name.trim() ?? "") || t("tk.unnamed", { party: night.parties[j]?.name ?? "" });

/** the headline while the count goes on */
export function liveHeadline(night: Night, now: NightNow, settings: Settings): { title: string; sub: string } {
  const sub = `${t("live.counted", { p: pct(now.share * 100, 0) })} · ${t("live.toWin", { n: fmt(night.majority) })}`;
  if (now.won || now.t >= NIGHT_END) return { title: night.winner >= 0 ? t("nb.presWin", { who: candName(night, settings, night.winner) }) : t("nb.noMajority", { m: night.majority }), sub };
  const first = updatesOf(night).find((u) => u.kind === "close");
  if (first && now.t < first.at) return { title: t("live.firstClose", { time: liveClock(first.at, false) }), sub };
  let j = 0;
  now.ev.forEach((v, k) => (v > now.ev[j] ? (j = k) : 0));
  const tie = now.ev.filter((v) => v === now.ev[j]).length > 1;
  if (!now.ev[j] || tie) return { title: t("live.tooEarly"), sub };
  return { title: t("live.leads", { who: candName(night, settings, j), n: fmt(now.ev[j]) }), sub };
}

/** what one update says */
export function updateText(u: Update, night: Night, settings: Settings, placeName: (c: Contest) => string): string {
  if (u.kind === "call") return t("nb.winsState", { who: candName(night, settings, u.c.winner), state: placeName(u.c) });
  if (u.kind === "close") return t("live.upClose", { state: placeName(u.c) });
  return t("live.upIn", { state: placeName(u.c), p: pct(Math.round(reported(u.c, u.at + 1e-6) * 100), 0) });
}

/** a batch at high speed would be a new line every moment; calls and closings still get read, up to 30× */
export function liveLineSpoken(kind: Update["kind"], speed: number): boolean {
  if (kind === "batch") return speed <= 2;
  return speed <= 30;
}

/** the speed as shown in the picker */
export const speedText = (s: number) => (s === 1 ? t("live.realtime") : `${num(s, 0)}×`);
