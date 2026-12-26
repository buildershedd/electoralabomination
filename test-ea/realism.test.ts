// The app against history: a past election opens on its certified result, another country's on its own,
// and starting from one election and giving it the next one's candidates and mood lands nearer the next.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { Simulator } from "../src/engine/simulate.ts";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { PRES_TEMPLATES, templateSettings } from "../src/data/eras.ts";
import { US_RESULTS } from "../src/data/usResults.ts";
import { ABROAD, SEATS } from "../src/data/abroad.ts";
import { TEMPLATES } from "../src/data/templates.ts";
import { withTickets, emptyTicket } from "../src/engine/tickets.ts";
import { slateSettings, startsFrom } from "../src/state/slate.ts";
import { isoOf, setCustomPlaces } from "../src/data/regions.ts";
import { sanitize } from "../src/state/store.ts";
import { packSettings, unpackSettings } from "../src/state/share.ts";
import type { RunResult, Settings } from "../src/engine/types.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const past = (y: number, x: Partial<Settings> = {}) => ({ ...DEFAULT_SETTINGS, ...templateSettings(y), ...x }) as Settings;
const run = (s: Settings) => sim.run(withTickets(s));
const share = (r: RunResult, id: string) => r.votes[r.parties.findIndex((p) => p.id === id)] ?? 0;
const seats = (r: RunResult, id: string) => r.totals[r.parties.findIndex((p) => p.id === id)] ?? 0;
const two = (r: RunResult) => (100 * share(r, "D")) / (share(r, "D") + share(r, "R"));

test("every past election opens on its certified result, in both modes", () => {
  for (const t of PRES_TEMPLATES) {
    const real = US_RESULTS[t.year];
    const cast = Object.values(real).reduce((a, r) => a + r.v, 0);
    for (const advanced of [undefined, true]) {
      const r = run(past(t.year, { advanced }));
      for (const id of ["D", "R"]) {
        const want = Object.values(real).reduce((a, x) => a + (x[id] ?? 0) * x.v, 0) / cast;
        assert.ok(Math.abs(share(r, id) - want) < 0.1, `${t.year}${advanced ? " advanced" : ""} ${id}: ${share(r, id).toFixed(2)} against ${want.toFixed(2)}`);
      }
      for (const e of r.entities) {
        const x = real[e.id];
        if (!x) continue;
        for (const id of ["D", "R"]) {
          const got = e.shares[r.parties.findIndex((p) => p.id === id)];
          assert.ok(Math.abs(got - (x[id] ?? 0)) < 0.35, `${t.year} ${e.id} ${id}: ${got.toFixed(2)} against ${x[id]}`);
        }
      }
    }
  }
});

test("past elections have the electoral votes they had (each state winner-take-all)", () => {
  // 1960 as its states voted: Alabama's and Mississippi's electors split or went unpledged by their own rules
  const want: Record<number, [number, number]> = { 1932: [472, 59], 1940: [449, 82], 1952: [89, 442], 1960: [309, 220], 1968: [191, 302], 2000: [267, 271], 2008: [364, 174], 2012: [332, 206], 2016: [232, 306], 2020: [306, 232], 2024: [226, 312] };
  for (const [y, [d, r]] of Object.entries(want)) {
    const x = run(past(Number(y), { splitMeNe: false }));
    // (Maine and Nebraska whole: 2016 and 2020 gave Maine's second to the other side, 2020 and 2024 Omaha's)
    const slack = Number(y) >= 2016 ? 1 : 0;
    assert.ok(Math.abs(seats(x, "D") - d) <= slack && Math.abs(seats(x, "R") - r) <= slack, `${y}: ${seats(x, "D")}–${seats(x, "R")} against ${d}–${r}`);
  }
  assert.equal(run(past(1960)).totalSeats, 537);
  assert.equal(run(past(1968)).totalSeats, 538);
});

