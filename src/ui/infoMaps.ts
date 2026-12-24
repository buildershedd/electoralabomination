// What the infobox's American maps share (Infobox.tsx): a place whose districts each elect somebody
// (Maine and Nebraska's electors, the House) painted by district, with the lines between districts and
// none of the county or precinct lines its shapes are made of; and the figures, each where its place is
// widest, or called out at the side where it's too narrow.
import type { GeoData } from "../engine/geo.ts";
import type { Plan } from "../engine/redistrict.ts";
import { districtLines } from "./districtLines.ts";
import { planPieces } from "./mapdraw.ts";

const lineCache = new WeakMap<Plan, Path2D>();
/** the lines between a plan's districts, in map units */
function linesOf(geo: GeoData, plan: Plan): Path2D {
  let path = lineCache.get(plan);
  if (!path) {
    lineCache.set(plan, (path = new Path2D()));
    for (const l of districtLines(geo, plan)) {
      path.moveTo(l[0], l[1]);
      for (let i = 2; i < l.length; i += 2) path.lineTo(l[i], l[i + 1]);
    }
  }
  return path;
}

/** A place painted by district: its land per colour (one path a colour, so no seams show between the
 *  counties of one), and the lines between its districts. Null when the plan holds land these maps
 *  don't draw (a place joined with another country's). */
export interface Split { fills: Map<string, Path2D>; lines: Path2D }
export function splitPlace(geo: GeoData, plan: Plan, colour: (district: number) => string): Split | null {
  if (plan.county.some((c) => c < 0 || c >= geo.counties.length)) return null;
  const fills = new Map<string, Path2D>();
  for (const pc of planPieces(geo, plan)) {
    const c = colour(pc.district);
    let p = fills.get(c);
    if (!p) fills.set(c, (p = new Path2D()));
    p.addPath(pc.path);
  }
  return { fills, lines: linesOf(geo, plan) };
}

export interface Figure {
  n: number;
  /** the middle of its place where that's widest, and how wide it is there, in the picture's pixels */
  x: number;
  y: number;
  d: number;
  fill: string;
}

/** picture pixels → the scratch canvas's, which measures places */
const FINE = 2;
let scratch: CanvasRenderingContext2D | null = null;
/** Where a place is widest: the middle of the biggest circle that fits inside it (of those about as big,
 *  the one nearest the place's own middle). `box` is its box in the picture's pixels; `draw` fills it on
 *  a context set to those pixels. */
export function widest(box: readonly [number, number, number, number], draw: (c: CanvasRenderingContext2D) => void): { x: number; y: number; d: number } | null {
  const x0 = Math.floor(box[0]) - 1, y0 = Math.floor(box[1]) - 1;
  const w = Math.ceil((box[2] - x0 + 1) * FINE), h = Math.ceil((box[3] - y0 + 1) * FINE);
  if (!(w > 0 && h > 0 && w < 4000 && h < 4000)) return null;
  scratch ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!scratch) return null;
  scratch.canvas.width = w;
  scratch.canvas.height = h;
  scratch.setTransform(FINE, 0, 0, FINE, -x0 * FINE, -y0 * FINE);
  scratch.fillStyle = "#000";
  draw(scratch);
  const px = scratch.getImageData(0, 0, w, h).data;
  // how far each pixel inside is from the outside (two sweeps)
  const far = new Float32Array(w * h);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : far[y * w + x]);
  let n = 0, mx = 0, my = 0, best = 0;
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      if (px[i * 4 + 3] < 128) continue;
      n++;
      mx += x;
      my += y;
      far[i] = Math.min(at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + Math.SQRT2, at(x + 1, y - 1) + Math.SQRT2);
    }
  if (!n) return null;
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (!far[i]) continue;
      far[i] = Math.min(far[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + Math.SQRT2, at(x - 1, y + 1) + Math.SQRT2);
      if (far[i] > best) best = far[i];
    }
  mx /= n;
  my /= n;
  let bx = mx, by = my, near = Infinity;
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      if (far[i] < best * 0.88) continue;
      const q = (x - mx) ** 2 + (y - my) ** 2;
      if (q < near) [near, bx, by] = [q, x, y];
    }
  return { x: x0 + (bx + 0.5) / FINE, y: y0 + (by + 0.5) / FINE, d: (2 * best - 1) / FINE };
}

