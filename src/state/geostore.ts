/**
 * Geography for the browser: county shapes (loaded first), then precinct
 * voting units for every state (loaded in the background), the Expanded-US
 * places' units when they are in play, precinct shapes for a place when it is
 * opened, and the premade district plans as they are needed: one bundle per House
 * setting (mb/<group>.json, plan key → the plan's bytes as base64; see planGroup).
 * Nothing is drawn in the browser: every map was drawn ahead of time.
 */
import { readLean, type DistrictLean, type RawLean } from "../engine/pastUnits.ts";
import { worldBundleOf } from "../data/world.ts";
import { useSyncExternalStore } from "react";
import { decodeGeo, decodeUnits, type GeoData, type Polygon, type Units } from "../engine/geo.ts";
import type { Plan } from "../engine/redistrict.ts";
import { decodePlan, wholePlan } from "../engine/premade.ts";
import { planKey, type HistoryProvider, type PlanProvider } from "../engine/simulate.ts";
import type { XLand } from "../engine/borders.ts";
import { feature } from "../engine/topojson.ts";
import { ENTITIES } from "../data/base.ts";

type Status = "loading" | "ready" | "failed";
interface Snapshot {
  status: Status;
  version: number;
  busy: number;
  precinctStates: number;
  /** why the map data didn't load */
  error: string | null;
}
let snap: Snapshot = { status: "loading", version: 0, busy: 0, precinctStates: 0, error: null };
const subs = new Set<() => void>();
const emit = (patch: Partial<Snapshot>) => {
  snap = { ...snap, ...patch };
  subs.forEach((f) => f());
};
export const useGeo = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => snap,
    () => snap,
  );

export let geo: GeoData | null = null;
const STATES = ENTITIES.filter((e) => e.kind === "state" || e.kind === "district").map((e) => ({ fips: e.fips!, id: e.id }));
export const TOTAL_STATES = STATES.length;
/** Expanded-US places with precinct-equivalent data */
export const MAPPED_PLACES = new Set(ENTITIES.filter((e) => e.kind === "expanded").map((e) => e.id));
const units = new Map<string, Units>();
const plans = new Map<string, Plan>();
const loadingUnits = new Set<string>();
const failedUnits = new Set<string>();
/** loaded premade-map bundles (most recently used last): group → plan key → base64 */
const bundles = new Map<string, Map<string, string>>();
const bundleState = new Map<string, "loading" | "failed">();
const inFlight = new Set<string>();
// The page's own files load by path relative to the page (artifact hosting
// serves them beside index.html); the script's own URL is a fallback.
const pageBase = typeof document !== "undefined" ? new URL(".", document.baseURI).href : "";
let base = pageBase;
/**
 * Where the big data folders (mb/, g/, p/, xd/, h/) live when they aren't deployed with the site:
 * a GitHub Pages copy (tools/publish-data.mjs), set by VITE_DATA_BASE at build time (.env.production).
 * Each fetch tries it first and falls back to the site's own copy, so builds that carry the files
 * (the artifact, the native apps, local dev) keep working, offline too.
 */
const dataBase: string | null = (() => {
  const v = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_DATA_BASE;
  return v ? (v.endsWith("/") ? v : `${v}/`) : null;
})();
/** fetch one of the big data files: the hosted copy first, then the site's own */
async function dataFetch(path: string): Promise<Response> {
  if (dataBase) {
    try {
      const r = await fetch(dataBase + path);
      if (r.ok) return r;
    } catch {
      /* the site's own copy below */
    }
  }
  return fetch(base + path);
}
const altBase = (() => {
  try {
    return new URL("../", import.meta.url).href;
  } catch {
    return pageBase;
  }
})();

/** Units of a state or Expanded-US place, by its id (e.g. "TX", "ON"). */
export function getUnits(id: string): Units | undefined {
  return units.get(id);
}

