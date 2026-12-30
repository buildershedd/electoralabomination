import { BALLOT_RULES, STV_SEATS, type BallotRule } from "../engine/ballots.ts";
import { climateOf, startsFrom } from "./slate.ts";
import { mergeParts, stable, type Part } from "./parts.ts";
import { primarySettings } from "../engine/primary.ts";
import { useSyncExternalStore } from "react";
import { LEGACY_PLACES, regionOf, setCustomPlaces } from "../data/regions.ts";
import { MAP_VERSION, migrateMap } from "../engine/legacyMap.ts";
import { DECADE_IDS, type DecadeId } from "../data/decades.ts";
import { sanitizeTickets, startingField } from "../engine/tickets.ts";
import { sanitizeBorders } from "../engine/borders.ts";
import { setPlaceLabels } from "../i18n/core.ts";
import { ENTITIES } from "../data/base.ts";
const STATE_IDS: ReadonlySet<string> = new Set(ENTITIES.filter((e) => e.kind !== "expanded").map((e) => e.id));
const EXPANDED_IDS: ReadonlySet<string> = new Set(ENTITIES.filter((e) => e.kind === "expanded").map((e) => e.id));
const PLACE_IDS: ReadonlySet<string> = new Set(ENTITIES.map((e) => e.id));
import { ERA_PARTIES, PRES_TEMPLATES, eraParties, generalDecade, isGeneralElection, slateKey } from "../data/eras.ts";
import { EMBLEMS } from "../data/emblems.ts";
import { ISSUES, CATEGORIES } from "../data/issues.ts";
import type { PartyDef, Settings } from "../engine/types.ts";
import { DEFAULT_SETTINGS, nearestPreset } from "../engine/defaults.ts";
import { encodeShare, fromB32, packSettings, unpackSettings } from "./share.ts";

export interface AppState {
  settings: Settings;
  selected: string | null;
  past: Settings[];
  /** bumped by "Resimulate": the run is recomputed from scratch (0: the election as it opened) */
  nonce: number;
}

const STORAGE_KEY = "electoral-abomination:v2";

let state: AppState = { settings: DEFAULT_SETTINGS, selected: null, past: [], nonce: 0 };
const listeners = new Set<() => void>();
const emit = () => {
  // 3.6: the custom map's places live beside the settings (data/regions.ts reads them)
  if (state.settings.region === "custom") setCustomPlaces(state.settings.customPlaces);
  setPlaceLabels(state.settings.borders);
  listeners.forEach((l) => l());
};

export function getState() {
  return state;
}

export function useApp<T>(pick: (s: AppState) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => pick(state),
    () => pick(state),
  );
}

let lastPush = 0;
let lastKeys = "";
/** Update settings. Repeated changes to the same control within 0.7 s (a slider
 *  drag, a run of +/− taps) collapse into one undo step. */
export function update(patch: Partial<Settings> | ((s: Settings) => Partial<Settings>), group?: string) {
  const p = typeof patch === "function" ? patch(state.settings) : patch;
  const now = Date.now();
  const keys = group ?? Object.keys(p).sort().join(",");
  const merge = now - lastPush < 700 && keys === lastKeys;
  const past = merge ? state.past : [...state.past, state.settings].slice(-50);
  lastPush = now;
  lastKeys = keys;
  const settings = { ...state.settings, ...p };
  // choosing another election, chamber or map leaves a primary, and its candidates with it
  if (state.settings.primary && !("primary" in p) && ("year" in p || "template" in p || (["chamber", "region", "decade"] as const).some((k) => k in p && p[k] !== state.settings[k]))) {
    delete settings.primary;
    if (!("parties" in p)) Object.assign(settings, { parties: DEFAULT_SETTINGS.parties, removed: [], majors: ["D", "R"], tickets: {}, tweaks: {}, system: "system" in p ? settings.system : DEFAULT_SETTINGS.system, splitMeNe: DEFAULT_SETTINGS.splitMeNe });
  }
  // where the votes start follows from the scenario: it isn't a choice of its own
  settings.baseline = startsFrom(settings);
  // a preset comes with its mood, and leaves with it
  if (!("incumbent" in p) && (settings.year !== state.settings.year || settings.template !== state.settings.template)) Object.assign(settings, climateOf(settings));
  // another election opens on its own result, not on a night drawn for the last one
  const opened = "year" in p || "decade" in p || "template" in p;
  state = { ...state, settings, past, nonce: opened ? 0 : state.nonce };
  persist();
  emit();
}

