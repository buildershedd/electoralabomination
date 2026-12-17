// Presidential tickets: each candidate can sit up to 0.5 from the party on every axis,
// and carries a home-state bonus. Applied only when the Electoral College is chosen.
import type { Candidate, PartyDef, Settings, Ticket, Vec3 } from "./types.ts";
import { ISSUES } from "../data/issues.ts";
import { candidateAffinity, stancesOf } from "./issues.ts";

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

/** Advanced mode: the party with its ticket's issue stances and who its candidates are */
function advancedTicket(p: PartyDef, t: Ticket): PartyDef {
  const base = stancesOf(p);
  const stances: Record<string, number> = { ...(p.stances as Record<string, number> | undefined) };
  let moved = false;
  ISSUES.forEach((iss, i) => {
    const d = clampIdiv(t.pres.idiv?.[iss]) + VP_WEIGHT * clampIdiv(t.vp.idiv?.[iss]);
    if (!d) return;
    moved = true;
    stances[iss] = Math.max(-3, Math.min(3, base[i] + d));
  });
  const aff = candidateAffinity(t.vp, VP_WEIGHT, candidateAffinity(t.pres));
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

/** Settings with the tickets applied: parties moved, home-state bonuses per place. In a House or
 *  Senate election the party leaders count the same way, without a running mate. */
export function withTickets(s: Settings): Settings {
  const leaders = s.chamber !== "president";
  const tk = (leaders ? s.leaders : s.tickets) ?? {};
  const ids = Object.keys(tk);
  if (!ids.length) return s;
  const homeSwing: Record<string, Record<string, number>> = {};
  const bump = (place: string | null, party: string, pts: number) => {
    if (!place) return;
    homeSwing[place] ??= {};
    homeSwing[place][party] = (homeSwing[place][party] ?? 0) + pts;
  };
  const removed = new Set(s.removed);
  const parties = s.parties.map((p) => {
    const t = tk[p.id];
    if (!t || removed.has(p.id)) return p;
    // a past election's ticket: its home-state lift is already in that year's results
    if (!t.baked) {
      bump(t.pres.home, p.id, leaders ? HOME_LEADER : HOME_PRES);
      if (!leaders) bump(t.vp.home, p.id, HOME_VP);
    }
    // Advanced mode: the issue stances and who the candidates are take the place of the axes
    if (s.advanced) return advancedTicket(p, t);
    const d = ticketShift(t);
    return d.some((v) => v !== 0) ? { ...p, pos: p.pos.map((v, k) => v + d[k]) as Vec3 } : p;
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
