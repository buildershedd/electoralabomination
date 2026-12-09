/**
 * Edited state borders: counties moved between states, new states, deleted states.
 *
 * The edit is stored in `Settings.borders` as the difference from the real map: which counties
 * now belong to another state (or to none), which states were added, which were deleted. From it
 * the simulator builds the states in play: a changed or added state's population is the people in
 * its counties, its seats and electoral votes are apportioned from that, its precincts are the
 * precincts of its counties, and on election night its result is the sum of those precincts'
 * votes (each counted as part of the state it came from, then regrouped) — so a carved-out state
 * votes the way its own land votes.
 *
 * Only the 50 states and DC are editable here: their counties are the units of an edit. A deleted
 * state's counties belong to no state unless they were moved to one; land in no state is off the
 * map and votes nowhere. Expanded places can be deleted but not reshaped.
 */
import type { EntityDef, Vec3 } from "./types.ts";
import type { GeoData, Units } from "./geo.ts";

export interface AddedState {
  /** "N1", "N2", … */
  id: string;
  name: string;
  /** two to four letters, for tiles and labels */
  short: string;
}

export interface Borders {
  /** counties that left their state: county FIPS → the state that holds them now ("" = no state) */
  moves: Record<string, string>;
  /** states made in the editor */
  added: AddedState[];
  /** states taken off the map */
  removed: string[];
}

export const NO_BORDERS: Borders = { moves: {}, added: [], removed: [] };

/** True when the borders differ from the real map. */
export function hasBorders(b: Borders | undefined | null): b is Borders {
  return !!b && (Object.keys(b.moves).length > 0 || b.added.length > 0 || b.removed.length > 0);
}

export const MAX_ADDED = 40;
const ADDED_ID = /^N\d{1,3}$/;

/**
 * A saved or shared edit, checked: unknown states, bad FIPS, moves into deleted states and moves
 * that put a county back where it started are dropped. Undefined when nothing is left.
 */
export function sanitizeBorders(raw: unknown, stateIds: ReadonlySet<string>): Borders | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Partial<Borders>;
  const added: AddedState[] = [];
  const seen = new Set<string>();
  for (const a of Array.isArray(r.added) ? r.added : []) {
    if (!a || typeof a !== "object" || typeof a.id !== "string" || !ADDED_ID.test(a.id) || seen.has(a.id)) continue;
    seen.add(a.id);
    const name = typeof a.name === "string" && a.name.trim() ? a.name.trim().slice(0, 40) : a.id;
    const short = typeof a.short === "string" && a.short.trim() ? a.short.trim().slice(0, 4) : a.id;
    added.push({ id: a.id, name, short });
    if (added.length >= MAX_ADDED) break;
  }
  const removed = (Array.isArray(r.removed) ? r.removed : []).filter((id): id is string => typeof id === "string" && (stateIds.has(id) || seen.has(id)));
  const gone = new Set(removed);
  const valid = (id: string) => id === "" || ((stateIds.has(id) || seen.has(id)) && !gone.has(id));
  const moves: Record<string, string> = {};
  for (const [fips, to] of Object.entries(r.moves && typeof r.moves === "object" ? r.moves : {})) {
    if (!/^\d{5}$/.test(fips) || typeof to !== "string" || !valid(to)) continue;
    moves[fips] = to;
  }
  // a deleted new state is simply gone
  const out: Borders = { moves, added: added.filter((a) => !gone.has(a.id)), removed: removed.filter((id) => !seen.has(id)) };
  return hasBorders(out) ? out : undefined;
}

/** The edit applied to the county map. */
export interface BorderMap {
  /** identity of this edit (same edit, same key) */
  key: string;
  /** per global county index: the state it belongs to, or null (off the map) */
  stateOf: (string | null)[];
  /** state id → its global county indices */
  counties: Map<string, number[]>;
  /** states whose land differs from the real map (added states included) */
  changed: Set<string>;
  /** a changed state → the real states its land comes from */
  donors: Map<string, string[]>;
}

/** Where every county belongs under an edit. `entities` are the real states (kind state/district). */
export function borderMap(geo: GeoData, entities: readonly EntityDef[], b: Borders): BorderMap {
  const byFips = new Map(entities.filter((e) => e.fips).map((e) => [e.fips!, e.id]));
  const removed = new Set(b.removed);
  const stateOf: (string | null)[] = new Array(geo.counties.length).fill(null);
  const original: (string | null)[] = new Array(geo.counties.length).fill(null);
  geo.counties.forEach((c, i) => {
    const home = byFips.get(c.state) ?? null;
    original[i] = home;
    const moved = b.moves[c.fips];
    const to = moved !== undefined ? moved || null : home;
    stateOf[i] = to && !removed.has(to) ? to : null;
  });
  const counties = new Map<string, number[]>();
  stateOf.forEach((id, i) => {
    if (id) (counties.get(id) ?? counties.set(id, []).get(id)!).push(i);
  });
  const changed = new Set<string>();
  const donors = new Map<string, string[]>();
  for (const [id, list] of counties) {
    const from = new Set<string>();
    for (const i of list) if (original[i]) from.add(original[i]!);
    const realCount = original.filter((o) => o === id).length;
    const whole = from.size === 1 && from.has(id) && list.length === realCount;
    if (!whole) {
      changed.add(id);
      donors.set(id, [...from].sort());
    }
  }
  // a real state that lost every county is gone too
  return { key: JSON.stringify(b), stateOf, counties, changed, donors };
}

