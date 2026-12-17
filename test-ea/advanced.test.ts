// Advanced mode: untouched it votes as Simple mode; stances and issue weights move the vote; the
// makeup tables are proper shares; exit polls add back up to the place's result.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { Simulator } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { exitPoll, stancesOf } from "../src/engine/issues.ts";
import { countyComposition, stateComposition } from "../src/data/demography.ts";
import { CATEGORIES, DIMENSIONS, EXIT_2024, ISSUES, NCAT } from "../src/data/issues.ts";
import { DECADE_IDS } from "../src/data/decades.ts";
import type { Settings } from "../src/engine/types.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const pres: Settings = { ...DEFAULT_SETTINGS, chamber: "president", system: "wta" };
const totals = (s: Settings) => {
  const r = sim.run(s);
  return { ev: r.totals.slice(0, 2), vote: r.votes.slice(0, 2) };
};

test("Advanced mode with nothing changed gives the Simple result", () => {
  const a = totals({ ...pres, advanced: true });
  const b = totals(pres);
  assert.deepEqual(a.ev, b.ev);
  a.vote.forEach((v, j) => assert.ok(Math.abs(v - b.vote[j]) < 0.01, `${v} vs ${b.vote[j]}`));
  const house = sim.run({ ...DEFAULT_SETTINGS, advanced: true });
  assert.deepEqual(house.totals, sim.run(DEFAULT_SETTINGS).totals);
});

test("in Advanced mode the issue stances replace the axes", () => {
  // pin the Republicans' stances, then move their axes: Simple mode moves, Advanced mode doesn't
  const pinned = pres.parties.map((p) => (p.id === "R" ? { ...p, stances: Object.fromEntries(ISSUES.map((iss, i) => [iss, stancesOf(p)[i]])) } : p));
  const moved = pinned.map((p) => (p.id === "R" ? { ...p, pos: [3, 3, 3] as [number, number, number] } : p));
  const adv = totals({ ...pres, advanced: true, parties: pinned }).vote;
  const advMoved = totals({ ...pres, advanced: true, parties: moved }).vote;
  adv.forEach((v, j) => assert.ok(Math.abs(v - advMoved[j]) < 1e-9, `axes moved the Advanced vote: ${v} -> ${advMoved[j]}`));
  const simple = totals({ ...pres, parties: pinned }).vote;
  const simpleMoved = totals({ ...pres, parties: moved }).vote;
  assert.ok(simpleMoved[1] < simple[1] - 1, "Simple mode still follows the axes");
  // a removed party's voters go by issue appeal: the Greens' vote mostly goes to the Democrats
  const noGreens = totals({ ...pres, advanced: true, removed: [...pres.removed, "G"] }).vote;
  assert.ok(noGreens[0] - adv[0] > noGreens[1] - adv[1]);
});

test("a stance or an issue weight moves the vote", () => {
  const base = totals(pres).vote;
  const harder = totals({ ...pres, advanced: true, parties: pres.parties.map((p) => (p.id === "R" ? { ...p, stances: { immigration: 3 } } : p)) }).vote;
  assert.ok(harder[1] < base[1] - 0.3, `Republicans lose ground moving to the edge on immigration (${base[1]} -> ${harder[1]})`);
  const softer = totals({ ...pres, advanced: true, parties: pres.parties.map((p) => (p.id === "R" ? { ...p, stances: { morality: 0 } } : p)) }).vote;
  assert.ok(softer[1] > base[1] + 0.3, `and gain moving to the middle on morality (${softer[1]})`);
  const moved = totals({ ...pres, advanced: true, issueWeight: { immigration: 2 } }).vote;
  assert.notDeepEqual(moved, base);
});

