// Past elections: each template reproduces that year's Electoral College from its state results,
// and each decade starts with its own parties.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { Simulator } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { PRES_TEMPLATES, SLATES, eraParties, templateSettings } from "../src/data/eras.ts";
import { house2026 } from "../src/data/midterm2026.ts";
import { startsFrom } from "../src/state/slate.ts";
import { sanitize } from "../src/state/store.ts";
import { packSettings, unpackSettings } from "../src/state/share.ts";
import { withTickets } from "../src/engine/tickets.ts";
import type { Settings } from "../src/engine/types.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const evs = (year: number) => {
  const s = withTickets({ ...DEFAULT_SETTINGS, ...templateSettings(year)! } as Settings);
  const r = sim.run(s);
  return Object.fromEntries(r.parties.map((p, j) => [p.id, r.totals[j]]));
};
const near = (got: number, want: number, tol: number, what: string) => assert.ok(Math.abs(got - want) <= tol, `${what}: ${got}, want about ${want}`);

test("every template has a slate, tickets for its own parties, and Democrats and Republicans", () => {
  for (const t of PRES_TEMPLATES) {
    const s = templateSettings(t.year)!;
    assert.ok(s.parties!.some((p) => p.id === "D") && s.parties!.some((p) => p.id === "R"), String(t.year));
    for (const id of Object.keys(s.tickets!)) assert.ok(s.parties!.some((p) => p.id === id), `${t.year} ${id}`);
    assert.ok(Object.values(s.tickets!).every((x) => x.baked), String(t.year));
  }
  for (const [y, slate] of Object.entries(SLATES)) assert.deepEqual(slate.slice(0, 2).map((p) => p.id), ["D", "R"], y);
});

test("templates reproduce each year's Electoral College", () => {
  const a = evs(1932);
  near(a.D, 472, 8, "1932 Roosevelt");
  const b = evs(1940);
  near(b.D, 449, 10, "1940 Roosevelt");
  const c = evs(1952);
  near(c.R, 442, 10, "1952 Eisenhower");
  const d = evs(1960);
  near(d.D, 303, 15, "1960 Kennedy");
  assert.ok(d.UD > 0, `1960 unpledged electors carry Mississippi (${d.UD})`);
  const e = evs(1968);
  near(e.R, 301, 15, "1968 Nixon");
  near(e.AI, 46, 8, "1968 Wallace");
  const f = evs(1992);
  near(f.D, 370, 10, "1992 Clinton");
  assert.equal(f.IND ?? 0, 0, "Perot carried no state");
  const w = evs(2000);
  // (without the maps Maine splits; with them it's 271 to 267)
  near(w.R, 271, 1, "2000 Bush, by Florida's 537 votes");
  near(evs(2008).D, 365, 1, "2008 Obama");
  near(evs(2012).D, 332, 1, "2012 Obama");
  const g = evs(2016);
  near(g.R, 306, 8, "2016 Trump");
  const h = evs(2020);
  near(h.D, 306, 8, "2020 Biden");
  const i = evs(2024);
  near(i.R, 312, 6, "2024 Trump");
});

test("baked tickets add no home-state bonus; a ticket set by hand does", () => {
  const s = { ...DEFAULT_SETTINGS, ...templateSettings(1968)! } as Settings;
  assert.deepEqual(withTickets(s).homeSwing ?? {}, {});
  const hand = { ...s, tickets: { ...s.tickets, AI: { ...s.tickets.AI, baked: false } } };
  assert.equal(withTickets(hand).homeSwing?.AL?.AI, 3);
});

test("2026 general election opens the House on that year's vote", () => {
  const s = { ...DEFAULT_SETTINGS, ...templateSettings(2026)! } as Settings;
  assert.equal(s.chamber, "house");
  assert.equal(s.system, "fptp");
  assert.equal(s.year, 2026);
  assert.equal(s.baseline, "2026");
  assert.equal(startsFrom(s), "2026");
  const back = sanitize(unpackSettings(packSettings(s)));
  assert.equal(back?.year, 2026);
  assert.equal(back?.chamber, "house");
  assert.equal(back?.baseline, "2026");
  const r = sim.run(s);
  assert.equal(r.totalSeats, 435);
  const ca = r.entities.find((e) => e.id === "CA")!;
  const h = house2026("CA")!;
  assert.ok(Math.abs(ca.shares[0] - h[0]) < 1, `CA ${ca.shares[0]} against ${h[0]}`);
});

test("decades start with their own parties", () => {
  assert.deepEqual(eraParties("1940").map((p) => p.id), ["D", "R", "SRD", "PROG", "SP", "PRO"]);
  assert.equal(eraParties("1930")[0].emblem, "rooster");
  assert.equal(eraParties("2020").length, BUILTIN_PARTIES.length);
  assert.equal(eraParties("1960", 1968).find((p) => p.id === "AI")?.seed, 13.53);
});