/**
 * The states in play under an edit: unchanged states as they are, changed and added states rebuilt
 * from their counties (population, ideology centre and 2024 result from the land they hold),
 * deleted and emptied states left out. Expanded places and anything else pass through, minus any
 * deleted ones.
 */
export function editedEntities(original: readonly EntityDef[], geo: GeoData, map: BorderMap, b: Borders): EntityDef[] {
  const removed = new Set(b.removed);
  const byId = new Map(original.map((e) => [e.id, e]));
  // each real state's share of its own counties' people, for scaling a decade's population
  const homePop = new Map<string, number>();
  for (const e of original) if (e.fips) homePop.set(e.id, (geo.byState.get(e.fips) ?? []).reduce((a, ci) => a + geo.counties[ci].pop, 0));
  const out: EntityDef[] = [];
  const build = (id: string, name: string, base: EntityDef | undefined): EntityDef | null => {
    const list = map.counties.get(id);
    if (!list || !list.length) return null;
    let pop = 0, d = 0, r = 0, t = 0, wsum = 0;
    const pos: Vec3 = [0, 0, 0];
    const imp: Vec3 = [0, 0, 0];
    const fips = new Map<string, number>();
    for (const ci of list) {
      const c = geo.counties[ci];
      const home = original.find((e) => e.fips === c.state);
      const scale = home && (homePop.get(home.id) ?? 0) > 0 ? home.pop / homePop.get(home.id)! : 1;
      const people = c.pop * scale;
      pop += people;
      d += c.d;
      r += c.r;
      t += c.t;
      fips.set(c.state, (fips.get(c.state) ?? 0) + people);
      if (home) {
        for (let k = 0; k < 3; k++) {
          pos[k] += home.pos[k] * people;
          imp[k] += home.imp[k] * people;
        }
        wsum += people;
      }
    }
    if (wsum > 0) for (let k = 0; k < 3; k++) {
      pos[k] /= wsum;
      imp[k] /= wsum;
    }
    const r2024: [number, number, number] | null = t > 0 ? [(d / t) * 100, (r / t) * 100, Math.max(0, 100 - ((d + r) / t) * 100)] : (base?.r2024 ?? null);
    // the tile: its own, or the biggest donor's
    const main = [...fips].sort((a, b2) => b2[1] - a[1])[0]?.[0];
    const anchor = base ?? original.find((e) => e.fips === main);
    return {
      id,
      name,
      kind: base?.kind === "district" ? "district" : "state",
      fips: base?.fips ?? null,
      pop: Math.round(pop),
      col: anchor?.col ?? 0,
      row: anchor?.row ?? 0,
      pos,
      imp,
      r2024,
    };
  };
  for (const e of original) {
    if (removed.has(e.id)) continue;
    if (e.kind === "expanded" || !e.fips) {
      out.push(e);
      continue;
    }
    if (!map.changed.has(e.id)) {
      if (map.counties.get(e.id)?.length) out.push(e);
      continue;
    }
    const ed = build(e.id, e.name, e);
    if (ed) out.push(ed);
  }
  for (const a of b.added) {
    const ed = build(a.id, a.name, undefined);
    if (ed) out.push(ed);
  }
  // new states sit on free tiles next to where their land came from
  placeTiles(out, byId);
  return out;
}

function placeTiles(list: EntityDef[], real: Map<string, EntityDef>) {
  const taken = new Set(list.filter((e) => real.get(e.id) === e || (real.has(e.id) && e.fips)).map((e) => `${e.col},${e.row}`));
  for (const e of list) {
    if (real.has(e.id)) continue;
    const spots: [number, number][] = [];
    for (let rad = 1; rad < 12 && !spots.length; rad++)
      for (let dc = -rad; dc <= rad; dc++)
        for (let dr = -rad; dr <= rad; dr++) {
          if (Math.max(Math.abs(dc), Math.abs(dr)) !== rad) continue;
          const c = e.col + dc, r = e.row + dr;
          if (c >= 0 && r >= 0 && !taken.has(`${c},${r}`)) spots.push([c, r]);
        }
    if (spots.length) {
      spots.sort((a, b) => Math.hypot(a[0] - e.col, a[1] - e.row) - Math.hypot(b[0] - e.col, b[1] - e.row));
      e.col = spots[0][0];
      e.row = spots[0][1];
    }
    taken.add(`${e.col},${e.row}`);
  }
}

