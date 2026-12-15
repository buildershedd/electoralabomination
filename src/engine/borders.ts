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
 * Only the 50 states and DC are edited as counties. Expanded places (Canada, Mexico, the
 * Caribbean, the British Isles and the rest) are edited as whole places, as their admin
 * counties, or as one admin precinct: `xmoves` keys are `PLACE:*`, `PLACE:countyIndex`, or
 * `PLACE:countyIndex.precinctIndex` (indexes in the place's admin file, not its voting-unit
 * regions). A deleted state's counties belong to no state unless they were moved to one;
 * land in no state is off the map and votes nowhere.
 */
import type { EntityDef, Vec3 } from "./types.ts";
import type { GeoData, Units } from "./geo.ts";

export interface AddedState {
  /** "N1", "N2", … */
  id: string;
  name: string;
  /** two to four letters, for tiles and labels */
  short: string;
  /** its colour in the editor ("#rrggbb"); absent = chosen to differ from its neighbours */
  color?: string;
}

export interface Borders {
  /** counties that left their state: county FIPS → the state that holds them now ("" = no state) */
  moves: Record<string, string>;
  /** states made in the editor */
  added: AddedState[];
  /** states taken off the map */
  removed: string[];
  /** single precincts that left their county's state: "home state:unit index" → state ("" = no state) */
  pmoves?: Record<string, string>;
  /** district maps drawn by hand: state → seats and one district per voting unit (see encodeAssign) */
  plans?: Record<string, HandPlan>;
  /** the real states' own names, abbreviations and editor colours, where the user changed them */
  renamed?: Record<string, StateLabel>;
  /** land in no state is drawn as water: the coast follows the states' edges */
  sea?: boolean;
  /**
   * Expanded admin counties (or a whole place) that left home.
   * `PLACE:*` is the whole place; `PLACE:n` is one admin county (index into the place's
   * admin counties, not its voting-unit regions). The value is the place that holds it, or "" for no state.
   */
  xmoves?: Record<string, string>;
}

/** A real state's name, abbreviation (two to four letters) and editor colour, each only where changed. */
export interface StateLabel {
  name?: string;
  short?: string;
  color?: string;
}

/** A hand-drawn district map: `d` holds each voting unit's district, in the state's unit order. */
export interface HandPlan {
  n: number;
  d: string;
}

export const NO_BORDERS: Borders = { moves: {}, added: [], removed: [] };

/** True when the borders differ from the real map. */
export function hasBorders(b: Borders | undefined | null): b is Borders {
  if (!b) return false;
  return hasLandEdits(b) || (!!b.plans && Object.keys(b.plans).length > 0) || (!!b.renamed && Object.keys(b.renamed).length > 0);
}

/** True when the edit changes which land belongs to which state (hand-drawn districts alone don't). */
export function hasLandEdits(b: Borders | undefined | null): boolean {
  return !!b && (Object.keys(b.moves).length > 0 || b.added.length > 0 || b.removed.length > 0 || (!!b.pmoves && Object.keys(b.pmoves).length > 0) || (!!b.xmoves && Object.keys(b.xmoves).length > 0));
}

// ── hand-drawn districts: one character per unit (two when there are more than 64 districts) ──
const ALPHA = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
export const MAX_HAND_SEATS = 4095;

export function encodeAssign(n: number, assign: ArrayLike<number>): HandPlan {
  let d = "";
  const wide = n > 64;
  for (let i = 0; i < assign.length; i++) {
    const v = Math.max(0, Math.min(n - 1, assign[i] | 0));
    d += wide ? ALPHA[v >> 6] + ALPHA[v & 63] : ALPHA[v];
  }
  return { n, d };
}

/** Each unit's district, or null when the map doesn't fit these units or seats. */
export function decodeAssign(p: HandPlan | undefined, units: number, n: number): Int32Array | null {
  if (!p || p.n !== n) return null;
  const wide = n > 64;
  if (p.d.length !== units * (wide ? 2 : 1)) return null;
  const out = new Int32Array(units);
  for (let i = 0; i < units; i++) {
    const v = wide ? ALPHA.indexOf(p.d[2 * i]) * 64 + ALPHA.indexOf(p.d[2 * i + 1]) : ALPHA.indexOf(p.d[i]);
    if (v < 0 || v >= n) return null;
    out[i] = v;
  }
  return out;
}

export const MAX_ADDED = 40;
const ADDED_ID = /^N\d{1,3}$/;

/**
 * A saved or shared edit, checked: unknown states, bad FIPS, moves into deleted states and moves
 * that put a county back where it started are dropped. Undefined when nothing is left.
 */
