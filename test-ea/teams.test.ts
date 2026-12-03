// The broadcast teams: each look's own lines exist, the stream's meters behave, renamed hosts are named.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { Simulator } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { buildNight, NIGHT_END } from "../src/engine/night.ts";
import type { Settings } from "../src/engine/types.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const pres: Settings = { ...DEFAULT_SETTINGS, chamber: "president", system: "wta" };
const run = sim.run(pres);
const night = (seed: number, miss = 4) => buildNight({ run, settings: pres, entities: ENTITIES, seed, miss });
const namer = (look: string, hosts?: Record<string, string>) => ({ place: (c: { id: string }) => c.id, who: (j: number) => `T${j}`, anchor: "M", clock: (t: number) => String(t), pct: (f: number) => `${Math.round(f * 100)}%`, pts: (f: number) => (f * 100).toFixed(1), list: (xs: string[]) => xs.join(", "), look, hosts, prior: () => -1 });

test("every line a look uses exists in the catalog", async () => {
  const { buildScript } = await import("../src/ui/nightScript.ts");
  const { en } = await import("../src/i18n/en.ts");
  for (const look of ["studio", "board", "alert", "public", "central", "neon"]) {
    for (const seed of [1, 4, 9]) {
      const s = buildScript(night(seed), namer(look) as never);
      const keys = [...s.desks.flatMap((d) => d.lines.map((l) => l.line.key)), ...s.moments.filter((m) => m.line).map((m) => m.line!.key)];
      for (const k of keys) assert.ok(k in (en as Record<string, unknown>), `${look}: ${k}`);
      if (look !== "studio") assert.ok(keys.some((k) => k.startsWith(`nv.${look}.`)), `${look} speaks in its own voice`);
      if (look === "central") assert.ok(s.desks.every((d) => d.lines.every((l) => l.line.who === 0)), "one announcer says everything");
    }
  }
});

test("the stream's meters stay between 0 and 100 and their outbursts are scripted", async () => {
  const { meters, meterAt } = await import("../src/ui/night/meters.ts");
  const { buildScript } = await import("../src/ui/nightScript.ts");
  let tiers = 0;
  for (const seed of [2, 3, 5, 8, 13]) {
    const n = night(seed, 6);
    const m = meters(n, () => false);
    for (let t = 0; t <= NIGHT_END; t++) for (const side of ["crash", "hype"] as const) {
      const v = meterAt(m, side, t);
      assert.ok(v >= 0 && v <= 100, `${side} ${v} at ${t}`);
    }
    tiers += m.tiers.length;
    const keys = buildScript(n, namer("neon") as never).desks.flatMap((d) => d.lines.map((l) => l.line.key as string));
    if (m.tiers.some((x) => x.level >= 3)) assert.ok(keys.some((k) => /^nv\.neon\.(crash|hype)\.[34]$/.test(k)), `seed ${seed}: a big outburst is said`);
  }
  assert.ok(tiers > 0, "some night fills a meter");
});

test("giga is a quip for good news, never for bad", async () => {
  const { buildScript, leadPair } = await import("../src/ui/nightScript.ts");
  const giga = new Set(["nv.neon.r.mega.5", "nv.neon.r.shock.4", "nv.neon.r.nail.4", "nv.neon.r.win.4", "nv.neon.r.leadflip.3", "nv.neon.r.flip24.2"]);
  let said = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 13, 17, 19, 23]) {
    const n = night(seed, 6);
    const fav = leadPair(n)[1];
    const s = buildScript(n, namer("neon") as never);
    for (const m of s.moments) {
      if (!m.line || !giga.has(m.line.key as string)) continue;
      said++;
      assert.equal(m.party, fav, `seed ${seed}: giga on party ${m.party}, not ${fav}`);
    }
  }
  assert.ok(said > 0, "some good call is greeted with giga");
});

test("renamed hosts are called by their new names", async () => {
  const { buildScript } = await import("../src/ui/nightScript.ts");
  const { t } = await import("../src/i18n/core.ts");
  const s = buildScript(night(3), namer("studio", { h0: "Zed", h1: "Quill", h2: "Ivy" }) as never);
  const said = s.desks.flatMap((d) => d.lines.map((l) => t(l.line.key, l.line.vars)));
  assert.ok(said.some((x) => /Quill|Ivy/.test(x)), "the banter names the renamed hosts");
  assert.ok(!said.some((x) => /\{h\d\}/.test(x)), "no placeholder is left showing");
});