// Each new version re-runs the election and redraws the map, so while data is still coming in
// (a world map's dozens of bundles, a state's precincts) it is put out at most every 1.5 s, not on
// every file; once nothing is loading, at once.
const BUMP_EVERY = 1500;
let bumpTimer: ReturnType<typeof setTimeout> | undefined;
let bumpWhenIdle = false;
let lastBump = 0;
function flushBump() {
  bumpTimer = undefined;
  bumpWhenIdle = false;
  lastBump = Date.now();
  emit({ version: snap.version + 1, busy: inFlight.size + loadingUnits.size });
}
function bump() {
  const idle = inFlight.size + loadingUnits.size === 0;
  if (bumpTimer && !(idle && !bumpWhenIdle)) return;
  if (bumpTimer) clearTimeout(bumpTimer);
  bumpWhenIdle = idle;
  bumpTimer = setTimeout(flushBump, idle ? 0 : Math.max(250, BUMP_EVERY - (Date.now() - lastBump)));
}

/** Run the election again with what has come in or been worked out since (at most every 1.5 s while files load). */
export const refresh = bump;

// ── a little at a time ──
// The states' precincts at the start, and a world map's 800 places (90 MB of them under a world
// government, which asks for them all at once), are fetched a few files at a time and decoded a
// place at a time, with a gap after every few milliseconds, so the page never stops for them. The
// place being looked at goes first.
/** a phone or tablet: a slower processor, and less memory for files held at once */
const PHONE = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
const LANES = PHONE ? 2 : 4;
interface Waiting {
  id: string;
  go: () => void;
}
let first = "";
/** The place being looked at: its files go ahead of the others waiting. */
export function wantFirst(id: string | null) {
  first = id ?? "";
}
function nextOf(list: Waiting[]): Waiting | undefined {
  if (first && list.length > 1) {
    const b = worldBundleOf(first);
    const i = list.findIndex((x) => x.id === first || (!!b && worldBundleOf(x.id) === b));
    if (i > 0) return list.splice(i, 1)[0];
  }
  return list.shift();
}
const fetches: Waiting[] = [];
let lanes = 0;
/** Fetch a place's file when there's a lane free. */
function inLane<T>(id: string, job: () => Promise<T>): Promise<T> {
  return new Promise<T>((ok, no) => {
    const go = () => {
      lanes++;
      job()
        .then(ok, no)
        .finally(() => {
          lanes--;
          nextOf(fetches)?.go();
        });
    };
    if (lanes < LANES) go();
    else fetches.push({ id, go });
  });
}
const turns: Waiting[] = [];
let turning = false;
/** Decode a place's file when its turn comes. */
function inTurn<T>(id: string, work: () => T): Promise<T> {
  return new Promise<T>((ok, no) => {
    turns.push({
      id,
      go: () => {
        try {
          ok(work());
        } catch (err) {
          no(err);
        }
      },
    });
    if (turning) return;
    turning = true;
    setTimeout(takeTurns, 0);
  });
}
function takeTurns() {
  const t0 = performance.now();
  do nextOf(turns)?.go();
  while (turns.length && performance.now() - t0 < 8);
  if (turns.length) setTimeout(takeTurns, PHONE ? 24 : 4);
  else turning = false;
}

// ── 3.6 world places: counties and precincts come in bundles (public/w/NAME.json), one per country or continent ──
type WorldPart = { xd: { c: [string, number[][]][]; p: [string, number, string, number[][], number[]][] }; p: unknown };
const worldBundles = new Map<string, Promise<Record<string, WorldPart>>>();
/** A world place's admin divisions and voting units, from its bundle (fetched once). */
function worldPart(id: string): Promise<WorldPart> {
  const b = worldBundleOf(id);
  if (!b) return Promise.reject(new Error("not a world place"));
  let hit = worldBundles.get(b);
  if (!hit) {
    hit = inLane(id, () => dataFetch(`w/${b}.json`).then((r) => (r.ok ? (r.json() as Promise<Record<string, WorldPart>>) : Promise.reject(new Error(String(r.status))))))
      .then((all) => {
        // the rural / suburban / urban class of each voting unit is in the bundle, not settle.json
        const add: Record<string, string> = {};
        for (const [pid, part] of Object.entries(all)) {
          const k: string[] = [];
          for (const row of part.xd.p) for (const u of row[4]) k[u] = row[2];
          add[pid] = Array.from(k, (c) => c ?? "r").join("");
        }
        settle = { ...(settle ?? {}), ...add };
        return all;
      });
    hit.catch(() => worldBundles.delete(b));
    worldBundles.set(b, hit);
  }
  return hit.then((all) => all[id] ?? Promise.reject(new Error(`${id} is not in ${b}`)));
}

