// Presidential tickets: each candidate can sit up to 0.5 from the party on every axis,
// and carries a home-state bonus. Applied only when the Electoral College is chosen.
import type { Candidate, Settings, Ticket, Vec3 } from "./types.ts";

/** points a presidential candidate gains in their home state (studies put it near 2–4) */
export const HOME_PRES = 3;
/** points a running mate gains in theirs (about 1 or less) */
export const HOME_VP = 1;
/** how much the running mate's divergence moves the ticket, against the top of the ticket */
export const VP_WEIGHT = 0.25;
export const MAX_DIV = 0.5;

const clampDiv = (v: number) => Math.max(-MAX_DIV, Math.min(MAX_DIV, Number.isFinite(v) ? v : 0));
export const emptyCandidate = (): Candidate => ({ name: "", home: null, div: [0, 0, 0] });
export const emptyTicket = (): Ticket => ({ pres: emptyCandidate(), vp: emptyCandidate() });

/** The ticket's position offset from its party. */
export function ticketShift(t: Ticket): Vec3 {
  return [0, 1, 2].map((k) => clampDiv(t.pres.div[k]) + VP_WEIGHT * clampDiv(t.vp.div[k])) as Vec3;
}

/** Settings with the tickets applied: parties moved, home-state bonuses per place. */
export function withTickets(s: Settings): Settings {
  if (s.chamber !== "president") return s;
  const tk = s.tickets ?? {};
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
      bump(t.pres.home, p.id, HOME_PRES);
      bump(t.vp.home, p.id, HOME_VP);
    }
    const d = ticketShift(t);
    return d.some((v) => v !== 0) ? { ...p, pos: p.pos.map((v, k) => v + d[k]) as Vec3 } : p;
  });
  return { ...s, parties, homeSwing };
}

/** Keep stored tickets well formed (old or edited links). */
export function sanitizeTickets(raw: unknown): Record<string, Ticket> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, Ticket> = {};
  const cand = (c: unknown): Candidate => {
    const o = (c && typeof c === "object" ? c : {}) as Partial<Candidate>;
    const div = Array.isArray(o.div) ? o.div : [0, 0, 0];
    return { name: typeof o.name === "string" ? o.name.slice(0, 40) : "", home: typeof o.home === "string" ? o.home : null, div: [0, 1, 2].map((k) => clampDiv(Number(div[k]))) as Vec3 };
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
