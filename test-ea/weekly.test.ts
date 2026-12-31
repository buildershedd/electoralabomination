// Weekly Elections: the calendar, who may vote, and that nothing sent to players holds a count.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { clockAt, ELECTORS, makePoll, placeFor } from "../src/engine/weekly.ts";
import { admin, ipKey, me, PER_IP, publicState, vote, type Env } from "../src/lib/weekly.server.ts";
import type { Sql } from "../src/lib/db.ts";

const at = (iso: string) => Date.parse(iso);
/** Friday 1 January 2027, 9 AM Central */
const FRIDAY = at("2027-01-01T15:00:00Z");

async function db(now = FRIDAY): Promise<Env> {
  const pg = new PGlite();
  await pg.exec(readFileSync(new URL("../migrations/0002_weekly.sql", import.meta.url), "utf8"));
  const sql = (async (s: TemplateStringsArray, ...v: unknown[]) => (await pg.query(s.reduce((a, b, i) => `${a}$${i}${b}`), v)).rows) as unknown as Sql;
  return { sql, secret: "test", admin: "pw", now };
}
const from = (state: string | null, ip = "1.2.3.4", country = "US") => new Headers({ "x-vercel-ip-country": country, "x-vercel-ip-country-region": state ?? "", "x-real-ip": ip });
const dev = (n: number) => `device-${String(n).padStart(12, "0")}`;

test("the week's phases, in US Central, over a clock change too", () => {
  assert.equal(clockAt(at("2026-12-31T12:00:00Z")).phase, "soon");
  assert.equal(clockAt(at("2027-01-01T06:59:00Z")).phase, "soon");
  assert.equal(clockAt(at("2027-01-01T07:00:00Z")).phase, "general");
  assert.equal(clockAt(FRIDAY).until, at("2027-01-03T00:00:00Z"));
  assert.equal(clockAt(at("2027-01-03T00:00:00Z")).phase, "generalNight");
  assert.equal(clockAt(at("2027-01-03T06:59:00Z")).week, "2026-12-27");
  const next = clockAt(at("2027-01-03T07:00:00Z"));
  assert.deepEqual([next.week, next.phase], ["2027-01-03", "announce"]);
  assert.equal(clockAt(at("2027-01-05T06:00:00Z")).phase, "primaries");
  assert.equal(clockAt(at("2027-01-08T00:00:00Z")).phase, "primaryNight");
  assert.equal(clockAt(at("2027-01-08T07:00:00Z")).phase, "general");
  // summer time: 6 PM Central is 23:00 UTC
  assert.equal(clockAt(at("2027-07-10T22:59:00Z")).phase, "general");
  assert.equal(clockAt(at("2027-07-10T23:00:00Z")).phase, "generalNight");
});

test("538 electors, and Maine and Nebraska vote by district", () => {
  assert.equal(Object.values(ELECTORS).reduce((a, b) => a + b, 0), 538);
  assert.equal(placeFor("ME", null, true), null);
  assert.equal(placeFor("ME", 2, true), "ME-2");
  assert.equal(placeFor("ME", 3, true), null);
  assert.equal(placeFor("TX", null, true), "TX");
  assert.equal(placeFor("abroad", null, true), null);
  assert.equal(placeFor("abroad", null, false), "abroad");
});

test("one vote a device, and three an address", async () => {
  const e = await db();
  const cast = (n: number, h = from("TX")) => vote(e, h, { device: dev(n), choice: "first-d" });
  await publicState(e);
  assert.deepEqual(await cast(1), { ok: true });
  assert.deepEqual(await cast(1), { ok: false, error: "voted" });
  assert.deepEqual(await cast(1, from("TX", "9.9.9.9")), { ok: false, error: "voted" });
  for (let n = 2; n <= PER_IP; n++) assert.deepEqual(await cast(n), { ok: true });
  assert.deepEqual(await cast(10), { ok: false, error: "address" });
  assert.deepEqual(await cast(10, from("TX", "5.5.5.5")), { ok: true });
  assert.equal((await me(e, from("TX"), dev(1))).voted, true);
  assert.equal((await me(e, from("TX"), dev(99))).voted, false);
  const counted = await e.sql<{ n: number }>`select sum(n)::int as n from weekly_tallies`;
  assert.equal(counted[0].n, PER_IP + 1);
});