/** One part of an edited state: a real state's voting units, and which of them it keeps. */
export interface UnitPart {
  state: string;
  units: Units;
  keep: number[];
}

/**
 * The voting units of an edited state: the kept units of every part, in part order, with their
 * borders: neighbours inside a part stay neighbours; across parts, units in neighbouring counties
 * are joined at their nearest pair; anything still apart is joined to its nearest unit.
 * `from[i]` is the part and unit each one came from.
 */
export function mergeUnits(geo: GeoData, id: string, parts: UnitPart[]): { units: Units; from: { part: number; unit: number }[] } {
  const n = parts.reduce((a, p) => a + p.keep.length, 0);
  const u: Units = {
    state: id,
    precinct: parts.every((p) => p.units.precinct),
    n,
    x: new Float32Array(n),
    y: new Float32Array(n),
    area: new Float32Array(n),
    pop: new Float64Array(n),
    d: new Float64Array(n),
    r: new Float64Array(n),
    t: new Float64Array(n),
    county: new Int32Array(n),
    geom: new Int32Array(n).fill(-1),
    adj0: new Int32Array(n + 1),
    adj: new Int32Array(0),
  };
  const from: { part: number; unit: number }[] = [];
  const nb: Set<number>[] = Array.from({ length: n }, () => new Set<number>());
  let at = 0;
  const local: Map<number, number>[] = [];
  parts.forEach((p, pi) => {
    const m = new Map<number, number>();
    for (const k of p.keep) {
      m.set(k, at);
      u.x[at] = p.units.x[k];
      u.y[at] = p.units.y[k];
      u.area[at] = p.units.area[k];
      u.pop[at] = p.units.pop[k];
      u.d[at] = p.units.d[k];
      u.r[at] = p.units.r[k];
      u.t[at] = p.units.t[k];
      u.county[at] = p.units.county[k];
      // shapes stay with their own state's files; a single-part state keeps its precinct shapes
      u.geom[at] = parts.length === 1 ? p.units.geom[k] : -1;
      from.push({ part: pi, unit: k });
      at++;
    }
    for (const k of p.keep) {
      const i = m.get(k)!;
      for (let a = p.units.adj0[k]; a < p.units.adj0[k + 1]; a++) {
        const j = m.get(p.units.adj[a]);
        if (j !== undefined && j !== i) {
          nb[i].add(j);
          nb[j].add(i);
        }
      }
    }
    local.push(m);
  });
  // across parts: neighbouring counties held by different parts meet at their nearest units
  if (parts.length > 1) {
    const byCounty = new Map<number, number[]>();
    for (let i = 0; i < n; i++) (byCounty.get(u.county[i]) ?? byCounty.set(u.county[i], []).get(u.county[i])!).push(i);
    const partOf = new Int32Array(n);
    from.forEach((f, i) => (partOf[i] = f.part));
    for (const [ci, list] of byCounty) {
      for (const cj of geo.countyNb[ci] ?? []) {
        if (cj <= ci) continue;
        const other = byCounty.get(cj);
        if (!other) continue;
        if (partOf[list[0]] === partOf[other[0]]) continue;
        let bi = -1, bj = -1, bd = Infinity;
        for (const i of list) for (const j of other) {
          const dd = (u.x[i] - u.x[j]) ** 2 + (u.y[i] - u.y[j]) ** 2;
          if (dd < bd) { bd = dd; bi = i; bj = j; }
        }
        if (bi >= 0) {
          nb[bi].add(bj);
          nb[bj].add(bi);
        }
      }
    }
  }
  joinComponents(n, u.x, u.y, nb);
  const flat: number[] = [];
  for (let i = 0; i < n; i++) {
    u.adj0[i] = flat.length;
    for (const j of nb[i]) flat.push(j);
  }
  u.adj0[n] = flat.length;
  u.adj = Int32Array.from(flat);
  return { units: u, from };
}

