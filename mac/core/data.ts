// Geography and premade maps for the Mac app: the same files the web app fetches (geo.json, p/, mb/, h/),
// read synchronously from the app bundle through the host.
import { readLean, type DistrictLean, type RawLean } from "../../src/engine/pastUnits.ts";
import { decodeGeo, decodeUnits, type GeoData, type Polygon, type Units } from "../../src/engine/geo.ts";
import { feature } from "../../src/engine/topojson.ts";
import type { Plan } from "../../src/engine/redistrict.ts";
import { decodePlan, wholePlan } from "../../src/engine/premade.ts";
import { planKey, type HistoryProvider, type PlanProvider } from "../../src/engine/simulate.ts";
import { deSeats, homeOf, seatCountry, seatOutlines, ukSeats, type RealSeats, type SeatFile } from "../../src/engine/realSeats.ts";
import { ENTITIES } from "../../src/data/base.ts";
import { worldBundleOf } from "../../src/data/world.ts";

declare const __native: { read(path: string): string | null };

export let geo: GeoData | null = null;
const units = new Map<string, Units>();
const failedUnits = new Set<string>();
/** how each precinct voted in an earlier year (pre/<year>/<ST>.json), null where there is no file */
const pasts = new Map<string, (0 | [number, number])[] | null>();
const plans = new Map<string, Plan>();
const bundles = new Map<string, Map<string, string> | null>();
export const MAPPED_PLACES = new Set(ENTITIES.filter((e) => e.kind === "expanded").map((e) => e.id));

function readJSON<T>(path: string): T | null {
  const s = __native.read(path);
  if (s === null) return null;
  try {
    return JSON.parse(s) as T;
  } catch {
    return null;
  }
}

export function loadGeo(): boolean {
  if (geo) return true;
  const raw = readJSON<Parameters<typeof decodeGeo>[0]>("geo.json");
  if (!raw) return false;
  geo = decodeGeo(raw);
  return true;
}

type RawUnits = Parameters<typeof decodeUnits>[2];
/** World places come in bundles, one a country or continent (w/NAME.json): read once, each place's part let go
 *  once decoded. Germany's states, France's regions and the rest of the world's are all there. */
const worlds = new Map<string, Record<string, { p: RawUnits | null }>>();
function worldUnits(bundle: string, id: string): RawUnits | null {
  let all = worlds.get(bundle);
  if (!all) worlds.set(bundle, (all = readJSON(`w/${bundle}.json`) ?? {}));
  const p = all[id]?.p ?? null;
  if (p) all[id].p = null;
  return p;
}

export function getUnits(id: string): Units | undefined {
  const hit = units.get(id);
  if (hit || failedUnits.has(id) || !geo) return hit;
  const e = ENTITIES.find((x) => x.id === id);
  const b = worldBundleOf(id);
  const raw = e ? (b ? worldUnits(b, id) : readJSON<RawUnits>(`p/${id}.json`)) : null;
  if (!e || !raw) {
    failedUnits.add(id);
    return undefined;
  }
  const u = decodeUnits(geo, e.fips ?? `X${id}`, raw);
  if (!u.n) {
    failedUnits.add(id);
    return undefined;
  }
  units.set(id, u);
  return u;
}

function bundle(group: string): Map<string, string> | null {
  if (bundles.has(group)) return bundles.get(group)!;
  const obj = readJSON<Record<string, string>>(`mb/${group}.json`);
  const m = obj ? new Map(Object.entries(obj)) : null;
  bundles.set(group, m);
  // keep a few bundles: they're big
  while (bundles.size > 4) bundles.delete(bundles.keys().next().value!);
  return m;
}

/** "@<group>": the plan is kept in that bundle instead (tools/dedupe-bundles.ts) */
const follow = (key: string, v: string | undefined): string | undefined => (v?.startsWith("@") ? bundle(v.slice(1))?.get(key) : v);

function rawPlan(key: string, group: string | null | undefined): string | undefined {
  if (group) {
    const b = bundle(group);
    const v = follow(key, b?.get(key));
    if (v) return v;
  }
  for (const b of [...bundles.values()]) {
    const v = follow(key, b?.get(key));
    if (v) return v;
  }
  return undefined;
}

