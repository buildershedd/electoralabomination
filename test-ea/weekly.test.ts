// Weekly Elections: the calendar, who may vote, and that nothing sent to players holds a count.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { clockAt, ELECTORS, makePoll, placeFor } from "../src/engine/weekly.ts";
import { countNight, frameAt, toNight } from "../src/engine/weeklyCount.ts";
import { NIGHT_END, nightAt } from "../src/engine/night.ts";
import { admin, faces, ipKey, me, PER_IP, publicCount, publicState, register, vote, type Env } from "../src/lib/weekly.server.ts";
import { primaryRace } from "../src/engine/weeklyPrimary.ts";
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
  assert.deepEqual(Object.keys(state).sort(), ["candidates", "now", "phase", "polls", "since", "submitted", "until", "week"]);
  // the one figure that is public: how many have voted, all told
  assert.equal(state.submitted, 40);
  assert.doesNotMatch(JSON.stringify(state), /tall|"votes"|"n":/i);
  // a poll stays as it was published
  await vote(later, from("OH", "3.0.0.1"), { device: dev(100), choice: "first-r" });
  assert.deepEqual((await publicState(later)).polls, state.polls);
  assert.equal((await publicState(later)).submitted, 41);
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

test("a count never shows what hasn't happened, and never calls a state wrongly", () => {
  // 3 candidates; a few states with votes, the rest empty
  const tallies = { TX: [40, 60, 0], CA: [90, 30, 5], "ME-1": [3, 1, 0], "ME-2": [0, 4, 0], VT: [2, 2, 0] };
  const full = countNight(tallies, 3, "s");
  const final = (c: (typeof full.contests)[number]) => c.steps[c.steps.length - 1].votes;
  for (const c of full.contests) {
    assert.ok(c.callAt !== null && c.callAt <= NIGHT_END, `${c.id} is never called`);
    const v = final(c);
    const top = Math.max(...v);
    if (v.filter((x) => x === top).length === 1) assert.equal(c.winner, v.indexOf(top), `${c.id} called wrongly`);
  }
  for (let t = 0; t <= NIGHT_END; t += 7) {
    const f = frameAt(full, t);
    for (const c of f.contests) {
      assert.ok(c.steps.every((s) => s.t <= t));
      assert.ok(c.callAt === null ? c.winner === -1 : c.callAt <= t);
      if (t < c.close) assert.equal(c.total, 0);
    }
    if (full.winAt! > t) assert.deepEqual([f.winAt, f.winner, f.house], [null, -1, false]);
  }
  // empty states go to the national leader, so someone reaches 270
  assert.equal(full.house, false);
  const n = toNight(frameAt(full, NIGHT_END), [0, 1, 2].map((i) => ({ id: `c${i}`, name: `c${i}`, short: `c${i}`, plural: "", color: "#000", pos: [0, 0, 0], imp: [2, 2, 2] })), 1);
  assert.equal(n.finalEV.reduce((a, b) => a + b, 0), 538);
  assert.equal(nightAt(n, NIGHT_END).ev[n.winner] >= 270, true);
});

test("with no one at 270 the states' delegations choose", () => {
  // three regions, none with a majority of electors
  const ids = Object.keys(ELECTORS);
  const tallies: Record<string, number[]> = {};
  ids.forEach((s, i) => {
    const v = [0, 0, 0];
    v[i % 3] = 10;
    if (s === "ME") (tallies["ME-1"] = v), (tallies["ME-2"] = v);
    else if (s === "NE") (tallies["NE-1"] = v), (tallies["NE-2"] = v), (tallies["NE-3"] = v);
    else tallies[s] = v;
  });
  const full = countNight(tallies, 3, "s");
  assert.equal(full.house, true);
  assert.ok(full.winner >= 0);
});