/** Things outside the settings that "Reset all" also clears (pictures, election night), and that
 *  undoing that reset brings back. Registered by their own modules. */
export interface Resettable {
  snapshot(): unknown;
  clear(): void;
  restore(snap: unknown): void;
}
const resettables: Resettable[] = [];
export function registerResettable(r: Resettable) {
  resettables.push(r);
}
/** the extras as they were before a step that changed them, by the settings undoing it goes back to.
 *  `after`: what the step left; if they've been changed since, they're kept (a reset restores regardless). */
const extras = new WeakMap<Settings, { before: unknown[]; after: unknown[] | null }>();
const same = (a: unknown, b: unknown) => stable(a) === stable(b);

/** Run a step that also replaces pictures or election night, so undoing it brings them back. */
export function withExtras(step: () => boolean): boolean {
  const mine = state.settings;
  const before = resettables.map((r) => r.snapshot());
  if (!step()) return false;
  extras.set(mine, { before, after: resettables.map((r) => r.snapshot()) });
  return true;
}

export function undo() {
  if (!state.past.length) return;
  const prev = state.past[state.past.length - 1];
  const kept = extras.get(prev);
  if (kept) {
    extras.delete(prev);
    resettables.forEach((r, i) => {
      if (!kept.after || same(r.snapshot(), kept.after[i])) r.restore(kept.before[i]);
    });
  }
  state = { ...state, settings: prev, past: state.past.slice(0, -1) };
  lastPush = 0;
  lastKeys = "";
  persist();
  emit();
}

/** Everything back to the start: the settings, uploaded pictures and election night's setup. One undo step. */
export function resetAll() {
  const snaps = resettables.map((r) => r.snapshot());
  const mine = state.settings;
  lastPush = 0;
  // (what a fresh scenario doesn't have at all goes too: the map, edited borders, the decade, the parties' template…)
  update((s) => ({ ...(Object.fromEntries(Object.keys(s).map((k) => [k, undefined])) as Partial<Settings>), ...DEFAULT_SETTINGS }), "reset-all");
  lastPush = 0;
  resettables.forEach((r) => r.clear());
  extras.set(mine, { before: snaps, after: null });
  select(null);
}

/** Recompute everything from the current settings (cleaned up), forgetting anything derived. */
export function resimulate() {
  state = { ...state, settings: sanitize(JSON.parse(JSON.stringify(state.settings))) ?? state.settings, nonce: state.nonce + 1 };
  persist();
  emit();
}

export function select(id: string | null) {
  state = { ...state, selected: id };
  emit();
}

// ── Persistence: localStorage (this viewer) and share codes (anyone) ─────────

/** Only the fields that differ from the defaults. */
function diff(s: Settings): Partial<Settings> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(s) as (keyof Settings)[]) {
    if (JSON.stringify(s[k]) !== JSON.stringify(DEFAULT_SETTINGS[k])) out[k] = s[k];
  }
  return out as Partial<Settings>;
}

