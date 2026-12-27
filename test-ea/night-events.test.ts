// The broadcast's new happenings (calls held back, batches of votes, another network's early call, milestones,
// recounts, hosts answering each other) say only what the count shows, and the hosts are sculpted soundly.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { Simulator } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { buildNight, nightAt, NIGHT_END } from "../src/engine/night.ts";
import type { Settings } from "../src/engine/types.ts";
import { buildScript, LINE, replyAt } from "../src/ui/nightScript.ts";
import { CREWS } from "../src/ui/night/cast.ts";
import { sculptHead } from "../src/ui/night/gl/head.ts";
import { sculptArm, sculptBody, sculptHand } from "../src/ui/night/gl/body.ts";
import type { MeshData } from "../src/ui/night/gl/sculpt.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const pres: Settings = { ...DEFAULT_SETTINGS, chamber: "president", system: "wta" };
const run = sim.run(pres);
const name = (look = "studio") => ({ place: (c: { id: string }) => c.id, who: (j: number) => `T${j}`, anchor: "M", clock: String, pct: (f: number) => String(f), pts: (f: number) => String(f), list: (x: string[]) => x.join(), prior: () => -1, look }) as never;
const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 13, 17];
const nights = seeds.map((seed) => {
  const night = buildNight({ run, settings: pres, entities: ENTITIES, seed, miss: 1 });
  return { night, script: buildScript(night, name()) };
});

test("what the hosts report is what the count shows at that minute", () => {
  const seen = new Set<string>();
  for (const { night, script } of nights)
    for (const m of script.moments) {
      if (!["hold", "close", "dump", "rival", "mile", "recount"].includes(m.kind)) continue;
      seen.add(m.kind);
      const now = nightAt(night, m.start);
      const x = m.ids[0] ? now.contests.find((c) => c.c.id === m.ids[0])! : null;
      if (m.kind === "hold") assert.ok(x!.status !== "called" && x!.status !== "open", `${m.ids[0]} held back while ${x!.status}`);
      if (m.kind === "close" || m.kind === "dump" || m.kind === "rival") {
        assert.notEqual(x!.status, "called", `${m.kind} in ${m.ids[0]} after our own call`);
        assert.equal(m.line!.vars.p, String(x!.r));
        if (m.party >= 0) assert.equal(x!.lead, m.party, `${m.kind}: the leader named in ${m.ids[0]} is the leader`);
      }
      if (m.kind === "mile") assert.ok(now.ev[m.party] >= Number(m.line!.vars.x) && now.ev[m.party] < night.majority);
      if (m.kind === "recount") {
        const f = x!.c.final.slice().sort((a, b) => b - a);
        assert.ok(f[0] - f[1] < 0.005 && x!.c.winner === m.party);
      }
    }
  for (const k of ["hold", "dump", "rival", "mile"]) assert.ok(seen.has(k), `some night has a ${k}`);
});

test("nobody talks over anybody: an answer comes straight after its moment, in a gap", () => {
  let answers = 0;
  for (const { script } of nights) {
    const said = script.desks.flatMap((d) => d.lines.map((l) => l.at));
    for (const m of script.moments) {
      if (!m.reply) continue;
      answers++;
      const at = m.start + LINE;
      assert.notEqual(m.reply.who, m.line!.who, "somebody else answers");
      assert.ok(!said.some((t) => t >= at && t < at + LINE), "over a desk line");
      assert.ok(!script.moments.some((k) => k !== m && k.start >= m.start && k.start < at + LINE && k.end > at), "over another moment");
      assert.equal(replyAt(script, at)?.line.key, m.reply.key);
      assert.ok(at + LINE <= NIGHT_END);
    }
  }
  assert.ok(answers > 5);
  // the state announcer is alone, and the streamers have their own small talk
  for (const look of ["central", "neon"]) assert.ok(buildScript(nights[0].night, name(look)).moments.every((m) => !m.reply), look);
  // and the stream keeps its own running order: none of the newer happenings
  for (const look of ["central", "neon"]) assert.ok(nights.every(({ night }) => buildScript(night, name(look)).moments.every((m) => !["hold", "close", "dump", "rival", "mile", "recount"].includes(m.kind))), look);
});

