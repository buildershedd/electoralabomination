// Election night's running order: anchor-desk segments with lines written from the simulated count,
// projection cards, and the key race on the lower third. Everything is a function of the minute,
// so the night can be scrubbed and replayed exactly.
import { NIGHT_END, nightAt, reported, rng, type Contest, type Night, type NightNow } from "../engine/night.ts";
import { generalOnly, type Key } from "../i18n/core.ts";
import { en } from "../i18n/en.ts";
import { meters } from "./night/meters.ts";

export type Vars = Record<string, string | number>;
export interface Line {
  who: 0 | 1 | 2;
  key: Key;
  vars: Vars;
}
export interface Desk {
  start: number;
  end: number;
  lines: { at: number; line: Line }[];
}
export interface Card {
  start: number;
  end: number;
  kind: "calls" | "win" | "nomajority";
  t: number;
  ids: string[];
  /** projected the same minute and not on the card (a map of hundreds of places) */
  more?: number;
}
/** a reaction on air: what happened, who reacts, and what they say */
export type MomentKind = "countdown" | "first" | "safe" | "batch" | "mega" | "landslide" | "nail" | "flip24" | "shock" | "third" | "leadflip" | "win" | "nomajority" | "hold" | "close" | "dump" | "rival" | "mile" | "recount" | "miscall" | "retract";
export interface Moment {
  start: number;
  end: number;
  kind: MomentKind;
  ids: string[];
  /** the party it's about (winner of the call, new leader), -1 if none */
  party: number;
  who: 0 | 1 | 2;
  line: Line | null;
  /** what another host says back, straight after it */
  reply?: Line | null;
}
export interface Script {
  desks: Desk[];
  cards: Card[];
  moments: Moment[];
  noMajorityAt: number | null;
}
export interface Namer {
  place: (c: Contest) => string;
  /** a ticket as the anchors say it: the presidential candidate, or "the … ticket" */
  who: (party: number) => string;
  /** the anchor's name */
  anchor: string;
  clock: (t: number) => string;
  pct: (fraction: number) => string;
  pts: (fraction: number) => string;
  list: (names: string[]) => string;
  /** who carried the place in 2024 (party index), -1 if unknown */
  prior?: (c: Contest) => number;
  /** whose broadcast it is (a look in night/looks.ts): each team has its own way of saying things */
  look?: string;
  /** the hosts' names for lines that mention them: {h0} anchor, {h1} wall, {h2} analyst */
  hosts?: Record<string, string>;
}

/** Each team's own lines, `nv.<look>.d.<line>` for the desk and `nv.<look>.r.<reaction>`, used in place
 *  of the shared ones where they exist. Teams with a leaning say a `.down` line when the news is bad for
 *  the side they favour (the right-hand ticket of the two leading). The central broadcaster has a single
 *  announcer, who says everything. */
const LEANS = new Set(["alert", "neon"]);
/** small talk per team: how many pairs, and who answers */
const TEAM_BANTER: Record<string, { n: number; who: 0 | 1 | 2 }> = { board: { n: 2, who: 1 }, alert: { n: 2, who: 2 }, public: { n: 2, who: 2 }, central: { n: 3, who: 0 }, neon: { n: 6, who: 1 } };
const has = (k: string) => (en as Record<string, unknown>)[k] !== undefined;
function voiced(look: string | undefined, key: Key, party: number, fav: number, seen: Map<string, number>): Key {
  if (!look || look === "studio") return key;
  const base = key.replace(/^n([dr])\./, `nv.${look}.$1.`);
  if (base === key) return key;
  // the teams that share the studio's way of talking use their own lines most of the time, not always
  const n = seen.get(base) ?? 0;
  seen.set(base, n + 1);
  if (look !== "central" && look !== "neon" && n % 3 === 2) return key;
  if (party >= 0 && LEANS.has(look) && party !== fav && has(base + ".down")) return (base + ".down") as Key;
  return has(base) ? (base as Key) : key;
}

/** How many ways each line can be said: the plain key, then key.2 … key.N, in every language.
 *  Lines said once a night have a few versions; lines that come back all night have more. */