export function sanitize(raw: unknown): Settings | null {
  if (!raw || typeof raw !== "object") return null;
  const merged = { ...DEFAULT_SETTINGS, ...(raw as Partial<Settings>) };
  // saved before the British Isles' precincts were parishes: move old precinct numbers onto them
  try {
    migrateMap(merged);
  } catch {
    /* a malformed old save still loads, without its precinct edits */
  }
  merged.mapVersion = MAP_VERSION;
  if (!Array.isArray(merged.parties) || !merged.parties.length) merged.parties = DEFAULT_SETTINGS.parties;
  const axis = (v: unknown, lo: number, hi: number, dflt: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : dflt);
  const vec = (v: unknown, lo: number, hi: number, dflt: number) => [0, 1, 2].map((k) => axis(Array.isArray(v) ? v[k] : undefined, lo, hi, dflt)) as [number, number, number];
  const seen = new Set<string>();
  merged.parties = merged.parties
    .filter((p) => p && typeof p.id === "string" && Array.isArray(p.pos) && !seen.has(p.id) && (seen.add(p.id), true))
    .slice(0, 27)
    .map((p) => {
      const builtin = DEFAULT_SETTINGS.parties.find((b) => b.id === p.id) ?? ERA_PARTIES.get(p.id);
      const extra: Partial<PartyDef> = {};
      if (typeof p.onlyIn === "string" && PLACE_IDS.has(p.onlyIn)) extra.onlyIn = p.onlyIn;
      if (typeof p.emblem === "string" && p.emblem in EMBLEMS) extra.emblem = p.emblem;
      const issueMap = (o: unknown) => {
        const m = Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).filter(([k, v]) => (ISSUES as readonly string[]).includes(k) && typeof v === "number" && Number.isFinite(v)).map(([k, v]) => [k, Math.max(-3, Math.min(3, v as number))]));
        return Object.keys(m).length ? m : undefined;
      };
      const stances = issueMap(p.stances);
      if (stances) extra.stances = stances;
      const base = issueMap(p.issueBase);
      if (base) extra.issueBase = base;
      return {
        ...p,
        name: typeof p.name === "string" ? p.name : (builtin?.name ?? p.id),
        short: typeof p.short === "string" ? p.short : (builtin?.short ?? p.id),
        color: typeof p.color === "string" && p.color ? p.color : (builtin?.color ?? "#888888"),
        pos: vec(p.pos, -3, 3, 0),
        imp: vec(p.imp, -3, 3, 2),
        seed: undefined,
        emblem: undefined,
        stances: undefined,
        issueBase: undefined,
        onlyIn: undefined,
        ...extra,
      };
    });
  const ids = new Set(merged.parties.map((p) => p.id));
  merged.removed = Array.isArray(merged.removed) ? merged.removed.filter((id) => ids.has(id)) : [];
  merged.majors = Array.isArray(merged.majors) ? merged.majors.filter((id) => ids.has(id)) : ["D", "R"];
  if (merged.heirs && typeof merged.heirs === "object") {
    const h = Object.fromEntries(Object.entries(merged.heirs).filter(([a, b]) => ids.has(a) && typeof b === "string" && ids.has(b)));
    merged.heirs = Object.keys(h).length ? h : undefined;
  } else merged.heirs = undefined;
  if (typeof merged.template !== "string" || !merged.template) merged.template = undefined;
  if (merged.primary) {
    const p = merged.primary;
    const known = !!p && typeof p.field === "string" && !!primarySettings(p.field);
    merged.primary = known ? { field: p.field, rules: ["pr", "wta", "district"].includes(p.rules) ? p.rules : "real" } : undefined;
  }
  if (!merged.primary) delete merged.primary;
  else {
    // (a general election's parties can't stand in a primary)
    if (!Array.isArray(merged.parties) || !merged.parties.length || merged.parties.some((p) => p?.id === "D" || p?.id === "R")) {
      const open = primarySettings(merged.primary.field)!;
      Object.assign(merged, { parties: open.parties, tickets: open.tickets, removed: [] });
    }
    merged.chamber = "president";
    merged.region = "usa";
    merged.expanded = false;
    merged.year = undefined;
  }
  merged.tweaks = Object.fromEntries(Object.entries(merged.tweaks && typeof merged.tweaks === "object" ? merged.tweaks : {}).filter(([id, v]) => ids.has(id) && typeof v === "number" && Number.isFinite(v)).map(([id, v]) => [id, Math.max(-50, Math.min(50, v as number))]));
  {
    const places = (list: unknown) => (Array.isArray(list) ? [...new Set(list.filter((x): x is string => typeof x === "string" && PLACE_IDS.has(x)))] : []);
    const off = Object.fromEntries(Object.entries(merged.ballotOff && typeof merged.ballotOff === "object" ? merged.ballotOff : {}).map(([id, list]) => [id, places(list)]).filter(([id, list]) => ids.has(id as string) && (list as string[]).length));
    merged.ballotOff = Object.keys(off).length ? off : undefined;
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(-50, Math.min(50, Math.round((v as number) * 10) / 10)) : 0);
    const div: Settings["precinctDiv"] = {};
    for (const [place, units] of Object.entries(merged.precinctDiv && typeof merged.precinctDiv === "object" ? merged.precinctDiv : {})) {
      if (!PLACE_IDS.has(place) || !units || typeof units !== "object") continue;
      const rows: Record<string, Record<string, number>> = {};
      for (const [idx, parties] of Object.entries(units as Record<string, unknown>)) {
        if (!/^\d+$/.test(idx) || !parties || typeof parties !== "object") continue;
        const row: Record<string, number> = {};
        for (const [id, v] of Object.entries(parties as Record<string, unknown>)) {
          const n = num(v);
          if (ids.has(id) && n) row[id] = n;
        }
        if (Object.keys(row).length) rows[idx] = row;
      }
      if (Object.keys(rows).length) div[place] = rows;
    }
    merged.precinctDiv = Object.keys(div).length ? div : undefined;
    const axis = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(-3, Math.min(3, Math.round((v as number) * 10) / 10)) : 0);
    const pref: Settings["precinctPref"] = {};
    for (const [place, units] of Object.entries(merged.precinctPref && typeof merged.precinctPref === "object" ? merged.precinctPref : {})) {
      if (!PLACE_IDS.has(place) || !units || typeof units !== "object") continue;
      const rows: Record<string, [number, number, number]> = {};
      for (const [idx, vec] of Object.entries(units as Record<string, unknown>)) {
        if (!/^\d+$/.test(idx) || !Array.isArray(vec)) continue;
        const row = [0, 1, 2].map((k) => axis(vec[k])) as [number, number, number];
        if (row.some((v) => v)) rows[idx] = row;
      }
      if (Object.keys(rows).length) pref[place] = rows;
    }
    merged.precinctPref = Object.keys(pref).length ? pref : undefined;
    const points = (raw: unknown): Record<string, number> | undefined => {
      if (!raw || typeof raw !== "object") return undefined;
      const row: Record<string, number> = {};
      for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
        const n = num(v);
        if (ids.has(id) && n) row[id] = n;
      }
      return Object.keys(row).length ? row : undefined;
    };
    const nested = (raw: unknown): Record<string, Record<string, Record<string, number>>> | undefined => {
      if (!raw || typeof raw !== "object") return undefined;
      const places: Record<string, Record<string, Record<string, number>>> = {};
      for (const [place, units] of Object.entries(raw as Record<string, unknown>)) {
        if (!PLACE_IDS.has(place) || !units || typeof units !== "object") continue;
        const rows: Record<string, Record<string, number>> = {};
        for (const [idx, parties] of Object.entries(units as Record<string, unknown>)) {
          if (!/^\d+$/.test(idx)) continue;
          const row = points(parties);
          if (row) rows[idx] = row;
        }
        if (Object.keys(rows).length) places[place] = rows;
      }
      return Object.keys(places).length ? places : undefined;
    };
    const onePref = (raw: unknown): [number, number, number] | undefined => {
      if (!Array.isArray(raw)) return undefined;
      const row = [0, 1, 2].map((k) => axis(raw[k])) as [number, number, number];
      return row.some((v) => v) ? row : undefined;
    };
    const prefMap = (raw: unknown): Record<string, [number, number, number]> | undefined => {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
      const rows: Record<string, [number, number, number]> = {};
      for (const [idx, vec] of Object.entries(raw as Record<string, unknown>)) {
        if (!/^\d+$/.test(idx)) continue;
        const row = onePref(vec);
        if (row) rows[idx] = row;
      }
      return Object.keys(rows).length ? rows : undefined;
    };
    const prefPlaces = (raw: unknown): Record<string, Record<string, [number, number, number]>> | undefined => {
      if (!raw || typeof raw !== "object") return undefined;
      const places: Record<string, Record<string, [number, number, number]>> = {};
      for (const [place, units] of Object.entries(raw as Record<string, unknown>)) {
        if (!PLACE_IDS.has(place)) continue;
        const rows = prefMap(units);
        if (rows) places[place] = rows;
      }
      return Object.keys(places).length ? places : undefined;
    };
    const statePoints: Record<string, Record<string, number>> = {};
    for (const [place, parties] of Object.entries(merged.stateDiv && typeof merged.stateDiv === "object" ? merged.stateDiv : {})) {
      if (!PLACE_IDS.has(place)) continue;
      const row = points(parties);
      if (row) statePoints[place] = row;
    }
    merged.stateDiv = Object.keys(statePoints).length ? statePoints : undefined;
    const stateLean: Record<string, [number, number, number]> = {};
    for (const [place, vec] of Object.entries(merged.statePref && typeof merged.statePref === "object" ? merged.statePref : {})) {
      if (!PLACE_IDS.has(place)) continue;
      const row = onePref(vec);
      if (row) stateLean[place] = row;
    }
    merged.statePref = Object.keys(stateLean).length ? stateLean : undefined;
    merged.countyDiv = nested(merged.countyDiv);
    merged.districtDiv = nested(merged.districtDiv);
    merged.countyPref = prefPlaces(merged.countyPref);
    merged.districtPref = prefPlaces(merged.districtPref);
  }
  if (!Number.isFinite(merged.majorEffect)) merged.majorEffect = 1;
  if (!BALLOT_RULES.includes(merged.ballot as BallotRule)) delete merged.ballot;
  const areas = Math.round(Number(merged.stvSeats));
  if (areas >= 3 && areas <= 9 && areas !== STV_SEATS) merged.stvSeats = areas;
  else delete merged.stvSeats;
  if (!Number.isFinite(merged.houseSize)) merged.houseSize = 435;
  if (typeof merged.decade !== "string" || !DECADE_IDS.includes(merged.decade as DecadeId) || merged.decade === "2020") merged.decade = undefined;
  merged.advanced = merged.advanced === true ? true : undefined;
  {
    const w = Object.fromEntries(Object.entries(merged.issueWeight && typeof merged.issueWeight === "object" ? merged.issueWeight : {}).filter(([k, v]) => (ISSUES as readonly string[]).includes(k) && typeof v === "number" && Number.isFinite(v) && v !== 1).map(([k, v]) => [k, Math.max(0, Math.min(3, v as number))]));
    merged.issueWeight = Object.keys(w).length ? w : undefined;
  }
  {
    const ids = new Set(merged.parties.map((p) => p.id));
    const mul = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(2, Math.round((v as number) * 10) / 10)) : null);
    const base = Object.fromEntries(Object.entries(merged.baseTurnout && typeof merged.baseTurnout === "object" ? merged.baseTurnout : {}).filter(([k, v]) => ids.has(k) && mul(v) !== null && mul(v) !== 1).map(([k, v]) => [k, mul(v) as number]));
    merged.baseTurnout = Object.keys(base).length ? base : undefined;
    const cats = new Set<string>(CATEGORIES.map(([c]) => c));
    const groups = Object.fromEntries(Object.entries(merged.groupTurnout && typeof merged.groupTurnout === "object" ? merged.groupTurnout : {}).filter(([k, v]) => cats.has(k) && mul(v) !== null && mul(v) !== 1).map(([k, v]) => [k, mul(v) as number]));
    merged.groupTurnout = Object.keys(groups).length ? groups : undefined;
  }
  // a past election's starting year must be one with results, on the census of its own template
  const general = isGeneralElection(merged.year);
  const tpl = PRES_TEMPLATES.find((x) => x.year === merged.year);
  if (general) {
    if (merged.decade !== generalDecade(merged.year!)) merged.year = undefined;
  } else if (!tpl || (tpl.decade === "2020" ? merged.decade !== undefined : merged.decade !== tpl.decade)) merged.year = undefined;
  // a past decade saved with today's untouched parties (links from before each era had its own): the era's parties
  const era = slateKey((merged.decade ?? "2020") as DecadeId, merged.year);
  const untouched = (ps: PartyDef[]) => ps.length === DEFAULT_SETTINGS.parties.length && ps.every((p, i) => { const b = DEFAULT_SETTINGS.parties[i]; return p.id === b.id && p.name === b.name && p.pos.every((v, k) => v === b.pos[k]); });
  if (era !== "2024" && !merged.template && untouched(merged.parties)) {
    merged.parties = eraParties((merged.decade ?? "2020") as DecadeId, merged.year);
    merged.removed = [];
    merged.tweaks = {};
  }
  merged.tickets = sanitizeTickets(merged.tickets);
  if (merged.leaders) {
    const ld = sanitizeTickets(merged.leaders);
    for (const v of Object.values(ld)) v.vp = { name: "", home: null, div: [0, 0, 0] };
    merged.leaders = Object.keys(ld).length ? ld : undefined;
  }
  if (!merged.leaders) delete merged.leaders;
  // saved before 3.8: a preset's candidates come with what they brought, and its election with its mood
  const field = startingField({ ...merged, chamber: merged.year ? "president" : "house" });
  const known = (merged.year ? merged.tickets : merged.leaders) ?? {};
  for (const [id, was] of Object.entries(field.tickets)) {
    const now = known[id];
    for (const r of ["pres", "vp"] as const)
      if (now && !now[r].traits && was[r].traits && now[r].name === was[r].name) now[r] = { ...was[r], ...now[r], div: now[r].div.some(Boolean) ? now[r].div : was[r].div };
  }
  if (typeof merged.incumbent !== "string") Object.assign(merged, { mood: undefined, incumbent: undefined, running: undefined }, field.times);
  if (merged.incumbent && !merged.parties.some((p) => p.id === merged.incumbent)) merged.incumbent = "";
  merged.mood = typeof merged.mood === "number" && Number.isFinite(merged.mood) ? Math.max(-100, Math.min(100, Math.round(merged.mood))) || undefined : undefined;
  merged.running = merged.running === true || undefined;
  merged.borders = sanitizeBorders(merged.borders, STATE_IDS, EXPANDED_IDS);
  if (!merged.borders) delete merged.borders;
  delete merged.homeSwing;
  // 3.6: the region menu. A save from before it has only the Expanded flag (the 3.5 Expanded map is "legacy").
  merged.region = regionOf(merged);
  // 3.6: a save from before it opens as a 3.6 map: the old Expanded map is made a custom map of
  // exactly its places (the 50 states and the 79 others), so nothing on it changes
  if (merged.region === "legacy") {
    merged.region = "custom";
    merged.customPlaces = LEGACY_PLACES.slice();
  }
  if (merged.region === "custom") {
    merged.customPlaces = Array.isArray(merged.customPlaces) ? merged.customPlaces.filter((x: unknown) => typeof x === "string") : [];
    setCustomPlaces(merged.customPlaces);
  } else merged.customPlaces = undefined;
  merged.expanded = merged.region !== "usa";
  if (merged.gov !== "uk" && merged.gov !== "de" && merged.gov !== "wu" && merged.gov !== "wc") merged.gov = undefined;
  // custom sizes and the map controls are gone: old links snap to the nearest offered size
  merged.houseSize = nearestPreset(Math.round(merged.houseSize), merged.region, merged.decade, merged.template);
  merged.baseline = startsFrom(merged);
  const loose = merged as Record<string, unknown>;
  delete loose.gerrymander;
  delete loose.commissionsNeutral;
  return merged;
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(diff(state.settings)));
  } catch {
    /* storage unavailable: fine */
  }
}

