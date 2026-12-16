// Scenarios saved before 3.6 numbered the British Isles' precincts the old way: one per council in
// Britain, and Ireland's 106 local areas. Their precincts are now parishes (and the like), so
// anything saved against an old precinct number is moved onto the parishes that sat inside it.
// Counties keep their numbers, so county moves and county divergences need nothing.
import legacy from "../data/biLegacy.ts";
import { decodeAssign, encodeAssign, type Borders } from "./borders.ts";
import type { Settings, Vec3 } from "./types.ts";

/** The map numbering this build writes. Anything older is migrated when it loads. */
export const MAP_VERSION = 2;

const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";
const decoded = new Map<string, Int32Array>();

/** For a British Isles place, the old precinct each of today's precincts sat in. */
function oldOf(place: string): Int32Array | null {
  const raw = (legacy.old as Record<string, string>)[place];
  if (!raw) return null;
  let hit = decoded.get(place);
  if (!hit) {
    hit = new Int32Array(raw.length / 2);
    for (let i = 0; i < hit.length; i++) hit[i] = DIGITS.indexOf(raw[2 * i]) * 36 + DIGITS.indexOf(raw[2 * i + 1]);
    decoded.set(place, hit);
  }
  return hit;
}

/** Today's precincts that sat inside old precinct `j` of `place`. */
export function successors(place: string, j: number): number[] {
  const map = oldOf(place);
  if (!map) return [];
  const out: number[] = [];
  for (let i = 0; i < map.length; i++) if (map[i] === j) out.push(i);
  return out;
}

/** The British Isles places whose precincts were renumbered. */
export const RENUMBERED: readonly string[] = Object.keys(legacy.oldN);

/** How many voting units a place had before, so an old hand-drawn plan can be told apart. */
export function oldUnitCount(place: string): number | undefined {
  return (legacy.oldN as Record<string, number>)[place];
}

function spread<T>(rows: Record<string, T> | undefined, place: string): Record<string, T> | undefined {
  if (!rows) return rows;
  const out: Record<string, T> = {};
  for (const [idx, row] of Object.entries(rows)) {
    const j = Number(idx);
    if (!Number.isInteger(j)) continue;
    for (const i of successors(place, j)) out[String(i)] ??= row;
  }
  return Object.keys(out).length ? out : undefined;
}

function migrateBorders(b: Borders): Borders {
  let out = b;
  if (b.xmoves) {
    const xmoves: Record<string, string> = {};
    // whole places and counties first, so a precinct key written after them still wins
    for (const [key, to] of Object.entries(b.xmoves)) if (!/\.\d+$/.test(key)) xmoves[key] = to;
    for (const [key, to] of Object.entries(b.xmoves)) {
      const m = /^([A-Z]{2}):(\d+)\.(\d+)$/.exec(key);
      if (!m) continue;
      const [, place, , old] = m;
      if (!RENUMBERED.includes(place)) {
        xmoves[key] = to;
        continue;
      }
      for (const i of successors(place, Number(old))) xmoves[`${place}:${precinctCounty(place, i)}.${i}`] = to;
    }
    out = { ...out, xmoves };
  }
  if (b.plans) {
    const plans = { ...b.plans };
    for (const place of RENUMBERED) {
      const plan = plans[place];
      const before = oldUnitCount(place);
      const map = oldOf(place);
      if (!plan || !before || !map) continue;
      const old = decodeAssign(plan, before, plan.n);
      if (!old) continue;
      plans[place] = encodeAssign(plan.n, Array.from(map, (j) => old[j] ?? 0));
    }
    out = { ...out, plans };
  }
  return out;
}

/**
 * Bring settings saved with an older map numbering up to date. Safe to run on anything: a
 * scenario with nothing in the British Isles comes back unchanged.
 */
export function migrateMap(s: Partial<Settings>): void {
  if ((s.mapVersion ?? 1) >= MAP_VERSION) return;
  for (const place of RENUMBERED) {
    if (s.precinctDiv?.[place]) {
      const rows = spread(s.precinctDiv[place], place);
      s.precinctDiv = { ...s.precinctDiv };
      if (rows) s.precinctDiv[place] = rows;
      else delete s.precinctDiv[place];
    }
    if (s.precinctPref?.[place]) {
      const rows = spread<Vec3>(s.precinctPref[place], place);
      s.precinctPref = { ...s.precinctPref };
      if (rows) s.precinctPref[place] = rows;
      else delete s.precinctPref[place];
    }
  }
  if (s.borders && typeof s.borders === "object") s.borders = migrateBorders(s.borders as Borders);
}

/** The county of today's precinct `i` in a British Isles place (precincts are stored county by county). */
export function precinctCounty(place: string, i: number): number {
  const c = (legacy.counts as Record<string, number[]>)[place];
  if (!c) return 0;
  let acc = 0;
  for (let k = 0; k < c.length; k++) {
    acc += c[k];
    if (i < acc) return k;
  }
  return c.length - 1;
}
