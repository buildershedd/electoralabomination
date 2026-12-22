// The presenters for the canvas picture, painted rather than outlined: soft light and shadow over a
// skull with real proportions, hair laid strand by strand, cloth with folds. The still parts of each
// person (skin, hair, clothes) are painted once on canvases of their own and kept; only the eyes, the
// brows and the mouth change from frame to frame, and those are kept too, a picture per state. Everyone
// is fictional.
//
// Head space: the middle of the face is 0,0; the crown is at y −88, the chin at y 81, the ears near
// x ±57. A bust is drawn in −180,−110 .. 180,310 and a standing figure in 0,0 .. 360,760.
import { CAST, type Cut, type Look, type Member, type Pose } from "../cast.tsx";

type G = CanvasRenderingContext2D;
const P = new Map<string, Path2D>();
const path = (d: string) => {
  let p = P.get(d);
  if (!p) P.set(d, (p = new Path2D(d)));
  return p;
};
const oval = (cx: number, cy: number, rx: number, ry: number, rot = 0) => {
  const p = new Path2D();
  p.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
  return p;
};
const fill = (g: G, d: string | Path2D, c: string | CanvasGradient) => {
  g.fillStyle = c;
  g.fill(typeof d === "string" ? path(d) : d);
};
const line = (g: G, d: string, c: string, w: number) => {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.stroke(path(d));
};
/** draw something and its mirror image across x = 0 */
const both = (g: G, draw: (side: 1 | -1) => void) => {
  draw(1);
  g.save();
  g.scale(-1, 1);
  draw(-1);
  g.restore();
};
const lerp = (p: number, q: number, t: number) => p + (q - p) * t;

// ── colour ───────────────────────────────────────────────────────────────────
type RGB = [number, number, number];
function rgb(c: string): RGB {
  const m = c.match(/^rgb\(([\d.]+),([\d.]+),([\d.]+)\)$/);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  const h = c.replace("#", "");
  const n = h.length === 3 ? h.split("").map((x) => x + x).join("") : h;
  return [parseInt(n.slice(0, 2), 16) || 0, parseInt(n.slice(2, 4), 16) || 0, parseInt(n.slice(4, 6), 16) || 0];
}
const css = (c: RGB) => `rgb(${c.map((v) => Math.round(Math.max(0, Math.min(255, v)))).join(",")})`;
const mix = (a: string, b: string, t: number) => css(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t) as RGB);
const a = (c: string, o: number) => `rgba(${rgb(c).join(",")},${o})`;
const lum = (c: string) => rgb(c).reduce((s, v, i) => s + v * [0.299, 0.587, 0.114][i], 0);
const lite = (c: string, t: number) => mix(c, "#fff4ea", t);
const dim = (c: string, t: number) => mix(c, "#07060c", t);
/** skin in shadow keeps its red longest, whatever its tone */
const shade = (c: string, t: number) => css(rgb(c).map((v, i) => v * (1 - [0.46, 0.66, 0.72][i] * t)) as RGB);

/** a fixed run of random numbers, so everyone looks the same every time they're painted */
function dice(seed: number) {
  let q = seed % 2147483647 || 1;
  return () => (q = (q * 16807) % 2147483647) / 2147483647;
}

// ── soft paint ───────────────────────────────────────────────────────────────
const FAR = 3000;
/** a shape with its edges blurred by `r` units: its shadow, thrown in from off the canvas (which every
 *  browser can do, where canvas blur filters aren't everywhere) */
export function soft(g: G, d: string | Path2D, r: number, color: string) {
  const m = g.getTransform();
  const k = Math.hypot(m.a, m.b);
  g.save();
  g.shadowColor = color;
  g.shadowBlur = Math.min(250, r * 2 * k);
  g.shadowOffsetX = FAR;
  g.shadowOffsetY = 0;
  g.setTransform(new DOMMatrix([m.a, m.b, m.c, m.d, m.e - FAR, m.f]));
  g.fillStyle = "#000";
  g.fill(typeof d === "string" ? path(d) : d);
  g.restore();
}

// ── kept pictures ────────────────────────────────────────────────────────────
/** pixels a unit: enough for the closest shot at twice the picture's size */
const S = 3;
interface Sprite {
  c: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
}
const kept = new Map<string, Sprite>();
/** the set's own light on whoever stands in it: a colour from the left and one from the right */
let lamps: { l: string; r: string; k: string } = { l: "", r: "", k: "" };
export function setLamps(l = "", r = "") {
  if (l !== lamps.l || r !== lamps.r) lamps = { l, r, k: `${l}${r}` };
}
/** paint the lamps over what's drawn already; x0..x1 is the person's width in the picture's own units */
function light(g: G, x0: number, x1: number, y: number, h: number) {
  if (!lamps.k) return;
  g.save();
  g.globalCompositeOperation = "source-atop";
  const l = g.createLinearGradient(x0, 0, x1, 0);
  const clear = (c: string) => c.replace(/[\d.]+\)$/, "0)");
  if (lamps.l) {
    l.addColorStop(0, lamps.l);
    l.addColorStop(0.4, clear(lamps.l));
  }
  if (lamps.r) {
    l.addColorStop(0.6, clear(lamps.r));
    l.addColorStop(1, lamps.r);
  }
  g.fillStyle = l;
  g.fillRect(x0 - 200, y, x1 - x0 + 400, h);
  g.restore();
}
/** A painted part of the head seen a little from the side: its columns slide round an oval skull, so the
 *  features move toward the way it faces and the far cheek narrows. */
function rounded(c: HTMLCanvasElement, x0: number, turn: number): HTMLCanvasElement {
  const o = document.createElement("canvas");
  o.width = c.width;
  o.height = c.height;
  const q = o.getContext("2d")!;
  const R = 68, k = Math.cos(turn), s = Math.sin(turn);
  const f = (x: number) => (Math.abs(x) < R ? x * k + Math.sqrt(R * R - x * x) * 0.82 * s : x * k);
  const step = 2;
  for (let px = 0; px < c.width; px += step) {
    const a0 = f(x0 + px / S), a1 = f(x0 + (px + step) / S);
    if (a1 <= a0) continue;
    q.drawImage(c, px, 0, step, c.height, (a0 - x0) * S, 0, (a1 - a0) * S + 0.7, c.height);
  }
  return o;
}
function sprite(g: G, name: string, x: number, y: number, w: number, h: number, draw: (g: G) => void, turn = 0) {
  const key = `${lamps.k}${name}${turn ? `~${turn}` : ""}`;
  let s = kept.get(key);
  if (s) {
    // the most lately used at the end
    kept.delete(key);
    kept.set(key, s);
  } else {
    const c = document.createElement("canvas");
    c.width = Math.round(w * S);
    c.height = Math.round(h * S);
    const q = c.getContext("2d")!;
    q.scale(S, S);
    q.translate(-x, -y);
    draw(q);
    s = { c: turn ? rounded(c, x, turn * 0.24) : c, x, y, w, h };
    kept.set(key, s);
    if (kept.size > 220) kept.delete(kept.keys().next().value!);
  }
  g.drawImage(s.c, s.x, s.y, s.w, s.h);
}
const ids = new WeakMap<Look, string>();
const idOf = (m: Look) => {
  let k = ids.get(m);
  if (!k) ids.set(m, (k = [m.gender, m.skin, m.hair, m.suit, m.accent, m.style, m.cut, m.outfit, m.glasses, m.beard, m.years, m.eyes, m.lips, m.shell, JSON.stringify(m.shape ?? 0)].join("|")));
  return k;
};

export interface FaceState {
  /** 0..1 how open the talking mouth is (−1: not talking) */
  talk: number;
  mouth: "talk" | "o" | "smile";
  /** seconds into a sweat drip loop, or −1 */
  sweat: number;
  brows: number;
  blink: number;
  /** where the eyes look: −1 left .. 1 right */
  look?: number;
  /** which way the head is turned: −1 left .. 1 right (about 14 degrees) */
  turn?: number;
}
export const QUIET: FaceState = { talk: -1, mouth: "talk", sweat: -1, brows: 0, blink: 1 };

/** an uploaded picture used as a presenter's head: cropped like a portrait into the head's oval */
export type Photo = HTMLImageElement;
export function photoHead(g: G, im: Photo, s: FaceState) {
  const w = im.naturalWidth, h = im.naturalHeight;
  const side = Math.min(w, h);
  const sx = (w - side) / 2, sy = Math.max(0, (h - side) * 0.18);
  g.save();
  g.translate(0, s.talk >= 0 ? -2.5 * s.talk : 0);
  if (s.mouth === "o") g.scale(1.03, 1.03);
  g.beginPath();
  g.moveTo(-46, 62);
  g.bezierCurveTo(-64, 36, -66, -20, -40, -62);
  g.bezierCurveTo(-16, -88, 16, -88, 40, -62);
  g.bezierCurveTo(66, -20, 64, 40, 44, 66);
  g.quadraticCurveTo(0, 90, -46, 62);
  g.clip();
  g.drawImage(im, sx, sy, side, side * 1.15, -78, -96, 156, 180);
  g.restore();
}

/** an uploaded picture used as a whole figure: fitted inside a w×h box, standing on its bottom edge */
export function photoFigure(g: G, im: Photo, w: number, h: number) {
  const k = Math.min(w / im.naturalWidth, h / im.naturalHeight);
  const dw = im.naturalWidth * k, dh = im.naturalHeight * k;
  g.drawImage(im, (w - dw) / 2, h - dh, dw, dh);
}

// ── hair ─────────────────────────────────────────────────────────────────────
/** a haircut: its shape over the head and behind it, and the curves its strands run along (each group
 *  is a fan of cubic curves; a strand lies somewhere between two neighbours) */
