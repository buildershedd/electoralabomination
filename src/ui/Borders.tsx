// The borders editor. States mode: move counties or single precincts between states, make new
// states, delete or merge old ones. Districts mode: draw a state's districts by hand, precinct by
// precinct, with live population, contiguity, compactness and 2024 lean per district.
// It edits a draft of `settings.borders` and applies it in one go; the engine (engine/borders.ts)
// rebuilds edited states from their land and counts their precincts as usual.
import WorldCanvas from "./WorldCanvas.tsx";
import { isoOf } from "../data/regions.ts";
import { useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as RPointerEvent, type MouseEvent as RMouseEvent } from "react";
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
  moveExpanded,
  moveExpandedPrecinct,
  movePrecincts,
  NO_BORDERS,
  renameState,
  setSea,
  restoreState,
  setHandPlan,
  statePieces,
  unitOwner,
  expandedOwner,
  MAX_ADDED,
  type BorderMap,
  type Borders,
} from "../engine/borders.ts";
import { balanceAssign, districtStats, expectedSeats, fillUnassigned, gerrymanderAssign, worstDeviation } from "../engine/handplan.ts";
import { fillDistrict, fillStates, type PrecinctLayer } from "../engine/fill.ts";
import { countryOfPlace, placesOfCountry } from "../data/countries.ts";
import { huntingtonHill } from "../engine/apportion.ts";
import { bboxOf, type GeoData, type Units } from "../engine/geo.ts";
import { buildPlan, unitDistricts } from "../engine/redistrict.ts";
import type { Settings } from "../engine/types.ts";
import { withTickets } from "../engine/tickets.ts";
import { splitStateLines } from "../engine/splitlines.ts";
import { getState, useApp, update } from "../state/store.ts";
import { useGeo, geo as geoRef, getPlan, getShapePolys, getShapes, getAdmin, ensurePlace, provider } from "../state/geostore.ts";
import { RunCtx, sim } from "./context.ts";
import { countyPaths, editedStateLines } from "./mapdraw.ts";
import { editedShapes } from "./editedShapes.ts";
import { akMove, EXP, EXP_WORLD, hiMove, movePath, moveRect, SPECKS, usWorld } from "./GeoMap.tsx";
import { fmt, localParty, pct, placeNameOwn, t } from "../i18n/core.ts";
import { featureName } from "../i18n/gazetteer.ts";
import { uiSound } from "./uiSound.ts";
import { useTheme } from "../state/prefs.ts";
import { rgbOf, type Theme } from "../theme/themes.ts";
import { Tip } from "./Tip.tsx";
import { Ico } from "./Ico.tsx";

// ── open / close ────────────────────────────────────────────────────────────────
let open = false;
const subs = new Set<() => void>();
const setOpen = (v: boolean) => {
  open = v;
  subs.forEach((f) => f());
};
const useOpen = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => open,
    () => open,
  );
export const openBorders = () => setOpen(true);

export function BordersButton() {
  const g = useGeo();
  return (
    <button type="button" className="ib-btn" disabled={g.status !== "ready"} onClick={() => setOpen(true)}>
      <Ico n="borders" />{t("bd.button")}
    </button>
  );
}

export function BordersLayer() {
  const o = useOpen();
  const g = useGeo();
  return o && g.status === "ready" && geoRef ? <BordersEditor geo={geoRef} /> : null;
}

// ── colours ─────────────────────────────────────────────────────────────────────
const PALETTE = ["#e3a33b", "#5b8fd1", "#76b255", "#d4655b", "#9c74c9", "#4fb3a9", "#d98bb5", "#a8a04a", "#7f8fa6", "#c98552"];
const NO_STATE = "";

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

/** District colours: spread round the colour wheel (deeper on a dark page, so labels and lines read). */
const districtColor = (d: number, dark = false) => `hsl(${(d * 137.508) % 360} ${dark ? "46% 48%" : "58% 64%"})`;

/** The map's colours from the theme: a state colour toned for a dark page, the land with no state,
 *  the lines between counties, and the label ink and halo. */