test("one election's candidates and mood, put on the one before it, land nearer the real result than nothing does", () => {
  const years = PRES_TEMPLATES.map((t) => t.year).sort((a, b) => a - b);
  const real = Object.fromEntries(years.map((y) => [y, two(run(past(y)))]));
  for (const advanced of [undefined, true]) {
    let still = 0;
    let moved = 0;
    for (let i = 1; i < years.length; i++)
      for (const [from, to] of [[years[i - 1], years[i]], [years[i], years[i - 1]]]) {
        const a = templateSettings(from)!;
        const b = templateSettings(to)!;
        const r = run(past(from, { advanced, tickets: { ...a.tickets, D: b.tickets!.D, R: b.tickets!.R }, mood: b.mood, incumbent: b.incumbent, running: b.running }));
        still += Math.abs(real[from] - real[to]);
        moved += Math.abs(two(r) - real[to]);
      }
    assert.ok(moved < 0.9 * still, `${advanced ? "advanced" : "simple"}: ${moved.toFixed(1)} against ${still.toFixed(1)}`);
  }
  // 2020 with 2024's candidates and mood goes to the Republicans, as 2024 did
  const b = templateSettings(2024)!;
  const r = run(past(2020, { tickets: { ...templateSettings(2020)!.tickets, D: b.tickets!.D, R: b.tickets!.R }, mood: b.mood, incumbent: b.incumbent, running: b.running }));
  assert.ok(seats(r, "R") > seats(r, "D"), `${seats(r, "R")}–${seats(r, "D")}`);
});

/** another country's election on its own map, as the gallery opens it */
function abroad(id: string, x: Partial<Settings> = {}): Settings {
  const t = TEMPLATES.find((q) => q.id === id)!;
  const places = ENTITIES.filter((e) => e.kind === "expanded" && isoOf(e.id) === t.iso).map((e) => e.id);
  const region = t.iso === "GBR" ? "uk" : t.iso === "DEU" ? "de" : "custom";
  if (region === "custom") setCustomPlaces(places);
  const at = { ...DEFAULT_SETTINGS, region, expanded: true, customPlaces: region === "custom" ? places : undefined } as Settings;
  const s = { ...at, ...slateSettings(id, at), ...x } as Settings;
  return { ...s, baseline: startsFrom(s) };
}

test("another country's parties, at home, open on that country's real result, in both modes", () => {
  for (const id of Object.keys(ABROAD))
    for (const advanced of [undefined, true]) {
      const r = run(abroad(id, { advanced }));
      for (const [party, want] of Object.entries(ABROAD[id].national)) assert.ok(Math.abs(share(r, party) - want) < 0.25, `${id}${advanced ? " advanced" : ""} ${party}: ${share(r, party).toFixed(2)} against ${want}`);
      assert.equal(share(r, "D") + share(r, "R"), 0, `${id}: no American votes`);
    }
});

test("list systems share out the seats the real parliaments did", () => {
  const near = (id: string, want: Record<string, number>, by: number) => {
    const r = run(abroad(id));
    for (const [p, n] of Object.entries(want)) assert.ok(Math.abs(seats(r, p) - n) <= by, `${id} ${p}: ${seats(r, p)} against ${n}`);
  };
  // the Bundestag of 2025 (its 630th seat is the Danish minority's), the Knesset of 2022, the Reichstag of July 1932
  near("de", { "de-cdu": 208, "de-afd": 152, "de-spd": 120, "de-gru": 85, "de-lin": 64, "de-bsw": 0, "de-fdp": 0 }, 1);
  near("il", { "il-likud": 32, "il-ya": 24, "il-rz": 14, "il-nu": 12, "il-shas": 11, "il-utj": 7, "il-yb": 6, "il-raam": 5, "il-hadash": 5 }, 1);
  near("weimar", { "wm-nsdap": 230, "wm-spd": 133, "wm-kpd": 89, "wm-z": 75, "wm-dnvp": 37 }, 4);
});

const pub = (p: string) => new URL(`../public/${p}`, import.meta.url);
const read = (p: string) => JSON.parse(readFileSync(pub(p), "utf8"));

test("the squeeze follows who can win where, and the voting system", () => {
  const uk = abroad("uk");
  const base = run(uk);
  const loose = run({ ...uk, majorEffect: 0 });
  const lists = run({ ...uk, system: "pr", threshold: 0 });
  const small = (r: RunResult) => share(r, "uk-ref") + share(r, "uk-ld") + share(r, "uk-grn");
  assert.ok(small(loose) > small(base) + 5, "without a squeeze the smaller parties grow");
  assert.ok(small(lists) > small(base) + 3, "lists squeeze them less than constituencies do");
  // the SNP is a contender in Scotland: it gains nothing there when the squeeze goes
  const sl = (r: RunResult) => r.entities.find((e) => e.id === "SL")!.shares[r.parties.findIndex((p) => p.id === "uk-snp")];
  assert.ok(sl(loose) < sl(base), `SNP in Scotland ${sl(loose).toFixed(1)} against ${sl(base).toFixed(1)}`);
  // Wallace could win the Deep South in 1968, not the North
  const y = run(past(1968, { majorEffect: 0 }));
  const w = (r: RunResult, id: string) => r.entities.find((e) => e.id === id)!.shares[r.parties.findIndex((p) => p.id === "AI")];
  const z = run(past(1968));
  assert.ok(w(y, "AL") < w(z, "AL") && w(y, "OH") > w(z, "OH"), "Wallace");
});

