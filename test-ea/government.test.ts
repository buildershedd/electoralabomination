// Who governs a House nobody won, and the talks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TEMPLATES } from "../src/data/templates.ts";
import { BUILTIN_PARTIES } from "../src/data/base.ts";
import { answerTo, cabinetFrom, formGovernment, leaderPosts, openingOffer, POSTS, sharePosts } from "../src/engine/government.ts";

const de = TEMPLATES.find((x) => x.id === "de")!.parties;
const seatsOf = (parties: { id: string }[], won: Record<string, number>) => parties.map((p) => won[p.id] ?? 0);
const names = (parties: { id: string }[], js: number[]) => js.map((j) => parties[j].id);
const bundestag = seatsOf(de, { "de-cdu": 208, "de-afd": 152, "de-spd": 120, "de-gru": 85, "de-lin": 64, "de-oth": 1 });

test("the Bundestag of 2025: the CDU governs with the SPD, not with the AfD", () => {
  const g = formGovernment(de, bundestag, 316);
  assert.equal(g.kind, "coalition");
  assert.deepEqual(names(de, g.members), ["de-cdu", "de-spd"]);
  assert.equal(g.seats, 328);
  assert.equal(g.posts.reduce((a, b) => a + b, 0), POSTS);
});

test("a majority governs alone", () => {
  const g = formGovernment(BUILTIN_PARTIES, seatsOf(BUILTIN_PARTIES, { D: 230, R: 205 }), 218);
  assert.equal(g.kind, "alone");
  assert.deepEqual(names(BUILTIN_PARTIES, g.members), ["D"]);
});

test("two sides that refuse each other: nobody governs", () => {
  const g = formGovernment(BUILTIN_PARTIES, seatsOf(BUILTIN_PARTIES, { D: 217, R: 217 }), 218);
  assert.equal(g.kind, "none");
  assert.equal(g.failed.length, 2);
});

test("a centre party in between decides, and parties that refuse each other can still hold up one between them", () => {
  const F = BUILTIN_PARTIES.findIndex((p) => p.id === "F");
  const between = formGovernment(BUILTIN_PARTIES, seatsOf(BUILTIN_PARTIES, { D: 200, R: 195, F: 40 }), 218);
  assert.ok(between.members.includes(F));
  const held = formGovernment(BUILTIN_PARTIES, seatsOf(BUILTIN_PARTIES, { D: 140, R: 145, F: 150 }), 300);
  assert.equal(held.kind, "minority");
  assert.equal(held.lead, F);
  assert.equal(held.support.length, 2);
});

test("the first party's talks can fail and the second's succeed", () => {
  // the AfD first: none of the others will have it
  const g = formGovernment(de, seatsOf(de, { "de-afd": 220, "de-cdu": 210, "de-spd": 130, "de-gru": 70 }), 316);
  assert.deepEqual(names(de, g.failed), ["de-afd"]);
  assert.equal(names(de, [g.lead])[0], "de-cdu");
});

test("a group just short of a majority governs while the rest can't agree", () => {
  const g = formGovernment(de, seatsOf(de, { "de-cdu": 190, "de-afd": 170, "de-spd": 110, "de-gru": 90, "de-lin": 70 }), 316);
  assert.equal(g.kind, "minority");
  assert.deepEqual(names(de, g.members), ["de-cdu", "de-spd"]);
});

test("posts go by seats, at least one each", () => {
  const p = sharePosts([208, 120, 2]);
  assert.equal(p.reduce((a, b) => a + b, 0), POSTS);
  assert.ok(p[0] > p[1] && p[1] > p[2] && p[2] === 1);
});

test("the talks: a partner says what it wants, and gives in once it has it", () => {
  const [cdu, spd, afd] = ["de-cdu", "de-spd", "de-afd"].map((id) => de.findIndex((p) => p.id === id));
  const o = openingOffer(cdu, de, bundestag, 316);
  assert.ok(!o.posts.has(afd));
  o.posts = new Map([[spd, 7]]);
  // the leader's own programme: too far from the SPD
  const first = answerTo(o, spd, de, bundestag);
  assert.ok(!first.yes && first.why === "programme");
  o.programme = de[cdu].pos.map((v, k) => (v + de[spd].pos[k]) / 2) as [number, number, number];
  assert.ok(answerTo(o, spd, de, bundestag).yes);
  assert.ok(answerTo(o, cdu, de, bundestag).yes);
  o.posts.set(spd, 2);
  const cheap = answerTo(o, spd, de, bundestag);
  assert.ok(!cheap.yes && cheap.why === "posts");
  o.posts.set(spd, 7);
  assert.equal(leaderPosts(o), 13);
  assert.equal(cabinetFrom(o, de, bundestag, 316)?.kind, "coalition");
  o.posts.set(afd, 3);
  const no = answerTo(o, spd, de, bundestag);
  assert.ok(!no.yes && no.why === "with" && no.other === afd);
});