async function fetchUnits(id: string, fips: string) {
  if (worldBundleOf(id)) {
    const part = await worldPart(id);
    await inTurn(id, () => {
      keepUnits(id, fips, part.p as RawUnits);
      // read once: the bundle stays (its other places may be wanted), this place's raw rows needn't
      part.p = null;
    });
    return;
  }
  const raw = await inLane(id, async () => {
    const r = await dataFetch(`p/${id}.json`);
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json()) as RawUnits;
  });
  await inTurn(id, () => keepUnits(id, fips, raw));
}
type RawUnits = Parameters<typeof decodeUnits>[2];
function keepUnits(id: string, fips: string, raw: RawUnits) {
  if (!geo) throw new Error("no map");
  const u = decodeUnits(geo, fips, raw);
  if (!u.n) throw new Error("no voting units");
  units.set(id, u);
  tieToMap(id);
}

/** Once a place's units and its map file are both in: which county and precinct on the map each unit is in,
 *  where the two are numbered differently (Canada's provinces, the Philippines and others). */
function tieToMap(id: string) {
  const u = units.get(id);
  const ad = admins.get(id);
  if (!u || u.onMap || !ad || typeof ad === "string") return;
  const county = new Int32Array(u.n).fill(-1);
  const precinct = new Int32Array(u.n).fill(-1);
  ad.precincts.forEach((pr, pi) => {
    for (const i of pr.units) if (i >= 0 && i < u.n && precinct[i] < 0) {
      county[i] = pr.county;
      precinct[i] = pi;
    }
  });
  let same = true;
  for (let i = 0; i < u.n; i++) {
    if (precinct[i] < 0) {
      county[i] = -2 - u.county[i];
      precinct[i] = i;
    } else if (precinct[i] !== i || county[i] !== -2 - u.county[i]) same = false;
  }
  if (!same) u.onMap = { county, precinct };
}

function ensureUnits(id: string) {
  if (units.has(id) || loadingUnits.has(id) || failedUnits.has(id) || !geo) return;
  const e = ENTITIES.find((x) => x.id === id);
  if (!e) return;
  loadingUnits.add(id);
  fetchUnits(id, e.fips ?? `X${id}`)
    .catch(() => failedUnits.add(id))
    .finally(() => {
      loadingUnits.delete(id);
      bump();
    });
}

