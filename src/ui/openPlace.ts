// An open place on the flat map and the globe: its districts, its counties or its precincts as land in
// longitude and latitude, each in its own result and each numbered as the panel's lists number it
// (state/hover.ts MapFocus), so the map can show, find and pick them. A country's real constituencies are
// drawn from their own file instead (seatLand.ts), and a place joined from others from its members
// (joinedLand.ts).
import { useEffect, useMemo, useState } from "react";
import type { Feature, Geometry } from "geojson";
import type { BorderMap } from "../engine/borders.ts";
import type { GeoData, Polygon, Units } from "../engine/geo.ts";
import type { Plan } from "../engine/redistrict.ts";
import { unitRegions } from "../engine/simulate.ts";
import type { EntityResult, RunResult, Settings } from "../engine/types.ts";
import { withTickets } from "../engine/tickets.ts";
import { ENTITIES } from "../data/base.ts";
import { decadeOf } from "../data/decades.ts";
import { countyComposition } from "../data/demography.ts";
import { ensurePlace, geo as geoNow, getAdmin, getPlan, getShapePolys, getShapes, getUnits, settlement, type AdminDiv } from "../state/geostore.ts";
import type { MapFocus, MapUi } from "../state/hover.ts";
import type { Theme } from "../theme/themes.ts";
import { fmt } from "./util.ts";
import { sim } from "./context.ts";
import { editedShapes } from "./editedShapes.ts";
import { allCountyResults, marginShade, rollAbs, rollShares, shadeShares } from "./GeoMap.tsx";
import { countyPolys, llPoly, precinctPolys, type HolderLand } from "./holderLand.ts";
import { eachCell } from "./mapdraw.ts";
import { toLonLat, type ToLonLat } from "./placeSpace.ts";
import { wrongWay } from "./rings.ts";
import { realSeats } from "./seatNames.ts";
import { featureName } from "../i18n/gazetteer.ts";
import { t } from "../i18n/core.ts";

type Poly = number[][][];
const ENT = new Map(ENTITIES.map((e) => [e.id, e]));

/** the plan a place's districts are drawn from, when they are the map's own (not simulated while it's drawn) */
export function planOf(e: EntityResult | undefined): Plan | undefined {
  if (!e?.districts || !e.drawn || !e.planKey) return undefined;
  const plan = getPlan(e.planKey) ?? sim.planByKey(e.planKey)?.plan;
  return plan && plan.n === e.districts.length ? plan : undefined;
}
export const isState = (id: string) => !!ENT.get(id)?.fips;
/** the border map, when it changed the American counties a place holds (or made the place) */
export function cutBy(id: string, s: Settings): BorderMap | null {
  const bm = sim.borderMapFor(withTickets(s));
  return bm?.changed.has(id) && (bm.counties.get(id)?.length || bm.partial.get(id)?.length) ? bm : null;
}

/** What an open place shows of itself, for the panel's choice (`view`): its districts where it has some,
 *  else its counties (a US state: its precincts are a big file, read when they're asked for) or precincts. */
export function shownParts(e: EntityResult | undefined, view: MapUi["view"], s: Settings): MapUi["view"] {
  if (!e || view === "counties" || view === "precincts") return view;
  if (e.districts && e.districts.length > 1 && (planOf(e) || realSeats(e))) return "districts";
  return isState(e.id) || cutBy(e.id, s) ? "counties" : "precincts";
}

const feat = (polys: Poly[]): Feature<Geometry> => ({ type: "Feature", properties: {}, geometry: { type: "MultiPolygon", coordinates: polys } });
/** a file's ring (tenths of a map unit, one after another) as a polygon in longitude and latitude */
function ringPoly(r: readonly number[], xf: ToLonLat): Poly | null {
  const pts: number[][] = [];
  for (let i = 0; i + 1 < r.length; i += 2) {
    const ll = xf(r[i] / 10, r[i + 1] / 10);
    if (ll) pts.push(ll);
  }
  if (pts.length < 3) return null;
  pts.push(pts[0]);
  if (wrongWay(pts)) pts.reverse();
  return [pts];
}
const ringPolys = (rings: readonly number[][], xf: ToLonLat) => rings.map((r) => ringPoly(r, xf)).filter((p): p is Poly => !!p);

// the same land gives the same shapes, whatever the results: the map keeps what it has projected of them
const kept = new WeakMap<object, Map<string, unknown>>();
function keep<T>(of: object, key: string, make: () => T): T {
  const m = kept.get(of) ?? kept.set(of, new Map()).get(of)!;
  if (!m.has(key)) m.set(key, make());
  return m.get(key) as T;
}

