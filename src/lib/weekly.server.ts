// Weekly Elections' server side: the only code that sees votes. Everything it sends is built by hand from
// named fields, so a count can't slip out with a row.
import { createHmac, timingSafeEqual } from "node:crypto";
import { ABROAD, clockAt, ELECTORS, makePoll, placeFor, POLL_EVERY, TERRITORIES, FIRST_WEEK, type Clock, type Poll } from "../engine/weekly.ts";
import { placeDelegates, primaryRace, stakes, PRIMARY_PLACES } from "../engine/weeklyPrimary.ts";
import { PRIMARY_COLORS } from "../data/primaries.ts";
import { WEEKLY_PARTIES } from "../data/weeklyParties.ts";
import { countNight, countPrimary, frameAt, CLOSING_MINUTE, type Frame } from "../engine/weeklyCount.ts";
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

/** a party's primary votes by place and candidate */
async function primaryVotes(e: Env, week: string, party: string, rows: Row[]): Promise<Record<string, number[]>> {
  const race = `primary:${party}`;
  const sums = await e.sql<{ place: string; choice: string; n: number }>`select place, choice, n from weekly_tallies where week = ${week} and race = ${race}`;
  const index = new Map(rows.map((r, i) => [choiceKey(e, week, race, r.id), i]));
  const out: Record<string, number[]> = {};
  for (const s of sums) {
    const i = index.get(s.choice);
    if (i !== undefined) (out[s.place] ??= rows.map(() => 0))[i] += Number(s.n);
  }
  return out;
}

/** The general election's tickets: as registered in the first week, after that each party's nominee and
 *  running mate (worked out from the primary's votes, so only asked once it has closed). */
