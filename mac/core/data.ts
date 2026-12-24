// Geography and premade maps for the Mac app: the same files the web app fetches (geo.json, p/, mb/, h/),
// read synchronously from the app bundle through the host.
import { readLean, type DistrictLean, type RawLean } from "../../src/engine/pastUnits.ts";
import { decodeGeo, decodeUnits, type GeoData, type Polygon, type Units } from "../../src/engine/geo.ts";
import { feature } from "../../src/engine/topojson.ts";
import type { Plan } from "../../src/engine/redistrict.ts";
import { decodePlan, wholePlan } from "../../src/engine/premade.ts";
import { planKey, type HistoryProvider, type PlanProvider } from "../../src/engine/simulate.ts";
import { ENTITIES } from "../../src/data/base.ts";

declare const __native: { read(path: string): string | null };

export let geo: GeoData | null = null;
const units = new Map<string, Units>();
const failedUnits = new Set<string>();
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

export function getUnits(id: string): Units | undefined {
  const hit = units.get(id);
  if (hit || failedUnits.has(id) || !geo) return hit;
  const e = ENTITIES.find((x) => x.id === id);
  const raw = e ? readJSON<Parameters<typeof decodeUnits>[2]>(`p/${id}.json`) : null;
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
};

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
