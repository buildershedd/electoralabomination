// The borders editor for the Mac app: the web editor's state and actions (src/ui/Borders.tsx) without
// React or canvas. Swift draws the map and the side panel from bdModel() / bdMap() / bdUnits() and
// sends the pointer here as county, precinct or unit indices; one stroke or click is one undo step.
import {
  addState,
  borderMap,
  colorState,
  decodeAssign,
  deleteState,
  editedEntities,
  encodeAssign,
  hasBorders,
  moveCounties,
  movePrecincts,
  NO_BORDERS,
  renameState,
  setSea,
  restoreState,
  setHandPlan,
  statePieces,
  unitOwner,
  MAX_ADDED,
  type BorderMap,
  type Borders,
} from "../../src/engine/borders.ts";
import { balanceAssign, districtStats, expectedSeats, fillUnassigned, gerrymanderAssign, worstDeviation } from "../../src/engine/handplan.ts";
import { fillDistrict, fillStates, type PrecinctLayer } from "../../src/engine/fill.ts";
import { huntingtonHill } from "../../src/engine/apportion.ts";
import type { GeoData, Polygon, Units } from "../../src/engine/geo.ts";
import { buildPlan, unitDistricts } from "../../src/engine/redistrict.ts";
import type { Settings } from "../../src/engine/types.ts";
import type { Simulator } from "../../src/engine/simulate.ts";
import { withTickets } from "../../src/engine/tickets.ts";
import { mesh } from "../../src/engine/topojson.ts";
import { splitStateLines } from "../../src/engine/splitlines.ts";
import { getState, update } from "../../src/state/store.ts";
import { fmt, localParty, pct, placeNameOwn, t } from "../../src/i18n/core.ts";
import { featureName } from "../../src/i18n/gazetteer.ts";
import { getPlan, getShapePolys } from "./data.ts";

const PALETTE = ["#e3a33b", "#5b8fd1", "#76b255", "#d4655b", "#9c74c9", "#4fb3a9", "#d98bb5", "#a8a04a", "#7f8fa6", "#c98552"];
const NO_STATE = "";
type Mode = "states" | "districts";
type Tool = "paint" | "precinct" | "fill" | "bucket" | "pick" | "pan";

/** Neighbouring states never share a colour; a new state's own colour wins. */
function stateColors(geo: GeoData, map: BorderMap, own: Map<string, string>): Map<string, string> {
  const nb = new Map<string, Set<string>>();
  map.stateOf.forEach((a, i) => {
    if (!a) return;
    for (const j of geo.countyNb[i] ?? []) {
      const b = map.stateOf[j];
      if (b && b !== a) (nb.get(a) ?? nb.set(a, new Set()).get(a)!).add(b);
    }
  });
  const ids = [...new Set([...map.counties.keys(), ...map.changed])].sort((a, b) => (nb.get(b)?.size ?? 0) - (nb.get(a)?.size ?? 0) || a.localeCompare(b));
  const out = new Map<string, string>(own);
  for (const id of ids) {
    if (out.has(id)) continue;
    const taken = new Set([...(nb.get(id) ?? [])].map((x) => out.get(x)));
    let h = 0;
    for (let k = 0; k < id.length; k++) h = (h * 31 + id.charCodeAt(k)) >>> 0;
    let pick = PALETTE[h % PALETTE.length];
    for (let k = 0; k < PALETTE.length; k++) {
      const c = PALETTE[(h + k) % PALETTE.length];
      if (!taken.has(c)) {
        pick = c;
        break;
      }
    }
    out.set(id, pick);
  }
  return out;
}

/** District colours round the colour wheel (hue, as the web editor's hsl) as hex. */
function districtColor(d: number, dark: boolean): string {
  const h = (d * 137.508) % 360;
  const [s, l] = dark ? [0.46, 0.48] : [0.58, 0.64];
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

const flat = (r: number[][]) => r.flatMap(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]);