interface Hair {
  back?: string;
  front: string;
  fans: number[][][];
  /** where the light catches it */
  sheen?: string;
  /** the ears are covered */
  ears?: boolean;
  n: number;
  /** how far a strand strays from its neighbours (2.6 if not given) */
  stray?: number;
  /** how far it waves by its end */
  wave?: number;
}
const HAIR: Record<Cut, Hair> = {
  // a newsreader's side parting
  side: {
    front: "M-51 6 C-57 -14 -58 -40 -52 -58 C-44 -86 -16 -101 12 -100 C40 -99 56 -81 56 -52 C57 -34 55 -12 51 6 L48 4 C49 -12 47 -26 42 -38 C35 -47 26 -52 12 -54 C-8 -56 -24 -60 -34 -69 C-37 -58 -43 -48 -46 -36 C-49 -22 -49 -8 -48 4 Z",
    fans: [
      [[-34, -69, -16, -62, 16, -57, 43, -38], [-34, -72, -10, -76, 28, -74, 50, -44], [-34, -74, -10, -92, 32, -90, 54, -50], [-35, -76, -16, -101, 28, -104, 56, -56]],
      [[42, -40, 47, -28, 49, -12, 48, 4], [49, -50, 54, -34, 55, -12, 50, 5], [55, -56, 58, -38, 57, -14, 52, 6]],
      [[-34, -70, -42, -54, -48, -30, -48, 4], [-37, -76, -49, -60, -54, -30, -50, 5], [-40, -82, -55, -66, -59, -34, -52, 6]],
    ],
    sheen: "M-28 -78 C-6 -92 28 -92 46 -70 C28 -80 -4 -82 -28 -72 Z",
    n: 900,
  },
  // swept straight back, high at the temples
  swept: {
    front: "M-51 4 C-58 -26 -56 -62 -38 -84 C-18 -103 20 -103 40 -84 C57 -62 58 -26 51 4 L48 4 C49 -14 46 -32 40 -46 C32 -60 16 -66 0 -66 C-16 -66 -32 -60 -40 -46 C-46 -32 -49 -14 -48 4 Z",
    fans: [
      [[-40, -46, -46, -66, -34, -86, -18, -96], [-22, -62, -26, -80, -14, -94, -2, -101], [0, -66, 0, -84, 6, -96, 12, -101], [22, -62, 26, -80, 26, -92, 26, -96], [40, -46, 48, -66, 42, -82, 34, -90]],
      [[-40, -48, -46, -34, -49, -14, -48, 4], [-46, -66, -53, -44, -55, -18, -50, 4]],
      [[40, -48, 46, -34, 49, -14, 48, 4], [46, -66, 53, -44, 55, -18, 50, 4]],
    ],
    sheen: "M-28 -78 C-12 -90 14 -90 30 -78 C14 -82 -12 -82 -28 -74 Z",
    n: 1300,
    stray: 1.8,
  },
  // gone on top, trimmed at the sides
  bald: {
    front: "M-50 10 C-54 -6 -55 -26 -51 -42 C-49 -50 -44 -50 -45 -42 C-46 -36 -49 -28 -48 -18 C-48 -8 -48 0 -48 10 Z M50 10 C54 -6 55 -26 51 -42 C49 -50 44 -50 45 -42 C46 -36 49 -28 48 -18 C48 -8 48 0 48 10 Z",
    fans: [
      [[-46, -45, -48, -30, -49, -10, -48, 8], [-51, -40, -54, -26, -54, -8, -50, 9]],
      [[46, -45, 48, -30, 49, -10, 48, 8], [51, -40, 54, -26, 54, -8, 50, 9]],
    ],
    n: 360,
    stray: 4,
  },
  // thick, uncombed, falling over the forehead
  messy: {
    front: "M-51 6 C-58 -14 -63 -46 -53 -66 C-52 -88 -32 -103 -15 -104 C0 -114 27 -112 39 -100 C55 -92 63 -66 57 -44 C59 -28 55 -10 51 6 L48 4 C49 -12 47 -24 42 -34 C40 -43 34 -51 25 -52 C28 -46 26 -40 19 -36 C19 -46 8 -55 -6 -55 C-20 -55 -32 -51 -39 -41 C-46 -28 -49 -10 -48 4 Z",
    fans: [
      [[-40, -42, -48, -70, -26, -96, 4, -104], [-28, -51, -32, -80, -6, -100, 24, -104], [-12, -55, -12, -82, 12, -98, 40, -90], [4, -54, 8, -78, 28, -90, 53, -70], [22, -51, 30, -68, 46, -72, 57, -48]],
      [[-16, -88, 8, -86, 30, -66, 20, -37], [-8, -94, 20, -90, 38, -68, 27, -48]],
      [[-41, -44, -47, -30, -49, -10, -48, 4], [-52, -66, -58, -44, -57, -16, -50, 5]],
      [[42, -36, 47, -26, 49, -10, 48, 4], [56, -56, 60, -36, 57, -14, 51, 5]],
    ],
    sheen: "M-34 -74 C-18 -96 14 -100 38 -84 C12 -90 -16 -82 -32 -62 Z",
    n: 1700,
    stray: 5,
  },
  // close-cropped with a clean line
  fade: {
    front: "M-49 -4 C-54 -34 -51 -64 -33 -82 C-14 -96 16 -96 34 -82 C52 -64 54 -34 49 -4 L47 -6 C48 -22 45 -36 41 -46 C36 -53 28 -56 18 -57 L-18 -57 C-28 -56 -36 -53 -41 -46 C-45 -36 -48 -22 -47 -6 Z",
    fans: [],
    n: 0,
  },
  // short at the sides under a cap worn backwards
  cap: {
    front: "M-50 8 C-56 -10 -55 -30 -51 -42 L-44 -42 C-48 -26 -49 -8 -48 8 Z M50 8 C56 -10 55 -30 51 -42 L44 -42 C48 -26 49 -8 48 8 Z",
    fans: [[[-46, -42, -48, -26, -49, -8, -48, 8], [-52, -40, -55, -26, -55, -8, -50, 8]], [[46, -42, 48, -26, 49, -8, 48, 8], [52, -40, 55, -26, 55, -8, 50, 8]]],
    n: 300,
  },
  // a bob, parted on one side and swept across the forehead
  bob: {
    ears: true,
    back: "M-56 40 C-68 -2 -64 -56 -44 -82 C-24 -103 26 -105 46 -82 C66 -56 70 0 58 42 C52 56 38 60 30 52 L-30 52 C-38 58 -52 54 -56 40 Z",
    front: "M22 -73 C4 -58 -18 -44 -43 -33 C-49 -12 -46 16 -43 40 C-46 54 -56 54 -59 40 C-68 0 -64 -54 -44 -81 C-26 -100 6 -104 24 -95 C48 -90 64 -58 66 -20 C68 6 65 28 60 44 C52 54 44 46 44 32 C48 2 44 -52 22 -73 Z",
    fans: [
      [[22, -73, 4, -58, -19, -45, -44, -32], [22, -81, -4, -70, -36, -58, -52, -22], [22, -88, -12, -88, -46, -72, -58, -14], [22, -92, -14, -100, -50, -80, -62, -8]],
      [[-44, -34, -50, -12, -47, 16, -44, 42], [-51, -24, -56, -4, -54, 24, -48, 48], [-57, -16, -63, 6, -61, 28, -54, 48], [-61, -10, -65, 12, -62, 34, -57, 44]],
      [[24, -73, 43, -50, 48, 0, 44, 36], [26, -84, 54, -58, 58, -6, 52, 46], [28, -92, 60, -66, 67, -12, 60, 42]],
    ],
    sheen: "M-54 -44 C-44 -68 -16 -82 14 -82 C-14 -72 -38 -56 -50 -30 Z",
    n: 1700,
    wave: 1.6,
  },
  // long, blown out, turned under at the ends
  blowout: {
    ears: true,
    back: "M-66 128 C-84 104 -72 70 -68 38 C-64 6 -66 -44 -50 -76 C-34 -107 30 -110 50 -78 C68 -46 68 6 72 38 C76 70 88 104 68 130 C54 142 40 134 34 118 L-34 118 C-40 134 -54 140 -66 128 Z",
    front: "M-14 -73 C-30 -66 -44 -40 -46 -6 C-47 22 -52 44 -54 66 C-57 90 -46 106 -54 124 C-66 132 -80 122 -80 102 C-80 82 -72 60 -70 34 C-66 0 -68 -48 -48 -78 C-36 -95 -22 -100 -8 -98 C24 -107 50 -87 59 -56 C68 -22 68 8 72 34 C74 60 82 82 82 104 C82 122 68 132 56 124 C48 106 60 90 56 66 C54 42 49 20 46 -8 C42 -44 18 -70 -14 -73 Z",
    fans: [
      [[-14, -74, -30, -66, -45, -36, -46, -4], [-14, -84, -44, -74, -58, -36, -58, 0], [-13, -95, -50, -86, -66, -42, -66, 4]],
      [[-46, -6, -47, 26, -56, 60, -50, 116], [-54, -4, -56, 32, -68, 66, -60, 124], [-62, 0, -66, 36, -78, 72, -70, 122], [-67, 2, -70, 40, -82, 78, -76, 112]],
      [[-12, -74, 16, -70, 42, -42, 46, -6], [-10, -85, 30, -80, 56, -44, 58, 0], [-8, -97, 38, -94, 64, -48, 67, 4]],
      [[46, -6, 48, 26, 58, 60, 52, 116], [54, -4, 57, 32, 70, 66, 62, 124], [62, 0, 67, 36, 80, 72, 72, 122], [68, 2, 71, 40, 84, 78, 78, 112]],
    ],
    sheen: "M-58 -34 C-52 -62 -36 -78 -16 -84 C-34 -66 -48 -44 -50 -16 Z M58 -30 C52 -58 34 -76 10 -82 C32 -66 46 -44 50 -12 Z M-66 46 C-68 66 -72 80 -70 98 C-62 80 -60 62 -58 44 Z",
    n: 2300,
    wave: 4.2,
  },
  // long and straight, a centre parting
  straight: {
    ears: true,
    back: "M-58 122 C-70 76 -68 0 -59 -42 C-50 -87 -26 -101 0 -101 C26 -101 50 -87 59 -42 C68 0 70 76 58 122 Z",
    front: "M0 -73 C-20 -71 -40 -46 -45 -10 C-46 28 -45 80 -39 122 C-46 128 -54 128 -60 124 C-71 76 -69 0 -59 -44 C-49 -88 -26 -102 0 -101 C26 -102 49 -88 59 -44 C69 0 71 76 60 124 C54 128 46 128 39 122 C45 80 46 28 45 -10 C40 -46 20 -71 0 -73 Z",
    fans: [
      [[0, -74, -19, -72, -40, -45, -45, -8], [-1, -84, -32, -80, -51, -46, -54, -6], [-1, -98, -40, -95, -57, -50, -62, -4]],
      [[-45, -10, -46, 30, -45, 80, -40, 122], [-54, -8, -56, 34, -54, 84, -49, 126], [-62, -6, -66, 36, -65, 84, -58, 124]],
      [[0, -74, 19, -72, 40, -45, 45, -8], [1, -84, 32, -80, 51, -46, 54, -6], [1, -98, 40, -95, 57, -50, 62, -4]],
      [[45, -10, 46, 30, 45, 80, 40, 122], [54, -8, 56, 34, 54, 84, 49, 126], [62, -6, 66, 36, 65, 84, 58, 124]],
    ],
    sheen: "M-54 -34 C-46 -64 -28 -80 -4 -88 C-24 -70 -42 -48 -46 -18 Z M54 -34 C46 -64 28 -80 4 -88 C24 -70 42 -48 46 -18 Z",
    n: 2200,
    wave: 1.4,
  },
  // set and swept up off the face
  updo: {
    back: "M-50 4 C-68 -20 -68 -74 -46 -98 C-24 -118 28 -118 48 -98 C70 -74 68 -20 50 4 C40 20 -40 20 -50 4 Z",
    front: "M-48 0 C-55 -22 -60 -68 -41 -92 C-21 -113 25 -113 44 -92 C62 -68 57 -22 48 0 C47 -20 43 -36 34 -47 C21 -60 -4 -62 -22 -55 C-36 -47 -45 -28 -48 0 Z",
    fans: [
      [[-47, -8, -54, -40, -52, -76, -34, -92], [-38, -44, -46, -68, -38, -90, -20, -102], [-22, -55, -28, -78, -16, -98, 2, -107], [4, -60, 2, -82, 12, -100, 22, -104], [24, -55, 34, -74, 38, -88, 36, -97], [36, -45, 48, -62, 52, -76, 48, -86], [47, -8, 56, -40, 56, -64, 52, -78]],
    ],
    sheen: "M-36 -66 C-26 -88 0 -98 26 -92 C2 -88 -18 -76 -28 -58 Z",
    n: 1300,
  },
  // short, layered and practical
  pixie: {
    front: "M-50 14 C-61 -16 -60 -60 -42 -83 C-20 -105 24 -104 44 -83 C62 -60 61 -14 51 16 C47 18 45 6 46 -8 C45 -24 39 -36 30 -44 C16 -36 -4 -32 -20 -40 C-30 -33 -41 -22 -45 -6 C-45 6 -46 18 -50 14 Z",
    fans: [
      [[36, -70, 24, -50, 6, -38, -20, -40], [36, -76, 14, -60, -16, -48, -42, -20], [34, -84, 2, -78, -38, -66, -52, -22], [30, -92, -10, -96, -48, -78, -58, -20]],
      [[-42, -26, -49, -14, -50, 2, -48, 14], [-52, -26, -58, -12, -57, 2, -50, 14]],
      [[34, -70, 42, -48, 47, -20, 48, 14], [38, -78, 54, -56, 58, -20, 51, 15]],
    ],
    sheen: "M-44 -58 C-24 -80 6 -86 30 -78 C4 -74 -22 -62 -40 -42 Z",
    n: 1100,
  },
};
/** the haircuts were drawn on a narrower head: this fits them, and the skull, to the features */
const WIDE = 1.13;

/** the cut a presenter wears: their own, or one that suits their style number and gender */
function cutOf(m: Look): Cut {
  if (m.cut) return m.cut;
  if (m.gender === "m") return m.style === 4 ? "cap" : m.style === 5 ? "messy" : "side";
  return m.style === 2 ? "straight" : m.style === 3 ? "updo" : "bob";
}

/** Strands along the fans, darkest underneath. Neighbours share a lock: they're lighter or darker
 *  together, wave together and end at about the same length, each thinning to its tip. */
function strands(g: G, h: Hair, c: string, n: number, seed: number) {
  const r = dice(seed);
  const pale = lum(c) > 120;
  const lens = h.fans.map((f) => f.length);
  const all = lens.reduce((s, v) => s + v, 0);
  g.lineCap = "round";
  for (let i = 0; i < n; i++) {
    let q = r() * all, k = 0;
    while (k < lens.length - 1 && q >= lens[k]) q -= lens[k++];
    const f = h.fans[k];
    const u = r() * (f.length - 1), j = Math.min(f.length - 2, Math.floor(u)), t = u - j;
    const wild = r() < 0.03 ? 2.6 : 1;
    const jit = () => (r() - 0.5) * (h.stray ?? 2.6) * wild;
    const v = f[j].map((x, z) => lerp(x, f[j + 1][z], t) + jit());
    // the lock this one belongs to
    const lock = Math.sin(u * 15.7 + k * 2.1) * 0.6 + Math.sin(u * 37 + k) * 0.4;
    const deep = i / n;
    const tone = 0.5 + 0.34 * lock + (r() - 0.5) * 0.5;
    const col = tone < 0.5 ? dim(c, Math.min(0.72, (0.62 - 0.32 * deep) * (1.25 - tone * 1.3))) : lite(c, (pale ? 0.4 : 0.2) * (0.35 + 0.65 * deep) * (tone - 0.4) * 1.5);
    const o = 0.3 + 0.35 * r();
    const w = 0.55 + 0.85 * r();
    const end = 0.86 + 0.14 * r();
    const at = (e: number): [number, number] => {
      const m = 1 - e;
      const x = m ** 3 * v[0] + 3 * m * m * e * v[2] + 3 * m * e * e * v[4] + e ** 3 * v[6];
      const y = m ** 3 * v[1] + 3 * m * m * e * v[3] + 3 * m * e * e * v[5] + e ** 3 * v[7];
      return [x + (h.wave ?? 0) * e * Math.sin(e * 7 + u * 5 + k) * 1.1, y];
    };
    g.strokeStyle = a(col, o);
    // in three lengths, each finer than the last
    const N = 12;
    for (const [from, to, thin] of [[0, 7, 1], [7, 10, 0.72], [10, 12, 0.42]] as const) {
      g.lineWidth = w * thin;
      g.beginPath();
      g.moveTo(...at((from / N) * end));
      for (let z = from + 1; z <= to; z++) g.lineTo(...at((z / N) * end));
      g.stroke();
    }
  }
}

function hairFront(g: G, m: Look) {
  const cut = cutOf(m);
  const h = HAIR[cut];
  const c = m.hair;
  g.save();
  g.scale(WIDE, 1);
  if (cut === "bald") {
    soft(g, "M-40 -66 C-20 -86 20 -86 40 -66 C20 -78 -20 -78 -40 -66 Z", 3, a(c, 0.28));
    soft(g, h.front, 1.6, a(c, 0.75));
    strands(g, h, c, h.n, 5);
    g.restore();
    return;
  }
  if (cut === "fade") {
    // cropped: a soft edge at the sides, a crisp line in front, tight curls
    soft(g, "M-47 -26 C-52 -44 -48 -66 -32 -80 C-14 -95 16 -95 33 -80 C49 -66 52 -44 47 -26 C46 -36 44 -42 40 -46 C36 -52 28 -55 18 -56 L-18 -56 C-28 -55 -36 -52 -40 -46 C-44 -42 -46 -36 -47 -26 Z", 0.9, dim(c, 0.1));
    soft(g, h.front, 3, a(c, 0.55));
    const r = dice(23);
    g.save();
    g.clip(path(h.front));
    for (let i = 0; i < 1600; i++) {
      const x = r() * 110 - 55, y = -98 + r() * 74;
      const top = Math.max(0, Math.min(1, (-30 - y) / 40));
      if (r() > 0.25 + top) continue;
      g.beginPath();
      g.arc(x, y, 0.7 + r() * 0.5, r() * 6, r() * 6 + 3.6);
      g.strokeStyle = r() < 0.6 ? a(dim(c, 0.5), 0.6) : a(lite(c, 0.22), 0.4);
      g.lineWidth = 0.5;
      g.stroke();
    }
    soft(g, "M-30 -84 C-10 -94 14 -94 30 -82 C10 -88 -12 -86 -30 -76 Z", 4, a(lite(c, 0.5), 0.3));
    g.restore();
    g.restore();
    return;
  }
  soft(g, h.front, 0.8, dim(c, 0.16));
  strands(g, h, c, h.n, 7);
  g.save();
  g.clip(path(h.front));
  soft(g, "M22 -110 L90 -110 L90 140 L48 140 C52 60 54 -30 22 -110 Z", 9, a(dim(c, 0.8), 0.42));
  if (h.sheen) soft(g, h.sheen, 3.2, a(lite(c, lum(c) > 120 ? 0.75 : 0.5), lum(c) > 120 ? 0.42 : 0.3));
  g.restore();
  if (cut === "cap") {
    const cap = "M-55 -36 C-60 -80 -32 -103 0 -103 C32 -103 60 -80 55 -36 C38 -45 20 -48 0 -48 C-20 -48 -38 -45 -55 -36 Z";
    fill(g, cap, m.accent);
    g.save();
    g.clip(path(cap));
    soft(g, "M10 -110 L70 -110 L70 -20 L40 -20 C40 -60 34 -90 10 -110 Z", 8, a(dim(m.accent, 0.8), 0.5));
    soft(g, oval(-20, -82, 18, 9), 7, "rgba(255,255,255,0.35)");
    soft(g, "M-56 -34 C-38 -44 -20 -47 0 -47 C20 -47 38 -44 56 -34 L56 -42 C38 -52 20 -55 0 -55 C-20 -55 -38 -52 -56 -42 Z", 1.5, a(dim(m.accent, 0.8), 0.5));
    g.restore();
  }
  g.restore();
}

