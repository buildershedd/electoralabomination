// Presidential tickets: home-state bonus, divergence limits, and nothing changes outside the Electoral College.
import { test } from "node:test";
import assert from "node:assert/strict";
import { VoteModel } from "../src/engine/votes.ts";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { emptyTicket, sanitizeTickets, ticketLabel, ticketShift, withTickets, HOME_PRES } from "../src/engine/tickets.ts";

const model = new VoteModel(ENTITIES, BUILTIN_PARTIES);
const PA = ENTITIES.find((e) => e.id === "PA")!;
const OH = ENTITIES.find((e) => e.id === "OH")!;
const pres = { ...DEFAULT_SETTINGS, chamber: "president" as const, system: "wta" as const };

test("a home state adds about the bonus there and nothing elsewhere", () => {
  const t = emptyTicket();
  t.pres.home = "PA";
  const before = model.shares(PA, pres);
  const after = model.shares(PA, withTickets({ ...pres, tickets: { D: t } }));
  assert.ok(Math.abs(after[0] - before[0] - HOME_PRES) < 0.6, `PA D moved ${after[0] - before[0]}`);
  assert.deepEqual(model.shares(OH, withTickets({ ...pres, tickets: { D: t } })), model.shares(OH, pres));
});

test("tickets only apply to the Electoral College", () => {
  const t = emptyTicket();
  t.pres.home = "PA";
  t.pres.div = [0.5, 0.5, 0.5];
  const house = { ...DEFAULT_SETTINGS, tickets: { D: t } };
  assert.equal(withTickets(house), house);
});

test("divergence is capped at 0.5 and the running mate counts a quarter", () => {
  const t = sanitizeTickets({ D: { pres: { name: "A", div: [2, -2, 0.2] }, vp: { name: "B", div: [0.4, 0, 0] } } }).D;
  assert.deepEqual(t.pres.div, [0.5, -0.5, 0.2]);
  assert.deepEqual(ticketShift(t).map((v) => +v.toFixed(3)), [0.6, -0.5, 0.2]);
  assert.equal(ticketLabel(t), "A–B");
  assert.equal(ticketLabel(emptyTicket()), null);
});

test("moving the Democratic ticket toward progressive culture costs it votes nationally", () => {
  const t = emptyTicket();
  t.pres.div = [0, 0, -0.5];
  const nat = (s: typeof pres) => ENTITIES.filter((e) => e.kind !== "expanded").reduce((a, e) => a + model.shares(e, s)[0] * e.pop, 0);
  assert.ok(nat(withTickets({ ...pres, tickets: { D: t } })) < nat(pres));
});
