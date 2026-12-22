// The districts of a place joined from others, for the flat and globe views: a country (or the whole
// world) under a government template, or a state that took land from other countries. Its page can't
// use the state map, which draws one place in its own map units: that showed only the biggest member
// (Brazil's page was São Paulo). Each district is drawn as the counties and regions most of whose
// people are in it, each place's put back into longitude and latitude.
import { useEffect, useMemo, useState } from "react";
import type { Feature, Geometry } from "geojson";
import type { GeoData, Units } from "../engine/geo.ts";
import { unitDistricts } from "../engine/redistrict.ts";
import { unitRegions } from "../engine/simulate.ts";
import type { UnitPart } from "../engine/borders.ts";
import type { EntityResult, Settings } from "../engine/types.ts";
import { withTickets } from "../engine/tickets.ts";
import { ENTITIES } from "../data/base.ts";
import { isoOf } from "../data/regions.ts";
import { adminFailed, geo as geoNow, getAdmin, getPlan, type AdminDiv } from "../state/geostore.ts";
import { countyPolys, type HolderLand } from "./holderLand.ts";
import { toLonLat } from "./placeSpace.ts";
import { wrongWay } from "./rings.ts";
import { sim } from "./context.ts";

type Poly = number[][][];
const EXPANDED = new Set(ENTITIES.filter((e) => e.kind === "expanded").map((e) => e.id));

/** The places `id` is joined from, when its page needs this map (null: the state map draws it). */
export function joinedPlaces(id: string, settings: Settings): string[] | null {
  const from = sim.joinedFrom(id, withTickets(settings));
  // Britain's nations under the UK template stay on the state map: it has their real constituencies
  if (!from || from.places.length < 2 || isoOf(id) === "GBR") return null;
  return from.gov || from.places.some((x) => EXPANDED.has(x)) ? from.places : null;
}

/** a ring's area in square degrees, on a plain map */
function area(r: number[][]): number {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return a / 2;
}
const regionPolys = new WeakMap<AdminDiv, Map<number, Poly[][]>>();
/** Each admin county's rings in longitude and latitude, its points snapped to a grid of `q` map units
 *  (the same for both neighbours of a border, so no gap opens) and repeats dropped. */
function polysOf(id: string, ad: AdminDiv, q: number): Poly[][] {
  const kept = regionPolys.get(ad) ?? regionPolys.set(ad, new Map()).get(ad)!;
  const hit = kept.get(q);
  if (hit) return hit;
  const xf = toLonLat(id);
  const out = ad.counties.map((c) => {
    const polys: Poly[] = [];
    if (!xf) return polys;
    for (const ring of c.rings) {
      const pts: number[][] = [];
      let lx = NaN, ly = NaN;
      for (let i = 0; i + 1 < ring.length; i += 2) {
        const x = Math.round(ring[i] / 10 / q) * q, y = Math.round(ring[i + 1] / 10 / q) * q;
        if (x === lx && y === ly) continue;
        const ll = xf(x, y);
        if (ll) pts.push(ll);
        lx = x;
        ly = y;
      }
      // an islet or a sliver thinned to nothing: d3 could take it for the whole globe but itself
      if (pts.length < 3 || Math.abs(area(pts)) < q * q * 1e-3) continue;
      pts.push(pts[0]);
      if (wrongWay(pts)) pts.reverse();
      polys.push([pts]);
    }
    return polys;
  });
  kept.set(q, out);
  return out;
}

interface Joined {
  units: Units;
  from?: { part: number; unit: number }[];
  parts?: UnitPart[];
}

/** Each district's land: the counties and regions most of whose people are in it. */
function landOf(geo: GeoData, j: Joined, dist: Int32Array, q: number): HolderLand {
  const { units, from, parts } = j;
  // per part: region → people per district
  const people = parts!.map(() => new Map<number, Map<number, number>>());
  const regions = parts!.map((p) => unitRegions(p.units));
  from!.forEach((f, i) => {
    const c = units.county[i];
    const r = regions[f.part]?.[f.unit] ?? (c <= -2 ? -2 - c : c);
    const m = people[f.part].get(r) ?? people[f.part].set(r, new Map()).get(r)!;
    m.set(dist[i], (m.get(dist[i]) ?? 0) + units.pop[i] + 1e-6);
  });
  const land = new Map<number, Poly[]>();
  parts!.forEach((p, pi) => {
    const x = EXPANDED.has(p.state);
    const ad = x ? getAdmin(p.state) : null;
    if (x && !ad) return;
    const polys = ad ? polysOf(p.state, ad, q) : countyPolys(geo);
    for (const [r, m] of people[pi]) {
      let d = -1, most = -1;
      for (const [k, v] of m) if (v > most) [d, most] = [k, v];
      if (d < 0) continue;
      const l = land.get(d) ?? land.set(d, []).get(d)!;
      for (const poly of polys[r] ?? []) l.push(poly);
    }
  });
  const ids = [...land.keys()].sort((a, b) => a - b).map(String);
  const feats = ids.map((id) => ({ type: "Feature", properties: { abbr: id }, geometry: { type: "MultiPolygon", coordinates: land.get(Number(id))! } }) as Feature<Geometry>);
  return { ids, feats, byId: new Map(ids.map((id, i) => [id, feats[i]])), pending: false };
}

const kept = new WeakMap<Units, { key: string; land: HolderLand }>();

/** An open joined-up place's districts as land (null: not that kind of place, or still loading). The
 *  places' files are read and put into longitude and latitude a few at a time. */
export function useJoinedLand(id: string | null, places: string[] | null, e: EntityResult | undefined, settings: Settings, version: number): HolderLand | null {
  const [land, setLand] = useState<{ units: Units; key: string; land: HolderLand } | null>(null);
  const joined = useMemo<Joined | null>(() => (id && places ? sim.unitsFor(id, withTickets(settings)) : null), [id, places, settings, version]);
  const key = e?.planKey ?? "";
  useEffect(() => {
    const geo = geoNow;
    if (!joined?.parts || !joined.from || !geo || !key || !e?.districts || e.districts.length < 2) return;
    const { units, parts } = joined;
    const hit = kept.get(units);
    if (hit?.key === key) {
      setLand({ units, ...hit });
      return;
    }
    const plan = getPlan(key) ?? sim.planByKey(key)?.plan;
    if (!plan) return;
    // the whole world's outlines are thinned to about 3 km, a country's drawn as they come
    const q = parts.length > 100 ? 1 : 0.1;
    let i = 0;
    let timer = setTimeout(function go() {
      const t0 = performance.now();
      while (i < parts.length && performance.now() - t0 < 10) {
        const p = parts[i].state;
        if (EXPANDED.has(p)) {
          const ad = getAdmin(p);
          if (ad) polysOf(p, ad, q);
          else if (!adminFailed(p)) {
            // ask for the next ones too while this one loads
            for (let k = i + 1; k < Math.min(parts.length, i + 24); k++) if (EXPANDED.has(parts[k].state)) getAdmin(parts[k].state);
            timer = setTimeout(go, 120);
            return;
          }
        }
        i++;
      }
      if (i < parts.length) {
        timer = setTimeout(go, 4);
        return;
      }
      const made = { key, land: landOf(geo, joined, unitDistricts(plan, units.n), q) };
      kept.set(units, made);
      setLand({ units, ...made });
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joined, key]);
  return joined && land && land.units === joined.units && land.key === key ? land.land : null;
}