// Base32 share codes: `c-` is the short form (only what changed), `s-` is an older link.
/** The compact settings object (what a share link or scenario file stores). */
export function packedSettings(s: Settings = state.settings): Record<string, unknown> {
  return packSettings(s);
}

export function shareCode(s: Settings = state.settings): string {
  return encodeShare(s);
}

/** The picture pack riding on the share link (`#…-p-<id>`), empty when there are no pictures. */
let picturePack = "";

/** Hash-safe picture suffix. Older links used `~p~` and still open. */
function packSuffix(id: string): string {
  return /^[a-z2-7]{8,32}$/.test(id) ? "-p-" + id : "~p~" + id;
}

/** Everything the address bar should carry: the settings, then the pictures. */
export function shareHash(s: Settings = state.settings): string {
  return shareCode(s) + (picturePack ? packSuffix(picturePack) : "");
}

function writeHash() {
  const hash = shareHash();
  const want = hash ? "#" + hash : "";
  if (location.hash !== want) {
    try {
      history.replaceState(null, "", want || location.pathname + location.search);
    } catch {
      /* sandboxed frame may refuse */
    }
  }
}

/** A packed scenario (a file's or a link's) as settings, or null if it can't be read. */
export function readScenario(packed: unknown): Settings | null {
  try {
    const next = sanitize(unpackSettings(packed));
    // A file stores only what differs from the defaults. Merging that onto the
    // current scenario would keep a previous file's edited map when this one has none.
    if (next && !next.borders) next.borders = undefined;
    return next;
  } catch {
    return null;
  }
}