const ONCE = ["nd.open", "nd.open2", "nd.open2Many", "nd.watch", "nd.paths", "nd.noPath", "nd.win", "nd.winHow", "nd.winVote", "nd.noMajority", "nd.noMajority2", "nd.wrap", "nr.first", "nr.win", "nr.nomajority"];
const OFTEN = ["nd.closeSoon", "nd.closeSoonMore", "nd.closeWatch", "nd.closeSafe", "nd.tally", "nd.lead", "nd.flip", "nd.path", "nd.tight", "nd.waiting", "nd.quiet", "nr.safe", "nr.batch", "nr.mega", "nr.landslide", "nr.nail", "nr.flip24", "nr.shock", "nr.third", "nr.leadflip"];
/** the answers another host has to a moment: how many of each, and how often one comes */
const REPLIES = [["safe", 3], ["batch", 2], ["mega", 3], ["landslide", 2], ["nail", 3], ["flip24", 3], ["shock", 4], ["third", 2], ["leadflip", 3], ["win", 3], ["hold", 3], ["rival", 2], ["dump", 2]] as const;
const ANSWERED = new Map<string, number>(REPLIES.map(([k]) => [k, k === "safe" ? 0.3 : k === "win" || k === "shock" ? 1 : 0.7]));
/** the state announcer talks to nobody, and the streamers have their own way of answering */
export const talks = (look: string | undefined) => look !== "central" && look !== "neon";
export const VARIANTS: Record<string, number> = Object.fromEntries([
  ...ONCE.map((k) => [k, 4]),
  ...OFTEN.map((k) => [k, 7]),
  ["nr.hold", 4], ["nr.close", 3], ["nr.dump", 4], ["nr.rival", 3], ["nr.rivalYes", 2], ["nr.rivalNo", 2], ["nr.mile", 3], ["nr.recount", 2], ["nr.retract", 2],
  ["nd.needs", 3], ["nd.whyq", 2], ["nd.whya", 3], ["nd.mail", 2], ["nd.late", 4],
  ...REPLIES.map(([k, n]) => [`nr.re.${k}`, n]),
]);
/** small talk for the quiet stretches: Marion asks, Theo (or Rosa) answers */
export const BANTER = 26;
const ROSA_ANSWERS = new Set([3, 7, 9, 12, 14, 17, 19, 21, 24, 26]);