/** A US state's districts (or an edited one's, with its precincts' own shapes): whole counties, and a
 *  county split between districts as its precincts lie. */
function stateDistricts(geo: GeoData, plan: Plan, unitPolys: readonly Polygon[][] | null, parted: ReadonlySet<number>): Poly[][] {
  const out: Poly[][] = Array.from({ length: plan.n }, () => []);
  const whole = countyPolys(geo);
  const byCounty = new Map<number, number[]>();
  plan.county.forEach((c, i) => (byCounty.get(c) ?? byCounty.set(c, []).get(c)!).push(i));
  const add = (d: number, polys: readonly Polygon[]) => {
    for (const p of polys) {
      const ll = llPoly(p);
      if (ll) out[d]?.push(ll);
    }
  };
  for (const [c, idx] of byCounty) {
    const county = geo.counties[c];
    if (!county) continue;
    const d0 = plan.district[idx[0]];
    if (!parted.has(c) && idx.every((i) => plan.district[i] === d0)) out[d0]?.push(...whole[c]);
    else if (unitPolys && idx.every((i) => plan.unit[i] < unitPolys.length)) {
      const seen = new Set<string>();
      for (const i of idx) {
        const k = `${plan.district[i]}:${plan.unit[i]}`;
        if (!seen.has(k)) add(plan.district[i], unitPolys[plan.unit[i]] ?? []);
        seen.add(k);
      }
    } else eachCell(county.polys, county.bbox, plan, idx, add);
  }
  return out;
}
interface Member {
  place: string;
  ad: AdminDiv;
  xf: ToLonLat;
  /** some of its units, as the place's own numbers for them */
  own: (units: readonly number[]) => number[];
}
/** The places another country's place is made of (itself; England's page has Cornwall in it too), with
 *  their maps. Null while one loads. */
function membersOf(id: string, s: Settings): Member[] | null {
  const j = sim.unitsFor(id, withTickets(s));
  const places = j?.parts && j.from ? j.parts.map((p) => p.state) : [id];
  const out: Member[] = [];
  for (const [pi, place] of places.entries()) {
    const xf = toLonLat(place);
    ensurePlace(place);
    const ad = getAdmin(place);
    if (!xf || !ad) return null;
    const at = new Map<number, number>();
    j?.from?.forEach((f, i) => f.part === pi && at.set(f.unit, i));
    out.push({ place, ad, xf, own: (units) => [...new Set(units)].flatMap((u) => (j?.from ? (at.get(u) ?? []) : u)) });
  }
  return out;
}
/** Another country's districts, from its regions or its precincts, whichever its plan was drawn from (`regions`:
 *  the plan's units' regions); one split between districts is cut as its people lie. */
function placeDistricts({ ad, xf, own }: Member, plan: Plan, regions: Int32Array | null, out: Poly[][]): void {
  const nodes = new Map<number, number[]>();
  for (let i = 0; i < plan.unit.length; i++) (nodes.get(plan.unit[i]) ?? nodes.set(plan.unit[i], []).get(plan.unit[i])!).push(i);
  const xy = (p: Polygon): Poly | null => {
    const pts = (p[0] ?? []).map(([x, y]) => xf(x, y)).filter((q): q is [number, number] => !!q);
    if (pts.length < 3) return null;
    pts.push(pts[0]);
    return [wrongWay(pts) ? pts.slice().reverse() : pts];
  };
  const inRegion = ad.counties.map((): number[] => []);
  regions?.forEach((c, u) => inRegion[c]?.push(u));
  for (const [k, pr] of (regions ? ad.counties : ad.precincts).entries()) {
    const idx = (regions ? inRegion[k] : own(ad.precincts[k].units)).flatMap((u) => nodes.get(u) ?? []);
    if (!idx.length) continue;
    const d0 = plan.district[idx[0]];
    if (idx.every((i) => plan.district[i] === d0)) {
      out[d0]?.push(...ringPolys(pr.rings, xf));
      continue;
    }
    const outline = pr.rings.map((r) => [Array.from({ length: r.length >> 1 }, (_, i) => [r[2 * i] / 10, r[2 * i + 1] / 10] as [number, number])]) as Polygon[];
    eachCell(outline, pr.bbox, plan, idx, (d, polys) => {
      for (const p of polys) {
        const ll = xy(p);
        if (ll) out[d]?.push(ll);
      }
    });
  }
}

