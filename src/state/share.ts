import { hasBorders } from "../engine/borders.ts";
// Share links carry only what differs from the defaults, under short keys, so a template
// is a few dozen characters instead of every party's name. Old `s-` links still open.
import type { PartyDef, Settings, Ticket, Vec3 } from "../engine/types.ts";
import { DEFAULT_SETTINGS } from "../engine/defaults.ts";
import { NATIVE, TEMPLATES, templateLeaders } from "../data/templates.ts";
import { CLIMATE } from "../data/candidates.ts";
import { TRAITS } from "../engine/candidates.ts";
import { sanitizeTickets } from "../engine/tickets.ts";
import { templateNameIsStock } from "../data/partyNames.ts";
import { eraParties, PRES_TEMPLATES } from "../data/eras.ts";
import { DECADE_IDS, type DecadeId } from "../data/decades.ts";
import { primarySettings } from "../engine/primary.ts";

const B32 = "abcdefghijklmnopqrstuvwxyz234567";

export function toB32(bytes: Uint8Array): string {
  let bits = 0;
  let val = 0;
  let out = "";
  for (const b of bytes) {
    val = (val << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(val >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}

export function fromB32(str: string): Uint8Array {
  let bits = 0;
  let val = 0;
  const out: number[] = [];
  for (const ch of str) {
    const i = B32.indexOf(ch);
    if (i < 0) continue;
    val = (val << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((val >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

const KEY: Record<string, string> = {
  decade: "e",
  year: "v",
  advanced: "a",
  issueWeight: "s",
  baseTurnout: "u",
  groupTurnout: "o",
  chamber: "c",
  primary: "pm",
  houseSize: "z",
  system: "y",
  ballot: "bl",
  stvSeats: "sv",
  prFormula: "f",
  threshold: "t",
  baseline: "b",
  expanded: "x",
  region: "rg",
  gov: "gv",
  customPlaces: "cq",
  majorEffect: "m",
  splitMeNe: "n",
  parties: "p",
  removed: "r",
  majors: "j",
  heirs: "h",
  template: "g",
  tweaks: "w",
  tickets: "k",
  leaders: "ld",
  mood: "md",
  borders: "d",
  ballotOff: "q",
  precinctDiv: "i",
  precinctPref: "l",
  stateDiv: "sd",
  statePref: "sp",
  countyDiv: "cd",
  countyPref: "cp",
  districtDiv: "dd",
  districtPref: "dp",
  mapVersion: "mv",
};
const KEY_BACK = Object.fromEntries(Object.entries(KEY).map(([k, v]) => [v, k]));

const CHAMBER: Record<string, string> = { house: "h", senate: "s", president: "p" };
const SYSTEM: Record<string, string> = { pr: "p", fptp: "f", mmp: "m", parallel: "a", wta: "w", stv: "v" };
const BALLOT: Record<string, string> = { rank: "r", tworound: "t", approval: "a", score: "s" };
const BASELINE: Record<string, string> = { "2024": "4", "2006": "0", "2010": "1", "2026": "6", ideology: "i" };
const FORMULA: Record<string, string> = { dhondt: "d", "sainte-lague": "s", hare: "h" };
const flip = (m: Record<string, string>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [v, k]));

const cloneParty = (p: PartyDef): PartyDef => ({ ...p, pos: [...p.pos] as Vec3, imp: [...p.imp] as Vec3 });

/** The slate a template produces: the era's American parties, plus that country's, unchanged. */
export function slateFor(template?: string, decade?: string, year?: number, primary?: string): PartyDef[] {
  if (primary) return (primarySettings(primary)?.parties ?? []).map(cloneParty);
  const d = DECADE_IDS.includes(decade as DecadeId) ? (decade as DecadeId) : "2020";
  const us = (template && template !== "us") || (d === "2020" && (year === undefined || year === 2024)) ? DEFAULT_SETTINGS.parties.map(cloneParty) : eraParties(d, year);
  const tpl = template ? TEMPLATES.find((t) => t.id === template) : undefined;
  if (!tpl || template === "us") return us;
  return [...us, ...tpl.parties.map(cloneParty)];
}

const sameVec = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i]);

function namesMatch(p: PartyDef, base: PartyDef, template?: string): boolean {
  if (p.name === base.name && p.short === base.short && (p.plural ?? "") === (base.plural ?? "")) return true;
  if (templateNameIsStock(p.id, p.name, p.short, p.plural, base.plural)) return true;
  const nat = template ? NATIVE[template]?.names[p.id] : undefined;
  return !!nat && p.name === nat[0] && p.short === nat[1] && (p.plural ?? "") === (base.plural ?? "");
}

function sameParty(p: PartyDef, base: PartyDef, template?: string): boolean {
  return (
    p.id === base.id &&
    p.color === base.color &&
    (p.colorDark ?? "") === (base.colorDark ?? "") &&
    sameVec(p.pos, base.pos) &&
    sameVec(p.imp, base.imp) &&
    !!p.custom === !!base.custom &&
    JSON.stringify(p.stances ?? {}) === JSON.stringify(base.stances ?? {}) &&
    (p.onlyIn ?? "") === (base.onlyIn ?? "") &&
    namesMatch(p, base, template)
  );
}

function partyDelta(p: PartyDef, base: PartyDef): Record<string, unknown> | null {
  const d: Record<string, unknown> = {};
  if (p.name !== base.name) d.n = p.name;
  if (p.short !== base.short) d.s = p.short;
  if ((p.plural ?? "") !== (base.plural ?? "")) d.l = p.plural ?? "";
  if (p.color !== base.color) d.c = p.color;
  if ((p.colorDark ?? "") !== (base.colorDark ?? "")) d.d = p.colorDark ?? "";
  if (!sameVec(p.pos, base.pos)) d.o = p.pos;
  if (!sameVec(p.imp, base.imp)) d.i = p.imp;
  if (!!p.custom !== !!base.custom) d.u = p.custom ? 1 : 0;
  if (JSON.stringify(p.stances ?? {}) !== JSON.stringify(base.stances ?? {})) d.a = p.stances ?? {};
  if ((p.onlyIn ?? "") !== (base.onlyIn ?? "")) d.y = p.onlyIn ?? "";
  return Object.keys(d).length ? d : null;
}

function packParty(p: PartyDef): unknown[] {
  const row: unknown[] = [p.id, p.name, p.short, p.color, p.pos, p.imp];
  if (p.plural || p.colorDark || p.custom) row.push(p.plural ?? "");
  if (p.colorDark || p.custom) row.push(p.colorDark ?? "");
  if (p.custom || p.stances || p.onlyIn) row.push(p.custom ? 1 : 0);
  if (p.stances) row.push(p.stances);
  if (p.onlyIn) row.push({ onlyIn: p.onlyIn });
  return row;
}

function unpackParty(row: unknown[]): PartyDef {
  const [id, name, short, color, pos, imp, plural, colorDark, custom, stances] = row;
  const p: PartyDef = {
    id: String(id),
    name: typeof name === "string" ? name : String(id),
    short: typeof short === "string" ? short : String(id),
    color: typeof color === "string" ? color : "#888888",
    pos: (Array.isArray(pos) ? pos : [0, 0, 0]) as Vec3,
    imp: (Array.isArray(imp) ? imp : [2, 2, 2]) as Vec3,
  };
  if (typeof plural === "string" && plural) p.plural = plural;
  if (typeof colorDark === "string" && colorDark) p.colorDark = colorDark;
  if (custom === 1) p.custom = true;
  if (stances && typeof stances === "object" && !("onlyIn" in stances)) p.stances = stances as Record<string, number>;
  for (const cell of row) {
    if (!cell || typeof cell !== "object" || Array.isArray(cell)) continue;
    const f = cell as { onlyIn?: unknown };
    if (typeof f.onlyIn === "string") p.onlyIn = f.onlyIn;
  }
  return p;
}

function applyDelta(base: PartyDef, d: Record<string, unknown>): PartyDef {
  const p = cloneParty(base);
  if (typeof d.n === "string") p.name = d.n;
  if (typeof d.s === "string") p.short = d.s;
  if (typeof d.l === "string") p.plural = d.l || undefined;
  if (typeof d.c === "string") p.color = d.c;
  if (typeof d.d === "string") p.colorDark = d.d || undefined;
  if (Array.isArray(d.o)) p.pos = d.o as Vec3;
  if (Array.isArray(d.i)) p.imp = d.i as Vec3;
  if (d.u === 1) p.custom = true;
  if (d.u === 0) delete p.custom;
  if (d.a && typeof d.a === "object") p.stances = d.a as Record<string, number>;
  if (typeof d.y === "string") p.onlyIn = d.y || undefined;
  return p;
}

const bit = (v: boolean) => (v ? 1 : 0);

/** The compact object a share link encodes. Empty when nothing differs from the defaults. */
export function packSettings(s: Settings): Record<string, unknown> {
  const template = s.template;
  const base = slateFor(template, s.decade, s.year, s.primary?.field);
  const tpl = template ? TEMPLATES.find((t) => t.id === template) : undefined;
  const usIds = DEFAULT_SETTINGS.parties.map((p) => p.id);
  const out: Record<string, unknown> = {};

  const put = (key: keyof typeof KEY, value: unknown) => {
    out[KEY[key]] = value;
  };

  if (s.decade && s.decade !== "2020") put("decade", s.decade);
  if (s.year) put("year", s.year);
  if (s.primary) put("primary", s.primary.rules === "real" ? s.primary.field : `${s.primary.field}:${s.primary.rules}`);
  if (s.advanced) put("advanced", 1);
  if (s.issueWeight && Object.keys(s.issueWeight).length) put("issueWeight", s.issueWeight);
  if (s.baseTurnout && Object.keys(s.baseTurnout).length) put("baseTurnout", s.baseTurnout);
  if (s.groupTurnout && Object.keys(s.groupTurnout).length) put("groupTurnout", s.groupTurnout);
  if (s.chamber !== DEFAULT_SETTINGS.chamber) put("chamber", CHAMBER[s.chamber] ?? s.chamber);
  if (s.houseSize !== DEFAULT_SETTINGS.houseSize) put("houseSize", s.houseSize);
  if (s.system !== DEFAULT_SETTINGS.system) put("system", SYSTEM[s.system] ?? s.system);
  if (s.ballot) put("ballot", BALLOT[s.ballot]);
  if (s.stvSeats) put("stvSeats", s.stvSeats);
  if (s.prFormula !== DEFAULT_SETTINGS.prFormula) put("prFormula", FORMULA[s.prFormula] ?? s.prFormula);
  if (s.threshold !== DEFAULT_SETTINGS.threshold) put("threshold", s.threshold);
  // (where the votes start follows from the year or the slate: state/slate.ts)
  if (s.expanded !== DEFAULT_SETTINGS.expanded) put("expanded", bit(s.expanded));
  // the region is written whenever it isn't what the Expanded flag alone means to an older build
  if (s.region && s.region !== (s.expanded ? "legacy" : "usa")) put("region", s.region);
  if (s.gov && s.gov !== "us") put("gov", s.gov);
  if (s.region === "custom" && s.customPlaces?.length) put("customPlaces", s.customPlaces);
  if (s.majorEffect !== DEFAULT_SETTINGS.majorEffect) put("majorEffect", s.majorEffect);
  if (s.splitMeNe !== DEFAULT_SETTINGS.splitMeNe) put("splitMeNe", bit(s.splitMeNe));
  if (template) put("template", template);

  const untouched =
    s.parties.length === base.length && s.parties.every((p, i) => sameParty(p, base[i], template));
  if (!untouched) {
    const head = s.parties.slice(0, base.length);
    const tail = s.parties.slice(base.length);
    const prefix = head.length === base.length && head.every((p, i) => p.id === base[i].id);
    if (prefix) {
      const patch: Record<string, unknown> = {};
      head.forEach((p, i) => {
        const d = partyDelta(p, base[i]);
        if (d) patch[p.id] = d;
      });
      if (tail.length) patch["+"] = tail.map(packParty);
      if (Object.keys(patch).length) put("parties", patch);
    } else put("parties", s.parties.map(packParty));
  }

  const removedIsTemplate =
    !!tpl && template !== "us" && s.removed.length === usIds.length && usIds.every((id) => s.removed.includes(id));
  if (!removedIsTemplate && JSON.stringify(s.removed) !== JSON.stringify(DEFAULT_SETTINGS.removed)) put("removed", s.removed);

  if (JSON.stringify(s.majors) !== JSON.stringify(DEFAULT_SETTINGS.majors)) put("majors", s.majors);

  const heirsMatch = tpl ? JSON.stringify(s.heirs ?? {}) === JSON.stringify(tpl.heirs) : !s.heirs || !Object.keys(s.heirs).length;
  if (!heirsMatch && s.heirs && Object.keys(s.heirs).length) put("heirs", s.heirs);

  const tweaks = Object.fromEntries(Object.entries(s.tweaks).filter(([, v]) => v));
  if (Object.keys(tweaks).length) put("tweaks", tweaks);
  if (s.ballotOff && Object.keys(s.ballotOff).length) put("ballotOff", s.ballotOff);
  if (s.precinctDiv && Object.keys(s.precinctDiv).length) put("precinctDiv", s.precinctDiv);
  if (s.precinctPref && Object.keys(s.precinctPref).length) put("precinctPref", s.precinctPref);
  if (s.stateDiv && Object.keys(s.stateDiv).length) put("stateDiv", s.stateDiv);
  if (s.statePref && Object.keys(s.statePref).length) put("statePref", s.statePref);
  if (s.countyDiv && Object.keys(s.countyDiv).length) put("countyDiv", s.countyDiv);
  if (s.countyPref && Object.keys(s.countyPref).length) put("countyPref", s.countyPref);
  if (s.districtDiv && Object.keys(s.districtDiv).length) put("districtDiv", s.districtDiv);
  if (s.districtPref && Object.keys(s.districtPref).length) put("districtPref", s.districtPref);

  // what's numbered by precinct says which numbering it uses, so an old link can be told apart
  if (s.mapVersion && (s.precinctDiv || s.precinctPref || s.countyDiv?.KR || s.countyPref?.KR || s.borders?.xmoves || s.borders?.plans)) put("mapVersion", s.mapVersion);
  if (hasBorders(s.borders)) put("borders", s.borders.plans ? { ...s.borders, plans: Object.fromEntries(Object.entries(s.borders.plans).map(([id, p]) => [id, { n: p.n, d: rle(p.d) }])) } : s.borders);
  if (s.tickets && Object.keys(s.tickets).length) put("tickets", packTickets(s.tickets, (s.primary && primarySettings(s.primary.field)?.tickets) || presetTickets(s.year)));
  if (s.leaders && Object.keys(s.leaders).length) put("leaders", packTickets(s.leaders, templateLeaders(template ?? "") ?? {}));
  // the mood and the party in power, where they aren't the preset's
  const was = CLIMATE[String(s.year ?? template)] ?? {};
  if ((s.mood ?? 0) !== (was.mood ?? 0) || (s.incumbent ?? "") !== (was.incumbent ?? "") || !!s.running !== !!was.running) put("mood", [s.mood ?? 0, s.incumbent ?? "", bit(!!s.running)]);
  return out;
}

const presetTickets = (year?: number): Record<string, Ticket> => (year && PRES_TEMPLATES.find((x) => x.year === year)?.tickets) || {};

/** (a ticket just as its preset has it is only marked: 1) */
function packTickets(src: Record<string, Ticket>, preset: Record<string, Ticket>): Record<string, unknown[] | 1> {
  const tickets: Record<string, unknown[] | 1> = {};
  for (const [id, tk] of Object.entries(src)) {
    if (preset[id] && sameTicket(tk, preset[id])) {
      tickets[id] = 1;
      continue;
    }
    const extra = (c: Ticket["pres"]) => {
      const o: Record<string, unknown> = {};
      if (c.idiv && Object.keys(c.idiv).length) o.i = c.idiv;
      if (c.race) o.r = c.race;
      if (c.age) o.a = c.age;
      if (c.sex) o.x = c.sex;
      if (c.traits) o.t = TRAITS.map((k) => c.traits![k]);
      if (c.years !== undefined) o.g = c.years;
      return Object.keys(o).length ? o : null;
    };
    const ex = { p: extra(tk.pres), v: extra(tk.vp) };
    const more = ex.p || ex.v ? [{ ...(ex.p ? { p: ex.p } : {}), ...(ex.v ? { v: ex.v } : {}) }] : [];
    tickets[id] = [tk.pres.name, tk.pres.home, tk.pres.div, tk.vp.name, tk.vp.home, tk.vp.div, ...(tk.baked || more.length ? [tk.baked ? 1 : 0] : []), ...more];
  }
  return tickets;
}

/** the same ticket, whatever order its fields are in */
const sameTicket = (a: Ticket, b: Ticket) => {
  const flat = (t: Ticket) => JSON.stringify(sanitizeTickets({ t }).t);
  return flat(a) === flat(b);
};

function expandTickets(raw: unknown, preset: Record<string, Ticket>): Record<string, Ticket> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, Ticket> = {};
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v === 1) {
      if (preset[id]) out[id] = sanitizeTickets({ t: preset[id] }).t;
    } else if (Array.isArray(v)) {
      const [pn, ph, pd, vn, vh, vd, baked, more] = v;
      const ex = (more && typeof more === "object" ? more : {}) as Record<string, Record<string, unknown> | undefined>;
      const cand = (name: unknown, home: unknown, div: unknown, e?: Record<string, unknown>) => ({
        name: typeof name === "string" ? name : "",
        home: typeof home === "string" ? home : null,
        div: (Array.isArray(div) ? div : [0, 0, 0]) as Vec3,
        ...(e?.i && typeof e.i === "object" ? { idiv: e.i as Record<string, number> } : {}),
        ...(typeof e?.r === "string" ? { race: e.r } : {}),
        ...(typeof e?.a === "string" ? { age: e.a } : {}),
        ...(typeof e?.x === "string" ? { sex: e.x } : {}),
        ...(Array.isArray(e?.t) ? { traits: Object.fromEntries(TRAITS.map((k, i) => [k, (e.t as unknown[])[i]])) } : {}),
        ...(typeof e?.g === "number" ? { years: e.g } : {}),
      }) as Ticket["pres"];
      out[id] = { pres: cand(pn, ph, pd, ex.p), vp: cand(vn, vh, vd, ex.v), ...(baked === 1 ? { baked: true } : {}) };
    } else if (v && typeof v === "object") out[id] = v as Ticket;
  }
  return out;
}

/** Turn a compact share object back into a settings patch `sanitize` understands. */
export function unpackSettings(raw: unknown): Partial<Settings> {
  if (!raw || typeof raw !== "object") return {};
  const src = raw as Record<string, unknown>;
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(src)) o[KEY_BACK[k] ?? k] = v;
  // links made on 16 December 2026 wrote a custom map's places under "cp" too (a list, where
  // county leans are an object)
  if (Array.isArray(src.cp)) {
    o.customPlaces = src.cp;
    if (Array.isArray(o.countyPref)) delete o.countyPref;
  }

  const code = (table: Record<string, string>, v: unknown) => (typeof v === "string" ? (flip(table)[v] ?? v) : v);
  if ("chamber" in o) o.chamber = code(CHAMBER, o.chamber);
  if ("system" in o) o.system = code(SYSTEM, o.system);
  if ("ballot" in o) o.ballot = code(BALLOT, o.ballot);
  if ("baseline" in o) o.baseline = code(BASELINE, o.baseline);
  if ("prFormula" in o) o.prFormula = code(FORMULA, o.prFormula);
  if (o.expanded === 0 || o.expanded === 1) o.expanded = o.expanded === 1;
  if (o.advanced === 1) o.advanced = true;
  if (o.splitMeNe === 0 || o.splitMeNe === 1) o.splitMeNe = o.splitMeNe === 1;

  const template = typeof o.template === "string" ? o.template : undefined;
  if (typeof o.primary === "string") {
    const [field, rules] = o.primary.split(":");
    o.primary = { field, rules: rules ?? "real" };
  }
  const base = slateFor(template, typeof o.decade === "string" ? o.decade : undefined, typeof o.year === "number" ? o.year : undefined, (o.primary as Settings["primary"])?.field);
  if (Array.isArray(o.parties)) {
    o.parties = (o.parties as unknown[]).map((row) => (Array.isArray(row) ? unpackParty(row) : row));
  } else if (o.parties && typeof o.parties === "object") {
    const patch = o.parties as Record<string, unknown>;
    const extras = Array.isArray(patch["+"]) ? (patch["+"] as unknown[]).filter(Array.isArray).map((row) => unpackParty(row as unknown[])) : [];
    o.parties = base.map((p) => {
      const d = patch[p.id];
      return d && typeof d === "object" && !Array.isArray(d) ? applyDelta(p, d as Record<string, unknown>) : p;
    }).concat(extras);
  } else o.parties = base;

  if (template && template !== "us") {
    const tpl = TEMPLATES.find((t) => t.id === template);
    if (!("removed" in o)) o.removed = DEFAULT_SETTINGS.parties.map((p) => p.id);
    if (!("heirs" in o) && tpl) o.heirs = { ...tpl.heirs };
  }
  const primary = o.primary as Settings["primary"];
  if (primary) {
    // (a primary's defaults aren't a general election's)
    const open = primarySettings(primary.field);
    if (open) for (const k of ["chamber", "system", "splitMeNe", "removed", "majors"] as const) if (!(k in o)) o[k] = open[k];
    o.tickets = "tickets" in o ? expandTickets(o.tickets, open?.tickets ?? {}) : (open?.tickets ?? {});
  } else if ("tickets" in o) o.tickets = expandTickets(o.tickets, presetTickets(typeof o.year === "number" ? o.year : undefined));
  if ("leaders" in o) o.leaders = expandTickets(o.leaders, templateLeaders(template ?? "") ?? {});
  if (Array.isArray(o.mood)) {
    const [m, inc, run] = o.mood as unknown[];
    Object.assign(o, { mood: m, incumbent: typeof inc === "string" ? inc : "", running: run === 1 });
  }
  if (o.borders && typeof o.borders === "object") {
    const b = o.borders as { plans?: Record<string, { n: number; d: string }> };
    if (b.plans && typeof b.plans === "object")
      for (const p of Object.values(b.plans)) if (p && typeof p.d === "string") p.d = unrle(p.d);
  }
  return o as Partial<Settings>;
}

export function encodeShare(s: Settings): string {
  const body = packSettings(s);
  if (!Object.keys(body).length) return "";
  return "c-" + toB32(new TextEncoder().encode(JSON.stringify(body)));
}

// hand-drawn district maps (one character per precinct) come in long runs: "A.37." is 37 A's
function rle(d: string): string {
  let out = "";
  for (let i = 0; i < d.length; ) {
    let j = i;
    while (j < d.length && d[j] === d[i]) j++;
    const n = j - i;
    out += n >= 4 ? `${d[i]}.${n.toString(36)}.` : d.slice(i, j);
    i = j;
  }
  return out;
}
function unrle(d: string): string {
  if (!d.includes(".")) return d;
  return d.replace(/(.)\.([0-9a-z]+)\./g, (_, c: string, n: string) => c.repeat(Math.min(400000, parseInt(n, 36))));
}