interface EdInk {
  dark: boolean;
  paint: (c: string) => string;
  noneBg: string;
  noneStripe: string;
  other: string;
  seam: string;
  fine: string;
  label: string;
  halo: string;
}
function edInk(th: Theme): EdInk {
  const bg = rgbOf(th.c.bg);
  const mix = (c: string, f: number) => {
    if (!/^#|^rgb/.test(c)) return c;
    const a = rgbOf(c);
    return `rgb(${a.map((v, i) => Math.round(v * (1 - f) + bg[i] * f)).join(",")})`;
  };
  const gap = rgbOf(th.map.gap);
  const rgba = (a: number) => `rgba(${gap.join(",")},${a})`;
  return {
    dark: th.dark,
    paint: th.dark ? (c) => mix(c, 0.22) : (c) => c,
    noneBg: th.c.tile,
    noneStripe: th.c.tie,
    other: th.map.fadedTile,
    seam: rgba(th.dark ? 0.7 : 0.6),
    fine: rgba(th.dark ? 0.5 : 0.45),
    label: th.c.ink,
    halo: th.map.halo,
  };
}

type Mode = "states" | "districts";
type Tool = "paint" | "precinct" | "fill" | "country" | "bucket" | "pick" | "pan";
interface View {
  k: number;
  x: number;
  y: number;
}

/** the real states' voting units (loaded by the app), and which belong to each county */
const unitsOfHome = (id: string): Units | undefined => sim.plans?.get(id, 1, false, null)?.units;
const byCountyCache = new WeakMap<Units, Map<number, number[]>>();
function unitsByCounty(u: Units): Map<number, number[]> {
  let m = byCountyCache.get(u);
  if (!m) {
    m = new Map();
    for (let k = 0; k < u.n; k++) (m.get(u.county[k]) ?? m.set(u.county[k], []).get(u.county[k])!).push(k);
    byCountyCache.set(u, m);
  }
  return m;
}
const bboxCache = new WeakMap<object, [number, number, number, number][]>();

function BordersEditor({ geo }: { geo: GeoData }) {
  const settings = useApp((s) => s.settings);
  const g = useGeo();
  const [draft, setDraft] = useState<Borders>(() => settings.borders ?? NO_BORDERS);
  const [past, setPast] = useState<Borders[]>([]);
  const [future, setFuture] = useState<Borders[]>([]);
  const [mode, setMode] = useState<Mode>("states");
  const [tool, setTool] = useState<Tool>("paint");
  // the editor's states are drawn on the globe or the flat map (whole places and countries)
  const [edView, setEdView] = useState<"flat" | "globe">("globe");
  const globe = true;
  // the paint bucket: by counties or precincts (States), the whole piece or within one county (Districts)
  const [bucketBy, setBucketBy] = useState<"counties" | "precincts">("counties");
  const [bucketCounty, setBucketCounty] = useState(false);
  // the last fill found no closed-in area (the lines have a gap)
  const [active, setActive] = useState<string>("");
  const [hover, setHover] = useState<{ ci: number; unit: number; x: number; y: number; xp?: { place: string; region: number; name: string; path: Path2D; pi?: number } } | null>(null);
  const [view, setView] = useState<View>({ k: 1, x: 0, y: 0 });
  const [merging, setMerging] = useState<string | null>(null);
  const [mergeTo, setMergeTo] = useState<string>("");
  const [flash, setFlash] = useState<number | null>(null);
  const [dState, setDState] = useState<string>("");
  const [dActive, setDActive] = useState(0);
  const [busy, setBusy] = useState(false);
  // auto-drawing: which side the lines favour, and how hard (0 = fair)
  const [gmSide, setGmSide] = useState<1 | -1>(1);
  const [gmPct, setGmPct] = useState(0);
  const { run } = useContext(RunCtx);
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 500 });

  const real = useMemo(() => sim.entities.filter((e) => e.kind === "state" || e.kind === "district"), []);
  const realIds = useMemo(() => new Set(real.map((e) => e.id)), [real]);
  const homeOfFips = useMemo(() => new Map(real.filter((e) => e.fips).map((e) => [e.fips!, e.id])), [real]);
  const map = useMemo(() => borderMap(geo, real, draft), [geo, real, draft]);
  const ownColors = useMemo(
    () => new Map([...draft.added.filter((a) => a.color).map((a) => [a.id, a.color!] as const), ...Object.entries(draft.renamed ?? {}).filter(([, l]) => l.color).map(([id, l]) => [id, l.color!] as const)]),
    [draft.added, draft.renamed],
  );
  const colors = useMemo(() => {
    const c = stateColors(geo, map, ownColors);
    if (settings.expanded) {
      for (const e of sim.entities) if (e.kind === "expanded" && !c.has(e.id)) {
        let h = 0;
        for (let k = 0; k < e.id.length; k++) h = (h * 31 + e.id.charCodeAt(k)) >>> 0;
        c.set(e.id, PALETTE[h % PALETTE.length]);
      }
    }
    return c;
  }, [geo, map, ownColors, settings.expanded]);
  const th = useTheme();
  const ink2 = useMemo(() => edInk(th), [th]);
  const pieces = useMemo(() => statePieces(geo, map), [geo, map]);
  // islands make some real states several pieces already; only warn about pieces the edit made
  const realPieces = useMemo(() => statePieces(geo, borderMap(geo, real, NO_BORDERS)), [geo, real]);
  const paths = useMemo(() => countyPaths(geo), [geo]);
  const world = useMemo(() => (settings.expanded && mode === "states" ? EXP_WORLD : usWorld(geo)), [geo, settings.expanded, mode]);
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(settings.borders ?? NO_BORDERS), [draft, settings.borders]);
  // the globe's colours, kept from one render to the next: a new function redraws the whole map, and
  // the editor renders again on every tool, mode and hover change
  const holderFill = useCallback((h: string) => colors.get(h) ?? null, [colors]);
  const placeFill = useCallback(
    (id: string) => {
      // each place in the colour of the state that holds it now (the draft, not the last run)
      const e = sim.entities.find((q) => q.id === id);
      if (e?.kind === "state" && e.fips) {
        const ci = geo.byState.get(e.fips)?.[0];
        const own = ci === undefined ? null : map.stateOf[ci];
        return own ? (colors.get(own) ?? null) : null;
      }
      const own = expandedOwner(draft, id, "*");
      return own ? (colors.get(own) ?? null) : null;
    },
    [geo, map, draft, colors],
  );
  /** the land part of the draft (what moves precincts between states) */
  const landKey = JSON.stringify({ m: draft.moves, a: draft.added.map((a) => a.id), r: draft.removed, p: draft.pmoves, x: draft.xmoves });
  const draftSettings: Settings = useMemo(() => withTickets({ ...settings, borders: hasBorders(draft) ? draft : undefined }), [settings, draft]);

  // leave the engine on the applied settings when the editor closes
  useEffect(
    () => () => {
      sim.borderMapFor(withTickets(getState().settings));
    },
    [],
  );
  // expanded land is paintable once its admin counties and voting units are in
  useEffect(() => {
    if (!settings.expanded) return;
    for (const e of sim.entities) if (e.kind === "expanded") {
      getAdmin(e.id);
      ensurePlace(e.id);
    }
  }, [settings.expanded]);

  const nameOf = (id: string) => {
    if (id === NO_STATE) return t("bd.noState");
    const a = draft.added.find((x) => x.id === id);
    if (a) return a.name;
    const e = sim.entities.find((x) => x.id === id);
    const own = draft.renamed?.[id]?.name;
    return own ?? (e ? placeNameOwn(e.id, e.name) : id);
  };
  const shortOf = (id: string) => draft.added.find((x) => x.id === id)?.short ?? draft.renamed?.[id]?.short ?? id;
  /** a real state's own name and abbreviation (what an emptied field goes back to) */
  const ownOf = (id: string) => {
    const e = sim.entities.find((x) => x.id === id);
    return { name: e ? placeNameOwn(e.id, e.name) : id, short: id };
  };

  // ── states on the edited map, with people and seats ──
  const rows = useMemo(() => {
    const ents = editedEntities(sim.entities, geo, map, draft, unitsOfHome, (id, whole) => provider.xland?.(id, whole));
    const voting = ents.filter((e) => e.kind === "state" || (settings.expanded && e.kind === "expanded"));
    let seats: Record<string, number> = {};
    try {
      seats = huntingtonHill(Object.fromEntries(voting.map((e) => [e.id, e.pop])), Math.max(voting.length, Math.round(settings.houseSize)));
    } catch {
      seats = {};
    }
    const listed = ents.filter((e) => e.kind === "state" || e.kind === "district" || (settings.expanded && e.kind === "expanded"));
    const ids = new Set(listed.map((e) => e.id));
    for (const a of draft.added) if (!ids.has(a.id)) listed.push({ id: a.id, name: a.name, pop: 0, kind: "state" } as unknown as (typeof listed)[number]);
    return listed
      .map((e) => ({ id: e.id, pop: e.pop, seats: seats[e.id] ?? 0, dc: e.kind === "district", added: draft.added.some((a) => a.id === e.id), expanded: e.kind === "expanded", extra: (pieces.get(e.id) ?? 0) > Math.max(1, realPieces.get(e.id) ?? 1) }))
      .sort((a, b) => Number(b.added) - Number(a.added) || Number(a.expanded) - Number(b.expanded) || nameOf(a.id).localeCompare(nameOf(b.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo, map, draft, pieces, realPieces, settings.expanded, settings.houseSize, g.version]);
  const unassigned = useMemo(() => {
    let p = 0;
    map.stateOf.forEach((s, i) => {
      if (!s) p += geo.counties[i].pop;
    });
    if (settings.expanded) {
      // the places with some of their admin counties moved (only those need their admin files)
      const keys = Object.keys(draft.xmoves ?? {});
      const partly = new Set(keys.filter((k) => !k.endsWith(":*")).map((k) => k.slice(0, k.indexOf(":"))));
      for (const e of sim.entities) {
        if (e.kind !== "expanded") continue;
        const land = partly.has(e.id) ? provider.xland?.(e.id) : undefined;
        if (land && land.n) {
          const sum = land.pop.reduce((a, b) => a + b, 0) || 1;
          const scale = e.pop / sum;
          const mine = keys.filter((k) => k.startsWith(`${e.id}:`));
          for (let i = 0; i < land.n; i++) {
            const split = land.prec && mine.some((k) => k.startsWith(`${e.id}:${i}.`));
            if (split && land.prec) {
              const bits = land.prec.map((pr, j) => ({ pr, j })).filter((x) => x.pr.county === i);
              const psum = bits.reduce((a, x) => a + Math.max(0, x.pr.pop), 0);
              for (const x of bits) {
                const f = psum > 0 ? Math.max(0, x.pr.pop) / psum : 1 / bits.length;
                if (!expandedOwner(draft, e.id, i, x.j)) p += land.pop[i] * f * scale;
              }
            } else if (!expandedOwner(draft, e.id, i)) p += land.pop[i] * scale;
          }
        } else if (!expandedOwner(draft, e.id, "*")) p += e.pop;
      }
    }
    return p;
  }, [geo, map, settings.expanded, draft, g.version]);
  const deletedReal = draft.removed.filter((id) => realIds.has(id) || (settings.expanded && sim.entities.some((e) => e.id === id && e.kind === "expanded")));

  // ── history ──
  const commit = (next: Borders) => {
    if (JSON.stringify(next) === JSON.stringify(draft)) return;
    setPast((p) => [...p, draft].slice(-100));
    setFuture([]);
    setDraft(next);
  };
  const undo = () => {
    const prev = past[past.length - 1];
    if (!prev) return;
    setFuture((f) => [draft, ...f]);
    setPast((p) => p.slice(0, -1));
    setDraft(prev);
  };
  const redo = () => {
    const next = future[0];
    if (!next) return;
    setPast((p) => [...p, draft]);
    setFuture((f) => f.slice(1));
    setDraft(next);
  };

  // ── state actions ──
  const newState = () => {
    if (draft.added.length >= MAX_ADDED) return;
    const n = draft.added.length + 1;
    const { borders, id } = addState(draft, geo, real, t("bd.newName", { n }), `N${n}`, []);
    commit(borders);
    setActive(id);
    setTool("paint");
    uiSound("click");
  };
  const remove = (id: string, into: string) => {
    commit(deleteState(draft, map, geo, real, id, into));
    if (active === id) setActive(into);
    setMerging(null);
    uiSound("click");
  };
  const apply = () => {
    update({ borders: hasBorders(draft) ? draft : undefined });
    uiSound("click");
    setOpen(false);
  };
  const close = () => setOpen(false);

  // ── districts mode: the state being drawn, its seats, units and shapes ──
  const engineSeats = useMemo(() => {
    if (mode !== "districts") return null;
    try {
      return sim.apportion(draftSettings);
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, landKey, settings.houseSize, settings.expanded]);
  const drawable = useMemo(() => rows.filter((r) => !r.dc && (engineSeats?.[r.id] ?? 0) >= 2), [rows, engineSeats]);
  useEffect(() => {
    if (mode === "districts" && !drawable.some((r) => r.id === dState)) setDState(drawable[0]?.id ?? "");
  }, [mode, drawable, dState]);
  const dN = dState ? (engineSeats?.[dState] ?? 0) : 0;
  const dInfo = useMemo(() => (mode === "districts" && dState ? sim.unitsFor(dState, draftSettings) : null), [mode, dState, landKey, g.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const dUnits = dInfo?.units ?? null;
  const dShapes = useMemo(() => {
    if (!dInfo) return null;
    if (dInfo.from) return editedShapes(geo, dInfo);
    const u = dInfo.units;
    if (!u.precinct) return { shapes: Array.from(u.county, (ci) => paths[ci]), polys: Array.from(u.county, (ci) => geo.counties[ci]?.polys ?? []) };
    const sh = getShapes(dState);
    const po = getShapePolys(dState);
    if (!sh || !po) return null;
    return {
      shapes: Array.from({ length: u.n }, (_, i) => (u.geom[i] >= 0 ? sh[u.geom[i]] : paths[u.county[i]])),
      polys: Array.from({ length: u.n }, (_, i) => (u.geom[i] >= 0 ? po[u.geom[i]] : (geo.counties[u.county[i]]?.polys ?? []))),
    };
  }, [dInfo, dState, geo, paths, g.version]);
  const dBoxes = useMemo(() => {
    if (!dShapes) return null;
    const hit = bboxCache.get(dShapes.polys);
    if (hit) return hit;
    const b = dShapes.polys.map((p) => (p.length ? bboxOf(p) : ([0, 0, -1, -1] as [number, number, number, number])));
    bboxCache.set(dShapes.polys, b);
    return b;
  }, [dShapes]);
  /** the automatic map for this state, as each unit's district (the starting point for drawing) */
  const dBase = useMemo(() => {
    if (!dUnits || dN < 2) return null;
    try {
      const plain = draftSettings.borders?.plans?.[dState] ? { ...draftSettings, borders: setHandPlan(draftSettings.borders, dState, null) } : draftSettings;
      const r = sim.run(plain, { count: false });
      const e = r.entities.find((x) => x.id === dState);
      const plan = e?.planKey ? (getPlan(e.planKey) ?? sim.planByKey(e.planKey)?.plan) : undefined;
      if (plan && plan.n === dN) {
        const ud = unitDistricts(plan, dUnits.n);
        if (ud.every((d) => d >= 0)) return ud;
      }
    } catch {
      /* fall through: draw one here */
    }
    return unitDistricts(buildPlan(geo, dUnits, dN, 0, 0, `ed|${dState}|${dN}`, 1), dUnits.n);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dUnits, dN, dState]);
  const handStale = !!dUnits && !!draft.plans?.[dState] && !decodeAssign(draft.plans[dState], dUnits.n, dN);
  const assign = useMemo(() => (dUnits ? (decodeAssign(draft.plans?.[dState], dUnits.n, dN) ?? dBase) : null), [dUnits, draft.plans, dState, dN, dBase]);
  const dStats = useMemo(() => (dUnits && assign ? districtStats(dUnits, assign, dN) : null), [dUnits, assign, dN]);
  // the two biggest parties, left-hand one first: the 2024 vote the lines are drawn from is D vs R
  const sides = useMemo(() => {
    const top = run.parties
      .map((p, j) => ({ p, v: run.votes[j] ?? 0 }))
      .sort((a, b) => b.v - a.v)
      .slice(0, 2)
      .sort((a, b) => a.p.pos[0] - b.p.pos[0]);
    return { left: top[0]?.p, right: top[1]?.p ?? top[0]?.p };
  }, [run]);
  const sideName = (sign: 1 | -1) => {
    const p = sign > 0 ? sides.left : sides.right;
    return p ? localParty(p).name : sign > 0 ? "D" : "R";
  };
  /** A fresh map for the state being drawn: fair at 0, gerrymandered for one side above it. */
  const autoDraw = () => {
    if (!dUnits || dN < 2) return;
    setBusy(true);
    setTimeout(() => {
      const fair = unitDistricts(buildPlan(geo, dUnits, dN, 0, 0, `auto|${dState}|${dN}`), dUnits.n);
      const out = gmPct > 0 ? gerrymanderAssign(dUnits, fair, dN, gmSide, gmPct / 100) : fair;
      commit(setHandPlan(draft, dState, encodeAssign(dN, out)));
      setBusy(false);
      uiSound("click");
    }, 10);
  };
  /** districts each side would carry on 2024's votes, on the map as it stands */
  const carried = useMemo(() => (dUnits && assign ? Math.round(expectedSeats(dUnits, assign, dN, 1, 0.0001)) : null), [dUnits, assign, dN]);
  const balance = () => {
    if (!dUnits || !assign) return;
    setBusy(true);
    setTimeout(() => {
      commit(setHandPlan(draft, dState, encodeAssign(dN, balanceAssign(dUnits, assign, dN))));
      setBusy(false);
      uiSound("click");
    }, 10);
  };

  // ── keyboard ──
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest?.("input, select, textarea");
      if (e.key === "Escape" && !dirty) close();
      if (typing) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const pick = ({ b: "paint", p: "precinct", f: "fill", c: "country", g: "bucket", i: "pick", h: "pan" } as Record<string, Tool>)[e.key.toLowerCase()];
        if (pick && (mode === "states" || pick === "paint" || pick === "pan" || pick === "pick" || pick === "bucket")) setTool(pick);
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  // ── canvas size and the world ↔ screen transform ──
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: Math.max(200, el.clientWidth), h: Math.max(200, el.clientHeight) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const fit = useMemo(() => {
    const ww = world[2] - world[0];
    const wh = world[3] - world[1];
    const s = Math.min(size.w / ww, size.h / wh);
    return { s, ox: (size.w - ww * s) / 2 - world[0] * s, oy: (size.h - wh * s) / 2 - world[1] * s };
  }, [world, size]);
  const scale = fit.s * view.k;
  const toWorld = (sx: number, sy: number) => [(sx - fit.ox * view.k - view.x) / scale, (sy - fit.oy * view.k - view.y) / scale];
  const focusBox = (b: [number, number, number, number], fill = 0.25) => {
    const k = Math.min(40, Math.max(1, fill * Math.min((world[2] - world[0]) / Math.max(1, b[2] - b[0]), (world[3] - world[1]) / Math.max(1, b[3] - b[1]))));
    const cx = (b[0] + b[2]) / 2;
    const cy = (b[1] + b[3]) / 2;
    setView({ k, x: size.w / 2 - (cx * fit.s + fit.ox) * k, y: size.h / 2 - (cy * fit.s + fit.oy) * k });
  };
  // districts mode: fit the state being drawn when it changes
  useEffect(() => {
    if (mode !== "districts" || !dUnits) return;
    let r = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < dUnits.n; i++) {
      const b = geo.counties[dUnits.county[i]]?.bbox;
      if (b) r = [Math.min(r[0], b[0]), Math.min(r[1], b[1]), Math.max(r[2], b[2]), Math.max(r[3], b[3])];
    }
    if (r[0] < Infinity) focusBox(r as [number, number, number, number], 0.85);
    setDActive(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, dState, dUnits === null, size.w, size.h]);

  // ── precincts in states mode: counties split between states, and which to outline ──
  const splitCounties = useMemo(() => {
    const out = new Map<number, string>(); // county → its home state
    for (const key of Object.keys(draft.pmoves ?? {})) {
      const [h, ks] = key.split(":");
      const u = unitsOfHome(h);
      if (u) out.set(u.county[Number(ks)], h);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.pmoves, g.version]);
  const viewBox = useMemo(() => {
    const [x0, y0] = toWorld(0, 0);
    const [x1, y1] = toWorld(size.w, size.h);
    return [x0, y0, x1, y1];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, fit, size]);
  const showPrecincts = mode === "states" && (tool === "precinct" || (tool === "bucket" && bucketBy === "precincts")) && view.k >= 3;
  /** counties in view whose precincts are outlined (while the precinct brush is out and zoomed in) */
  const outlined = useMemo(() => {
    if (!showPrecincts) return [] as number[];
    const out: number[] = [];
    geo.counties.forEach((c, i) => {
      const b = c.bbox;
      if (b[2] >= viewBox[0] && b[0] <= viewBox[2] && b[3] >= viewBox[1] && b[1] <= viewBox[3]) out.push(i);
    });
    return out.length > 500 ? [] : out;
  }, [showPrecincts, viewBox, geo]);
  // ask for the precinct shapes those counties need (they arrive in the background)
  useEffect(() => {
    const homes = new Set<string>();
    for (const ci of outlined) homes.add(homeOfFips.get(geo.counties[ci].state) ?? "");
    for (const h of splitCounties.values()) homes.add(h);
    homes.delete("");
    for (const h of homes) getShapes(h);
  }, [outlined, splitCounties, homeOfFips, geo]);

  // ── draw ──
  const labels = useMemo(() => {
    const ak = settings.expanded ? akMove(geo) : null;
    const hi = settings.expanded ? hiMove(geo) : null;
    const at = (fips: string, x: number, y: number): [number, number] => {
      const m = fips === "02" ? ak : fips === "15" ? hi : null;
      return m ? [x * m.k + m.tx, y * m.k + m.ty] : [x, y];
    };
    const out: { id: string; x: number; y: number }[] = [];
    for (const [id, list] of map.counties) {
      let x = 0, y = 0, w = 0;
      for (const ci of list) {
        const c = geo.counties[ci];
        const [cx, cy] = at(c.state, c.cx, c.cy);
        x += cx * c.area;
        y += cy * c.area;
        w += c.area;
      }
      if (w > 0) out.push({ id, x: x / w, y: y / w });
    }
    if (settings.expanded && mode === "states") {
      for (const p of EXP) {
        const ad = getAdmin(p.id);
        let owner = expandedOwner(draft, p.id, "*");
        let uniform = true;
        if (ad?.counties.length && Object.keys(draft.xmoves ?? {}).some((k) => k.startsWith(`${p.id}:`) && !k.endsWith(":*"))) {
          owner = expandedOwner(draft, p.id, 0);
          for (let i = 1; i < ad.counties.length; i++) if (expandedOwner(draft, p.id, i) !== owner) uniform = false;
          if (Object.keys(draft.xmoves ?? {}).some((k) => k.startsWith(`${p.id}:`) && k.includes("."))) uniform = false;
        }
        if (!uniform || !owner) continue;
        out.push({ id: owner, x: (p.bbox[0] + p.bbox[2]) / 2, y: (p.bbox[1] + p.bbox[3]) / 2 });
      }
    }
    return out;
  }, [geo, map, settings.expanded, mode, draft, g.version]);
  const dLabels = useMemo(() => {
    if (!dUnits || !assign) return [];
    const acc = Array.from({ length: dN }, () => ({ x: 0, y: 0, w: 0 }));
    for (let i = 0; i < dUnits.n; i++) {
      const a = acc[assign[i]];
      if (!a) continue;
      const w = Math.max(1e-6, dUnits.area[i]);
      a.x += dUnits.x[i] * w;
      a.y += dUnits.y[i] * w;
      a.w += w;
    }
    return acc.map((a, d) => ({ d, x: a.x / a.w, y: a.y / a.w })).filter((a) => isFinite(a.x));
  }, [dUnits, assign, dN]);
  const dCounties = useMemo(() => (dUnits ? new Set(Array.from(dUnits.county)) : null), [dUnits]);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(size.w * dpr);
    cv.height = Math.round(size.h * dpr);
    const ctx = cv.getContext("2d")!;
    const css = getComputedStyle(cv);
    const ink = css.getPropertyValue("--ink").trim() || "#111";
    const bg = css.getPropertyValue("--bg").trim() || "#fff";
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (fit.ox * view.k + view.x), dpr * (fit.oy * view.k + view.y));
    ctx.lineJoin = "round";
    const hatch = ctx.createPattern(hatchTile(ink2.noneBg, ink2.noneStripe), "repeat");
    hatch?.setTransform?.(new DOMMatrix().scale(1 / scale));
    const fillOf = (owner: string | null) => (owner ? ink2.paint(colors.get(owner) ?? "#999") : (hatch ?? ink2.noneBg));

    if (mode === "districts") {
      // other land greyed out; the drawn state's units in their districts
      ctx.fillStyle = ink2.other;
      geo.counties.forEach((_, ci) => {
        if (!dCounties?.has(ci) || !dShapes) ctx.fill(paths[ci]);
      });
      if (dUnits && dShapes && assign) {
        for (let i = 0; i < dUnits.n; i++) {
          const d = assign[i];
          ctx.fillStyle = districtColor(d, ink2.dark);
          ctx.globalAlpha = d === dActive ? 1 : 0.62;
          ctx.fill(dShapes.shapes[i]);
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = ink2.seam;
        ctx.lineWidth = 0.5 / scale;
        for (let i = 0; i < dUnits.n; i++) ctx.stroke(dShapes.shapes[i]);
        if (hover && hover.unit >= 0 && hover.unit < dUnits.n) {
          ctx.strokeStyle = ink;
          ctx.lineWidth = 2 / scale;
          ctx.stroke(dShapes.shapes[hover.unit]);
        }
        ctx.font = `700 ${13 / scale}px ${getComputedStyle(document.body).fontFamily}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (const l of dLabels) {
          ctx.lineWidth = 3 / scale;
          ctx.strokeStyle = ink2.halo;
          ctx.strokeText(fmt(l.d + 1), l.x, l.y);
          ctx.fillStyle = ink2.label;
          ctx.fillText(fmt(l.d + 1), l.x, l.y);
        }
      }
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.2 / scale;
      ctx.stroke(stateLines(geo, map));
      return;
    }

    // whole counties first, then the counties split between states precinct by precinct on top, so a
    // whole county's slightly different outline never spills over a line drawn with precincts.
    // Expanded mode moves Alaska and Hawaii into their boxes, then draws the other countries on top.
    const expOn = settings.expanded;
    const ak = expOn ? akMove(geo) : null;
    const hi = expOn ? hiMove(geo) : null;
    const moved = (fips: string | undefined, path: Path2D) => {
      const m = fips === "02" ? ak : fips === "15" ? hi : null;
      return m ? movePath(path, m) : path;
    };
    const countyPath = (ci: number) => moved(geo.counties[ci].state, paths[ci]);
    const byPrecinct = new Set<number>();
    geo.counties.forEach((_, ci) => {
      const home = splitCounties.get(ci);
      if (home && unitsOfHome(home) && getShapes(home)) {
        byPrecinct.add(ci);
        return;
      }
      const owner = map.stateOf[ci];
      ctx.fillStyle = fillOf(owner);
      ctx.globalAlpha = owner && active && owner !== active && tool !== "pick" ? 0.72 : 1;
      ctx.fill(countyPath(ci));
    });
    ctx.globalAlpha = 1;
    ctx.strokeStyle = ink2.seam;
    ctx.lineWidth = 0.6 / scale;
    geo.counties.forEach((_, ci) => byPrecinct.has(ci) || ctx.stroke(countyPath(ci)));
    ctx.lineJoin = "round";
    for (const ci of byPrecinct) {
      const home = splitCounties.get(ci)!;
      const u = unitsOfHome(home)!;
      const sh = getShapes(home)!;
      const fips = geo.counties[ci].state;
      for (const k of unitsByCounty(u).get(ci) ?? []) {
        const owner = unitOwner(map, home, k, ci);
        const path = moved(fips, u.geom[k] >= 0 ? sh[u.geom[k]] : paths[ci]);
        const faint = !!(owner && active && owner !== active && tool !== "pick");
        ctx.fillStyle = fillOf(owner);
        ctx.globalAlpha = faint ? 0.72 : 1;
        ctx.fill(path);
        // a stroke in its own colour closes the hairline gaps between precincts (not on faded ones,
        // where the overlap would show)
        if (!faint) {
          ctx.strokeStyle = ctx.fillStyle;
          ctx.lineWidth = 1.2 / scale;
          ctx.stroke(path);
        }
      }
    }
    ctx.globalAlpha = 1;
    // precinct lines in view while the precinct brush is out
    if (outlined.length && !expOn) {
      ctx.strokeStyle = ink2.fine;
      ctx.lineWidth = 0.35 / scale;
      for (const ci of outlined) {
        const h = homeOfFips.get(geo.counties[ci].state);
        const u = h ? unitsOfHome(h) : undefined;
        const sh = h ? getShapes(h) : null;
        if (!u || !sh) continue;
        for (const k of unitsByCounty(u).get(ci) ?? []) if (u.geom[k] >= 0) ctx.stroke(sh[u.geom[k]]);
      }
    }
    if (expOn) {
      const fineLines = (tool === "precinct" || (tool === "bucket" && bucketBy === "precincts")) && view.k >= 3;
      let lined = 0;
      for (const p of EXP) {
        const ad = getAdmin(p.id);
        const paint = (path: Path2D, owner: string, speck: boolean) => {
          ctx.fillStyle = fillOf(owner || null);
          ctx.globalAlpha = owner && active && owner !== active && tool !== "pick" ? 0.72 : 1;
          ctx.fill(path);
          ctx.globalAlpha = 1;
          ctx.strokeStyle = ink2.seam;
          ctx.lineWidth = (speck ? 2.2 : 0.55) / scale;
          ctx.stroke(path);
        };
        if (ad?.counties.length) {
          ad.counties.forEach((c, i) => paint(c.path, expandedOwner(draft, p.id, i), false));
          const keys = Object.keys(draft.xmoves ?? {});
          if (keys.some((k) => k.startsWith(`${p.id}:`) && k.includes("."))) {
            ad.precincts.forEach((pr, pi) => {
              const owner = expandedOwner(draft, p.id, pr.county, pi);
              if (owner === expandedOwner(draft, p.id, pr.county)) return;
              paint(pr.path, owner, false);
            });
          }
          if (fineLines) {
            ctx.strokeStyle = ink2.fine;
            ctx.lineWidth = 0.35 / scale;
            for (const pr of ad.precincts) {
              if (lined >= 6000) break;
              const b = pr.bbox;
              if (b[2] < viewBox[0] || b[0] > viewBox[2] || b[3] < viewBox[1] || b[1] > viewBox[3]) continue;
              ctx.stroke(pr.path);
              lined++;
            }
          }
        } else paint(p.path, expandedOwner(draft, p.id, "*"), SPECKS.has(p.id));
      }
      ctx.globalAlpha = 1;
    }
    if (!expOn) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6 / scale;
      ctx.stroke(stateLines(geo, map));
    }
    if (hover) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.5 / scale;
      if (hover.xp) ctx.stroke(hover.xp.path);
      else if (hover.ci >= 0) {
        const h = hover.unit >= 0 ? homeOfFips.get(geo.counties[hover.ci].state) : undefined;
        const u = h ? unitsOfHome(h) : undefined;
        const sh = h ? getShapes(h) : null;
        const path = u && sh && u.geom[hover.unit] >= 0 ? sh[u.geom[hover.unit]] : paths[hover.ci];
        ctx.stroke(moved(geo.counties[hover.ci].state, path));
      }
    }
    if (flash !== null && flash >= 0 && flash < paths.length) {
      ctx.strokeStyle = "#ff3b30";
      ctx.lineWidth = 3 / scale;
      ctx.stroke(countyPath(flash));
    }
    ctx.font = `700 ${12 / scale}px ${getComputedStyle(document.body).fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const l of labels) {
      const text = shortOf(l.id);
      ctx.lineWidth = 3 / scale;
      ctx.strokeStyle = ink2.halo;
      ctx.strokeText(text, l.x, l.y);
      ctx.fillStyle = ink2.label;
      ctx.fillText(text, l.x, l.y);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo, map, colors, paths, size, view, fit, scale, hover, flash, active, tool, bucketBy, labels, mode, dShapes, assign, dActive, dLabels, dCounties, splitCounties, outlined, g.version, ink2, settings.expanded, draft]);

  // ── hit testing ──
  const hitCtx = useMemo(() => document.createElement("canvas").getContext("2d")!, []);
  const akM = settings.expanded ? akMove(geo) : null;
  const hiM = settings.expanded ? hiMove(geo) : null;
  const usBox = (ci: number): [number, number, number, number] => {
    const b = geo.counties[ci].bbox;
    const m = geo.counties[ci].state === "02" ? akM : geo.counties[ci].state === "15" ? hiM : null;
    return m ? moveRect(b, m) : b;
  };
  const usPath = (ci: number) => {
    const m = geo.counties[ci].state === "02" ? akM : geo.counties[ci].state === "15" ? hiM : null;
    return m ? movePath(paths[ci], m) : paths[ci];
  };
  const countyAt = (wx: number, wy: number): number | null => {
    for (let ci = 0; ci < geo.counties.length; ci++) {
      const b = usBox(ci);
      if (wx < b[0] || wx > b[2] || wy < b[1] || wy > b[3]) continue;
      if (hitCtx.isPointInPath(usPath(ci), wx, wy)) return ci;
    }
    return null;
  };
  /** an expanded place's admin county under the point, or one precinct when that brush is out and zoomed in */
  const xAt = (wx: number, wy: number): { place: string; region: number; name: string; path: Path2D; pi?: number } | null => {
    if (!settings.expanded || mode !== "states") return null;
    type XHit = { place: string; region: number; name: string; path: Path2D; pi?: number };
    const slot: { best: XHit | null; area: number } = { best: null, area: Infinity };
    const consider = (b: [number, number, number, number], path: Path2D, hit: XHit) => {
      if (wx < b[0] || wx > b[2] || wy < b[1] || wy > b[3]) return;
      const a = Math.max(1, (b[2] - b[0]) * (b[3] - b[1]));
      if (a >= slot.area) return;
      if (!hitCtx.isPointInPath(path, wx, wy)) return;
      slot.area = a;
      slot.best = hit;
    };
    for (const p of EXP) {
      const ad = getAdmin(p.id);
      if (ad?.counties.length) {
        ad.counties.forEach((c, i) => consider(c.bbox, c.path, { place: p.id, region: i, name: c.name, path: c.path }));
      } else {
        const b = SPECKS.has(p.id) ? [p.bbox[0] - 4, p.bbox[1] - 4, p.bbox[2] + 4, p.bbox[3] + 4] as [number, number, number, number] : p.bbox;
        consider(b, p.path, { place: p.id, region: -1, name: p.id, path: p.path });
      }
    }
    const fine = (tool === "precinct" || (tool === "bucket" && bucketBy === "precincts")) && view.k >= 3;
    const county = slot.best;
    if (county && county.region >= 0 && fine) {
      const ad = getAdmin(county.place);
      if (ad) {
        let prec: XHit | null = null;
        let precA = Infinity;
        for (let pi = 0; pi < ad.precincts.length; pi++) {
          const pr = ad.precincts[pi];
          if (pr.county !== county.region) continue;
          const b = pr.bbox;
          if (wx < b[0] || wx > b[2] || wy < b[1] || wy > b[3]) continue;
          const a = Math.max(1, (b[2] - b[0]) * (b[3] - b[1]));
          if (a >= precA) continue;
          if (!hitCtx.isPointInPath(pr.path, wx, wy)) continue;
          precA = a;
          prec = { place: county.place, region: pr.county, name: pr.name, path: pr.path, pi };
        }
        if (prec) return prec;
      }
    }
    return slot.best;
  };
  /** expanded land wins a tie when its piece is the smaller one, so Alaska's box doesn't hide the Yukon */
  const landAt = (wx: number, wy: number): { xp: { place: string; region: number; name: string; path: Path2D; pi?: number } | null; ci: number | null } => {
    const xp = xAt(wx, wy);
    const ci = countyAt(wx, wy);
    if (!xp) return { xp: null, ci };
    if (ci === null) return { xp, ci: null };
    const xb = xp.pi !== undefined
      ? getAdmin(xp.place)?.precincts[xp.pi]?.bbox
      : xp.region < 0 ? EXP.find((p) => p.id === xp.place)?.bbox : getAdmin(xp.place)?.counties[xp.region]?.bbox;
    const ub = usBox(ci);
    const xa = xb ? Math.abs((xb[2] - xb[0]) * (xb[3] - xb[1])) : Infinity;
    const ua = Math.abs((ub[2] - ub[0]) * (ub[3] - ub[1]));
    return xa <= ua ? { xp, ci: null } : { xp: null, ci };
  };
  /** a real state's precinct under the point, in a county (its home state's unit index; -1 = none or not loaded) */
  const precinctAt = (ci: number, wx: number, wy: number): number => {
    const h = homeOfFips.get(geo.counties[ci].state);
    const u = h ? unitsOfHome(h) : undefined;
    if (!h || !u) return -1;
    const ks = unitsByCounty(u).get(ci) ?? [];
    if (ks.length === 1) return ks[0];
    const sh = getShapes(h);
    if (!sh) return -1;
    for (const k of ks) if (u.geom[k] >= 0 && hitCtx.isPointInPath(sh[u.geom[k]], wx, wy)) return k;
    return -1;
  };
  /** the drawn state's unit under the point (districts mode) */
  const unitAt = (wx: number, wy: number): number => {
    if (!dUnits || !dShapes || !dBoxes) return -1;
    for (let i = 0; i < dUnits.n; i++) {
      const b = dBoxes[i];
      if (wx < b[0] || wx > b[2] || wy < b[1] || wy > b[3]) continue;
      if (hitCtx.isPointInPath(dShapes.shapes[i], wx, wy)) return i;
    }
    return -1;
  };

  // ── pointer: paint, fill, pick, pan, pinch ──
  interface Drag {
    mode: "paint" | "pan";
    lastX: number;
    lastY: number;
    /** a drag pan so far: the drawn map slides with CSS and is drawn again where it lands */
    dx?: number;
    dy?: number;
    pinch?: number;
    base: Borders;
    done: Set<number>;
    work?: Int32Array;
  }
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<Drag | null>(null);
  const local = (e: RPointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  /** one county, precinct or (districts mode) unit painted during a stroke.
   *  Must stay pure: React strict mode runs the state updater twice, so a flag
   *  set on the first pass must not make the second pass drop the edit. */
  const paintAt = (wx: number, wy: number, cur: Borders, d: Drag): Borders => {
    if (mode === "districts") {
      const i = unitAt(wx, wy);
      if (i < 0 || !d.work) return cur;
      if (d.work[i] !== dActive) d.work[i] = dActive;
      const plan = encodeAssign(dN, d.work);
      const have = cur.plans?.[dState];
      if (have && have.n === plan.n && have.d === plan.d) return cur;
      return setHandPlan(cur, dState, plan);
    }
    const { xp, ci } = landAt(wx, wy);
    if (xp) {
      const part: number | "*" = xp.region < 0 ? "*" : xp.region;
      if (tool === "precinct") {
        if (xp.pi === undefined || xp.pi < 0 || typeof part !== "number") return cur;
        if (expandedOwner(cur, xp.place, part, xp.pi) === (active || "")) return cur;
        return moveExpandedPrecinct(cur, xp.place, part, xp.pi, active);
      }
      if (expandedOwner(cur, xp.place, part) === (active || "")) return cur;
      return moveExpanded(cur, xp.place, [part], active);
    }
    if (ci === null) return cur;
    if (tool === "precinct") {
      const k = precinctAt(ci, wx, wy);
      const h = homeOfFips.get(geo.counties[ci].state);
      const u = h ? unitsOfHome(h) : undefined;
      if (k < 0 || !h || !u) return cur;
      const m = borderMap(geo, real, cur);
      if (unitOwner(m, h, k, ci) === (active || null)) return cur;
      return movePrecincts(cur, m, h, u, [k], active);
    }
    if (borderMap(geo, real, cur).stateOf[ci] === (active || null) && !splitCounties.has(ci)) return cur;
    return moveCounties(cur, geo, real, [geo.counties[ci].fips], active, unitsOfHome);
  };
  const onDown = (e: RPointerEvent) => {
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    canvas.current?.setPointerCapture(e.pointerId);
    if (pointers.current.size === 2) {
      landPan(drag.current);
      const [a, b] = [...pointers.current.values()];
      drag.current = { mode: "pan", lastX: (a.x + b.x) / 2, lastY: (a.y + b.y) / 2, pinch: Math.hypot(a.x - b.x, a.y - b.y), base: draft, done: new Set() };
      return;
    }
    if (tool === "pan" || e.button === 1 || e.button === 2) {
      drag.current = { mode: "pan", lastX: p.x, lastY: p.y, base: draft, done: new Set() };
      return;
    }
    const [wx, wy] = toWorld(p.x, p.y);
    if (mode === "districts") {
      const i = unitAt(wx, wy);
      if (i < 0 || !assign) return;
      if (tool === "pick") {
        setDActive(assign[i]);
        setTool("paint");
        uiSound("click");
        return;
      }
      if (tool === "bucket" && dUnits) {
        // fill inside the lines: the gap the chosen district's own precincts close in (one undo step)
        if (!dShapes || assign[i] === dActive) return;
        const area = fillDistrict(dUnits, dShapes.polys, assign, dActive, [wx, wy], bucketCounty ? dUnits.county[i] : undefined);
        if (!area) return;
        const work = Int32Array.from(assign);
        let changed = false;
        for (const k of area) if (work[k] !== dActive) {
          work[k] = dActive;
          changed = true;
        }
        if (changed) {
          commit(setHandPlan(draft, dState, encodeAssign(dN, work)));
          uiSound("click");
        }
        return;
      }
    } else {
      const { xp, ci } = landAt(wx, wy);
      if (tool === "country" && (xp || ci !== null)) {
        // the whole country under the click goes to the chosen state: for the US every county
        // (and its territories), elsewhere every place of that country
        const country = xp ? countryOfPlace(xp.place) : "US";
        let next = draft;
        if (country === "US") next = moveCounties(next, geo, real, geo.counties.map((c) => c.fips), active, unitsOfHome);
        if (settings.expanded) for (const p of placesOfCountry(country)) if (sim.entities.some((x) => x.kind === "expanded" && x.id === p)) next = moveExpanded(next, p, ["*"], active);
        if (next !== draft) {
          commit(next);
          uiSound("click");
        }
        return;
      }
      if (xp && (tool === "pick" || tool === "fill" || tool === "bucket")) {
        const part: number | "*" = xp.region < 0 ? "*" : xp.region;
        const owner = xp.pi !== undefined && typeof part === "number" ? expandedOwner(draft, xp.place, part, xp.pi) : expandedOwner(draft, xp.place, part);
        if (tool === "pick") {
          setActive(owner || NO_STATE);
          setTool("paint");
          uiSound("click");
          return;
        }
        if ((owner || "") === (active || "")) return;
        if (tool === "fill") {
          const ad = getAdmin(xp.place);
          if (!ad || xp.region < 0) commit(moveExpanded(draft, xp.place, ["*"], active));
          else {
            const parts: number[] = [];
            for (let i = 0; i < ad.counties.length; i++) if (expandedOwner(draft, xp.place, i) === owner) parts.push(i);
            if (parts.length) commit(moveExpanded(draft, xp.place, parts, active));
          }
        } else if (xp.pi !== undefined && typeof part === "number" && bucketBy === "precincts") {
          commit(moveExpandedPrecinct(draft, xp.place, part, xp.pi, active));
        } else commit(moveExpanded(draft, xp.place, [part], active));
        uiSound("click");
        return;
      }
      // expanded land has no US county index; the stroke below paints it
      if (ci === null) {
        if (!xp) return;
      } else if (tool === "pick") {
        const k = splitCounties.has(ci) ? precinctAt(ci, wx, wy) : -1;
        const h = homeOfFips.get(geo.counties[ci].state);
        setActive((k >= 0 && h ? unitOwner(map, h, k, ci) : map.stateOf[ci]) ?? NO_STATE);
        setTool("paint");
        uiSound("click");
        return;
      } else if (tool === "bucket") {
        // fill inside the lines: the land the chosen state's own counties and precincts (and the coast) close in
        const h = homeOfFips.get(geo.counties[ci].state);
        const fine = new Set(splitCounties.keys());
        if (bucketBy === "precincts" && h) for (const c of geo.byState.get(geo.counties[ci].state) ?? []) fine.add(c);
        const homes = new Set<string>([...splitCounties.values()]);
        if (bucketBy === "precincts" && h) homes.add(h);
        const layers: PrecinctLayer[] = [];
        for (const hh of homes) {
          const u = unitsOfHome(hh);
          getShapes(hh);
          if (u) layers.push({ home: hh, u, polys: getShapePolys(hh) });
        }
        if ((map.stateOf[ci] ?? null) === (active || null) && !fine.has(ci)) return;
        if (fine.has(ci) && h) {
          const k = precinctAt(ci, wx, wy);
          if (k >= 0 && unitOwner(map, h, k, ci) === (active || null)) return;
        }
        const area = fillStates(geo, map, [wx, wy], active || null, fine, layers);
        if (!area) return;
        let next = area.counties.length ? moveCounties(draft, geo, real, area.counties.map((j) => geo.counties[j].fips), active, unitsOfHome) : draft;
        for (const [hh, ks] of area.precincts) {
          const u = unitsOfHome(hh);
          if (u) next = movePrecincts(next, borderMap(geo, real, next), hh, u, ks, active);
        }
        commit(next);
        uiSound("click");
        return;
      } else if (tool === "fill") {
        const from = map.stateOf[ci];
        if (from === (active || null)) return;
        const list = (from ? (map.counties.get(from) ?? []) : map.stateOf.map((s, i) => (s ? -1 : i)).filter((i) => i >= 0)).map((i) => geo.counties[i].fips);
        commit(moveCounties(draft, geo, real, list, active, unitsOfHome));
        uiSound("click");
        return;
      }
    }
    // a stroke: one undo step (dropped again if it changed nothing)
    const d: Drag = { mode: "paint", lastX: p.x, lastY: p.y, base: draft, done: new Set<number>(), work: assign ? Int32Array.from(assign) : undefined };
    drag.current = d;
    setPast((h) => [...h, draft].slice(-100));
    setFuture([]);
    setDraft((cur) => paintAt(wx, wy, cur, d));
  };
  const onMove = (e: RPointerEvent) => {
    const p = local(e);
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, p);
    // the right (or middle) button held down mid-stroke: pan from here
    if (drag.current?.mode === "paint" && e.pointerType === "mouse" && ((e as unknown as { buttons?: number }).buttons ?? 0) & 6) {
      const was = drag.current;
      if (JSON.stringify(was.base) === JSON.stringify(draft)) setPast((h) => h.slice(0, -1));
      drag.current = { mode: "pan", lastX: p.x, lastY: p.y, base: draft, done: new Set() };
    }
    const d = drag.current;
    if (d && d.mode === "pan") {
      if (d.pinch !== undefined && pointers.current.size === 2) {
        const [a, b] = [...pointers.current.values()];
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        zoomAt(mx, my, dist / d.pinch, mx - d.lastX, my - d.lastY);
        d.pinch = dist;
        d.lastX = mx;
        d.lastY = my;
      } else {
        d.dx = (d.dx ?? 0) + p.x - d.lastX;
        d.dy = (d.dy ?? 0) + p.y - d.lastY;
        d.lastX = p.x;
        d.lastY = p.y;
        if (canvas.current) canvas.current.style.transform = `translate(${d.dx}px, ${d.dy}px)`;
      }
      return;
    }
    const [wx, wy] = toWorld(p.x, p.y);
    if (mode === "districts") {
      const i = unitAt(wx, wy);
      setHover(i < 0 || !dUnits ? null : { ci: dUnits.county[i], unit: i, x: p.x, y: p.y });
    } else {
      const { xp, ci } = landAt(wx, wy);
      if (xp) setHover({ ci: -1, unit: -1, x: p.x, y: p.y, xp });
      else {
        const k = ci !== null && (tool === "precinct" || (tool === "bucket" && bucketBy === "precincts") || splitCounties.has(ci)) ? precinctAt(ci, wx, wy) : -1;
        setHover(ci === null ? null : { ci, unit: k, x: p.x, y: p.y });
      }
    }
    if (d && d.mode === "paint") setDraft((cur) => paintAt(wx, wy, cur, d));
  };
  /** a drag pan ends: the slid picture becomes the view */
  const landPan = (d: Drag | null) => {
    if (!d || d.mode !== "pan" || (!d.dx && !d.dy)) return;
    const dx = d.dx ?? 0, dy = d.dy ?? 0;
    d.dx = d.dy = 0;
    setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
    if (canvas.current) canvas.current.style.transform = "";
  };
  const onUp = (e: RPointerEvent) => {
    pointers.current.delete(e.pointerId);
    const d = drag.current;
    landPan(d);
    if (d?.mode === "paint" && pointers.current.size === 0 && JSON.stringify(d.base) === JSON.stringify(draft)) setPast((h) => h.slice(0, -1));
    if (pointers.current.size < 2 && d?.pinch !== undefined) drag.current = null;
    if (pointers.current.size === 0) drag.current = null;
  };
  const zoomAt = (sx: number, sy: number, f: number, dx = 0, dy = 0) => {
    setView((v) => {
      const k = Math.min(400, Math.max(1, v.k * f));
      const r = k / v.k;
      const x = sx - (sx - (fit.ox * v.k + v.x)) * r - fit.ox * k + dx;
      const y = sy - (sy - (fit.oy * v.k + v.y)) * r - fit.oy * k + dy;
      return k === 1 ? { k: 1, x: 0, y: 0 } : { k, x, y };
    });
  };
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const w = (e: WheelEvent) => {
      e.preventDefault();
      const r = cv.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015));
    };
    cv.addEventListener("wheel", w, { passive: false });
    return () => cv.removeEventListener("wheel", w);
  });

  // ── find a county ──
  const countyNames = useMemo(() => geo.counties.map((c, i) => ({ i, label: `${featureName(c.name)}, ${homeOfFips.get(c.state) ?? c.state}` })), [geo, homeOfFips]);
  const find = (label: string) => {
    const hit = countyNames.find((c) => c.label.toLowerCase() === label.trim().toLowerCase());
    if (!hit) return;
    focusBox(geo.counties[hit.i].bbox);
    setFlash(hit.i);
    setTimeout(() => setFlash((f) => (f === hit.i ? null : f)), 1800);
  };

  // ── the tooltip ──
  const tip = (() => {
    if (!hover) return null;
    if (hover.xp) {
      const part: number | "*" = hover.xp.region < 0 ? "*" : hover.xp.region;
      const owner = hover.xp.pi !== undefined && typeof part === "number" ? expandedOwner(draft, hover.xp.place, part, hover.xp.pi) : expandedOwner(draft, hover.xp.place, part);
      const home = sim.entities.find((e) => e.id === hover.xp!.place);
      return (
        <>
          <b>
            {featureName(hover.xp.name)}
            {home ? `, ${placeNameOwn(home.id, home.name)}` : ""}
          </b>
          <span>{nameOf(owner || NO_STATE)}</span>
        </>
      );
    }
    const c = geo.counties[hover.ci];
    if (!c) return null;
    if (mode === "districts" && dUnits && assign && hover.unit >= 0 && hover.unit < dUnits.n) {
      const src = dInfo?.from?.[hover.unit];
      const names = src && dInfo?.parts ? dInfo.parts[src.part].units.names : dUnits.names;
      const un = src ? src.unit : hover.unit;
      return (
        <>
          <b>{names?.[un] ? `${featureName(names[un])} · ${featureName(c.name)}` : featureName(c.name)}</b>
          <span>{t("bd.district", { n: fmt(assign[hover.unit] + 1) })}</span>
          <span>{t("bd.people", { n: fmt(dUnits.pop[hover.unit]) })}</span>
        </>
      );
    }
    const h = homeOfFips.get(c.state);
    const u = h ? unitsOfHome(h) : undefined;
    const owner = hover.unit >= 0 && h ? unitOwner(map, h, hover.unit, hover.ci) : map.stateOf[hover.ci];
    return (
      <>
        <b>{hover.unit >= 0 && u?.names?.[hover.unit] ? `${featureName(u.names[hover.unit])} · ${featureName(c.name)}` : featureName(c.name)}</b>
        <span>{nameOf(owner ?? NO_STATE)}</span>
        <span>{t("bd.people", { n: fmt(hover.unit >= 0 && u ? u.pop[hover.unit] : c.pop) })}</span>
      </>
    );
  })();

  const toolBtn = (id: Tool, label: string, key: string) => (
    <button type="button" className={`chip bd-tool${tool === id ? " on" : ""}`} aria-pressed={tool === id} title={`${label} (${key})`} onClick={() => setTool(id)}>
      <Ico n={id} />{label}
    </button>
  );
  const switchMode = (m: Mode) => {
    setMode(m);
    setTool("paint");
    setHover(null);
    if (m === "states") setView({ k: 1, x: 0, y: 0 });
  };
  const worst = dStats ? worstDeviation(dStats) : 0;

  return (
    <div className="ib-root bd-root" role="dialog" aria-modal="true" aria-label={t("bd.title")}>
      <div className="bd-panel">
        <header className="bd-head">
          <div className="bd-titlebar">
            <span className="bd-ticon" aria-hidden="true" />
            <h2>{t("bd.title")}</h2>
            <button type="button" className="bd-close" aria-label={t("bd.close")} onClick={close}>
              ×
            </button>
          </div>
          <div className="bd-bar">
          <div className="seg bd-modes" role="radiogroup" aria-label={t("bd.title")}>
            <button type="button" role="radio" aria-checked={mode === "states"} className={`bd-mode${mode === "states" ? " on" : ""}`} onClick={() => switchMode("states")}>
              {t("bd.modeStates")}
            </button>
            <button type="button" role="radio" aria-checked={mode === "districts"} className={`bd-mode${mode === "districts" ? " on" : ""}`} onClick={() => switchMode("districts")}>
              {t("bd.modeDistricts")}
            </button>
          </div>
          <div className="bd-tools" role="toolbar">
            {toolBtn("paint", t(mode === "states" ? "bd.paint" : "bd.paintDistrict"), "B")}
            {mode === "states" && toolBtn("precinct", t("bd.precincts"), "P")}
            {mode === "states" && toolBtn("fill", t("bd.fill"), "F")}
            {mode === "states" && toolBtn("country", t("bd.country"), "C")}
            {toolBtn("bucket", t("bd.bucket"), "G")}
            {toolBtn("pick", t(mode === "states" ? "bd.pick" : "bd.pickDistrict"), "I")}
            {toolBtn("pan", t("bd.pan"), "H")}
            <span className="bd-sep" />
            <button type="button" className="chip bd-tool bd-undo" disabled={!past.length} onClick={undo}>
              <Ico n="undo" />{t("bd.undo")}
            </button>
            <button type="button" className="chip bd-tool bd-redo" disabled={!future.length} onClick={redo}>
              <Ico n="redo" />{t("bd.redo")}
            </button>
          </div>
          {tool === "bucket" && (
            <div className="seg bd-bucket" role="radiogroup" aria-label={t("bd.bucketScope")}>
              {mode === "states" ? (
                <>
                  <button type="button" role="radio" aria-checked={bucketBy === "counties"} onClick={() => setBucketBy("counties")}>{t("bd.bucketCounties")}</button>
                  <button type="button" role="radio" aria-checked={bucketBy === "precincts"} onClick={() => setBucketBy("precincts")}>{t("bd.bucketPrecincts")}</button>
                </>
              ) : (
                <>
                  <button type="button" role="radio" aria-checked={!bucketCounty} onClick={() => setBucketCounty(false)}>{t("bd.bucketPiece")}</button>
                  <button type="button" role="radio" aria-checked={bucketCounty} onClick={() => setBucketCounty(true)}>{t("bd.bucketCounty")}</button>
                </>
              )}
            </div>
          )}
          </div>
        </header>
        <div className="bd-body">
          {mode === "states" ? (
            <aside className="bd-side">
              <p className="bd-help"><Tip text={tool === "bucket" ? t("bd.bucketHelp") : tool === "country" ? t("bd.countryHelp") : undefined}>{t(tool === "bucket" ? "bd.bucketShort" : tool === "precinct" ? "bd.pHelp" : tool === "country" ? "bd.countryShort" : "bd.help")}</Tip></p>
              <p className="bd-brush">
                <span className="bd-swatch" style={{ background: active ? ink2.paint(colors.get(active) ?? "#999") : undefined }} data-none={!active || undefined} />
                {t("bd.painting", { name: nameOf(active) })}
              </p>
              <label className="bd-find">
                <span>{t("bd.find")}</span>
                <input list="bd-counties" onChange={(e) => find(e.target.value)} placeholder="…" />
                <datalist id="bd-counties">
                  {countyNames.map((c) => (
                    <option key={c.i} value={c.label} />
                  ))}
                </datalist>
              </label>
              <button type="button" className="ib-btn bd-new" disabled={draft.added.length >= MAX_ADDED} onClick={newState}>
                + {t("bd.newState")}
              </button>
              <ul className="bd-list">
                <li className={`bd-row${active === NO_STATE ? " on" : ""}`}>
                  <button type="button" className="bd-pickrow" onClick={() => setActive(NO_STATE)}>
                    <span className="bd-swatch" data-none />
                    <span className="bd-name">{t("bd.noState")}</span>
                    <span className="bd-num">{unassigned ? t("bd.people", { n: fmt(unassigned) }) : ""}</span>
                  </button>
                  <label className="bd-check">
                    <input type="checkbox" checked={!!draft.sea} onChange={(e) => commit(setSea(draft, e.target.checked))} />
                    <span>{t("bd.sea")}</span>
                  </label>
                </li>
                {rows.map((r) => (
                  <li key={r.id} className={`bd-row${active === r.id ? " on" : ""}`}>
                    <button type="button" className="bd-pickrow" onClick={() => setActive(r.id)}>
                      <span className="bd-swatch" style={{ background: ink2.paint(colors.get(r.id) ?? "#999") }} />
                      <span className="bd-name">{nameOf(r.id)}</span>
                      <span className="bd-num">{r.dc ? "" : t("bd.seats", { n: fmt(r.seats) })}</span>
                    </button>
                    <div className="bd-meta">
                      <span>{r.pop ? t("bd.people", { n: fmt(r.pop) }) : t("bd.empty")}</span>
                      {r.extra && <span className="bd-warn">⚠ {t("bd.pieces", { n: fmt(pieces.get(r.id) ?? 0) })}</span>}
                    </div>
                    {active === r.id && (
                      <div className="bd-rename">
                        <label>
                          <span>{t("bd.name")}</span>
                          <input key={`n${r.id}${nameOf(r.id)}`} defaultValue={nameOf(r.id)} maxLength={40} onBlur={(e) => commit(renameState(draft, r.id, e.target.value, shortOf(r.id), r.added ? undefined : ownOf(r.id)))} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
                        </label>
                        <label>
                          <span>{t("bd.short")}</span>
                          <input key={`s${r.id}${shortOf(r.id)}`} defaultValue={shortOf(r.id)} maxLength={4} size={4} onBlur={(e) => commit(renameState(draft, r.id, nameOf(r.id), e.target.value, r.added ? undefined : ownOf(r.id)))} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
                        </label>
                        <label>
                          <span>{t("bd.color")}</span>
                          <input type="color" value={colors.get(r.id) ?? "#999999"} onChange={(e) => commit(colorState(draft, r.id, e.target.value))} />
                        </label>
                        {!r.added && draft.renamed?.[r.id] && (
                          <button type="button" className="ib-btn bd-act" onClick={() => commit(colorState(renameState(draft, r.id, "", "", ownOf(r.id)), r.id, null))}>
                            {t("bd.ownLabel")}
                          </button>
                        )}
                      </div>
                    )}
                    {active === r.id &&
                      (merging === r.id ? (
                        <div className="bd-merge">
                          <label>
                            <span>{t("bd.mergeInto")}</span>
                            <select value={mergeTo} onChange={(e) => setMergeTo(e.target.value)}>
                              <option value="">{t("bd.noState")}</option>
                              {rows
                                .filter((x) => x.id !== r.id)
                                .map((x) => (
                                  <option key={x.id} value={x.id}>
                                    {nameOf(x.id)}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <button type="button" className="ib-btn bd-act danger" onClick={() => remove(r.id, mergeTo)}>
                            {t("bd.delete")}
                          </button>
                          <button type="button" className="ib-btn bd-act" onClick={() => setMerging(null)}>
                            {t("bd.cancel")}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="ib-btn bd-act bd-del"
                          onClick={() => {
                            setMerging(r.id);
                            setMergeTo("");
                          }}
                        >
                          {t("bd.delete")}…
                        </button>
                      ))}
                  </li>
                ))}
              </ul>
              {deletedReal.length > 0 && (
                <>
                  <h3 className="bd-sub">{t("bd.deleted")}</h3>
                  <ul className="bd-list">
                    {deletedReal.map((id) => (
                      <li key={id} className="bd-row bd-restore">
                        <span className="bd-name">{nameOf(id)}</span>
                        <button type="button" className="ib-btn bd-act" onClick={() => commit(restoreState(draft, id))}>
                          {t("bd.restore")}
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {unassigned > 0 && (
                <>
                  <p className="bd-warn">{t("bd.unassigned", { n: fmt(unassigned) })}</p>
                  <button type="button" className="ib-btn bd-act" onClick={() => commit(fillUnassigned(draft, geo, real, map))}>
                    {t("bd.fillEmpty")}
                  </button>
                </>
              )}
            </aside>
          ) : (
            <aside className="bd-side">
              <p className="bd-help"><Tip text={tool === "bucket" ? t("bd.dBucketHelp") : undefined}>{t(tool === "bucket" ? "bd.dBucketShort" : "bd.dHelp")}</Tip></p>
              <label className="bd-find">
                <span>{t("bd.dState")}</span>
                <select value={dState} onChange={(e) => setDState(e.target.value)}>
                  {drawable.map((r) => (
                    <option key={r.id} value={r.id}>
                      {nameOf(r.id)} · {t("bd.seats", { n: fmt(engineSeats?.[r.id] ?? 0) })}
                    </option>
                  ))}
                </select>
              </label>
              {!drawable.length && <p className="bd-warn">{t("bd.noDistricts")}</p>}
              {dState && !dShapes && <p className="bd-help">{t("bd.loading")}</p>}
              {handStale && <p className="bd-warn">{t("bd.stale")}</p>}
              {dStats && (
                <>
                  <p className={`bd-brush${worst > 0.05 ? " bd-warn" : ""}`}>{t("bd.worst", { pct: pct(worst * 100, 1) })}</p>
                  <div className="bd-actions">
                    <button type="button" className="ib-btn bd-act" disabled={busy} onClick={balance}>
                      {t("bd.balance")}
                    </button>
                    <button type="button" className="ib-btn bd-act" disabled={!draft.plans?.[dState]} onClick={() => commit(setHandPlan(draft, dState, null))}>
                      {t("bd.auto")}
                    </button>
                  </div>
                  <div className="bd-auto">
                    <h3 className="bd-sub">{t("bd.autoTitle")}</h3>
                    <label className="bd-find">
                      <span>{t("bd.autoParty")}</span>
                      <select value={gmSide} onChange={(e) => setGmSide(Number(e.target.value) as 1 | -1)}>
                        <option value={1}>{sideName(1)}</option>
                        <option value={-1}>{sideName(-1)}</option>
                      </select>
                    </label>
                    <label className="bd-find">
                      <span>{t("bd.autoStrength", { pct: pct(gmPct, 0) })}</span>
                      <input type="range" min={0} max={100} step={5} value={gmPct} onChange={(e) => setGmPct(Number(e.target.value))} />
                    </label>
                    <p className="bd-help">{t(gmPct === 0 ? "bd.autoFair" : "bd.autoNote")}</p>
                    <button type="button" className="ib-btn" disabled={busy} onClick={autoDraw}>
                      {t("bd.autoDraw")}
                    </button>
                    {carried !== null && (
                      <p className="bd-help">
                        {t("bd.autoSeats", { a: sideName(1), n: fmt(carried), b: sideName(-1), m: fmt(dN - carried) })}
                      </p>
                    )}
                  </div>
                  <ul className="bd-list">
                    {dStats.map((st, d) => (
                      <li key={d} className={`bd-row${dActive === d ? " on" : ""}`}>
                        <button type="button" className="bd-pickrow" onClick={() => setDActive(d)}>
                          <span className="bd-swatch" style={{ background: districtColor(d, ink2.dark) }} />
                          <span className="bd-name">{t("bd.district", { n: fmt(d + 1) })}</span>
                          <span className="bd-num">{t("bd.lean2024", { lean: `${st.lean >= 0 ? "D" : "R"}+${fmt(Math.abs(st.lean))}` })}</span>
                        </button>
                        <div className="bd-meta">
                          <span>{t("bd.people", { n: fmt(st.pop) })}</span>
                          <span className={Math.abs(st.dev) > 0.05 ? "bd-warn" : undefined}>{t("bd.devLine", { pct: `${st.dev >= 0 ? "+" : "−"}${pct(Math.abs(st.dev) * 100, 1)}` })}</span>
                          <span>{t("bd.compact", { pct: pct(st.compact * 100, 0) })}</span>
                          {st.pieces > 1 && <span className="bd-warn">⚠ {t("bd.pieces", { n: fmt(st.pieces) })}</span>}
                          {st.pieces === 0 && <span className="bd-warn">⚠ {t("bd.empty")}</span>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </aside>
          )}
          <div className="bd-map" ref={wrap}>
            {mode === "states" && (
              <div className="seg bd-views" role="radiogroup" aria-label={t("view.label")}>
                {(["flat", "globe"] as const).map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={edView === v} onClick={() => setEdView(v)}>{t(`view.${v}`)}</button>
                ))}
              </div>
            )}
          {globe && (
            <>
              {mode === "states" && <p className="bd-help bd-globe-help">{t("bd.globeHelp")}</p>}
              {/* kept while the districts show (hidden), so coming back to the states is instant */}
              <WorldCanvas mode={edView === "flat" ? "flat" : "globe"} hidden={mode !== "states"} editMap={map} holderFill={holderFill} fill={placeFill} onPlace={(id, whole) => {
                // a click gives the whole place (or with Shift, or the Country tool, its whole country) to the chosen state
                const country = whole || tool === "country";
                const ids = country ? (isoOf(id) === "USA" ? ["*US"] : placesOfCountry(countryOfPlace(id))) : [id];
                let next = draft;
                for (const x of ids) {
                  const e = sim.entities.find((q) => q.id === x);
                  if (x === "*US" || (e?.kind === "state" && e.fips)) {
                    const fips = x === "*US" ? geo.counties.map((c) => c.fips) : (geo.byState.get(e!.fips!) ?? []).map((ci) => geo.counties[ci].fips);
                    next = moveCounties(next, geo, real, fips, active, unitsOfHome);
                  } else if (e?.kind === "expanded") next = moveExpanded(next, x, ["*"], active);
                }
                if (next !== draft) {
                  commit(next);
                  uiSound("click");
                }
              }} />
            </>
          )}
            <canvas
              hidden={mode === "states" && globe}
              ref={canvas}
              style={{ width: size.w, height: size.h, cursor: tool === "pan" ? "grab" : tool === "pick" ? "copy" : tool === "bucket" ? "cell" : "crosshair", touchAction: "none" }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onPointerLeave={() => setHover(null)}
              onContextMenu={(e: RMouseEvent) => e.preventDefault()}
            />
            <div className="zoom-btns bd-zoom" hidden={mode === "states" && globe}>
              <button type="button" aria-label={t("bd.zoomIn")} onClick={() => zoomAt(size.w / 2, size.h / 2, 1.5)}>
                +
              </button>
              <button type="button" aria-label={t("bd.zoomOut")} onClick={() => zoomAt(size.w / 2, size.h / 2, 1 / 1.5)}>
                −
              </button>
              <button type="button" aria-label={t("bd.fit")} onClick={() => setView({ k: 1, x: 0, y: 0 })}>
                ⤢
              </button>
            </div>
            {tip && hover && (
              <div className="tip bd-tip" style={{ left: Math.min(hover.x + 14, size.w - 200), top: Math.min(hover.y + 14, size.h - 80) }}>
                {tip}
              </div>
            )}
          </div>
        </div>
        <footer className="bd-foot ed-actions">
          <button type="button" disabled={!hasBorders(draft)} onClick={() => commit(NO_BORDERS)}>
            {t("bd.reset")}
          </button>
          <span className="bd-grow" />
          <button type="button" onClick={close}>
            {t("bd.cancel")}
          </button>
          <button type="button" className="bd-apply" disabled={!dirty} onClick={apply}>
            {t("bd.apply")}
          </button>
        </footer>
      </div>
    </div>
  );
}

// state lines for the editor, cached per edit. Where precincts split a county between states, the
// lines come from the precincts (until their shapes load, from the counties, and not cached).
let lineCache: { key: string; path: Path2D } | null = null;
function stateLines(geo: GeoData, map: BorderMap): Path2D {
  if (lineCache?.key === map.key) return lineCache.path;
  const homeOf = new Map(sim.entities.filter((e) => (e.kind === "state" || e.kind === "district") && e.fips).map((e) => [e.fips!, e.id]));
  const sl = map.pmoves.size
    ? splitStateLines(geo, map, (ci) => homeOf.get(geo.counties[ci]?.state ?? ""), unitsOfHome, (h) => {
        getShapes(h);
        return getShapePolys(h);
      })
    : null;
  const path = editedStateLines(geo, map.stateOf, `ed|${map.key}`, false, sl);
  if (sl || !map.pmoves.size) lineCache = { key: map.key, path };
  return path;
}

let hatchCanvas: { key: string; c: HTMLCanvasElement } | null = null;
/** diagonal stripes for land with no state, in the theme's empty-tile colours */
function hatchTile(bg = "#d8d8d8", stripe = "#9a9a9a"): HTMLCanvasElement {
  const key = bg + stripe;
  if (hatchCanvas?.key === key) return hatchCanvas.c;
  const c = document.createElement("canvas");
  c.width = c.height = 8;
  const x = c.getContext("2d")!;
  x.fillStyle = bg;
  x.fillRect(0, 0, 8, 8);
  x.strokeStyle = stripe;
  x.lineWidth = 1.5;
  x.beginPath();
  x.moveTo(0, 8);
  x.lineTo(8, 0);
  x.stroke();
  hatchCanvas = { key, c };
  return c;
}