/** black or white, whichever reads on a colour */
function ink(hex: string): string {
  const h = hex.replace("#", "");
  const n = Number.parseInt(h.length === 3 ? [...h].map((c) => c + c).join("") : h.slice(0, 6), 16);
  return !Number.isFinite(n) || 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) > 160 ? "#202122" : "#ffffff";
}
const FONT = "Helvetica, Arial, sans-serif";
/** the size a figure has room for on its place; 0 when it's too narrow. (A bold digit is 0.56 of its
 *  size wide and 0.72 high: this is the size whose corners stay in the circle.) */
function sizeOf(f: Figure): number {
  const size = Math.min(12, Math.floor(f.d / Math.hypot(0.56 * String(f.n).length, 0.72)));
  return size < 8 ? 0 : size;
}
/** All of a W × H picture but the figures on it, to clip the lines between districts to: a figure
 *  stands on its place's colours, with no line through it. */
export function besideFigures(W: number, H: number, figures: readonly Figure[]): Path2D {
  const p = new Path2D();
  p.rect(0, 0, W, H);
  for (const f of figures) {
    const size = sizeOf(f);
    if (!size) continue;
    const w = 0.56 * size * String(f.n).length + 2, h = 0.72 * size + 2;
    p.rect(f.x - w / 2, f.y - h / 2, w, h);
  }
  return p;
}
/** Room for a small figure in the open sea right by a place (the picture is see-through there). */
function openWater(x: CanvasRenderingContext2D, W: number, H: number, f: Figure): [number, number] | null {
  const k = x.getTransform().a;
  const w = 5 * String(f.n).length + 2, h = 9;
  for (let r = 4; r < 16; r++)
    for (const [cx, cy] of [[f.x + r + w / 2, f.y], [f.x - r - w / 2, f.y], [f.x, f.y - r - h / 2], [f.x, f.y + r + h / 2]]) {
      if (cx < w / 2 || cy < h / 2 || cx > W - w / 2 || cy > H - h / 2) continue;
      const px = x.getImageData(Math.round((cx - w / 2) * k), Math.round((cy - h / 2) * k), Math.round(w * k), Math.round(h * k)).data;
      let i = 3;
      while (i < px.length && px[i] === 0) i += 4;
      if (i >= px.length) return [cx, cy];
    }
  return null;
}
/** The figures on a W × H map (the context in its pixels): on their places where they fit; where they
 *  don't, called out down the right side, or, on the left half of the map (Hawaii), beside the place. */
export function drawFigures(x: CanvasRenderingContext2D, W: number, H: number, figures: readonly Figure[]): void {
  x.textAlign = "center";
  x.textBaseline = "middle";
  const small: Figure[] = [];
  for (const f of figures) {
    const size = sizeOf(f);
    if (!size) {
      small.push(f);
      continue;
    }
    x.font = `700 ${size}px ${FONT}`;
    x.fillStyle = ink(f.fill);
    x.fillText(String(f.n), f.x, f.y);
  }
  // off the land they're in the infobox's own text colour (it can follow a dark theme)
  const text = getComputedStyle(x.canvas).color;
  x.font = `700 9px ${FONT}`;
  x.fillStyle = text;
  const out: Figure[] = [];
  for (const f of small) {
    const at = f.x < W / 2 ? openWater(x, W, H, f) : null;
    if (at) x.fillText(String(f.n), at[0], at[1]);
    else out.push(f);
  }
  out.sort((a, b) => a.y - b.y);
  let stack = 8;
  x.lineWidth = 1;
  x.strokeStyle = text;
  x.textAlign = "left";
  for (const f of out) {
    const y = Math.max(stack, Math.min(H - 6, f.y));
    stack = y + 11;
    x.beginPath();
    x.moveTo(f.x, f.y);
    x.lineTo(W - 22, y);
    x.stroke();
    x.fillText(String(f.n), W - 20, y);
  }
}
