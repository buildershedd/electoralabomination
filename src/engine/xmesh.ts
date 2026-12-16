/**
 * Borders for the expanded map, by the same rule as the US county mesh.
 * A line is a state border where two places share an edge and different owners
 * hold them, and a coast where an edge has land on only one side. An edge
 * between two places with the same owner (countries merged into one state) is
 * not a border. The US gets this from TopoJSON arcs. These outlines share some
 * vertices exactly; the rest of a land border was traced twice, a short
 * distance apart, and those pairs are one edge here too.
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

/** Called once with the expanded-map outlines. */
export function setExpandedPlaces(places: readonly PlaceRings[]): void {
  cached = meshFromPlaces(places, SPECKS);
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
