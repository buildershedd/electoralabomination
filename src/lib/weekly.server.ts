// Weekly Elections' server side: the only code that sees votes. Everything it sends is built by hand from
// named fields, so a count can't slip out with a row.
import { createHmac, timingSafeEqual } from "node:crypto";
import { ABROAD, clockAt, ELECTORS, makePoll, placeFor, POLL_EVERY, TERRITORIES, FIRST_WEEK, type Clock, type Poll } from "../engine/weekly.ts";
import { countNight, frameAt, CLOSING_MINUTE, type Frame } from "../engine/weeklyCount.ts";
import { NIGHT_END } from "../engine/night.ts";
import { FIRST_TICKETS } from "../data/weeklyFirst.ts";
import type { Sql } from "./db.ts";

/** votes allowed from one address in one election */
export const PER_IP = 3;

export interface Env {
  sql: Sql;
  secret: string;
  admin: string | null;
  now: number;
}

const mac = (secret: string, text: string) => createHmac("sha256", secret).update(text).digest("base64url").slice(0, 32);
const choiceKey = (e: Env, week: string, race: string, id: string) => mac(e.secret, `choice|${week}|${race}|${id}`);

/** IPv6 is counted by its network (the first four groups): one home has a great many addresses */
export function ipKey(ip: string): string {
  const s = ip.trim().toLowerCase();
  if (!s.includes(":") || s.includes(".")) return s;
  const [head, tail = ""] = s.split("::");
  const a = head ? head.split(":") : [];
  const b = tail ? tail.split(":") : [];
  const all = s.includes("::") ? [...a, ...Array<string>(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b] : a;
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":");
}

export interface Where {
  /** the state the address is in, null if it can't be told */
  state: string | null;
  abroad: boolean;
}
/** from the headers Vercel adds (a player can't set them) */
export function whereOf(headers: Headers): Where {
  const country = headers.get("x-vercel-ip-country")?.toUpperCase() ?? null;
  const region = headers.get("x-vercel-ip-country-region")?.toUpperCase() ?? "";
  if (country === null) return { state: null, abroad: false };
  if (country !== "US" || TERRITORIES.includes(region)) return { state: null, abroad: true };
  return { state: region in ELECTORS ? region : null, abroad: false };
}
export const ipOf = (headers: Headers) => headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0] ?? "local";

interface Row {
  id: string;
  party: string;
  party_name: string;
  party_short: string;
  color: string;
  name: string;
  pronoun: string;
  home: string;
  bio: string;
  policies: string;
  pic: string | null;
  mate_name: string | null;
  mate_home: string | null;
  mate_pic: string | null;
  symbol: string | null;
}

async function seedFirst(sql: Sql): Promise<void> {
  for (const c of FIRST_TICKETS) {
    await sql`insert into weekly_candidates (week, id, party, party_name, party_short, color, name, pronoun, home, pic, mate_name, mate_home, mate_pic, symbol)
      values (${FIRST_WEEK}, ${c.id}, ${c.party}, ${c.partyName}, ${c.partyShort}, ${c.color}, ${c.name}, ${c.pronoun}, ${c.home}, ${c.pic}, ${c.mate.name}, ${c.mate.home}, ${c.mate.pic}, ${c.symbol})
      on conflict (week, id) do nothing`;
  }
}

async function candidates(e: Env, week: string): Promise<Row[]> {
  const read = () => e.sql<Row>`select id, party, party_name, party_short, color, name, pronoun, home, bio, policies, pic, mate_name, mate_home, mate_pic, symbol
    from weekly_candidates where week = ${week} and not removed order by created_at, id`;
  let rows = await read();
  if (!rows.length && week === FIRST_WEEK) {
    await seedFirst(e.sql);
    rows = await read();
  }
  return rows;
}

/** a picture's address: a file of the site's as it is, an uploaded one through the picture route */
const picUrl = (week: string, id: string, field: "pic" | "mate", value: string | null) =>
  !value ? null : value.startsWith("/") ? value : `/api/weekly/pic?week=${week}&id=${encodeURIComponent(id)}&who=${field}`;