export interface PartInfo {
  name: string;
  /** the county a precinct is in */
  sub?: string;
  pop: number;
  cast: number | null;
  shares: ArrayLike<number>;
  /** a US county's people by group (Makeup in Issues.tsx), and a precinct's kind of place (rural, suburban, urban) */
  people?: ArrayLike<number> | null;
  place?: string | null;
}
export interface OpenPlace {
  kind: MapFocus["kind"];
  /** each part's number (null: another place's, joined into this one, that the panel doesn't list), and its land */
  ns: (number | null)[];
  feats: Feature<Geometry>[];
  /** each part's colour (its districts' come from the place's result) */
  fills: string[];
  /** the county lines, over precincts */
  lines: Feature<Geometry>[];
  info: (i: number) => PartInfo | null;
}

const settleName = (k: string) => (k === "u" ? t("gm.urban") : k === "s" ? t("gm.suburban") : k === "r" ? t("gm.rural") : null);
/** An open place's counties or precincts, each in its own result. Null while its files load. */
function partsOf(geo: GeoData, e: EntityResult, view: "counties" | "precincts", s: Settings, run: RunResult, th: Theme): OpenPlace | null {
  const eff = withTickets(s);
  const P = run.parties.length;
  const id = e.id;
  const bm = cutBy(id, s);
  const cut = !!bm;
  const decade = decadeOf(s.decade).id;
  const grey = th.map.fadedTile;
  const us = (units: Units) => {
    const def = sim.defFor(id);
    return def ? sim.unitShares(def, units, eff, e.shares) : null;
  };
  if (isState(id) || cut) {
    const info = cut ? sim.unitsFor(id, eff) : null;
    // (an edited state's counties shared with another: only its own precincts of them)
    const parted = new Set(bm?.partial.get(id) ?? []);
    const mine = cut ? [...(bm.counties.get(id) ?? []), ...parted] : (geo.byState.get(ENT.get(id)!.fips!) ?? []);
    if (!mine.length) return null;
    const units = cut ? info?.units : getUnits(id);
    const polys = cut ? (info && (parted.size || view === "precincts") ? editedShapes(geo, info)?.polys : null) : view === "precincts" && units?.precinct ? (getShapes(id), getShapePolys(id)) : null;
    const whole = countyPolys(geo);
    const unitLand = (i: number): Poly[] => {
      if (cut) return (polys![i] ?? []).map((p) => llPoly(p)).filter((p): p is Poly => !!p);
      const g = units!.geom[i];
      return g >= 0 ? precinctPolys(id, g, polys!) : (whole[units!.county[i]] ?? []);
    };
    const counties = keep(cut ? (units ?? bm) : geo, `counties:${id}:${!!polys}`, () =>
      mine.map((ci) => {
        if (!parted.has(ci) || !polys || !units) return feat(whole[ci] ?? []);
        const own: Poly[] = [];
        for (let i = 0; i < units.n; i++) if (units.county[i] === ci) own.push(...unitLand(i));
        return feat(own);
      }),
    );
    if (view === "precincts" && units && polys && (cut || units.precinct)) {
      const got = us(units);
      if (!got) return null;
      const feats = keep(units, `precincts:${id}`, () => Array.from({ length: units.n }, (_, i) => feat(unitLand(i))));
      return {
        kind: "precinct",
        ns: feats.map((_, i) => i),
        feats,
        fills: feats.map((_, i) => shadeShares(got.s.subarray(i * P, i * P + P), run.parties, th) as string),
        lines: counties,
        info: (i) => {
          const c = geo.counties[units.county[i]];
          const county = featureName(c?.name ?? "?");
          return {
            name: units.names?.[i] ? featureName(units.names[i]) : units.geom[i] >= 0 ? t("gm.precinctIn", { county }) : t("gm.countyResult", { county }),
            sub: units.names?.[i] ? county : undefined,
            pop: units.pop[i],
            cast: got.counted ? got.w[i] : null,
            people: c ? countyComposition(c.fips, decade) : null,
            place: settleName(settlement(id, i)),
            shares: got.s.subarray(i * P, i * P + P),
          };
        },
      };
    }
    const res = allCountyResults(geo, { ...run, entities: [e] }, s);
    return {
      kind: "county",
      ns: mine,
      feats: counties,
      fills: mine.map((ci) => {
        const r = res.get(ci);
        return r ? (marginShade(run.parties[r.win], r.margin, th) as string) : grey;
      }),
      lines: counties,
      info: (i) => {
        const c = geo.counties[mine[i]], r = res.get(mine[i]);
        return c && r ? { name: featureName(c.name), pop: c.pop, cast: r.ballots ?? null, people: countyComposition(c.fips, decade), shares: r.s } : null;
      },
    };
  }
  // another country: its regions, or the precincts inside them, from the units in each (England's with Cornwall's)
  const units = sim.unitsFor(id, eff)?.units ?? getUnits(id);
  const members = membersOf(id, s);
  const got = units && us(units);
  if (!units || !got || !members) return null;
  const list: { ad: AdminDiv; k: number; own: boolean; units: number[] }[] = [];
  const feats: Feature<Geometry>[] = [];
  const lines: Feature<Geometry>[] = [];
  for (const { place, ad, xf, own } of members) {
    const counties = keep(ad, "counties", () => ad.counties.map((c) => feat(ringPolys(c.rings, xf))));
    (view === "counties" ? ad.countyUnits : ad.precincts.map((p) => p.units)).forEach((m, k) => list.push({ ad, k, own: place === id, units: own(m) }));
    feats.push(...(view === "counties" ? counties : keep(ad, "precincts", () => ad.precincts.map((p) => feat(ringPolys(p.rings, xf))))));
    lines.push(...counties);
  }
  const shares = list.map((x) => rollShares(units.t, units.pop, got.s, x.units, P));
  return {
    kind: view === "counties" ? "county" : "precinct",
    // (a precinct here is a group of voting units: the panel counts them from -2 down)
    ns: list.map((x) => (!x.own ? null : view === "counties" ? x.k : -(x.k + 2))),
    feats: keep(units, view, () => feats),
    fills: shares.map((v) => shadeShares(v, run.parties, th) as string),
    lines,
    info: (i) => {
      const { ad, k, units: m } = list[i];
      const sum = rollAbs(got, units.pop, m, P);
      const pr = view === "counties" ? null : ad.precincts[k];
      const county = pr && ad.counties[pr.county]?.name;
      return { name: featureName((pr ?? ad.counties[k])?.name || `#${fmt(k + 1)}`), sub: county ? featureName(county) : undefined, place: pr ? settleName(pr.kind) : null, pop: sum.pop, cast: got.counted ? sum.cast : null, shares: shares[i] };
    },
  };
}