test("every decade's makeup is a proper split of the vote in each dimension", () => {
  for (const d of DECADE_IDS)
    for (const st of ["AL", "CA", "NY", "UT", "DC"]) {
      const c = stateComposition(st, d)!;
      assert.equal(c.length, NCAT);
      for (const dim of DIMENSIONS) {
        const sum = CATEGORIES.reduce((a, [, dd], k) => a + (dd === dim ? c[k] : 0), 0);
        assert.ok(Math.abs(sum - 1) < 0.01, `${st} ${d} ${dim} ${sum}`);
      }
    }
  // counties differ from their state: Jefferson County AL (Birmingham) has more Black voters than the state
  assert.ok(countyComposition("01073", "2020")![1] > stateComposition("AL", "2020")![1]);
  assert.ok(stateComposition("MS", "1930")![1] < 0.1, "the Jim Crow South's vote was nearly all white");
});

test("exit polls add back up to the place's result", () => {
  const r = sim.run(pres);
  const pa = r.entities.find((e) => e.id === "PA")!;
  const ep = exitPoll(stateComposition("PA", "2020")!, pa.shares, pres, "2024");
  for (const dim of DIMENSIONS) {
    const d = ep[dim].reduce((a, row) => a + row.shares[0] * row.weight, 0);
    assert.ok(Math.abs(d - pa.shares[0]) < 0.5, `${dim}: ${d} vs ${pa.shares[0]}`);
  }
  const black = ep.race.find((x) => x.cat === "black")!.shares;
  assert.ok(black[0] > 70, "Black voters lean Democratic in 2024");
});

test("Advanced mode turnout changes who votes, not a uniform surge's percents", async () => {
  const { packSettings, unpackSettings } = await import("../src/state/share.ts");
  const adv: Settings = { ...pres, advanced: true };
  const base = totals(adv);
  const allParties = Object.fromEntries(pres.parties.map((p) => [p.id, 1.6]));
  const allGroups = Object.fromEntries(CATEGORIES.map(([c]) => [c, 0.7]));
  const uniform = totals({ ...adv, baseTurnout: allParties, groupTurnout: allGroups });
  uniform.vote.forEach((v, j) => assert.ok(Math.abs(v - base.vote[j]) < 0.02, `uniform turnout moved the vote ${base.vote[j]} -> ${v}`));
  const surged = sim.run({ ...adv, baseTurnout: allParties, groupTurnout: allGroups });
  const pa = surged.entities.find((e) => e.id === "PA")!;
  assert.ok(Math.abs((pa.turnout ?? 1) - 1.12) < 1e-6, `Pennsylvania turnout ${pa.turnout}`);
  const moreR = totals({ ...adv, baseTurnout: { R: 1.8 } }).vote;
  assert.ok(moreR[1] > base.vote[1] + 0.4, `Republican base turnout ${base.vote[1]} -> ${moreR[1]}`);
  const moreBlack = totals({ ...adv, groupTurnout: { black: 2 } }).vote;
  assert.ok(moreBlack[0] > base.vote[0] + 0.05, `Black turnout ${base.vote[0]} -> ${moreBlack[0]}`);
  const simple = totals({ ...pres, baseTurnout: { R: 1.8 }, groupTurnout: { black: 2 } });
  const plain = totals(pres);
  simple.vote.forEach((v, j) => assert.ok(Math.abs(v - plain.vote[j]) < 0.01, `Simple mode noticed turnout ${plain.vote[j]} -> ${v}`));
  const comp = stateComposition("PA", "2020")!;
  const quiet = sim.run(adv).entities.find((e) => e.id === "PA")!;
  const w0 = exitPoll(comp, quiet.shares, adv, "2024").race.find((x) => x.cat === "black")!.weight;
  const w1 = exitPoll(comp, quiet.shares, { ...adv, groupTurnout: { black: 2 } }, "2024").race.find((x) => x.cat === "black")!.weight;
  assert.ok(w1 > w0, `Black share of the vote ${w0} -> ${w1}`);
  const packed = { ...adv, baseTurnout: { R: 1.8 }, groupTurnout: { black: 2 } };
  const back = unpackSettings(packSettings(packed));
  assert.deepEqual(back.baseTurnout, { R: 1.8 });
  assert.deepEqual(back.groupTurnout, { black: 2 });
});

