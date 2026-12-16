/**
 * Borders for the expanded map, by the same rule as the US county mesh.
 * A line is a state border where two places share an edge and different owners
 * hold them, and a coast where an edge has land on only one side. An edge
 * between two places with the same owner (countries merged into one state) is
 * not a border. The US gets this from TopoJSON arcs. These outlines share some
 * vertices exactly. Where one side of a land border is a single edge and the
 * other side splits that same line, the missing vertices are inserted first,
 * so the mesh sees one shared edge instead of two coasts.
 */

export interface Seg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** The one or two places this edge belongs to. */
  places: string[];
  /**
   * A place this edge runs beside, when the two traces of a land border do not
   * share vertices. Only set for a neighbour that already shares some of the
   * border, so a strait (Japan and Korea, Prince Edward Island) is not one.
   */
  beside?: string;
}

interface PlaceRings {
  id: string;
  rings: number[][];
}

/** Islands drawn as a coloured mark. They are too small for a border line, as on the US map. */
const SPECKS = new Set(["GU", "AS", "AN", "BB", "DM", "GD", "KN", "LC", "VC"]);

/**
 * Two traces of the same land border sit this far apart, in map units.
 * Prince Edward Island's strait is about 4.3, so a wider join would draw a
 * state line across the water. A jagged trace is accepted when it is closer.
 */
const WELD_TOL = 4.2;

function weldMatch(d: number, dot: number): boolean {
  if (d < 1.2) return dot > 0.45;
  return d < WELD_TOL && dot > 0.7;
}

let cached: Seg[] | null = null;
let builtPlaces: PlaceRings[] | null = null;

/** Called once with the expanded-map outlines. Borders that were traced twice are sewn into one shared edge first. */
export function setExpandedPlaces(places: readonly PlaceRings[]): void {
  builtPlaces = rebuildPlaces(places);
  cached = meshFromPlaces(builtPlaces, SPECKS);
}

/** The outlines after land borders were sewn, in the same ×10 coordinates as the source file. */
export function expandedPlaces(): readonly PlaceRings[] {
  if (!builtPlaces) throw new Error("expanded map outlines are not loaded");
  return builtPlaces;
}

/** Every outline edge, in map units. A shared border is one segment with two places. */
export function expandedEdges(): Seg[] {
  if (!cached) throw new Error("expanded map outlines are not loaded");
  return cached;
}

function pointSegDist(px: number, py: number, e: Seg): number {
  const vx = e.x2 - e.x1;
  const vy = e.y2 - e.y1;
  const l2 = vx * vx + vy * vy || 1;
  let t = ((px - e.x1) * vx + (py - e.y1) * vy) / l2;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return Math.hypot(px - (e.x1 + t * vx), py - (e.y1 + t * vy));
}

/**
 * An exterior edge that runs alongside another place's edge is the same border
 * traced twice. Both traces become one shared edge, so the line is a state
 * border (or nothing, when one state holds both) instead of a coast each.
 */
