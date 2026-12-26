// Scenarios saved before 3.6 numbered the British Isles' precincts the old way: one per council in
// Britain, and Ireland's 106 local areas. Their precincts are now parishes (and the like), and the
// parishes that straddle a 2024 constituency are cut along it, so anything saved against an old
// precinct number is moved onto the precincts that sat inside it. Counties keep their numbers, so
// county moves and county divergences need nothing. Japan and South Korea follow the same way (toFour).
import legacy from "../data/biLegacy.ts";
import australia from "../data/auLegacy.ts";
import france from "../data/frLegacy.ts";
import asia from "../data/jpkrLegacy.ts";
import { decodeAssign, encodeAssign, type Borders } from "./borders.ts";
import type { Settings, Vec3 } from "./types.ts";

/**
 * The map numbering this build writes. Anything older is migrated when it loads.
 * 1: 3.5 (councils in Britain, Ireland's local areas). 2: early 3.6 (parishes). 3: parishes that
 * straddle 2024 constituencies are cut along them. 4: Japan's municipalities are cut along its
 * constituencies, and South Korea's map has its cities and counties and their neighbourhoods.
 */
export const MAP_VERSION = 5;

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

function digits(raw: string, w: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < raw.length; i += w) {
    let v = 0;
    for (let k = 0; k < w; k++) v = v * 36 + DIGITS.indexOf(raw[i + k]);
    out.push(v);
  }
  return out;
}
/** numbering 4's tables, read the first time a scenario needs them */
let four: Record<"JP" | "KR", { prec: number[]; county: number[] }> & { parent: number[]; province: number[] } | null = null;
function tables4() {
  return (four ??= {
    JP: { prec: digits(asia.jp.prec, 3), county: digits(asia.jp.county, 2) },
    KR: { prec: digits(asia.kr.prec, 2), county: digits(asia.kr.county, 2) },
    parent: digits(asia.jp.parent, 3),
    province: digits(asia.kr.province, 1),
  });
}
/** How many units Japan had before its cities were cut. */
export const JAPAN_BEFORE = asia.jp.units;

/** Numbering 3 to 4: Japan's cut cities, and South Korea's counties and precincts on the map. */
function toFour(s: Partial<Settings>): void {
  const lands = Object.keys((s.borders as Borders | undefined)?.xmoves ?? {});
  const plan = (s.borders as Borders | undefined)?.plans?.JP;
  if (!s.precinctDiv?.JP && !s.precinctPref?.JP && !s.countyDiv?.KR && !s.countyPref?.KR && !plan && !lands.some((k) => /^(JP|KR):\d/.test(k))) return;
  const t = tables4();
  const pieces = <T>(rows: Record<string, T>): Record<string, T> => {
    const out = { ...rows };
    t.parent.forEach((p, i) => {
      if (rows[String(p)] !== undefined) out[String(JAPAN_BEFORE + i)] ??= rows[String(p)];
    });
    return out;
  };
  const provinces = <T>(rows: Record<string, T>): Record<string, T> => {
    const out: Record<string, T> = {};
    t.province.forEach((p, i) => {
      if (rows[String(p)] !== undefined) out[String(i)] = rows[String(p)];
    });
    return out;
  };
  if (s.precinctDiv?.JP) s.precinctDiv = { ...s.precinctDiv, JP: pieces(s.precinctDiv.JP) };
  if (s.precinctPref?.JP) s.precinctPref = { ...s.precinctPref, JP: pieces(s.precinctPref.JP) };
  if (s.countyDiv?.KR) s.countyDiv = { ...s.countyDiv, KR: provinces(s.countyDiv.KR) };
  if (s.countyPref?.KR) s.countyPref = { ...s.countyPref, KR: provinces(s.countyPref.KR) };
  if (!s.borders) return;
  const b = { ...(s.borders as Borders) };
  if (plan) {
    const old = decodeAssign(plan, JAPAN_BEFORE, plan.n);
    if (old) b.plans = { ...b.plans, JP: encodeAssign(plan.n, [...Array.from({ length: JAPAN_BEFORE }, (_, i) => old[i] ?? 0), ...t.parent.map((p) => old[p] ?? 0)]) };
  }
  if (lands.length) {
    const xmoves: Record<string, string> = {};
    // counties first, so a precinct key written after them still wins
    for (const [key, to] of Object.entries(b.xmoves ?? {})) {
      const m = /^KR:(\d+)$/.exec(key);
      if (m) t.province.forEach((p, i) => p === Number(m[1]) && (xmoves[`KR:${i}`] = to));
      else if (!/^(JP|KR):\d+\.\d+$/.test(key)) xmoves[key] = to;
    }
    for (const [key, to] of Object.entries(b.xmoves ?? {})) {
      const m = /^(JP|KR):\d+\.(\d+)$/.exec(key);
      if (!m) continue;
      const own = t[m[1] as "JP" | "KR"];
      own.prec.forEach((p, i) => p === Number(m[2]) && (xmoves[`${m[1]}:${own.county[i]}.${i}`] = to));
    }
    b.xmoves = xmoves;
  }
  s.borders = b;
}

/**
 * Bring settings saved with an older map numbering up to date. Safe to run on anything: a
 * scenario with nothing in the places that were renumbered comes back unchanged.
 */
export function migrateMap(s: Partial<Settings>): void {
  const v = s.mapVersion ?? 1;
  if (v < 3) toThree(s, v < 2 ? "v1" : "v2");
  if (v < 4) toFour(s);
  if (v < 5) toFive(s);
}

/** Numbering 4 to 5: France's and Australia's units cut along their constituencies, the pieces added after those there were. */
function toFive(s: Partial<Settings>): void {
  let b = s.borders as Borders | undefined;
  for (const [place, { units, parent }] of Object.entries({ ...france, ...australia })) {
    if (!parent.length) continue;
    const pieces = <T>(rows: Record<string, T>): Record<string, T> => {
      const out = { ...rows };
      parent.forEach((p, i) => {
        if (rows[String(p)] !== undefined) out[String(units + i)] ??= rows[String(p)];
      });
      return out;
    };
    if (s.precinctDiv?.[place]) s.precinctDiv = { ...s.precinctDiv, [place]: pieces(s.precinctDiv[place]) };
    if (s.precinctPref?.[place]) s.precinctPref = { ...s.precinctPref, [place]: pieces(s.precinctPref[place]) };
    const plan = b?.plans?.[place];
    const old = plan ? decodeAssign(plan, units, plan.n) : null;
    if (b && plan && old) b = { ...b, plans: { ...b.plans, [place]: encodeAssign(plan.n, [...Array.from({ length: units }, (_, i) => old[i] ?? 0), ...parent.map((p) => old[p] ?? 0)]) } };
    const moved = b?.xmoves && Object.entries(b.xmoves).filter(([k]) => k.startsWith(`${place}:`) && k.includes("."));
    if (b && moved?.length) {
      const xmoves = { ...b.xmoves };
      for (const [key, to] of moved) {
        const [head, at] = key.split(".");
        parent.forEach((p, i) => p === Number(at) && (xmoves[`${head}.${units + i}`] ??= to));
      }
      b = { ...b, xmoves };
    }
  }
  if (b) s.borders = b;
}

/** The British Isles: 3.5's numbering goes straight to today's; early 3.6's goes through the cut parishes. */
function toThree(s: Partial<Settings>, from: From): void {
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