export const provider: PlanProvider = {
  get(place, n, real, group) {
    if (!geo) return undefined;
    const u = getUnits(place);
    if (!u) return undefined;
    const key = planKey(place, n, real);
    const hit = plans.get(key);
    if (hit) return { plan: hit, units: u };
    if (n <= 1) {
      const p = wholePlan(u, key);
      plans.set(key, p);
      return { plan: p, units: u };
    }
    const b64 = rawPlan(key, group);
    if (!b64) return real ? provider.get(place, n, false, group) : undefined;
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const p = decodePlan(bytes.buffer, u, key);
    plans.set(key, p);
    if (plans.size > 400) plans.delete(plans.keys().next().value!);
    return { plan: p, units: u };
  },
  has(place, n, real, group) {
    if (!getUnits(place)) return false;
    if (n > 1 && !rawPlan(planKey(place, n, real), group) && (!real || !rawPlan(planKey(place, n, false), group))) return false;
    return !ENTITIES.some((e) => e.id === place && e.kind === "expanded") || MAPPED_PLACES.has(place);
  },
  past(year, place) {
    // (only 2020 has a file of its own; 2024's vote is in the units themselves)
    if (year !== 2020) return null;
    const key = `${year}/${place}`;
    if (!pasts.has(key)) pasts.set(key, readJSON<(0 | [number, number])[]>(`pre/${key}.json`));
    return pasts.get(key)!;
  },
  loaded: (place) => (counted.has(place) ? getUnits(place) : undefined),
  xland(place, whole) {
    const u = counted.has(place) && whole ? getUnits(place) : undefined;
    if (!u) return undefined;
    const kept = wholes.get(place);
    if (kept) return kept;
    const sum = (a: ArrayLike<number>) => {
      let v = 0;
      for (let i = 0; i < u.n; i++) v += a[i];
      return [v];
    };
    const land = { n: 1, pop: sum(u.pop), d: sum(u.d), r: sum(u.r), t: sum(u.t) };
    wholes.set(place, land);
    return land;
  },
};
/** the places outside the US counted precinct by precinct: those with their country's real constituencies (core.ts) */
export let counted: ReadonlySet<string> = new Set();
export function countPlaces(ids: readonly string[]) {
  if (ids.length !== counted.size || ids.some((id) => !counted.has(id))) counted = new Set(ids);
}
const wholes = new Map<string, { n: number; pop: number[]; d: number[]; r: number[]; t: number[] }>();

// ── the real constituencies of Britain, Germany, Japan and South Korea (engine/realSeats.ts) ──
type Single = { names: string[]; own: string[]; assign: Record<string, number[]> };
const seatTables = new Map<string, RealSeats & { own?: string[] } | null>();
function seatTable(id: string) {
  const c = seatCountry(id);
  if (!seatTables.has(c)) {
    const raw = readJSON<unknown>(`w/${c}wk.json`);
    if (!raw) seatTables.set(c, null);
    else if (c === "uk") seatTables.set(c, ukSeats(raw as Parameters<typeof ukSeats>[0]));
    else if (c === "de" || c === "ca" || c === "fr" || c === "au") seatTables.set(c, deSeats(raw as Parameters<typeof deSeats>[0]));
    else {
      const t = raw as Single;
      const a = new Map([[id, t.assign[id]]]);
      seatTables.set(c, { count: new Map([[id, t.names.length]]), assign: a, nation: a, names: new Map([[id, t.names]]), own: t.own });
    }
  }
  return seatTables.get(c) ?? null;
}
const HAVE_SEATS = (id: string) => !!homeOf(id) || id === "JP" || id === "KR" || (id.length === 4 && id.startsWith("DE")) || ["EN", "CW", "SL", "WL", "NI"].includes(id);
export const constituencies = {
  count: (id: string) => (HAVE_SEATS(id) ? (seatTable(id)?.count.get(id) ?? 0) : 0),
  assign: (id: string) => (HAVE_SEATS(id) ? (seatTable(id)?.assign.get(id) ?? null) : null),
  nation: (id: string) => (HAVE_SEATS(id) ? (seatTable(id)?.nation.get(id) ?? null) : null),
};
/** A place's constituencies by name (Japan's and South Korea's as they're written there, for readers of the language). */
export function constituencyNames(id: string, lang: string): string[] | null {
  if (!HAVE_SEATS(id)) return null;
  const t = seatTable(id);
  return (t?.own && ((id === "JP" && lang === "ja") || (id === "KR" && lang === "ko")) ? t.own : t?.names.get(id)) ?? null;
}
/** A place's constituencies as land: longitude and latitude (engine/realSeats.ts seatOutlines). */
export function constituencyLand(id: string) {
  const p = readJSON<SeatFile>(`w/seats-${seatCountry(id)}.json`)?.[id];
  return p ? seatOutlines(p) : null;
}

