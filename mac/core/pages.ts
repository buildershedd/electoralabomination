// The screens beyond the settings and results, as plain lists of controls: parties, tickets, issues, coalitions,
// Simulate, the infobox, election night, the borders editor and the command line. A native front draws the items and
// sends back what was pressed; it holds no rules of its own. The Linux fronts use these (native/linux); the Mac app
// draws its own and ignores this file. Words come from the web app's catalogs.
import type { Simulator } from "../../src/engine/simulate.ts";
import { applyChanges, changesFor, dayKey, electorsAfter, goalMet, guessPuzzle, MAX_CHANGES, pastElection, runStates, settingsPuzzle, slotOf, spendPuzzle } from "../../src/engine/daily.ts";
import { getDay, setDay } from "../../src/state/daily.ts";
import { buildNight, nightAt, type Contest, type Night } from "../../src/engine/night.ts";
import { withTickets } from "../../src/engine/tickets.ts";
import { buildScript } from "../../src/ui/nightScript.ts";
import { ACCOUNT } from "../../src/ui/feed/accounts.ts";
import { buildFeed, type Post } from "../../src/ui/feed/script.ts";
import { placeName } from "../../src/i18n/core.ts";
import { weeklyAct, weeklyPage } from "./weekly-page.ts";
import type { RunResult, Settings, Ticket, Candidate } from "../../src/engine/types.ts";
import { able, answerTo, cabinetFrom, leaderPosts, minimalWinning, openingOffer, POSTS, ROUNDS, sharePosts, type Answer, type Offer } from "../../src/engine/government.ts";
import { OddsRunner } from "../../src/engine/odds.ts";
import { NIGHT_END } from "../../src/engine/night.ts";
import { agree, governmentLine, governmentOf, shorts } from "../../src/state/government.ts";
import { liveClock } from "../../src/ui/live/live.ts";
import { ideologicalOrder, plural } from "../../src/ui/util.ts";
import { fmt, num, pct, shownName, signed, ucfirst, type Vars } from "../../src/i18n/core.ts";

export type Opt = { value: string; label: string };
/** a face or party symbol to draw (core.ts) */
type Pic = import("./core.ts").Pic;
type Args = Record<string, string | number>;
export type Item =
  | { kind: "head"; text: string }
  | { kind: "note"; text: string; strong?: boolean }
  | { kind: "row"; label: string; values: string[]; color?: string; open?: string; place?: string; pic?: Pic }
  | { kind: "picture"; label: string; pic: Pic }
  /** a button that chooses a picture file: the front sends it back as a square JPEG data: address */
  | { kind: "image"; label: string; action: string; args?: Args }
  | { kind: "button"; label: string; action?: string; args?: Args; open?: string; copy?: string; disabled?: boolean }
  | { kind: "toggle"; label: string; value: boolean; action: string; args?: Args; color?: string }
  | { kind: "slider"; label: string; value: number; min: number; max: number; step: number; display: string; action: string; args?: Args }
  | { kind: "menu"; label: string; value: string; options: Opt[]; action: string; args?: Args }
  | { kind: "text"; label: string; value: string; action: string; args?: Args };
/** tick: act({type:"ui.tick", page}) every so many ms while the page is open; paint: the map takes the pointer */
export interface Page { id: string; title: string; back?: string; items: Item[]; tick?: number; paint?: boolean }

/** the app's own settings, kept by the native fronts: the language (with its script switches) and the layout */
export interface Prefs { lang: string; layout: string; pinyin?: boolean; zhNumerals?: boolean; inscription?: boolean; roman?: boolean; mapView?: string; otherLand?: boolean; clearMap?: boolean }
export const LAYOUT_IDS = ["theme", "mac", "ribbon", "classic", "ballot", "neo", "command"];

export interface Deps {
  prefs: () => Prefs;
  setPrefs: (p: Partial<Prefs>) => void;
  langs: { id: string; name: string }[];
  tr: (k: string, v?: Vars) => string;
  S: () => Settings;
  run: () => RunResult;
  act: (a: { type: string; [k: string]: unknown }) => unknown;
  parties: () => any;
  tickets: () => any;
  issues: () => any;
  ballot: () => any[];
  infobox: (title: string | null) => any;
  /** the picture that stands for a party in this race */
  pic: (party: string) => Pic | undefined;
  night: { build: (seed: number, miss: number) => unknown; at: (t: number) => any };
  sim: Simulator;
  borders: any;
  /** show this result on the map and in the figures instead of the scenario's own (null: the scenario's) */
  show: (run: RunResult | null, head?: { headline: string; sub: string }) => void;
  /** the night's count as a result, at a time */
  nightRun: (t: number) => RunResult;
}

const AXES = [
  { name: "axis.economy", lo: "axis.left", hi: "axis.right" },
  { name: "axis.foreign", lo: "axis.global", hi: "axis.national" },
  { name: "axis.culture", lo: "axis.progressive", hi: "axis.traditional" },
];
const SPEEDS = [1, 2, 4, 8, 16];
const chance = (n: number, of: number) => (!n ? "" : n < of ? pct(Math.min(99.9, Math.max(0.1, (n / of) * 100))) : pct(100, 0));
const round = (v: number) => Math.round(v * 100) / 100;