export function sanitizeBorders(raw: unknown, stateIds: ReadonlySet<string>, expandedIds: ReadonlySet<string> = new Set()): Borders | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Partial<Borders>;
  const added: AddedState[] = [];
  const seen = new Set<string>();
  for (const a of Array.isArray(r.added) ? r.added : []) {
    if (!a || typeof a !== "object" || typeof a.id !== "string" || !ADDED_ID.test(a.id) || seen.has(a.id)) continue;
    seen.add(a.id);
    const name = typeof a.name === "string" && a.name.trim() ? a.name.trim().slice(0, 40) : a.id;
    const short = typeof a.short === "string" && a.short.trim() ? a.short.trim().slice(0, 4) : a.id;
    const color = typeof a.color === "string" && /^#[0-9a-f]{6}$/i.test(a.color) ? a.color.toLowerCase() : undefined;
    added.push(color ? { id: a.id, name, short, color } : { id: a.id, name, short });
    if (added.length >= MAX_ADDED) break;
  }
  const removed = (Array.isArray(r.removed) ? r.removed : []).filter((id): id is string => typeof id === "string" && (stateIds.has(id) || expandedIds.has(id) || seen.has(id)));
  const gone = new Set(removed);
  const valid = (id: string) => id === "" || ((stateIds.has(id) || expandedIds.has(id) || seen.has(id)) && !gone.has(id));
  const moves: Record<string, string> = {};
  for (const [fips, to] of Object.entries(r.moves && typeof r.moves === "object" ? r.moves : {})) {
    if (!/^\d{5}$/.test(fips) || typeof to !== "string" || !valid(to)) continue;
    moves[fips] = to;
  }
  const pmoves: Record<string, string> = {};
  for (const [key, to] of Object.entries(r.pmoves && typeof r.pmoves === "object" ? r.pmoves : {})) {
    const m = /^([A-Z]{2}):(\d{1,6})$/.exec(key);
    if (!m || !stateIds.has(m[1]) || typeof to !== "string" || !valid(to)) continue;
    pmoves[key] = to;
  }
  const plans: Record<string, HandPlan> = {};
  for (const [id, p] of Object.entries(r.plans && typeof r.plans === "object" ? r.plans : {})) {
    if (!(stateIds.has(id) || expandedIds.has(id) || seen.has(id)) || gone.has(id) || !p || typeof p !== "object") continue;
    const { n, d } = p as HandPlan;
    if (!Number.isInteger(n) || n < 2 || n > MAX_HAND_SEATS || typeof d !== "string" || d.length > 400000 || !/^[0-9A-Za-z_-]*$/.test(d)) continue;
    plans[id] = { n, d };
  }
  const renamed: Record<string, StateLabel> = {};
  for (const [id, l] of Object.entries(r.renamed && typeof r.renamed === "object" ? r.renamed : {})) {
    if (!(stateIds.has(id) || expandedIds.has(id)) || gone.has(id) || !l || typeof l !== "object") continue;
    const lab = cleanLabel(l as StateLabel);
    if (lab) renamed[id] = lab;
  }
  const xmoves: Record<string, string> = {};
  for (const [key, to] of Object.entries(r.xmoves && typeof r.xmoves === "object" ? r.xmoves : {})) {
    const m = /^([A-Z]{2,4}):(\*|\d{1,4}(?:\.\d{1,5})?)$/.exec(key);
    if (!m || !expandedIds.has(m[1]) || typeof to !== "string" || !valid(to)) continue;
    if (m[2] === "*" && to === m[1]) continue;
    xmoves[key] = to;
  }
  // a deleted new state is simply gone
  const out: Borders = { moves, added: added.filter((a) => !gone.has(a.id)), removed: removed.filter((id) => !seen.has(id)) };
  if (Object.keys(pmoves).length) out.pmoves = pmoves;
  if (Object.keys(plans).length) out.plans = plans;
  if (Object.keys(renamed).length) out.renamed = renamed;
  if (Object.keys(xmoves).length) out.xmoves = xmoves;
  if (r.sea === true) out.sea = true;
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
  /** single precincts moved: home state → unit index → its state (null = no state) */
  pmoves: Map<string, Map<number, string | null>>;
  /** counties a state holds only some precincts of (besides `counties`) */
  partial: Map<string, number[]>;
  /**
   * Expanded land blended into a place's vote, in raw people (the same units as a US county's pop).
   * A US state's `own` stays 0: its counties are already blended. An expanded place's `own` is the
   * raw population it still holds.
   */
  xweight: Map<string, XWeight>;
}

/** Raw population of an expanded place's admin counties, once both files have loaded. */
export interface XLand {
  n: number;
  pop: number[];
  d: number[];
  r: number[];
  t: number[];
  /** one entry per admin precinct, same order as the admin file, when those populations are known */
  prec?: { county: number; pop: number; d: number; r: number; t: number }[];
}

/** How much of an expanded donor a place still holds or has taken, in raw people. */
export interface XWeight {
  own: number;
  take: Map<string, number>;
}