test("each slider does its job", () => {
  const us = { ...DEFAULT_SETTINGS, chamber: "president", system: "wta" } as Settings;
  const flat = run(us);
  const withD = (x: object, s: Partial<Settings> = {}) => run({ ...us, ...s, tickets: { D: { ...emptyTicket(), pres: { ...emptyTicket().pres, ...x } } } });
  const avg = { cha: 50, aura: 50, wealth: 50, name: 50, rep: 50 };
  const d = (r: RunResult) => share(r, "D") - share(flat, "D");
  assert.ok(Math.abs(d(withD({}))) < 1e-9, "an average candidate changes nothing");
  for (const k of ["cha", "aura", "wealth", "rep"] as const) {
    assert.ok(d(withD({ traits: { ...avg, [k]: 100 } })) > 0.05, `${k} up`);
    assert.ok(d(withD({ traits: { ...avg, [k]: 0 } })) < -0.05, `${k} down`);
  }
  // each step of money buys less; a scandal costs more than a clean record gains
  assert.ok(d(withD({ traits: { ...avg, wealth: 100 } })) < -d(withD({ traits: { ...avg, wealth: 0 } })));
  assert.ok(d(withD({ traits: { ...avg, rep: 100 } })) < -d(withD({ traits: { ...avg, rep: 0 } })));
  // name recognition scales the rest, for better and for worse
  assert.ok(d(withD({ traits: { ...avg, cha: 100, name: 100 } })) > d(withD({ traits: { ...avg, cha: 100, name: 20 } })));
  assert.ok(d(withD({ traits: { ...avg, rep: 0, name: 100 } })) < d(withD({ traits: { ...avg, rep: 0, name: 50 } })));
  // age
  assert.ok(d(withD({ years: 85 })) < d(withD({ years: 75 })) && d(withD({ years: 75 })) < 0);
  assert.ok(d(withD({ years: 28 })) < 0 && Math.abs(d(withD({ years: 50 }))) < 1e-9);
  // the mood falls on the party in power
  assert.ok(d(run({ ...us, incumbent: "D", mood: -80 })) < -1 && d(run({ ...us, incumbent: "R", mood: -80 })) > 1);
  assert.ok(Math.abs(d(run({ ...us, mood: -80 }))) < 1e-9, "nobody in power, nobody to blame");
  // no single slider is worth a landslide
  for (const advanced of [undefined, true]) for (const v of [0, 100]) {
    const r = withD({ traits: { cha: v, aura: v, wealth: v, name: v, rep: v } }, { advanced });
    assert.ok(Math.abs(d(r)) < 5, `all at ${v}: ${d(r).toFixed(1)}`);
  }
});

test("a preset's candidates come with their sliders, survive a link, and old links still open on the real result", () => {
  const s = sanitize(past(1932))!;
  assert.ok(s.tickets.R.pres.traits!.rep < 35 && s.tickets.R.pres.traits!.cha < 35, "Hoover's sliders start low");
  assert.equal(s.incumbent, "R");
  assert.ok(s.mood! < -50);
  const packed = packSettings(s);
  assert.ok(JSON.stringify(packed).length < 120, JSON.stringify(packed));
  const back = sanitize(unpackSettings(JSON.parse(JSON.stringify(packed))))!;
  assert.deepEqual(back.tickets, s.tickets);
  assert.equal(back.mood, s.mood);
  // changed sliders and a cleared mood keep too
  const t = { ...s, incumbent: "", mood: undefined, running: undefined, tickets: { ...s.tickets, R: { ...s.tickets.R, pres: { ...s.tickets.R.pres, traits: { ...s.tickets.R.pres.traits!, cha: 90 }, years: 61 } } } } as Settings;
  const u = sanitize(unpackSettings(JSON.parse(JSON.stringify(packSettings(t)))))!;
  assert.equal(u.tickets.R.pres.traits!.cha, 90);
  assert.equal(u.tickets.R.pres.years, 61);
  assert.equal(u.incumbent, "");
  // a save from before the sliders: names only
  const old = sanitize({ ...past(1932), mood: undefined, incumbent: undefined, running: undefined, baseline: "ideology", tickets: Object.fromEntries(Object.entries(s.tickets).map(([id, x]) => [id, { pres: { name: x.pres.name, home: x.pres.home, div: [0, 0, 0] }, vp: { name: x.vp.name, home: x.vp.home, div: [0, 0, 0] }, baked: true }])) })!;
  assert.ok(Math.abs(two(run(old)) - two(run(past(1932)))) < 1e-6);
});