function weldNear(segs: Seg[]): Seg[] {
  const ext: number[] = [];
  for (let i = 0; i < segs.length; i++) if (segs[i].places.length === 1) ext.push(i);
  const cell = 2;
  const reach = 2;
  const grid = new Map<number, number[]>();
  const key = (x: number, y: number) => (x + 4000) * 10000 + (y + 4000);
  const ux = new Float64Array(segs.length);
  const uy = new Float64Array(segs.length);
  const mxA = new Float64Array(segs.length);
  const myA = new Float64Array(segs.length);
  for (const i of ext) {
    const e = segs[i];
    const dx = e.x2 - e.x1;
    const dy = e.y2 - e.y1;
    const len = Math.hypot(dx, dy) || 1;
    ux[i] = dx / len;
    uy[i] = dy / len;
    mxA[i] = (e.x1 + e.x2) / 2;
    myA[i] = (e.y1 + e.y2) / 2;
    const k = key(Math.round(mxA[i] / cell), Math.round(myA[i] / cell));
    const bucket = grid.get(k);
    if (bucket) bucket.push(i);
    else grid.set(k, [i]);
  }
  const mate = new Array<string | undefined>(segs.length);
  let any = false;
  for (const i of ext) {
    const e = segs[i];
    const mx = mxA[i];
    const my = myA[i];
    const gx = Math.round(mx / cell);
    const gy = Math.round(my / cell);
    let best = WELD_TOL;
    let who: string | undefined;
    const lim = (WELD_TOL + 1.5) * (WELD_TOL + 1.5);
    for (let gyOff = -reach; gyOff <= reach; gyOff++) {
      for (let gxOff = -reach; gxOff <= reach; gxOff++) {
        const bucket = grid.get(key(gx + gxOff, gy + gyOff));
        if (!bucket) continue;
        for (const j of bucket) {
          if (j === i) continue;
          const other = segs[j];
          if (other.places[0] === e.places[0]) continue;
          const ddx = mx - mxA[j];
          const ddy = my - myA[j];
          if (ddx * ddx + ddy * ddy > lim) continue;
          const dot = Math.abs(ux[i] * ux[j] + uy[i] * uy[j]);
          if (dot < 0.45) continue;
          const d = pointSegDist(mx, my, other);
          if (!weldMatch(d, dot)) continue;
          if (d < best) {
            best = d;
            who = other.places[0];
          }
        }
      }
    }
    if (who) {
      mate[i] = who;
      any = true;
    }
  }
  if (!any) return segs;
  return segs.map((s, i) => (mate[i] ? { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, places: [s.places[0], mate[i]!] } : s));
}

/**
 * The rest of a land border can sit further apart than the traces joined above.
 * Remember the neighbour so a merged state does not keep a coast down that gap,
 * and so two states are not drawn with a black line between them. Only a place
 * that already shares some of the border counts, so a strait is not one.
 */
function markBeside(segs: Seg[]): void {
  const BESIDE = 16;
  const neigh = new Map<string, Set<string>>();
  const ext = new Map<string, number[]>();
  for (let i = 0; i < segs.length; i++) {
    const p = segs[i].places;
    if (p.length === 1) {
      const list = ext.get(p[0]);
      if (list) list.push(i);
      else ext.set(p[0], [i]);
    } else {
      const add = (a: string, b: string) => {
        let s = neigh.get(a);
        if (!s) neigh.set(a, (s = new Set()));
        s.add(b);
      };
      add(p[0], p[1]);
      add(p[1], p[0]);
    }
  }
  const cell = 8;
  const ck = (x: number, y: number) => (x + 4000) * 10000 + (y + 4000);
  const besideD = new Float64Array(segs.length);
  besideD.fill(Infinity);
  const lim = BESIDE * BESIDE;
  for (const [id, nbs] of neigh) {
    const mine = ext.get(id);
    if (!mine) continue;
    for (const nb of nbs) {
      const theirs = ext.get(nb);
      if (!theirs) continue;
      const grid = new Map<number, number[]>();
      const mxA = new Float64Array(theirs.length);
      const myA = new Float64Array(theirs.length);
      const uxA = new Float64Array(theirs.length);
      const uyA = new Float64Array(theirs.length);
      for (let t = 0; t < theirs.length; t++) {
        const e = segs[theirs[t]];
        const dx = e.x2 - e.x1;
        const dy = e.y2 - e.y1;
        const len = Math.hypot(dx, dy) || 1;
        uxA[t] = dx / len;
        uyA[t] = dy / len;
        mxA[t] = (e.x1 + e.x2) / 2;
        myA[t] = (e.y1 + e.y2) / 2;
        const k = ck(Math.floor(mxA[t] / cell), Math.floor(myA[t] / cell));
        const bucket = grid.get(k);
        if (bucket) bucket.push(t);
        else grid.set(k, [t]);
      }
      for (const i of mine) {
        const e = segs[i];
        if (e.beside === nb) continue;
        const mx = (e.x1 + e.x2) / 2;
        const my = (e.y1 + e.y2) / 2;
        const gx = Math.floor(mx / cell);
        const gy = Math.floor(my / cell);
        const dx = e.x2 - e.x1;
        const dy = e.y2 - e.y1;
        const ul = Math.hypot(dx, dy) || 1;
        const ux = dx / ul;
        const uy = dy / ul;
        let best = besideD[i];
        let hit = false;
        for (let oy = -2; oy <= 2; oy++) {
          for (let ox = -2; ox <= 2; ox++) {
            const bucket = grid.get(ck(gx + ox, gy + oy));
            if (!bucket) continue;
            for (const t of bucket) {
              if (Math.abs(ux * uxA[t] + uy * uyA[t]) < 0.5) continue;
              const ddx = mx - mxA[t];
              const ddy = my - myA[t];
              if (ddx * ddx + ddy * ddy > lim) continue;
              const d = pointSegDist(mx, my, segs[theirs[t]]);
              if (d < best && d < BESIDE) {
                best = d;
                hit = true;
              }
            }
          }
        }
        if (hit) {
          e.beside = nb;
          besideD[i] = best;
        }
      }
    }
  }
}