async function tickets(e: Env, week: string): Promise<Row[]> {
  const rows = await candidates(e, week);
  if (week === FIRST_WEEK) return rows;
  const out: Row[] = [];
  for (const party of [...new Set(rows.map((r) => r.party))]) {
    const field = rows.filter((r) => r.party === party);
    const race = primaryRace(party, await primaryVotes(e, week, party, field), field.length, mac(e.secret, `nominate|${week}|${party}`));
    const top = field[race.nominee];
    const mate = field[race.mate];
    if (top) out.push({ ...top, mate_name: mate?.name ?? null, mate_home: mate?.home ?? null, mate_pic: mate?.pic ?? null });
  }
  return out;
}
/** a running mate's picture is their own candidacy's */
const mateOwner = (rows: Row[], r: Row) => rows.find((x) => x.name === r.mate_name && x.pic === r.mate_pic)?.id;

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
  /** how many have voted in the election that is open or being counted (null when there is none).
   *  Only ever the total, never for whom. */
  submitted: number | null;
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
  const races: [string, Row[]][] =
    clock.phase === "general" ? [["general", rows]] : clock.phase === "primaries" ? [...new Set(rows.map((r) => r.party))].map((p) => [`primary:${p}`, rows.filter((r) => r.party === p)]) : [];
  return (await Promise.all(races.map(([race, field]) => racePolls(e, clock, race, field)))).flat();
}
async function racePolls(e: Env, clock: Clock, race: string, rows: Row[]): Promise<Poll[]> {
  if (rows.length < 2) return [];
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

const publicCandidate = (week: string, all: Row[] = []) => (r: Row): PublicCandidate => ({
  id: r.id, party: r.party, partyName: r.party_name, partyShort: r.party_short, color: r.color, name: r.name, pronoun: r.pronoun, home: r.home, bio: r.bio, policies: r.policies,
  pic: picUrl(week, r.id, "pic", r.pic), symbol: r.symbol,
  mate: r.mate_name ? { name: r.mate_name, home: r.mate_home ?? "", pic: mateOwner(all, r) ? picUrl(week, mateOwner(all, r)!, "pic", r.mate_pic) : picUrl(week, r.id, "mate", r.mate_pic) } : null,
});

/** one race being counted: the general election, or one party's primary */
export interface RaceCount {
  /** the party's id and name ("" for the general) */
  party: string;
  partyName: string;
  candidates: PublicCandidate[];
  frame: Frame;
}
export interface PublicCount {
  week: string;
  primary: boolean;
  /** the night is over */
  done: boolean;
  races: RaceCount[];
}
/** The count as far as it has got: the primaries' on their night; the general's on its own and until the
 *  next voting opens. Nothing at all while a vote is open. */
export async function publicCount(e: Env): Promise<PublicCount | null> {
  const clock = clockAt(e.now);
  const sinceClose = () => Math.min(NIGHT_END, CLOSING_MINUTE + Math.floor((e.now - clock.since) / 60_000));
  if (clock.phase === "primaryNight") return primaryCount(e, clock.week, sinceClose());
  let week = clock.week;
  let t = NIGHT_END;
  if (clock.phase === "generalNight") t = sinceClose();
  else if (clock.phase === "announce" || clock.phase === "primaries") week = new Date(Date.parse(week) - 7 * 86_400_000).toISOString().slice(0, 10);
  else return null;
  if (week < FIRST_WEEK) return null;
  const rows = await tickets(e, week);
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
  const all = await candidates(e, week);
  return { week, primary: false, done: t >= NIGHT_END, races: [{ party: "", partyName: "", candidates: rows.map(publicCandidate(week, all)), frame: frameAt(full, t) }] };
}

async function primaryCount(e: Env, week: string, t: number): Promise<PublicCount | null> {
  const rows = await candidates(e, week);
  const races: RaceCount[] = [];
  for (const party of [...new Set(rows.map((r) => r.party))]) {
    const field = rows.filter((r) => r.party === party);
    const votes = await primaryVotes(e, week, party, field);
    // a race with one runner, or no votes, has nothing to count
    if (field.length < 2 || !Object.keys(votes).length) continue;
    const race = primaryRace(party, votes, field.length, mac(e.secret, `nominate|${week}|${party}`));
    const full = countPrimary(votes, field.length, mac(e.secret, `count|${week}|${party}`), PRIMARY_PLACES, (p) => stakes(party, p).seats, (p) => placeDelegates(party, votes[p], p, field.length, race.leader), race.nominee);
    races.push({
      party, partyName: field[0].party_name,
      // (one party's colour would tell none of them apart)
      candidates: field.map(publicCandidate(week, rows)).map((c, i) => ({ ...c, color: PRIMARY_COLORS[i % PRIMARY_COLORS.length] })),
      frame: frameAt(full, t),
    });
  }
  return races.length ? { week, primary: true, done: t >= NIGHT_END, races } : null;
}

async function submitted(e: Env, clock: Clock): Promise<number | null> {
  const race = clock.phase === "general" || clock.phase === "generalNight" ? "general" : clock.phase === "primaries" || clock.phase === "primaryNight" ? "primary" : null;
  if (!race) return null;
  const rows = await e.sql<{ n: number }>`select count(*)::int as n from weekly_voters where week = ${clock.week} and race = ${race}`;
  return Number(rows[0]?.n ?? 0);
}

export async function publicState(e: Env): Promise<PublicState> {
  const clock = clockAt(e.now);
  const all = await candidates(e, clock.week);
  // the field until the primaries close; the tickets from then
  const rows = clock.phase === "general" || clock.phase === "generalNight" ? await tickets(e, clock.week) : all;
  const live = new Set(rows.map((r) => r.id));
  return {
    ...clock,
    now: e.now,
    candidates: rows.map(publicCandidate(clock.week, all)),
    submitted: await submitted(e, clock),
    // (a removed candidate goes from the old polls too)
    polls: (await polls(e, clock, rows)).map((p) => ({ ...p, shares: Object.fromEntries(Object.entries(p.shares).filter(([id]) => live.has(id))) })),
  };
}

/** several candidates' pictures as data: addresses, for the apps that can't fetch a picture themselves.
 *  `file` reads one of the site's own (the first tickets'). */
export async function faces(e: Env, week: string, ids: string[], file: (path: string) => Promise<string | null>): Promise<Record<string, string>> {
  const wanted = new Set(ids.slice(0, 30));
  const rows = await e.sql<{ id: string; pic: string | null }>`select id, pic from weekly_candidates where week = ${week} and not removed`;
  const out: Record<string, string> = {};
  await Promise.all(
    rows.filter((r) => r.pic && wanted.has(r.id)).map(async (r) => {
      const value = r.pic!.startsWith("data:") ? r.pic! : await file(r.pic!);
      if (value) out[r.id] = value;
    }),
  );
  return out;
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

export async function me(e: Env, headers: Headers, device: unknown): Promise<Where & { voted: boolean; registered: boolean }> {
  const clock = clockAt(e.now);
  const who = deviceKey(e, device);
  const race = raceOf(clock.phase);
  const rows = who && race ? await e.sql`select 1 from weekly_voters where week = ${clock.week} and race = ${race} and device = ${who}` : [];
  const own = who ? await e.sql`select 1 from weekly_candidates where week = ${clock.week} and owner = ${who}` : [];
  return { ...whereOf(headers), voted: rows.length > 0, registered: own.length > 0 };
}

export type VoteError = "closed" | "bad" | "state" | "district" | "voted" | "address";
export async function vote(e: Env, headers: Headers, body: { device?: unknown; choice?: unknown; state?: unknown; district?: unknown }): Promise<{ ok: true } | { ok: false; error: VoteError }> {
  const clock = clockAt(e.now);
  const race = raceOf(clock.phase);
  if (!race) return { ok: false, error: "closed" };
  const who = deviceKey(e, body.device);
  const rows = race === "general" ? await tickets(e, clock.week) : await candidates(e, clock.week);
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

/** announcements from one address in a week, and the most a week takes in all */
const CAMPAIGNS_PER_IP = 3;
const CAMPAIGNS = 200;
const PICTURE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
/** text as typed, without control characters, cut to length (new lines only where they're wanted) */
const clean = (v: unknown, most: number, lines = false) =>
  typeof v === "string" ? v.replace(lines ? /[^\P{Cc}\n]|\p{Cf}/gu : /[\p{Cc}\p{Cf}]/gu, "").trim().slice(0, most) : "";

export type RegisterError = "closed" | "bad" | "name" | "picture" | "taken" | "address";
export async function register(e: Env, headers: Headers, body: Record<string, unknown>): Promise<{ ok: true; id: string } | { ok: false; error: RegisterError }> {
  const clock = clockAt(e.now);
  if (clock.phase !== "announce") return { ok: false, error: "closed" };
  const who = deviceKey(e, body.device);
  const party = typeof body.party === "string" ? WEEKLY_PARTIES.get(body.party) : undefined;
  const home = typeof body.home === "string" && body.home in ELECTORS ? body.home : null;
  const pronoun = body.pronoun === "his" || body.pronoun === "her" ? body.pronoun : "their";
  if (!who || !party || !home) return { ok: false, error: "bad" };
  const name = clean(body.name, 40);
  if (name.length < 2) return { ok: false, error: "name" };
  const pic = typeof body.pic === "string" && body.pic.length <= 200_000 && PICTURE.test(body.pic) ? body.pic : null;
  // (the native apps can't choose a file: a campaign may come without a picture, and shows an initial)
  if (body.pic && !pic) return { ok: false, error: "picture" };
  const had = await e.sql`select 1 from weekly_candidates where week = ${clock.week} and owner = ${who}`;
  if (had.length) return { ok: false, error: "taken" };
  const many = await e.sql<{ n: number }>`select count(*)::int as n from weekly_candidates where week = ${clock.week}`;
  if (Number(many[0].n) >= CAMPAIGNS || !(await allow(e, clock.week, "campaign", headers, CAMPAIGNS_PER_IP))) return { ok: false, error: "address" };
  const id = mac(e.secret, `candidate|${clock.week}|${who}`).slice(0, 16);
  const rows = await e.sql`insert into weekly_candidates (week, id, party, party_name, party_short, color, name, pronoun, home, bio, policies, pic, owner)
    values (${clock.week}, ${id}, ${party.id}, ${party.name}, ${party.short}, ${party.color}, ${name}, ${pronoun}, ${home}, ${clean(body.bio, 600, true)}, ${clean(body.policies, 2000, true)}, ${pic}, ${who})
    on conflict do nothing returning 1`;
  return rows.length ? { ok: true, id } : { ok: false, error: "taken" };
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
