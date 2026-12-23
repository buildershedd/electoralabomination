// Party templates: every slate runs, its two named parties take over the two major places, and positions stay on the scale.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { Simulator } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { TEMPLATES } from "../src/data/templates.ts";
import type { Settings } from "../src/engine/types.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const apply = (id: string): Settings => {
  const tpl = TEMPLATES.find((x) => x.id === id)!;
  const us = DEFAULT_SETTINGS.parties;
  return { ...DEFAULT_SETTINGS, chamber: "president", system: "wta", parties: [...us, ...tpl.parties], removed: us.map((p) => p.id), majors: ["D", "R"], heirs: tpl.heirs, template: id, baseline: "ideology" };
};

test("every template is well formed", () => {
  for (const tpl of TEMPLATES) {
    if (tpl.id === "us" || tpl.id === "blank") continue;
    const ids = new Set(tpl.parties.map((p) => p.id));
    assert.equal(ids.size, tpl.parties.length, tpl.id);
    assert.ok(ids.has(tpl.heirs.D) && ids.has(tpl.heirs.R), tpl.id);
    assert.ok(tpl.parties.length + BUILTIN_PARTIES.length <= 27, tpl.id);
    for (const p of tpl.parties) for (const v of [...p.pos, ...p.imp]) assert.ok(v >= -3 && v <= 3, `${p.id} ${v}`);
  }
});

test("on the American map, a slate's left wins Massachusetts and its right wins Wyoming", () => {
  for (const tpl of TEMPLATES) {
    if (tpl.id === "us" || tpl.id === "blank") continue;
    const s = apply(tpl.id);
    const run = sim.run(s);
    const ids = s.parties.map((p) => p.id);
    // where the vote's middle is, on economics and culture (not one party: Reform may beat the Conservatives in Wyoming)
    const middle = (place: string) => {
      const e = run.entities.find((x) => x.id === place)!;
      return s.parties.reduce((a, p, j) => a + (e.shares[j] / 100) * (p.pos[0] + p.pos[2]), 0);
    };
    assert.ok(middle("MA") < middle("OH") - 0.2, `${tpl.id} MA ${middle("MA").toFixed(2)} OH ${middle("OH").toFixed(2)}`);
    assert.ok(middle("WY") > middle("OH") + 0.2, `${tpl.id} WY ${middle("WY").toFixed(2)} OH ${middle("OH").toFixed(2)}`);
    const total = run.votes.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(total - 100) < 0.5 || Math.abs(total - 1) < 0.01, `${tpl.id} votes add up (${total})`);
    for (const id of DEFAULT_SETTINGS.parties.map((p) => p.id)) assert.equal(run.votes[ids.indexOf(id)] ?? 0, 0, `${tpl.id}: ${id} is off the ballot`);
  }
});