/** Which state a voting unit belongs to under an edit. */
export function unitOwner(map: BorderMap, home: string, k: number, county: number): string | null {
  const p = map.pmoves.get(home)?.get(k);
  return p !== undefined ? p : (map.stateOf[county] ?? null);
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
  // single precincts: who they belong to now, and which states that touches
  const pmoves = new Map<string, Map<number, string | null>>();
  const extraFrom = new Map<string, Set<string>>();
  const touched = new Set<string>();
  for (const [key, to0] of Object.entries(b.pmoves ?? {})) {
    const [home, ks] = key.split(":");
    const to = to0 && !removed.has(to0) ? to0 : null;
    (pmoves.get(home) ?? pmoves.set(home, new Map()).get(home)!).set(Number(ks), to);
    touched.add(home);
    if (to) {
      touched.add(to);
      (extraFrom.get(to) ?? extraFrom.set(to, new Set()).get(to)!).add(home);
    }
  }
  const changed = new Set<string>();
  const donors = new Map<string, string[]>();
  const ids = new Set([...counties.keys(), ...extraFrom.keys()]);
  for (const id of ids) {
    const list = counties.get(id) ?? [];
    const from = new Set<string>(extraFrom.get(id) ?? []);
    for (const i of list) if (original[i]) from.add(original[i]!);
    const realCount = original.filter((o) => o === id).length;
    const whole = from.size === 1 && from.has(id) && list.length === realCount && !touched.has(id);
    if (!whole) {
      changed.add(id);
      donors.set(id, [...from].sort());
    }
  }
  // counties where a state holds moved precincts but not the county itself
  const partial = new Map<string, number[]>();
  // (filled in by the engine, which knows each unit's county; see notePartial)
  return { key: JSON.stringify([b.moves, b.added.map((a) => a.id), b.removed, b.pmoves ?? null, b.xmoves ?? null]), stateOf, counties, changed, donors, pmoves, partial, xweight: new Map() };
}

/**
 * The states in play under an edit: unchanged states as they are, changed and added states rebuilt
 * from their counties (population, ideology centre and 2024 result from the land they hold),
 * deleted and emptied states left out. Expanded places are rebuilt when their land moves.
 */