/**
 * A long land border was often one straight edge on one side and the same line
 * split into pieces on the other, so the mesh never saw a shared edge and drew
 * both traces as coast. Where a vertex already lies on the other place's edge,
 * it is inserted there. The shapes do not move, a strait is not a border, and
 * the mesh then follows that line the way a US county line is one arc.
 */
interface Pt {
  x: number;
  y: number;
}
interface EdgeRef {
  r: number;
  i: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  mx: number;
  my: number;
  ux: number;
  uy: number;
}

function ringEdges(ring: Pt[], r: number): EdgeRef[] {
  const out: EdgeRef[] = [];
  const n = ring.length;
  if (n < 3) return out;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    out.push({ r, i, ax: a.x, ay: a.y, bx: b.x, by: b.y, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, ux: dx / len, uy: dy / len });
  }
  return out;
}

const CELL = 12;
const cellKey = (x: number, y: number) => (Math.round(x / CELL) + 8000) * 40000 + (Math.round(y / CELL) + 8000);

/** A vertex of one place that already lies on another's edge is that edge's missing point.
 *  Inserting it makes the two outlines share the edge, the way a US county line is one arc.
 *  Only a point that is already on the line (not a strait) is inserted, so nothing moves. */
function splitCollinear(rings: Pt[][][]): void {
  const edges: EdgeRef[] = [];
  const owner: number[] = [];
  rings.forEach((rs, p) => {
    rs.forEach((ring, r) => {
      for (const e of ringEdges(ring, r)) {
        if (Math.hypot(e.bx - e.ax, e.by - e.ay) < 6) continue;
        edges.push(e);
        owner.push(p);
      }
    });
  });
  const grid = new Map<number, number[]>();
  const stampAt = (e: EdgeRef, ei: number) => {
    const n = Math.max(1, Math.ceil(Math.hypot(e.bx - e.ax, e.by - e.ay) / CELL));
    let prev = -1;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const k = cellKey(e.ax + (e.bx - e.ax) * t, e.ay + (e.by - e.ay) * t);
      if (k === prev) continue;
      prev = k;
      const b = grid.get(k);
      if (b) {
        if (b[b.length - 1] !== ei) b.push(ei);
      } else grid.set(k, [ei]);
    }
  };
  edges.forEach(stampAt);
  const seen = new Uint32Array(edges.length);
  let stamp = 1;
  const splits = new Map<string, { t: number; x: number; y: number }[]>();
  const add = (p: number, r: number, i: number, t: number, x: number, y: number) => {
    const key = `${p}|${r}|${i}`;
    const list = splits.get(key);
    const sp = { t, x, y };
    if (list) list.push(sp);
    else splits.set(key, [sp]);
  };
  for (let p = 0; p < rings.length; p++) {
    for (let r = 0; r < rings[p].length; r++) {
      const ring = rings[p][r];
      for (const v of ring) {
        const gx = Math.round(v.x / CELL);
        const gy = Math.round(v.y / CELL);
        if (++stamp === 0xffffffff) { seen.fill(0); stamp = 1; }
        let best: { ei: number; t: number; d: number } | null = null;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const bucket = grid.get((gx + ox + 8000) * 40000 + (gy + oy + 8000));
            if (!bucket) continue;
            for (const ei of bucket) {
              if (seen[ei] === stamp) continue;
              seen[ei] = stamp;
              if (owner[ei] === p) continue;
              const e = edges[ei];
              const vx = e.bx - e.ax;
              const vy = e.by - e.ay;
              const l2 = vx * vx + vy * vy || 1;
              let t = ((v.x - e.ax) * vx + (v.y - e.ay) * vy) / l2;
              if (t <= 0.004 || t >= 0.996) continue;
              const x = e.ax + t * vx;
              const y = e.ay + t * vy;
              const d = Math.hypot(v.x - x, v.y - y);
              if (d > 0.25) continue;
              if (!best || d < best.d) best = { ei, t, d };
            }
          }
        }
        if (!best) continue;
        const e = edges[best.ei];
        if (Math.hypot(v.x - e.ax, v.y - e.ay) < 0.2 || Math.hypot(v.x - e.bx, v.y - e.by) < 0.2) continue;
        add(owner[best.ei], edges[best.ei].r, edges[best.ei].i, best.t, v.x, v.y);
      }
    }
  }
  if (!splits.size) return;
  const byRing = new Map<string, Map<number, { t: number; x: number; y: number }[]>>();
  for (const [key, list] of splits) {
    const [p, r, i] = key.split("|");
    const rk = `${p}|${r}`;
    let m = byRing.get(rk);
    if (!m) byRing.set(rk, (m = new Map()));
    m.set(Number(i), list);
  }
  for (const [rk, m] of byRing) {
    const [ps, rs] = rk.split("|").map(Number);
    const ring = rings[ps][rs];
    const n = ring.length;
    const out: Pt[] = [];
    for (let i = 0; i < n; i++) {
      const last = out[out.length - 1];
      if (!last || Math.hypot(last.x - ring[i].x, last.y - ring[i].y) > 0.05) out.push(ring[i]);
      const list = m.get(i);
      if (!list) continue;
      list.sort((a, b) => a.t - b.t);
      for (const s of list) {
        const prev = out[out.length - 1];
        const nxt = ring[(i + 1) % n];
        if (Math.hypot(prev.x - s.x, prev.y - s.y) < 0.15) continue;
        if (Math.hypot(nxt.x - s.x, nxt.y - s.y) < 0.15) continue;
        out.push({ x: s.x, y: s.y });
      }
    }
    if (out.length >= 3) rings[ps][rs] = out;
  }
}