/** the scenario on screen, read back the way a file of it would be: what a file is compared with */
export const currentScenario = () => readScenario(packedSettings()) ?? state.settings;

/** Put a whole scenario in place, as one undo step. */
function place(next: Settings) {
  lastPush = 0;
  update(() => next, "scenario-file");
  lastPush = 0;
  select(null);
}

/** Replace the scenario with one read from a file or link (one undo step). False if it can't be read. */
export function loadScenario(packed: unknown): boolean {
  const next = readScenario(packed);
  if (!next) return false;
  place(next);
  return true;
}

/** Take only some parts of a file's scenario (parts.ts). False if the result can't be made sense of. */
export function loadParts(file: Settings, chosen: ReadonlySet<Part>): boolean {
  const next = sanitize(JSON.parse(JSON.stringify(mergeParts(file, currentScenario(), chosen))));
  if (!next) return false;
  if (!next.borders) next.borders = undefined;
  // keys the merge dropped must be dropped from the scenario too
  place({ ...(Object.fromEntries(Object.keys(state.settings).map((k) => [k, undefined])) as unknown as Settings), ...next });
  return true;
}

export function setPicturePack(id: string) {
  if (picturePack === id) return;
  picturePack = id;
  if (typeof location === "undefined") return;
  writeHash();
}

export function loadInitial() {
  let loaded: Settings | null = null;
  // (links made while pictures rode along end "-p-…" or the older "~p~…": the settings part still reads)
  const h = location.hash.slice(1).split("~")[0].replace(/-p-[a-z2-7]{8,32}$/, "");
  if (h.startsWith("c-")) {
    try {
      loaded = sanitize(unpackSettings(JSON.parse(new TextDecoder().decode(fromB32(h.slice(2))))));
    } catch {
      loaded = null;
    }
  } else if (h.startsWith("s-")) {
    try {
      loaded = sanitize(JSON.parse(new TextDecoder().decode(fromB32(h.slice(2)))));
    } catch {
      loaded = null;
    }
  }
  if (!loaded) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) loaded = sanitize(JSON.parse(raw));
    } catch {
      loaded = null;
    }
  }
  if (loaded) state = { ...state, settings: loaded };
  setPlaceLabels(state.settings.borders);
}

/** Keep the address bar's hash in step (debounced) so the URL is always shareable. */
let hashTimer: ReturnType<typeof setTimeout> | undefined;
listeners.add(() => {
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => {
    if (typeof location === "undefined") return;
    writeHash();
  }, 400);
});