function hairBehind(g: G, m: Look, turn = 0) {
  const h = HAIR[cutOf(m)];
  if (!h.back) return;
  sprite(g, `hb|${idOf(m)}`, -100, -130, 200, 290, (q) => {
    q.scale(WIDE, 1);
    soft(q, h.back!, 1, dim(m.hair, 0.3));
    q.save();
    q.clip(path(h.back!));
    // the underside, a little of its own strands
    const r = dice(31);
    q.lineWidth = 1;
    for (let i = 0; i < 260; i++) {
      const x = (r() - 0.5) * 130;
      q.strokeStyle = a(r() < 0.5 ? dim(m.hair, 0.6) : dim(m.hair, 0.2), 0.4);
      q.beginPath();
      q.moveTo(x * 0.8, -60);
      q.bezierCurveTo(x * 1.05, 0, x * 1.05, 60, x * 0.98, 150);
      q.stroke();
    }
    soft(q, oval(0, 80, 42, 66), 14, a(dim(m.hair, 0.9), 0.72));
    q.restore();
  }, Math.round(turn * 4) / 4);
}

// ── the head ─────────────────────────────────────────────────────────────────
/** the outline of a head, from its own proportions */
function skullOf(m: Look): string {
  const fem = m.gender !== "m";
  const { w = 1, jaw = 1, chin = 0 } = m.shape ?? {};
  const T = (fem ? 48 : 50) * w, C = (fem ? 46.5 : 49) * w;
  const j1 = (fem ? 40 : 43) * w * jaw, j2 = (fem ? 27.5 : 31) * w * jaw, j3 = (fem ? 17 : 21) * w * jaw;
  const e = (fem ? 80 : 82) + chin;
  const half = (s: 1 | -1) => (s > 0
    ? `C${T * 0.6} -87 ${T + 1.6} -64 ${T} -30 L${C} 8 C${C - 0.6} 31 ${j1} 49 ${j2} ${63 + chin * 0.5} C${j3} ${75 + chin * 0.8} ${j3 * 0.5} ${e} 0 ${e}`
    : `C${-j3 * 0.5} ${e} ${-j3} ${75 + chin * 0.8} ${-j2} ${63 + chin * 0.5} C${-j1} 49 ${-C + 0.6} 31 ${-C} 8 L${-T} -30 C${-T - 1.6} -64 ${-T * 0.6} -87 0 -87 Z`);
  return `M0 -87 ${half(1)} ${half(-1)}`;
}
const EX = 22.5;

function skull(g: G, m: Look) {
  const fem = m.gender !== "m";
  const skin = m.skin;
  const dark = shade(skin, 1);
  const deep = lum(skin) < 120;
  const sh = (o: number) => a(dark, o);
  const hi = (o: number) => a(deep ? "#ffd9b8" : "#fff3e6", deep ? o * 0.55 : o);
  const cut = cutOf(m);
  if (!HAIR[cut].ears)
    both(g, (side) => {
      const ear = "M53 -16 C61 -22 68 -15 67 -3 C66 8 62 21 55 23 C53 14 52 -4 53 -16 Z";
      fill(g, ear, side === 1 ? shade(skin, 0.28) : shade(skin, 0.06));
      g.save();
      g.clip(path(ear));
      soft(g, "M57 -10 C62 -13 64 -6 62 1 C61 7 58 10 57 16 C54 10 55 -2 57 -10 Z", 1.6, sh(0.5));
      soft(g, "M50 -20 L56 -20 L56 26 L50 26 Z", 2, sh(0.4));
      g.restore();
      if (fem) {
        soft(g, oval(59, 26, 2.4, 2.8), 0.4, "#d8c08a");
        soft(g, oval(58.3, 25, 0.9, 0.9), 0.3, "#fffdf4");
      }
    });
  const d = skullOf(m);
  g.save();
  g.scale(WIDE, 1);
  soft(g, d, 0.7, shade(skin, 0.1));
  g.clip(path(d));
  g.scale(1 / WIDE, 1);
  const base = g.createLinearGradient(-50, -70, 60, 70);
  base.addColorStop(0, lite(skin, deep ? 0.08 : 0.16));
  base.addColorStop(0.5, skin);
  base.addColorStop(1, shade(skin, 0.26));
  g.fillStyle = base;
  g.fillRect(-70, -100, 140, 200);
  // the planes of the head: the far side, the near edge, the temples
  soft(g, "M44 -90 C50 -50 45 -8 41 24 C36 54 22 76 6 88 L90 90 L90 -90 Z", 10, sh(0.62));
  soft(g, "M-62 -70 C-56 -30 -57 10 -46 46 C-38 66 -22 80 -8 90 L-90 90 L-90 -70 Z", 6, sh(0.42));
  both(g, () => soft(g, oval(48, -38, 9, 18), 7, sh(0.22)));
  // the forehead and the cheekbones catch the light
  soft(g, oval(-12, -46, 24, 13), 11, hi(0.42));
  soft(g, oval(-31, 13, 12, 6.5, -0.5), 5.5, hi(0.42));
  soft(g, oval(31, 13, 10, 5, 0.5), 5.5, hi(0.16));
  // the sockets, deepest beside the nose
  both(g, () => {
    soft(g, "M7 -14 C14 -21 34 -20 40 -9 C36 -1 16 2 8 -3 Z", 4.2, sh(0.44));
    soft(g, "M6 -16 C10 -10 11 -2 9 5 C6 2 4 -6 6 -16 Z", 2.4, sh(0.4));
    soft(g, "M12 7 C20 11 32 10 37 4 C32 13 20 15 12 7 Z", 2.2, sh(m.years === 2 ? 0.34 : 0.17));
  });
  // colour in the cheeks
  both(g, () => soft(g, oval(31, 22, 13, 9), 8, fem ? "rgba(196,64,56,0.2)" : "rgba(186,70,50,0.13)"));
  // under the cheekbones
  both(g, () => soft(g, "M56 10 C46 24 36 34 29 46 C38 52 50 44 58 28 Z", 7, sh(fem ? 0.2 : 0.3)));
  g.save();
  const ns = m.shape?.nose ?? 1;
  g.translate(0, 8);
  g.scale(ns, 0.5 + ns * 0.5);
  g.translate(0, -8);
  // the nose: its lit bridge, its shaded side, the ball, the wings, the shadow under it
  soft(g, "M4 -14 C6 0 10 14 15 24 C14 31 9 30 6 26 C6 12 3 0 4 -14 Z", 2.6, sh(0.46));
  soft(g, "M-6 -10 C-7 4 -11 16 -14 23 C-12 27 -9 26 -7 22 C-6 10 -5 0 -6 -10 Z", 2.8, sh(0.2));
  soft(g, "M-2.6 -14 C-1.4 0 -2.2 10 -3 18 L1.8 18 C2 8 1.6 -4 1 -14 Z", 1.9, hi(0.5));
  soft(g, oval(-1.8, 21, 3.6, 3), 1.8, hi(0.5));
  soft(g, "M-11 28.6 C-5 31.6 5 31.6 12 28.6 C10 37 -7 37 -11 28.6 Z", 2.2, sh(0.55));
  both(g, () => {
    soft(g, "M12.4 19 C15.4 22 15 28 11 29.4 C13 26 13.4 23 12.4 19 Z", 0.9, sh(0.66));
    soft(g, "M3 28.6 C5.4 26.8 8.6 27 9.8 28.6 C8 30.2 5 30.4 3 28.6 Z", 0.6, a(shade(skin, 1.25), 0.85));
  });
  g.restore();
  // the fold from the nose to the mouth, the dip above the lip, the chin
  const fold = (fem ? 0.14 : 0.2) + 0.15 * (m.years ?? 0);
  both(g, (side) => soft(g, m.years ? "M14 27 C21 32 26 40 25.5 51 C23 42 19 35 13 31 Z" : "M14 28 C19 31 23 37 23.5 44 C21 38 18 34 13 31 Z", 1.5, sh(side === 1 ? fold * 1.25 : fold)));
  soft(g, "M-1.6 32 L1.8 32 L2.6 39 L-2.2 39 Z", 1.4, sh(0.2));
  soft(g, "M-14 57 C-5 62 5 62 14 57 C8 67 -8 67 -14 57 Z", 2.8, sh(0.4));
  soft(g, oval(-3, 70, 9, 5), 4, hi(0.26));
  soft(g, "M-40 62 C-22 86 22 86 40 62 L40 100 L-40 100 Z", 5, sh(0.42));
  // years: a few lines, soft as they are
  if (m.years) {
    const k = m.years === 2 ? 1 : 0.5;
    if (!fem || m.years === 2)
      for (const [y, w] of [[-47, 24], [-39, 27], [-55, 18]] as const) soft(g, `M${-w} ${y} C-10 ${y - 2.4} 10 ${y - 2.4} ${w} ${y} C10 ${y - 1.2} -10 ${y - 1.2} ${-w} ${y} Z`, 0.8, sh(0.42 * k * (fem ? 0.5 : 1)));
    both(g, () => {
      for (const dy of [-3, 1, 5]) soft(g, `M37 ${dy * 0.6} L45 ${dy * 1.6 - 1} L45 ${dy * 1.6} Z`, 0.7, sh(0.42 * k));
    });
    if (m.years === 2) soft(g, "M-4 -22 L-3 -12 L-2.4 -22 Z M4 -22 L3 -12 L2.4 -22 Z", 0.8, sh(0.4));
  }
  // skin isn't one colour: freckles of red and brown too faint to see one by one
  const r = dice(idOf(m).length * 97 + Math.round(lum(skin)));
  for (let i = 0; i < 240; i++) soft(g, oval(r() * 124 - 62, r() * 180 - 94, 1 + r() * 3, 1 + r() * 3), 1.4, r() < 0.6 ? "rgba(176,56,44,0.055)" : a(dark, 0.05));
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = r() < 0.5 ? "rgba(255,240,226,0.05)" : "rgba(50,14,6,0.055)";
    g.fillRect(r() * 126 - 63, r() * 180 - 94, 0.5, 0.5);
  }
  if (m.beard) {
    const jaw = "M-60 -8 C-54 20 -40 33 -26 35 C-12 30 12 30 26 35 C40 33 54 20 60 -8 L64 40 C52 96 -52 96 -64 40 Z";
    const bc = dim(m.hair, 0.05);
    soft(g, jaw, 5, a(bc, 0.34 + 0.4 * m.beard));
    g.save();
    g.clip(path(jaw));
    for (let i = 0; i < 2600; i++) {
      const x = r() * 124 - 62, y = -4 + r() * 88;
      if (Math.abs(x) < 17 && y > 40 && y < 54) continue;
      const down = x * 0.02 + (r() - 0.5) * 0.7;
      const len = 1.4 + 2.6 * m.beard;
      g.strokeStyle = a(r() < 0.8 ? bc : lite(bc, 0.16), 0.3 + 0.35 * m.beard);
      g.lineWidth = 0.5;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.sin(down) * len, y + Math.cos(down) * len);
      g.stroke();
    }
    g.restore();
  }
  // the hair's shadow on the forehead and temples
  if (cut !== "cap") {
    g.save();
    g.scale(WIDE, 1);
    g.translate(1.5, 4);
    soft(g, HAIR[cut].front, 3, sh(cut === "bald" || cut === "fade" ? 0.22 : 0.55));
    g.restore();
  }
  // a cool light from behind, along the far cheek
  soft(g, "M54 -40 C58 -6 55 28 44 52 L50 58 C64 30 66 -10 60 -42 Z", 2.4, `rgba(190,214,255,${deep ? 0.12 : 0.24})`);
  g.restore();
}

// ── eyes, brows, mouth ───────────────────────────────────────────────────────
function eyes(g: G, m: Look, open: number, look: number) {
  const fem = m.gender !== "m";
  const skin = m.skin;
  const dark = shade(skin, 1);
  const iris = m.eyes ?? (lum(m.hair) > 150 ? "#5f7f96" : lum(m.hair) > 70 ? "#654729" : "#3b2416");
  const lash = dim(shade(skin, 1.1), lum(skin) < 120 ? 0.7 : 0.5);
  both(g, (side) => {
    g.save();
    g.translate(EX, -4);
    const es = m.shape?.eye ?? 1;
    g.scale(es, es);
    // the lids meet at the lower one when the eye shuts
    const t1 = lerp(4.6, -6.4, open), t2 = lerp(5.4, -8, open), b1 = 5.2, b2 = 6;
    const shape = `M-11 2.4 C-7 ${t1} 3 ${t2} 11 0.4 C7 ${b1} -3 ${b2} -11 2.4 Z`;
    if (open > 0.12) {
      g.save();
      g.clip(path(shape));
      const w = g.createLinearGradient(0, -8, 0, 7);
      w.addColorStop(0, "#a89a92");
      w.addColorStop(0.45, "#ddd4cf");
      w.addColorStop(1, "#d8cbc6");
      g.fillStyle = w;
      g.fillRect(-14, -11, 28, 22);
      const lx = 0.2 + side * 2.4 * look;
      fill(g, oval(lx, -0.9, 5.5, 5.5), dim(iris, 0.72));
      const ir = g.createRadialGradient(lx, 0.6, 0.6, lx, -0.9, 5.2);
      ir.addColorStop(0, lite(iris, 0.16));
      ir.addColorStop(0.55, iris);
      ir.addColorStop(1, dim(iris, 0.55));
      fill(g, oval(lx, -0.9, 5.1, 5.1), ir);
      g.lineWidth = 0.35;
      for (let i = 0; i < 26; i++) {
        const q = (i / 26) * Math.PI * 2;
        g.strokeStyle = i % 2 ? a(lite(iris, 0.5), 0.35) : a(dim(iris, 0.6), 0.4);
        g.beginPath();
        g.moveTo(lx + Math.cos(q) * 2.2, -0.9 + Math.sin(q) * 2.2);
        g.lineTo(lx + Math.cos(q) * 4.8, -0.9 + Math.sin(q) * 4.8);
        g.stroke();
      }
      fill(g, oval(lx, -0.9, 2.1, 2.1), "#070505");
      // the window it reflects is on the same side in both eyes
      soft(g, oval(lx - side * 1.5, -2.8, 1, 0.9), 0.25, "rgba(255,255,255,0.92)");
      soft(g, oval(lx + side * 1.6, 1.4, 1.3, 0.8), 0.6, "rgba(255,255,255,0.18)");
      // the upper lid's shadow, the pink of the inner corner
      soft(g, `M-14 -14 L14 -14 L14 -3 C7 ${t2 + 3} -5 ${t1 + 3} -14 -1 Z`, 1.4, "rgba(28,10,6,0.62)");
      soft(g, oval(-10, 2.4, 1.8, 1.4), 0.6, "rgba(190,96,88,0.75)");
      g.restore();
    }
    // the upper lid: its crease, then the lash line, thickest past the middle
    if (open > 0.5) soft(g, `M-10 -5.4 C-5 ${t1 - 5.4} 4 ${t2 - 4.6} 12.4 -3.4 C5 ${t2 - 3} -5 ${t1 - 3.6} -10 -5.4 Z`, 0.8, a(dark, 0.62));
    else soft(g, "M-11 -3 C-5 -9 5 -9 12 -3 C5 -5 -5 -5 -11 -3 Z", 1.2, a(dark, 0.4));
    const k = fem ? 1.9 : 1.05;
    soft(g, `M-11.2 2.6 C-7 ${t1 - 0.3} 3 ${t2 - 0.4} 11.6 0 L${fem ? "13.4 -2" : "12 -0.4"} C8 ${t2 - 0.2 - k * 0.6} -4 ${t1 - 0.6 - k} -11.2 2.6 Z`, 0.42, a(lash, 0.95));
    if (fem) {
      const r = dice(9 + side);
      g.lineCap = "round";
      for (let i = 0; i < 16; i++) {
        const u = 0.2 + (0.8 * i) / 15;
        const x = lerp(-11, 11.6, u), y = (1 - u) ** 3 * 2.4 + 3 * (1 - u) ** 2 * u * t1 + 3 * (1 - u) * u * u * t2 + u ** 3 * 0.4 - 0.8;
        g.strokeStyle = a(lash, 0.7);
        g.lineWidth = 0.5;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + (u - 0.4) * 2, y - 1.6, x + (u - 0.35) * 5 + r() * 0.6, y - 2.4 - r());
        g.stroke();
      }
    }
    // the lower lid, a line of light on it
    soft(g, `M-9 4 C-3 ${b2 + 0.8} 6 ${b1 + 1} 11 1.2 C6 ${b1 + 0.1} -3 ${b2 - 0.1} -9 4 Z`, 0.45, a(dark, 0.5));
    soft(g, `M-7 6.6 C-2 8 5 7.6 9 4.4 C5 9 -2 9.4 -7 6.6 Z`, 0.9, "rgba(255,240,226,0.2)");
    g.restore();
  });
}