export function rebuildPlaces(places: readonly PlaceRings[]): PlaceRings[] {
  const closed: boolean[][] = [];
  const rings: Pt[][][] = places.map((p) => {
    const flags: boolean[] = [];
    const rs = p.rings.map((ring) => {
      const n = ring.length >> 1;
      const isClosed = n >= 2 && ring[0] === ring[n * 2 - 2] && ring[1] === ring[n * 2 - 1];
      flags.push(isClosed);
      const count = isClosed ? n - 1 : n;
      const pts: Pt[] = [];
      for (let i = 0; i < count; i++) pts.push({ x: ring[i * 2] / 10, y: ring[i * 2 + 1] / 10 });
      return pts;
    });
    closed.push(flags);
    return rs;
  });
  splitCollinear(rings);
  return places.map((p, pi) => ({
    id: p.id,
    rings: rings[pi].map((pts, ri) => {
      const flat: number[] = [];
      for (const pt of pts) flat.push(Math.round(pt.x * 10), Math.round(pt.y * 10));
      if (closed[pi][ri] && flat.length >= 2) flat.push(flat[0], flat[1]);
      return flat;
    }),
  }));
}

/** Polylines for a set of mesh edges, in map units, chained the way a TopoJSON arc is. */
export function segPolylines(segs: readonly Seg[]): number[][] {
  if (!segs.length) return [];
  const key = (x: number, y: number) => `${Math.round(x * 10)}:${Math.round(y * 10)}`;
  const at = new Map<string, number[]>();
  const add = (k: string, i: number) => {
    const list = at.get(k);
    if (list) list.push(i);
    else at.set(k, [i]);
  };
  segs.forEach((s, i) => {
    add(key(s.x1, s.y1), i);
    add(key(s.x2, s.y2), i);
  });
  const used = new Uint8Array(segs.length);
  const take = (k: string): number => {
    const list = at.get(k);
    if (!list) return -1;
    for (const i of list) if (!used[i]) return i;
    return -1;
  };
  const round = (n: number) => Math.round(n * 100) / 100;
  const out: number[][] = [];
  for (let start = 0; start < segs.length; start++) {
    if (used[start]) continue;
    used[start] = 1;
    const back: { x: number; y: number }[] = [];
    let k = key(segs[start].x1, segs[start].y1);
    for (let guard = 0; guard < segs.length; guard++) {
      const n = take(k);
      if (n < 0) break;
      used[n] = 1;
      const s = segs[n];
      const k1 = key(s.x1, s.y1);
      if (k1 === k) {
        back.push({ x: s.x2, y: s.y2 });
        k = key(s.x2, s.y2);
      } else {
        back.push({ x: s.x1, y: s.y1 });
        k = k1;
      }
    }
    const chain = back.reverse();
    chain.push({ x: segs[start].x1, y: segs[start].y1 }, { x: segs[start].x2, y: segs[start].y2 });
    k = key(segs[start].x2, segs[start].y2);
    for (let guard = 0; guard < segs.length; guard++) {
      const n = take(k);
      if (n < 0) break;
      used[n] = 1;
      const s = segs[n];
      const k1 = key(s.x1, s.y1);
      if (k1 === k) {
        chain.push({ x: s.x2, y: s.y2 });
        k = key(s.x2, s.y2);
      } else {
        chain.push({ x: s.x1, y: s.y1 });
        k = k1;
      }
    }
    const flat: number[] = [];
    for (const p of chain) flat.push(round(p.x), round(p.y));
    out.push(flat);
  }
  return out;
}