export function bordersEditor(sim: Simulator, geoOf: () => GeoData | null, ensure: () => void) {
  interface Stroke {
    base: Borders;
    done: Set<number>;
    work?: Int32Array;
  }
  interface Ed {
    draft: Borders;
    past: Borders[];
    future: Borders[];
    mode: Mode;
    tool: Tool;
    bucketBy: "counties" | "precincts";
    bucketCounty: boolean;
    active: string;
    dState: string;
    dActive: number;
    gmSide: 1 | -1;
    gmPct: number;
    dark: boolean;
    stroke: Stroke | null;
    /** the last fill found no closed-in area */
    note: boolean;
  }
  let ed: Ed | null = null;
  const real = () => sim.entities.filter((e) => e.kind === "state" || e.kind === "district");
  const unitsOfHome = (id: string): Units | undefined => sim.plans?.get(id, 1, false, null)?.units;
  const homeOfFips = () => new Map(real().filter((e) => e.fips).map((e) => [e.fips!, e.id]));

  // per-draft caches
  let mapCache: { draft: Borders; map: BorderMap } | null = null;
  const mapOf = (geo: GeoData, d: Borders) => {
    if (mapCache?.draft !== d) mapCache = { draft: d, map: borderMap(geo, real(), d) };
    return mapCache.map;
  };
  const realPiecesCache: { v: Map<string, number> | null } = { v: null };
  const landKey = (d: Borders) => JSON.stringify({ m: d.moves, a: d.added.map((a) => a.id), r: d.removed, p: d.pmoves });
  const draftSettings = (d: Borders): Settings => withTickets({ ...getState().settings, borders: hasBorders(d) ? d : undefined });
  let seatsCache: { key: string; seats: Record<string, number> | null } | null = null;
  const engineSeats = (d: Borders) => {
    const s = getState().settings;
    const key = `${landKey(d)}|${s.houseSize}|${s.expanded}`;
    if (seatsCache?.key !== key) {
      let seats: Record<string, number> | null = null;
      try {
        seats = sim.apportion(draftSettings(d));
      } catch {
        seats = null;
      }
      seatsCache = { key, seats };
    }
    return seatsCache.seats;
  };
  let unitsCache: { key: string; info: ReturnType<Simulator["unitsFor"]> } | null = null;
  const dInfoOf = (e: Ed) => {
    if (e.mode !== "districts" || !e.dState) return null;
    const key = `${e.dState}|${landKey(e.draft)}`;
    if (unitsCache?.key !== key) unitsCache = { key, info: sim.unitsFor(e.dState, draftSettings(e.draft)) };
    return unitsCache.info;
  };
  let baseCache: { key: string; base: Int32Array | null } | null = null;
  /** the automatic map for the state being drawn, as each unit's district */
  const dBaseOf = (e: Ed, u: Units, n: number): Int32Array | null => {
    const key = `${e.dState}|${n}|${landKey(e.draft)}`;
    if (baseCache?.key === key) return baseCache.base;
    const geo = geoOf()!;
    let out: Int32Array | null = null;
    try {
      const ds = draftSettings(e.draft);
      const plain = ds.borders?.plans?.[e.dState] ? { ...ds, borders: setHandPlan(ds.borders, e.dState, null) } : ds;
      const r = sim.run(plain, { count: false });
      const ent = r.entities.find((x) => x.id === e.dState);
      const plan = ent?.planKey ? (getPlan(ent.planKey) ?? sim.planByKey(ent.planKey)?.plan) : undefined;
      if (plan && plan.n === n) {
        const ud = unitDistricts(plan, u.n);
        if (ud.every((d) => d >= 0)) out = ud;
      }
    } catch {
      /* draw one here */
    }
    if (!out) out = unitDistricts(buildPlan(geo, u, n, 0, 0, `ed|${e.dState}|${n}`, 1), u.n);
    baseCache = { key, base: out };
    return out;
  };

  const nameOf = (e: Ed, id: string) => {
    if (id === NO_STATE) return t("bd.noState");
    const a = e.draft.added.find((x) => x.id === id);
    if (a) return a.name;
    const r = sim.entities.find((x) => x.id === id);
    return e.draft.renamed?.[id]?.name ?? (r ? placeNameOwn(r.id, r.name) : id);
  };
  const shortOf = (e: Ed, id: string) => e.draft.added.find((x) => x.id === id)?.short ?? e.draft.renamed?.[id]?.short ?? id;
  /** a real state's own name and abbreviation (what an emptied field goes back to) */
  const ownOf = (id: string) => {
    const r = sim.entities.find((x) => x.id === id);
    return { name: r ? placeNameOwn(r.id, r.name) : id, short: id };
  };
  const ownColorsOf = (b: Borders) =>
    new Map<string, string>([...b.added.filter((a) => a.color).map((a) => [a.id, a.color!] as [string, string]), ...Object.entries(b.renamed ?? {}).filter(([, l]) => l.color).map(([id, l]) => [id, l.color!] as [string, string])]);

  const commit = (next: Borders) => {
    if (!ed || JSON.stringify(next) === JSON.stringify(ed.draft)) return;
    ed.past = [...ed.past, ed.draft].slice(-100);
    ed.future = [];
    ed.draft = next;
  };

  /** states on the edited map, with people and seats */
  function rows(e: Ed, geo: GeoData, map: BorderMap) {
    const s = getState().settings;
    const ents = editedEntities(sim.entities, geo, map, e.draft, unitsOfHome);
    const voting = ents.filter((x) => x.kind === "state" || (s.expanded && x.kind === "expanded"));
    let seats: Record<string, number> = {};
    try {
      seats = huntingtonHill(Object.fromEntries(voting.map((x) => [x.id, x.pop])), Math.max(voting.length, Math.round(s.houseSize)));
    } catch {
      seats = {};
    }
    const listed = ents.filter((x) => x.kind === "state" || x.kind === "district" || (s.expanded && x.kind === "expanded"));
    const ids = new Set(listed.map((x) => x.id));
    for (const a of e.draft.added) if (!ids.has(a.id)) listed.push({ id: a.id, name: a.name, pop: 0, kind: "state" } as unknown as (typeof listed)[number]);
    const pieces = statePieces(geo, map);
    realPiecesCache.v ??= statePieces(geo, borderMap(geo, real(), NO_BORDERS));
    return listed
      .map((x) => ({ id: x.id, pop: x.pop, seats: seats[x.id] ?? 0, dc: x.kind === "district", added: e.draft.added.some((a) => a.id === x.id), pieces: pieces.get(x.id) ?? 0, extra: (pieces.get(x.id) ?? 0) > Math.max(1, realPiecesCache.v!.get(x.id) ?? 1) }))
      .sort((a, b) => Number(b.added) - Number(a.added) || nameOf(e, a.id).localeCompare(nameOf(e, b.id)));
  }

  let sidesCache: { s: Settings; v: { left: string; right: string } } | null = null;
  function sides() {
    const st = getState().settings;
    if (sidesCache?.s === st) return sidesCache.v;
    sidesCache = { s: st, v: sidesOf() };
    return sidesCache.v;
  }
  function sidesOf() {
    const r = sim.run(withTickets(getState().settings), { count: false });
    const top = r.parties
      .map((p, j) => ({ p, v: r.votes[j] ?? 0 }))
      .sort((a, b) => b.v - a.v)
      .slice(0, 2)
      .sort((a, b) => a.p.pos[0] - b.p.pos[0]);
    const left = top[0]?.p;
    const right = top[1]?.p ?? top[0]?.p;
    return { left: left ? localParty(left).name : "D", right: right ? localParty(right).name : "R" };
  }

  /** the drawn state's units, its seat count and current assignment */
  function districtState(e: Ed) {
    const info = dInfoOf(e);
    const u = info?.units ?? null;
    const n = e.dState ? (engineSeats(e.draft)?.[e.dState] ?? 0) : 0;
    if (!u || n < 2) return { info, u, n, assign: null as Int32Array | null, stale: false };
    const hand = decodeAssign(e.draft.plans?.[e.dState], u.n, n);
    const stale = !!e.draft.plans?.[e.dState] && !hand;
    return { info, u, n, assign: hand ?? dBaseOf(e, u, n), stale };
  }

  /** the precinct shapes for the drawn state's units (borrowed from the real states for an edited one) */
  function unitPolys(info: NonNullable<ReturnType<Simulator["unitsFor"]>>, geo: GeoData): Polygon[][] | null {
    const u = info.units;
    if (info.from && info.parts) {
      const donors = info.parts.map((p) => (p.units.precinct ? getShapePolys(p.state) : []));
      if (donors.some((x) => !x)) return null;
      return info.from.map((f, i) => {
        const g = info.parts![f.part].units.geom[f.unit];
        const po = donors[f.part]!;
        return g >= 0 && po[g] ? po[g] : (geo.counties[u.county[i]]?.polys ?? []);
      });
    }
    if (!u.precinct) return Array.from(u.county, (ci) => geo.counties[ci]?.polys ?? []);
    const po = getShapePolys(ed!.dState);
    if (!po) return null;
    return Array.from({ length: u.n }, (_, i) => (u.geom[i] >= 0 ? po[u.geom[i]] : (geo.counties[u.county[i]]?.polys ?? [])));
  }

  /** split counties: county → its home state */
  function splitCounties(e: Ed) {
    const out = new Map<number, string>();
    for (const key of Object.keys(e.draft.pmoves ?? {})) {
      const [h, ks] = key.split(":");
      const u = unitsOfHome(h);
      if (u) out.set(u.county[Number(ks)], h);
    }
    return out;
  }

  const api = {
    /** for pages.ts, which builds its own map and applies without Swift */
    geo: () => geoOf(),
    owners: () => (ed && geoOf() ? mapOf(geoOf()!, ed.draft).stateOf : null),
    apply() {
      if (ed) update({ borders: hasBorders(ed.draft) ? ed.draft : undefined });
    },
    bdOpen(dark: boolean) {
      ensure();
      ed = { draft: getState().settings.borders ?? NO_BORDERS, past: [], future: [], mode: "states", tool: "paint", bucketBy: "counties", bucketCounty: false, active: "", dState: "", dActive: 0, gmSide: 1, gmPct: 0, dark: !!dark, stroke: null, note: false };
      return true;
    },
    bdClose() {
      ed = null;
      mapCache = null;
      unitsCache = null;
      baseCache = null;
      // leave the engine on the applied settings
      sim.borderMapFor(withTickets(getState().settings));
    },
    bdSet(json: string) {
      if (!ed) return;
      const v = JSON.parse(json) as Partial<Ed>;
      if (v.mode && v.mode !== ed.mode) {
        ed.mode = v.mode;
        ed.tool = "paint";
      }
      if (v.tool) ed.tool = v.tool;
      if (v.tool || v.mode) ed.note = false;
      if (v.bucketBy) ed.bucketBy = v.bucketBy;
      if (typeof v.bucketCounty === "boolean") ed.bucketCounty = v.bucketCounty;
      if (typeof v.active === "string") ed.active = v.active;
      if (typeof v.dState === "string" && v.dState !== ed.dState) {
        ed.dState = v.dState;
        ed.dActive = 0;
      }
      if (typeof v.dActive === "number") ed.dActive = v.dActive;
      if (v.gmSide === 1 || v.gmSide === -1) ed.gmSide = v.gmSide;
      if (typeof v.gmPct === "number") ed.gmPct = Math.max(0, Math.min(100, v.gmPct));
      if (typeof v.dark === "boolean") ed.dark = v.dark;
    },
    /** the side panel and tool bar */
    bdModel() {
      const geo = geoOf();
      if (!ed || !geo) return "null";
      const e = ed;
      const map = mapOf(geo, e.draft);
      const own = ownColorsOf(e.draft);
      const colors = stateColors(geo, map, own);
      const list = rows(e, geo, map);
      let unassigned = 0;
      map.stateOf.forEach((s, i) => {
        if (!s) unassigned += geo.counties[i].pop;
      });
      const realIds = new Set(real().map((x) => x.id));
      const out: Record<string, unknown> = {
        note: "", // the bucket always fills (other lines are borders), so nothing to warn of
        mode: e.mode, tool: e.tool, bucketBy: e.bucketBy, bucketCounty: e.bucketCounty, active: e.active,
        activeName: nameOf(e, e.active), activeColor: e.active ? (colors.get(e.active) ?? "#999999") : null,
        canUndo: e.past.length > 0, canRedo: e.future.length > 0,
        dirty: JSON.stringify(e.draft) !== JSON.stringify(getState().settings.borders ?? NO_BORDERS),
        hasBorders: hasBorders(e.draft), canAdd: e.draft.added.length < MAX_ADDED,
        sea: !!e.draft.sea, seaText: t("bd.sea"),
        unassigned, unassignedText: unassigned ? t("bd.people", { n: fmt(unassigned) }) : "", unassignedWarn: unassigned ? t("bd.unassigned", { n: fmt(unassigned) }) : "",
        states: list.map((r) => ({
          id: r.id, name: nameOf(e, r.id), short: shortOf(e, r.id), color: colors.get(r.id) ?? "#999999", added: r.added, dc: r.dc, relabeled: !!e.draft.renamed?.[r.id],
          seats: r.dc ? "" : t("bd.seats", { n: fmt(r.seats) }), people: r.pop ? t("bd.people", { n: fmt(r.pop) }) : t("bd.empty"),
          pieces: r.extra ? t("bd.pieces", { n: fmt(r.pieces) }) : "",
        })),
        deleted: e.draft.removed.filter((id) => realIds.has(id)).map((id) => ({ id, name: nameOf(e, id) })),
        districts: null,
      };
      if (e.mode === "districts") {
        const seats = engineSeats(e.draft);
        const drawable = list.filter((r) => !r.dc && (seats?.[r.id] ?? 0) >= 2);
        if (!drawable.some((r) => r.id === e.dState)) {
          e.dState = drawable[0]?.id ?? "";
          e.dActive = 0;
        }
        const ds = districtState(e);
        const stats = ds.u && ds.assign ? districtStats(ds.u, ds.assign, ds.n) : null;
        const sd = sides();
        const carried = ds.u && ds.assign ? Math.round(expectedSeats(ds.u, ds.assign, ds.n, 1, 0.0001)) : null;
        const worst = stats ? worstDeviation(stats) : 0;
        out.districts = {
          drawable: drawable.map((r) => ({ id: r.id, label: `${nameOf(e, r.id)} · ${t("bd.seats", { n: fmt(seats?.[r.id] ?? 0) })}` })),
          dState: e.dState, n: ds.n, dActive: e.dActive, stale: ds.stale, hasHand: !!e.draft.plans?.[e.dState],
          loading: !!e.dState && !!ds.info && !unitPolys(ds.info, geo),
          worst: stats ? t("bd.worst", { pct: pct(worst * 100, 1) }) : "", worstBad: worst > 0.05,
          gmSide: e.gmSide, gmPct: e.gmPct, left: sd.left, right: sd.right,
          strength: t("bd.autoStrength", { pct: pct(e.gmPct, 0) }), autoNote: t(e.gmPct === 0 ? "bd.autoFair" : "bd.autoNote"),
          carried: carried === null ? "" : t("bd.autoSeats", { a: sd.left, n: fmt(carried), b: sd.right, m: fmt(ds.n - carried) }),
          stats: (stats ?? []).map((st, d) => ({
            d, name: t("bd.district", { n: fmt(d + 1) }), color: districtColor(d, e.dark),
            lean: t("bd.lean2024", { lean: `${st.lean >= 0 ? "D" : "R"}+${fmt(Math.abs(st.lean))}` }),
            people: t("bd.people", { n: fmt(st.pop) }), dev: t("bd.devLine", { pct: `${st.dev >= 0 ? "+" : "−"}${pct(Math.abs(st.dev) * 100, 1)}` }), devBad: Math.abs(st.dev) > 0.05,
            compact: t("bd.compact", { pct: pct(st.compact * 100, 0) }),
            warn: st.pieces > 1 ? t("bd.pieces", { n: fmt(st.pieces) }) : st.pieces === 0 ? t("bd.empty") : "",
          })),
        };
      }
      return JSON.stringify(out);
    },
    /** what the map draws: states mode, a colour per county (and per precinct where a county is split), the
     *  state lines and labels; districts mode, the drawn state's assignment, colours and labels */
    bdMap() {
      const geo = geoOf();
      if (!ed || !geo) return "null";
      const e = ed;
      const map = mapOf(geo, e.draft);
      const topo = geo.topo as { objects: { counties: unknown } };
      const idx = new Map(geo.counties.map((c, i) => [c.fips, i]));
      const owner = (a: { id: string }) => map.stateOf[idx.get(a.id) ?? -1] ?? "";
      // where precincts split a county between states, the state lines come from the precincts
      const homeOf = new Map(real().filter((x) => x.fips).map((x) => [x.fips!, x.id]));
      const sl = map.pmoves.size ? splitStateLines(geo, map, (ci) => homeOf.get(geo.counties[ci]?.state ?? ""), unitsOfHome, getShapePolys) : null;
      const cut = (a: { id: string }) => !!sl?.split.has(idx.get(a.id) ?? -1);
      const lines = (mesh(topo, topo.objects.counties, (a: { id: string }, b: { id: string }) => a !== b && owner(a) !== owner(b) && !cut(a) && !cut(b)) as { coordinates: number[][][] }).coordinates
        .map(flat)
        .concat((sl?.segs ?? []).map(([x1, y1, x2, y2]) => [x1, y1, x2, y2].map((v) => Math.round(v * 100) / 100)));
      if (e.mode === "districts") {
        const ds = districtState(e);
        const acc = Array.from({ length: ds.n }, () => ({ x: 0, y: 0, w: 0 }));
        if (ds.u && ds.assign)
          for (let i = 0; i < ds.u.n; i++) {
            const a = acc[ds.assign[i]];
            if (!a) continue;
            const w = Math.max(1e-6, ds.u.area[i]);
            a.x += ds.u.x[i] * w;
            a.y += ds.u.y[i] * w;
            a.w += w;
          }
        return JSON.stringify({
          mode: "districts", key: map.key, lines, dState: e.dState, dActive: e.dActive,
          unitsKey: unitsCache?.key ?? "", assign: ds.assign ? Array.from(ds.assign) : [],
          colors: Array.from({ length: ds.n }, (_, d) => districtColor(d, e.dark)),
          labels: acc.map((a, d) => ({ text: fmt(d + 1), x: a.x / a.w, y: a.y / a.w })).filter((a) => isFinite(a.x)),
          counties: ds.u ? [...new Set(Array.from(ds.u.county))] : [],
        });
      }
      const own = ownColorsOf(e.draft);
      const colors = stateColors(geo, map, own);
      const fills = map.stateOf.map((s) => (s ? (colors.get(s) ?? "#999999") : ""));
      const split: { home: string; k: number; ci: number; color: string }[] = [];
      for (const [ci, home] of splitCounties(e)) {
        const u = unitsOfHome(home);
        if (!u) continue;
        for (let k = 0; k < u.n; k++) if (u.county[k] === ci) {
          const o = unitOwner(map, home, k, ci);
          split.push({ home, k, ci, color: o ? (colors.get(o) ?? "#999999") : "" });
        }
      }
      const labels: { text: string; x: number; y: number }[] = [];
      for (const [id, list] of map.counties) {
        let x = 0, y = 0, w = 0;
        for (const ci of list) {
          const c = geo.counties[ci];
          x += c.cx * c.area;
          y += c.cy * c.area;
          w += c.area;
        }
        if (w > 0) labels.push({ text: shortOf(e, id), x: x / w, y: y / w });
      }
      return JSON.stringify({ mode: "states", key: map.key, lines, fills, owners: map.stateOf, split, labels, active: e.active, dimOthers: !!e.active && e.tool !== "pick" });
    },
    /** the drawn state's unit shapes (districts mode), once per state and land edit */
    bdUnits() {
      const geo = geoOf();
      if (!ed || !geo || ed.mode !== "districts") return "null";
      const info = dInfoOf(ed);
      if (!info) return "null";
      const polys = unitPolys(info, geo);
      if (!polys) return "null";
      return JSON.stringify({ key: unitsCache?.key ?? "", n: info.units.n, county: Array.from(info.units.county), polys: polys.map((p) => p.map((poly) => poly.map(flat))) });
    },
    /** a real state's precinct shapes (states mode: the precinct brush and split counties) */
    bdPrecincts(home: string) {
      const geo = geoOf();
      const u = unitsOfHome(home);
      if (!geo || !u) return "null";
      const po = u.precinct ? getShapePolys(home) : null;
      const units: { k: number; ci: number; polys: number[][][] }[] = [];
      for (let k = 0; k < u.n; k++) {
        const g = u.geom[k];
        if (po && g >= 0 && po[g]) units.push({ k, ci: u.county[k], polys: po[g].map((poly) => poly.map(flat)) });
      }
      return JSON.stringify({ home, units });
    },
    /** the real state a county belongs to (for its precincts) */
    bdHomeOf(ci: number) {
      const geo = geoOf();
      return (geo && homeOfFips().get(geo.counties[ci]?.state ?? "")) ?? "";
    },
    bdBegin() {
      if (!ed) return;
      const ds = ed.mode === "districts" ? districtState(ed) : null;
      ed.stroke = { base: ed.draft, done: new Set(), work: ds?.assign ? Int32Array.from(ds.assign) : undefined };
    },
    /** paint one county (k = -1) or precinct k of county ci, or (districts mode) unit `unit` */
    bdPaint(ci: number, k: number, unit: number) {
      const geo = geoOf();
      if (!ed || !geo || !ed.stroke) return false;
      const e = ed;
      const d = e.stroke!;
      if (e.mode === "districts") {
        const ds = districtState(e);
        if (unit < 0 || d.done.has(unit) || !d.work || !ds.u) return false;
        d.done.add(unit);
        if (d.work[unit] === e.dActive) return false;
        d.work[unit] = e.dActive;
        e.draft = setHandPlan(e.draft, e.dState, encodeAssign(ds.n, d.work));
        return true;
      }
      if (ci < 0) return false;
      if (e.tool === "precinct") {
        const h = homeOfFips().get(geo.counties[ci].state);
        const u = h ? unitsOfHome(h) : undefined;
        if (k < 0 || !h || !u || d.done.has(100000 * ci + k)) return false;
        d.done.add(100000 * ci + k);
        const m = mapOf(geo, e.draft);
        if (unitOwner(m, h, k, ci) === (e.active || null)) return false;
        e.draft = movePrecincts(e.draft, m, h, u, [k], e.active);
        return true;
      }
      if (d.done.has(ci)) return false;
      d.done.add(ci);
      if (mapOf(geo, e.draft).stateOf[ci] === (e.active || null) && !splitCounties(e).has(ci)) return false;
      e.draft = moveCounties(e.draft, geo, real(), [geo.counties[ci].fips], e.active, unitsOfHome);
      return true;
    },
    bdEnd() {
      if (!ed?.stroke) return;
      const base = ed.stroke.base;
      ed.stroke = null;
      if (JSON.stringify(base) !== JSON.stringify(ed.draft)) {
        ed.past = [...ed.past, base].slice(-100);
        ed.future = [];
      }
    },
    /** a click with the pick, fill or bucket tool */
    bdClick(ci: number, k: number, unit: number, wx = NaN, wy = NaN) {
      const geo = geoOf();
      if (!ed || !geo) return;
      const e = ed;
      if (e.mode === "districts") {
        const ds = districtState(e);
        if (unit < 0 || !ds.assign || !ds.u) return;
        if (e.tool === "pick") {
          e.dActive = ds.assign[unit];
          e.tool = "paint";
        } else if (e.tool === "bucket") {
          // fill inside the lines the chosen district's own precincts draw
          const polys = ds.info ? unitPolys(ds.info, geo) : null;
          if (!polys || ds.assign[unit] === e.dActive) return;
          const at: [number, number] = Number.isFinite(wx) ? [wx, wy] : [ds.u.x[unit], ds.u.y[unit]];
          const area = fillDistrict(ds.u, polys, ds.assign, e.dActive, at, e.bucketCounty ? ds.u.county[unit] : undefined);
          if (!area) return;
          const work = Int32Array.from(ds.assign);
          let changed = false;
          for (const j of area)
            if (work[j] !== e.dActive) {
              work[j] = e.dActive;
              changed = true;
            }
          if (changed) commit(setHandPlan(e.draft, e.dState, encodeAssign(ds.n, work)));
        }
        return;
      }
      if (ci < 0) return;
      const map = mapOf(geo, e.draft);
      const h = homeOfFips().get(geo.counties[ci].state);
      if (e.tool === "pick") {
        const kk = splitCounties(e).has(ci) ? k : -1;
        e.active = (kk >= 0 && h ? unitOwner(map, h, kk, ci) : map.stateOf[ci]) ?? NO_STATE;
        e.tool = "paint";
      } else if (e.tool === "bucket") {
        // fill inside the lines the chosen state's own counties and precincts (and the coast) draw
        const at: [number, number] = Number.isFinite(wx) ? [wx, wy] : [geo.counties[ci].cx, geo.counties[ci].cy];
        const split = splitCounties(e);
        const fine = new Set<number>(split.keys());
        if (e.bucketBy === "precincts" && h) for (const c of geo.byState.get(geo.counties[ci].state) ?? []) fine.add(c);
        if ((map.stateOf[ci] ?? null) === (e.active || null) && !fine.has(ci)) return;
        if (fine.has(ci) && h && k >= 0 && unitOwner(map, h, k, ci) === (e.active || null)) return;
        const homes = new Set<string>([...split.values()]);
        if (e.bucketBy === "precincts" && h) homes.add(h);
        const layers: PrecinctLayer[] = [];
        for (const hh of homes) {
          const u = unitsOfHome(hh);
          if (u) layers.push({ home: hh, u, polys: getShapePolys(hh) });
        }
        const area = fillStates(geo, map, at, e.active || null, fine, layers);
        if (area) {
          let next = area.counties.length ? moveCounties(e.draft, geo, real(), area.counties.map((j) => geo.counties[j].fips), e.active, unitsOfHome) : e.draft;
          for (const [hh, ks] of area.precincts) {
            const u = unitsOfHome(hh);
            if (u) next = movePrecincts(next, mapOf(geo, next), hh, u, ks, e.active);
          }
          commit(next);
        }
      } else if (e.tool === "fill") {
        const from = map.stateOf[ci];
        if (from === (e.active || null)) return;
        const list = (from ? (map.counties.get(from) ?? []) : map.stateOf.map((s, i) => (s ? -1 : i)).filter((i) => i >= 0)).map((i) => geo.counties[i].fips);
        commit(moveCounties(e.draft, geo, real(), list, e.active, unitsOfHome));
      }
    },
    /** side-panel and footer actions */
    bdDo(json: string) {
      const geo = geoOf();
      if (!ed || !geo) return;
      const e = ed;
      const a = JSON.parse(json) as { type: string; id?: string; into?: string; name?: string; short?: string; color?: string };
      const map = mapOf(geo, e.draft);
      switch (a.type) {
        case "undo": {
          const prev = e.past[e.past.length - 1];
          if (!prev) return;
          e.future = [e.draft, ...e.future];
          e.past = e.past.slice(0, -1);
          e.draft = prev;
          return;
        }
        case "redo": {
          const next = e.future[0];
          if (!next) return;
          e.past = [...e.past, e.draft];
          e.future = e.future.slice(1);
          e.draft = next;
          return;
        }
        case "newState": {
          if (e.draft.added.length >= MAX_ADDED) return;
          const n = e.draft.added.length + 1;
          const { borders, id } = addState(e.draft, geo, real(), t("bd.newName", { n }), `N${n}`, []);
          commit(borders);
          e.active = id;
          e.tool = "paint";
          return;
        }
        case "delete":
          commit(deleteState(e.draft, map, geo, real(), a.id ?? "", a.into ?? ""));
          if (e.active === a.id) e.active = a.into ?? "";
          return;
        case "restore":
          return commit(restoreState(e.draft, a.id ?? ""));
        case "rename":
          return commit(renameState(e.draft, a.id ?? "", (a.name ?? "").slice(0, 40), (a.short ?? "").slice(0, 4), e.draft.added.some((x) => x.id === a.id) ? undefined : ownOf(a.id ?? "")));
        case "ownLabel":
          return commit(colorState(renameState(e.draft, a.id ?? "", "", "", ownOf(a.id ?? "")), a.id ?? "", null));
        case "color":
          return commit(colorState(e.draft, a.id ?? "", a.color ?? null));
        case "sea":
          return commit(setSea(e.draft, !e.draft.sea));
        case "fillEmpty":
          return commit(fillUnassigned(e.draft, geo, real(), map));
        case "reset":
          return commit(NO_BORDERS);
        case "auto":
          return commit(setHandPlan(e.draft, e.dState, null));
        case "balance": {
          const ds = districtState(e);
          if (ds.u && ds.assign) commit(setHandPlan(e.draft, e.dState, encodeAssign(ds.n, balanceAssign(ds.u, ds.assign, ds.n))));
          return;
        }
        case "autoDraw": {
          const ds = districtState(e);
          if (!ds.u || ds.n < 2) return;
          const fair = unitDistricts(buildPlan(geo, ds.u, ds.n, 0, 0, `auto|${e.dState}|${ds.n}`), ds.u.n);
          const out = e.gmPct > 0 ? gerrymanderAssign(ds.u, fair, ds.n, e.gmSide, e.gmPct / 100) : fair;
          return commit(setHandPlan(e.draft, e.dState, encodeAssign(ds.n, out)));
        }
        case "apply":
          update({ borders: hasBorders(e.draft) ? e.draft : undefined });
          return;
      }
    },
    /** the tooltip for a county or precinct (states mode) or a unit (districts mode) */
    bdTip(ci: number, k: number, unit: number) {
      const geo = geoOf();
      if (!ed || !geo) return "null";
      const e = ed;
      const c = geo.counties[ci];
      if (e.mode === "districts") {
        const ds = districtState(e);
        if (!ds.u || !ds.assign || unit < 0 || unit >= ds.u.n) return "null";
        const cc = geo.counties[ds.u.county[unit]];
        const src = ds.info?.from?.[unit];
        const names = src && ds.info?.parts ? ds.info.parts[src.part].units.names : ds.u.names;
        const un = src ? src.unit : unit;
        return JSON.stringify({
          title: names?.[un] ? `${featureName(names[un])} · ${featureName(cc?.name ?? "")}` : featureName(cc?.name ?? ""),
          lines: [t("bd.district", { n: fmt(ds.assign[unit] + 1) }), t("bd.people", { n: fmt(ds.u.pop[unit]) })],
        });
      }
      if (!c) return "null";
      const h = homeOfFips().get(c.state);
      const u = h ? unitsOfHome(h) : undefined;
      const map = mapOf(geo, e.draft);
      const owner = k >= 0 && h ? unitOwner(map, h, k, ci) : map.stateOf[ci];
      return JSON.stringify({
        title: k >= 0 && u?.names?.[k] ? `${featureName(u.names[k])} · ${featureName(c.name)}` : featureName(c.name),
        lines: [nameOf(e, owner ?? NO_STATE), t("bd.people", { n: fmt(k >= 0 && u ? u.pop[k] : c.pop) })],
      });
    },
    /** "County, ST" for every county, for Find */
    bdCountyNames() {
      const geo = geoOf();
      if (!geo) return "[]";
      const hf = homeOfFips();
      return JSON.stringify(geo.counties.map((c) => `${featureName(c.name)}, ${hf.get(c.state) ?? c.state}`));
    },
  };
  return api;
}
