// Scenarios saved before 3.6 numbered the British Isles' precincts the old way: one per council in
// Britain, and Ireland's 106 local areas. Their precincts are now parishes (and the like), and the
// parishes that straddle a 2024 constituency are cut along it, so anything saved against an old
// precinct number is moved onto the precincts that sat inside it. Counties keep their numbers, so
// county moves and county divergences need nothing.
import legacy from "../data/biLegacy.ts";
import { decodeAssign, encodeAssign, type Borders } from "./borders.ts";
import type { Settings, Vec3 } from "./types.ts";

/**
 * The map numbering this build writes. Anything older is migrated when it loads.
 * 1: 3.5 (councils in Britain, Ireland's local areas). 2: early 3.6 (parishes). 3: parishes that
 * straddle 2024 constituencies are cut along them.
 */
export const MAP_VERSION = 3;

/** Which older numbering a table maps from. */
type From = "v1" | "v2";
const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";
const decoded = new Map<string, Int32Array>();

/** For a British Isles place, the precinct (in an older numbering) each of today's precincts sat in. */
function tableOf(place: string, from: From): Int32Array | null {
  const raw = (from === "v1" ? legacy.old : legacy.v2) as Record<string, string>;
  const w = from === "v1" ? 2 : 3;
  const src = raw[place];
  if (!src) return null;
  const key = `${from}|${place}`;
  let hit = decoded.get(key);
  if (!hit) {
    hit = new Int32Array(src.length / w);
    for (let i = 0; i < hit.length; i++) {
      let v = 0;
      for (let k = 0; k < w; k++) v = v * 36 + DIGITS.indexOf(src[w * i + k]);
      hit[i] = v;
    }
    decoded.set(key, hit);
  }
  return hit;
}

/** Today's precincts that sat inside precinct `j` of `place` in an older numbering (3.5's by default). */
export function successors(place: string, j: number, from: From = "v1"): number[] {
  const map = tableOf(place, from);
  if (!map) return [];
  const out: number[] = [];
  for (let i = 0; i < map.length; i++) if (map[i] === j) out.push(i);
  return out;
}

/** The British Isles places whose precincts were renumbered since 3.5. */
export const RENUMBERED: readonly string[] = Object.keys(legacy.oldN);
/** The places whose parishes were cut along the constituencies since early 3.6. */
export const RECUT: readonly string[] = Object.keys(legacy.v2N);
const placesFrom = (from: From) => (from === "v1" ? RENUMBERED : RECUT);

/** How many voting units a place had before, so an old hand-drawn plan can be told apart. */
export function oldUnitCount(place: string, from: From = "v1"): number | undefined {
  return ((from === "v1" ? legacy.oldN : legacy.v2N) as Record<string, number>)[place];
}

function spread<T>(rows: Record<string, T> | undefined, place: string, from: From): Record<string, T> | undefined {
  if (!rows) return rows;
  const out: Record<string, T> = {};
  for (const [idx, row] of Object.entries(rows)) {
    const j = Number(idx);
    if (!Number.isInteger(j)) continue;
    for (const i of successors(place, j, from)) out[String(i)] ??= row;
  }
  return Object.keys(out).length ? out : undefined;
}

function migrateBorders(b: Borders, from: From): Borders {
  let out = b;
  if (b.xmoves) {
    const xmoves: Record<string, string> = {};
    // whole places and counties first, so a precinct key written after them still wins
    for (const [key, to] of Object.entries(b.xmoves)) if (!/\.\d+$/.test(key)) xmoves[key] = to;
    for (const [key, to] of Object.entries(b.xmoves)) {
      const m = /^([A-Z]{2}):(\d+)\.(\d+)$/.exec(key);
      if (!m) continue;
      const [, place, , old] = m;
      if (!placesFrom(from).includes(place)) {
        xmoves[key] = to;
        continue;
      }
      for (const i of successors(place, Number(old), from)) xmoves[`${place}:${precinctCounty(place, i)}.${i}`] = to;
    }
    out = { ...out, xmoves };
  }
  if (b.plans) {
    const plans = { ...b.plans };
    for (const place of placesFrom(from)) {
      const plan = plans[place];
      const before = oldUnitCount(place, from);
      const map = tableOf(place, from);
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
  const v = s.mapVersion ?? 1;
  if (v >= MAP_VERSION) return;
  // 3.5's numbering goes straight to today's; early 3.6's goes through the cut parishes
  const from: From = v < 2 ? "v1" : "v2";
  for (const place of placesFrom(from)) {
    if (s.precinctDiv?.[place]) {
      const rows = spread(s.precinctDiv[place], place, from);
      s.precinctDiv = { ...s.precinctDiv };
      if (rows) s.precinctDiv[place] = rows;
      else delete s.precinctDiv[place];
    }
    if (s.precinctPref?.[place]) {
      const rows = spread<Vec3>(s.precinctPref[place], place, from);
      s.precinctPref = { ...s.precinctPref };
      if (rows) s.precinctPref[place] = rows;
      else delete s.precinctPref[place];
    }
  }
  if (s.borders && typeof s.borders === "object") s.borders = migrateBorders(s.borders as Borders, from);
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