/** A place's own border in longitude and latitude (w/geo.json), every ring of it: what its constituencies'
 *  outlines are clipped to, as they run a little out over the sea and the next place. */
let borders: Map<string, number[][]> | null = null;
export function placeLand(id: string): number[][] | null {
  if (!borders) {
    borders = new Map();
    type F = { properties: { abbr: string }; geometry: { type: string; coordinates: unknown } };
    for (const f of readJSON<{ features: F[] }>("w/geo.json")?.features ?? []) {
      const polys = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as [number, number][][][];
      borders.set(f.properties.abbr, polys.flatMap((p) => p.map((ring) => ring.flat())));
    }
  }
  return borders.get(id) ?? null;
}
/** Natural Earth's cities and towns, and its roads, in longitude and latitude (tools/gen-world/reference.py) */
export const worldPlaces = () => readJSON<{ c?: [number, number, string, number, number, number][] }>("w/places.json")?.c ?? [];
export const worldRoads = () => readJSON<{ r?: number[][] }>("w/roads.json")?.r ?? [];
/** every place with a border */
export function landIds(): string[] {
  placeLand("");
  return [...(borders?.keys() ?? [])];
}

const pastVotes = new Map<number, Map<string, [number, number, number]> | null>();
const leans = new Map<number, Record<string, RawLean> | null>();
const leanOf = new Map<string, DistrictLean>();
export const history: HistoryProvider = {
  county(year) {
    if (!pastVotes.has(year)) {
      const obj = readJSON<Record<string, [number, number, number]>>(`h/${year}.json`);
      pastVotes.set(year, obj ? new Map(Object.entries(obj)) : null);
    }
    return pastVotes.get(year) ?? undefined;
  },
  lean(year, fips) {
    if (year !== 2008 && year !== 2012) return undefined;
    if (!leans.has(year)) leans.set(year, readJSON<Record<string, RawLean>>(`h/${year}-cd.json`));
    const raw = leans.get(year)?.[fips];
    if (!raw) return undefined;
    const key = `${year}|${fips}`;
    if (!leanOf.has(key)) leanOf.set(key, readLean(raw));
    return leanOf.get(key);
  },
};

export const getPlan = (key: string | null) => (key ? plans.get(key) : undefined);

/** Cities, towns and roads (reference.json, map tenths), read once. */
export interface RefPlace { c: [number, number, string][]; t: [number, number, string][]; r: number[][]; rt?: number[]; cp?: number[]; tp?: number[] }
let reference: Record<string, RefPlace> | null | undefined;
export function getReference(): Record<string, RefPlace> | null {
  if (reference === undefined) reference = readJSON<Record<string, RefPlace>>("reference.json");
  return reference;
}

/** A state's precinct shapes (g/<id>.json, map units), by shape index; kept for a few states. */
const shapes = new Map<string, Polygon[][] | null>();
export function getShapePolys(id: string): Polygon[][] | null {
  if (shapes.has(id)) {
    const v = shapes.get(id)!;
    shapes.delete(id);
    shapes.set(id, v);
    return v;
  }
  const topo = readJSON<{ objects: { p: unknown } }>(`g/${id}.json`);
  let out: Polygon[][] | null = null;
  if (topo) {
    const fc = feature(topo, topo.objects.p) as { features: { geometry: { type: string; coordinates: unknown } | null }[] };
    out = fc.features.map((f) => (!f.geometry ? [] : ((f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as Polygon[])));
  }
  shapes.set(id, out);
  while (shapes.size > 8) shapes.delete(shapes.keys().next().value!);
  return out;
}