function brows(g: G, m: Look) {
  const fem = m.gender !== "m";
  const c = lum(m.hair) > 150 ? mix(m.hair, "#5f4526", fem ? 0.6 : 0.35) : dim(m.hair, 0.12);
  both(g, (side) => {
    g.save();
    g.translate(EX, -20);
    g.scale(1, m.shape?.brow ?? 1);
    const body = fem ? "M-12.6 3 C-6 -2.6 4 -4.8 14 -0.4 C6 -2.2 -4 0.2 -12.4 5 Z" : "M-14 3.4 C-8 -3 4 -5 15.4 -0.6 C8 -1 -4 1.6 -13.4 6.4 Z";
    soft(g, body, 1.1, a(c, fem ? 0.6 : 0.62));
    const r = dice(41 + side);
    g.lineCap = "round";
    for (let i = 0; i < 74; i++) {
      const u = r(), q = r();
      const x = lerp(-13, 14, u);
      const y = lerp(fem ? -3.6 : -3.8, fem ? 1 : 1.8, q) * (1 - 0.5 * u) + (1 - u) * 3.6 - Math.sin(u * Math.PI) * 1.4;
      const ang = lerp(-1.25, 0.16, Math.min(1, u * 1.35)) + (r() - 0.5) * 0.3;
      const len = 3 + r() * 2.4;
      g.strokeStyle = a(r() < 0.75 ? c : lite(c, 0.25), 0.55);
      g.lineWidth = 0.45 + r() * 0.35;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(ang) * len * 0.5, y + Math.sin(ang) * len * 0.6, x + Math.cos(ang + 0.25) * len, y + Math.sin(ang + 0.25) * len);
      g.stroke();
    }
    g.restore();
  });
}

function mouth(g: G, m: Look, kind: FaceState["mouth"], o: number) {
  const fem = m.gender !== "m";
  const skin = m.skin;
  const dark = shade(skin, 1);
  const lip = fem ? mix(shade(skin, 0.3), m.lips ?? "#a4414a", m.lips ? 0.62 : 0.4) : mix(shade(skin, 0.34), "#8f4a42", 0.3);
  g.save();
  g.translate(0, 46.5);
  // the opening
  const smile = kind === "smile", oh = kind === "o";
  const w = oh ? 11 : smile ? 20 : lerp(17.5, 14.5, o);
  const drop = oh ? 17 : smile ? 9 : 10.5 * o;
  const cy = oh ? -2 : smile ? -3.4 : lerp(-2.3, -0.6, o); // the corners
  const mid = oh ? -5 : smile ? 0 : lerp(0.7, -0.8, o);
  const inner = `M${-w} ${cy} C${-w * 0.5} ${mid} ${w * 0.5} ${mid} ${w} ${cy} C${w * 0.72} ${drop * 1.06 + 0.8} ${-w * 0.72} ${drop * 1.06 + 0.8} ${-w} ${cy} Z`;
  const ls = m.shape?.lip ?? 1;
  const fu = (fem ? 5.6 : 4) * ls, fl = (fem ? 7 : 5.4) * ls;
  const upper = `M${-w - 1.4} ${cy} C${-w * 0.6} ${mid - fu * 0.7} -6 ${mid - fu - 0.8} 0 ${mid - fu + 1.4} C6 ${mid - fu - 0.8} ${w * 0.6} ${mid - fu * 0.7} ${w + 1.4} ${cy} C${w * 0.5} ${mid + 0.6} ${-w * 0.5} ${mid + 0.6} ${-w - 1.4} ${cy} Z`;
  const lower = `M${-w - 0.6} ${cy + 0.4} C${-w * 0.7} ${drop * 1.02 + 0.6} ${w * 0.7} ${drop * 1.02 + 0.6} ${w + 0.6} ${cy + 0.4} C${w * 0.72} ${drop + fl + 3} ${-w * 0.72} ${drop + fl + 3} ${-w - 0.6} ${cy + 0.4} Z`;
  // the corners tuck in
  both(g, () => soft(g, oval(w + 1.5, cy + 0.4, 2.6, 2), 1.4, a(dark, smile ? 0.6 : 0.4)));
  soft(g, upper, 0.75, a(shade(lip, 0.16), fem ? 0.95 : 0.8));
  soft(g, lower, 0.85, a(lip, fem ? 0.95 : 0.78));
  if (drop > 0.8) {
    g.save();
    g.clip(path(inner));
    const q = g.createLinearGradient(0, -4, 0, drop + 2);
    q.addColorStop(0, "#1c0a0a");
    q.addColorStop(1, "#4b1c1c");
    g.fillStyle = q;
    g.fillRect(-26, -12, 52, 40);
    if (drop > 2.4 || smile) {
      soft(g, oval(0, drop + 1.6, w * 0.6, Math.max(1.4, drop * 0.3)), 1.3, "rgba(168,78,76,0.85)");
      // the upper teeth, in the lip's shadow, a hint of the gaps between them
      const th = oh ? 4 : smile ? 7.2 : Math.min(4.8, drop * 0.55);
      const tw = w * (smile ? 0.92 : 0.74);
      const teeth = `M${-tw} ${mid - 2} L${tw} ${mid - 2} L${tw * 0.93} ${mid + th * 0.7} C${tw * 0.5} ${mid + th + 0.5} ${-tw * 0.5} ${mid + th + 0.5} ${-tw * 0.93} ${mid + th * 0.7} Z`;
      soft(g, teeth, 0.5, "#dcd3c9");
      g.strokeStyle = "rgba(90,60,50,0.2)";
      g.lineWidth = 0.4;
      for (const x of [-10.4, -6.8, -3.4, 0, 3.4, 6.8, 10.4]) {
        if (Math.abs(x) > tw - 1) continue;
        g.beginPath();
        g.moveTo(x, mid - 2);
        g.lineTo(x * 0.98, mid + th * 0.86);
        g.stroke();
      }
      soft(g, `M${-w - 4} -14 L${w + 4} -14 L${w + 4} ${cy + 0.6} C${w * 0.5} ${mid + 1.8} ${-w * 0.5} ${mid + 1.8} ${-w - 4} ${cy + 0.6} Z`, 1.4, "rgba(20,4,4,0.62)");
      both(g, () => soft(g, oval(w - 1, cy + 2, 4, 4), 2, "rgba(20,4,4,0.6)"));
    }
    g.restore();
  } else {
    // shut: one soft dark line, deeper at the bow
    soft(g, `M${-w - 1} ${cy} C${-w * 0.5} ${mid + 1} -4 ${mid + 0.6} 0 ${mid + 0.9} C4 ${mid + 0.6} ${w * 0.5} ${mid + 1} ${w + 1} ${cy} C${w * 0.5} ${mid - 0.4} 4 ${mid - 0.9} 0 ${mid - 0.4} C-4 ${mid - 0.9} ${-w * 0.5} ${mid - 0.4} ${-w - 1} ${cy} Z`, 0.5, a(shade(skin, 1.25), 0.85));
  }
  // light along the lower lip and on the bow
  soft(g, oval(-2.5, drop + fl * 0.56, w * 0.3, fem ? 1.1 : 0.9), 1, `rgba(255,236,226,${fem ? 0.42 : 0.2})`);
  soft(g, `M-6 ${mid - fu - 1.2} C-3 ${mid - fu - 2} 3 ${mid - fu - 2} 6 ${mid - fu - 1.2} C3 ${mid - fu - 1} -3 ${mid - fu - 1} -6 ${mid - fu - 1.2} Z`, 0.7, "rgba(255,240,228,0.24)");
  if (smile) both(g, () => soft(g, "M22 -14 C27 -8 28 0 24 6 C25 0 24 -8 20 -13 Z", 1.4, a(dark, 0.5)));
  g.restore();
}

/** the frames, their glass, and the shadow they throw */
function specs(g: G, m: Look) {
  const c = m.gender !== "m" ? "#4a2420" : "#15151a";
  g.save();
  g.translate(0, -3.4);
  const frame = (x: number, y: number, col: string, w: number) => {
    g.save();
    g.translate(x, y);
    g.strokeStyle = col;
    g.lineWidth = w;
    both(g, () => {
      g.beginPath();
      g.roundRect(7, -10.6, 32, 22, 7.5);
      g.stroke();
      line(g, "M39 -5 L57 -8", col, w * 0.9);
    });
    line(g, "M-7 -2.6 C-3 -5.4 3 -5.4 7 -2.6", col, w);
    g.restore();
  };
  frame(1.2, 2.6, "rgba(40,12,6,0.2)", 2.6);
  both(g, () => {
    g.save();
    g.beginPath();
    g.roundRect(7, -10.6, 32, 22, 7.5);
    g.clip();
    g.fillStyle = "rgba(214,228,240,0.07)";
    g.fillRect(6, -12, 34, 26);
    g.restore();
  });
  frame(0, 0, c, 1.9);
  frame(-0.3, -0.5, "rgba(255,255,255,0.14)", 0.5);
  g.save();
  both(g, () => {
    g.beginPath();
    g.roundRect(7, -10.6, 32, 22, 7.5);
  });
  g.restore();
  for (const x of [-23, 23]) soft(g, `M${x - 11} 6 L${x - 3} -9 L${x + 2} -9 L${x - 6} 8 Z`, 1, "rgba(255,255,255,0.13)");
  g.restore();
}

export function face(g: G, m: Look, s: FaceState, photo?: Photo | null) {
  if (photo) return photoHead(g, photo, s);
  const id = idOf(m);
  const turn = Math.round((s.turn ?? 0) * 4) / 4;
  sprite(g, `h|${id}`, -80, -104, 160, 200, (q) => {
    skull(q, m);
    light(q, -66, 66, -110, 220);
  }, turn);
  // each part in its nearest kept state
  const wide = s.mouth === "o";
  const open = Math.round((wide ? 1.12 : s.mouth === "smile" ? 0.84 : 0.9) * Math.max(0, Math.min(1, s.blink)) * 8) / 8;
  const look = Math.round(((s.look ?? 0) - turn * 0.5) * 3) / 3;
  sprite(g, `e|${id}|${open}|${look}`, -44, -28, 88, 40, (q) => eyes(q, m, open, look), turn);
  g.save();
  g.translate(0, -s.brows * 0.7);
  sprite(g, `w|${id}`, -46, -36, 92, 28, (q) => brows(q, m), turn);
  g.restore();
  const o = s.mouth === "talk" ? (s.talk < 0 ? 0 : Math.round(s.talk * 7) / 7) : 1;
  sprite(g, `m|${id}|${s.mouth}|${o}`, -32, 24, 64, 60, (q) => mouth(q, m, s.mouth, o), turn);
  sprite(g, `hf|${id}`, -100, -118, 200, 260, (q) => {
    hairFront(q, m);
    light(q, -78, 78, -130, 280);
    if (m.glasses) specs(q, m);
  }, turn);
  if (s.sweat >= 0) {
    const f = (s.sweat % 0.9) / 0.9;
    g.save();
    g.globalAlpha *= 0.9 * (1 - f);
    g.translate(0, -6 + 24 * f);
    for (const [x, y] of [[46, -40], [-49, -24], [40, -8]] as const) {
      g.save();
      g.translate(x, y);
      g.scale(0.7, 0.8);
      fill(g, "M0 -9 C5 -2 6 3 0 6 C-6 3 -5 -2 0 -9 Z", "rgba(214,232,244,0.75)");
      fill(g, oval(-1.6, 0.6, 1, 2), "#ffffff");
      g.restore();
    }
    g.restore();
  }
}

// ── the neck and the clothes, from the chest up ──────────────────────────────
function neck(g: G, m: Look) {
  const fem = m.gender !== "m";
  const w = fem ? 28 : 40;
  const out = w + (m.outfit === "dress" ? 24 : 10);
  const d = `M${-w} 44 C${-w} 86 ${-w - 1} 100 ${-out} 122 L-10 176 L10 176 L${out} 122 C${w + 1} 100 ${w} 86 ${w} 44 Z`;
  const dark = shade(m.skin, 1);
  soft(g, d, 0.8, shade(m.skin, 0.12));
  g.save();
  g.clip(path(d));
  fill(g, d, shade(m.skin, 0.12));
  // the head's shadow falls across it
  soft(g, "M-60 30 L60 30 L56 84 C30 104 -24 106 -56 82 Z", 7, a(dark, 0.86));
  soft(g, `M${w - 8} 60 L90 60 L90 190 L${w - 20} 190 C${w - 6} 130 ${w - 4} 90 ${w - 8} 60 Z`, 7, a(dark, 0.5));
  both(g, () => soft(g, `M${w - 7} 92 C${w - 12} 112 14 126 6 138 C10 124 ${w - 18} 108 ${w - 10} 92 Z`, 2.6, a(dark, fem ? 0.2 : 0.3)));
  soft(g, oval(0, 132, 6, 7), 3, a(dark, 0.32));
  soft(g, oval(-22, 126, 14, 4, -0.3), 4, "rgba(255,240,226,0.24)");
  if (!fem) soft(g, oval(-1, 98, 4, 7), 3, "rgba(255,236,220,0.16)");
  g.restore();
}