test("a night's events are the same every time", () => {
  assert.deepEqual(buildScript(nights[2].night, name()), nights[2].script);
});

const sound = (d: MeshData, what: string, closed = true) => {
  assert.ok(d.index.length > 60, `${what}: is there`);
  assert.ok(d.position.every(Number.isFinite) && d.normal.every(Number.isFinite) && d.color.every(Number.isFinite), `${what}: no broken numbers`);
  const n = d.position.length / 3;
  assert.ok(d.index.every((i) => i < n), `${what}: faces use its own points`);
  for (const [k, m] of Object.entries(d.morphs ?? {})) assert.equal(m.length, d.position.length, `${what}: ${k}`);
  if (!closed) return;
  // every edge joins two faces (few exceptions, where four meet)
  const edges = new Map<number, number>();
  for (let i = 0; i < d.index.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = d.index[i + k], b = d.index[i + ((k + 1) % 3)];
    const e = Math.min(a, b) * n + Math.max(a, b);
    edges.set(e, (edges.get(e) ?? 0) + 1);
  }
  const holes = [...edges.values()].filter((c) => c === 1).length;
  assert.equal(holes, 0, `${what}: no holes`);
};

test("every host is sculpted whole, in any gender", () => {
  for (const [look, team] of Object.entries(CREWS)) {
    if (look === "neon") continue;
    team.forEach((m, i) => {
      const h = sculptHead(m, 0.0045);
      sound(h.skin, `${m.name}'s head`);
      assert.deepEqual(Object.keys(h.skin.morphs!), ["talk", "smile", "round"]);
      assert.deepEqual(Object.keys(h.lids.morphs!), ["blink", "wide"]);
      sound(h.lids, `${m.name}'s lids`, false);
      if (h.hair) sound(h.hair, `${m.name}'s hair`, false);
      for (const p of sculptBody(m, 0.01, i === 1)) sound(p.mesh, `${m.name}'s ${p.cloth}`, false);
      const arm = sculptArm(m, 0.009);
      for (const p of [...arm.upper, ...arm.fore]) sound(p.mesh, `${m.name}'s arm`, false);
    });
  }
  for (const g of ["rest", "point", "open", "fist", "flat"] as const) sound(sculptHand(CREWS.studio[0], g, 0.004), g);
});

test("a mistaken call is pulled back, said on air, and changes nothing in the end", () => {
  let found = 0;
  for (let seed = 1; seed <= 120; seed++) {
    const input = { run, settings: pres, entities: sim.nightEntities(pres), homeOf: (id: string) => sim.homeOf(id), seed, miss: 3 };
    const night = buildNight({ ...input, errors: true });
    const bad = night.contests.filter((c) => c.wrong);
    assert.ok(bad.length <= 1);
    const c = bad[0];
    if (!c) continue;
    found++;
    const { at, off, winner } = c.wrong!;
    assert.notEqual(winner, c.winner);
    assert.ok(at >= c.callAfter && off < c.callAt!);
    const see = (t: number) => nightAt(night, t).contests.find((x) => x.c.id === c.id)!;
    assert.deepEqual([see(at).status, see(at).c.winner], ["called", winner]);
    assert.notEqual(see(off).status, "called");
    assert.deepEqual([see(c.callAt!).status, see(c.callAt!).c.winner], ["called", c.winner]);
    assert.ok(nightAt(night, at).ev[winner] < night.majority);
    const plain = buildNight(input);
    assert.ok(plain.contests.every((k) => !k.wrong));
    assert.deepEqual(nightAt(night, NIGHT_END).ev, nightAt(plain, NIGHT_END).ev);
    const said = buildScript(night, name()).moments.filter((m) => m.ids[0] === c.id && (m.kind === "miscall" || m.kind === "retract"));
    assert.deepEqual(said.map((m) => [m.kind, m.start]), [["miscall", at], ["retract", off]]);
  }
  assert.ok(found >= 8 && found <= 45, `${found} nights of 120`);
});
