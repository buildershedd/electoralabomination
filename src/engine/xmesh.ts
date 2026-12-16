/**
 * Borders for the expanded map, by the same rule as the US county mesh.
 * A line is a state border where two places share an edge and different owners
 * hold them, and a coast where an edge has land on only one side. An edge
 * between two places with the same owner (countries merged into one state) is
 * not a border. The US gets this from TopoJSON arcs; these places already share
 * the vertices of their outlines, so the arcs are matched here.
 */

export interface Seg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** The one or two places this edge belongs to. */
  places: string[];
}

interface PlaceRings {
  id: string;
  rings: number[][];
}

/** Islands drawn as a coloured mark. They are too small for a border line, as on the US map. */
const SPECKS = new Set(["GU", "AS", "AN", "BB", "DM", "GD", "KN", "LC", "VC"]);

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
  return [...map.values()];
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
    if ((oa === id) !== (ob === id)) out.push(e);
  }
  return out;
}