export function meshFromPlaces(places: readonly PlaceRings[], skip?: ReadonlySet<string>): Seg[] {
  const map = new Map<string, Seg>();
  for (const p of places) {
    if (skip?.has(p.id)) continue;
    for (const ring of p.rings) {
      const n = ring.length >> 1;
      if (n < 2) continue;
      const closed = ring[0] === ring[n * 2 - 2] && ring[1] === ring[n * 2 - 1];
      const count = closed ? n - 1 : n;
      if (count < 2) continue;
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count;
        let ax = ring[i * 2];
        let ay = ring[i * 2 + 1];
        let bx = ring[j * 2];
        let by = ring[j * 2 + 1];
        if (ax === bx && ay === by) continue;
        let key: string;
        if (ax < bx || (ax === bx && ay <= by)) key = `${ax},${ay}|${bx},${by}`;
        else {
          key = `${bx},${by}|${ax},${ay}`;
          const tx = ax;
          ax = bx;
          bx = tx;
          const ty = ay;
          ay = by;
          by = ty;
        }
        const hit = map.get(key);
        if (!hit) map.set(key, { x1: ax / 10, y1: ay / 10, x2: bx / 10, y2: by / 10, places: [p.id] });
        else if (hit.places.length < 2 && hit.places[0] !== p.id) hit.places.push(p.id);
      }
    }
  }
  const segs = weldNear([...map.values()]);
  markBeside(segs);
  return segs;
}

/**
 * State borders and coast, matching `editedStateLines` / `seaLines`.
 * `sea`: land in no state is water, so an edge against it is coast, not a border.
 */
export function classifyMesh(edges: readonly Seg[], owner: (id: string) => string, sea: boolean): { borders: Seg[]; coast: Seg[] } {
  const borders: Seg[] = [];
  const coast: Seg[] = [];
  for (const e of edges) {
    const oa = owner(e.places[0]) || "";
    const other = e.places[1];
    const ob = other ? owner(other) || "" : null;
    if (ob === null) {
      // a second trace of a border this place already shares with a neighbour
      if (e.beside) {
        const on = owner(e.beside) || "";
        if (oa === on) continue;
        if ((oa && on) || !sea) borders.push(e);
        else if (oa) coast.push(e);
        continue;
      }
      if (!sea || oa) coast.push(e);
      continue;
    }
    if (oa === ob) continue;
    if (!sea) borders.push(e);
    else if (oa && ob) borders.push(e);
    else coast.push(e);
  }
  return { borders, coast };
}

/** The outline of one owner: every edge with that owner on exactly one side. */
export function outlineMesh(edges: readonly Seg[], owner: (id: string) => string, id: string): Seg[] {
  const out: Seg[] = [];
  for (const e of edges) {
    const oa = owner(e.places[0]) || "";
    const other = e.places[1];
    const ob = other ? owner(other) || "" : null;
    if (ob === null && e.beside && (owner(e.beside) || "") === oa) continue;
    if ((oa === id) !== (ob === id)) out.push(e);
  }
  return out;
}