export function editedEntities(original: readonly EntityDef[], geo: GeoData, map: BorderMap, b: Borders, unitsOf?: (id: string) => Units | undefined, xOf?: (id: string) => XLand | undefined): EntityDef[] {
  const removed = new Set(b.removed);
  const byId = new Map(original.map((e) => [e.id, e]));
  // each real state's share of its own counties' people, for scaling a decade's population
  const homePop = new Map<string, number>();
  for (const e of original) if (e.fips) homePop.set(e.id, (geo.byState.get(e.fips) ?? []).reduce((a, ci) => a + geo.counties[ci].pop, 0));
  const scaleOf = (home: EntityDef | undefined) => (home && (homePop.get(home.id) ?? 0) > 0 ? home.pop / homePop.get(home.id)! : 1);
  // single moved precincts: what each state gains or loses on top of its counties
  interface Delta { pop: number; d: number; r: number; t: number; w: number; pos: Vec3; imp: Vec3; fips: Map<string, number> }
  const deltas = new Map<string, Delta>();
  const delta = (id: string) => deltas.get(id) ?? deltas.set(id, { pop: 0, d: 0, r: 0, t: 0, w: 0, pos: [0, 0, 0], imp: [0, 0, 0], fips: new Map() }).get(id)!;
  map.partial.clear();
  for (const [homeId, moved] of map.pmoves) {
    const u = unitsOf?.(homeId);
    const home = byId.get(homeId);
    if (!u || !home) continue;
    const sc = scaleOf(home);
    for (const [k, to] of moved) {
      if (k >= u.n) continue;
      const ci = u.county[k];
      const from = map.stateOf[ci] ?? null;
      if (from === to) continue;
      const people = u.pop[k] * sc;
      const apply = (id: string, sign: number) => {
        const x = delta(id);
        x.pop += sign * people;
        x.d += sign * u.d[k];
        x.r += sign * u.r[k];
        x.t += sign * u.t[k];
        x.w += sign * people;
        for (let q = 0; q < 3; q++) {
          x.pos[q] += sign * home.pos[q] * people;
          x.imp[q] += sign * home.imp[q] * people;
        }
        if (home.fips) x.fips.set(home.fips, (x.fips.get(home.fips) ?? 0) + sign * people);
      };
      if (from) apply(from, -1);
      if (to) {
        apply(to, 1);
        const pl = map.partial.get(to) ?? map.partial.set(to, []).get(to)!;
        if (!pl.includes(ci) && map.stateOf[ci] !== to) pl.push(ci);
      }
    }
  }
  const out: EntityDef[] = [];
  const build = (id: string, name: string, base: EntityDef | undefined): EntityDef | null => {
    const list = map.counties.get(id) ?? [];
    const dx = deltas.get(id);
    if (!list.length && !(dx && dx.pop > 0)) return null;
    let pop = dx?.pop ?? 0, d = dx?.d ?? 0, r = dx?.r ?? 0, t = dx?.t ?? 0, wsum = dx?.w ?? 0;
    const pos: Vec3 = dx ? [...dx.pos] as Vec3 : [0, 0, 0];
    const imp: Vec3 = dx ? [...dx.imp] as Vec3 : [0, 0, 0];
    const fips = new Map<string, number>(dx?.fips ?? []);
    for (const ci of list) {
      const c = geo.counties[ci];
      const home = original.find((e) => e.fips === c.state);
      const people = c.pop * scaleOf(home);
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
      kind: base?.kind === "district" ? "district" : base?.kind === "expanded" ? "expanded" : "state",
      fips: base?.fips ?? null,
      pop: Math.max(0, Math.round(pop)),
      col: anchor?.col ?? 0,
      row: anchor?.row ?? 0,
      pos,
      imp,
      r2024,
      ...(base?.lean != null ? { lean: base.lean } : {}),
    };
  };
  // expanded land: whole places can move before their admin files load; a split waits for those files
  interface Gain { pop: number; d: number; r: number; t: number; w: number; pos: Vec3; imp: Vec3 }
  const gains = new Map<string, Gain>();
  const xweight = new Map<string, XWeight>();
  const gainOf = (id: string): Gain => gains.get(id) ?? gains.set(id, { pop: 0, d: 0, r: 0, t: 0, w: 0, pos: [0, 0, 0], imp: [0, 0, 0] }).get(id)!;
  const weightOf = (id: string): XWeight => xweight.get(id) ?? xweight.set(id, { own: 0, take: new Map() }).get(id)!;
  const addPeople = (id: string, src: EntityDef, people: number, vd: number, vr: number, vt: number) => {
    if (!(people > 0) && !(vt > 0)) return;
    const g = gainOf(id);
    g.pop += people;
    g.d += vd;
    g.r += vr;
    g.t += vt;
    g.w += Math.max(0, people);
    for (let k = 0; k < 3; k++) {
      g.pos[k] += src.pos[k] * Math.max(0, people);
      g.imp[k] += src.imp[k] * Math.max(0, people);
    }
  };
  const takeRaw = (dest: string, donor: string, raw: number) => {
    if (!dest || dest === donor || !(raw > 0)) return;
    const w = weightOf(dest);
    w.take.set(donor, (w.take.get(donor) ?? 0) + raw);
  };
  const votesOf = (e: EntityDef) => {
    const tot = Math.max(e.pop, 1);
    if (e.r2024 && e.r2024[0] + e.r2024[1] + e.r2024[2] > 0) return { d: (e.r2024[0] / 100) * tot, r: (e.r2024[1] / 100) * tot, t: tot };
    if (typeof e.lean === "number") return { d: e.lean * tot, r: (1 - e.lean) * tot, t: tot };
    return { d: 0, r: 0, t: 0 };
  };
  const splitDone = new Set<string>();
  for (const e of original) {
    if (e.kind !== "expanded") continue;
    const prefix = `${e.id}:`;
    let star: string | undefined;
    let partial = false;
    for (const [k, v] of Object.entries(b.xmoves ?? {})) {
      if (!k.startsWith(prefix)) continue;
      if (k.slice(prefix.length) === "*") star = v;
      else partial = true;
    }
    const gone = removed.has(e.id);
    const stats = xOf?.(e.id);
    if (stats && (star !== undefined || partial || gone)) {
      let sum = 0;
      for (let i = 0; i < stats.n; i++) sum += stats.pop[i];
      const scale = sum > 0 ? e.pop / sum : 0;
      const syn = votesOf(e);
      const give = (to: string, raw: number, vd: number, vr: number, vt: number) => {
        const people = raw * scale;
        if (to === e.id) {
          addPeople(e.id, e, people, vd, vr, vt);
          weightOf(e.id).own += raw;
        } else if (to) {
          addPeople(to, e, people, vd, vr, vt);
          takeRaw(to, e.id, raw);
        }
      };
      const xkeys = Object.keys(b.xmoves ?? {});
      for (let i = 0; i < stats.n; i++) {
        const mine = stats.prec
          ?.map((p, j) => ({ ...p, j }))
          .filter((p) => p.county === i && xkeys.some((k) => k.startsWith(`${e.id}:${i}.`)));
        if (mine && mine.length && xkeys.some((k) => k.startsWith(`${e.id}:${i}.`))) {
          const psum = mine.reduce((a, p) => a + Math.max(0, p.pop), 0);
          for (const p of mine) {
            const f = psum > 0 ? Math.max(0, p.pop) / psum : 1 / mine.length;
            const raw = stats.pop[i] * f;
            let vd = stats.d[i] * f, vr = stats.r[i] * f, vt = stats.t[i] * f;
            if (!(stats.t[i] > 0) && sum > 0) {
              const g = (stats.pop[i] / sum) * f;
              vd = syn.d * g;
              vr = syn.r * g;
              vt = syn.t * g;
            }
            give(expandedOwner(b, e.id, i, p.j), raw, vd, vr, vt);
          }
          continue;
        }
        const raw = stats.pop[i];
        let vd = stats.d[i], vr = stats.r[i], vt = stats.t[i];
        if (!(vt > 0) && sum > 0) {
          const f = raw / sum;
          vd = syn.d * f;
          vr = syn.r * f;
          vt = syn.t * f;
        }
        give(expandedOwner(b, e.id, i), raw, vd, vr, vt);
      }
      splitDone.add(e.id);
    } else if (!stats && !partial && (star !== undefined || gone)) {
      const to = expandedOwner(b, e.id, "*");
      const syn = votesOf(e);
      if (to && to !== e.id) {
        addPeople(to, e, e.pop, syn.d, syn.r, syn.t);
        takeRaw(to, e.id, e.pop);
      } else if (to === e.id) {
        addPeople(e.id, e, e.pop, syn.d, syn.r, syn.t);
        weightOf(e.id).own += e.pop;
      }
      splitDone.add(e.id);
    }
  }
  const fold = (ed: EntityDef, g: Gain | undefined) => {
    if (!g || (!(g.pop > 0) && !(g.t > 0))) return;
    const w0 = Math.max(0, ed.pop);
    if (g.w > 0) {
      const w = w0 + g.w;
      for (let k = 0; k < 3; k++) {
        ed.pos[k] = (ed.pos[k] * w0 + g.pos[k]) / w;
        ed.imp[k] = (ed.imp[k] * w0 + g.imp[k]) / w;
      }
    }
    if (g.t > 0) {
      const prevT = ed.r2024 ? w0 : 0;
      const vd = (ed.r2024 ? (ed.r2024[0] / 100) * prevT : 0) + g.d;
      const vr = (ed.r2024 ? (ed.r2024[1] / 100) * prevT : 0) + g.r;
      const vt = prevT + g.t;
      if (vt > 0) ed.r2024 = [(vd / vt) * 100, (vr / vt) * 100, Math.max(0, 100 - ((vd + vr) / vt) * 100)];
    }
    ed.pop = Math.max(0, Math.round(w0 + g.pop));
  };
  const blankOf = (e: EntityDef, name: string): EntityDef => ({ ...e, name, pop: 0, pos: [0, 0, 0], imp: [0, 0, 0], r2024: null });
  for (const e of original) {
    if (e.kind === "expanded") {
      const us = map.counties.get(e.id) ?? [];
      const g = gains.get(e.id);
      const keepNative = !splitDone.has(e.id) && !removed.has(e.id);
      const touched = splitDone.has(e.id) || removed.has(e.id) || us.length > 0 || !!(g && g.pop > 0);
      if (!touched) {
        out.push(e);
        continue;
      }
      if (removed.has(e.id) && !keepNative && !us.length && !(g && g.pop > 0)) continue;
      const name = e.name;
      let ed = us.length ? build(e.id, name, e) : null;
      if (!ed) ed = blankOf(e, name);
      if (keepNative) {
        const syn = votesOf(e);
        fold(ed, { pop: e.pop, d: syn.d, r: syn.r, t: syn.t, w: e.pop, pos: e.pos.map((v) => v * e.pop) as Vec3, imp: e.imp.map((v) => v * e.pop) as Vec3 });
        weightOf(e.id).own += e.pop;
      }
      fold(ed, g);
      ed.kind = "expanded";
      ed.fips = null;
      if (ed.pop <= 0 && !us.length) continue;
      map.changed.add(e.id);
      if (!map.donors.has(e.id)) map.donors.set(e.id, [e.id]);
      out.push(ed);
      continue;
    }
    if (removed.has(e.id)) continue;
    if (!e.fips) {
      out.push(e);
      continue;
    }
    const g = gains.get(e.id);
    if (!map.changed.has(e.id) && !(g && g.pop > 0)) {
      if (map.counties.get(e.id)?.length) out.push(e);
      continue;
    }
    const name = e.name;
    let ed = map.changed.has(e.id) ? build(e.id, name, e) : null;
    if (!ed) ed = g && g.pop > 0 ? { ...e, name, pos: [...e.pos] as Vec3, imp: [...e.imp] as Vec3, r2024: e.r2024 ? [e.r2024[0], e.r2024[1], e.r2024[2]] : null } : null;
    if (!ed) continue;
    if (!map.changed.has(e.id)) {
      ed = { ...ed, pos: [...ed.pos] as Vec3, imp: [...ed.imp] as Vec3, r2024: ed.r2024 ? [ed.r2024[0], ed.r2024[1], ed.r2024[2]] : null };
    }
    fold(ed, g);
    if (g && g.pop > 0) {
      map.changed.add(e.id);
      if (!map.donors.has(e.id)) map.donors.set(e.id, [e.id]);
    }
    if (ed.pop > 0) out.push(ed);
  }
  for (const a of b.added) {
    const g = gains.get(a.id);
    let ed = build(a.id, a.name, undefined);
    if (!ed && g && g.pop > 0) ed = { id: a.id, name: a.name, kind: "state", fips: null, pop: 0, col: 0, row: 0, pos: [0, 0, 0], imp: [0, 0, 0], r2024: null };
    if (!ed) continue;
    fold(ed, g);
    if (g && g.pop > 0) {
      map.changed.add(a.id);
      if (!map.donors.has(a.id)) map.donors.set(a.id, [a.id]);
    }
    if (ed.pop > 0) out.push(ed);
  }
  map.xweight = xweight;
  // new states sit on free tiles next to where their land came from
  placeTiles(out, byId);
  return out;
}

