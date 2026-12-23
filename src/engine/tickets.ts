// Presidential tickets: each candidate can sit up to 0.5 from the party on every axis,
// and carries a home-state bonus. Applied only when the Electoral College is chosen.
import type { Candidate, PartyDef, Settings, Ticket, Vec3 } from "./types.ts";
import { ISSUES } from "../data/issues.ts";
import { candidateAffinity, stancesOf } from "./issues.ts";
import { AVERAGE, MAX_AGE, MIN_AGE, NO_LIFT, ticketLift, timesLift, TRAITS, type Lift, type Times } from "./candidates.ts";
import { PRES_TEMPLATES } from "../data/eras.ts";
import { templateLeaders } from "../data/templates.ts";
import { CLIMATE } from "../data/candidates.ts";

/** points a presidential candidate gains in their home state (studies put it near 2–4) */
export const HOME_PRES = 3;
/** points a running mate gains in theirs (about 1 or less) */
export const HOME_VP = 1;
/** how much the running mate's divergence moves the ticket, against the top of the ticket */
export const VP_WEIGHT = 0.25;
export const MAX_DIV = 0.5;
/** Advanced mode: how far a candidate may stand from the party on an issue (stances run -3 to +3) */
export const MAX_IDIV = 1;
const RACES = ["white", "black", "hispanic", "asian", "otherRace"] as const;
const AGES = ["young", "middle", "senior"] as const;
const SEXES = ["men", "women"] as const;
export const IDENTITY_OPTIONS = { race: RACES, age: AGES, sex: SEXES };

const clampDiv = (v: number) => Math.max(-MAX_DIV, Math.min(MAX_DIV, Number.isFinite(v) ? v : 0));
const clampIdiv = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(-MAX_IDIV, Math.min(MAX_IDIV, v)) : 0);

/** the voter group a candidate's age puts them in */
const ageGroup = (c: Candidate) => (c.years === undefined ? c.age : c.years < 45 ? "young" : c.years >= 65 ? "senior" : "middle");
const who = (c: Candidate) => ({ race: c.race, sex: c.sex, age: ageGroup(c) });

/** Advanced mode: the party with its ticket's issue stances and who its candidates are, as far as both
 *  differ from the ticket (`was`) the starting result already has in it */
function advancedTicket(p: PartyDef, t: Ticket, was: Ticket): PartyDef {
  const base = stancesOf(p);
  const stances: Record<string, number> = { ...(p.stances as Record<string, number> | undefined) };
  let moved = false;
  const gap = (x: Ticket, iss: string) => clampIdiv(x.pres.idiv?.[iss]) + VP_WEIGHT * clampIdiv(x.vp.idiv?.[iss]);
  ISSUES.forEach((iss, i) => {
    const d = gap(t, iss) - gap(was, iss);
    if (Math.abs(d) < 1e-9) return;
    moved = true;
    stances[iss] = Math.max(-3, Math.min(3, base[i] + d));
  });
  const aff = candidateAffinity(who(t.vp), VP_WEIGHT, candidateAffinity(who(t.pres)));
  const old = candidateAffinity(who(was.vp), VP_WEIGHT, candidateAffinity(who(was.pres)));
  for (const [k, v] of Object.entries(old)) {
    const d = (aff[k] ?? 0) - v;
    if (Math.abs(d) < 1e-9) delete aff[k];
    else aff[k] = d;
  }
  const out: PartyDef = { ...p };
  if (moved) out.stances = stances;
  if (Object.keys(aff).length) out.affinity = aff;
  return out;
}
export const emptyCandidate = (): Candidate => ({ name: "", home: null, div: [0, 0, 0] });
export const emptyTicket = (): Ticket => ({ pres: emptyCandidate(), vp: emptyCandidate() });

/** The ticket's position offset from its party. */
export function ticketShift(t: Ticket): Vec3 {
  return [0, 1, 2].map((k) => clampDiv(t.pres.div[k]) + VP_WEIGHT * clampDiv(t.vp.div[k])) as Vec3;
}

/** points a party leader gains in their home place (a House or Senate election) */
export const HOME_LEADER = 1.5;

const NOBODY = emptyTicket();
/** The candidates and the times already in the votes a scenario starts from: a past election's, or another country's. */
export function startingField(s: Settings): { tickets: Record<string, Ticket>; times: Times } {
  const y = s.year ? PRES_TEMPLATES.find((x) => x.year === s.year) : undefined;
  const key = y ? String(y.year) : s.template;
  return {
    tickets: y ? (s.chamber === "president" ? y.tickets : {}) : s.chamber === "president" ? {} : ((s.template && templateLeaders(s.template)) || {}),
    times: (key && CLIMATE[key]) || {},
  };
}

/** a ticket with nothing in it that moves a vote */
const plain = (l: Lift) => !l.pull && !l.reach && !l.zeal && !l.age;

