// The borders editor: move counties between states, make new states, delete or merge old ones.
// It edits a draft of `settings.borders` and applies it in one go; the engine (engine/borders.ts)
// rebuilds the edited states from their counties and counts their precincts as usual.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as RPointerEvent, type MouseEvent as RMouseEvent } from "react";
import { addState, borderMap, deleteState, editedEntities, hasBorders, moveCounties, NO_BORDERS, renameState, restoreState, statePieces, MAX_ADDED, type BorderMap, type Borders } from "../engine/borders.ts";
import { huntingtonHill } from "../engine/apportion.ts";
import type { GeoData } from "../engine/geo.ts";
import { useApp, update } from "../state/store.ts";
import { useGeo, geo as geoRef } from "../state/geostore.ts";
import { sim } from "./context.ts";
import { countyPaths, editedStateLines } from "./mapdraw.ts";
import { usWorld } from "./GeoMap.tsx";
import { fmt, placeName, t } from "../i18n/core.ts";
import { featureName } from "../i18n/gazetteer.ts";
import { uiSound } from "./uiSound.ts";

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
      {t("bd.button")}
    </button>
  );
}

export function BordersLayer() {
  const o = useOpen();
  const g = useGeo();
  return o && g.status === "ready" && geoRef ? <BordersEditor geo={geoRef} /> : null;
}

// ── colours: neighbouring states never share one ──────────────────────────────────
const PALETTE = ["#e3a33b", "#5b8fd1", "#76b255", "#d4655b", "#9c74c9", "#4fb3a9", "#d98bb5", "#a8a04a", "#7f8fa6", "#c98552"];
const NO_STATE = "";

