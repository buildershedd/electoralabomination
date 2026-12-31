// Every House district of an election the app starts from comes out as it was really won.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { HOUSE_RACES, SENATE_RACES } from "../src/data/congress.ts";
import { HOUSE_D_SEATS } from "../src/data/houseSeats.ts";
import { templateSettings } from "../src/data/eras.ts";
import { Simulator } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { delegations } from "../src/engine/raced.ts";
import { withTickets } from "../src/engine/tickets.ts";
import { decodeGeo } from "../src/engine/geo.ts";
import type { Settings } from "../src/engine/types.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
sim.geo = decodeGeo(JSON.parse(readFileSync(new URL("../public/geo.json", import.meta.url), "utf8")));
const house = (year: number, extra: Partial<Settings> = {}) => withTickets({ ...DEFAULT_SETTINGS, ...templateSettings(year), chamber: "house", system: "fptp", ...extra } as Settings);
const years = Object.keys(HOUSE_RACES).map(Number);

test("every district goes to the party that won it, in Standard and Advanced", () => {
  const wrong: string[] = [];
  for (const year of years) for (const advanced of [false, true]) {
    const s = house(year, { advanced });
    const run = sim.run(s);
    const code = (j: number) => (run.parties[j]?.id === "D" || run.parties[j]?.id === "R" ? run.parties[j].id : "O");
    for (const e of run.entities) {
      const d = delegations(year)[e.id];
      if (!d) continue;
      const seats = d.numbered + d.atLarge.length;
      if (e.seats.reduce((a, v) => a + v, 0) !== seats) wrong.push(`${year} ${e.id} seats ${e.seats.reduce((a, v) => a + v, 0)} not ${seats}`);
      for (let k = 0; k < d.numbered; k++) {
        const race = HOUSE_RACES[year][`${e.id}-${k + 1}`]?.[0];
        const got = e.districts?.[k];
        if (race && got && code(got.winner) !== race[0]) wrong.push(`${year} ${advanced ? "adv " : ""}${e.id}-${k + 1} ${code(got.winner)} not ${race[0]}`);
      }
    }
  }
  assert.deepEqual(wrong.slice(0, 20), []);
});

test("the three House elections add up to the splits counted by state", () => {
  for (const year of [2006, 2010, 2026]) {
    const run = sim.run(house(year));
    const iD = run.parties.findIndex((p) => p.id === "D");
    const off = run.entities.filter((e) => HOUSE_D_SEATS[year][e.id] !== undefined && e.seats[iD] !== HOUSE_D_SEATS[year][e.id]);
    assert.deepEqual(off.map((e) => `${year} ${e.id} ${e.seats[iD]} not ${HOUSE_D_SEATS[year][e.id]}`), []);
  }
});

test("a swing still moves districts", () => {
  const s = house(2026);
  const iD = s.parties.findIndex((p) => p.id === "D");
  const base = sim.run(s).totals[iD];
  const wave = sim.run(house(2026, { incumbent: "D", mood: 100 })).totals[iD];
  const ebb = sim.run(house(2026, { incumbent: "D", mood: -100 })).totals[iD];
  assert.notEqual(wave, ebb);
  assert.ok(Math.abs(wave - base) + Math.abs(ebb - base) > 10, `${ebb} ${base} ${wave}`);
});

test("the Senate shows only that year's races, each to the party that won it", () => {
  for (const year of Object.keys(SENATE_RACES).map(Number)) {
    const run = sim.run(withTickets({ ...DEFAULT_SETTINGS, ...templateSettings(year), chamber: "senate", system: "wta" } as Settings));
    const code = (j: number) => (run.parties[j]?.id === "D" || run.parties[j]?.id === "R" ? run.parties[j].id : "O");
    for (const e of run.entities) {
      const want = (SENATE_RACES[year][e.id] ?? []).map(([, r]) => r[0]).sort();
      const got = e.seats.flatMap((v, j) => Array.from({ length: v }, () => code(j))).sort();
      assert.deepEqual(got, want, `${year} ${e.id}`);
    }
  }
});