test("in Advanced mode tickets diverge on the issues and carry who the candidates are", async () => {
  const { withTickets, emptyTicket, sanitizeTickets } = await import("../src/engine/tickets.ts");
  const { packSettings, unpackSettings } = await import("../src/state/share.ts");
  const adv: Settings = { ...pres, advanced: true };
  const withD = (pres0: Record<string, unknown>) => {
    const tk = emptyTicket();
    Object.assign(tk.pres, pres0);
    return { ...adv, tickets: { D: tk } };
  };
  const vote = (s: Settings) => sim.run(withTickets(s)).votes.slice(0, 2);
  const base = vote(adv);
  // the axis divergence does nothing in Advanced mode; the issue divergence does
  assert.deepEqual(vote(withD({ div: [0.5, 0.5, 0.5] })), base);
  assert.ok(vote(withD({ idiv: { immigration: 1 } }))[0] > base[0] + 1);
  // a woman at the top of the ticket does better with women
  const woman = withTickets(withD({ sex: "women" }));
  assert.ok((woman.parties.find((p) => p.id === "D")!.affinity?.women ?? 0) > 0);
  const pa = (s: Settings) => {
    const r = sim.run(s);
    const e = r.entities.find((x) => x.id === "PA")!;
    return exitPoll(stateComposition("PA", "2020")!, e.shares, s, "2024").gender.find((x) => x.cat === "women")!.shares[0];
  };
  assert.ok(pa(woman) > pa(withTickets(adv)));
  // all of it survives a share link and the store's clean-up
  const s = withD({ idiv: { guns: -0.5 }, race: "black", age: "young", sex: "women" });
  const back = sanitizeTickets(unpackSettings(packSettings(s)).tickets);
  assert.deepEqual(back.D.pres.idiv, { guns: -0.5 });
  assert.equal(back.D.pres.race, "black");
  assert.equal(back.D.pres.age, "young");
  assert.equal(back.D.pres.sex, "women");
});

test("the Blank Slate template takes every party off the ballot without breaking the run", async () => {
  const { TEMPLATES } = await import("../src/data/templates.ts");
  const tpl = TEMPLATES.find((x) => x.id === "blank")!;
  assert.ok(tpl && tpl.parties.length === 0);
  const blank: Settings = { ...DEFAULT_SETTINGS, removed: DEFAULT_SETTINGS.parties.map((p) => p.id), heirs: { ...tpl.heirs }, template: "blank", baseline: "ideology" };
  for (const s of [blank, { ...blank, chamber: "president" as const }, { ...blank, advanced: true }]) {
    const r = sim.run(s);
    assert.ok(r.totals.every((x) => Number.isFinite(x)) && r.votes.every((x) => Number.isFinite(x)));
  }
});

test("advanced: the 2024 exit poll comes out close to the real one across the country", () => {
  const s: Settings = { ...DEFAULT_SETTINGS, advanced: true };
  const sim2 = new Simulator(ENTITIES, BUILTIN_PARTIES);
  const run = sim2.run(s);
  const D = run.parties.findIndex((p) => p.id === "D");
  const R = run.parties.findIndex((p) => p.id === "R");
  const sum: Record<string, { d: number; r: number }> = {};
  for (const e of run.entities.filter((x) => x.id.length === 2 && x.shares.length)) {
    const comp = stateComposition(e.id, "2020");
    if (!comp) continue;
    const ep = exitPoll(comp, e.shares, s, "2024");
    const w = ENTITIES.find((x) => x.id === e.id)!.pop;
    for (const d of DIMENSIONS) for (const r of ep[d]) {
      const k = (sum[r.cat] ??= { d: 0, r: 0 });
      k.d += r.shares[D] * r.weight * w;
      k.r += r.shares[R] * r.weight * w;
    }
  }
  for (const [cat] of CATEGORIES) {
    const [h, t] = EXIT_2024[cat];
    const got = sum[cat].d / (sum[cat].d + sum[cat].r);
    assert.ok(Math.abs(got - h / (h + t)) < 0.035, `${cat}: ${(got * 100).toFixed(1)} vs ${((100 * h) / (h + t)).toFixed(1)}`);
  }
});