test("announcing, a primary, and the tickets it makes", async () => {
  const SUNDAY = at("2027-01-03T18:00:00Z");
  const e = await db(SUNDAY);
  const pic = "data:image/png;base64,iVBORw0KGgo=";
  const run = async (n: number, party: string, name: string, ip = `4.0.0.${n}`) => {
    const r = await register(e, from("TX", ip), { device: dev(n), name, party, home: "TX", pronoun: "her", pic, bio: "a\u0007b" });
    return r.ok ? r.id : r.error;
  };
  const a = await run(1, "D", "Ann"), b = await run(2, "D", "Bo"), c = await run(3, "D", "Cy"), d = await run(4, "R", "Dee");
  assert.equal(await run(1, "D", "Again"), "taken");
  assert.equal(await run(9, "nobody", "X y"), "bad");
  // only the current American parties: no historical or foreign one
  assert.equal(await run(9, "de-cdu", "X y"), "bad");
  assert.equal(await run(9, "SP", "X y"), "bad");
  assert.equal(await run(9, "D", " "), "name");
  assert.equal((await publicState(e)).candidates.length, 4);
  assert.equal((await publicState(e)).candidates[0].bio, "ab");
  // Tuesday: one party's primary each
  const tue = { ...e, now: at("2027-01-05T18:00:00Z") };
  assert.deepEqual(await register(tue, from("TX"), { device: dev(8) }), { ok: false, error: "closed" });
  let n = 100;
  const cast = (id: string, times: number, state = "OH") => Promise.all(Array.from({ length: times }, () => ((n += 1), vote(tue, from(state, `7.0.${n}.1`), { device: dev(n), choice: id }))));
  await cast(a, 5);
  await cast(b, 3, "ME");
  await cast(c, 1);
  assert.deepEqual(await vote(tue, from("OH", "7.9.9.9"), { device: dev(101), choice: d }), { ok: false, error: "voted" });
  // Friday: the winner runs with the lowest placed who got a vote
  const fri = { ...e, now: at("2027-01-08T18:00:00Z") };
  const t = await publicState(fri);
  assert.deepEqual(t.candidates.map((x) => [x.name, x.mate?.name ?? null]).sort(), [["Ann", "Cy"], ["Dee", null]]);
  assert.deepEqual(await vote(fri, from("TX", "8.0.0.1"), { device: dev(500), choice: b }), { ok: false, error: "bad" });
  assert.deepEqual(await vote(fri, from("TX", "8.0.0.1"), { device: dev(500), choice: a }), { ok: true });
});

test("delegates, empty states and a party nobody voted in", () => {
  const race = primaryRace("D", { OH: [9, 4, 0], abroad: [0, 3, 0] }, 3, "s");
  assert.ok(race.delegates[0] > race.delegates[1]);
  assert.equal(race.nominee, 0);
  assert.equal(race.mate, 1);
  const none = primaryRace("R", {}, 1, "s");
  assert.deepEqual([none.nominee, none.mate], [0, -1]);
});

test("primary night: delegates as the states finish, and the nominees told only as counted", async () => {
  const e = await db(at("2027-01-03T18:00:00Z"));
  const pic = "data:image/png;base64,iVBORw0KGgo=";
  const ids: string[] = [];
  for (let n = 1; n <= 3; n++) {
    const r = await register(e, from("TX", `4.0.0.${n}`), { device: dev(n), name: `Name ${n}`, party: "D", home: "TX", pic });
    if (r.ok) ids.push(r.id);
  }
  const tue = { ...e, now: at("2027-01-05T18:00:00Z") };
  for (let n = 10; n < 30; n++) await vote(tue, from(n % 2 ? "OH" : "CA", `7.0.${n}.1`), { device: dev(n), choice: ids[n < 22 ? 0 : 1] });
  // Thursday 6 PM Central: the field, not the winner
  const thu = { ...e, now: at("2027-01-08T00:00:00Z") };
  assert.equal((await publicState(thu)).candidates.length, 3);
  const early = await publicCount(thu);
  assert.equal(early!.primary, true);
  assert.equal(early!.races[0].frame.winner, -1);
  assert.ok(early!.races[0].frame.contests.every((c) => c.steps.length === 0 && c.alloc === undefined));
  const late = await publicCount({ ...e, now: at("2027-01-08T06:59:00Z") });
  const f = late!.races[0].frame;
  assert.equal(f.winner, 0);
  const n = toNight(f, [0, 1, 2].map((i) => ({ id: `c${i}`, name: "", short: "", plural: "", color: "#000", pos: [0, 0, 0], imp: [2, 2, 2] })), 1);
  assert.ok(n.finalEV[0] >= n.majority);
  assert.equal(n.total, f.contests.reduce((a, c) => a + c.ev, 0));
});

test("pictures for the native apps: uploaded ones as they are, the site's own read in", async () => {
  const e = await db();
  await publicState(e);
  const got = await faces(e, "2026-12-27", ["first-d", "nobody"], async (path) => `data:${path}`);
  assert.deepEqual(got, { "first-d": "data:/weekly/first/d-pres.jpg" });
});