/** Join every separate group of units to its nearest neighbour, so a district map can be drawn. */
function joinComponents(n: number, x: ArrayLike<number>, y: ArrayLike<number>, nb: Set<number>[]) {
  for (;;) {
    const comp = new Int32Array(n).fill(-1);
    let c = 0;
    for (let s = 0; s < n; s++) {
      if (comp[s] >= 0) continue;
      const stack = [s];
      comp[s] = c;
      while (stack.length) {
        const i = stack.pop()!;
        for (const j of nb[i]) if (comp[j] < 0) { comp[j] = c; stack.push(j); }
      }
      c++;
    }
    if (c <= 1) return;
    // join the smallest group to its nearest unit outside it
    const size = new Int32Array(c);
    for (let i = 0; i < n; i++) size[comp[i]]++;
    let small = 0;
    for (let k = 1; k < c; k++) if (size[k] < size[small]) small = k;
    let bi = -1, bj = -1, bd = Infinity;
    for (let i = 0; i < n; i++) {
      if (comp[i] !== small) continue;
      for (let j = 0; j < n; j++) {
        if (comp[j] === small) continue;
        const dd = (x[i] - x[j]) ** 2 + (y[i] - y[j]) ** 2;
        if (dd < bd) { bd = dd; bi = i; bj = j; }
      }
    }
    if (bi < 0) return;
    nb[bi].add(bj);
    nb[bj].add(bi);
  }
}

// ── checks the editor shows ────────────────────────────────────────────────────

/** How many separate pieces each state's land is in (1 = contiguous), by county borders. */
export function statePieces(geo: GeoData, map: BorderMap): Map<string, number> {
  const out = new Map<string, number>();
  for (const [id, list] of map.counties) {
    const inState = new Set(list);
    const seen = new Set<number>();
    let pieces = 0;
    for (const s of list) {
      if (seen.has(s)) continue;
      pieces++;
      const stack = [s];
      seen.add(s);
      while (stack.length) {
        const i = stack.pop()!;
        for (const j of geo.countyNb[i] ?? []) if (inState.has(j) && !seen.has(j)) { seen.add(j); stack.push(j); }
      }
    }
    out.set(id, pieces);
  }
  return out;
}

/** Districts' population against the ideal: the largest deviation, as a fraction (0.01 = 1%). */
export function maxDeviation(dPop: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < dPop.length; i++) sum += dPop[i];
  const ideal = sum / Math.max(1, dPop.length);
  let worst = 0;
  for (let i = 0; i < dPop.length; i++) worst = Math.max(worst, Math.abs(dPop[i] - ideal) / Math.max(1, ideal));
  return worst;
}

/** The next free id for a new state. */
export function nextStateId(b: Borders): string {
  const used = new Set(b.added.map((a) => a.id));
  for (let i = 1; ; i++) if (!used.has(`N${i}`)) return `N${i}`;
}

// ── editing operations (pure: each returns a new Borders) ───────────────────────

/** Move counties (by FIPS) to a state ("" = no state). A county moved home is no longer a move. */
export function moveCounties(b: Borders, geo: GeoData, entities: readonly EntityDef[], fipsList: string[], to: string): Borders {
  const home = new Map(entities.filter((e) => e.fips).map((e) => [e.fips!, e.id]));
  const byFips = new Map(geo.counties.map((c) => [c.fips, c.state]));
  const moves = { ...b.moves };
  for (const f of fipsList) {
    const st = byFips.get(f);
    if (!st) continue;
    if (home.get(st) === to) delete moves[f];
    else moves[f] = to;
  }
  return { ...b, moves };
}

/** A new state made of these counties. */
export function addState(b: Borders, geo: GeoData, entities: readonly EntityDef[], name: string, short: string, fipsList: string[]): { borders: Borders; id: string } {
  const id = nextStateId(b);
  const next: Borders = { ...b, added: [...b.added, { id, name, short }] };
  return { borders: moveCounties(next, geo, entities, fipsList, id), id };
}

/** Delete a state: its land goes to `into` (merge) or to no state. */
export function deleteState(b: Borders, map: BorderMap, geo: GeoData, entities: readonly EntityDef[], id: string, into = ""): Borders {
  const fipsList = (map.counties.get(id) ?? []).map((ci) => geo.counties[ci].fips);
  let next = into ? moveCounties(b, geo, entities, fipsList, into) : b;
  if (b.added.some((a) => a.id === id)) {
    next = { ...next, added: next.added.filter((a) => a.id !== id), moves: Object.fromEntries(Object.entries(next.moves).filter(([, to]) => to !== id)) };
  } else if (!into) {
    next = { ...next, removed: [...new Set([...next.removed, id])], moves: Object.fromEntries(Object.entries(next.moves).filter(([, to]) => to !== id)) };
  }
  return next;
}

/** Bring a deleted state back with its own counties (moves out of it stay). */
export function restoreState(b: Borders, id: string): Borders {
  return { ...b, removed: b.removed.filter((x) => x !== id) };
}

/** Rename a new state. */
export function renameState(b: Borders, id: string, name: string, short: string): Borders {
  return { ...b, added: b.added.map((a) => (a.id === id ? { ...a, name: name.trim().slice(0, 40) || a.name, short: short.trim().slice(0, 4) || a.short } : a)) };
}
