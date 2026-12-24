import type { MapLook } from "../theme/themes.ts";
import { rgbOf } from "../theme/themes.ts";

export interface MapItem {
  path: Path2D;
  fill: string | ((ctx: CanvasRenderingContext2D) => string | CanvasPattern);
  /** id used for picking and for border detection; -1 = not pickable */
  id: number;
  /** clip these shapes to a land outline (expanded districts, whose cells would otherwise spill) */
  clip?: Path2D;
}

export type Rect = [number, number, number, number];

export interface MapMark {
  x: number;
  y: number;
  name: string;
  /** 0 the largest cities … 2 smaller cities, 3 towns */
  tier: 0 | 1 | 2 | 3;
  /** order of importance within its tier (0 first) */
  rank: number;
}
/** Reference layer. Coordinates are map units. Not pickable. */
export interface MapOverlay {
  /** trunk, major and minor roads, each one path */
  roads: [Path2D, Path2D, Path2D] | null;
  cities: MapMark[];
  towns: MapMark[];
  ink: string;
  halo: string;
  dark: boolean;
}

const textureCache = new Map<string, HTMLCanvasElement>();
/** a small repeating tile for a texture */
export function textureTile(t: NonNullable<MapLook["texture"]>, dpr: number): HTMLCanvasElement {
  const key = `${t.kind}|${t.color}|${t.size}|${dpr}`;
  const hit = textureCache.get(key);
  if (hit) return hit;
  const n = Math.max(2, Math.round((t.size ?? (t.kind === "paper" ? 64 : 4)) * dpr));
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d")!;
  g.fillStyle = t.color;
  g.strokeStyle = t.color;
  if (t.kind === "halftone") {
    // a print screen: a dot in each cell, offset on alternate rows
    const r = n * 0.28;
    for (const [x, y] of [[n / 4, n / 4], [(3 * n) / 4, (3 * n) / 4]]) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  } else if (t.kind === "scanlines") {
    g.fillRect(0, n - Math.max(1, Math.round(dpr)), n, Math.max(1, Math.round(dpr)));
  } else if (t.kind === "grid") {
    g.fillRect(0, 0, n, Math.max(1, Math.round(dpr * 0.75)));
    g.fillRect(0, 0, Math.max(1, Math.round(dpr * 0.75)), n);
  } else if (t.kind === "hatch") {
    // crayon strokes: diagonal lines of uneven weight
    g.lineWidth = Math.max(1, dpr * 0.9);
    for (const o of [-n, 0, n]) {
      g.beginPath();
      g.moveTo(o, n);
      g.lineTo(o + n, 0);
      g.stroke();
    }
  } else {
    // paper grain: scattered specks (a fixed seed, so it doesn't crawl between paints)
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n * n * 0.18; i++) g.fillRect(Math.floor(rnd() * n), Math.floor(rnd() * n), 1, 1);
  }
  textureCache.set(key, c);
  return c;
}

/** rgba() of a colour at an alpha */
export function withAlpha(c: string, a: number) {
  const [r, g, b] = rgbOf(c);
  return `rgba(${r},${g},${b},${a})`;
}

/** When each tier of place shows its symbol and its name (screen px per map unit). */
const PLACE = [
  { dot: 0, label: 0.32, r: 3.6, font: 600, size: 13 },
  { dot: 0.55, label: 0.85, r: 2.9, font: 500, size: 12 },
  { dot: 0.95, label: 1.4, r: 2.4, font: 400, size: 11 },
  { dot: 1.7, label: 2.6, r: 1.8, font: 400, size: 10.5 },
] as const;

/**
 * Cities and towns: a symbol sized by tier (the largest a ringed dot), and a name with a halo,
 * placed right, left, above or below its symbol, wherever it hits no other name or symbol;
 * names that fit nowhere are left out. The most important places are placed first. With gate off,
 * every mark given is drawn (the caller chose them for the zoom), as the flat and globe views do.
 */