test("many at once still keep to the address limit", async () => {
  const e = await db();
  await publicState(e);
  const all = await Promise.all(Array.from({ length: 12 }, (_, n) => vote(e, from("CA"), { device: dev(n), choice: "first-r" })));
  assert.equal(all.filter((r) => r.ok).length, PER_IP);
});

test("the address decides the state", async () => {
  const e = await db();
  await publicState(e);
  const places = async () => (await e.sql<{ place: string }>`select place from weekly_tallies order by place`).map((r) => r.place);
  // a US voter can't pick another state
  await vote(e, from("TX", "1.0.0.1"), { device: dev(1), choice: "first-d", state: "CA" });
  assert.deepEqual(await places(), ["TX"]);
  // abroad must pick one; so must an address with no state
  assert.deepEqual(await vote(e, from(null, "1.0.0.2", "FR"), { device: dev(2), choice: "first-d" }), { ok: false, error: "state" });
  assert.deepEqual(await vote(e, from(null, "1.0.0.2", "FR"), { device: dev(2), choice: "first-d", state: "VT" }), { ok: true });
  assert.deepEqual(await vote(e, from("NE", "1.0.0.3"), { device: dev(3), choice: "first-d" }), { ok: false, error: "district" });
  assert.deepEqual(await vote(e, from("NE", "1.0.0.3"), { device: dev(3), choice: "first-d", district: 2 }), { ok: true });
  assert.deepEqual(await places(), ["NE-2", "TX", "VT"]);
});

test("voting is shut outside its days", async () => {
  const e = await db(at("2027-01-03T00:00:00Z"));
  assert.deepEqual(await vote(e, from("TX"), { device: dev(1), choice: "first-d" }), { ok: false, error: "closed" });
});

test("nothing public holds a count or says who a vote was for", async () => {
  const e = await db();
  await publicState(e);
  for (let n = 0; n < 40; n++) await vote(e, from("OH", `2.0.0.${n}`), { device: dev(n), choice: n % 4 ? "first-l" : "first-d" });
  const later = { ...e, now: e.now + 7 * 3_600_000 };
  const state = await publicState(later);
  assert.equal(state.polls.length, 1);
  assert.deepEqual(Object.keys(state).sort(), ["candidates", "now", "phase", "polls", "since", "until", "week"]);
  assert.doesNotMatch(JSON.stringify(state), /tall|"votes"|"n":/i);
  // a poll stays as it was published
  await vote(later, from("OH", "3.0.0.1"), { device: dev(100), choice: "first-r" });
  assert.deepEqual((await publicState(later)).polls, state.polls);
  const rows = await e.sql<Record<string, unknown>>`select * from weekly_tallies`;
  assert.doesNotMatch(JSON.stringify(rows), /first-/);
  // the owner's page lists candidates, not votes
  const list = await admin(later, from("TX"), { password: "pw", action: "remove", id: "first-wpk" });
  assert.equal(list?.find((c) => c.id === "first-wpk")?.removed, true);
  assert.equal((await publicState(later)).candidates.length, 4);
  assert.equal(await admin(later, from("TX"), { password: "wrong" }), null);
  // after ten wrong guesses even the right one is refused from there
  for (let n = 0; n < 10; n++) await admin(later, from("TX", "6.6.6.6"), { password: `no${n}` });
  assert.equal(await admin(later, from("TX", "6.6.6.6"), { password: "pw" }), null);
});

test("polls need ten votes and are off by some", () => {
  assert.equal(makePoll({ a: 5, b: 4 }, "s", 0), null);
  const p = makePoll({ a: 700, b: 300 }, "s", 0)!;
  assert.ok(p.shares.a > 50 && p.moe >= 4);
});

test("an IPv6 home counts as one address", () => {
  assert.equal(ipKey("2001:db8:1:2:aaaa::1"), ipKey("2001:0db8:0001:0002:bbbb:cccc:dddd:eeee"));
  assert.notEqual(ipKey("2001:db8:1:3::1"), ipKey("2001:db8:1:2::1"));
  assert.equal(ipKey("10.0.0.1"), "10.0.0.1");
});
