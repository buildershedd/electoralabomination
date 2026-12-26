// The map as coloured shapes for a front that only fills polygons (native/windows). The shapes and their lines are
// sent when the key changes; the colours every time. The same building as native/linux/src/map.c.

export interface MapDeps {
  results: () => any;
  state: () => { expanded?: boolean };
  seatResults: () => any[];
  seatLand: (id: string) => any;
  worldMap: () => any[] | null;
  geometry: () => any;
  countyColors: () => number[];
  mapPlaces: () => [string, string][];
}

type Rings = number[][];
interface Piece { place: string; color: string; rings: Rings; within: number }

const TILE = [0.86, 0.85, 0.83];
/** the places far from their country's mainland, drawn in a row under it (France's overseas regions) */
const AWAY = ["FRGP", "FRMQ", "FRGF", "FRRE", "FRYT"];

export function shade(parties: any[], winner: number, margin: number): string {
  let c = TILE;
  if (winner >= 0 && winner < parties.length) {
    const v = parseInt(String(parties[winner].color).slice(1), 16);
    const f = 0.3 + 0.7 * Math.min(1, margin / 0.35);
    c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x, i) => TILE[i] + (x / 255 - TILE[i]) * f);
  }
  return "#" + c.map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("");
}

type Box = [number, number, number, number];
const emptyBox = (): Box => [Infinity, Infinity, -Infinity, -Infinity];
function grow(b: Box, rings: Rings) {
  for (const r of rings)
    for (let i = 0; i < r.length; i += 2) {
      b[0] = Math.min(b[0], r[i]); b[2] = Math.max(b[2], r[i]);
      b[1] = Math.min(b[1], r[i + 1]); b[3] = Math.max(b[3], r[i + 1]);
    }
}
const moved = (rings: Rings, kx: number, ky: number, tx: number, ty: number): Rings =>
  rings.map((r) => r.map((v, i) => Math.round((i % 2 ? v * ky + ty : v * kx + tx) * 1000) / 1000));
const cosDeg = (d: number) => Math.cos((d * Math.PI) / 180);

interface Built { pieces: Piece[]; lines: Rings; within: Rings[] }

/** each real constituency, placed by longitude and latitude and kept within its place */
function seats(d: MapDeps, places: any[], parties: any[]): Built {
  const out: Built = { pieces: [], lines: [], within: [] };
  const parts: { from: number; to: number; within: number; lines: Rings; away: number }[] = [];
  for (const place of places) {
    const land = d.seatLand(place.place);
    if (!land) continue;
    const part = { from: out.pieces.length, to: 0, within: -1, lines: moved(land.lines, 1, -1, 0, 0), away: AWAY.indexOf(place.place) };
    if (land.within) part.within = out.within.push(moved(land.within, 1, -1, 0, 0)) - 1;
    (land.seats as Rings[]).forEach((rings, i) => {
      out.pieces.push({ place: place.place, color: shade(parties, place.results[2 * i], place.results[2 * i + 1]), rings: moved(rings, 1, -1, 0, 0), within: part.within });
    });
    part.to = out.pieces.length;
    parts.push(part);
  }
  // degrees of longitude are narrower than degrees of latitude: by each part's middle latitude. The mainland
  // shares one, so its places still meet
  const main = emptyBox();
  for (const p of parts) if (p.away < 0) for (let i = p.from; i < p.to; i++) grow(main, out.pieces[i].rings);
  const squeeze = main[3] > main[1] ? cosDeg((main[1] + main[3]) / 2) : 1;
  main[0] *= squeeze; main[2] *= squeeze;
  const side = (main[2] - main[0]) / AWAY.length;
  for (const p of parts) {
    let k = 1, tx = 0, ty = 0, kx = squeeze;
    if (p.away >= 0) {
      const b = emptyBox();
      for (let i = p.from; i < p.to; i++) grow(b, out.pieces[i].rings);
      kx = cosDeg((b[1] + b[3]) / 2);
      k = (0.8 * side) / Math.max((b[2] - b[0]) * kx, b[3] - b[1], 1e-9);
      tx = main[0] + side * (p.away + 0.5) - (k * kx * (b[0] + b[2])) / 2;
      ty = main[3] + side / 2 - (k * (b[1] + b[3])) / 2;
    }
    for (let i = p.from; i < p.to; i++) out.pieces[i].rings = moved(out.pieces[i].rings, k * kx, k, tx, ty);
    if (p.within >= 0) out.within[p.within] = moved(out.within[p.within], k * kx, k, tx, ty);
    out.lines.push(...moved(p.lines, k * kx, k, tx, ty));
  }
  return out;
}