export interface PublicCandidate {
  id: string;
  party: string;
  partyName: string;
  partyShort: string;
  color: string;
  name: string;
  pronoun: string;
  home: string;
  bio: string;
  policies: string;
  pic: string | null;
  symbol: string | null;
  mate: { name: string; home: string; pic: string | null } | null;
}
export interface PublicState extends Clock {
  now: number;
  candidates: PublicCandidate[];
  polls: Poll[];
}

/** this race's votes by candidate, for a poll; never sent as it is */
async function votesByCandidate(e: Env, week: string, race: string, rows: Row[]): Promise<Record<string, number>> {
  const sums = await e.sql<{ choice: string; n: number }>`select choice, sum(n)::int as n from weekly_tallies where week = ${week} and race = ${race} group by choice`;
  const by = new Map(sums.map((r) => [r.choice, Number(r.n)]));
  return Object.fromEntries(rows.map((r) => [r.id, by.get(choiceKey(e, week, race, r.id)) ?? 0]));
}

/** The polls published so far. Each six hours' one is made the first time it is asked for, then kept, so
 *  asking again can't average its error away. */
async function polls(e: Env, clock: Clock, rows: Row[]): Promise<Poll[]> {
  if (clock.phase !== "general" || !rows.length) return [];
  const race = "general";
  const slot = Math.floor((e.now - clock.since) / POLL_EVERY);
  const have = await e.sql<{ slot: number; body: string }>`select slot, body from weekly_polls where week = ${clock.week} and race = ${race} order by slot desc`;
  if (slot >= 1 && !have.some((p) => Number(p.slot) === slot)) {
    const at = clock.since + slot * POLL_EVERY;
    const poll = makePoll(await votesByCandidate(e, clock.week, race, rows), mac(e.secret, `poll|${clock.week}|${race}|${slot}`), at);
    if (poll) {
      await e.sql`insert into weekly_polls (week, race, slot, body) values (${clock.week}, ${race}, ${slot}, ${JSON.stringify(poll)}) on conflict do nothing`;
      const kept = await e.sql<{ slot: number; body: string }>`select slot, body from weekly_polls where week = ${clock.week} and race = ${race} and slot = ${slot}`;
      have.unshift(...kept);
    }
  }
  return have.map((p) => JSON.parse(p.body) as Poll);
}

const publicCandidate = (week: string) => (r: Row): PublicCandidate => ({
  id: r.id, party: r.party, partyName: r.party_name, partyShort: r.party_short, color: r.color, name: r.name, pronoun: r.pronoun, home: r.home, bio: r.bio, policies: r.policies,
  pic: picUrl(week, r.id, "pic", r.pic), symbol: r.symbol,
  mate: r.mate_name ? { name: r.mate_name, home: r.mate_home ?? "", pic: picUrl(week, r.id, "mate", r.mate_pic) } : null,
});

export interface PublicCount {
  week: string;
  /** the night is over */
  done: boolean;
  candidates: PublicCandidate[];
  frame: Frame;
}
/** The general election's count as far as it has got: nothing at all while the voting is open, the running
 *  night after it closes, and the last night's result until the next voting opens. */
export async function publicCount(e: Env): Promise<PublicCount | null> {
  const clock = clockAt(e.now);
  let week = clock.week;
  let t = NIGHT_END;
  if (clock.phase === "generalNight") t = Math.min(NIGHT_END, CLOSING_MINUTE + Math.floor((e.now - clock.since) / 60_000));
  else if (clock.phase === "announce" || clock.phase === "primaries" || clock.phase === "primaryNight") week = new Date(Date.parse(week) - 7 * 86_400_000).toISOString().slice(0, 10);
  else return null;
  if (week < FIRST_WEEK) return null;
  const rows = await candidates(e, week);
  if (!rows.length) return null;
  const sums = await e.sql<{ place: string; choice: string; n: number }>`select place, choice, n from weekly_tallies where week = ${week} and race = 'general'`;
  const index = new Map(rows.map((r, i) => [choiceKey(e, week, "general", r.id), i]));
  const tallies: Record<string, number[]> = {};
  for (const s of sums) {
    const i = index.get(s.choice);
    if (i !== undefined) (tallies[s.place] ??= rows.map(() => 0))[i] += Number(s.n);
  }
  // (with no votes at all there is no election to count)
  if (!Object.keys(tallies).length) return null;
  const full = countNight(tallies, rows.length, mac(e.secret, `count|${week}`));
  return { week, done: t >= NIGHT_END, candidates: rows.map(publicCandidate(week)), frame: frameAt(full, t) };
}

