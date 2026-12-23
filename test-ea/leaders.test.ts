// Foreign templates name a leader; American elections do not keep one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TEMPLATE_LEADERS, TEMPLATES, templateLeaders } from "../src/data/templates.ts";

test("every foreign slate names a leader for each of its parties", () => {
  assert.equal(templateLeaders("us"), undefined);
  assert.equal(templateLeaders("blank"), undefined);
  for (const tpl of TEMPLATES) {
    if (tpl.id === "us" || tpl.id === "blank") continue;
    const names = TEMPLATE_LEADERS[tpl.id];
    assert.ok(names, tpl.id);
    for (const p of tpl.parties) {
      if (p.lump) continue;
      const name = names[p.id];
      assert.equal(typeof name, "string", p.id);
      assert.ok(name.trim().length > 0 && name.length <= 40, `${p.id} ${name}`);
    }
    const tickets = templateLeaders(tpl.id)!;
    assert.equal(tickets[tpl.parties[0].id].pres.name, names[tpl.parties[0].id]);
    assert.equal(tickets[tpl.parties[0].id].vp.name, "");
    assert.equal(tickets[tpl.parties[0].id].pres.home, null);
  }
});