const TORSO = {
  m: "M-178 332 C-179 232 -174 184 -146 160 C-120 142 -76 132 -40 104 L40 104 C76 132 120 142 146 160 C174 184 179 232 178 332 Z",
  f: "M-148 332 C-150 236 -146 188 -120 164 C-98 148 -62 138 -33 110 L33 110 C62 138 98 148 120 164 C146 188 150 236 148 332 Z",
};
/** everything outside a hole */
function without(hole: string): Path2D {
  const p = new Path2D();
  p.rect(-300, -100, 600, 700);
  p.addPath(path(hole));
  return p;
}
/** how deep the shadow on the far side of the chest goes: shallower on a standing figure, whose arm adds its own */
let far = 0.62;
/** cloth: a base with the light rolling off it, folds, and a weave too fine to see */
function cloth(g: G, d: string, c: string, fem: boolean, folds: string[] = [], weave = 0.05) {
  g.save();
  soft(g, d, 0.9, dim(c, 0.12));
  g.clip(path(d));
  g.fillStyle = c;
  g.fillRect(-200, 60, 400, 300);
  const x = fem ? 104 : 128;
  soft(g, `M${-x - 6} 150 C-90 140 -50 132 -34 120 L-20 170 C-60 176 -96 190 ${-x - 20} 214 Z`, 13, a(lite(c, 0.7), 0.24));
  soft(g, `M30 100 L220 100 L220 360 L70 360 C60 280 56 180 30 100 Z`, 26, a(dim(c, 0.85), far));
  soft(g, `M-220 200 L${-x - 22} 200 C${-x - 14} 250 ${-x - 16} 300 ${-x - 12} 360 L-220 360 Z`, 9, a(dim(c, 0.85), 0.42));
  // where the sleeves are set, and the arms against the body
  both(g, () => {
    soft(g, `M${x} 178 C${x + 7} 220 ${x + 4} 280 ${x + 6} 340 L${x} 340 C${x - 3} 280 ${x} 220 ${x - 2} 180 Z`, 3.2, a(dim(c, 0.92), 0.62));
    soft(g, `M${x - 8} 190 C${x - 16} 206 ${x - 30} 214 ${x - 46} 218 C${x - 28} 208 ${x - 18} 200 ${x - 10} 186 Z`, 3.4, a(dim(c, 0.9), 0.4));
    soft(g, `M${x + 14} 214 C${x + 22} 240 ${x + 20} 270 ${x + 26} 300 C${x + 14} 270 ${x + 12} 240 ${x + 14} 214 Z`, 3.6, a(lite(c, 0.7), 0.13));
  });
  for (const f of folds) {
    soft(g, f, 3, a(dim(c, 0.9), 0.44));
    g.save();
    g.translate(-3, -4);
    soft(g, f, 3.4, a(lite(c, 0.7), 0.12));
    g.restore();
  }
  const r = dice(77);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${weave})` : `rgba(0,0,0,${weave * 1.3})`;
    g.fillRect(r() * 380 - 190, 90 + r() * 250, 0.8, 0.5);
  }
  g.restore();
}
function suitTop(g: G, m: Look) {
  const fem = m.gender !== "m";
  const c = m.suit;
  if (!fem) {
    // a white shirt, the tie's shadow on it
    fill(g, "M-52 104 L0 306 L52 104 Z", "#dfe3ea");
    neck(g, m);
    g.save();
    g.clip(path("M-52 112 L0 306 L52 112 L24 150 L0 142 L-24 150 Z"));
    fill(g, "M-60 90 L60 90 L0 320 Z", "#e6e9ef");
    soft(g, "M8 120 L70 90 L30 320 L4 320 Z", 6, "rgba(60,70,100,0.42)");
    soft(g, "M-3 150 L16 150 L24 262 L6 290 Z", 4, "rgba(30,34,54,0.5)");
    g.restore();
    const blade = "M-6.6 151 L6.6 151 L17 268 L0 288 L-17 268 Z";
    const l = g.createLinearGradient(-15, 0, 18, 0);
    l.addColorStop(0, lite(m.accent, 0.06));
    l.addColorStop(0.45, dim(m.accent, 0.08));
    l.addColorStop(1, dim(m.accent, 0.5));
    fill(g, blade, l);
    g.save();
    g.clip(path(blade));
    for (let i = 0; i < 9; i++) line(g, `M-22 ${176 + i * 15} L22 ${156 + i * 15}`, a(lite(m.accent, 0.7), 0.28), 1.5);
    soft(g, "M-3 152 C-1 168 1 176 0 190 C-4 176 -6 164 -3 152 Z", 1.6, a(dim(m.accent, 0.9), 0.6));
    g.restore();
    fill(g, "M-11 131 C-4 134 4 134 11 131 L7 152 C3 154 -3 154 -7 152 Z", dim(m.accent, 0.1));
    soft(g, "M2 132 L11 131 L7 152 L1 153 Z", 1.6, a(dim(m.accent, 0.9), 0.5));
    soft(g, "M-9 150 L9 150 L8 155 L-8 155 Z", 1.2, "rgba(0,0,0,0.4)");
    // the collar's two wings, their shadow on the shirt
    both(g, (side) => {
      soft(g, "M44 96 C34 114 20 126 10 131 L27 164 L56 122 Z", 2.4, "rgba(20,24,44,0.45)");
      fill(g, "M44 92 C34 112 20 124 9 130 L26 160 L55 118 Z", side === 1 ? "#d5dae3" : "#f1f3f7");
      line(g, "M12 132 L27 156 L51 119", "rgba(120,130,156,0.35)", 0.7);
    });
    g.save();
    g.clip(without("M-52 60 L-50 104 C-42 160 -22 246 0 300 C22 246 42 160 50 104 L52 60 Z"), "evenodd");
    cloth(g, TORSO.m, c, false, ["M-60 262 C-40 280 -16 292 2 300 C-18 300 -44 286 -62 270 Z", "M66 256 C44 276 20 290 4 300 C26 298 52 280 70 264 Z"]);
    g.restore();
    const lapel = "M50 102 L68 122 L90 178 L62 186 L71 204 C54 248 28 290 1 316 L0 298 C22 246 42 160 50 102 Z";
    both(g, (side) => {
      soft(g, lapel, 3.6, "rgba(0,0,0,0.5)");
      const q = g.createLinearGradient(20, 120, 80, 240);
      q.addColorStop(0, side === 1 ? dim(c, 0.16) : lite(c, 0.11));
      q.addColorStop(1, side === 1 ? dim(c, 0.34) : c);
      fill(g, lapel, q);
      line(g, "M68 122 L90 178 L62 186 L71 204 C54 248 28 290 1 316", a(dim(c, 0.8), 0.6), 0.9);
      line(g, "M67 126 L87 176 L60 184", a(lite(c, 0.6), 0.16), 0.7);
    });
    // the breast pocket and a folded square
    line(g, "M-122 226 L-86 220", a(dim(c, 0.9), 0.75), 1.6);
    soft(g, "M-118 224 L-110 211 L-103 220 L-97 209 L-90 220 Z", 0.4, "#e3e6ec");
    return;
  }
  const sh = m.shell ?? "#efe8e2";
  const top = "M-38 132 C-24 154 24 154 38 132 L32 236 L0 294 L-32 236 Z";
  fill(g, "M-42 124 L0 296 L42 124 Z", sh);
  neck(g, m);
  soft(g, top, 0.5, sh);
  g.save();
  g.clip(path(top));
  soft(g, "M4 120 L60 120 L60 300 L6 300 Z", 9, a(dim(sh, 0.9), 0.32));
  soft(g, "M-10 150 C-12 190 -6 230 0 262 C-12 236 -18 190 -16 152 Z M12 152 C14 190 8 226 4 252 C16 226 20 190 18 154 Z", 3, a(dim(sh, 0.9), 0.24));
  g.restore();
  line(g, "M-37 133 C-23 154 23 154 37 133", a(dim(sh, 0.7), 0.3), 0.9);
  chain(g, m.accent);
  g.save();
  g.clip(without("M-52 60 L-41 112 C-40 172 -20 234 0 290 C20 234 40 172 41 112 L52 60 Z"), "evenodd");
  cloth(g, TORSO.f, c, true, ["M-52 250 C-34 272 -14 286 2 296 C-18 296 -42 280 -56 260 Z", "M58 246 C38 270 18 286 4 296 C24 294 48 274 62 256 Z"]);
  g.restore();
  both(g, (side) => {
    const lapel = "M41 110 C54 122 62 132 64 146 C66 166 62 182 54 194 L45 188 C38 238 18 280 0 312 L0 290 C20 234 40 172 41 110 Z";
    soft(g, lapel, 3.4, "rgba(0,0,0,0.42)");
    const q = g.createLinearGradient(10, 130, 70, 240);
    q.addColorStop(0, side === 1 ? dim(c, 0.14) : lite(c, 0.12));
    q.addColorStop(1, side === 1 ? dim(c, 0.32) : c);
    fill(g, lapel, q);
    line(g, "M64 146 C66 166 62 182 54 194 L45 188 C38 238 18 280 0 312", a(dim(c, 0.8), 0.5), 0.8);
  });
}
function chain(g: G, c: string) {
  soft(g, "M-30 112 C-21 150 21 150 30 112 C21 154 -21 154 -30 112 Z", 1.2, "rgba(50,14,6,0.34)");
  line(g, "M-30 108 C-22 149 22 149 30 108", "rgba(206,172,104,0.95)", 1);
  soft(g, oval(0, 139.6, 3, 3.6), 0.4, dim(c, 0.06));
  soft(g, oval(-0.9, 138.4, 0.9, 1), 0.3, "rgba(255,255,255,0.85)");
}
/** a sheath dress: a plain colour, a scooped neck, sleeves to the elbow */
function dressTop(g: G, m: Look) {
  neck(g, m);
  const chest = "M-24 108 C-36 126 -60 136 -80 146 L-62 200 L62 200 L80 146 C60 136 36 126 24 108 Z";
  const dark = shade(m.skin, 1);
  soft(g, chest, 2.6, shade(m.skin, 0.1));
  g.save();
  g.clip(path("M-52 118 L-88 144 L-62 200 L62 200 L88 144 L52 118 Z"));
  soft(g, "M30 90 L120 90 L120 210 L40 210 Z", 12, a(dark, 0.42));
  both(g, () => {
    soft(g, "M8 143 C24 138 44 140 66 134 C46 146 24 146 9 149 Z", 2.4, a(dark, 0.4));
    soft(g, "M12 137 C28 132 46 134 62 128 C46 137 28 138 13 141 Z", 2, "rgba(255,240,226,0.26)");
  });
  soft(g, oval(0, 146, 4, 6), 2.6, a(dark, 0.4));
  g.restore();
  const hole = "M-80 40 L-78 142 C-62 172 -38 190 0 192 C38 190 62 172 78 142 L80 40 Z";
  soft(g, "M-78 142 C-62 172 -38 190 0 192 C38 190 62 172 78 142 C62 166 38 184 0 186 C-38 184 -62 166 -78 142 Z", 2.4, a(dark, 0.6));
  g.save();
  g.clip(without(hole), "evenodd");
  cloth(g, TORSO.f, m.suit, true, [
    "M-74 236 C-50 252 -20 258 0 256 C-24 266 -56 256 -78 244 Z",
    "M74 230 C52 250 24 258 6 257 C30 266 58 254 78 240 Z",
    "M-56 290 C-34 302 -8 306 14 302 C-10 314 -40 306 -60 298 Z",
  ], 0.035);
  g.restore();
  line(g, "M-78 142 C-62 172 -38 190 0 192 C38 190 62 172 78 142", a(dim(m.suit, 0.8), 0.5), 1);
  chain(g, "#d9b872");
}
/** a chosŏn-ot: a short jacket with a white collar band, tied with one long ribbon, over a high skirt */
function hanbokTop(g: G, m: Look) {
  neck(g, m);
  const c = m.suit;
  const skirt = mix(c, "#b3174f", 0.36);
  const body = "M-168 332 C-171 230 -156 180 -116 158 C-92 145 -60 134 -38 108 L38 108 C60 134 92 145 116 158 C156 180 171 230 168 332 Z";
  g.save();
  g.clip(without("M-50 60 L-46 104 C-34 140 -16 162 8 182 C22 158 36 132 46 104 L50 60 Z"), "evenodd");
  cloth(g, body, c, true, ["M-60 200 C-44 214 -30 222 -10 226 C-32 232 -52 220 -66 208 Z", "M84 214 C70 232 58 240 48 244 C66 246 82 232 92 220 Z"], 0.03);
  g.restore();
  g.save();
  g.clip(path(body));
  const sk = "M-94 340 C-90 300 -86 276 -80 262 C-40 270 40 270 80 262 C86 276 90 300 94 340 Z";
  soft(g, sk, 2.6, "rgba(80,10,40,0.45)");
  fill(g, sk, skirt);
  g.save();
  g.clip(path(sk));
  for (let i = -8; i <= 8; i++) {
    soft(g, `M${i * 10} 262 L${i * 11.6 + 3} 340 L${i * 11.6 - 1} 340 Z`, 1.6, a(dim(skirt, 0.8), 0.34));
    soft(g, `M${i * 10 - 4} 264 L${i * 11.6 - 5} 340 L${i * 11.6 - 7} 340 Z`, 1.6, a(lite(skirt, 0.7), 0.22));
  }
  soft(g, "M-96 258 C-40 270 40 270 96 258 L96 268 C40 280 -40 280 -96 268 Z", 3, "rgba(60,6,30,0.4)");
  g.restore();
  // the overlapping front and its bands
  const front = "M-48 106 C-32 152 -2 194 42 220 L30 242 C-22 214 -56 166 -64 118 Z";
  soft(g, front, 3, "rgba(110,20,60,0.36)");
  fill(g, front, lite(c, 0.24));
  fill(g, "M47 106 C36 142 18 170 -4 192 L-17 178 C6 158 24 134 32 106 Z", lite(c, 0.12));
  soft(g, "M44 102 C32 136 16 162 -6 184 L-13 175 C8 153 22 130 31 102 Z", 0.5, "#e9e5e8");
  soft(g, "M-45 102 C-30 148 0 186 43 212 L37 223 C-12 196 -43 154 -55 110 Z", 2, "rgba(90,20,50,0.34)");
  soft(g, "M-45 102 C-30 148 0 186 43 212 L37 222 C-12 195 -43 153 -54 110 Z", 0.5, "#f6f3f5");
  // the ribbon: one loop and two long tails
  const r = mix(c, "#9a0f45", 0.74);
  const tails = "M30 220 C28 258 18 296 8 340 L34 340 C41 296 45 254 42 220 Z M40 218 C53 254 60 296 64 340 L88 340 C80 292 66 250 51 218 Z";
  const loop = "M35 216 C12 194 -30 197 -32 217 C-31 236 8 236 35 222 Z";
  soft(g, tails, 3, "rgba(70,6,30,0.45)");
  fill(g, tails, r);
  soft(g, loop, 3, "rgba(70,6,30,0.45)");
  fill(g, loop, r);
  g.save();
  g.clip(path(tails));
  soft(g, "M34 220 L38 340 L30 340 Z M54 230 L74 340 L66 340 Z", 2, a(dim(r, 0.8), 0.5));
  g.restore();
  soft(g, "M30 217 C10 206 -18 206 -26 216 C-14 212 10 212 30 219 Z", 1.4, a(lite(r, 0.6), 0.4));
  soft(g, "M30 222 C10 230 -14 230 -24 222 C-10 226 10 224 30 220 Z", 1.6, a(dim(r, 0.8), 0.5));
  soft(g, oval(39, 219, 8.6, 7.4), 0.6, dim(r, 0.12));
  soft(g, oval(36.6, 216.4, 3, 2), 1.4, a(lite(r, 0.7), 0.5));
  g.restore();
}
/** shirtsleeves and a loosened tie: a long night at the wall */
function shirtTop(g: G, m: Look) {
  const c = "#cdd9ea";
  neck(g, m);
  g.save();
  g.clip(without("M-46 60 L-42 104 L0 166 L42 104 L46 60 Z"), "evenodd");
  cloth(g, TORSO.m, c, false, [
    "M-104 206 C-78 222 -56 226 -34 224 C-58 236 -88 226 -110 214 Z",
    "M104 206 C80 224 58 230 34 230 C60 240 88 230 112 214 Z",
    "M-86 268 C-60 284 -36 288 -16 286 C-38 298 -66 290 -90 276 Z",
  ], 0.03);
  g.restore();
  soft(g, "M-2 166 L2 166 L2 340 L-2 340 Z", 1.2, "rgba(60,76,110,0.4)");
  const tie = "M-6 178 L7 177 L20 300 L4 326 L-14 302 Z";
  soft(g, "M0 180 L16 178 L28 300 L14 326 L-4 304 Z", 4, "rgba(30,36,60,0.42)");
  const l = g.createLinearGradient(-14, 0, 20, 0);
  l.addColorStop(0, lite(m.suit, 0.06));
  l.addColorStop(1, dim(m.suit, 0.42));
  fill(g, tie, l);
  g.save();
  g.clip(path(tie));
  for (let i = 0; i < 10; i++) line(g, `M-22 ${206 + i * 14} L26 ${184 + i * 14}`, a(lite(m.suit, 0.7), 0.3), 1.5);
  g.restore();
  fill(g, "M-9 156 C-3 159 4 158 10 155 L7 178 L-6 179 Z", dim(m.suit, 0.08));
  soft(g, "M2 158 L10 155 L7 178 L1 179 Z", 1.6, a(dim(m.suit, 0.9), 0.5));
  both(g, (side) => {
    const wing = "M48 88 C38 112 20 136 4 152 L30 182 L62 122 Z";
    soft(g, wing, 3, "rgba(20,28,54,0.42)");
    fill(g, wing, side === 1 ? "#c6d1e2" : "#e8eef7");
    line(g, "M7 154 L30 178 L59 122", "rgba(90,106,140,0.3)", 0.7);
  });
  // the pass round his neck
  line(g, "M-60 126 C-54 196 -48 234 -42 256 M60 126 C42 196 -8 240 -36 256", "rgba(16,22,44,0.24)", 5);
  line(g, "M-61 123 C-55 194 -49 232 -43 254 M59 123 C41 194 -9 238 -37 254", dim(m.accent, 0.18), 3);
  const card = new Path2D();
  card.roundRect(-60, 254, 40, 54, 3);
  soft(g, card, 3, "rgba(16,22,44,0.42)");
  fill(g, card, "#eef0f3");
  g.fillStyle = dim(m.accent, 0.12);
  g.fillRect(-60, 262, 40, 11);
  g.fillStyle = "#9aa3b2";
  g.fillRect(-53, 280, 14, 17);
  g.fillRect(-35, 282, 11, 2);
  g.fillRect(-35, 288, 8, 2);
}
function hoodieTop(g: G, m: Look, tee: boolean) {
  neck(g, m);
  g.save();
  g.clip(without("M-46 60 L-44 108 C-30 148 30 148 44 108 L46 60 Z"), "evenodd");
  cloth(g, TORSO.m, m.suit, false, ["M-90 230 C-64 248 -40 252 -18 250 C-42 262 -70 254 -94 240 Z", "M92 226 C70 246 46 252 24 251 C48 262 74 252 98 236 Z"]);
  g.restore();
  if (tee) {
    line(g, "M-45 109 C-31 149 31 149 45 109", dim(m.suit, 0.3), 5);
    soft(g, "M-48 114 C-32 156 32 156 48 114 C32 162 -32 162 -48 114 Z", 2, "rgba(0,0,0,0.4)");
  } else {
    const hood = "M-74 134 C-80 84 -50 72 -42 96 C-30 150 30 150 42 96 C50 72 80 84 74 134 C46 186 -46 186 -74 134 Z";
    soft(g, hood, 4, "rgba(0,0,0,0.5)");
    fill(g, hood, dim(m.suit, 0.16));
    line(g, "M-24 160 C-27 184 -25 206 -28 230 M24 160 C27 184 25 206 28 230", "#cfcfcf", 3);
  }
  g.fillStyle = m.accent;
  g.globalAlpha = 0.85;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 9 : 21;
    const q = -Math.PI / 2 + (i * Math.PI) / 5;
    g.lineTo(Math.cos(q) * r, 252 + Math.sin(q) * r);
  }
  g.closePath();
  g.fill();
  g.globalAlpha = 1;
}
function top(g: G, m: Look) {
  const o = m.outfit ?? "suit";
  if (o === "hanbok") hanbokTop(g, m);
  else if (o === "dress") dressTop(g, m);
  else if (o === "shirt") shirtTop(g, m);
  else if (o === "hoodie") hoodieTop(g, m, false);
  else if (o === "tee") hoodieTop(g, m, true);
  else suitTop(g, m);
}
/** how far the shoulders come up toward the chin */
const NECK = 19;
const chest = (g: G, m: Look) => {
  g.save();
  g.translate(0, -NECK);
  sprite(g, `t|${idOf(m)}`, -190, 36, 380, 300, (q) => {
    top(q, m);
    light(q, -170, 170, 30, 320);
  });
  g.restore();
};

/** a presenter seen from the chest up, in the bust's own coordinates (viewBox -180 -110 360 420) */
export function bust(g: G, m: Look, s: FaceState, photo?: Photo | null) {
  if (!photo) hairBehind(g, m, s.turn);
  chest(g, m);
  face(g, m, s, photo);
}

// ── standing up ──────────────────────────────────────────────────────────────
/** Each pose: how far each upper arm is lifted from hanging straight down, then how far each elbow is
 *  bent on top of that (degrees; screen-left arm first; for that arm a lift goes out to the left). */
export type Arms = [number, number, number, number];
export const ARMS: Record<Pose, Arms> = {
  idle: [9, 15, -13, -39],
  point: [84, 15, 14, -39],
  tap: [62, 15, 34, -39],
  // both hands to the head
  shock: [128, 128, 110, 110],
  // fists up
  cheer: [140, 140, 26, 26],
  spin: [52, 52, 30, 30],
  faint: [16, 18, -8, -8],
  // one hand to the brow
  sweat: [9, 128, -13, 108],
};

/** The figure is drawn from landmarks measured in heads: the head is 97 units tall, the whole person
 *  seven and a half of them. The weight is on the leg at screen right; the other knee is loose. */
const HEAD = 0.585;
const HX = 180, HY = 87;
interface Build {
  /** the shoulder joints, and the size of the arm at the shoulder, elbow and wrist */
  sl: [number, number];
  sr: [number, number];
  arm: [number, number, number];
  upper: number;
  fore: number;
}
const BUILD: Record<"m" | "f", Build> = {
  m: { sl: [108, 190], sr: [254, 190], arm: [23, 17.5, 11.5], upper: 112, fore: 98 },
  f: { sl: [122, 188], sr: [240, 188], arm: [18.5, 14, 9.5], upper: 106, fore: 92 },
};
type Pt = [number, number];

/** A limb or a finger: a tube along a line of points, each with its own thickness, shaded by laying
 *  narrower and lighter tubes on it, each moved a little toward the light. */
function tube(g: G, pts: Pt[], rad: number[], dark: string, mid: string, lit: string, steps = 9, butt = false) {
  const n = pts.length;
  const norm: Pt[] = pts.map((_, i) => {
    const [ax, ay] = pts[Math.max(0, i - 1)], [bx, by] = pts[Math.min(n - 1, i + 1)];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    return [-(by - ay) / l, (bx - ax) / l];
  });
  for (let k = 0; k < steps; k++) {
    const u = k / (steps - 1);
    const w = 1 - 0.86 * u;
    g.beginPath();
    const at = (i: number, side: 1 | -1): Pt => {
      const [nx, ny] = norm[i];
      // the light is up and to the left
      const toward = (nx * -0.62 + ny * -0.78) * rad[i] * 0.52 * u;
      return [pts[i][0] + nx * (side * rad[i] * w + toward), pts[i][1] + ny * (side * rad[i] * w + toward)];
    };
    g.moveTo(...at(0, 1));
    for (let i = 1; i < n; i++) g.lineTo(...at(i, 1));
    // round ends
    const [ex, ey] = [(at(n - 1, 1)[0] + at(n - 1, -1)[0]) / 2, (at(n - 1, 1)[1] + at(n - 1, -1)[1]) / 2];
    const ea = Math.atan2(norm[n - 1][1], norm[n - 1][0]);
    if (!butt) g.arc(ex, ey, rad[n - 1] * w, ea, ea + Math.PI, true);
    for (let i = n - 1; i >= 0; i--) g.lineTo(...at(i, -1));
    const [sx, sy] = [(at(0, 1)[0] + at(0, -1)[0]) / 2, (at(0, 1)[1] + at(0, -1)[1]) / 2];
    const sa = Math.atan2(-norm[0][1], -norm[0][0]);
    if (!butt) g.arc(sx, sy, rad[0] * w, sa, sa + Math.PI, true);
    g.closePath();
    g.fillStyle = u < 0.5 ? mix(dark, mid, u * 2) : mix(mid, lit, (u - 0.5) * 2);
    g.fill();
  }
}
const skinTube = (g: G, m: Look, pts: Pt[], r: number[], steps = 7) => tube(g, pts, r, shade(m.skin, 0.52), shade(m.skin, 0.1), lite(m.skin, 0.12), steps);

/** the part of a shoulder where a sleeve may be blended into the body: under the slope of the neck */
function shoulder(fem: boolean, side: 1 | -1): Path2D {
  const y = fem ? 169 : 167;
  return path(side < 0 ? `M96 ${y + 4} L112 ${y} L150 ${y - 14} L150 230 L96 230 Z` : `M266 ${y + 4} L251 ${y} L211 ${y - 14} L211 230 L266 230 Z`);
}

type Hand = "rest" | "point" | "open" | "flat";
/** a hand at the wrist, drawn along its own y axis; `thumb` is the side its thumb is on */
function hand(g: G, m: Look, x: number, y: number, angle: number, kind: Hand, thumb: 1 | -1, size = 1) {
  const k = (m.gender === "m" ? 1 : 0.86) * size;
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(thumb * k, k);
  const finger = (x0: number, y0: number, a0: number, len: number, curl: number, r: number) => {
    const p: Pt[] = [[x0, y0]];
    let a1 = a0, px = x0, py = y0;
    for (let i = 0; i < 3; i++) {
      px += (Math.sin(a1) * len) / 3;
      py += (Math.cos(a1) * len) / 3;
      p.push([px, py]);
      a1 += curl;
    }
    skinTube(g, m, p, [r, r * 0.95, r * 0.86, r * 0.7], 5);
  };
  const palm = () => {
    // the back of the hand, wider at the knuckles
    const d = "M-7.6 -6 C-9 6 -11 16 -10.6 27 C-6 31 6 31 10.4 27 C11 16 9.4 6 7.8 -6 Z";
    const l = g.createLinearGradient(-10, 0, 11, 6);
    l.addColorStop(0, lite(m.skin, 0.1));
    l.addColorStop(0.5, shade(m.skin, 0.06));
    l.addColorStop(1, shade(m.skin, 0.42));
    fill(g, d, l);
  };
  if (kind === "rest") {
    // hanging loose: the fingers curl in, one behind another
    finger(7.6, 24, 0.02, 21, -0.2, 3.9);
    finger(3, 26, 0, 26, -0.2, 4.3);
    finger(-2, 26.5, -0.02, 28, -0.2, 4.5);
    finger(-6.8, 25, -0.06, 26, -0.18, 4.4);
    palm();
    finger(-8, 4, -0.42, 27, 0.2, 4.7);
  } else if (kind === "point") {
    // the forefinger out, the rest folded under
    finger(-6.6, 24, -0.03, 33, 0.02, 4.3);
    palm();
    for (const [fx, fy, r] of [[8, 26, 4.4], [3.2, 28, 4.8], [-1.8, 28.4, 4.9]] as const) skinTube(g, m, [[fx, fy], [fx - 0.6, fy + 4], [fx - 1.4, fy + 6.4]], [r, r, r * 0.92], 5);
    finger(-8.4, 8, -0.24, 22, 0.28, 4.6);
  } else if (kind === "flat") {
    // fingers together, laid on something
    finger(7.4, 24, 0.1, 24, -0.04, 4);
    finger(2.9, 26, 0.05, 30, -0.03, 4.3);
    finger(-1.9, 26.5, 0, 32, -0.02, 4.4);
    finger(-6.6, 25, -0.06, 29, 0, 4.3);
    palm();
    finger(-8.4, 7, -0.62, 25, 0.1, 4.6);
  } else {
    // spread
    finger(8, 23, 0.36, 24, -0.05, 3.9);
    finger(3, 26, 0.12, 31, -0.03, 4.2);
    finger(-2, 26.5, -0.07, 33, 0, 4.3);
    finger(-7, 24.5, -0.26, 30, 0.03, 4.2);
    palm();
    finger(-8.6, 8, -0.86, 27, 0.1, 4.6);
  }
  g.restore();
}

/** the lower half's cloth: painted once over a silhouette */
function shapeCloth(g: G, d: string, c: string, paint: (g: G) => void) {
  soft(g, d, 0.5, dim(c, 0.14));
  g.save();
  g.clip(path(d));
  g.fillStyle = c;
  g.fillRect(-20, -20, 400, 800);
  paint(g);
  const r = dice(311);
  for (let i = 0; i < 5000; i++) {
    g.fillStyle = r() < 0.5 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.05)";
    g.fillRect(90 + r() * 180, 150 + r() * 590, 0.8, 0.5);
  }
  g.restore();
}
const trouserColor = (m: Look) => (m.outfit === "shirt" ? (m.legs ?? "#3a4152") : m.outfit === "hoodie" || m.outfit === "tee" ? "#39465c" : dim(m.suit, 0.1));

function legs(g: G, m: Look) {
  const fem = m.gender !== "m";
  const c = trouserColor(m);
  const D = (o: number) => a(dim(c, 0.92), o);
  const L = (o: number) => a(lite(c, 0.75), o);
  // shoes first, the hems break over them
  const shoe = (d: string, sole: string, hi: Path2D, col: string) => {
    soft(g, d, 0.4, col);
    g.save();
    g.clip(path(d));
    fill(g, d, col);
    soft(g, hi, 2.6, "rgba(255,244,232,0.34)");
    soft(g, sole, 2.4, "rgba(0,0,0,0.6)");
    g.restore();
  };
  if (fem) {
    const col = "#17131a";
    // pointed courts: the loose foot turned out, the other toward us
    shoe("M128 700 C136 696 148 698 151 706 C150 718 144 726 134 732 C124 738 112 743 104 744 C99 744 99 740 103 737 C113 730 122 716 128 700 Z", "M96 738 L160 726 L160 752 L96 752 Z", oval(122, 730, 9, 3, -0.5), col);
    fill(g, "M146 712 L150 708 L149 742 L146 742 Z", col);
    shoe("M202 702 C208 697 222 697 228 702 C231 716 230 730 224 743 C220 748 210 748 206 743 C200 730 199 716 202 702 Z", "M196 736 L234 736 L234 752 L196 752 Z", oval(211, 722, 3.4, 9), col);
  } else {
    const col = m.outfit === "tee" || m.outfit === "hoodie" ? "#d5d8dd" : "#2a1b15";
    shoe("M112 700 C124 694 142 696 148 704 C150 716 146 726 136 732 C122 740 104 747 90 747 C80 747 78 740 84 734 C94 726 106 716 112 700 Z", "M72 738 L152 726 L152 756 L72 756 Z", oval(106, 726, 13, 4, -0.5), col);
    shoe("M198 700 C208 694 228 694 237 700 C242 714 243 730 238 743 C232 751 208 751 201 744 C195 730 195 714 198 700 Z", "M190 738 L246 738 L246 756 L190 756 Z", oval(212, 722, 5, 11), col);
  }
  const left = fem
    ? "M128 330 C120 362 117 396 119 430 C121 480 126 522 131 562 C131 612 126 662 123 706 C131 712 146 712 154 706 C160 660 167 612 170 566 C176 516 182 470 184 418 L184 330 Z"
    : "M126 326 C119 356 116 390 116 420 C115 476 117 524 119 562 C116 612 108 664 102 708 C114 716 140 717 152 710 C160 662 169 612 172 566 C178 516 184 470 185 420 L185 326 Z";
  const right = fem
    ? "M178 330 L178 418 C182 470 190 518 194 564 C197 612 199 662 199 708 C207 714 223 714 231 708 C234 662 236 612 236 564 C240 516 244 476 243 430 C243 396 240 362 232 330 Z"
    : "M177 326 L177 420 C181 470 188 518 192 564 C195 612 195 664 194 712 C206 719 230 719 241 712 C243 664 243 612 242 564 C246 516 249 474 248 420 C248 390 244 356 236 326 Z";
  // the leg at the back, then the one with the weight on it
  shapeCloth(g, left, c, (q) => {
    soft(q, "M150 340 C158 440 160 560 146 720 L190 720 L190 340 Z", 9, D(0.62));
    soft(q, "M132 350 C126 440 130 540 128 600 C126 650 120 690 116 716 L128 716 C134 680 140 640 141 590 C142 530 138 440 144 350 Z", 6, L(0.24));
    soft(q, "M112 340 L120 340 C116 440 118 540 118 600 L100 716 L90 716 Z", 5, D(0.4));
    // the bent knee pulls the cloth: a few folds behind it, a smooth cap in front, the hem's break
    for (const f of ["M172 540 C160 550 148 552 138 548 C150 558 162 558 172 550 Z", "M172 566 C156 572 142 572 132 566 C144 580 160 580 172 574 Z", "M168 604 C158 608 148 606 142 600 C150 614 162 614 168 611 Z"]) soft(q, f, 3, D(0.34));
    soft(q, oval(139, 556, 11, 17), 7, L(0.22));
    soft(q, "M152 690 C138 698 122 698 110 690 C122 706 140 706 152 698 Z", 2.6, D(0.36));
    soft(q, "M150 676 C142 680 134 680 128 676 C134 686 144 686 150 682 Z", 2.4, D(0.26));
  });
  shapeCloth(g, right, c, (q) => {
    soft(q, "M218 340 C226 440 226 580 226 720 L260 720 L260 340 Z", 8, D(0.62));
    soft(q, "M196 360 C198 440 204 540 207 600 C208 650 207 690 207 716 L218 716 C219 680 220 640 219 590 C218 530 212 440 208 360 Z", 6, L(0.25));
    soft(q, "M174 330 L182 330 C184 430 192 520 196 580 L196 720 L170 720 Z", 5, D(0.5));
    for (const f of ["M242 562 C230 570 220 571 211 567 C220 579 232 579 242 571 Z", "M194 590 C204 594 212 593 219 588 C212 600 202 601 194 597 Z"]) soft(q, f, 3, D(0.28));
    soft(q, "M194 694 C206 701 220 701 231 694 C222 708 206 708 194 702 Z", 2.6, D(0.36));
    soft(q, "M241 680 C232 685 224 685 217 681 C224 691 234 691 241 687 Z", 2.4, D(0.26));
  });
  // where the legs meet: the seat's shadow and the pull across the hips
  const seat = fem ? "M122 326 L238 326 L246 430 L184 452 L116 430 Z" : "M120 322 L242 322 L250 430 L184 454 L114 430 Z";
  g.save();
  g.clip(path(seat));
  g.clip(new Path2D(`${left} ${right}`));
  soft(g, "M181 372 C178 392 178 410 181 440 L186 440 C188 410 187 392 185 372 Z", 2.4, D(0.5));
  for (const f of ["M184 408 C170 404 152 394 138 378 C154 402 170 414 184 416 Z", "M184 410 C198 404 214 394 230 376 C214 402 198 414 184 418 Z", "M184 424 C174 426 160 422 148 414 C160 430 174 434 184 432 Z"]) soft(g, f, 3.4, D(0.24));
  soft(g, "M110 316 L254 316 L254 336 C214 344 150 344 110 336 Z", 5, D(0.42));
  // the fly and the slant pockets
  if (!fem) line(g, "M183 340 C184 360 184 376 181 390", D(0.7), 1);
  line(g, fem ? "M136 340 C132 352 128 362 123 370 M226 340 C230 352 234 362 240 370" : "M136 338 C132 354 126 366 120 376 M228 338 C234 354 240 366 246 376", D(0.75), 1.1);
  g.restore();
}

/** everything on a standing figure that stays still: legs, body, neck and clothes */
function standing(g: G, m: Look) {
  const fem = m.gender !== "m";
  const gown = m.outfit === "dress" || m.outfit === "hanbok";
  const jacket = !gown && m.outfit !== "shirt" && m.outfit !== "tee" && m.outfit !== "hoodie";
  const upper = m.outfit === "shirt" ? "#cdd9ea" : m.suit;
  const D = (o: number) => a(dim(upper, 0.92), o);
  const L = (o: number) => a(lite(upper, 0.75), o);
  if (gown) bareLegs(g, m);
  else legs(g, m);
  // The body: shoulders sloping from the neck, the ribs, the waist, the hips. The arms are drawn over it.
  const body = gown
    ? "M160 146 C152 158 136 164 118 170 C113 173 111 184 113 197 L122 232 C126 258 132 280 138 302 C130 334 120 366 118 398 C118 440 122 484 128 532 C160 542 204 542 236 532 C242 484 246 440 244 398 C242 366 230 334 222 302 C230 280 236 258 240 232 L249 197 C251 184 249 173 242 170 C226 164 210 158 202 146 Z"
    : jacket
      ? fem
        ? "M160 146 C152 158 134 163 116 169 C111 172 109 184 111 197 L121 234 C125 260 132 282 137 304 C130 334 120 362 116 398 C136 408 160 412 178 410 L190 410 C208 412 230 408 247 398 C243 362 231 334 224 304 C230 282 237 260 241 234 L251 197 C253 184 251 172 243 169 C228 163 210 158 202 146 Z"
        : "M156 144 C148 157 126 160 108 166 C99 170 95 184 98 200 L108 240 C112 268 118 292 119 316 C115 352 110 392 108 432 C132 442 154 444 170 438 L188 438 C204 444 230 442 254 432 C252 392 248 352 244 316 C246 292 251 268 254 240 L264 200 C267 184 263 170 254 166 C236 160 214 157 206 144 Z"
      : fem
        ? "M160 146 C152 158 136 164 118 170 C113 173 111 184 113 197 L122 234 C126 260 131 282 134 304 C131 316 129 324 128 336 L233 336 C232 324 230 316 227 304 C231 282 236 260 240 234 L249 197 C251 184 249 173 242 170 C226 164 210 158 202 146 Z"
        : "M157 144 C149 157 128 161 110 168 C101 172 98 184 101 200 L111 240 C114 268 119 292 123 314 C121 322 121 328 123 336 L240 336 C242 328 242 322 240 314 C243 292 248 268 251 240 L261 200 C264 184 261 172 252 168 C234 161 213 157 205 144 Z";
  soft(g, body, 0.5, dim(upper, 0.14));
  const shape = new Path2D(body);
  shape.addPath(path("M148 178 L214 178 L212 122 L150 122 Z"));
  g.save();
  g.clip(shape);
  fill(g, body, upper);
  g.save();
  g.translate(HX, HY - NECK * HEAD);
  g.scale(HEAD, HEAD);
  far = 0.3;
  top(g, m);
  far = 0.62;
  g.restore();
  // below the bust's own drawing, one piece of cloth to the hem, blended in
  soft(g, "M40 244 L320 244 L320 620 L40 620 Z", 6, upper);
  const w = fem ? 40 : 54; // half the waist
  // light down the near side, shadow round the far one, the hollow of the waist
  soft(g, `M${181 - w - 4} 190 C${181 - w + 10} 250 ${181 - w + 4} 300 ${181 - w - 4} 340 L${181 - w - 6} 560 L${181 - w + 16} 560 C${181 - w + 24} 440 ${181 - w + 26} 330 ${181 - w + 28} 240 Z`, 10, L(0.17));
  soft(g, `M${181 + w - 18} 150 C${181 + w - 8} 240 ${181 + w - 22} 300 ${181 + w - 16} 340 L${181 + w - 6} 560 L320 560 L320 150 Z`, 12, D(0.58));
  soft(g, `M60 236 L${181 - w - 14} 236 C${181 - w - 4} 270 ${181 - w} 296 ${181 - w + 2} 320 L${181 - w - 6} 560 L60 560 Z`, 5, D(0.42));
  // under each arm
  soft(g, fem ? "M104 214 C116 224 126 240 130 262 C120 250 110 236 100 226 Z" : "M86 214 C100 226 114 244 120 268 C108 252 96 238 84 228 Z", 4, D(0.5));
  soft(g, fem ? "M258 214 C246 224 238 240 232 262 C242 250 252 236 262 226 Z" : "M276 214 C262 226 250 244 244 268 C256 252 266 238 278 228 Z", 4, D(0.5));
  if (m.outfit === "shirt" || m.outfit === "tee" || m.outfit === "hoodie") {
    // the cloth gathers where it's tucked in: more on the loose side
    for (const f of [
      "M122 306 C132 316 142 321 152 321 C142 329 130 324 120 314 Z", "M128 268 C137 284 141 300 141 322 C146 302 143 282 134 266 Z",
      "M236 292 C228 306 222 316 220 327 C227 318 236 308 241 298 Z", "M206 330 C206 320 207 312 210 303 C204 312 201 322 202 331 Z",
    ]) soft(g, f, 2.8, D(0.24));
    if (m.outfit === "shirt") {
      const tie = "M174 236 L190 236 L195 306 L184 324 L171 308 Z";
      soft(g, "M182 236 L198 236 L203 306 L192 326 L178 310 Z", 3, "rgba(30,36,60,0.4)");
      fill(g, tie, dim(m.suit, 0.12));
      g.save();
      g.clip(path(tie));
      for (let i = 0; i < 11; i++) line(g, `M166 ${250 + i * 8} L202 ${236 + i * 8}`, a(lite(m.suit, 0.7), 0.26), 1);
      soft(g, "M186 230 L204 230 L204 330 L188 330 Z", 3, a(dim(m.suit, 0.9), 0.5));
      g.restore();
    }
  } else if (gown) {
    soft(g, "M136 300 C160 310 202 310 224 300 C202 316 160 316 136 300 Z", 1.8, D(0.6));
    for (const f of ["M150 316 C142 390 138 460 138 540 L146 540 C146 460 150 390 156 316 Z", "M210 316 C218 390 224 460 226 540 L218 540 C216 460 210 390 204 316 Z", "M181 320 C178 400 176 470 172 540 L180 540 C184 470 186 400 185 320 Z"]) soft(g, f, 3, D(0.4));
    soft(g, "M118 516 L250 516 L250 544 L118 544 Z", 5, D(0.4));
  } else {
    // the jacket: its overlapping edge, buttons, flaps, and the pull from the button to each side
    const y = fem ? 300 : 296;
    const hem = fem ? 412 : 442;
    soft(g, `M182 ${y - 30} C184 ${y + 6} 186 ${y + 40} ${fem ? 196 : 204} ${hem} L${fem ? 206 : 216} ${hem} C192 ${y + 44} 189 ${y + 6} 186 ${y - 30} Z`, 1.6, D(0.75));
    for (const f of [
      `M184 ${y} C168 ${y - 3} 152 ${y - 12} 140 ${y - 24} C152 ${y - 6} 168 ${y + 5} 184 ${y + 3} Z`, `M186 ${y} C200 ${y - 3} 214 ${y - 12} 224 ${y - 24} C214 ${y - 6} 200 ${y + 5} 186 ${y + 3} Z`,
      `M182 ${y + 6} C166 ${y + 14} 152 ${y + 28} 142 ${y + 44} C150 ${y + 22} 164 ${y + 8} 182 ${y + 3} Z`, `M188 ${y + 6} C204 ${y + 14} 218 ${y + 28} 228 ${y + 44} C220 ${y + 22} 206 ${y + 8} 188 ${y + 3} Z`,
    ]) soft(g, f, 2.2, D(0.4));
    for (const dy of fem ? [0] : [0, 26]) {
      soft(g, oval(185, y + dy + 1, 3.6, 3.6), 0.9, "rgba(0,0,0,0.6)");
      fill(g, oval(184.4, y + dy, 2.9, 2.9), dim(upper, 0.5));
    }
    if (fem) line(g, "M134 352 L156 356 M208 356 L230 352", D(0.6), 1.3);
    else {
      soft(g, "M122 362 L156 366 L156 378 L121 374 Z M210 366 L242 362 L243 374 L210 378 Z", 1.2, D(0.4));
      line(g, "M122 361 L156 365 M210 365 L242 361", D(0.75), 1.4);
    }
    // the hem's own shadow on the trousers is above the cloth's edge
    soft(g, `M90 ${hem - 14} L280 ${hem - 14} L280 ${hem + 8} L90 ${hem + 8} Z`, 4, D(0.3));
  }
  g.restore();
  if (m.outfit === "shirt") {
    const x0 = fem ? 128 : 122, x1 = fem ? 233 : 241;
    const belt = `M${x0} 328 C${x0 + 30} 334 ${x1 - 30} 334 ${x1} 328 L${x1 + 0.6} 339 C${x1 - 30} 345 ${x0 + 30} 345 ${x0 - 0.6} 339 Z`;
    fill(g, belt, "#2a1c15");
    g.save();
    g.clip(path(belt));
    soft(g, `M${x0} 327 C${x0 + 30} 333 ${x1 - 60} 333 ${x1 - 30} 331 L${x1 - 30} 334 C${x1 - 60} 337 ${x0 + 30} 337 ${x0} 331 Z`, 1.2, "rgba(255,240,226,0.3)");
    g.restore();
    g.lineWidth = 1.8;
    g.strokeStyle = "#c2ab70";
    g.strokeRect(177, 331.4, 13, 11);
  }
}
/** bare legs and courts under a knee-length hem */
function bareLegs(g: G, m: Look) {
  const dark = shade(m.skin, 1);
  const col = dim(m.suit, 0.4);
  const leg = (d: string, lit: string, sh: string) => {
    soft(g, d, 0.5, shade(m.skin, 0.12));
    g.save();
    g.clip(path(d));
    fill(g, d, shade(m.skin, 0.12));
    soft(g, sh, 4, a(dark, 0.6));
    soft(g, lit, 3.4, "rgba(255,240,226,0.34)");
    soft(g, "M100 510 L260 510 L260 552 L100 552 Z", 8, a(dark, 0.6));
    g.restore();
  };
  // knees, then the swell of the calf, then a narrow ankle
  leg("M134 520 C133 548 133 566 135 584 C130 608 130 632 134 656 C137 676 138 692 137 708 L151 708 C153 690 157 672 161 652 C166 626 165 604 163 584 C166 564 168 544 170 520 Z", "M142 560 C140 600 140 640 143 700 L147 700 C147 640 148 600 150 560 Z", "M160 520 L180 520 L168 660 L152 712 L148 712 C156 660 160 600 160 520 Z");
  leg("M186 520 C188 546 191 566 194 584 C191 608 192 632 198 656 C202 676 205 692 205 708 L220 708 C221 690 225 672 229 652 C233 626 231 604 228 584 C230 564 231 544 232 520 Z", "M202 560 C201 600 203 640 209 700 L213 700 C212 640 211 600 211 560 Z", "M222 520 L240 520 L236 660 L222 712 L216 712 C222 660 224 600 222 520 Z");
  fill(g, "M131 694 C134 706 146 708 152 698 C154 712 150 724 140 732 C128 740 114 746 106 746 C100 746 100 741 104 738 C116 730 126 714 131 694 Z M150 706 L154 700 L153 743 L149 743 Z", col);
  fill(g, "M202 696 C206 708 218 708 222 696 C229 710 230 730 224 743 C220 748 209 748 205 743 C199 730 198 710 202 696 Z", col);
  soft(g, oval(210, 724, 3, 9), 2, "rgba(255,244,232,0.3)");
  soft(g, oval(124, 732, 9, 3, -0.5), 2, "rgba(255,244,232,0.3)");
}

/** the presenter standing at the wall, in their own coordinates (viewBox 0 0 360 760) */
export function theo(g: G, arms: Arms, s: FaceState, photo?: Photo | null, m: Member = CAST[1]) {
  const fem = m.gender !== "m";
  const b = BUILD[fem ? "f" : "m"];
  const short = m.outfit === "shirt" || m.outfit === "tee";
  const upper = m.outfit === "shirt" ? "#cdd9ea" : m.suit;
  const R = Math.PI / 180;

  /** melt the sleeve's round end into the shoulder, on the side away from the arm */
  const blend = (side: 1 | -1, p: number, sx: number, sy: number) => {
    const r0 = b.arm[0];
    const vx = -side * (Math.sin(p) + 0.9), vy = -Math.cos(p);
    const l = Math.hypot(vx, vy) || 1;
    g.save();
    g.clip(shoulder(fem, side));
    soft(g, oval(sx + (vx / l) * r0 * 0.78, sy + (vy / l) * r0 * 0.78, r0 * 0.6, r0 * 0.6), r0 * 0.24, side < 0 ? lite(upper, 0.04) : dim(upper, 0.18));
    g.restore();
  };
  const arm = (side: 1 | -1, lift: number, bend: number, kind: Hand, held?: (x: number, y: number, angle: number) => void) => {
    // side −1 is the arm at screen left; both are worked out as if on the left and mirrored
    const [x0, y0] = side < 0 ? b.sl : b.sr;
    // a raised arm carries its shoulder up and in with it
    const up = Math.max(0, Math.min(1, (lift - 50) / 90));
    const sx = x0 - side * up * 8, sy = y0 - up * 13;
    const p = lift * R, q = (lift + bend) * R;
    const ex = sx + side * Math.sin(p) * b.upper, ey = sy + Math.cos(p) * b.upper;
    const wx = ex + side * Math.sin(q) * b.fore, wy = ey + Math.cos(q) * b.fore;
    const between = (u: number): Pt => {
      // shoulder to wrist, round the elbow
      const k = 0.2;
      if (u < 0.5 - k / 2) return [lerp(sx, ex, u * 2), lerp(sy, ey, u * 2)];
      if (u > 0.5 + k / 2) return [lerp(ex, wx, u * 2 - 1), lerp(ey, wy, u * 2 - 1)];
      const ax = lerp(sx, ex, 1 - k), ay = lerp(sy, ey, 1 - k), cx = lerp(ex, wx, k), cy = lerp(ey, wy, k);
      const t = (u - 0.5 + k / 2) / k;
      return [(1 - t) ** 2 * ax + 2 * t * (1 - t) * ex + t * t * cx, (1 - t) ** 2 * ay + 2 * t * (1 - t) * ey + t * t * cy];
    };
    const run = (from: number, to: number, r: (u: number) => number, n = 18): [Pt[], number[]] => {
      const pts: Pt[] = [], rs: number[] = [];
      for (let i = 0; i <= n; i++) {
        const u = lerp(from, to, i / n);
        pts.push(between(u));
        rs.push(r(u));
      }
      return [pts, rs];
    };
    const [r0, r1, r2] = b.arm;
    // the deltoid is fullest just below the joint; the forearm swells below the elbow
    const sleeve = (u: number) => (u < 0.5 ? lerp(r0, r1, (u / 0.5) ** 0.9) + Math.sin(u * 2 * Math.PI) * 0.6 : lerp(r1, r2 + 1.5, (u - 0.5) * 2) + Math.sin((u - 0.5) * 2 * Math.PI) * 1.1);
    const bare = (u: number) => lerp(r1 * 0.78, r2 * 0.74, (u - 0.5) * 2) + Math.sin(Math.min(1, (u - 0.5) * 2.6) * Math.PI) * 1.7;
    const c = upper;
    const cl = (o: number) => dim(c, o);
    const thumb = (side < 0 ? 1 : -1) * (kind === "rest" ? -1 : 1) as 1 | -1;
    // a hand's axis runs down its own y, so it turns by minus the forearm's angle on the left
    const angle = side < 0 ? q : -q;
    if (short) {
      skinTube(g, m, ...run(0.5, 1, bare), 9);
      hand(g, m, wx, wy, angle, kind, thumb);
      tube(g, ...run(0, 0.54, sleeve), cl(0.36), cl(0.07), lite(c, 0.12), 14);
      // the sleeve rolled above the forearm: two turns of cloth, each with its own lower edge
      for (const [from, to, k] of [[0.52, 0.6, 1.02], [0.5, 0.56, 1.07]] as const) {
        const [pts, rs] = run(to - 0.006, to + 0.006, () => r1 * k * 0.97, 3);
        tube(g, pts, rs, "rgb(60,70,96)", "rgb(80,92,120)", "rgb(96,108,138)", 3, true);
        tube(g, ...run(from, to, () => r1 * k, 5), cl(0.32), cl(0.03), lite(c, 0.16), 12, true);
      }
    } else {
      hand(g, m, wx, wy, angle, kind, thumb);
      if (!fem && m.outfit !== "hoodie") tube(g, ...run(0.95, 1.0, () => r2 * 0.86, 4), "#9aa3b4", "#d9dee7", "#f2f4f8", 7, true);
      tube(g, ...run(0, 0.968, sleeve, 26), cl(0.46), cl(0.06), lite(c, 0.1), 14);
    }
    // the head of the sleeve runs into the shoulder without an edge
    blend(side, p, sx, sy);
    // creases: across the inside of the elbow, and from the armpit when the arm is down
    g.save();
    g.lineCap = "round";
    const fold = (u: number, len: number, o: number) => {
      const [px, py] = between(u);
      const [nx, ny] = between(Math.min(1, u + 0.03));
      const t = Math.atan2(ny - py, nx - px);
      const r = sleeve(u) * 0.86;
      // the inside of the bend is the side the forearm folds toward
      const inn = (bend >= 0 ? 1 : -1) * side;
      const ix = px + Math.cos(t - (Math.PI / 2) * inn) * r, iy = py + Math.sin(t - (Math.PI / 2) * inn) * r;
      g.beginPath();
      g.moveTo(ix, iy);
      g.quadraticCurveTo(px + Math.cos(t) * 4, py + Math.sin(t) * 4, px + Math.cos(t + (Math.PI / 2) * inn) * r * len, py + Math.sin(t + (Math.PI / 2) * inn) * r * len);
      g.strokeStyle = a(dim(c, 0.85), o);
      g.lineWidth = 2.6;
      g.stroke();
    };
    const strong = Math.min(1, Math.abs(bend) / 60);
    fold(0.43, 0.1, 0.05 + 0.1 * strong);
    if (!short) fold(0.48, 0.35, 0.06 + 0.12 * strong);
    if (!short) {
      fold(0.53, 0.2, 0.05 + 0.12 * strong);
      fold(0.92, 0.5, 0.08);
    }
    g.restore();
    held?.(wx, wy, angle);
  };

  const [lr, ll, br, bl] = arms;
  // at rest, one hand goes to a pocket (shirtsleeves) or holds the running notes (a jacket)
  const down = ll < 46;
  const notes = down && !short;
  if (!photo) {
    g.save();
    g.translate(HX, HY);
    g.rotate(-0.035);
    g.scale(HEAD, HEAD);
    hairBehind(g, m, s.turn);
    g.restore();
  }
  // the pocketed arm passes behind the hip
  if (down && short) arm(1, ll, bl, "rest");
  sprite(g, `s|${idOf(m)}|${m.legs ?? ""}`, 70, 100, 220, 656, (q) => {
    standing(q, m);
    light(q, 88, 274, 90, 670);
  });
  if (down && short) blend(1, ll * R, b.sr[0], b.sr[1]);
  g.save();
  g.translate(HX, HY);
  g.rotate(-0.035);
  g.scale(HEAD, HEAD);
  face(g, m, s, photo);
  g.restore();
  if (notes)
    arm(1, ll - 5, -106, "flat", (x, y) => {
      // a few cards, held against the jacket
      g.save();
      g.translate(x - 30, y - 6);
      g.rotate(-0.12);
      for (const [dx, dy, c] of [[3, 3, "rgba(0,0,0,0.26)"], [1.4, 1.2, "#cfd4dd"], [0, 0, "#f1f3f7"]] as const) {
        g.fillStyle = c;
        g.fillRect(-34 + dx, -20 + dy, 62, 40);
      }
      g.fillStyle = "rgba(40,52,84,0.4)";
      for (let i = 0; i < 4; i++) g.fillRect(-28, -13 + i * 8, 48 - (i % 2) * 14, 1.6);
      g.restore();
      hand(g, m, x + 2, y + 1, 1.5, "rest", 1);
    });
  else if (!(down && short)) arm(1, ll, bl, ll > 100 && bl < 60 ? "open" : "flat");
  arm(-1, lr, br, lr > 56 && lr < 118 ? "point" : lr > 118 ? (br < 60 ? "open" : "flat") : "rest");
}

/** Forearms on a desk, in the bust's coordinates, whose top is at y `top`: hands together over the
 *  papers, or one lifted to make the point (`up` 0..1). */
export function deskArms(g: G, m: Look, top: number, up: number) {
  const fem = m.gender !== "m";
  const robe = m.outfit === "hanbok";
  const short = m.outfit === "shirt" || m.outfit === "tee";
  const c = m.outfit === "shirt" ? "#cdd9ea" : m.suit;
  const size = 1.66;
  const k = fem ? 0.84 : 1;
  const out = (fem ? 122 : 146) + (robe ? 14 : 0);
  // a shadow where they lie
  g.save();
  g.globalAlpha *= 0.5;
  g.fillStyle = "#04040a";
  g.beginPath();
  g.ellipse(0, top + 24, out * 1.02, 15, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
  const one = (side: 1 | -1, lift: number) => {
    // side −1 is the arm at screen left
    const e: Pt = [side * out, top - 4];
    const w: Pt = [side * lerp(46, 84, lift), lerp(top + 6, top - 62, lift)];
    const via: Pt = [side * lerp(out * 0.86, out * 1.02, lift), lerp(top + 12, top - 22, lift)];
    const pts: Pt[] = [], rs: number[] = [];
    const r0 = 30 * k * (robe ? 1.4 : 1), r1 = 19 * k * (robe ? 2 : 1);
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      pts.push([(1 - u) ** 2 * e[0] + 2 * u * (1 - u) * via[0] + u * u * w[0], (1 - u) ** 2 * e[1] + 2 * u * (1 - u) * via[1] + u * u * w[1]]);
      rs.push(lerp(r0, r1, u ** 0.8));
    }
    const [bx, by] = pts[14], [ax, ay] = pts[16];
    const dir = Math.atan2(ay - by, ax - bx);
    const angle = dir - Math.PI / 2 - side * lerp(-0.1, 0.42, lift);
    const kind: Hand = lift > 0.45 ? "open" : "flat";
    const thumb = (side < 0 ? 1 : -1) * (lift > 0.45 ? 1 : -1) as 1 | -1;
    hand(g, m, ax, ay, angle, kind, thumb, size);
    if (short) {
      const cut = 9;
      skinTube(g, m, pts.slice(cut - 1), rs.slice(cut - 1).map((v) => v * 0.8), 9);
      tube(g, pts.slice(0, cut + 1), rs.slice(0, cut + 1), dim(c, 0.4), dim(c, 0.06), lite(c, 0.12), 14, true);
    } else {
      if (!fem && !robe) tube(g, [pts[15], pts[16], [ax + Math.cos(dir) * 5, ay + Math.sin(dir) * 5]], [r1 * 0.9, r1 * 0.9, r1 * 0.88], "#9aa3b4", "#d9dee7", "#f2f4f8", 8, true);
      if (robe) tube(g, [pts[14], pts[16], [ax + Math.cos(dir) * 4, ay + Math.sin(dir) * 4]], [r1, r1 * 1.03, r1], "#b9b2b8", "#ece8ec", "#ffffff", 9, true);
      tube(g, pts.slice(0, 16), rs.slice(0, 16), dim(c, 0.48), dim(c, 0.07), lite(c, 0.1), 16, true);
    }
    // creases across the sleeve
    g.save();
    g.lineCap = "round";
    for (const [i, o] of [[3, 0.22], [5, 0.16], [8, 0.12], [12, 0.12]] as const) {
      if (short && i > 8) continue;
      const [px, py] = pts[i], [nx, ny] = pts[i + 1];
      const t = Math.atan2(ny - py, nx - px) + Math.PI / 2;
      const q = rs[i] * 0.78;
      g.strokeStyle = a(dim(c, 0.9), o);
      g.lineWidth = 3.4;
      g.beginPath();
      g.moveTo(px - Math.cos(t) * q, py - Math.sin(t) * q);
      g.quadraticCurveTo(px + (nx - px) * 0.9, py + (ny - py) * 0.9, px + Math.cos(t) * q * 0.3, py + Math.sin(t) * q * 0.3);
      g.stroke();
    }
    g.restore();
  };
  one(1, 0);
  one(-1, up);
}

/** a presenter's face up close (viewBox -120 -120 240 260); `head` moves the head alone */
export function theoHead(g: G, s: FaceState, head: (g: G) => void, photo?: Photo | null, m: Member = CAST[1]) {
  chest(g, m);
  g.save();
  head(g);
  if (!photo && !HAIR[cutOf(m)].ears) hairBehind(g, m, s.turn);
  face(g, m, s, photo);
  g.restore();
}