export async function publicState(e: Env): Promise<PublicState> {
  const clock = clockAt(e.now);
  const rows = await candidates(e, clock.week);
  const live = new Set(rows.map((r) => r.id));
  return {
    ...clock,
    now: e.now,
    candidates: rows.map(publicCandidate(clock.week)),
    // (a removed candidate goes from the old polls too)
    polls: (await polls(e, clock, rows)).map((p) => ({ ...p, shares: Object.fromEntries(Object.entries(p.shares).filter(([id]) => live.has(id))) })),
  };
}

export async function picture(e: Env, week: string, id: string, who: string): Promise<{ type: string; bytes: Buffer } | null> {
  const rows = await e.sql<{ pic: string | null; mate_pic: string | null }>`select pic, mate_pic from weekly_candidates where week = ${week} and id = ${id} and not removed`;
  const value = who === "mate" ? rows[0]?.mate_pic : rows[0]?.pic;
  const m = value && /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(value);
  return m ? { type: m[1], bytes: Buffer.from(m[2], "base64") } : null;
}

const deviceKey = (e: Env, device: unknown): string | null => (typeof device === "string" && /^[A-Za-z0-9-]{16,64}$/.test(device) ? mac(e.secret, `device|${device}`) : null);
/** which election a phase takes votes in */
const raceOf = (phase: Clock["phase"]) => (phase === "general" ? "general" : phase === "primaries" ? "primary" : null);

export async function me(e: Env, headers: Headers, device: unknown): Promise<Where & { voted: boolean }> {
  const clock = clockAt(e.now);
  const who = deviceKey(e, device);
  const race = raceOf(clock.phase);
  const rows = who && race ? await e.sql`select 1 from weekly_voters where week = ${clock.week} and race = ${race} and device = ${who}` : [];
  return { ...whereOf(headers), voted: rows.length > 0 };
}

export type VoteError = "closed" | "bad" | "state" | "district" | "voted" | "address";
export async function vote(e: Env, headers: Headers, body: { device?: unknown; choice?: unknown; state?: unknown; district?: unknown }): Promise<{ ok: true } | { ok: false; error: VoteError }> {
  const clock = clockAt(e.now);
  const race = raceOf(clock.phase);
  if (!race) return { ok: false, error: "closed" };
  const who = deviceKey(e, body.device);
  const rows = await candidates(e, clock.week);
  const pick = rows.find((r) => r.id === body.choice);
  if (!who || !pick) return { ok: false, error: "bad" };
  const general = race === "general";
  const at = whereOf(headers);
  // The state is the address's. Someone abroad picks one for the general; so does anyone it can't be told of.
  let state = at.state;
  if (!state) state = at.abroad && !general ? ABROAD : typeof body.state === "string" && body.state in ELECTORS ? body.state : null;
  if (!state) return { ok: false, error: "state" };
  const place = placeFor(state, typeof body.district === "number" ? body.district : null, general);
  if (!place) return { ok: false, error: "district" };
  const tally = general ? "general" : `primary:${pick.party}`;
  const ip = addressKey(e, clock.week, headers);
  // one statement, so two votes at once can't both slip under a limit
  const done = await e.sql<{ voted: number; addressed: number }>`
    with addr as (
      insert into weekly_ips (week, race, ip, n)
      select ${clock.week}, ${race}, ${ip}, 1 where not exists (select 1 from weekly_voters where week = ${clock.week} and race = ${race} and device = ${who})
      on conflict (week, race, ip) do update set n = weekly_ips.n + 1 where weekly_ips.n < ${PER_IP}
      returning 1
    ), voter as (
      insert into weekly_voters (week, race, device)
      select ${clock.week}, ${race}, ${who} where exists (select 1 from addr)
      on conflict do nothing
      returning 1
    ), counted as (
      insert into weekly_tallies (week, race, place, choice, n)
      select ${clock.week}, ${tally}, ${place}, ${choiceKey(e, clock.week, tally, pick.id)}, 1 where exists (select 1 from voter)
      on conflict (week, race, place, choice) do update set n = weekly_tallies.n + 1
      returning 1
    )
    select (select count(*) from voter)::int as voted, (select count(*) from addr)::int as addressed`;
  if (Number(done[0]?.voted)) return { ok: true };
  const already = await e.sql`select 1 from weekly_voters where week = ${clock.week} and race = ${race} and device = ${who}`;
  return { ok: false, error: already.length ? "voted" : "address" };
}

