// The presenters for the canvas picture, from the same drawings as cast.tsx (SVG paths as Path2D).
import { CAST, type Look, type Member, type Pose } from "../cast.tsx";

const P = new Map<string, Path2D>();
const path = (d: string) => {
  let p = P.get(d);
  if (!p) P.set(d, (p = new Path2D(d)));
  return p;
};
function ellipse(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, fill: string) {
  g.beginPath();
  g.ellipse(cx, cy, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
}
const HAIR = [
  "M-70 -10 Q-78 -92 0 -96 Q78 -92 72 -6 Q70 40 58 64 L48 10 Q30 -54 -2 -56 Q-38 -54 -50 6 L-58 64 Q-72 40 -70 -10 Z",
  "M-62 -28 Q-60 -88 0 -90 Q60 -88 62 -28 Q52 -60 0 -62 Q-52 -60 -62 -28 Z",
  "M-74 -6 Q-82 -96 0 -98 Q82 -96 74 -6 L84 120 Q60 70 56 10 Q40 -58 0 -60 Q-40 -58 -56 10 Q-60 70 -84 120 Z",
  // set and swept up: a high, rounded wave of hair, tucked behind the ears
  "M-70 8 Q-92 -40 -70 -86 Q-40 -132 6 -126 Q60 -128 80 -84 Q96 -44 72 8 Q70 -30 50 -50 Q20 -70 -10 -66 Q-46 -62 -60 -40 Q-68 -22 -70 8 Z",
  // under a cap worn backwards (the cap is drawn over it)
  "M-66 -10 Q-70 -50 -60 -60 L60 -60 Q70 -50 66 -10 Q60 -40 0 -44 Q-60 -40 -66 -10 Z",
  // a messy mop
  "M-70 -4 Q-90 -40 -66 -66 Q-74 -96 -40 -94 Q-30 -118 0 -104 Q26 -122 42 -96 Q78 -100 70 -64 Q92 -38 70 -4 Q62 -40 40 -46 Q30 -36 14 -50 Q0 -38 -16 -50 Q-34 -36 -44 -48 Q-64 -40 -70 -4 Z",
];

export interface FaceState {
  /** 0..1 how open the talking mouth is (−1: not talking) */
  talk: number;
  mouth: "talk" | "o" | "smile";
  /** seconds into a sweat drip loop, or −1 */
  sweat: number;
  brows: number;
  blink: number;
}
export const QUIET: FaceState = { talk: -1, mouth: "talk", sweat: -1, brows: 0, blink: 1 };

/** an uploaded picture used as a presenter's head: cropped like a portrait into the head's oval */
export type Photo = HTMLImageElement;
export function photoHead(g: CanvasRenderingContext2D, im: Photo, s: FaceState) {
  const w = im.naturalWidth, h = im.naturalHeight;
  const side = Math.min(w, h);
  const sx = (w - side) / 2, sy = Math.max(0, (h - side) * 0.25);
  g.save();
  // a little bob while talking, a jolt when shocked
  g.translate(0, s.talk >= 0 ? -2.5 * s.talk : 0);
  if (s.mouth === "o") g.scale(1.04, 1.04);
  g.beginPath();
  g.ellipse(0, 0, 68, 84, 0, 0, Math.PI * 2);
  g.save();
  g.clip();
  g.drawImage(im, sx, sy, side, side, -84, -84, 168, 168);
  g.restore();
  g.lineWidth = 3;
  g.strokeStyle = "rgba(0,0,0,0.25)";
  g.stroke();
  g.restore();
}

/** an uploaded picture used as a whole figure: fitted inside a w×h box, standing on its bottom edge */
export function photoFigure(g: CanvasRenderingContext2D, im: Photo, w: number, h: number) {
  const k = Math.min(w / im.naturalWidth, h / im.naturalHeight);
  const dw = im.naturalWidth * k, dh = im.naturalHeight * k;
  g.drawImage(im, (w - dw) / 2, h - dh, dw, dh);
}

export function face(g: CanvasRenderingContext2D, look: Look, s: FaceState, photo?: Photo | null) {
  if (photo) return photoHead(g, photo, s);
  ellipse(g, 0, 0, 64, 80, look.skin);
  g.fillStyle = look.hair;
  g.fill(path(HAIR[look.style] ?? HAIR[0]));
  if (look.style === 4) {
    // the cap, worn backwards: the crown, a band, and the strap's gap at the front
    g.fillStyle = look.accent;
    g.fill(path("M-72 -36 Q-74 -104 0 -106 Q74 -104 72 -36 Q40 -46 0 -46 Q-40 -46 -72 -36 Z"));
    g.fillStyle = "rgba(0,0,0,0.25)";
    g.fill(path("M-72 -36 Q-40 -46 0 -46 Q40 -46 72 -36 L72 -28 Q40 -38 0 -38 Q-40 -38 -72 -28 Z"));
    g.fillStyle = look.hair;
    g.fill(path("M-16 -46 Q0 -64 16 -46 Z"));
  }
  // eyes (blink squashes them)
  ellipse(g, -23, -4, 6.5, 7.5 * s.blink, "#1b1b1b");
  ellipse(g, 23, -4, 6.5, 7.5 * s.blink, "#1b1b1b");
  g.save();
  g.translate(0, -s.brows);
  g.strokeStyle = "rgba(0,0,0,0.55)";
  g.lineWidth = 4;
  g.lineCap = "round";
  g.stroke(path("M-36 -24 Q-23 -32 -10 -24 M10 -24 Q23 -32 36 -24"));
  g.restore();
  if (look.glasses ?? look.style === 1) {
    g.fillStyle = "rgba(200,230,255,0.15)";
    g.strokeStyle = "#111";
    g.lineWidth = 3.5;
    const gl = path("M-42 -6 h34 v8 h-34 z M8 -6 h34 v8 h-34 z M-8 -2 h16");
    g.fill(gl);
    g.stroke(gl);
  }
  g.strokeStyle = "rgba(0,0,0,0.3)";
  g.lineWidth = 3;
  g.stroke(path("M-4 6 Q0 22 6 20"));
  if (s.mouth === "o") ellipse(g, 0, 42, 12, 15, "#4a1414");
  else if (s.mouth === "smile") {
    g.fillStyle = "#5a1d1d";
    g.fill(path("M-22 34 Q0 58 22 34 Q0 46 -22 34 Z"));
  } else {
    const k = s.talk < 0 ? 1 : 0.35 + 1.35 * s.talk;
    ellipse(g, 0, 40, 17 * (s.talk < 0 ? 1 : 1 - 0.08 * s.talk), 6 * k, "#6e2a2a");
  }
  if (s.sweat >= 0) {
    const f = (s.sweat % 0.9) / 0.9;
    g.save();
    g.globalAlpha *= 1 - f;
    g.translate(0, -6 + 20 * f);
    g.fillStyle = "#9fd8ff";
    g.fill(path("M58 -40 q8 14 0 20 q-8 -6 0 -20z"));
    g.fill(path("M-62 -10 q7 12 0 18 q-7 -6 0 -18z"));
    g.restore();
  }
}

/** a presenter seen from the chest up, in the bust's own coordinates (viewBox -180 -110 360 420) */
export function bust(g: CanvasRenderingContext2D, look: Look, s: FaceState, photo?: Photo | null) {
  if (look.outfit && look.outfit !== "suit") return casual(g, look, s, photo);
  g.fillStyle = look.suit;
  g.fill(path("M-170 300 Q-160 140 -40 120 L40 120 Q160 140 170 300 Z"));
  g.fillStyle = "#f4f4f4";
  g.fill(path("M-40 120 L0 210 L40 120 Z"));
  g.fillStyle = look.accent;
  if (look.style === 0) g.fill(path("M-8 128 L8 128 L14 200 L0 222 L-14 200 Z"));
  else {
    g.beginPath();
    g.arc(-62, 168, 9, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "rgba(0,0,0,0.18)";
  g.fill(path("M-40 120 L-6 210 L-60 150 Z M40 120 L6 210 L60 150 Z"));
  g.fillStyle = look.skin;
  g.beginPath();
  g.roundRect(-24, 66, 48, 60, 18);
  g.fill();
  face(g, look, s, photo);
}

/** the clothes that aren't a suit: a chosŏn-ot with its bow, a hoodie, a T-shirt, shirtsleeves */
function casual(g: CanvasRenderingContext2D, look: Look, s: FaceState, photo?: Photo | null) {
  const o = look.outfit;
  const f = (d: string, c: string) => {
    g.fillStyle = c;
    g.fill(path(d));
  };
  if (o === "hanbok") {
    // a short jacket in pink silk with a white collar band, crossed left over right, and a long bow
    f("M-170 300 Q-166 150 -50 118 L50 118 Q166 150 170 300 Z", look.suit);
    f("M-120 300 Q-130 220 -100 170 Q-60 210 -40 300 Z M120 300 Q130 220 100 170 Q60 210 40 300 Z", "rgba(255,255,255,0.18)");
    f("M-50 118 L36 230 L52 216 L-30 118 Z", "#ffffff");
    f("M50 118 L-14 200 L-2 210 L64 124 Z", "#ffffff");
    f("M-50 118 L36 230 L60 300 L-20 300 Z", "rgba(0,0,0,0.06)");
    // the bow (otkorŭm): two loops and two long ribbons
    f("M20 222 Q-40 200 -36 238 Q-30 262 20 236 Z M30 222 Q90 196 88 236 Q84 262 30 236 Z", mixHex(look.suit, "#c2185b", 0.45));
    f("M18 232 L-10 300 L12 300 L28 238 Z M30 232 L44 300 L66 300 L36 236 Z", mixHex(look.suit, "#c2185b", 0.45));
    ellipse(g, 25, 230, 12, 11, mixHex(look.suit, "#ad1457", 0.6));
  } else if (o === "hoodie") {
    f("M-170 300 Q-160 140 -40 116 L40 116 Q160 140 170 300 Z", look.suit);
    f("M-96 150 Q-80 96 0 92 Q80 96 96 150 Q60 120 0 120 Q-60 120 -96 150 Z", "rgba(0,0,0,0.3)");
    g.strokeStyle = "#e9e9e9";
    g.lineWidth = 5;
    g.lineCap = "round";
    g.stroke(path("M-22 134 L-26 214 M22 134 L26 214"));
    f("M-70 240 L70 240 L64 300 L-64 300 Z", "rgba(255,255,255,0.08)");
    text2(g, look.accent);
  } else if (o === "tee") {
    f("M-170 300 Q-160 150 -60 124 Q0 140 60 124 Q160 150 170 300 Z", look.suit);
    f("M-36 122 Q0 150 36 122 Q0 140 -36 122 Z", "rgba(0,0,0,0.25)");
    text2(g, look.accent);
  } else {
    // shirtsleeves: a pale shirt, the collar open, the tie pulled loose
    f("M-170 300 Q-160 140 -40 120 L40 120 Q160 140 170 300 Z", "#d9e6f6");
    f("M-40 120 L-10 160 L-30 172 Z M40 120 L10 160 L30 172 Z", "#ffffff");
    f("M-6 150 L10 150 L18 230 L4 252 L-10 230 Z", look.suit);
    f("M-8 146 L12 146 L10 162 L-6 162 Z", mixHex(look.suit, "#000000", 0.3));
  }
  g.fillStyle = look.skin;
  g.beginPath();
  g.roundRect(-24, 66, 48, 60, 18);
  g.fill();
  face(g, look, s, photo);
}
/** a print on a shirt: a plain star */
function text2(g: CanvasRenderingContext2D, c: string) {
  g.fillStyle = c;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 12 : 28;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    g.lineTo(-70 + Math.cos(a) * r, 210 + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
}
function mixHex(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(",")})`;
}

/** arm angles (degrees) for each pose: his right arm (screen left), his left arm */
export const ARMS: Record<Pose, [number, number]> = {
  idle: [0, 0], point: [112, 0], tap: [96, 0], shock: [165, -165], cheer: [150, -150], spin: [80, -80], faint: [0, 0], sweat: [0, -38],
};

/** Theo, standing at the wall, in his own coordinates (viewBox 0 0 360 760) */
export function theo(g: CanvasRenderingContext2D, armR: number, armL: number, s: FaceState, photo?: Photo | null, look: Member = CAST[1]) {
  const shirt = look.outfit === "shirt" ? "#d9e6f6" : look.style === 2 || look.style === 0 ? look.suit : "#f6f7f9";
  const tie = look.style !== 2 && look.style !== 0;
  const f = (d: string, c: string) => {
    g.fillStyle = c;
    g.fill(path(d));
  };
  f("M128 440 L120 700 L168 700 L178 470 L190 470 L196 700 L244 700 L234 440 Z", "#c8b48a");
  f("M112 698 h62 q6 0 6 10 v8 h-74 q-2 -18 6 -18 z M190 698 h62 q8 0 6 18 h-74 v-8 q0 -10 6 -10 z", "#5a3a22");
  g.fillStyle = "#4a3a2a";
  g.fillRect(126, 432, 110, 14);
  f("M110 214 Q118 196 150 192 L210 192 Q244 196 252 214 L246 440 L116 440 Z", shirt);
  f("M150 192 L180 236 L210 192 Z", tie ? "#e3e6ea" : "#f4f4f4");
  if (tie) {
    f("M173 200 L187 200 L194 330 L180 350 L166 330 Z", look === CAST[1] ? "#2b2f36" : look.suit);
    g.strokeStyle = "#7f8794";
    g.lineWidth = 5;
    g.stroke(path("M172 228 l22 -10 M170 252 l26 -12 M168 278 l28 -12 M168 304 l28 -12"));
  }
  g.fillStyle = look.skin;
  g.beginPath();
  g.roundRect(164, 160, 32, 40, 12);
  g.fill();
  const arm = (ox: number, oy: number, deg: number, draw: () => void) => {
    g.save();
    g.translate(ox, oy);
    g.rotate((deg * Math.PI) / 180);
    g.translate(-ox, -oy);
    draw();
    g.restore();
  };
  arm(108, 214, armR, () => {
    f("M112 210 Q96 214 94 236 L92 312 L120 314 L124 236 Z", shirt);
    f("M92 306 L120 308 L118 384 L96 384 Z", look.skin);
    ellipse(g, 107, 392, 15, 15, look.skin);
  });
  arm(252, 214, armL, () => {
    f("M248 210 Q264 214 266 236 L268 312 L240 314 L236 236 Z", shirt);
    f("M268 306 L240 308 L242 384 L264 384 Z", look.skin);
    ellipse(g, 253, 392, 15, 15, look.skin);
    const pp = path("M236 380 l46 -14 l14 50 l-46 14 z M244 386 l40 -12 l12 44 l-40 12 z");
    g.fillStyle = "#ffffff";
    g.fill(pp);
    g.strokeStyle = "#c9ced6";
    g.lineWidth = 2;
    g.stroke(pp);
  });
  g.save();
  g.translate(180, 96);
  g.scale(0.9, 0.9);
  face(g, look, s, photo);
  g.restore();
}

/** Theo's face up close (viewBox -120 -120 240 260) */
export function theoHead(g: CanvasRenderingContext2D, s: FaceState, head: (g: CanvasRenderingContext2D) => void, photo?: Photo | null, look: Member = CAST[1]) {
  g.fillStyle = look.outfit === "shirt" ? "#d9e6f6" : look.style === 2 || look.style === 0 ? look.suit : "#f6f7f9";
  g.fill(path("M-120 140 Q-110 96 -40 86 L40 86 Q110 96 120 140 Z"));
  g.fillStyle = "#2b2f36";
  g.fill(path("M-8 90 L8 90 L12 140 L-12 140 Z"));
  g.fillStyle = look.skin;
  g.beginPath();
  g.roundRect(-22, 50, 44, 50, 16);
  g.fill();
  g.save();
  head(g);
  face(g, look, s, photo);
  g.restore();
}