/** The open place's parts as the map shows them now (null: closed, still loading, or drawn another way). */
export function useOpenPlace(e: EntityResult | undefined, view: MapUi["view"], s: Settings, run: RunResult, th: Theme, version: number): OpenPlace | null {
  return useMemo(() => {
    const geo = geoNow;
    if (!e || !geo || view === "districts") return null;
    return partsOf(geo, e, view, s, run, th);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e, view, s, run, th, version]);
}

const lands = new WeakMap<Plan, HolderLand>();
/** The open place's districts as land, when they're drawn from a plan (made after the page has shown the
 *  place: a big state's take a phone a moment). */
export function useDistrictLand(e: EntityResult | undefined, s: Settings, version: number): HolderLand | null {
  const plan = e && !realSeats(e) && e.districts!.length > 1 ? planOf(e) : undefined;
  const [, made] = useState(0);
  useEffect(() => {
    const geo = geoNow;
    if (!e || !plan || !geo || lands.has(plan)) return;
    const timer = setTimeout(() => {
      const bm = cutBy(e.id, s);
      let polys: Poly[][];
      if (isState(e.id) || bm) {
        const parted = new Set(bm?.partial.get(e.id) ?? []);
        const info = bm ? sim.unitsFor(e.id, withTickets(s)) : null;
        const shapes = info && editedShapes(geo, info);
        // (asked for again when they're in)
        if (parted.size && !shapes) return;
        polys = stateDistricts(geo, plan, shapes?.polys ?? null, parted);
      } else {
        const members = membersOf(e.id, s);
        if (!members) return;
        polys = Array.from({ length: plan.n }, () => []);
        const units = sim.planByKey(e.planKey!)?.units;
        const regions = units ? unitRegions(units) : null;
        for (const m of members) placeDistricts(m, plan, regions, polys);
      }
      const ids = polys.map((_, d) => String(d));
      const feats = polys.map((p, d) => ({ type: "Feature", properties: { abbr: String(d) }, geometry: { type: "MultiPolygon", coordinates: p } }) as Feature<Geometry>);
      lands.set(plan, { ids, feats, byId: new Map(ids.map((id, i) => [id, feats[i]])), pending: false });
      made((n) => n + 1);
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e, plan, version]);
  return (plan && lands.get(plan)) ?? null;
}