/** reports from one address in a week, and wrong passwords */
const REPORTS_PER_IP = 20;
const GUESSES_PER_IP = 10;
const addressKey = (e: Env, week: string, headers: Headers) => mac(e.secret, `ip|${week}|${ipKey(ipOf(headers))}`);
/** counts one more of something against this address; false once it has had its share */
async function allow(e: Env, week: string, what: string, headers: Headers, most: number): Promise<boolean> {
  const rows = await e.sql`insert into weekly_ips (week, race, ip, n) values (${week}, ${what}, ${addressKey(e, week, headers)}, 1)
    on conflict (week, race, ip) do update set n = weekly_ips.n + 1 where weekly_ips.n < ${most} returning 1`;
  return rows.length > 0;
}

export async function report(e: Env, headers: Headers, device: unknown, id: unknown): Promise<boolean> {
  const who = deviceKey(e, device);
  const { week } = clockAt(e.now);
  if (!who || typeof id !== "string") return false;
  const found = await e.sql`select 1 from weekly_candidates where week = ${week} and id = ${id}`;
  if (!found.length || !(await allow(e, week, "report", headers, REPORTS_PER_IP))) return false;
  await e.sql`insert into weekly_reports (week, id, device) values (${week}, ${id}, ${who}) on conflict do nothing`;
  return true;
}

const samePassword = (a: string, b: string) => {
  const x = Buffer.from(mac("cmp", a));
  const y = Buffer.from(mac("cmp", b));
  return timingSafeEqual(x, y);
};
/** the owner's page: this week's candidates with their reports; removing and restoring one. Never a vote. */
export async function admin(e: Env, headers: Headers, body: { password?: unknown; action?: unknown; id?: unknown }) {
  const { week } = clockAt(e.now);
  if (!e.admin || typeof body.password !== "string") return null;
  // too many wrong guesses from an address and it isn't listened to until next week
  const spent = await e.sql<{ n: number }>`select n from weekly_ips where week = ${week} and race = 'guess' and ip = ${addressKey(e, week, headers)}`;
  if (Number(spent[0]?.n ?? 0) >= GUESSES_PER_IP) return null;
  if (!samePassword(body.password, e.admin)) {
    await allow(e, week, "guess", headers, GUESSES_PER_IP);
    return null;
  }
  await candidates(e, week);
  if (typeof body.id === "string" && (body.action === "remove" || body.action === "restore"))
    await e.sql`update weekly_candidates set removed = ${body.action === "remove"} where week = ${week} and id = ${body.id}`;
  const rows = await e.sql<{ id: string; name: string; party_name: string; removed: boolean; reports: number }>`
    select c.id, c.name, c.party_name, c.removed, (select count(*) from weekly_reports r where r.week = c.week and r.id = c.id)::int as reports
    from weekly_candidates c where c.week = ${week} order by c.created_at, c.id`;
  return rows.map((r) => ({ id: r.id, name: r.name, party: r.party_name, removed: !!r.removed, reports: Number(r.reports) }));
}

/** the addresses of past elections aren't kept */
export async function forget(e: Env): Promise<void> {
  const { week } = clockAt(e.now);
  await e.sql`delete from weekly_ips where week < ${week}`;
}