export function makePages(d: Deps) {
  const tr = d.tr;
  const slider = (label: string, value: number, min: number, max: number, step: number, action: string, args?: Args, display?: string): Item =>
    ({ kind: "slider", label, value: round(value), min, max, step, display: display ?? num(value, step < 1 ? (step < 0.1 ? 2 : 1) : 0), action, args });

  // ── parties ──────────────────────────────────────────────────────────────────
  function parties(): Page {
    const m = d.parties();
    const items: Item[] = [
      { kind: "menu", label: tr("tab.parties"), value: m.template, options: m.templates.map((x: any) => ({ value: x.id, label: x.label })), action: "template" },
    ];
    for (const p of [...m.parties].sort((a: any, b: any) => Number(b.onBallot) - Number(a.onBallot))) {
      items.push({ kind: "row", label: p.name, color: p.color, pic: p.pic, open: `party:${p.id}`, values: [p.onBallot ? (p.swing ? signed(p.swing, 1) : "") : tr("parties.off")] });
    }
    items.push({ kind: "button", label: tr("parties.add"), action: "ui.addParty" });
    return { id: "parties", title: tr("parties.q"), items };
  }
  function party(id: string): Page | null {
    const m = d.parties();
    const p = m.parties.find((x: any) => x.id === id);
    if (!p) return null;
    const a = { party: id };
    const colors = [p.color, ...m.colors.filter((c: string) => c !== p.color)];
    const items: Item[] = [
      { kind: "text", label: tr("ed.name"), value: p.name, action: "ui.party", args: { ...a, field: "name" } },
      { kind: "text", label: tr("ed.short"), value: p.short, action: "ui.party", args: { ...a, field: "short" } },
      { kind: "menu", label: tr("ed.colour"), value: p.color, options: colors.map((c: string) => ({ value: c, label: c })), action: "ui.party", args: { ...a, field: "color" } },
      { kind: "text", label: tr("ed.custom"), value: p.color, action: "ui.party", args: { ...a, field: "color" } },
      { kind: "toggle", label: tr("win.onBallot"), value: p.onBallot, action: "ballot", args: a },
      { kind: "toggle", label: tr("parties.major"), value: p.major, action: "major", args: a },
      slider(tr("parties.swingAria", { name: p.name }), p.swing, -50, 50, 0.5, "swing", a, signed(p.swing, 1)),
    ];
    if (m.advanced) items.push({ kind: "note", text: tr("ed.advNote") });
    else {
      AXES.forEach((x, k) => items.push(slider(`${tr(x.name)} (${tr(x.lo)} ↔ ${tr(x.hi)})`, p.pos[k], -3, 3, 0.25, "axis", { ...a, k }, signed(p.pos[k], 2))));
      items.push({ kind: "note", text: tr("ed.note") });
    }
    if (p.custom) items.push({ kind: "button", label: tr("ed.delete"), action: "ui.deleteParty", args: a });
    return { id: `party:${id}`, title: p.name, back: "parties", items };
  }

  // ── tickets ──────────────────────────────────────────────────────────────────
  function tickets(): Page {
    const m = d.tickets();
    const items: Item[] = [{ kind: "note", text: m.note }];
    if (m.preset) items.push({ kind: "note", text: m.preset });
    for (const p of m.parties)
      items.push({ kind: "row", label: p.name, color: p.color, pic: p.pic, open: `ticket:${p.id}`, values: [[p.ticket.pres.name, p.ticket.vp.name].filter(Boolean).map((n: string) => shownName(n)).join(" / ")] });
    return { id: "tickets", title: tr("tk.q"), items };
  }
  function ticket(id: string): Page | null {
    const m = d.tickets();
    const p = m.parties.find((x: any) => x.id === id);
    if (!p) return null;
    const items: Item[] = [];
    for (const role of ["pres", "vp"] as const) {
      const c = p.ticket[role];
      const a = (field: string) => ({ party: id, role, field });
      items.push({ kind: "head", text: tr(`tk.${role}`) });
      const face = role === "pres" ? p.pic : p.vpPic;
      if (face?.face) items.push({ kind: "picture", label: c.name, pic: face });
      items.push({ kind: "text", label: tr(`tk.${role}Ph`), value: c.name, action: "ui.ticket", args: a("name") });
      items.push({ kind: "menu", label: tr("tk.home"), value: c.home ?? "", options: [{ value: "", label: tr("tk.noHome") }, ...m.places.map((x: any) => ({ value: x.id, label: x.name }))], action: "ui.ticket", args: a("home") });
      items.push(slider(m.age.name, c.years, m.age.min, m.age.max, 1, "ui.ticket", a("years"), fmt(c.years)));
      items.push({ kind: "menu", label: tr("tk.sex"), value: c.sex ?? "", options: [{ value: "", label: tr("tk.unset") }, ...m.identity.sex.map((o: { value: string }) => ({ value: o.value, label: tr(o.value === "women" ? "tk.woman" : "tk.man") }))], action: "ui.ticket", args: a("sex") });
      if (m.advanced) items.push({ kind: "menu", label: tr("ex.dim.race"), value: c.race ?? "", options: [{ value: "", label: tr("tk.unset") }, ...m.identity.race], action: "ui.ticket", args: a("race") });
      for (const k of m.traits) items.push(slider(k.name, c.traits[k.id], 0, 100, 5, "ui.ticket", a(`trait.${k.id}`)));
      items.push({ kind: "note", text: tr(m.advanced ? "tk.idiv" : "tk.div"), strong: true });
      if (m.advanced) for (const i of m.issues) items.push(slider(`${i.name} (${i.lo} ↔ ${i.hi})`, c.idiv?.[i.id] ?? 0, -m.maxIdiv, m.maxIdiv, 0.1, "ui.ticket", a(`idiv.${i.id}`), signed(c.idiv?.[i.id] ?? 0, 1)));
      else AXES.forEach((x, k) => items.push(slider(`${tr(x.name)} (${tr(x.lo)} ↔ ${tr(x.hi)})`, c.div[k], -m.maxDiv, m.maxDiv, 0.05, "ui.ticket", a(`div.${k}`), signed(c.div[k], 2))));
    }
    return { id: `ticket:${id}`, title: p.name, back: "tickets", items };
  }
  function setTicket(party: string, role: "pres" | "vp", field: string, v: string | number) {
    const row = d.tickets().parties.find((x: any) => x.id === party);
    if (!row) return;
    const tk: Ticket = structuredClone(row.ticket);
    const c = tk[role] as Candidate & Record<string, any>;
    const [f, k] = field.split(".");
    if (f === "name") c.name = String(v).slice(0, 60);
    else if (f === "home") c.home = String(v) || null;
    else if (f === "years") c.years = Math.round(Number(v));
    else if (f === "sex" || f === "race") c[f] = (String(v) || undefined) as never;
    else if (f === "trait") c.traits = { ...c.traits!, [k]: Number(v) };
    else if (f === "idiv") c.idiv = { ...c.idiv, [k]: round(Number(v)) };
    else if (f === "div") c.div = c.div.map((x, i) => (i === Number(k) ? round(Number(v)) : x)) as Candidate["div"];
    d.act({ type: "ticket", party, value: tk, field: `${role}.${field}` });
  }

  // ── issues ───────────────────────────────────────────────────────────────────
  function issues(): Page {
    const m = d.issues();
    const items: Item[] = [
      { kind: "menu", label: tr("iss.q"), value: m.advanced ? "1" : "", options: [{ value: "", label: tr("iss.simple") }, { value: "1", label: tr("iss.advanced") }], action: "advanced" },
      { kind: "note", text: tr("iss.note") },
    ];
    if (!m.advanced) return { id: "issues", title: tr("iss.q"), items };
    items.push({ kind: "head", text: tr("iss.weightQ") }, { kind: "note", text: tr("iss.weightNote") });
    for (const i of m.issues) items.push(slider(i.era === null ? i.name : `${i.name} (${tr("iss.era", { p: num(i.era, 1) })})`, i.weight, 0, 3, 0.1, "issueWeight", { issue: i.id }, `×${num(i.weight, 1)}`));
    items.push({ kind: "head", text: tr("iss.stanceQ") });
    for (const p of m.parties) items.push({ kind: "row", label: p.name, color: p.color, open: `stances:${p.id}`, values: [] });
    items.push({ kind: "head", text: tr("iss.turnQ") }, { kind: "note", text: tr("iss.turnNote") }, { kind: "note", text: tr("iss.turnBase"), strong: true });
    for (const p of m.base) items.push(slider(p.name, p.value, 0, 2, 0.05, "baseTurnout", { party: p.id }, `×${num(p.value, 2)}`));
    for (const g of m.groups) {
      items.push({ kind: "note", text: g.name, strong: true });
      for (const c of g.rows) items.push(slider(c.name, c.value, 0, 2, 0.05, "groupTurnout", { cat: c.id }, `×${num(c.value, 2)}`));
    }
    items.push({ kind: "button", label: tr("iss.turnReset"), action: "resetTurnout" });
    return { id: "issues", title: tr("iss.q"), items };
  }
  function stances(id: string): Page | null {
    const m = d.issues();
    const p = m.parties.find((x: any) => x.id === id);
    if (!p) return null;
    const items: Item[] = m.issues.map((i: any, k: number) =>
      slider(`${i.name} (${i.lo} ↔ ${i.hi}) · ${tr("iss.default", { v: signed(p.defaults[k], 1) })}`, p.stances[k], -3, 3, 0.1, "stance", { party: id, issue: i.id }, signed(p.stances[k], 1)));
    if (p.custom) items.push({ kind: "button", label: tr("iss.reset"), action: "resetStances", args: { party: id } });
    return { id: `stances:${id}`, title: p.name, back: "issues", items };
  }

  // ── coalitions: the builder, the government that forms, and the talks ─────────
  let picked: string[] = [];
  let talks: { of: RunResult; offer: Offer; left: number; answers: Answer[]; end: "" | "done" | "short" | "fail" } | null = null;
  const seatedOf = (run: RunResult) => ideologicalOrder(run.parties).filter((j) => run.totals[j] > 0);
  const verdict = (seats: number, majority: number) => `${tr("co.seats", { n: seats })}: ${seats >= majority ? tr("co.enough", { x: seats - majority }) : tr("co.short", { x: majority - seats })}`;
  function coalition(): Page {
    const run = d.run();
    const order = seatedOf(run);
    const items: Item[] = [];
    if (d.S().chamber === "house" && order.length) {
      const g = governmentOf(run);
      items.push({ kind: "head", text: tr("gov.title") });
      if (g.kind === "alone") items.push({ kind: "note", text: tr("co.single", { party: ucfirst(plural(run.parties[g.lead])) }), strong: true });
      else {
        const line = [governmentLine(run, g), g.support.length ? tr("gov.support", { list: shorts(run, g.support) }) : "", g.kind !== "none" && g.failed.length ? tr("gov.failed", { list: shorts(run, g.failed) }) : ""];
        items.push({ kind: "note", text: line.filter(Boolean).join(" "), strong: true });
        if (g.members.length > 1) g.members.forEach((j, i) => items.push({ kind: "row", label: run.parties[j].name, color: run.parties[j].color, values: [tr("gov.posts", { n: g.posts[i] })] }));
        items.push({ kind: "button", label: tr("neg.button"), open: "talks" });
      }
    }
    items.push({ kind: "head", text: tr("co.title") }, { kind: "note", text: tr("co.note", { m: run.majority, n: run.totalSeats }) });
    for (const j of order) {
      const p = run.parties[j];
      items.push({ kind: "toggle", label: `${p.short} ${fmt(run.totals[j])}`, color: p.color, value: picked.includes(p.id), action: "ui.pick", args: { party: p.id } });
    }
    const sel = order.filter((j) => picked.includes(run.parties[j].id));
    if (sel.length) {
      items.push({ kind: "note", text: verdict(sel.reduce((a, j) => a + run.totals[j], 0), run.majority), strong: true });
      if (sel.length > 1) {
        const range = (k: number) => { const xs = sel.map((j) => run.parties[j].pos[k]); return Math.max(...xs) - Math.min(...xs); };
        const at = sel.map((j) => order.indexOf(j));
        items.push({ kind: "note", text: `${tr("co.spread", { e: num(range(0)), c: num(range(2)) })} ${tr(Math.max(...at) - Math.min(...at) === sel.length - 1 ? "co.connected" : "co.gap")}` });
      }
      items.push({ kind: "button", label: tr("co.clear"), action: "ui.pickSet", args: { set: "" } });
    }
    const best = minimalWinning(run.parties, run.totals, run.majority, order);
    if (best.length && best[0].set.length > 1) {
      items.push({ kind: "head", text: tr("co.suggest") });
      for (const c of best) items.push({ kind: "button", label: `${shorts(run, c.set)} · ${fmt(c.seats)}`, action: "ui.pickSet", args: { set: c.set.map((j) => run.parties[j].id).join(",") } });
    }
    return { id: "coalition", title: tr("co.title"), items };
  }
  function talksOf(run: RunResult) {
    if (talks?.of !== run) {
      const able_ = run.parties.map((_, j) => j).filter((j) => run.totals[j] > 0 && able(run.parties[j]));
      const largest = able_.reduce((a, j) => (run.totals[j] > run.totals[a] ? j : a), able_[0] ?? 0);
      talks = { of: run, offer: openingOffer(largest, run.parties, run.totals, run.majority), left: ROUNDS, answers: [], end: "" };
    }
    return talks;
  }
  function talksPage(): Page {
    const run = d.run();
    const { parties: ps, totals, majority } = run;
    const k = talksOf(run);
    const o = k.offer;
    const over = k.end === "done" || k.end === "fail";
    const ableNow = ideologicalOrder(ps).filter((j) => totals[j] > 0 && able(ps[j]));
    const items: Item[] = [
      { kind: "note", text: tr("neg.note", { n: POSTS, r: ROUNDS }) },
      { kind: "menu", label: tr("neg.lead"), value: String(o.lead), options: ableNow.map((j) => ({ value: String(j), label: ps[j].name })), action: "ui.lead" },
    ];
    const says = (a: Answer) => {
      if (a.yes) return tr("neg.yes");
      if (a.why === "with") return tr("neg.with", { party: ps[a.other].name });
      if (a.why === "posts") return tr("neg.more", { n: a.more });
      const x = AXES[a.axis];
      return tr("neg.toward", { way: `${tr(x.name)}, ${tr(a.dir > 0 ? x.hi : x.lo)}` });
    };
    for (const j of [o.lead, ...ableNow.filter((x) => x !== o.lead)]) {
      const lead = j === o.lead;
      const inn = lead || o.posts.has(j);
      const posts = lead ? leaderPosts(o) : (o.posts.get(j) ?? 0);
      if (lead) items.push({ kind: "row", label: `${ps[j].short} ${fmt(totals[j])}`, color: ps[j].color, values: [tr("gov.posts", { n: posts })] });
      else {
        items.push({ kind: "toggle", label: `${ps[j].short} ${fmt(totals[j])}`, color: ps[j].color, value: inn, action: "ui.invite", args: { party: j } });
        if (inn && !over) items.push(slider(tr("gov.posts", { n: posts }), posts, 1, POSTS - 1, 1, "ui.posts", { party: j }, fmt(posts)));
      }
      const said = k.answers.find((a) => a.party === j);
      if (inn && said) items.push({ kind: "note", text: `${ps[j].short}: ${says(said)}` });
    }
    const seats = totals[o.lead] + [...o.posts.keys()].reduce((a, j) => a + totals[j], 0);
    items.push({ kind: "note", text: verdict(seats, majority), strong: true }, { kind: "head", text: tr("neg.programme") });
    AXES.forEach((x, i) => items.push(slider(`${tr(x.name)} (${tr(x.lo)} ↔ ${tr(x.hi)})`, o.programme[i], -3, 3, 0.25, "ui.steer", { k: i }, signed(o.programme[i], 2))));
    items.push(over ? { kind: "button", label: tr("live.restart"), action: "ui.lead", args: { again: 1 } } : { kind: "button", label: tr("neg.offer", { n: k.left }), action: "ui.offer" });
    if (k.end) items.push({ kind: "note", text: tr(k.end === "done" ? "neg.done" : k.end === "short" ? "neg.short" : "neg.fail"), strong: true });
    return { id: "talks", title: tr("neg.button"), back: "coalition", items };
  }

  // ── Simulate ─────────────────────────────────────────────────────────────────
  let sim: { of: RunResult; size: number; runner: OddsRunner } | null = null;
  let simSize = 3;
  function simulate(): Page {
    const run = d.run();
    if (!sim || sim.of !== run || sim.size !== simSize) sim = { of: run, size: simSize, runner: new OddsRunner(run, d.S(), { size: simSize }) };
    const r = sim.runner;
    if (r.done < r.runs) r.step(100);
    const odds = r.result();
    const average = r.average();
    d.show(average);
    const pres = d.S().chamber === "president";
    const house = d.S().chamber === "house";
    const name = (j: number) => (pres && shownName(d.S().tickets[run.parties[j].id]?.pres.name.trim() ?? "")) || run.parties[j].name;
    const j = odds.wins.indexOf(Math.max(...odds.wins));
    const head = odds.hung > odds.wins[j] ? `${tr("ib.none")}: ${pct((odds.hung / odds.runs) * 100, 0)}` : tr("sim.head", { name: (pres && name(j) !== run.parties[j].name && name(j)) || plural(run.parties[j]), p: pct((odds.wins[j] / odds.runs) * 100, 0) });
    const items: Item[] = [
      { kind: "note", text: head, strong: true },
      { kind: "note", text: tr("sim.sub", { n: fmt(odds.runs) }) },
      slider(tr("sim.miss"), simSize, 0, 10, 0.5, "ui.simSize", undefined, num(simSize, 1)),
    ];
    const order = run.totals.map((_, x) => x).sort((a, b) => run.totals[b] - run.totals[a] || run.votes[b] - run.votes[a]);
    for (const x of order.filter((x) => odds.seats[x].hi > 0 || odds.wins[x] > 0 || run.totals[x] > 0).slice(0, 12)) {
      items.push({ kind: "row", label: name(x), color: run.parties[x].color, values: [fmt(Math.round(odds.seats[x].mean))] });
      const bits = [`${tr("sim.win")} ${chance(odds.wins[x], odds.runs) || "—"}`];
      if (house && odds.governs[x]) bits.push(`${tr("sim.lead")} ${chance(odds.governs[x], odds.runs)}`);
      bits.push(`${tr("sim.range")}: ${fmt(Math.round(odds.seats[x].lo))}–${fmt(Math.round(odds.seats[x].hi))}`);
      items.push({ kind: "note", text: bits.join(" · ") });
    }
    if (odds.tipping.length) items.push({ kind: "note", text: `${tr("sim.tip")} ${odds.tipping.slice(0, 3).map((x) => `${run.entities.find((e) => e.id === x.id)?.name ?? x.id} ${pct(x.share * 100, 0)}`).join(", ")}` });
    items.push({ kind: "button", label: tr("sim.back"), open: "" });
    return { id: "simulate", title: tr("sim.button"), items, tick: r.done < r.runs ? 60 : undefined };
  }

  // ── infobox ──────────────────────────────────────────────────────────────────
  let title: string | null = null;
  function infobox(): Page {
    const b = d.infobox(title);
    const items: Item[] = [
      { kind: "text", label: tr("ib.titleLabel"), value: b.title, action: "ui.title" },
      { kind: "note", text: `${b.date} · ${b.seatsLine}` },
      { kind: "note", text: b.neededLine },
    ];
    if (b.turnout) items.push({ kind: "row", label: tr("ib.turnout"), values: [b.turnout] });
    b.cols.forEach((c: any, i: number) => {
      items.push({ kind: "head", text: c.legend });
      items.push({ kind: "picture", label: c.party, pic: c.pic });
      for (const r of b.rows) if (r.cells[i]) items.push({ kind: "row", label: r.label, values: [r.cells[i]] });
    });
    items.push({ kind: "row", label: tr("ib.before"), values: [b.beforeName] }, { kind: "row", label: tr("ib.after"), values: [b.winner || tr("ib.none")] });
    items.push({ kind: "button", label: tr("ib.copy"), copy: b.wikitext });
    return { id: "infobox", title: tr("ib.dialog"), items };
  }

  // ── election night ───────────────────────────────────────────────────────────
  let night: { of: RunResult; t: number; playing: boolean; speed: number; seed: number; miss: number; last: number } | null = null;
  function nightPage(): Page {
    const run = d.run();
    if (!night || night.of !== run) {
      night = { of: run, t: 0, playing: false, speed: 4, seed: 1, miss: 0, last: 0 };
      d.night.build(1, 0);
    }
    const n = night;
    const now = d.night.at(n.t);
    const res = now.results;
    // the headline is the night's so far, never a result nobody has counted
    const lead = [...res.parties].sort((a: any, b: any) => b.seats - a.seats);
    const headline = now.won && now.winner >= 0 ? tr("nb.presWin", { who: res.parties[now.winner].name }) : n.t >= NIGHT_END ? tr("nb.noMajority", { m: fmt(res.majority) })
      : !lead[0]?.seats ? tr(n.playing || n.t > 0 ? "nb.waitingFirst" : "nb.standby") : lead.slice(0, 2).filter((p: any) => p.seats).map((p: any) => `${p.short} ${fmt(p.seats)}`).join(" · ");
    d.show(d.nightRun(n.t), { headline, sub: tr("nb.toWin", { n: fmt(res.majority) }) });
    const items: Item[] = [
      { kind: "note", text: `${tr("nb.clock", { time: now.clock })} · ${tr("nb.counted", { p: pct(now.share * 100, 0) })}`, strong: true },
      { kind: "button", label: tr(n.playing ? "nb.pause" : "nb.play"), action: "ui.play", disabled: n.t >= NIGHT_END },
      slider(tr("nb.time"), n.t, 0, NIGHT_END, 1, "ui.time", undefined, liveClock(n.t, false)),
      { kind: "menu", label: tr("nb.speed"), value: String(n.speed), options: SPEEDS.map((s) => ({ value: String(s), label: `${fmt(s)}×` })), action: "ui.speed" },
    ];
    for (const p of res.parties.filter((p: any) => p.onBallot && (p.seats > 0 || p.vote >= 1)).sort((a: any, b: any) => b.seats - a.seats))
      items.push({ kind: "row", label: p.name, color: p.color, pic: d.pic(p.id), values: [pct(p.vote, 1), fmt(p.seats)] });
    const seen = now.contests.filter((c: any) => c.status !== "open").sort((a: any, b: any) => (b.callAt ?? 1e9) - (a.callAt ?? 1e9));
    if (seen.length) items.push({ kind: "head", text: tr("nb.results") });
    for (const c of seen.slice(0, 14)) {
      const lead = c.lead >= 0 ? res.parties[c.lead] : null;
      const what = c.status === "called" ? tr("nb.projected") : c.status === "close" ? tr("nb.tooClose") : c.r > 0 ? tr("nb.in", { p: pct(c.r * 100, 0) }) : tr("nb.legendCounting");
      items.push({ kind: "row", label: c.name, color: c.status === "called" ? lead?.color : undefined, values: [c.r > 0 && lead ? `${lead.short} +${pct(c.margin * 100, 1)}` : "", what].filter(Boolean) });
    }
    items.push({ kind: "head", text: tr("nb.random") }, { kind: "note", text: tr("nb.randomNote") },
      slider(tr("nb.random"), n.miss, -10, 10, 0.5, "ui.miss", undefined, n.miss ? signed(n.miss, 1) : tr("nb.missNone")),
      { kind: "button", label: tr("nb.reroll"), action: "ui.reroll" }, { kind: "button", label: tr("nb.restart"), action: "ui.time", args: { restart: 1 } });
    return { id: "night", title: tr("nb.show"), items, tick: n.playing ? 500 : undefined };
  }

  // ── the borders editor ───────────────────────────────────────────────────────
  let bd: { focus: string; painting: boolean; dark: boolean } | null = null;
  const bdModel = () => JSON.parse(d.borders.bdModel());
  function bordersPage(): Page {
    if (!bd) {
      d.borders.bdOpen(false);
      bd = { focus: "", painting: false, dark: false };
    }
    const m = bdModel();
    if (!m) return { id: "borders", title: tr("bd.title"), items: [{ kind: "note", text: tr("map.failedTitle") }] };
    const districts = m.mode === "districts";
    const items: Item[] = [
      { kind: "menu", label: tr("map.region"), value: m.mode, options: [{ value: "states", label: tr("bd.modeStates") }, { value: "districts", label: tr("bd.modeDistricts") }], action: "ui.bdSet", args: { field: "mode" } },
    ];
    const tools: Opt[] = districts
      ? [{ value: "paint", label: tr("bd.paintDistrict") }, { value: "bucket", label: tr("bd.bucket") }, { value: "pick", label: tr("bd.pickDistrict") }]
      : [{ value: "paint", label: tr("bd.paint") }, { value: "precinct", label: tr("bd.precincts") }, { value: "fill", label: tr("bd.fill") }, { value: "bucket", label: tr("bd.bucket") }, { value: "pick", label: tr("bd.pick") }];
    items.push({ kind: "menu", label: "", value: m.tool, options: tools, action: "ui.bdSet", args: { field: "tool" } });
    items.push({ kind: "button", label: tr("bd.undo"), action: "ui.bdDo", args: { do: "undo" }, disabled: !m.canUndo }, { kind: "button", label: tr("bd.redo"), action: "ui.bdDo", args: { do: "redo" }, disabled: !m.canRedo });
    items.push({ kind: "button", label: tr("bd.apply"), action: "ui.bdApply", disabled: !m.dirty }, { kind: "button", label: tr("bd.cancel"), action: "ui.bdCancel" });
    if (districts) {
      const ds = m.districts;
      items.push({ kind: "note", text: tr("bd.dHelp") });
      items.push({ kind: "menu", label: tr("bd.dState"), value: ds.dState, options: ds.drawable.map((x: any) => ({ value: x.id, label: x.label })), action: "ui.bdSet", args: { field: "dState" } });
      if (!ds.drawable.length) items.push({ kind: "note", text: tr("bd.noDistricts") });
      if (ds.stale) items.push({ kind: "note", text: tr("bd.stale") });
      items.push({ kind: "menu", label: tr("bd.pickDistrict"), value: String(ds.dActive), options: ds.stats.map((x: any) => ({ value: String(x.d), label: x.name })), action: "ui.bdSet", args: { field: "dActive" } });
      if (ds.worst) items.push({ kind: "note", text: `${ds.worst} · ${ds.carried}`, strong: true });
      for (const x of ds.stats) {
        items.push({ kind: "row", label: x.name, color: x.color, values: [x.lean] });
        items.push({ kind: "note", text: [x.people, x.dev, x.compact, x.warn].filter(Boolean).join(" · ") });
      }
      items.push({ kind: "button", label: tr("bd.balance"), action: "ui.bdDo", args: { do: "balance" } }, { kind: "button", label: tr("bd.auto"), action: "ui.bdDo", args: { do: "auto" }, disabled: !ds.hasHand });
      items.push({ kind: "head", text: tr("bd.autoTitle") });
      items.push({ kind: "menu", label: tr("bd.autoParty"), value: String(ds.gmSide), options: [{ value: "1", label: ds.left }, { value: "-1", label: ds.right }], action: "ui.bdSet", args: { field: "gmSide" } });
      items.push(slider(ds.strength, ds.gmPct, 0, 100, 5, "ui.bdSet", { field: "gmPct" }, pct(ds.gmPct, 0)));
      items.push({ kind: "note", text: ds.autoNote }, { kind: "button", label: tr("bd.autoDraw"), action: "ui.bdDo", args: { do: "autoDraw" } });
    } else {
      items.push({ kind: "note", text: tr(m.tool === "precinct" ? "bd.pHelp" : "bd.help") });
      items.push({ kind: "menu", label: tr("bd.painting", { name: "" }).replace(/[\s:：]+$/, ""), value: m.active, options: [{ value: "", label: tr("bd.noState") }, ...m.states.map((x: any) => ({ value: x.id, label: x.name }))], action: "ui.bdSet", args: { field: "active" } });
      const st = m.states.find((x: any) => x.id === m.active);
      if (st) {
        items.push({ kind: "row", label: st.name, color: st.color, values: [st.seats] }, { kind: "note", text: [st.people, st.pieces].filter(Boolean).join(" · ") });
        items.push({ kind: "text", label: tr("bd.name"), value: st.name, action: "ui.bdRename", args: { id: st.id, field: "name" } });
        items.push({ kind: "text", label: tr("bd.short"), value: st.short, action: "ui.bdRename", args: { id: st.id, field: "short" } });
        items.push({ kind: "text", label: tr("bd.color"), value: st.color, action: "ui.bdColor", args: { id: st.id } });
        if (!st.added && st.relabeled) items.push({ kind: "button", label: tr("bd.ownLabel"), action: "ui.bdDo", args: { do: "ownLabel", id: st.id } });
        if (!st.dc) items.push({ kind: "menu", label: tr("bd.mergeInto"), value: "-", options: [{ value: "-", label: tr("bd.delete") }, { value: "", label: tr("bd.noState") }, ...m.states.filter((x: any) => x.id !== st.id && !x.dc).map((x: any) => ({ value: x.id, label: x.name }))], action: "ui.bdDelete", args: { id: st.id } });
      }
      items.push({ kind: "button", label: tr("bd.newState"), action: "ui.bdDo", args: { do: "newState" }, disabled: !m.canAdd });
      items.push({ kind: "toggle", label: m.seaText, value: m.sea, action: "ui.bdDo", args: { do: "sea" } });
      if (m.unassigned) items.push({ kind: "note", text: m.unassignedWarn }, { kind: "button", label: tr("bd.fillEmpty"), action: "ui.bdDo", args: { do: "fillEmpty" } });
      for (const x of m.deleted) items.push({ kind: "button", label: `${tr("bd.restore")}: ${x.name}`, action: "ui.bdDo", args: { do: "restore", id: x.id } });
      items.push({ kind: "button", label: tr("bd.reset"), action: "ui.bdDo", args: { do: "reset" }, disabled: !m.hasBorders });
    }
    return { id: "borders", title: tr("bd.title"), items, paint: true };
  }
  /** what the borders editor's map shows. The shapes are sent only when they changed (`key`): colours every time. */
  let shapes: { key: string; polys: number[][][]; ids: [number, number, number][] } | null = null;
  function bordersMap(have: string) {
    if (!bd) return null;
    const model = bdModel();
    const map = JSON.parse(d.borders.bdMap());
    if (!model || !map) return null;
    const districts = map.mode === "districts";
    const units = districts ? JSON.parse(d.borders.bdUnits()) : null;
    const focus = !districts && model.tool === "precinct" && bd.focus ? JSON.parse(d.borders.bdPrecincts(bd.focus)) : null;
    const key = districts ? `d|${units?.key ?? ""}` : `s|${map.key}|${focus?.home ?? ""}`;
    if (shapes?.key !== key) {
      const polys: number[][][] = [];
      const ids: [number, number, number][] = [];
      const geo = d.borders.geo();
      if (districts && units) units.polys.forEach((p: number[][][], unit: number) => { polys.push(p.flat()); ids.push([units.county[unit], -1, unit]); });
      else if (!districts) {
        const split = new Set<number>(map.split.map((x: any) => x.ci));
        const inFocus = new Set<number>(focus?.units.map((u: any) => u.ci) ?? []);
        geo.counties.forEach((c: any, ci: number) => {
          if (inFocus.has(ci) || split.has(ci)) return;
          polys.push(c.polys.flatMap((p: number[][][]) => p.map((r) => r.flat())));
          ids.push([ci, -1, -1]);
        });
        const seen = new Set<string>();
        for (const u of focus?.units ?? []) { polys.push(u.polys.flat()); ids.push([u.ci, u.k, -1]); seen.add(`${u.ci}|${u.k}`); }
        const homes = new Map<string, any>();
        for (const x of map.split) {
          if (seen.has(`${x.ci}|${x.k}`)) continue;
          let h = homes.get(x.home);
          if (!h) homes.set(x.home, (h = new Map(JSON.parse(d.borders.bdPrecincts(x.home))?.units.map((u: any) => [`${u.ci}|${u.k}`, u.polys]) ?? [])));
          const p = h.get(`${x.ci}|${x.k}`);
          if (p) { polys.push(p.flat()); ids.push([x.ci, x.k, -1]); }
        }
      }
      shapes = { key, polys, ids };
    }
    const pieces = new Map<string, string>(districts ? [] : map.split.map((x: any) => [`${x.ci}|${x.k}`, x.color]));
    const whole = districts ? null : d.borders.owners();
    const colors = shapes.ids.map(([ci, k, unit]) => {
      if (districts) return map.colors[map.assign[unit]] ?? "";
      if (k < 0) return map.fills[ci] || "";
      return pieces.get(`${ci}|${k}`) ?? (whole?.[ci] ? map.fills[ci] : "");
    });
    return { key: shapes.key, ...(have === shapes.key ? {} : { polys: shapes.polys, ids: shapes.ids }), colors, lines: map.lines, labels: map.labels };
  }
  /** the pointer on the borders map: "down", "move" (held) or "up", over county ci, precinct k or unit */
  function pointer(phase: string, ci: number, k: number, unit: number, x: number, y: number) {
    if (!bd) return false;
    const m = bdModel();
    if (!m) return false;
    const stroke = m.tool === "paint" || m.tool === "precinct";
    if (phase === "up") {
      if (bd.painting) d.borders.bdEnd();
      bd.painting = false;
      return true;
    }
    if (ci < 0 && unit < 0) return false;
    if (phase === "down") {
      // the precinct brush works on the state last clicked: a first click there brings its precincts up
      if (m.tool === "precinct" && m.mode === "states" && k < 0) {
        const home = d.borders.bdHomeOf(ci);
        if (home !== bd.focus) { bd.focus = home; return true; }
      }
      if (!stroke) { d.borders.bdClick(ci, k, unit, x, y); return true; }
      d.borders.bdBegin();
      bd.painting = true;
    }
    return bd.painting ? d.borders.bdPaint(ci, k, unit) : false;
  }
  function closeBorders() {
    if (!bd) return;
    d.borders.bdClose();
    bd = null;
    shapes = null;
  }

  // ── the command line (the Command layout) ────────────────────────────────────
  let log: string[] = [];
  let typed: string[] = [];
  let at = 0;
  const COMMANDS = ["help", "show", "get", "set", "parties", "swing", "ballot", "major", "name", "color", "pos", "tickets", "ticket", "clear", "again", "undo", "reset"];
  /** Tab: the command, setting, value or party the line is heading for, as far as it can only go one way */
  function complete(line: string): string {
    const words = line.split(/\s+/);
    const last = words[words.length - 1].toLowerCase();
    const cmd = words[0].toLowerCase();
    let pool: string[] = [];
    if (words.length === 1) pool = [...COMMANDS, ...menu().map((x) => x.id)];
    else if (cmd === "get" || cmd === "set") {
      if (words.length === 2) pool = controls().map((c: any) => c.action);
      else if (words.length === 3) pool = controls().find((c: any) => c.action.toLowerCase() === words[1].toLowerCase())?.options?.map((o: any) => o.value) ?? ["on", "off"];
    } else if (words.length === 2) pool = d.parties().parties.map((p: any) => p.id);
    else if (cmd === "ticket" && words.length === 3) pool = ["pres", "vp"];
    const hits = pool.filter((x) => x.toLowerCase().startsWith(last));
    if (!hits.length) return line;
    let common = hits[0];
    for (const h of hits) while (!h.toLowerCase().startsWith(common.toLowerCase())) common = common.slice(0, -1);
    words[words.length - 1] = common.length >= last.length ? common : words[words.length - 1];
    return words.join(" ") + (hits.length === 1 ? " " : "");
  }
  /** ↑ and ↓: what was typed before */
  function recall(dir: number): string {
    at = Math.max(0, Math.min(typed.length, at + dir));
    return typed[at] ?? "";
  }
  const controls = () => d.ballot().flatMap((s: any) => s.controls).filter((c: any) => c.kind !== "note");
  const shownValue = (c: any) => (c.kind === "toggle" ? (c.value ? "on" : "off") : String(c.value));
  function command(line: string): { open?: string } {
    const [cmd = "", ...args] = line.trim().split(/\s+/);
    if (!cmd) return {};
    typed = [...typed, line.trim()].slice(-100);
    at = typed.length;
    const out = (s: string) => log.push(s);
    out(`> ${line.trim()}`);
    const ps = () => d.parties().parties as any[];
    const partyOf = (id = "") => ps().find((p) => p.id.toLowerCase() === id.toLowerCase() || p.short.toLowerCase() === id.toLowerCase());
    const withParty = (f: (p: any) => void) => { const p = partyOf(args[0]); if (p) f(p); else out(tr("cli.noParty", { id: args[0] ?? "" })); };
    const rest = args.slice(1).join(" ");
    switch (cmd.toLowerCase()) {
      case "help": {
        out(tr("cli.helpHead"));
        for (const [c, k] of [["show", "cli.hShow"], ["get <name>", "cli.hGet"], ["set <name> <value>", "cli.hSet"], ["parties", "cli.hParties"], ["swing <id> <points>", "cli.hSwing"], ["ballot <id>", "cli.hBallot"], ["major <id>", "cli.hMajor"], ["name <id> <text>", "cli.hName"], ["color <id> #rrggbb", "cli.hColor"], ["pos <id> <e> <f> <c>", "cli.hPos"], ["tickets", "cli.hTickets"], ["ticket <id> pres|vp <name>", "cli.hTicket"], ["clear", "cli.hClear"]]) out(`  ${c}: ${tr(k)}`);
        out(`  again · undo · reset · ${menu().map((x) => x.id).join(" · ")}`);
        break;
      }
      case "show": out(tr("cli.showHead")); for (const c of controls()) out(`  ${c.action} = ${shownValue(c)}`); break;
      case "get": case "set": {
        const c = controls().find((x: any) => x.action.toLowerCase() === (args[0] ?? "").toLowerCase());
        if (!c) { out(tr("cli.noSetting", { name: args[0] ?? "", list: controls().map((x: any) => x.action).join(", ") })); break; }
        const values: string[] = c.options?.map((o: any) => o.value) ?? (c.kind === "toggle" ? ["on", "off"] : []);
        if (cmd.toLowerCase() === "get") { out(`${c.action} = ${shownValue(c)}`); if (values.length) out(tr("cli.choices", { list: values.join(", ") })); break; }
        if (c.kind === "slider") {
          const v = Number(rest);
          if (!rest || !(v >= c.min && v <= c.max)) { out(tr("cli.range", { name: c.action, lo: c.min, hi: c.max })); break; }
          d.act({ type: c.action, value: v });
        } else {
          const o = c.options?.find((o: any) => o.value.toLowerCase() === rest.toLowerCase() || o.label.toLowerCase() === rest.toLowerCase());
          const v = c.kind === "toggle" ? (rest === "on" ? true : rest === "off" ? false : null) : (o?.value ?? null);
          if (v === null) { out(tr("cli.badValue", { name: c.action, list: values.join(", ") })); break; }
          d.act({ type: c.action, value: v });
        }
        out(tr("cli.set", { name: c.action, value: rest }));
        break;
      }
      case "parties": out(tr("cli.partiesHead")); for (const p of ps()) out(`  ${p.id}  ${p.short}  ${p.name}  ${signed(p.swing, 1)}  ${p.pos.join(" ")}  ${p.color}${p.onBallot ? "" : `  (${tr("parties.off")})`}`); break;
      case "swing": withParty((p) => { const v = Number(args[1]); if (!(v >= -50 && v <= 50)) out(tr("cli.range", { name: "swing", lo: -50, hi: 50 })); else { d.act({ type: "swing", party: p.id, value: v }); out(tr("cli.set", { name: p.short, value: signed(v, 1) })); } }); break;
      case "ballot": case "major": withParty((p) => { d.act({ type: cmd.toLowerCase(), party: p.id }); const now = ps().find((x) => x.id === p.id); out(tr("cli.set", { name: `${p.short} ${cmd}`, value: (cmd.toLowerCase() === "ballot" ? now.onBallot : now.major) ? "on" : "off" })); }); break;
      case "name": withParty((p) => { if (!rest) out(tr("cli.needText")); else { d.act({ type: "party", party: p.id, value: { name: rest, plural: null } }); out(tr("cli.set", { name: p.id, value: rest })); } }); break;
      case "color": withParty((p) => { if (!/^#[0-9a-f]{6}$/i.test(rest)) out(tr("cli.badValue", { name: "color", list: "#rrggbb" })); else { d.act({ type: "party", party: p.id, value: { color: rest.toLowerCase(), colorDark: null } }); out(tr("cli.set", { name: p.short, value: rest })); } }); break;
      case "pos": withParty((p) => { const v = args.slice(1).map(Number); if (v.length !== 3 || v.some((x) => !(x >= -3 && x <= 3))) out(tr("cli.range", { name: "pos", lo: -3, hi: 3 })); else { v.forEach((x, k) => d.act({ type: "axis", party: p.id, k, value: x })); out(tr("cli.set", { name: p.short, value: v.join(" ") })); } }); break;
      case "tickets": for (const p of d.tickets().parties) out(`  ${p.id}: ${p.ticket.pres.name} / ${p.ticket.vp.name}`); break;
      case "ticket": withParty((p) => { const role = args[1] === "vp" ? "vp" : "pres"; const name = args.slice(2).join(" "); if (!name) out(tr("cli.needText")); else { setTicket(p.id, role, "name", name); out(tr("cli.set", { name: `${p.short} ${role}`, value: name })); } }); break;
      case "clear": log = []; break;
      case "again": d.act({ type: "resimulate" }); break;
      case "undo": d.act({ type: "undo" }); break;
      case "reset": d.act({ type: "reset" }); break;
      default:
        if (menu().some((x) => x.id === cmd.toLowerCase())) return { open: cmd.toLowerCase() };
        out(tr("cli.unknown", { cmd }));
    }
    log = log.slice(-200);
    return {};
  }
  function commandPage(): Page {
    const items: Item[] = [{ kind: "note", text: log.length ? log.join("\n") : tr("cli.welcome") }, { kind: "text", label: tr("cli.prompt"), value: "", action: "ui.command" }];
    return { id: "command", title: tr("cli.prompt"), items };
  }

  // ── settings ─────────────────────────────────────────────────────────────────
  /** layouts: false where the front has only one (the terminal) */
  function settings(layouts: boolean): Page {
    const p = d.prefs();
    const flag = (key: "pinyin" | "zhNumerals" | "inscription" | "roman", label: string): Item =>
      ({ kind: "toggle", label: tr(label), value: !!p[key], action: "ui.pref", args: { key } });
    const items: Item[] = [{ kind: "menu", label: tr("disp.language"), value: p.lang, options: d.langs.map((l) => ({ value: l.id, label: l.name })), action: "ui.pref", args: { key: "lang" } }];
    if (p.lang === "zh") items.push(flag("pinyin", "disp.pinyin"), flag("zhNumerals", "disp.zhNum"));
    if (p.lang === "la") items.push(flag("inscription", "disp.latinSpell"), flag("roman", "disp.romanNum"));
    if (layouts) items.push({ kind: "menu", label: tr("prefs.layout"), value: p.layout, options: LAYOUT_IDS.map((id) => ({ value: id, label: tr(`lay.${id}`) })), action: "ui.pref", args: { key: "layout" } });
    return { id: "settings", title: tr("prefs.title"), items };
  }

  // ── which page, and what its controls do ─────────────────────────────────────
  // ── set up: the ballot's questions one at a time, as the web app's wizard asks them ──
  function setup(at: string): Page | null {
    const sections = d.ballot() as any[];
    const n = Math.max(0, Math.min(sections.length - 1, Number(at) || 0));
    const s = sections[n];
    if (!s) return null;
    const items: Item[] = [{ kind: "head", text: s.title }];
    for (const c of s.controls) {
      if (c.kind === "note") items.push({ kind: "note", text: c.text });
      else if (c.kind === "toggle") items.push({ kind: "toggle", label: c.label, value: c.value, action: c.action });
      else if (c.kind === "slider") items.push({ kind: "slider", label: c.label, value: c.value, min: c.min, max: c.max, step: c.step, display: c.display, action: c.action });
      else items.push({ kind: "menu", label: c.label ?? s.caption, value: c.value, options: c.options, action: c.action });
    }
    if (n < sections.length - 1) items.push({ kind: "button", label: tr("wiz.next"), open: `setup:${n + 1}` });
    return { id: `setup:${n}`, title: tr("wiz.title"), back: n ? `setup:${n - 1}` : undefined, items };
  }

  function menu(): { id: string; label: string }[] {
    const s = d.S();
    return [
      { id: "parties", label: tr("tab.parties") },
      ...(s.chamber === "president" ? [{ id: "tickets", label: tr("tk.cards") }] : []),
      { id: "issues", label: tr("tab.issues") },
      { id: "coalition", label: tr("co.title") },
      { id: "simulate", label: tr("sim.button") },
      { id: "infobox", label: tr("ib.dialog") },
      ...(s.chamber === "president" && !s.primary ? [{ id: "night", label: tr("nb.show") }, { id: "feed", label: tr("feed.title") }] : []),
      { id: "daily", label: tr("daily.title") },
      { id: "weekly", label: tr("wk.title") },
      { id: "borders", label: tr("bd.button") },
      { id: "settings", label: tr("prefs.title") },
    ];
  }
  // ── the daily challenge ──────────────────────────────────────────────────────
  let daily: { day: string; tab: string; spend: ReturnType<typeof spendPuzzle>; guess: ReturnType<typeof guessPuzzle> } | null = null;
  const nameOf = (s: Settings, party: string) => shownName(s.tickets[party]?.pres.name.trim() ?? "") || party;
  const said = (code: string, s: Settings): string => {
    const [kind, a, ...rest] = code.split(":");
    const b = rest.join(":");
    if (kind === "mood") return tr("daily.mood", { v: signed(Number(a), 0) });
    if (kind === "vp") return tr("daily.mate", { party: s.parties.find((p) => p.id === a)?.short ?? a, name: shownName(b) });
    if (kind === "home") return tr("daily.home", { name: nameOf(s, a), state: placeName(b, b) });
    if (kind === "turnout") return tr(b === "0.5" ? "daily.half" : "daily.more", { group: tr(`ex.cat.${a}`) });
    return tr(b === "0" ? "daily.off" : "daily.double", { issue: tr(`iss.${a}`) });
  };
  function dailyPage(): Page {
    const day = dayKey();
    if (daily?.day !== day) daily = { day, tab: "spend", spend: spendPuzzle(d.sim, day), guess: guessPuzzle(d.sim, day) };
    const kept = getDay(day);
    const items: Item[] = [{ kind: "menu", label: tr("daily.title"), value: daily.tab, options: [{ value: "spend", label: tr("daily.spend") }, { value: "settings", label: tr("daily.change") }, { value: "guess", label: tr("daily.guess") }], action: "ui.dailyTab" }];
    if (daily.tab === "spend") {
      const { run, party, settings, sale, year, par } = daily.spend;
      const points = kept.spend?.points ?? {};
      const used = Object.values(points).reduce((a, b) => a + b, 0);
      const have = electorsAfter(run, party, points);
      items.push({ kind: "head", text: tr("daily.goalWin", { name: nameOf(settings, party), year: String(year) }) });
      items.push({ kind: "note", text: `${fmt(have)} / ${tr("seat.toWin", { n: run.majority })} · ${tr("daily.used", { n: used })} · ${tr("daily.par", { n: par })}${have >= run.majority ? ` · ${tr("daily.solved")}` : ""}`, strong: true });
      for (const x of sale) items.push(slider(`${placeName(x.id, x.name)} (${fmt(x.electors)}, ${signed(-x.behind, 1)})`, points[x.id] ?? 0, 0, Math.max(20, x.cost + 5), 1, "ui.spend", { state: x.id }));
    } else if (daily.tab === "settings") {
      const goal = settingsPuzzle(day);
      const base = pastElection(goal.year);
      const picks = kept.settings?.picks ?? [];
      const run = runStates(d.sim, applyChanges(base, picks));
      const name = nameOf(base, goal.party);
      const state = goal.state ? placeName(goal.state, run.entities.find((e) => e.id === goal.state)?.name ?? goal.state) : "";
      items.push({ kind: "head", text: goal.state ? tr("daily.goalFlip", { name, state, year: String(goal.year) }) : tr("daily.goalWin", { name, year: String(goal.year) }) });
      items.push({ kind: "note", text: `${tr("daily.moves", { n: picks.length, of: MAX_CHANGES })} · ${tr(goalMet(run, goal) ? "daily.solved" : "daily.notYet")}`, strong: true });
      const all = changesFor(goal.year);
      for (let i = 0; i < Math.min(MAX_CHANGES, picks.length + 1); i++)
        items.push({ kind: "menu", label: `${tr("daily.change")} ${i + 1}`, value: picks[i] ?? "", options: [{ value: "", label: "—" }, ...all.filter((c) => c === picks[i] || !picks.some((p) => slotOf(p) === slotOf(c))).map((c) => ({ value: c, label: said(c, base) }))], action: "ui.change", args: { i } });
      const mine = run.parties.findIndex((p) => p.id === goal.party);
      const at = run.entities.find((e) => e.id === goal.state);
      items.push({ kind: "row", label: at ? state : name, values: [at ? signed(at.shares[mine] - Math.max(...at.shares.filter((_, j) => j !== mine)), 1) : fmt(run.totals[mine])] });
    } else {
      const g = daily.guess;
      const base = pastElection(g.year);
      const picks = kept.guess?.picks ?? {};
      const score = kept.guess?.score;
      items.push({ kind: "head", text: tr("daily.carries") }, { kind: "note", text: String(g.year) });
      for (const c of g.changes) items.push({ kind: "note", text: said(c, base) });
      for (const x of g.states) {
        const name = placeName(x.id, x.name);
        if (score !== undefined) items.push({ kind: "row", label: name, values: [`${picks[x.id] === x.winner ? "✓" : "✗"} ${nameOf(base, x.winner)}`] });
        else items.push({ kind: "menu", label: name, value: picks[x.id] ?? "", options: [{ value: "", label: "—" }, { value: "D", label: nameOf(base, "D") }, { value: "R", label: nameOf(base, "R") }], action: "ui.guess", args: { state: x.id } });
      }
      if (score !== undefined) items.push({ kind: "note", text: tr("daily.score", { n: score, of: g.states.length }), strong: true });
      else items.push({ kind: "button", label: tr("daily.lock"), action: "ui.lock", disabled: g.states.some((x) => !picks[x.id]) });
    }
    return { id: "daily", title: tr("daily.title"), items };
  }

  // ── the election night feed ──────────────────────────────────────────────────
  let feed: { of: RunResult; night: Night; posts: Post[]; t: number; playing: boolean; speed: number; results: boolean; last: number } | null = null;
  function feedPage(): Page {
    const run = d.run();
    const s = d.S();
    const who = (j: number) => shownName(s.tickets[run.parties[j]?.id]?.pres.name.trim() ?? "") || run.parties[j]?.name || "";
    const places = new Map(run.entities.map((e) => [e.id, e.name]));
    const placeOf = (c: Contest) => `${placeName(c.place, places.get(c.place) ?? c.place)}${c.district === null ? "" : ` ${fmt(c.district + 1)}`}`;
    if (!feed || feed.of !== run) {
      const eff = withTickets(s);
      const night = buildNight({ run, settings: eff, entities: d.sim.nightEntities(s), homeOf: (id) => d.sim.homeOf(id), seed: 1, miss: 0, errors: true });
      const script = buildScript(night, { place: placeOf, who, anchor: "", clock: (t) => liveClock(t, false), pct: (f) => pct(f * 100, 0), pts: (f) => num(f * 100, 1), list: (x) => x.join(", ") });
      feed = { of: run, night, posts: buildFeed(night, script), t: 0, playing: false, speed: 4, results: false, last: 0 };
    }
    const f = feed;
    const contests = new Map(f.night.contests.map((c) => [c.id, c]));
    const now = nightAt(f.night, Math.floor(f.t));
    const items: Item[] = [
      { kind: "note", text: `${liveClock(Math.floor(f.t), false)} · ${f.night.pair.map((j) => `${who(j)} ${fmt(now.ev[j])}`).join(" · ")}`, strong: true },
      { kind: "button", label: tr(f.playing ? "nb.pause" : "nb.play"), action: "ui.feedPlay", disabled: f.t >= NIGHT_END },
      slider(tr("nb.time"), f.t, 0, NIGHT_END, 1, "ui.feedTime", undefined, liveClock(Math.floor(f.t), false)),
      { kind: "menu", label: tr("nb.speed"), value: String(f.speed), options: SPEEDS.map((x) => ({ value: String(x), label: `${fmt(x)}×` })), action: "ui.feedSpeed" },
      { kind: "toggle", label: tr("feed.results"), value: f.results, action: "ui.feedResults" },
    ];
    for (const p of f.posts.filter((p) => p.at <= f.t && (!f.results || p.who === "desk")).slice(-30).reverse()) {
      const a = ACCOUNT.get(p.who)!;
      const c = p.contest ? contests.get(p.contest) : undefined;
      const text = tr(`fd.${p.key}`, { state: c ? placeOf(c) : "", who: p.party === undefined ? "" : who(p.party), ev: c?.ev ?? 0, m: f.night.majority });
      const to = p.to === undefined ? undefined : f.posts.find((x) => x.id === p.to);
      items.push({ kind: "note", text: `${a.name}  @${a.handle}  ${liveClock(Math.floor(p.at), false)}`, strong: true }, { kind: "note", text: to ? `${tr("feed.replying", { name: ACCOUNT.get(to.who)!.handle })}: ${text}` : text });
    }
    return { id: "feed", title: tr("feed.title"), items, ...(f.playing ? { tick: 500 } : {}) };
  }

  /** the page `id` as it stands; "" closes whatever was open */
  function page(id: string): Page | null {
    if (id !== "borders") closeBorders();
    if (id !== "simulate" && id !== "night") d.show(null);
    if (id !== "simulate") sim = null;
    if (id !== "night") night = null;
    if (id !== "feed") feed = null;
    const [kind, arg = ""] = id.split(":");
    const make: Record<string, () => Page | null> = {
      parties, party: () => party(arg), tickets, ticket: () => ticket(arg), issues, stances: () => stances(arg),
      coalition, talks: talksPage, simulate, infobox, night: nightPage, daily: dailyPage, feed: feedPage, borders: bordersPage, command: commandPage,
      settings: () => settings(arg !== "plain"),
      setup: () => setup(arg),
      weekly: () => weeklyPage(),
    };
    return make[kind]?.() ?? null;
  }
  /** a control's action. Returns the page to go to, where it asks for one. */
  function act(a: { type: string; value?: unknown; [k: string]: unknown }): { open?: string; text?: string } {
    const v = a.value;
    const run = () => d.run();
    switch (a.type) {
      case "ui.pref": d.setPrefs({ [String(a.key)]: v }); return {};
      case "ui.wk": weeklyAct(a); return {};
      case "ui.dailyTab": if (daily) daily.tab = String(v); return {};
      case "ui.spend": {
        if (!daily) return {};
        const { run: r, party } = daily.spend;
        const was = getDay(daily.day).spend;
        const points = { ...was?.points, [String(a.state)]: Math.max(0, Math.round(Number(v))) };
        if (!points[String(a.state)]) delete points[String(a.state)];
        const used = Object.values(points).reduce((x, y) => x + y, 0);
        const win = electorsAfter(r, party, points) >= r.majority;
        setDay(daily.day, { spend: { points, won: win ? Math.min(used, was?.won ?? used) : was?.won } });
        return {};
      }
      case "ui.change": {
        if (!daily) return {};
        const was = getDay(daily.day).settings;
        const picks = [...(was?.picks ?? [])];
        if (v) picks[Number(a.i)] = String(v);
        else picks.splice(Number(a.i), 1);
        const goal = settingsPuzzle(daily.day);
        const met = picks.length > 0 && goalMet(runStates(d.sim, applyChanges(pastElection(goal.year), picks)), goal);
        setDay(daily.day, { settings: { picks, won: met ? Math.min(picks.length, was?.won ?? picks.length) : was?.won } });
        return {};
      }
      case "ui.guess": {
        if (!daily) return {};
        const was = getDay(daily.day).guess;
        setDay(daily.day, { guess: { picks: { ...was?.picks, [String(a.state)]: String(v) as "D" | "R" } } });
        return {};
      }
      case "ui.lock": {
        if (!daily) return {};
        const picks = getDay(daily.day).guess?.picks ?? {};
        setDay(daily.day, { guess: { picks, score: daily.guess.states.filter((x) => picks[x.id] === x.winner).length } });
        return {};
      }
      case "ui.feedPlay": if (feed) { feed.playing = !feed.playing; feed.last = Date.now(); } return {};
      case "ui.feedTime": if (feed) feed.t = Number(v); return {};
      case "ui.feedSpeed": if (feed) feed.speed = Number(v); return {};
      case "ui.feedResults": if (feed) feed.results = !!v; return {};
      case "ui.addParty": return { open: `party:${(d.act({ type: "addParty" }) as { id: string }).id}` };
      case "ui.deleteParty": d.act({ type: "deleteParty", party: a.party }); return { open: "parties" };
      case "ui.party": {
        const f = String(a.field);
        const s = String(v).trim();
        if (!s || (f === "color" && !/^#[0-9a-f]{6}$/i.test(s))) return {};
        const q = f === "name" ? { name: s.slice(0, 60), plural: null } : f === "short" ? { short: s.slice(0, 8) } : { color: s.toLowerCase(), colorDark: null };
        d.act({ type: "party", party: a.party, value: q });
        return {};
      }
      case "ui.ticket": setTicket(String(a.party), a.role as "pres" | "vp", String(a.field), v as string | number); return {};
      case "ui.pick": picked = picked.includes(String(a.party)) ? picked.filter((x) => x !== a.party) : [...picked, String(a.party)]; return {};
      case "ui.pickSet": picked = String(a.set) ? String(a.set).split(",") : []; return {};
      case "ui.lead": {
        const k = talksOf(run());
        agree(run(), null);
        const lead = a.again ? k.offer.lead : Number(v);
        talks = { of: run(), offer: openingOffer(lead, run().parties, run().totals, run().majority), left: ROUNDS, answers: [], end: "" };
        return {};
      }
      case "ui.invite": case "ui.posts": case "ui.steer": {
        const k = talksOf(run());
        const o = k.offer;
        if (k.end === "done" || k.end === "fail") return {};
        if (a.type === "ui.invite") {
          const j = Number(a.party);
          const partners = o.posts.has(j) ? [...o.posts.keys()].filter((x) => x !== j) : [...o.posts.keys(), j];
          const share = sharePosts([o.lead, ...partners].map((x) => run().totals[x]));
          k.answers = k.answers.filter((x) => x.party !== j);
          k.offer = { ...o, posts: new Map(partners.map((x, i) => [x, share[i + 1]])) };
        } else if (a.type === "ui.posts") {
          const j = Number(a.party);
          const most = (o.posts.get(j) ?? 1) + leaderPosts(o) - 1;
          k.offer = { ...o, posts: new Map(o.posts).set(j, Math.max(1, Math.min(most, Math.round(Number(v))))) };
        } else {
          k.offer = { ...o, programme: o.programme.map((x, i) => (i === Number(a.k) ? Number(v) : x)) as Offer["programme"] };
        }
        k.end = "";
        return {};
      }
      case "ui.offer": {
        const k = talksOf(run());
        const { parties: ps, totals, majority } = run();
        const said = [k.offer.lead, ...k.offer.posts.keys()].map((j) => answerTo(k.offer, j, ps, totals));
        const cabinet = said.every((x) => x.yes) ? cabinetFrom(k.offer, ps, totals, majority) : null;
        k.answers = said;
        k.left--;
        if (cabinet) agree(run(), cabinet);
        k.end = cabinet ? "done" : k.left <= 0 ? "fail" : said.every((x) => x.yes) ? "short" : "";
        return {};
      }
      case "ui.simSize": simSize = Math.max(0, Math.min(10, Number(v))); return {};
      case "ui.title": title = String(v).trim() || null; return {};
      case "ui.play": if (night) { night.playing = !night.playing; night.last = Date.now(); } return {};
      case "ui.time": if (night) { night.t = a.restart ? 0 : Math.max(0, Math.min(NIGHT_END, Number(v))); if (a.restart) night.playing = false; } return {};
      case "ui.speed": if (night) night.speed = Number(v); return {};
      case "ui.miss": case "ui.reroll": {
        if (!night) return {};
        if (a.type === "ui.miss") night.miss = Number(v);
        else night.seed++;
        Object.assign(night, { t: 0, playing: false });
        d.night.build(night.seed, night.miss);
        return {};
      }
      case "ui.tick":
        if (feed?.playing) {
          const now = Date.now();
          feed.t = Math.min(NIGHT_END, feed.t + Math.min(1, (now - feed.last) / 1000) * feed.speed);
          feed.last = now;
          if (feed.t >= NIGHT_END) feed.playing = false;
        }
        if (night?.playing) {
          const now = Date.now();
          night.t = Math.min(NIGHT_END, night.t + Math.min(1, (now - night.last) / 1000) * night.speed);
          night.last = now;
          if (night.t >= NIGHT_END) night.playing = false;
        }
        return {};
      case "ui.bdSet": {
        const f = String(a.field);
        d.borders.bdSet(JSON.stringify({ [f]: f === "dActive" || f === "gmSide" || f === "gmPct" ? Number(v) : v }));
        return {};
      }
      case "ui.bdDo": d.borders.bdDo(JSON.stringify({ type: a.do, id: a.id })); return {};
      case "ui.bdRename": {
        const m = bdModel();
        const st = m?.states.find((x: any) => x.id === a.id);
        if (st) d.borders.bdDo(JSON.stringify({ type: "rename", id: a.id, name: a.field === "name" ? String(v) : st.name, short: a.field === "short" ? String(v) : st.short }));
        return {};
      }
      case "ui.bdColor": if (/^#[0-9a-f]{6}$/i.test(String(v))) d.borders.bdDo(JSON.stringify({ type: "color", id: a.id, color: String(v).toLowerCase() })); return {};
      case "ui.bdDelete": if (v !== "-") d.borders.bdDo(JSON.stringify({ type: "delete", id: a.id, into: v })); return {};
      case "ui.bdApply": d.borders.apply(); closeBorders(); return { open: "" };
      case "ui.bdCancel": closeBorders(); return { open: "" };
      case "ui.command": return command(String(v));
      case "ui.complete": return { text: complete(String(v)) };
      case "ui.recall": return { text: recall(Number(v)) };
      default: d.act(a); return {};
    }
  }
  return { menu, page, act, bordersMap, pointer };
}