test("Britain's, Germany's, Canada's, France's, Australia's, Japan's and South Korea's constituencies elect who they really did", { skip: !existsSync(pub("w/ukwk.json")) }, async () => {
  // the page's own loader, reading the data files from disk
  const g = globalThis as Record<string, unknown>;
  const kept = { fetch: g.fetch, document: g.document, location: g.location };
  g.document ??= { baseURI: "http://x/", querySelector: () => null, documentElement: { style: {} } };
  g.location ??= { href: "http://x/", hash: "", protocol: "http:", hostname: "x", pathname: "/" };
  g.fetch = async (u: string) => {
    const p = String(u).replace(/^https?:\/\/[^/]+\//, "").replace(/^\.\//, "").replace(/\?.*$/, "");
    return existsSync(pub(p)) ? { ok: true, status: 200, json: async () => read(p) } : { ok: false, status: 404, json: async () => null };
  };
  try {
    const gs = await import("../src/state/geostore.ts");
    const s2 = new Simulator(ENTITIES, BUILTIN_PARTIES);
    await gs.loadGeo();
    s2.geo = gs.geo;
    s2.plans = gs.provider;
    s2.realDistricts = gs.constituencies;
    const wait = () => new Promise((r) => setTimeout(r, 20));
    const settle = async (s: Settings) => {
      const places = s2.inPlay({ ...s, gov: undefined }).map((e) => e.id);
      for (let k = 0; k < 500; k++) {
        const left = places.filter((id) => !gs.getUnits(id));
        left.forEach((id) => gs.ensurePlace(id));
        gs.constituencies.count("EN");
        gs.constituencies.count("DE-BY");
        gs.constituencies.count("ON");
        gs.constituencies.count("FRIF");
        gs.constituencies.count("AUNS");
        for (const id of ["JP", "KR"]) if (places.includes(id)) gs.constituencies.count(id);
        if (!left.length && k > 5) break;
        await wait();
      }
      let r = s2.run(withTickets(s));
      for (let k = 0; k < 5; k++) {
        await wait();
        r = s2.run(withTickets(s));
      }
      return r;
    };
    const uk = await settle(abroad("uk"));
    const real: Record<string, number> = { "uk-lab": 412, "uk-con": 121, "uk-ld": 72, "uk-snp": 9, "uk-sf": 7, "uk-ref": 5, "uk-dup": 5, "uk-grn": 4, "uk-pc": 4, "uk-sdlp": 2, "uk-all": 1, "uk-uup": 1 };
    for (const [p, n] of Object.entries(real)) assert.ok(Math.abs(seats(uk, p) - n) <= 1, `${p}: ${seats(uk, p)} against ${n}`);
    // and the count is the country's: Labour's 9.7 million votes, England's among them
    const lab = uk.counted![uk.parties.findIndex((p) => p.id === "uk-lab")];
    assert.ok(Math.abs(lab / 9_708_716 - 1) < 0.01, `Labour's votes: ${Math.round(lab)}`);
    // Germany's constituencies alone, by the first votes
    const de = await settle(abroad("de", { system: "fptp", houseSize: 299 }));
    for (const [p, n] of Object.entries({ "de-cdu": 190, "de-afd": 46, "de-spd": 45, "de-gru": 12, "de-lin": 6 })) assert.ok(Math.abs(seats(de, p) - n) <= 2, `${p}: ${seats(de, p)} against ${n}`);
    // Canada's ridings, as they were won; some by a handful of votes
    const ca = await settle(abroad("ca"));
    assert.equal(ca.totalSeats, 343);
    for (const [p, n] of Object.entries({ "ca-lpc": 169, "ca-cpc": 144, "ca-bq": 22, "ca-ndp": 7, "ca-gpc": 1 })) assert.equal(seats(ca, p), n, p);
    // France's constituencies, each one's second round as it was run
    const fr = await settle(abroad("fr"));
    assert.equal(fr.totalSeats, 558);
    for (const [p, n] of Object.entries({ "fr-nfp": 176, "fr-ens": 146, "fr-rn": 142, "fr-lr": 65, "fr-oth": 29 })) assert.equal(seats(fr, p), n, p);
    // Australia's divisions, each one's count to its final two
    const au = await settle(abroad("au"));
    assert.equal(au.totalSeats, 150);
    for (const [p, n] of Object.entries({ "au-alp": 94, "au-coa": 43, "au-grn": 1, "au-oth": 12 })) assert.equal(seats(au, p), n, p);
    // Japan: 289 constituencies, and the lists of eleven blocks (one party's lists ran out of names in 2024, so others got three of its seats)
    const jp = await settle(abroad("jp"));
    assert.equal(jp.totalSeats, 465);
    for (const [p, n] of Object.entries({ "jp-ldp": 191, "jp-cdp": 148, "jp-ishin": 38, "jp-dpfp": 28, "jp-kom": 24, "jp-reiwa": 9, "jp-jcp": 8, "jp-sansei": 3 })) assert.ok(Math.abs(seats(jp, p) - n) <= 3, `${p}: ${seats(jp, p)} against ${n}`);
    // South Korea: 254 constituencies, and 46 list seats half linked to them
    const kr = await settle(abroad("kr"));
    assert.equal(kr.totalSeats, 300);
    for (const [p, n] of Object.entries({ "kr-dpk": 175, "kr-ppp": 108, "kr-rkp": 12, "kr-ref": 3, "kr-prog": 1 })) assert.ok(Math.abs(seats(kr, p) - n) <= 1, `${p}: ${seats(kr, p)} against ${n}`);
    // each constituency by its own vote, not only the totals
    for (const [r, id, tpl] of [[jp, "JP", "jp"], [kr, "KR", "kr"]] as const) {
      const { ids, local } = SEATS[tpl];
      const rows = local![id];
      const list = r.entities.find((e) => e.id === id)!.districts!;
      assert.equal(list.length, rows.length);
      const wrong = rows.filter((row, c) => {
        const shares = row.slice(0, ids.length);
        return r.parties[list[c].winner]?.id !== ids[shares.indexOf(Math.max(...shares))];
      }).length;
      assert.ok(wrong <= 1, `${id}: ${wrong} constituencies went to the wrong party`);
    }
    // with two votes, what's set on the country or on precincts moves the constituencies too, not only the lists
    const down = await settle(abroad("jp", { stateDiv: { JP: { "jp-ldp": -6 } } }));
    assert.ok(seats(down, "jp-ldp") < 150 && seats(down, "jp-cdp") > 165, `LDP ${seats(down, "jp-ldp")}, CDP ${seats(down, "jp-cdp")}`);
    const first = Array.from(gs.constituencies.assign("JP")!).flatMap((c, i) => (c === 0 ? [i] : []));
    const won = (r: RunResult) => r.parties[r.entities.find((e) => e.id === "JP")!.districts![0].winner].id;
    assert.equal(won(jp), "jp-cdp");
    const moved = await settle(abroad("jp", { precinctDiv: { JP: Object.fromEntries(first.map((i) => [i, { "jp-ldp": 25 }])) } }));
    assert.equal(won(moved), "jp-ldp");
    // Alberta's units are numbered by census division, its counties on the map otherwise: moving one by the
    // map moves the people the map shows in it
    gs.ensurePlace("AB");
    for (let k = 0; k < 200 && !(gs.getUnits("AB") && gs.getAdmin("AB")); k++) await wait();
    const u = gs.getUnits("AB")!;
    const ad = gs.getAdmin("AB")!;
    assert.ok(u.onMap, "Alberta's map is numbered its own way");
    ad.precincts.forEach((pr, pi) => pr.units.forEach((i) => assert.ok(u.onMap!.precinct[i] === pi ? u.onMap!.county[i] === pr.county : u.onMap!.precinct[i] < pi)));
  } finally {
    Object.assign(g, kept);
  }
});