function placeTiles(list: EntityDef[], real: Map<string, EntityDef>) {
  const taken = new Set(list.filter((e) => real.has(e.id)).map((e) => `${e.col},${e.row}`));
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
      // shapes stay in their own state's files: geom is this unit's own index (-1 still means a whole county), and the map borrows
      // each one's shape through `from` (ui/editedShapes.ts)
      u.geom[at] = p.units.geom[k] < 0 ? -1 : at;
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
export function moveCounties(b: Borders, geo: GeoData, entities: readonly EntityDef[], fipsList: string[], to: string, unitsOf?: (id: string) => Units | undefined): Borders {
  const home = new Map(entities.filter((e) => e.fips).map((e) => [e.fips!, e.id]));
  const byFips = new Map(geo.counties.map((c, i) => [c.fips, { st: c.state, i }]));
  const moves = { ...b.moves };
  const whole = new Map<string, Set<number>>();
  for (const f of fipsList) {
    const c = byFips.get(f);
    if (!c) continue;
    if (home.get(c.st) === to) delete moves[f];
    else moves[f] = to;
    const h = home.get(c.st);
    if (h) (whole.get(h) ?? whole.set(h, new Set()).get(h)!).add(c.i);
  }
  // a county moved whole takes its single moved precincts with it
  let pmoves = b.pmoves;
  if (pmoves && unitsOf) {
    pmoves = { ...pmoves };
    for (const key of Object.keys(pmoves)) {
      const [h, ks] = key.split(":");
      const u = whole.has(h) ? unitsOf(h) : undefined;
      if (u && whole.get(h)!.has(u.county[Number(ks)])) delete pmoves[key];
    }
  }
  return tidy({ ...b, moves, pmoves });
}

/** Move single precincts (units of their home state) to a state ("" = no state). */
export function movePrecincts(b: Borders, map: BorderMap, home: string, units: Units, ks: number[], to: string): Borders {
  const pmoves = { ...(b.pmoves ?? {}) };
  for (const k of ks) {
    if (k < 0 || k >= units.n) continue;
    const countyOwner = map.stateOf[units.county[k]] ?? "";
    if (countyOwner === to) delete pmoves[`${home}:${k}`];
    else pmoves[`${home}:${k}`] = to;
  }
  return tidy({ ...b, pmoves });
}

/** Keep (or with null drop) a hand-drawn district map for a state. */
export function setHandPlan(b: Borders, id: string, plan: HandPlan | null): Borders {
  const plans = { ...(b.plans ?? {}) };
  if (plan) plans[id] = plan;
  else delete plans[id];
  return tidy({ ...b, plans });
}

/** Leave out empty optional parts, so equal edits compare equal. */
function tidy(b: Borders): Borders {
  const out: Borders = { moves: b.moves, added: b.added, removed: b.removed };
  if (b.pmoves && Object.keys(b.pmoves).length) out.pmoves = b.pmoves;
  if (b.plans && Object.keys(b.plans).length) out.plans = b.plans;
  const renamed = b.renamed ? Object.fromEntries(Object.entries(b.renamed).filter(([id]) => !b.removed.includes(id))) : {};
  if (b.renamed && Object.keys(renamed).length) out.renamed = renamed;
  if (b.xmoves && Object.keys(b.xmoves).length) out.xmoves = b.xmoves;
  if (b.sea) out.sea = true;
  return out;
}

/** Draw land in no state as water (the coast following the states' edges), or as land again. */
export function setSea(b: Borders, on: boolean): Borders {
  return tidy({ ...b, sea: on });
}

/** a label with only its usable parts, or null when nothing is left */
function cleanLabel(l: StateLabel): StateLabel | null {
  const out: StateLabel = {};
  if (typeof l.name === "string" && l.name.trim()) out.name = l.name.trim().slice(0, 40);
  if (typeof l.short === "string" && l.short.trim()) out.short = l.short.trim().slice(0, 4);
  if (typeof l.color === "string" && /^#[0-9a-f]{6}$/i.test(l.color)) out.color = l.color.toLowerCase();
  return Object.keys(out).length ? out : null;
}
const isAdded = (b: Borders, id: string) => b.added.some((a) => a.id === id);
/** a real state's label after a change; `null` parts go back to the state's own */
function relabel(b: Borders, id: string, patch: { name?: string | null; short?: string | null; color?: string | null }): Borders {
  const cur: StateLabel = { ...(b.renamed?.[id] ?? {}) };
  for (const k of ["name", "short", "color"] as const) if (k in patch) {
    const v = patch[k];
    if (v === null || v === undefined || !String(v).trim()) delete cur[k];
    else cur[k] = v;
  }
  const lab = cleanLabel(cur);
  const renamed = { ...(b.renamed ?? {}) };
  if (lab) renamed[id] = lab;
  else delete renamed[id];
  return tidy({ ...b, renamed });
}

/** A new state made of these counties. */
export function addState(b: Borders, geo: GeoData, entities: readonly EntityDef[], name: string, short: string, fipsList: string[]): { borders: Borders; id: string } {
  const id = nextStateId(b);
  const next: Borders = { ...b, added: [...b.added, { id, name, short }] };
  return { borders: moveCounties(next, geo, entities, fipsList, id), id };
}

/** Who holds an expanded place, one of its admin counties, or one admin precinct. "" is no state. */
export function expandedOwner(b: Borders, place: string, region: number | "*", precinct?: number): string {
  const held = (raw: string | undefined): string => {
    const dest = raw !== undefined ? raw : b.removed.includes(place) ? "" : place;
    if (!dest) return "";
    if (dest !== place && b.removed.includes(dest)) return "";
    if (dest === place && b.removed.includes(place) && raw === undefined) return "";
    return dest;
  };
  if (typeof region === "number" && precinct !== undefined && precinct >= 0) {
    const spec = b.xmoves?.[`${place}:${region}.${precinct}`];
    if (spec !== undefined) return held(spec);
  }
  const spec = region === "*" ? undefined : b.xmoves?.[`${place}:${region}`];
  const raw = spec !== undefined ? spec : b.xmoves?.[`${place}:*`];
  return held(raw);
}

/**
 * Paint expanded land. `*` clears that place's keys and moves the whole place
 * (back to itself clears the edit). A county index overrides the whole-place move,
 * which is how one county is painted back onto a place that was given away.
 */
export function moveExpanded(b: Borders, place: string, parts: (number | "*")[], to: string): Borders {
  const xmoves = { ...(b.xmoves ?? {}) };
  let removed = b.removed;
  const clear = () => {
    for (const k of Object.keys(xmoves)) if (k.startsWith(`${place}:`)) delete xmoves[k];
  };
  if (parts.includes("*")) {
    clear();
    if (to === place) removed = removed.filter((id) => id !== place);
    else if (to === "") {
      removed = [...new Set([...removed, place])];
    } else {
      xmoves[`${place}:*`] = to;
      removed = removed.filter((id) => id !== place);
    }
  } else {
    const fallback = xmoves[`${place}:*`] !== undefined ? xmoves[`${place}:*`] : removed.includes(place) ? "" : place;
    for (const p of parts) {
      if (typeof p !== "number" || p < 0) continue;
      const key = `${place}:${p}`;
      for (const k of Object.keys(xmoves)) if (k.startsWith(`${key}.`)) delete xmoves[k];
      if (to === fallback) delete xmoves[key];
      else xmoves[key] = to;
    }
  }
  return tidy({ ...b, xmoves, removed });
}

/** Paint one admin precinct. A county-level paint clears these overrides so the county is one colour. */
export function moveExpandedPrecinct(b: Borders, place: string, county: number, precinct: number, to: string): Borders {
  const xmoves = { ...(b.xmoves ?? {}) };
  const key = `${place}:${county}.${precinct}`;
  if (to === expandedOwner(b, place, county)) delete xmoves[key];
  else xmoves[key] = to;
  return tidy({ ...b, xmoves });
}

/** Delete a state: its land goes to `into` (merge) or to no state. */
export function deleteState(b: Borders, map: BorderMap, geo: GeoData, entities: readonly EntityDef[], id: string, into = ""): Borders {
  const ent = entities.find((e) => e.id === id);
  const expanded = ent?.kind === "expanded" || (!ent && !b.added.some((a) => a.id === id));
  if (expanded) {
    let next = moveExpanded(b, id, ["*"], into);
    const fipsList = (map.counties.get(id) ?? []).map((ci) => geo.counties[ci].fips);
    if (into && fipsList.length) next = moveCounties(next, geo, entities, fipsList, into);
    if (next.pmoves) next = { ...next, pmoves: Object.fromEntries(Object.entries(next.pmoves).map(([k, to]) => [k, to === id ? into : to])) };
    next = setHandPlan(next, id, null);
    const xmoves = { ...(next.xmoves ?? {}) };
    for (const k of Object.keys(xmoves)) if (xmoves[k] === id) delete xmoves[k];
    if (!into) {
      next = {
        ...next,
        xmoves,
        removed: [...new Set([...next.removed, id])],
        moves: Object.fromEntries(Object.entries(next.moves).filter(([, to]) => to !== id)),
      };
    } else next = { ...next, xmoves };
    return tidy(next);
  }
  const fipsList = (map.counties.get(id) ?? []).map((ci) => geo.counties[ci].fips);
  let next = into ? moveCounties(b, geo, entities, fipsList, into) : b;
  // its single precincts go the same way, and its hand-drawn districts are gone
  if (next.pmoves) next = { ...next, pmoves: Object.fromEntries(Object.entries(next.pmoves).map(([k, to]) => [k, to === id ? into : to])) };
  next = setHandPlan(next, id, null);
  if (b.added.some((a) => a.id === id)) {
    next = { ...next, added: next.added.filter((a) => a.id !== id), moves: Object.fromEntries(Object.entries(next.moves).filter(([, to]) => to !== id)) };
  } else if (!into) {
    next = { ...next, removed: [...new Set([...next.removed, id])], moves: Object.fromEntries(Object.entries(next.moves).filter(([, to]) => to !== id)) };
  }
  return tidy(next);
}

/** Bring a deleted state back with its own counties (moves out of it stay). */
export function restoreState(b: Borders, id: string): Borders {
  return { ...b, removed: b.removed.filter((x) => x !== id) };
}

/** Set (or with null clear) a new state's colour. */
export function colorState(b: Borders, id: string, color: string | null): Borders {
  if (!isAdded(b, id)) return relabel(b, id, { color });
  return { ...b, added: b.added.map((a) => (a.id !== id ? a : color && /^#[0-9a-f]{6}$/i.test(color) ? { ...a, color: color.toLowerCase() } : { id: a.id, name: a.name, short: a.short })) };
}

/** Rename a state: a new one, or a real one (its own name and abbreviation come back when left empty,
 *  or when set back to them: pass the real ones as `own`). */
export function renameState(b: Borders, id: string, name: string, short: string, own?: { name: string; short: string }): Borders {
  if (!isAdded(b, id)) {
    const n = name.trim(), sh = short.trim();
    return relabel(b, id, { name: !n || (own && n === own.name) ? null : n, short: !sh || (own && sh.toUpperCase() === own.short.toUpperCase() && sh === own.short) ? null : sh });
  }
  return tidy({ ...b, added: b.added.map((a) => (a.id === id ? { ...a, name: name.trim().slice(0, 40) || a.name, short: short.trim().slice(0, 4) || a.short } : a)) });
}

// ── the paint bucket in States mode ───────────────────────────────────────────────

/** The counties connected to `start` (by county borders) that belong to the same state, or that
 *  have no state when `start` has none: the contiguous piece of land a fill recolours. */
export function floodCounties(geo: GeoData, map: BorderMap, start: number): number[] {
  if (start < 0 || start >= geo.counties.length) return [];
  const owner = map.stateOf[start] ?? null;
  const seen = new Set<number>([start]);
  const out = [start];
  for (let s = 0; s < out.length; s++) {
    for (const j of geo.countyNb[out[s]] ?? []) {
      if (seen.has(j) || (map.stateOf[j] ?? null) !== owner) continue;
      seen.add(j);
      out.push(j);
    }
  }
  return out;
}

/** The paint bucket's "fill inside the lines" for states: the counties connected to `start` that
 *  aren't already in state `wall` (the state being painted), so land closed in by that state's own
 *  counties fills up to them. null when it isn't closed in (over half the people not yet in `wall`). */
export function floodCountiesInside(geo: GeoData, map: BorderMap, start: number, wall: string | null): number[] | null {
  if (start < 0 || start >= geo.counties.length || (map.stateOf[start] ?? null) === wall) return [];
  const seen = new Set<number>([start]);
  const out = [start];
  for (let s = 0; s < out.length; s++) {
    for (const j of geo.countyNb[out[s]] ?? []) {
      if (seen.has(j) || (map.stateOf[j] ?? null) === wall) continue;
      seen.add(j);
      out.push(j);
    }
  }
  let rest = 0;
  map.stateOf.forEach((s, i) => {
    if ((s ?? null) !== wall) rest += geo.counties[i].pop;
  });
  const got = out.reduce((a, i) => a + geo.counties[i].pop, 0);
  return rest > 0 && got > rest / 2 ? null : out;
}

/** The same with precincts, inside one real state's voting units: closed in by `wall`'s precincts
 *  (or the state's edge), and no more than half of that state's people not yet in `wall`. */
export function floodPrecinctsInside(map: BorderMap, home: string, u: Units, start: number, wall: string | null): number[] | null {
  if (start < 0 || start >= u.n) return [];
  const own = (k: number) => unitOwner(map, home, k, u.county[k]);
  if (own(start) === wall) return [];
  const seen = new Uint8Array(u.n);
  const out = [start];
  seen[start] = 1;
  for (let s = 0; s < out.length; s++) {
    const i = out[s];
    for (let a = u.adj0[i]; a < u.adj0[i + 1]; a++) {
      const j = u.adj[a];
      if (seen[j] || own(j) === wall) continue;
      seen[j] = 1;
      out.push(j);
    }
  }
  let rest = 0;
  for (let k = 0; k < u.n; k++) if (own(k) !== wall) rest += u.pop[k];
  const got = out.reduce((a, k) => a + u.pop[k], 0);
  return rest > 0 && got > rest / 2 ? null : out;
}

/** The same at precinct level, inside one real state's voting units: the precincts connected to
 *  unit `start` (by unit borders) that have the same owner under the edit. */
export function floodPrecincts(map: BorderMap, home: string, u: Units, start: number): number[] {
  if (start < 0 || start >= u.n) return [];
  const own = (k: number) => unitOwner(map, home, k, u.county[k]);
  const owner = own(start);
  const seen = new Uint8Array(u.n);
  const out = [start];
  seen[start] = 1;
  for (let s = 0; s < out.length; s++) {
    const i = out[s];
    for (let a = u.adj0[i]; a < u.adj0[i + 1]; a++) {
      const j = u.adj[a];
      if (seen[j] || own(j) !== owner) continue;
      seen[j] = 1;
      out.push(j);
    }
  }
  return out;
}