const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
function shuffled(n: number, seed: number): number[] {
  const r = rng(seed);
  const a = Array.from({ length: n }, (_, i) => i + 1);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** picks a version of each line for this night: every version once (in a shuffled order) before any repeats */
export function sayer(seed: number) {
  const used = new Map<string, number>();
  const orders = new Map<string, number[]>();
  return (key: Key): Key => {
    let n = VARIANTS[key] ?? 1;
    if (n === 1 && (key as string).startsWith("nv.")) while (has(`${key}.${n + 1}`)) n++;
    if (n <= 1) return key;
    let order = orders.get(key);
    if (!order) orders.set(key, (order = shuffled(n, (seed * 7919 + hash(key)) >>> 0)));
    const k = used.get(key) ?? 0;
    used.set(key, k + 1);
    const v = order[k % n];
    return (v === 1 ? key : ((key as string) + "." + v)) as Key;
  };
}

/** minutes a line stays up (seconds at normal speed) */
export const LINE = 4;
/** poll-closing moments worth a word beforehand */
const CLOSINGS = [60, 90, 120, 150, 180, 240, 300, 360];

/** the most interesting contests at a moment: closed, not projected, big and close */
export function watchList(now: NightNow, n = 6) {
  return now.contests
    .filter((x) => x.c.major && x.status !== "open" && x.status !== "called")
    .sort((a, b) => b.c.ev / (a.r > 0 ? a.margin + 0.02 : 0.3) - a.c.ev / (b.r > 0 ? b.margin + 0.02 : 0.3) || b.c.ev - a.c.ev)
    .slice(0, n);
}

/** the contest on the lower third at minute t */
export function keyRace(now: NightNow, t: number) {
  const recent = now.contests.filter((x) => x.c.major && x.c.callAt !== null && t - x.c.callAt! >= 0 && t - x.c.callAt! < 8 && x.c.ev >= 6).sort((a, b) => b.c.ev - a.c.ev);
  const pool = [...recent.slice(0, 2), ...watchList(now, 4)];
  if (!pool.length) return null;
  return pool[Math.floor(t / 5) % pool.length];
}

export function buildScript(night: Night, name: Namer): Script {
  const majors = night.contests.filter((c) => c.major);
  const [A, B] = leadPair(night);
  type Plan = Desk & { prio: number; fixedEnd?: boolean };
  const plans: Plan[] = [];
  const seg = (start: number, lines: Line[], prio: number, fixedEnd = false): Plan => ({
    start,
    end: start + lines.length * LINE,
    lines: lines.map((line, i) => ({ at: start + i * LINE, line: name.hosts ? { ...line, vars: { ...name.hosts, ...line.vars } } : line })),
    prio,
    fixedEnd,
  });

  // opening: who's running, what to watch
  const tight = majors
    .filter((c) => c.place !== "DC")
    .slice()
    .sort((a, b) => (a.base[A] - a.base[B]) ** 2 / a.ev - (b.base[A] - b.base[B]) ** 2 / b.ev)
    .slice(0, 3);
  // tickets worth naming: a real share of the vote, or electors
  const totalVotes = majors.reduce((a, c) => a + c.turnout, 0) || 1;
  const running = night.parties.map((_, j) => j).filter((j) => night.finalEV[j] > 0 || majors.reduce((a, c) => a + c.base[j] * c.turnout, 0) / totalVotes >= 0.03);
  plans.push(
    seg(1, [
      { who: 0, key: "nd.open", vars: { name: name.anchor } },
      running.length > 2
        ? { who: 0, key: "nd.open2Many", vars: { n: running.length, a: name.who(A), b: name.who(B), m: night.majority } }
        : { who: 0, key: "nd.open2", vars: { a: name.who(A), b: name.who(B), m: night.majority } },
      { who: 1, key: "nd.watch", vars: { list: name.list(tight.map(name.place)) } },
      { who: 2, key: "nd.paths", vars: { m: night.majority } },
    ], 5),
  );

  // just before the polls close
  for (const T of CLOSINGS) {
    const closing = majors.filter((c) => c.close === T).sort((a, b) => b.ev - a.ev);
    if (!closing.length) continue;
    const lines: Line[] = [{ who: 0, key: closing.length > 6 ? "nd.closeSoonMore" : "nd.closeSoon", vars: { time: name.clock(T), list: name.list(closing.slice(0, 6).map(name.place)) } }];
    const close = closing.filter((c) => Math.abs(c.base[A] - c.base[B]) < 0.08).sort((a, b) => b.ev - a.ev)[0];
    if (close) lines.push({ who: 1, key: "nd.closeWatch", vars: { state: name.place(close), ev: close.ev } });
    else if (closing.length >= 3) lines.push({ who: 2, key: "nd.closeSafe", vars: {} });
    plans.push(seg(T - lines.length * LINE, lines, 4, true));
  }

  // where things stand
  for (const [turn, t0] of [138, 206, 266, 326, 392, 436].entries()) {
    const now = nightAt(night, t0);
    const lines: Line[] = [{ who: 0, key: "nd.tally", vars: { time: name.clock(t0), a: name.who(A), x: now.ev[A], b: name.who(B), y: now.ev[B] } }];
    const watch = watchList(now, 4);
    const flip = majors.filter((c) => c.flips.some((f) => f <= t0 && f > t0 - 60) && (c.callAt === null || c.callAt > t0)).sort((a, b) => b.ev - a.ev)[0];
    if (flip) {
      const x = now.contests.find((y) => y.c === flip)!;
      if (x.lead >= 0) lines.push({ who: 1, key: "nd.flip", vars: { state: name.place(flip), who: name.who(x.lead) } });
    } else if (watch[0] && watch[0].r > 0 && watch[0].lead >= 0) {
      lines.push({ who: 1, key: "nd.lead", vars: { state: name.place(watch[0].c), p: name.pct(watch[0].r), who: name.who(watch[0].lead), d: name.pts(watch[0].margin) } });
    }
    if (watch[0] && talks(name.look)) lines.push(...detail(watch, turn, night.seed, name));
    const pathLine = path(night, now, A, name) ?? path(night, now, B, name);
    if (pathLine && !now.won) lines.push(pathLine);
    else if (watch[1] && watch[1].margin < 0.03 && watch[1].r > 0.2) lines.push({ who: 2, key: "nd.tight", vars: { state: name.place(watch[1].c), d: name.pts(watch[1].margin) } });
    if (lines.length < 3 && watch.length) lines.push({ who: 0, key: "nd.waiting", vars: { list: name.list(watch.slice(0, 4).map((x) => name.place(x.c))) } });
    if (lines.length < 2) lines.push({ who: 0, key: "nd.quiet", vars: {} });
    plans.push(seg(t0, lines, 1));
  }

  // projection cards, queued so they never overlap
  const cards: Card[] = [];
  const shownDistricts = night.contests.filter((c) => !c.major).length <= 10;
  const byMinute = new Map<number, Contest[]>();
  for (const c of night.contests) {
    if (c.callAt === null || (!c.major && !shownDistricts)) continue;
    const list = byMinute.get(c.callAt) ?? [];
    list.push(c);
    byMinute.set(c.callAt, list);
  }
  let free = 0;
  // the winner's minute too, when the call that clinched it is one not shown (a district, say)
  const minutes = new Set(byMinute.keys());
  if (night.winAt !== null) minutes.add(night.winAt);
  // a map of hundreds of places (the EU, the world) has far more projections than minutes: each card
  // has its minute's biggest places, the rest only fill in on the map, and a card that would come late
  // is left out unless it has one of the big ones
  const crowd = majors.length > 70;
  const big = crowd ? new Set(majors.slice().sort((a, b) => b.ev - a.ev || b.turnout - a.turnout).slice(0, 24)) : null;
  for (const t of [...minutes].sort((a, b) => a - b)) {
    const list = (byMinute.get(t) ?? []).sort((a, b) => b.ev - a.ev || (crowd ? b.turnout - a.turnout : 0));
    for (let i = 0; i < (crowd ? Math.min(1, list.length) : list.length); i += 12) {
      const part = list.slice(i, i + 12);
      const start = Math.max(t, free);
      if (big && start - t > (part.some((c) => big.has(c)) ? 12 : 3)) continue;
      const end = start + (part.length === 1 ? 3 : 4 + Math.floor(part.length / 4));
      cards.push({ start, end, kind: "calls", t, ids: part.map((c) => c.id), ...(crowd && list.length > 12 ? { more: list.length - 12 } : {}) });
      free = end;
    }
    if (night.winAt === t) {
      const start = Math.max(t, free);
      cards.push({ start, end: start + 6, kind: "win", t, ids: night.winBy ? [night.winBy] : [] });
      free = start + 6;
    }
  }
  // no one can reach a majority any more
  let noMajorityAt: number | null = null;
  if (night.winner < 0) {
    for (let t = 60; t <= NIGHT_END; t++) {
      const now = nightAt(night, t);
      const open = now.contests.filter((x) => x.status !== "called").reduce((a, x) => a + x.c.ev, 0);
      const standing = night.contests.some((c) => c.wrong && t >= c.wrong.at && t < c.wrong.off);
      if (!standing && now.ev.every((v) => v + open < night.majority)) {
        noMajorityAt = t;
        break;
      }
    }
    if (noMajorityAt !== null) {
      const start = Math.max(noMajorityAt, free);
      cards.push({ start, end: start + 6, kind: "nomajority", t: noMajorityAt, ids: [] });
    }
  }
  cards.sort((a, b) => a.start - b.start);

  // the result, and good night
  if (night.winAt !== null) {
    const winCard = cards.find((c) => c.kind === "win")!;
    const now = nightAt(night, night.winAt);
    const by = night.contests.find((c) => c.id === night.winBy);
    const share = now.counted ? now.popular[night.winner] / now.counted : 0;
    plans.push(
      seg(winCard.end, [
        { who: 0, key: "nd.win", vars: { who: name.who(night.winner) } },
        ...(by ? [{ who: 2 as const, key: "nd.winHow" as Key, vars: { state: name.place(by), who: name.who(night.winner), x: now.ev[night.winner] } }] : []),
        { who: 1, key: "nd.winVote", vars: { who: name.who(night.winner), p: name.pct(share) } },
      ], 6),
    );
  } else if (noMajorityAt !== null) {
    const card = cards.find((c) => c.kind === "nomajority")!;
    const now = nightAt(night, NIGHT_END);
    plans.push(
      seg(card.end, [
        { who: 0, key: "nd.noMajority", vars: { m: night.majority } },
        { who: 2, key: "nd.noMajority2", vars: { a: name.who(A), x: now.ev[A], b: name.who(B), y: now.ev[B] } },
      ], 6),
    );
  }
  // past midnight
  if (talks(name.look)) plans.push(seg(364, [{ who: 0, key: "nd.late", vars: {} }], 1));
  plans.push(seg(NIGHT_END - 2 * LINE, [{ who: 0, key: "nd.wrap", vars: {} }], 2, true));

  // the stream's hosts react out loud as the crashout and excitement meters climb (night/meters.ts)
  if (name.look === "neon") {
    const flip = (c: Contest) => {
      const p = name.prior?.(c) ?? -1;
      return p >= 0 && p !== c.winner;
    };
    const WHO: Record<number, 0 | 1 | 2> = { 1: 1, 2: 2, 3: 0, 4: 0 };
    for (const x of meters(night, flip).tiers) plans.push(seg(x.at, [{ who: WHO[x.level], key: `nv.neon.${x.side}.${x.level}` as Key, vars: {} }], 3 + (x.level >= 3 ? 2 : 0)));
  }

  // keep the important segments; slide or drop the rest so none overlap
  plans.sort((a, b) => b.prio - a.prio || a.start - b.start);
  const kept: Plan[] = [];
  for (const p of plans) {
    let s = p;
    for (let tries = 0; tries < 6; tries++) {
      const hit = kept.find((k) => s.start < k.end && k.start < s.end);
      if (!hit) break;
      if (p.fixedEnd) {
        s = { ...s, start: NaN };
        break;
      }
      const shift = hit.end + 1 - s.start;
      s = { ...s, start: s.start + shift, end: s.end + shift, lines: s.lines.map((l) => ({ ...l, at: l.at + shift })) };
    }
    if (Number.isNaN(s.start) || s.end > NIGHT_END || s.start - p.start > 30) continue;
    kept.push(s);
  }
  // (a scoreboard read later than planned gives the time and the votes as they are then)
  for (const p of kept)
    for (const l of p.lines)
      if (l.line.key === "nd.tally") {
        const now = nightAt(night, l.at);
        l.line.vars = { ...l.line.vars, time: name.clock(l.at), x: now.ev[A], y: now.ev[B] };
      }
  // small talk in the long quiet stretches
  kept.sort((a, b) => a.start - b.start);
  const team = name.look ? TEAM_BANTER[name.look] : undefined;
  const pairs = shuffled(team ? team.n : BANTER, (night.seed * 104729 + 17) >>> 0);
  const banter: Plan[] = [];
  const cardAt = (t: number) => cards.some((c) => t < c.end + 1 && c.start < t + 2 * LINE + 1);
  for (let i = 0, from = 12; i <= kept.length && banter.length < pairs.length; i++) {
    const until = i < kept.length ? kept[i].start : NIGHT_END - 3 * LINE;
    let t = from + 4;
    while (t + 2 * LINE + 4 <= until && banter.length < pairs.length) {
      if (!cardAt(t)) {
        const q = pairs[banter.length];
        banter.push(seg(t, team ? [
          { who: 0, key: `nv.${name.look}.bq.${q}` as Key, vars: {} },
          { who: team.who, key: `nv.${name.look}.ba.${q}` as Key, vars: {} },
        ] : [
          { who: 0, key: `nd.bq.${q}` as Key, vars: {} },
          { who: ROSA_ANSWERS.has(q) ? 2 : 1, key: `nd.ba.${q}` as Key, vars: {} },
        ], 0));
        t += 2 * LINE + 22;
      } else t += 2;
    }
    if (i < kept.length) from = Math.max(from, kept[i].end);
  }
  let desks = [...kept, ...banter].sort((a, b) => a.start - b.start).map(({ start, end, lines }) => ({ start, end, lines }));
  const ms = moments(night, cards, name, A, B, desks);
  if (talks(name.look)) answers(ms, desks, night.seed);
  // a primary's night says nothing about electors or the White House
  if (night.primary) {
    desks = desks.map((d) => ({ ...d, lines: d.lines.filter((l) => !generalOnly(l.line.key)) })).filter((d) => d.lines.length);
    for (const m of ms) {
      if (m.line && generalOnly(m.line.key)) m.line = null;
      if (m.reply && generalOnly(m.reply.key)) m.reply = undefined;
    }
  }
  // a different way of saying each line, in the order they go on air
  const say = sayer(night.seed);
  const fav = B;
  const partyOf = (l: Line) => (l.key === "nd.win" ? night.winner : typeof l.vars.who === "string" && l.vars.who ? (l.vars.who === name.who(fav) ? fav : A) : -1);
  const all = [...desks.flatMap((d) => d.lines.map((l) => ({ at: l.at, line: l.line, party: partyOf(l.line), ids: [] as string[] }))), ...ms.filter((m) => m.line).map((m) => ({ at: m.start, line: m.line!, party: m.party, ids: m.ids })), ...ms.filter((m) => m.reply).map((m) => ({ at: m.start + LINE, line: m.reply!, party: -1, ids: [] as string[] }))];
  const seen = new Map<string, number>();
  for (const x of all.sort((a, b) => a.at - b.at)) {
    // the stream never lets North Carolina go by without a word for Ray Coper
    const nc = name.look === "neon" && x.party === fav && x.ids.includes("NC") && (x.line.key as string).startsWith("nr.");
    x.line.key = nc ? ("nv.neon.r.raycoper" as Key) : say(voiced(name.look, x.line.key, x.party, fav, seen));
    if (name.hosts) x.line.vars = { ...name.hosts, ...x.line.vars };
    if (name.look === "central") x.line.who = 0;
  }
  if (name.look === "central") for (const m of ms) m.who = 0;
  return { desks, cards, moments: ms, noMajorityAt };
}

/** how a projection lands: the reaction it gets */
export function reactionFor(night: Night, c: Contest, A: number, B: number, prior: number): MomentKind {
  const m = c.final.slice().sort((x, y) => y - x);
  const margin = m[0] - (m[1] ?? 0);
  const baseWinner = c.base.indexOf(Math.max(...c.base));
  if (c.winner !== A && c.winner !== B && c.winner >= 0) return "third";
  if (baseWinner !== c.winner) return "shock";
  if (margin < 0.012) return "nail";
  if (prior >= 0 && prior !== c.winner) return "flip24";
  if (c.ev >= 25) return "mega";
  if (margin > 0.36) return "landslide";
  return "safe";
}
const RANK: MomentKind[] = ["third", "shock", "nail", "flip24", "mega", "landslide", "safe"];

function moments(night: Night, cards: Card[], name: Namer, A: number, B: number, desks: Desk[]): Moment[] {
  const out: Moment[] = [];
  const byId = new Map(night.contests.map((c) => [c.id, c]));
  const majors = night.contests.filter((c) => c.major);
  // countdowns to the big poll closings
  for (const T of CLOSINGS) {
    const n = majors.filter((c) => c.close === T).length;
    if (n >= 2 && T >= 3) out.push({ start: T - 3, end: T + 1, kind: "countdown", ids: majors.filter((c) => c.close === T).map((c) => c.id), party: -1, who: 0, line: null });
  }
  // the first votes
  let first = NIGHT_END;
  for (const c of majors) for (let t = Math.max(0, c.close); t < first; t++) if (nightAt({ ...night, contests: [c] }, t).contests[0].r > 0) {
    first = Math.min(first, t);
    break;
  }
  if (first < NIGHT_END) out.push({ start: first, end: first + 3, kind: "first", ids: [], party: -1, who: 1, line: { who: 1, key: "nr.first", vars: {} } });
  // projections
  for (const card of cards) {
    if (card.kind === "win") {
      out.push({ start: card.start, end: card.end + 3, kind: "win", ids: card.ids, party: night.winner, who: 1, line: { who: 1, key: "nr.win", vars: { who: name.who(night.winner) } } });
      continue;
    }
    if (card.kind === "nomajority") {
      out.push({ start: card.start, end: card.end + 3, kind: "nomajority", ids: [], party: -1, who: 1, line: { who: 1, key: "nr.nomajority", vars: { m: night.majority } } });
      continue;
    }
    // (in a real count, a place where nobody voted has no margin to talk about)
    const cs = card.ids.map((id) => byId.get(id)!).filter((c) => c && (!c.track || c.turnout > 0));
    const kinds = cs.map((c) => reactionFor(night, c, A, B, name.prior?.(c) ?? -1));
    const top = kinds.reduce((best, k) => (RANK.indexOf(k) < RANK.indexOf(best) ? k : best), "safe" as MomentKind);
    const star = cs[kinds.indexOf(top)] ?? cs[0];
    if (!star) continue;
    const m = star.final.slice().sort((x, y) => y - x);
    const vars = { state: name.place(star), who: name.who(star.winner), ev: star.ev, d: name.pts(m[0] - (m[1] ?? 0)), n: cs.length + (card.more ?? 0) };
    const kind: MomentKind = top === "safe" && cs.length >= 4 ? "batch" : top;
    const who: 0 | 1 | 2 = kind === "landslide" || kind === "flip24" ? 2 : kind === "batch" || kind === "third" ? 0 : 1;
    const quiet = kind === "safe" && star.ev < 10;
    out.push({ start: card.start, end: card.end + 1, kind, ids: [star.id, ...card.ids.filter((id) => id !== star.id)], party: star.winner, who, line: quiet ? null : { who, key: `nr.${kind}` as Key, vars } });
  }
  // lead changes in the bigger states, at most one an hour each
  const flips = majors
    .filter((c) => c.ev >= 6)
    .flatMap((c) => c.flips.filter((f, i, all) => (c.callAt === null || f < c.callAt) && (i === 0 || f - all[i - 1] >= 60)).map((f) => ({ c, f })))
    .sort((a, b) => b.c.ev - a.c.ev)
    .slice(0, 8);
  for (const { c, f } of flips) {
    if (out.some((m) => f < m.end && m.start < f + 3 && m.kind !== "countdown")) continue;
    const lead = nightAt({ ...night, contests: [c] }, f).contests[0].lead;
    out.push({ start: f, end: f + 3, kind: "leadflip", ids: [c.id], party: lead, who: 1, line: { who: 1, key: "nr.leadflip", vars: { state: name.place(c), who: lead >= 0 ? name.who(lead) : "" } } });
  }
  if (talks(name.look)) happenings(night, cards, name, out, desks);
  return out.sort((a, b) => a.start - b.start);
}

/** What the rest of a real night is made of: calls held back, big batches, another network's early call, milestones, recounts.
 *  Each looks for a gap near its minute and is left out when there isn't one. */
function happenings(night: Night, cards: Card[], name: Namer, out: Moment[], desks: Desk[]) {
  const majors = night.contests.filter((c) => c.major);
  const r = rng((night.seed * 6007 + 29) >>> 0);
  const at = (c: Contest, t: number) => nightAt({ ...night, contests: [c] }, t).contests[0];
  const free = (t: number, within: number): number | null => {
    for (let s = Math.max(0, t); s <= t + within && s < NIGHT_END - 12; s++)
      if (!out.some((m) => s < m.end + 1 && m.start < s + LINE + 1) && !cards.some((k) => s < k.end + 1 && k.start < s + LINE + 1) && !desks.some((d) => s < d.end && d.start < s + LINE)) return s;
    return null;
  };
  const put = (kind: MomentKind, start: number | null, c: Contest | null, who: 0 | 1 | 2, key: string, party: number, vars: Vars) => {
    if (start !== null) out.push({ start, end: start + LINE, kind, ids: c ? [c.id] : [], party, who, line: { who, key: key as Key, vars } });
    return start !== null;
  };
  const margin = (c: Contest) => {
    const m = c.final.slice().sort((x, y) => y - x);
    return m[0] - (m[1] ?? 0);
  };
  const facts = (c: Contest, t: number) => {
    const x = at(c, t);
    return { x, vars: { state: name.place(c), who: x.lead >= 0 ? name.who(x.lead) : "", p: name.pct(x.r), d: name.pts(x.margin), ev: c.ev } };
  };
  // our own mistake, at the minutes the count has it: the call, then taking it back
  for (const c of majors) {
    if (!c.wrong) continue;
    const vars = { state: name.place(c), who: name.who(c.wrong.winner) };
    put("miscall", c.wrong.at, c, 0, "nr.miscall", c.wrong.winner, vars);
    put("retract", c.wrong.off, c, 0, "nr.retract", -1, vars);
  }
  // another network calls a state first; most of the time it's right. Ours comes later, and says so
  let rivals = 0;
  for (const c of majors.filter((k) => k.ev >= 6 && k.callAt !== null && k.callAt - k.callAfter >= 35 && k.callAt < NIGHT_END - 20).sort((x, y) => margin(x) - margin(y) || y.ev - x.ev)) {
    if (rivals >= 2) break;
    if (r() < 0.45) continue;
    const start = free(Math.round(c.callAt! - 10 - r() * Math.min(45, c.callAt! - c.callAfter - 22)), 6);
    if (start === null || start >= c.callAt! - 4) continue;
    const { x, vars } = facts(c, start);
    if (x.status === "called" || x.lead < 0 || x.margin < 0.008 || x.r < 0.25) continue;
    put("rival", start, c, 2, "nr.rival", x.lead, vars);
    rivals++;
    const ours = out.find((m) => m.line && m.kind !== "rival" && m.kind !== "leadflip" && m.ids[0] === c.id && m.start >= c.callAt!);
    if (ours) {
      ours.who = 0;
      ours.line = { who: 0, key: (x.lead === c.winner ? "nr.rivalYes" : "nr.rivalNo") as Key, vars: { state: name.place(c), who: name.who(c.winner) } };
    }
  }
  // polls closed and no projection: the biggest state in doubt of each closing
  for (const T of CLOSINGS) {
    const c = majors.filter((k) => k.callAfter === T && k.ev >= 6 && (k.callAt === null || k.callAt > T + 20)).sort((x, y) => y.ev - x.ev)[0];
    const start = c && free(T + 1, 18);
    if (c && start !== null && at(c, start!).status !== "called") put("hold", start, c, 1, "nr.hold", -1, { state: name.place(c), ev: c.ev });
  }
  // the states still in doubt: big batches, and from too early to too close
  const doubt = majors.filter((c) => c.ev >= 6 && margin(c) < 0.07).sort((x, y) => y.ev - x.ev);
  let last = -99;
  let close = 0;
  const batches = doubt.flatMap((c) => {
    const list: { c: Contest; t: number }[] = [];
    for (let t = Math.max(1, c.close + 2); t < (c.callAt ?? NIGHT_END) - 6; t++) if (reported(c, t) - reported(c, t - 1) >= 0.055 && reported(c, t) < 0.96) list.push({ c, t });
    return list;
  }).sort((x, y) => x.t - y.t);
  for (const { c, t } of batches) {
    if (t - last < 26) continue;
    const start = free(t, 6);
    if (start === null || start >= (c.callAt ?? NIGHT_END) - 3) continue;
    const { x, vars } = facts(c, start);
    if (x.status === "called" || x.lead < 0 || x.margin < 0.001) continue;
    put("dump", start, c, 1, "nr.dump", x.lead, vars);
    last = start;
  }
  for (const c of doubt) {
    if (close >= 3) break;
    for (let t = c.close + 20; t < (c.callAt ?? NIGHT_END) - 8; t++) {
      const x = at(c, t);
      if (x.r < 0.7 || x.margin > 0.015) continue;
      const start = free(t, 10);
      if (start !== null && start < (c.callAt ?? NIGHT_END) - 4) {
        const f = facts(c, start);
        if (f.x.status !== "called" && f.x.margin <= 0.02 && put("close", start, c, 1, "nr.close", -1, f.vars)) close++;
      }
      break;
    }
  }
  // round numbers on the way to the majority
  for (const j of night.pair)
    for (let x = 100; x < night.majority - 20 && x <= 300; x += 100) {
      let t = 0;
      while (t <= NIGHT_END && nightAt(night, t).ev[j] < x) t++;
      const now = t <= NIGHT_END ? nightAt(night, t).ev[j] : 0;
      const start = free(t + 1, 14);
      if (now >= x && now < night.majority - 8 && now < x + 60 && start !== null && nightAt(night, start).ev[j] >= x) put("mile", start, null, 0, "nr.mile", j, { who: name.who(j), x, m: night.majority });
    }
  // half a point or less at the end
  const recount = majors.filter((c) => margin(c) < 0.005 && c.ev >= 3).sort((x, y) => y.ev - x.ev)[0];
  if (recount) put("recount", free((recount.callAt ?? NIGHT_END - 40) + 6, 40), recount, 2, "nr.recount", recount.winner, { state: name.place(recount), d: name.pts(margin(recount)) });
}

/** Another host answers a moment, when the minutes after it are quiet. */
function answers(ms: Moment[], desks: Desk[], seed: number) {
  const r = rng((seed * 3571 + 11) >>> 0);
  for (const m of ms) {
    const often = ANSWERED.get(m.kind);
    if (!m.line || often === undefined || r() > often) continue;
    const [from, to] = [m.start + LINE, m.start + 2 * LINE];
    if (to > NIGHT_END || ms.some((k) => k !== m && k.start < to && k.end > from && k.start >= m.start) || desks.some((d) => d.lines.some((l) => l.at >= from && l.at < to))) continue;
    const who = ((m.who + (m.who === 1 && r() < 0.5 ? 2 : 1)) % 3) as 0 | 1 | 2;
    // (a line that names the data desk isn't the data desk's to say)
    m.reply = { who: who === 1 && ["nail", "win", "dump"].includes(m.kind) ? 0 : who, key: `nr.re.${m.kind}` as Key, vars: {} };
  }
}
/** what another host says back at minute t */
export function replyAt(script: Script, t: number): { at: number; line: Line } | null {
  for (const m of script.moments) if (m.reply && t >= m.start + LINE && t < m.start + 2 * LINE) return { at: m.start + LINE, line: m.reply };
  return null;
}

/** One closer look at the race to watch: what the other side needs, why there's no call, or what's still out. */
function detail(watch: NightNow["contests"], turn: number, seed: number, name: Namer): Line[] {
  const x = watch.find((w) => w.r > 0.3 && w.r < 0.97 && w.lead >= 0);
  if (!x) return [];
  const order = x.shares.map((v, j) => ({ v, j })).sort((a, b) => b.v - a.v);
  const state = name.place(x.c);
  // the share of what's left (between the two) that would close the gap
  const gap = (order[0].v - order[1].v) * x.r;
  const rest = (1 - x.r) * (order[0].v + order[1].v);
  const need = rest > 0 ? (rest + gap) / (2 * rest) : 1;
  const out: Record<number, () => Line[]> = {
    0: () => (need > 0.515 && need < 0.85 ? [{ who: 1, key: "nd.needs", vars: { state, who: name.who(order[1].j), p: name.pct(need) } }] : []),
    1: (): Line[] => [
      { who: 0, key: "nd.whyq", vars: { state, who: name.who(x.lead) } },
      { who: 1, key: "nd.whya", vars: { state, p: name.pct(1 - x.r) } },
    ],
    // (late mail leans left in the states that count it last)
    2: () => (x.c.shiftKind === 1 && x.r > 0.45 ? [{ who: 2, key: "nd.mail", vars: { state, who: name.who(x.c.left) } }] : []),
  };
  for (let k = 0; k < 3; k++) {
    const got = out[(turn + seed + k) % 3]();
    if (got.length) return got;
  }
  return [];
}

/** the reaction on screen at minute t (the newest one wins) */
export function momentAt(script: Script, t: number): Moment | null {
  let hit: Moment | null = null;
  for (const m of script.moments) if (t >= m.start && t < m.end && (!hit || m.start >= hit.start)) hit = m;
  return hit;
}

/** the two tickets the night is about: the scenario's leaders in electoral votes, then votes */
export function leadPair(night: Night): [number, number] {
  const score = night.parties.map((_, j) => night.contests.reduce((a, c) => a + c.base[j] * c.turnout, 0));
  const ev = night.parties.map((_, j) => night.contests.reduce((a, c) => a + (c.base.indexOf(Math.max(...c.base)) === j ? c.ev : 0), 0));
  const order = night.parties.map((_, j) => j).sort((a, b) => ev[b] - ev[a] || score[b] - score[a]);
  let [a, b] = [order[0], order[1] ?? order[0]];
  if (night.parties[a].pos[0] > night.parties[b].pos[0]) [a, b] = [b, a];
  return [a, b];
}

/** a ticket's path to a majority through the states where it leads, if it has one worth naming */
function path(night: Night, now: NightNow, j: number, name: Namer): Line | null {
  const have = now.ev[j];
  if (have >= night.majority) return null;
  const leading = now.contests.filter((x) => x.c.major && x.status !== "called" && x.status !== "open" && x.lead === j).sort((a, b) => b.c.ev - a.c.ev);
  const open = now.contests.filter((x) => x.status !== "called").reduce((a, x) => a + x.c.ev, 0);
  if (have + open < night.majority) return { who: 2, key: "nd.noPath", vars: { who: name.who(j), m: night.majority } };
  let sum = have;
  const need: string[] = [];
  for (const x of leading) {
    if (sum >= night.majority) break;
    sum += x.c.ev;
    need.push(name.place(x.c));
  }
  if (sum < night.majority || !need.length || need.length > 4) return null;
  return { who: 2, key: "nd.path", vars: { who: name.who(j), list: name.list(need) } };
}

/** the desk segment, card and caption on screen at minute t */
export function onAir(script: Script, t: number) {
  const desk = script.desks.find((d) => t >= d.start && t < d.end) ?? null;
  const card = script.cards.find((c) => t >= c.start && t < c.end) ?? null;
  const line = desk ? ([...desk.lines].reverse().find((l) => t >= l.at) ?? null) : null;
  return { desk, card, line };
}

/** the moments worth jumping to: segments, cards, the result */
export function events(script: Script): number[] {
  const set = new Set<number>([0]);
  for (const d of script.desks) for (const l of d.lines) set.add(l.at);
  for (const c of script.cards) set.add(c.start);
  for (const m of script.moments) set.add(m.start);
  set.add(NIGHT_END);
  return [...set].filter((t) => t >= 0 && t <= NIGHT_END).sort((a, b) => a - b);
}