function stateColors(geo: GeoData, map: BorderMap): Map<string, string> {
  const nb = new Map<string, Set<string>>();
  map.stateOf.forEach((a, i) => {
    if (!a) return;
    for (const j of geo.countyNb[i] ?? []) {
      const b = map.stateOf[j];
      if (b && b !== a) (nb.get(a) ?? nb.set(a, new Set()).get(a)!).add(b);
    }
  });
  // most-connected first, then by id, so the colours stay put while editing elsewhere
  const ids = [...map.counties.keys()].sort((a, b) => (nb.get(b)?.size ?? 0) - (nb.get(a)?.size ?? 0) || a.localeCompare(b));
  const out = new Map<string, string>();
  for (const id of ids) {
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

type Tool = "paint" | "fill" | "pick" | "pan";
interface View {
  k: number;
  x: number;
  y: number;
}

function BordersEditor({ geo }: { geo: GeoData }) {
  const settings = useApp((s) => s.settings);
  const [draft, setDraft] = useState<Borders>(() => settings.borders ?? NO_BORDERS);
  const [past, setPast] = useState<Borders[]>([]);
  const [future, setFuture] = useState<Borders[]>([]);
  const [tool, setTool] = useState<Tool>("paint");
  const [active, setActive] = useState<string>("");
  const [hover, setHover] = useState<{ ci: number; x: number; y: number } | null>(null);
  const [view, setView] = useState<View>({ k: 1, x: 0, y: 0 });
  const [merging, setMerging] = useState<string | null>(null);
  const [mergeTo, setMergeTo] = useState<string>("");
  const [flash, setFlash] = useState<number | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 500 });

  const real = useMemo(() => sim.entities.filter((e) => e.kind === "state" || e.kind === "district"), []);
  const realIds = useMemo(() => new Set(real.map((e) => e.id)), [real]);
  const map = useMemo(() => borderMap(geo, real, draft), [geo, real, draft]);
  const colors = useMemo(() => stateColors(geo, map), [geo, map]);
  const pieces = useMemo(() => statePieces(geo, map), [geo, map]);
  // islands make some real states several pieces already; only warn about pieces the edit made
  const realPieces = useMemo(() => statePieces(geo, borderMap(geo, real, NO_BORDERS)), [geo, real]);
  const paths = useMemo(() => countyPaths(geo), [geo]);
  const world = useMemo(() => usWorld(geo), [geo]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings.borders ?? NO_BORDERS);

  // names: real states in the reader's language, new states as their maker named them
  const nameOf = (id: string) => {
    if (id === NO_STATE) return t("bd.noState");
    const a = draft.added.find((x) => x.id === id);
    if (a) return a.name;
    const e = real.find((x) => x.id === id);
    return e ? placeName(e.id, e.name) : id;
  };
  const shortOf = (id: string) => draft.added.find((x) => x.id === id)?.short ?? id;

  // the states on the edited map, with people and seats as they'd be apportioned
  const rows = useMemo(() => {
    const ents = editedEntities(sim.entities, geo, map, draft);
    const voting = ents.filter((e) => e.kind === "state" || (settings.expanded && e.kind === "expanded"));
    let seats: Record<string, number> = {};
    try {
      seats = huntingtonHill(Object.fromEntries(voting.map((e) => [e.id, e.pop])), Math.max(voting.length, Math.round(settings.houseSize)));
    } catch {
      seats = {};
    }
    const listed = ents.filter((e) => e.kind === "state" || e.kind === "district");
    const ids = new Set(listed.map((e) => e.id));
    // new states with no land yet still get a row, so they can be painted
    for (const a of draft.added) if (!ids.has(a.id)) listed.push({ id: a.id, name: a.name, pop: 0, kind: "state" } as unknown as (typeof listed)[number]);
    return listed
      .map((e) => ({ id: e.id, pop: e.pop, seats: seats[e.id] ?? (e.kind === "district" ? 0 : 0), dc: e.kind === "district", added: draft.added.some((a) => a.id === e.id), pieces: pieces.get(e.id) ?? 0, extra: (pieces.get(e.id) ?? 0) > Math.max(1, realPieces.get(e.id) ?? 1) }))
      .sort((a, b) => Number(b.added) - Number(a.added) || nameOf(a.id).localeCompare(nameOf(b.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo, map, draft, pieces, realPieces, settings.expanded, settings.houseSize]);
  const unassigned = useMemo(() => {
    let p = 0;
    map.stateOf.forEach((s, i) => {
      if (!s) p += geo.counties[i].pop;
    });
    return p;
  }, [geo, map]);
  const deletedReal = draft.removed.filter((id) => realIds.has(id));

  // ── history ──
  const commit = (next: Borders, keepUndo = false) => {
    if (JSON.stringify(next) === JSON.stringify(draft)) return;
    if (!keepUndo) {
      setPast((p) => [...p, draft].slice(-100));
      setFuture([]);
    }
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

  // ── actions ──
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
        const pick = ({ b: "paint", f: "fill", i: "pick", h: "pan" } as Record<string, Tool>)[e.key.toLowerCase()];
        if (pick) setTool(pick);
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  // ── canvas size ──
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: Math.max(200, el.clientWidth), h: Math.max(200, el.clientHeight) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // world ↔ screen
  const fit = useMemo(() => {
    const ww = world[2] - world[0];
    const wh = world[3] - world[1];
    const s = Math.min(size.w / ww, size.h / wh);
    return { s, ox: (size.w - ww * s) / 2 - world[0] * s, oy: (size.h - wh * s) / 2 - world[1] * s };
  }, [world, size]);
  const scale = fit.s * view.k;
  const toWorld = (sx: number, sy: number) => [(sx - fit.ox * view.k - view.x) / scale, (sy - fit.oy * view.k - view.y) / scale];

  // ── draw ──
  const labels = useMemo(() => {
    const out: { id: string; x: number; y: number }[] = [];
    for (const [id, list] of map.counties) {
      // label each state at the middle of its biggest county cluster's area
      let x = 0, y = 0, w = 0;
      for (const ci of list) {
        const c = geo.counties[ci];
        x += c.cx * c.area;
        y += c.cy * c.area;
        w += c.area;
      }
      if (w > 0) out.push({ id, x: x / w, y: y / w });
    }
    return out;
  }, [geo, map]);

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
    const hatch = ctx.createPattern(hatchTile(), "repeat");
    hatch?.setTransform?.(new DOMMatrix().scale(1 / scale));
    geo.counties.forEach((_, ci) => {
      const owner = map.stateOf[ci];
      ctx.fillStyle = owner ? colors.get(owner) ?? "#999" : hatch ?? "#bbb";
      ctx.globalAlpha = owner && active && owner !== active && tool !== "pick" ? 0.72 : 1;
      ctx.fill(paths[ci]);
    });
    ctx.globalAlpha = 1;
    ctx.lineJoin = "round";
    // county lines, then state lines on top
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 0.6 / scale;
    geo.counties.forEach((_, ci) => ctx.stroke(paths[ci]));
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6 / scale;
    ctx.stroke(stateLines(geo, map));
    if (hover !== null) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.5 / scale;
      ctx.stroke(paths[hover.ci]);
    }
    if (flash !== null) {
      ctx.strokeStyle = "#ff3b30";
      ctx.lineWidth = 3 / scale;
      ctx.stroke(paths[flash]);
    }
    // labels
    ctx.font = `700 ${12 / scale}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const l of labels) {
      const text = shortOf(l.id);
      ctx.lineWidth = 3 / scale;
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.strokeText(text, l.x, l.y);
      ctx.fillStyle = "#111";
      ctx.fillText(text, l.x, l.y);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo, map, colors, paths, size, view, fit, scale, hover, flash, active, tool, labels]);

  // ── hit testing ──
  const hitCtx = useMemo(() => document.createElement("canvas").getContext("2d")!, []);
  const countyAt = (sx: number, sy: number): number | null => {
    const [wx, wy] = toWorld(sx, sy);
    for (let ci = 0; ci < geo.counties.length; ci++) {
      const b = geo.counties[ci].bbox;
      if (wx < b[0] || wx > b[2] || wy < b[1] || wy > b[3]) continue;
      if (hitCtx.isPointInPath(paths[ci], wx, wy)) return ci;
    }
    return null;
  };

  // ── pointer: paint, fill, pick, pan, pinch ──
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ mode: "paint" | "pan"; lastX: number; lastY: number; pinch?: number; base: Borders; done: Set<number> } | null>(null);
  const local = (e: RPointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const paintAt = (ci: number, base: Borders, done: Set<number>): Borders => {
    if (done.has(ci)) return base;
    done.add(ci);
    if (map.stateOf[ci] === (active || null)) return base;
    return moveCounties(base, geo, real, [geo.counties[ci].fips], active);
  };
  const onDown = (e: RPointerEvent) => {
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    canvas.current?.setPointerCapture(e.pointerId);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      drag.current = { mode: "pan", lastX: (a.x + b.x) / 2, lastY: (a.y + b.y) / 2, pinch: Math.hypot(a.x - b.x, a.y - b.y), base: draft, done: new Set() };
      return;
    }
    const panning = tool === "pan" || e.button === 1 || e.button === 2;
    if (panning) {
      drag.current = { mode: "pan", lastX: p.x, lastY: p.y, base: draft, done: new Set() };
      return;
    }
    const ci = countyAt(p.x, p.y);
    if (ci === null) return;
    if (tool === "pick") {
      setActive(map.stateOf[ci] ?? NO_STATE);
      setTool("paint");
      uiSound("click");
      return;
    }
    if (tool === "fill") {
      const from = map.stateOf[ci];
      if (from === (active || null)) return;
      const list = (from ? map.counties.get(from) ?? [] : map.stateOf.map((s, i) => (s ? -1 : i)).filter((i) => i >= 0)).map((i) => geo.counties[i].fips);
      commit(moveCounties(draft, geo, real, list, active));
      uiSound("click");
      return;
    }
    // the whole stroke is one undo step (dropped again if it changed nothing)
    const done = new Set<number>();
    setPast((h) => [...h, draft].slice(-100));
    setFuture([]);
    drag.current = { mode: "paint", lastX: p.x, lastY: p.y, base: draft, done };
    setDraft((cur) => paintAt(ci, cur, done));
  };
  const onMove = (e: RPointerEvent) => {
    const p = local(e);
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, p);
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
        setView((v) => ({ ...v, x: v.x + p.x - d.lastX, y: v.y + p.y - d.lastY }));
        d.lastX = p.x;
        d.lastY = p.y;
      }
      return;
    }
    const ci = countyAt(p.x, p.y);
    setHover(ci === null ? null : { ci, x: p.x, y: p.y });
    if (d && d.mode === "paint" && ci !== null && !d.done.has(ci)) {
      setDraft((cur) => paintAt(ci, cur, d.done));
    }
  };
  const onUp = (e: RPointerEvent) => {
    pointers.current.delete(e.pointerId);
    const d = drag.current;
    if (d?.mode === "paint" && pointers.current.size === 0 && JSON.stringify(d.base) === JSON.stringify(draft)) setPast((h) => h.slice(0, -1));
    if (pointers.current.size < 2 && drag.current?.pinch !== undefined) drag.current = null;
    if (pointers.current.size === 0) drag.current = null;
  };
  const zoomAt = (sx: number, sy: number, f: number, dx = 0, dy = 0) => {
    setView((v) => {
      const k = Math.min(40, Math.max(1, v.k * f));
      const r = k / v.k;
      // keep the point under the cursor where it is
      const ox = fit.ox;
      const oy = fit.oy;
      const x = sx - (sx - (ox * v.k + v.x)) * r - ox * k + dx;
      const y = sy - (sy - (oy * v.k + v.y)) * r - oy * k + dy;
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
  const countyNames = useMemo(() => {
    const st = new Map(real.filter((e) => e.fips).map((e) => [e.fips!, e.id]));
    return geo.counties.map((c, i) => ({ i, label: `${featureName(c.name)}, ${st.get(c.state) ?? c.state}` }));
  }, [geo, real]);
  const find = (label: string) => {
    const hit = countyNames.find((c) => c.label.toLowerCase() === label.trim().toLowerCase());
    if (!hit) return;
    const b = geo.counties[hit.i].bbox;
    const k = Math.min(30, Math.max(2, 0.25 * Math.min((world[2] - world[0]) / Math.max(1, b[2] - b[0]), (world[3] - world[1]) / Math.max(1, b[3] - b[1]))));
    const cx = (b[0] + b[2]) / 2;
    const cy = (b[1] + b[3]) / 2;
    setView({ k, x: size.w / 2 - (cx * fit.s + fit.ox) * k, y: size.h / 2 - (cy * fit.s + fit.oy) * k });
    setFlash(hit.i);
    setTimeout(() => setFlash((f) => (f === hit.i ? null : f)), 1800);
  };

  const hovered = hover ? geo.counties[hover.ci] : null;
  const hoverOwner = hover ? map.stateOf[hover.ci] : null;
  const toolBtn = (id: Tool, label: string, key: string) => (
    <button type="button" className={`bd-tool${tool === id ? " on" : ""}`} aria-pressed={tool === id} title={`${label} (${key})`} onClick={() => setTool(id)}>
      {label}
    </button>
  );

  return (
    <div className="ib-root bd-root" role="dialog" aria-modal="true" aria-label={t("bd.title")}>
      <div className="bd-panel">
        <header className="bd-head">
          <h2>{t("bd.title")}</h2>
          <div className="bd-tools" role="toolbar">
            {toolBtn("paint", t("bd.paint"), "B")}
            {toolBtn("fill", t("bd.fill"), "F")}
            {toolBtn("pick", t("bd.pick"), "I")}
            {toolBtn("pan", t("bd.pan"), "H")}
            <span className="bd-sep" />
            <button type="button" className="bd-tool" disabled={!past.length} onClick={undo}>
              {t("bd.undo")}
            </button>
            <button type="button" className="bd-tool" disabled={!future.length} onClick={redo}>
              {t("bd.redo")}
            </button>
          </div>
          <button type="button" className="bd-close" aria-label={t("bd.close")} onClick={close}>
            ×
          </button>
        </header>
        <div className="bd-body">
          <aside className="bd-side">
            <p className="bd-help">{t("bd.help")}</p>
            <p className="bd-brush">
              <span className="bd-swatch" style={{ background: active ? colors.get(active) ?? "#999" : undefined }} data-none={!active || undefined} />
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
              </li>
              {rows.map((r) => (
                <li key={r.id} className={`bd-row${active === r.id ? " on" : ""}`}>
                  <button type="button" className="bd-pickrow" onClick={() => setActive(r.id)}>
                    <span className="bd-swatch" style={{ background: colors.get(r.id) ?? "#999" }} />
                    <span className="bd-name">{nameOf(r.id)}</span>
                    <span className="bd-num">{r.dc ? "" : t("bd.seats", { n: fmt(r.seats) })}</span>
                  </button>
                  <div className="bd-meta">
                    <span>{r.pop ? t("bd.people", { n: fmt(r.pop) }) : t("bd.empty")}</span>
                    {r.extra && <span className="bd-warn">⚠ {t("bd.pieces", { n: fmt(r.pieces) })}</span>}
                  </div>
                  {r.added && active === r.id && (
                    <div className="bd-rename">
                      <label>
                        <span>{t("bd.name")}</span>
                        <input defaultValue={nameOf(r.id)} maxLength={40} onBlur={(e) => commit(renameState(draft, r.id, e.target.value, shortOf(r.id)))} />
                      </label>
                      <label>
                        <span>{t("bd.short")}</span>
                        <input defaultValue={shortOf(r.id)} maxLength={4} size={4} onBlur={(e) => commit(renameState(draft, r.id, nameOf(r.id), e.target.value))} />
                      </label>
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
                        <button type="button" className="bd-tool danger" onClick={() => remove(r.id, mergeTo)}>
                          {t("bd.delete")}
                        </button>
                        <button type="button" className="bd-tool" onClick={() => setMerging(null)}>
                          {t("bd.cancel")}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="bd-tool bd-del"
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
                    <li key={id} className="bd-row">
                      <span className="bd-name">{nameOf(id)}</span>
                      <button type="button" className="bd-tool" onClick={() => commit(restoreState(draft, id))}>
                        {t("bd.restore")}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {unassigned > 0 && <p className="bd-warn">{t("bd.unassigned", { n: fmt(unassigned) })}</p>}
          </aside>
          <div className="bd-map" ref={wrap}>
            <canvas
              ref={canvas}
              style={{ width: size.w, height: size.h, cursor: tool === "pan" ? "grab" : tool === "pick" ? "copy" : "crosshair", touchAction: "none" }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onPointerLeave={() => setHover(null)}
              onContextMenu={(e: RMouseEvent) => e.preventDefault()}
            />
            <div className="bd-zoom">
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
            {hovered && hover && (
              <div className="bd-tip" style={{ left: hover.x + 14, top: hover.y + 14 }}>
                <b>{featureName(hovered.name)}</b>
                <span>{nameOf(hoverOwner ?? NO_STATE)}</span>
                <span>{t("bd.people", { n: fmt(hovered.pop) })}</span>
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

// state lines for the editor, cached per edit
let lineCache: { key: string; path: Path2D } | null = null;
function stateLines(geo: GeoData, map: BorderMap): Path2D {
  if (lineCache?.key === map.key) return lineCache.path;
  const path = editedStateLines(geo, map.stateOf, `ed|${map.key}`);
  lineCache = { key: map.key, path };
  return path;
}

let hatchCanvas: HTMLCanvasElement | null = null;
/** diagonal grey stripes for land with no state */
function hatchTile(): HTMLCanvasElement {
  if (hatchCanvas) return hatchCanvas;
  const c = document.createElement("canvas");
  c.width = c.height = 8;
  const x = c.getContext("2d")!;
  x.fillStyle = "#d8d8d8";
  x.fillRect(0, 0, 8, 8);
  x.strokeStyle = "#9a9a9a";
  x.lineWidth = 1.5;
  x.beginPath();
  x.moveTo(0, 8);
  x.lineTo(8, 0);
  x.stroke();
  hatchCanvas = c;
  return c;
}