/** Settings with the tickets applied: parties moved, home-state bonuses per place. In a House or
 *  Senate election the party leaders count the same way, without a running mate and for half as much. */
export function withTickets(s: Settings): Settings {
  const leaders = s.chamber !== "president";
  const tk = (leaders ? s.leaders : s.tickets) ?? {};
  const start = startingField(s);
  if (!Object.keys(tk).length && !Object.keys(start.tickets).length && !s.incumbent && !start.times.incumbent) return s;
  const homeSwing: Record<string, Record<string, number>> = {};
  const bump = (place: string | null, party: string, pts: number) => {
    if (!place) return;
    homeSwing[place] ??= {};
    homeSwing[place][party] = (homeSwing[place][party] ?? 0) + pts;
  };
  const lift = (t: Ticket | undefined) => (t ? ticketLift(t.pres, leaders ? null : t.vp, VP_WEIGHT, leaders ? 0.5 : 1) : NO_LIFT);
  const removed = new Set(s.removed);
  const parties = s.parties.map((p) => {
    if (removed.has(p.id)) return p;
    const t = tk[p.id];
    const was = start.tickets[p.id];
    // a past election's ticket: its home-state lift is already in that year's results
    if (t && !t.baked) {
      bump(t.pres.home, p.id, leaders ? HOME_LEADER : HOME_PRES);
      if (!leaders) bump(t.vp.home, p.id, HOME_VP);
    }
    let out = p;
    if (t || was) {
      const now = t ?? NOBODY;
      const then = was ?? NOBODY;
      // Advanced mode: the issue stances and who the candidates are take the place of the axes
      if (s.advanced) out = advancedTicket(p, now, then);
      else {
        const a = ticketShift(now);
        const b = ticketShift(then);
        const d = a.map((v, k) => v - b[k]);
        if (d.some((v) => Math.abs(v) > 1e-9)) out = { ...p, pos: p.pos.map((v, k) => v + d[k]) as Vec3 };
      }
    }
    const a = lift(t);
    const b = lift(was);
    const l: Lift = { pull: a.pull - b.pull + timesLift(s, p.id) - timesLift(start.times, p.id), reach: a.reach - b.reach, zeal: a.zeal - b.zeal, age: a.age - b.age };
    if (plain(l)) return out;
    return { ...out, pull: l.pull, reach: l.reach, zeal: Math.exp(l.zeal), ageCost: l.age };
  });
  return { ...s, parties, homeSwing };
}

/** Keep stored tickets well formed (old or edited links). */
export function sanitizeTickets(raw: unknown): Record<string, Ticket> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, Ticket> = {};
  const cand = (raw: unknown): Candidate => {
    const o = (raw && typeof raw === "object" ? raw : {}) as Partial<Candidate>;
    const div = Array.isArray(o.div) ? o.div : [0, 0, 0];
    const c: Candidate = { name: typeof o.name === "string" ? o.name.slice(0, 40) : "", home: typeof o.home === "string" ? o.home : null, div: [0, 1, 2].map((k) => clampDiv(Number(div[k]))) as Vec3 };
    if (o.idiv && typeof o.idiv === "object") {
      const idiv: Record<string, number> = {};
      for (const iss of ISSUES) {
        const v = clampIdiv((o.idiv as Record<string, unknown>)[iss]);
        if (v) idiv[iss] = v;
      }
      if (Object.keys(idiv).length) c.idiv = idiv;
    }
    if ((RACES as readonly string[]).includes(o.race as string)) c.race = o.race;
    if ((AGES as readonly string[]).includes(o.age as string)) c.age = o.age;
    if ((SEXES as readonly string[]).includes(o.sex as string)) c.sex = o.sex;
    if (typeof o.years === "number" && Number.isFinite(o.years)) {
      c.years = Math.max(MIN_AGE, Math.min(MAX_AGE, Math.round(o.years)));
      delete c.age;
    }
    if (o.traits && typeof o.traits === "object") {
      const from = o.traits as unknown as Record<string, unknown>;
      c.traits = { ...AVERAGE };
      for (const k of TRAITS) if (typeof from[k] === "number" && Number.isFinite(from[k])) c.traits[k] = Math.max(0, Math.min(100, Math.round(from[k] as number)));
    }
    return c;
  };
  for (const [id, t] of Object.entries(raw as Record<string, unknown>)) {
    const o = (t && typeof t === "object" ? t : {}) as Partial<Ticket>;
    out[id] = { pres: cand(o.pres), vp: cand(o.vp), ...(o.baked === true ? { baked: true } : {}) };
  }
  return out;
}

/** "Pres–VP" when both are named, otherwise null (the party's own name is used). */
export function ticketLabel(t?: Ticket): string | null {
  const p = t?.pres.name.trim();
  const v = t?.vp.name.trim();
  return p && v ? `${p}–${v}` : null;
}