/** regions beyond the US county map: each place's border, by longitude and latitude */
function world(places: any[], parties: any[]): Built {
  const pieces: Piece[] = places.map((p) => ({ place: p.place, color: shade(parties, p.winner, p.margin), rings: moved(p.rings, 1, -1, 0, 0), within: -1 }));
  const b = emptyBox();
  for (const p of pieces) grow(b, p.rings);
  const k = cosDeg(Math.max(-50, Math.min(50, (-b[3] - b[1]) / 2)));
  for (const p of pieces) p.rings = moved(p.rings, k, 1, 0, 0);
  // and their outlines drawn over the fills, closed
  return { pieces, lines: pieces.flatMap((p) => p.rings.map((r) => [...r, r[0], r[1]])), within: [] };
}

/** the county map, and on the Expanded map the other places around it */
function us(d: MapDeps, results: any, expanded: boolean): Built {
  const out: Built = { pieces: [], lines: [], within: [] };
  const g = d.geometry();
  if (!g) return out;
  const parties = results.parties;
  const byId = new Map<string, any>(results.entities.map((e: any) => [e.id, e]));
  const shown = new Map<string, string>(d.mapPlaces());
  const col = d.countyColors();
  const ak = expanded ? g.akMove : null, hi = expanded ? g.hiMove : null;
  g.counties.forEach((county: any, i: number) => {
    const holder = shown.get(g.fipsToId[county.state]);
    if (!holder) return;
    const move = county.state === "02" ? ak : county.state === "15" ? hi : null;
    const rings: Rings = county.polys.flat();
    out.pieces.push({ place: holder, color: shade(parties, col[2 * i], col[2 * i + 1]), rings: move ? moved(rings, move.k, move.k, move.tx, move.ty) : rings, within: -1 });
  });
  for (const x of expanded ? g.expanded : []) {
    const e = byId.get(x.id);
    if (!shown.has(x.id) || !e) continue;
    const w = e.plurality;
    const second = Math.max(0, ...e.shares.filter((_: number, j: number) => j !== w));
    out.pieces.push({ place: x.id, color: shade(parties, w, w >= 0 ? (e.shares[w] - second) / 100 : 0), rings: x.rings, within: -1 });
  }
  if (expanded) {
    out.lines.push(...g.stateLinesNoAK);
    if (ak) out.lines.push(...moved(g.akLines, ak.k, ak.k, ak.tx, ak.ty));
    if (hi) out.lines.push(...moved(g.hiLines, hi.k, hi.k, hi.tx, hi.ty));
  } else out.lines.push(...g.stateLines);
  return out;
}

export function mapShapes(d: MapDeps, have: string) {
  const results = d.results();
  const parties = results.parties;
  const places = d.seatResults();
  let built: Built | null = places.length ? seats(d, places, parties) : null;
  if (!built || !built.pieces.length) {
    const w = d.worldMap();
    built = w ? world(w, parties) : us(d, results, !!d.state().expanded);
  }
  // cheap, and changes whenever the shapes would: how many there are, whose, and where the first and last start
  const first = built.pieces[0], last = built.pieces[built.pieces.length - 1];
  const key = [built.pieces.length, built.lines.length, first?.place, first?.rings[0]?.[0], last?.place, last?.rings[0]?.[0]].join("|");
  const colors = built.pieces.map((p) => p.color);
  if (key === have) return { key, colors };
  return { key, colors, places: built.pieces.map((p) => p.place), polys: built.pieces.map((p) => p.rings), within: built.within, inside: built.pieces.map((p) => p.within), lines: built.lines };
}