export function drawOverlay(g: CanvasRenderingContext2D, ov: MapOverlay | null | undefined, s: number, view: Rect, onLand?: (x: number, y: number) => boolean, gate = true) {
  if (!ov || s <= 0) return;
  const [x0, y0, x1, y1] = view;
  const pad = 6 / s;
  const marks = [...ov.cities, ...ov.towns]
    .filter((m) => (!gate || s >= PLACE[m.tier].dot) && m.x >= x0 - pad && m.x <= x1 + pad && m.y >= y0 - pad && m.y <= y1 + pad && (!onLand || onLand(m.x, m.y)))
    .sort((a, b) => a.tier - b.tier || a.rank - b.rank);
  if (!marks.length) return;
  const font = typeof document !== "undefined" ? getComputedStyle(document.body).fontFamily || "sans-serif" : "sans-serif";
  type Box = [number, number, number, number];
  const boxes: Box[] = [];
  const hits = (b: Box) => {
    for (const o of boxes) if (b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]) return true;
    return false;
  };
  // symbols shrink a little on a small map
  const k = Math.min(1.15, Math.max(0.8, 0.7 + 0.3 * (s / 0.8)));
  // every symbol claims its own space first, so a name never covers another place
  for (const m of marks) {
    const r = (PLACE[m.tier].r * k + 1.5) / s;
    boxes.push([m.x - r, m.y - r, m.x + r, m.y + r]);
  }
  g.save();
  g.lineJoin = "round";
  g.miterLimit = 2;
  // symbols: ink with a halo ring; the largest cities a ring round a dot
  for (const m of marks) {
    const r = (PLACE[m.tier].r * k) / s;
    g.beginPath();
    g.arc(m.x, m.y, r + 1.3 / s, 0, Math.PI * 2);
    g.fillStyle = ov.halo;
    g.fill();
    g.beginPath();
    g.arc(m.x, m.y, r, 0, Math.PI * 2);
    g.fillStyle = ov.ink;
    g.fill();
    if (m.tier === 0) {
      g.beginPath();
      g.arc(m.x, m.y, r * 0.5, 0, Math.PI * 2);
      g.fillStyle = ov.halo;
      g.fill();
    }
  }
  // names
  g.textBaseline = "middle";
  for (const m of marks) {
    const t = PLACE[m.tier];
    if ((gate && s < t.label) || !m.name) continue;
    const size = t.size / s;
    g.font = `${t.font} ${size}px ${font}`;
    const w = g.measureText(m.name).width;
    const h = size * 1.15;
    const gapx = (t.r * k + 3.5) / s;
    const gapy = (t.r * k + 2) / s;
    const tries: [number, number, CanvasTextAlign, Box][] = [
      [m.x + gapx, m.y, "left", [m.x + gapx, m.y - h / 2, m.x + gapx + w, m.y + h / 2]],
      [m.x - gapx, m.y, "right", [m.x - gapx - w, m.y - h / 2, m.x - gapx, m.y + h / 2]],
      [m.x, m.y - gapy - h / 2, "center", [m.x - w / 2, m.y - gapy - h, m.x + w / 2, m.y - gapy]],
      [m.x, m.y + gapy + h / 2, "center", [m.x - w / 2, m.y + gapy, m.x + w / 2, m.y + gapy + h]],
    ];
    const room = 2 / s;
    for (const [tx, ty, align, b] of tries) {
      if (b[0] < x0 + room || b[2] > x1 - room || b[1] < y0 + room || b[3] > y1 - room) continue;
      const grown: Box = [b[0] - room, b[1] - room, b[2] + room, b[3] + room];
      if (hits(grown)) continue;
      boxes.push(grown);
      g.textAlign = align;
      g.lineWidth = (m.tier === 3 ? 2.6 : 3.2) / s;
      g.strokeStyle = ov.halo;
      g.strokeText(m.name, tx, ty);
      g.fillStyle = ov.ink;
      g.fillText(m.name, tx, ty);
      break;
    }
  }
  g.restore();
}