function loadBundle(group: string) {
  if (bundles.has(group) || bundleState.has(group)) return;
  bundleState.set(group, "loading");
  inFlight.add(group);
  dataFetch(`mb/${group}.json`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((obj: Record<string, string>) => {
      bundles.set(group, new Map(Object.entries(obj)));
      bundleState.delete(group);
      while (bundles.size > 4) bundles.delete(bundles.keys().next().value!);
    })
    .catch(() => bundleState.set(group, "failed"))
    .finally(() => {
      inFlight.delete(group);
      bump();
    });
}

/**
 * The plan's bytes from any loaded bundle (the same plan can sit in several). A bundle may hold
 * "@<group>" instead: the plan is kept in that bundle (tools/dedupe-bundles.ts), which is then
 * loaded; undefined until it is.
 */
function rawPlan(key: string): string | undefined {
  let ref: string | undefined;
  for (const [g, b] of bundles) {
    const v = b.get(key);
    if (!v) continue;
    if (v.startsWith("@")) {
      ref ??= v.slice(1);
      continue;
    }
    bundles.delete(g);
    bundles.set(g, b);
    return v;
  }
  if (ref) loadBundle(ref);
  return undefined;
}

/** true once it is known that no plan exists for this key in its bundle */
function missing(key: string, group: string | null | undefined): boolean {
  if (plans.has(key)) return false;
  if (!group) return true;
  if (bundleState.get(group) === "failed") return true;
  const b = bundles.get(group);
  return !!b && !b.has(key);
}

const wholes = new WeakMap<Units, XLand>();
const xlands = new Map<string, { ad: AdminDiv; u: Units; land: XLand }>();
export const provider: PlanProvider = {
  get(place, n, real, group) {
    if (!geo) return undefined;
    const u = units.get(place);
    if (!u) {
      ensureUnits(place);
      return undefined;
    }
    const key = planKey(place, n, real);
    const hit = plans.get(key);
    if (hit) return { plan: hit, units: u };
    if (n <= 1) {
      const p = wholePlan(u, key);
      plans.set(key, p);
      return { plan: p, units: u };
    }
    const b64 = rawPlan(key);
    if (b64) {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const p = decodePlan(bytes.buffer, u, key);
      plans.set(key, p);
      if (plans.size > 400) plans.delete(plans.keys().next().value!);
      return { plan: p, units: u };
    }
    if (missing(key, group)) return real ? provider.get(place, n, false, group) : undefined;
    if (group) loadBundle(group);
    return undefined;
  },
  has(place, n, real, group) {
    if (failedUnits.has(place)) return false;
    if (n > 1 && missing(planKey(place, n, real), group) && (!real || missing(planKey(place, n, false), group))) return false;
    return !ENTITIES.some((e) => e.id === place && e.kind === "expanded") || MAPPED_PLACES.has(place);
  },
  loaded(place) {
    return units.get(place);
  },
  xland(place, whole) {
    const u = units.get(place);
    if (!u) ensureUnits(place);
    if (whole) {
      if (!u) return undefined;
      const kept = wholes.get(u);
      if (kept) return kept;
      let pop = 0, d = 0, r = 0, t = 0;
      for (let i = 0; i < u.n; i++) {
        pop += u.pop[i];
        d += u.d[i];
        r += u.r[i];
        t += u.t[i];
      }
      const land: XLand = { n: 1, pop: [pop], d: [d], r: [r], t: [t] };
      wholes.set(u, land);
      return land;
    }
    const ad = getAdmin(place);
    if (!ad || !u) return undefined;
    // added up once: an edited world map asks for every place's on every run
    const kept = xlands.get(place);
    if (kept && kept.ad === ad && kept.u === u) return kept.land;
    const n = ad.counties.length;
    const pop = new Array<number>(n).fill(0);
    const d = new Array<number>(n).fill(0);
    const r = new Array<number>(n).fill(0);
    const t = new Array<number>(n).fill(0);
    for (let ci = 0; ci < n; ci++) {
      const seen = new Set<number>();
      for (const i of ad.countyUnits[ci] ?? []) {
        if (seen.has(i) || i < 0 || i >= u.n) continue;
        seen.add(i);
        pop[ci] += u.pop[i];
        d[ci] += u.d[i];
        r[ci] += u.r[i];
        t[ci] += u.t[i];
      }
    }
    const prec = ad.precincts.map((pr) => {
      const seen = new Set<number>();
      let pp = 0, pd = 0, prr = 0, pt = 0;
      for (const i of pr.units) {
        if (seen.has(i) || i < 0 || i >= u.n) continue;
        seen.add(i);
        pp += u.pop[i];
        pd += u.d[i];
        prr += u.r[i];
        pt += u.t[i];
      }
      return { county: pr.county, pop: pp, d: pd, r: prr, t: pt };
    });
    const land: XLand = { n, pop, d, r, t, prec };
    xlands.set(place, { ad, u, land });
    return land;
  },
};

// ── past elections' county votes (h/<year>.json), for the older decades ─────────
const pastVotes = new Map<number, Map<string, [number, number, number]>>();
const pastState = new Map<number, "loading" | "failed">();
/** the elections whose real House districts' votes are known too (h/<year>-cd.json, engine/pastUnits.ts) */
const LEANS = new Set([2008, 2012]);
const leans = new Map<number, Record<string, RawLean>>();
const leanOf = new Map<string, DistrictLean>();
export const history: HistoryProvider = {
  county(year) {
    const hit = pastVotes.get(year);
    if (hit) return hit;
    if (!pastState.has(year)) {
      pastState.set(year, "loading");
      inFlight.add(`h${year}`);
      dataFetch(`h/${year}.json`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then(async (obj: Record<string, [number, number, number]>) => {
          // (both at once: the precincts are worked out from the two)
          if (LEANS.has(year)) await dataFetch(`h/${year}-cd.json`).then(async (r) => void (r.ok && leans.set(year, await r.json()))).catch(() => {});
          pastVotes.set(year, new Map(Object.entries(obj)));
          pastState.delete(year);
        })
        .catch(() => pastState.set(year, "failed"))
        .finally(() => {
          inFlight.delete(`h${year}`);
          bump();
        });
    }
    return undefined;
  },
  loading: (year) => pastState.get(year) === "loading",
  lean(year, fips) {
    const raw = leans.get(year)?.[fips];
    if (!raw) return undefined;
    const key = `${year}|${fips}`;
    let l = leanOf.get(key);
    if (!l) leanOf.set(key, (l = readLean(raw)));
    return l;
  },
};

export function getPlan(key: string | null): Plan | undefined {
  return key ? plans.get(key) : undefined;
}

// ── loading ───────────────────────────────────────────────────────────────────
async function loadPrecinctUnits() {
  let done = 0;
  const list = STATES.slice();
  const next = async (): Promise<void> => {
    const s = list.shift();
    if (!s) return;
    // (a map opened meanwhile may have asked for it already)
    if (!units.has(s.id) && !loadingUnits.has(s.id)) {
      loadingUnits.add(s.id);
      try {
        await fetchUnits(s.id, s.fips);
      } catch {
        failedUnits.add(s.id);
      }
      loadingUnits.delete(s.id);
    }
    done++;
    snap = { ...snap, precinctStates: done };
    bump();
    return next();
  };
  await Promise.all(Array.from({ length: LANES }, next));
}

export async function loadGeo() {
  emit({ status: "loading", error: null });
  try {
    let res: Response | null = null;
    let why = "";
    for (const b of [...new Set([pageBase, altBase])]) {
      try {
        const r = await fetch(`${b}geo.json`);
        if (r.ok) {
          res = r;
          base = b;
          break;
        }
        why = `the server answered ${r.status}`;
      } catch (err) {
        why = err instanceof Error ? err.message : String(err);
      }
    }
    if (!res) throw new Error(why || "no response");
    geo = decodeGeo(await res.json());
    emit({ status: "ready", version: snap.version + 1 });
    loadPrecinctUnits();
    fetch(`${base}settle.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((o: Record<string, string> | null) => {
        if (o) {
          settle = { ...(settle ?? {}), ...o };
          emit({ version: snap.version + 1 });
        }
      })
      .catch(() => undefined);
  } catch (err) {
    emit({ status: "failed", error: err instanceof Error ? err.message : String(err) });
  }
}

// ── precinct shapes (one state at a time, on demand) ─────────────────────────
const shapes = new Map<string, Path2D[] | "loading" | "failed">();
const shapePolys = new Map<string, Polygon[][]>();
/** Precinct polygons (map units) for a state whose shapes are loaded. */
export function getShapePolys(abbr: string): Polygon[][] | null {
  return shapePolys.get(abbr) ?? null;
}
export function getShapes(abbr: string): Path2D[] | null {
  const s = shapes.get(abbr);
  if (Array.isArray(s)) return s;
  if (!s) {
    shapes.set(abbr, "loading");
    dataFetch(`g/${abbr}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((topo) => {
        const fc = feature(topo, topo.objects.p) as { features: { geometry: { type: string; coordinates: unknown } | null }[] };
        const all: Polygon[][] = [];
        const paths = fc.features.map((f) => {
          const p = new Path2D();
          if (!f.geometry) {
            all.push([]);
            return p;
          }
          const polys = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as Polygon[];
          all.push(polys);
          for (const poly of polys)
            for (const r of poly) {
              if (r.length < 3) continue;
              p.moveTo(r[0][0], r[0][1]);
              for (let i = 1; i < r.length; i++) p.lineTo(r[i][0], r[i][1]);
              p.lineTo(r[0][0], r[0][1]);
            }
          return p;
        });
        shapes.set(abbr, paths);
        shapePolys.set(abbr, all);
        emit({ version: snap.version + 1 });
      })
      .catch(() => {
        shapes.set(abbr, "failed");
        bump();
      });
  }
  return null;
}

// ── expanded admin divisions (xd/) and the rural / suburban / urban classes ──
export interface AdminDiv {
  counties: { name: string; path: Path2D; bbox: [number, number, number, number]; rings: number[][] }[];
  precincts: { name: string; county: number; kind: "r" | "s" | "u"; path: Path2D; units: number[]; bbox: [number, number, number, number]; rings: number[][] }[];
  /** voting-unit indexes in each admin county, from that county's precincts (duplicates possible) */
  countyUnits: number[][];
}
const admins = new Map<string, AdminDiv | "loading" | "failed">();

/** An admin division with its path and box worked out the first time they're asked for: a world map
 *  loads tens of thousands of them and draws few. */
function lazyShape<T extends object>(o: T, rings: number[][]): T & { path: Path2D; bbox: [number, number, number, number] } {
  let path: Path2D | undefined, bbox: [number, number, number, number] | undefined;
  return Object.defineProperties(o, {
    path: { enumerable: true, get: () => (path ??= ringsPath(rings)) },
    bbox: { enumerable: true, get: () => (bbox ??= ringsBox(rings)) },
  }) as T & { path: Path2D; bbox: [number, number, number, number] };
}
function ringsPath(rings: number[][]): Path2D {
  const p = new Path2D();
  for (const ring of rings) {
    if (ring.length < 6) continue;
    p.moveTo(ring[0] / 10, ring[1] / 10);
    for (let i = 2; i < ring.length; i += 2) p.lineTo(ring[i] / 10, ring[i + 1] / 10);
    // a line back to the start, not closePath: Chromium's closePath slows as the path grows
    p.lineTo(ring[0] / 10, ring[1] / 10);
  }
  return p;
}

function ringsBox(rings: number[][]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i += 2) {
      const x = ring[i] / 10, y = ring[i + 1] / 10;
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  }
  return [x0, y0, x1, y1];
}

/** Level-1 counties and level-2 precincts of an Expanded place. Null while loading. */
export function getAdmin(id: string): AdminDiv | null {
  const hit = admins.get(id);
  if (hit && hit !== "loading" && hit !== "failed") return hit;
  if (!hit) {
    admins.set(id, "loading");
    (worldBundleOf(id) ? worldPart(id).then((x) => x.xd) : inLane(id, () => dataFetch(`xd/${id}.json`).then((r) => (r.ok ? r.json() : Promise.reject(r.status)))))
      .then((raw: { c: [string, number[][]][]; p: [string, number, string, number[][], number[]][] }) => inTurn(id, () => {
        const precincts = raw.p.map(([name, county, kind, rings, list]) =>
          lazyShape({ name, county, kind: (kind === "u" || kind === "s" ? kind : "r") as "r" | "s" | "u", rings, units: list }, rings),
        );
        const countyUnits = raw.c.map(() => [] as number[]);
        for (const pr of precincts) {
          const list = countyUnits[pr.county];
          if (!list) continue;
          for (const i of pr.units) list.push(i);
        }
        admins.set(id, {
          counties: raw.c.map(([name, rings]) => lazyShape({ name, rings }, rings)),
          precincts,
          countyUnits,
        });
        tieToMap(id);
        // One notice for the whole batch. A separate update per place (every
        // Mexican state arrives together) re-renders the map enough times to loop.
        bump();
      }))
      .catch(() => {
        admins.set(id, "failed");
        bump();
      });
  }
  return null;
}

/** True when the admin file failed to load, so the map can fall back. */
export function adminFailed(id: string): boolean {
  return admins.get(id) === "failed";
}

/** Start loading a place's voting units if they aren't in yet. */
export function ensurePlace(id: string) {
  ensureUnits(id);
}

let settle: Record<string, string> | null = null;
/** Rural / suburban / urban class of one voting unit, if the table has loaded. */
export function settlement(id: string, i: number): "" | "r" | "s" | "u" {
  const ch = settle?.[id]?.[i];
  return ch === "r" || ch === "s" || ch === "u" ? ch : "";
}

export interface MapRefPlace {
  c: [number, number, string][];
  t: [number, number, string][];
  r: number[][];
  /** road class per run (0 trunk, 1 major, 2 minor), when the file has it */
  rt?: number[];
  /** population in thousands per city, and per town, when the file has it */
  cp?: number[];
  tp?: number[];
}

// ── 3.6 world outlines (public/w/geo.json): each world place's border in longitude and latitude ──
export interface WorldGeoFeature {
  properties: { abbr: string };
  geometry: { type: "Polygon"; coordinates: number[][][] } | { type: "MultiPolygon"; coordinates: number[][][][] };
}
let worldGeo: WorldGeoFeature[] | null = null;
let worldGeoState: "" | "loading" | "failed" = "";
/** The world places' outlines; starts loading them the first time it's asked. Null until they're in. */
export function getWorldGeo(): WorldGeoFeature[] | null {
  if (worldGeo || worldGeoState) return worldGeo;
  worldGeoState = "loading";
  dataFetch("w/geo.json")
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((fc: { features: WorldGeoFeature[] }) => {
      worldGeo = fc.features;
      worldGeoState = "";
      emit({ version: snap.version + 1 });
    })
    .catch(() => {
      worldGeoState = "failed";
      bump();
    });
  return null;
}
/** The same for a page that draws nothing else from here: it renders again when they arrive, not with every file. */
export const useWorldGeo = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    getWorldGeo,
    getWorldGeo,
  );

// ── cities, towns and roads for the flat and globe views (public/w/places.json, roads.json;
// tools/gen-world/reference.py): Natural Earth's, in longitude and latitude ──
/** [lon×100, lat×100, name, thousands of people, Natural Earth's min zoom ×10, national capital 0/1], most important first */
export type WorldPlace = [number, number, string, number, number, number];
/** [class 0 trunk 1 major 2 minor, min zoom ×10, lon×1000, lat×1000, then each step dlon, dlat] */
export type WorldRoad = number[];
const worldRef: { places?: WorldPlace[]; roads?: WorldRoad[] } = {};
const worldRefState = new Map<string, "loading" | "failed">();
function loadWorldRef(kind: "places" | "roads") {
  if (worldRef[kind] || worldRefState.has(kind)) return;
  worldRefState.set(kind, "loading");
  dataFetch(`w/${kind}.json`)
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((o: { c?: WorldPlace[]; r?: WorldRoad[] }) => {
      if (kind === "places") worldRef.places = o.c ?? [];
      else worldRef.roads = o.r ?? [];
      worldRefState.delete(kind);
      emit({ version: snap.version + 1 });
    })
    .catch(() => worldRefState.set(kind, "failed"));
}
/** The world's cities and towns; starts loading them the first time it's asked. Null until they're in. */
export function getWorldPlaces(): WorldPlace[] | null {
  loadWorldRef("places");
  return worldRef.places ?? null;
}
/** The world's roads; starts loading them the first time it's asked. Null until they're in. */
export function getWorldRoads(): WorldRoad[] | null {
  loadWorldRef("roads");
  return worldRef.roads ?? null;
}

// ── 3.6 Britain's 2024 constituencies (public/w/ukwk.json): each precinct's constituency ──
// `nation`: numbered across the nation (England with Cornwall, Scotland, Wales, Northern Ireland);
// `assign`: numbered 0… within the place; `count`: how many a place (England: with Cornwall) holds
interface RealSeats {
  count: Map<string, number>;
  assign: Map<string, number[]>;
  nation: Map<string, number[]>;
  /** each place's constituencies by name, in its own order */
  names: Map<string, string[]>;
}
let ukwk: RealSeats | null = null;
let ukwkState: "" | "loading" | "failed" = "";
export function getRealUK(): typeof ukwk {
  if (ukwk || ukwkState) return ukwk;
  ukwkState = "loading";
  dataFetch("w/ukwk.json")
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((t: { names: Record<string, string[]>; assign: Record<string, number[]> }) => {
      const count = new Map<string, number>();
      const assign = new Map<string, number[]>();
      const nation = new Map<string, number[]>();
      const names = new Map<string, string[]>();
      for (const [id, a] of Object.entries(t.assign)) {
        const local = new Map<number, number>();
        assign.set(id, a.map((c) => local.get(c) ?? local.set(c, local.size).get(c)!));
        nation.set(id, a);
        count.set(id, local.size);
        // (England's go on into Cornwall's, as the two are counted together)
        const all = id === "EN" ? new Set([...a, ...(t.assign.CW ?? [])]) : local.keys();
        names.set(id, [...all].map((c) => (t.names[id] ?? t.names.EN)[c]));
      }
      // England's constituencies run into Cornwall: England counts them together
      count.set("EN", new Set([...(t.assign.EN ?? []), ...(t.assign.CW ?? [])]).size);
      ukwk = { count, assign, nation, names };
      ukwkState = "";
      emit({ version: snap.version + 1 });
    })
    .catch(() => {
      ukwkState = "failed";
    });
  return null;
}

// ── 3.6 Germany's real constituencies (public/w/dewk.json): each precinct's constituency ──
let dewk: RealSeats | null = null;
let dewkState: "" | "loading" | "failed" = "";
/** Germany's constituencies by state, loading them the first time they're asked for. */
export function getRealDE(): typeof dewk {
  if (dewk || dewkState) return dewk;
  dewkState = "loading";
  dataFetch("w/dewk.json")
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((t: { names: string[]; assign: Record<string, number[]> }) => {
      const count = new Map<string, number>();
      const assign = new Map<string, number[]>();
      const names = new Map<string, string[]>();
      for (const [id, a] of Object.entries(t.assign)) {
        // the constituencies are numbered across Germany: renumber them 0… within each state
        const local = new Map<number, number>();
        const mine = a.map((c) => local.get(c) ?? local.set(c, local.size).get(c)!);
        assign.set(id, mine);
        count.set(id, local.size);
        names.set(id, [...local.keys()].map((c) => t.names[c]));
      }
      dewk = { count, assign, nation: new Map(Object.entries(t.assign)), names };
      dewkState = "";
      emit({ version: snap.version + 1 });
    })
    .catch(() => {
      dewkState = "failed";
    });
  return null;
}
// ── 3.7.1 Japan's and South Korea's real constituencies (public/w/jpwk.json, krwk.json); each is one place ──
interface Seats1 {
  count: number;
  assign: number[];
  names: string[];
  /** as they're written there */
  own: string[];
}
const single: Record<string, { file: string; lang: string; got: Seats1 | null; state: "" | "loading" | "failed" }> = {
  JP: { file: "jpwk", lang: "ja", got: null, state: "" },
  KR: { file: "krwk", lang: "ko", got: null, state: "" },
};
/** Japan's 289 or South Korea's 254 constituencies, loading them the first time they're asked for. */
export function getRealSingle(id: string): Seats1 | null {
  const c = single[id];
  if (!c || c.got || c.state) return c?.got ?? null;
  c.state = "loading";
  dataFetch(`w/${c.file}.json`)
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((t: { names: string[]; own: string[]; assign: Record<string, number[]> }) => {
      c.got = { count: t.names.length, assign: t.assign[id], names: t.names, own: t.own };
      c.state = "";
      emit({ version: snap.version + 1 });
    })
    .catch(() => {
      c.state = "failed";
    });
  return null;
}
const UK_PLACES = new Set(["EN", "CW", "SL", "WL", "NI"]);

// ── 3.8 the real constituencies' outlines (public/w/seats-uk.json, -de, -jp, -kr; tools/gen-seats), for the
// maps of a whole country: per place, its lines and each constituency's rings (ui/seatLand.ts reads them) ──
export interface SeatFile {
  [place: string]: {
    /** how many of the lines run between two constituencies (they come first) */
    n: number;
    /** each line in thousandths of a degree: x, y, then a step to each next point */
    a: number[][];
    /** each constituency's polygons → rings → lines (~i: line i backwards) */
    s: number[][][][];
  }
}
const seatFiles = new Map<string, SeatFile | "loading" | "failed">();
/** One country's constituency outlines ("uk", "de", "jp", "kr"), loading them the first time they're asked for. */
export function getSeatFile(country: string): SeatFile | null {
  const hit = seatFiles.get(country);
  if (hit) return typeof hit === "string" ? null : hit;
  seatFiles.set(country, "loading");
  dataFetch(`w/seats-${country}.json`)
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((f: SeatFile) => {
      seatFiles.set(country, f);
      emit({ version: snap.version + 1 });
    })
    .catch(() => seatFiles.set(country, "failed"));
  return null;
}
const realOf = (id: string) => (id.startsWith("DE") ? getRealDE() : UK_PLACES.has(id) ? getRealUK() : null);
/** the real constituencies of the countries that have them, as the simulator asks for them */
export const constituencies = {
  count: (id: string) => (single[id] ? (getRealSingle(id)?.count ?? 0) : (realOf(id)?.count.get(id) ?? 0)),
  assign: (id: string) => (single[id] ? (getRealSingle(id)?.assign ?? null) : (realOf(id)?.assign.get(id) ?? null)),
  nation: (id: string) => (single[id] ? (getRealSingle(id)?.assign ?? null) : (realOf(id)?.nation.get(id) ?? null)),
};
/** A place's real constituencies by name (Japan's and South Korea's as they're written there, for readers of the language). */
export function realSeatNames(id: string, lang: string): string[] | null {
  const c = single[id];
  if (c) return (lang === c.lang ? getRealSingle(id)?.own : getRealSingle(id)?.names) ?? null;
  return realOf(id)?.names.get(id) ?? null;
}
