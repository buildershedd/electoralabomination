// The presenters for the canvas picture. Faces are built like a portrait under a soft key light
// (a skull, not an oval: jaw, ears, lids, a mouth that actually opens), and the clothes are cut
// the way a desk wears them. Same coordinates as before, so the desk and the wall still fit.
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
function rgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  return [parseInt(n.slice(0, 2), 16) || 0, parseInt(n.slice(2, 4), 16) || 0, parseInt(n.slice(4, 6), 16) || 0];
}
function mix(a: string, b: string, t: number) {
  const x = rgb(a);
  const y = rgb(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(",")})`;
}
const lite = (h: string, t: number) => mix(h, "#fff8f2", t);
const dim = (h: string, t: number) => mix(h, "#1a100c", t);

const HAIR = [
  // a side-parted cut that ends along the jaw
  "M-58 28 C-78 -8 -74 -78 -16 -88 C20 -96 62 -74 64 -8 C66 22 52 46 36 40 C18 8 -8 -6 -22 6 C-40 22 -46 36 -58 28 Z",
  // cropped, the ears left clear
  "M-54 -4 C-62 -58 -28 -84 0 -82 C36 -84 62 -52 56 2 C48 -8 20 -22 0 -20 C-28 -22 -46 -8 -54 -4 Z",
  // long, over the shoulders
  "M-66 6 C-88 -62 0 -98 66 6 L78 168 C58 150 46 78 34 36 C16 -28 -8 -30 -28 34 C-44 90 -58 150 -78 168 Z",
  // set and swept up
  "M-64 4 C-88 -36 -72 -92 -28 -108 C8 -122 62 -112 78 -70 C92 -28 70 8 58 -8 C36 -28 8 -36 -16 -28 C-46 -16 -54 -4 -64 4 Z",
  // short, under a cap
  "M-60 -8 C-66 -48 -36 -64 0 -62 C40 -66 66 -46 60 -8 C40 -22 0 -26 -60 -8 Z",
  // a mop, uneven on purpose
  "M-66 2 C-92 -28 -70 -72 -40 -78 C-28 -108 8 -96 14 -74 C28 -104 58 -92 66 -62 C90 -30 72 4 54 -8 C30 -20 8 -8 -10 -22 C-32 -6 -50 -16 -66 2 Z",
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
export function photoFigure(g: CanvasRenderingContext2D, im: Photo, w: number, h: number) {
  const k = Math.min(w / im.naturalWidth, h / im.naturalHeight);
  const dw = im.naturalWidth * k, dh = im.naturalHeight * k;
  g.drawImage(im, (w - dw) / 2, h - dh, dw, dh);
}

function eyeColor(hair: string) {
  const [r, g, b] = rgb(hair);
  const l = (r + g + b) / 3;
  if (l > 175) return "#5e86a6";
  if (l > 120) return "#7a4e2e";
  return "#2c1c14";
}

function drawEye(g: CanvasRenderingContext2D, x: number, blink: number, iris: string, fem: boolean) {
  g.save();
  g.translate(x, fem ? -10 : -6);
  g.scale(1, Math.max(0.07, blink));
  ellipse(g, 0, 2, 12, 7, "rgba(50,24,16,0.12)");
  ellipse(g, 0, 0, 9, 5.4, "#fbf8f5");
  ellipse(g, 0.3, 0.4, 3.8, 3.8, iris);
  ellipse(g, 0.4, 0.5, 1.8, 1.8, "#100c0a");
  ellipse(g, -1.2, -1.1, 1.1, 1.1, "#ffffff");
  g.strokeStyle = dim(iris, 0.55);
  g.lineWidth = fem ? 1.8 : 1.5;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(-9, 0);
  g.quadraticCurveTo(0, -5, 9, 0);
  g.stroke();
  if (fem) {
    g.lineWidth = 1.1;
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const px = -9 + i * 4.5;
      g.moveTo(px, -1);
      g.lineTo(px - 0.6, -5.5);
    }
    g.stroke();
  }
  g.restore();
}

function drawMouth(g: CanvasRenderingContext2D, s: FaceState, fem: boolean, skin: string) {
  const y = fem ? 38 : 42;
  const lip = mix(skin, "#8a3040", 0.55);
  const deep = dim(lip, 0.35);
  g.lineJoin = "round";
  if (s.mouth === "o") {
    ellipse(g, 0, y + 2, 10, 13, "#3a1416");
    ellipse(g, 0, y - 4, 7, 3, "#f4ece8");
    return;
  }
  if (s.mouth === "smile") {
    g.fillStyle = deep;
    g.beginPath();
    g.moveTo(-18, y);
    g.quadraticCurveTo(0, y + 9, 18, y);
    g.quadraticCurveTo(0, y + 3, -18, y);
    g.fill();
    g.fillStyle = "#f4ece8";
    g.beginPath();
    g.moveTo(-10, y + 1);
    g.quadraticCurveTo(0, y + 5, 10, y + 1);
    g.lineTo(-10, y + 1);
    g.fill();
    return;
  }
  const open = s.talk < 0 ? 0 : s.talk;
  g.fillStyle = lip;
  g.beginPath();
  g.moveTo(-15, y);
  g.quadraticCurveTo(0, y - 5, 15, y);
  g.quadraticCurveTo(0, y + 2, -15, y);
  g.fill();
  g.fillStyle = lite(lip, 0.35);
  g.beginPath();
  g.moveTo(-14, y + 1);
  g.quadraticCurveTo(0, y + 7, 14, y + 1);
  g.quadraticCurveTo(0, y + 3, -14, y + 1);
  g.fill();
  if (open > 0.12) {
    ellipse(g, 0, y + 5, 11, 2.5 + 9 * open, "#3a1416");
    if (open > 0.35) ellipse(g, 0, y + 2, 8, 2.4, "#f3ebe6");
  }
}

export function face(g: CanvasRenderingContext2D, look: Look, s: FaceState, photo?: Photo | null) {
  if (photo) return photoHead(g, photo, s);
  const fem = look.gender !== "m";
  const skin = look.skin;
  // hair behind the skull, so a long cut falls over the jacket
  g.fillStyle = look.hair;
  g.fill(path(HAIR[look.style] ?? HAIR[0]));
  g.fillStyle = lite(look.hair, 0.28);
  g.globalAlpha = 0.55;
  g.fill(path(look.style === 1 ? "M-20 -70 Q0 -86 28 -68 Q8 -60 -8 -62 Z" : "M-30 -72 Q6 -96 40 -70 Q10 -58 -10 -64 Z"));
  g.globalAlpha = 1;
  if (look.style === 1 || look.style === 3) {
    ellipse(g, -62, 8, 9, 14, lite(skin, 0.04));
    ellipse(g, 62, 8, 9, 14, lite(skin, 0.04));
    ellipse(g, -62, 10, 4, 8, dim(skin, 0.18));
    ellipse(g, 62, 10, 4, 8, dim(skin, 0.18));
  }
  // the skull: narrower through the jaw on a woman, a heavier chin on a man
  const head = fem
    ? "M-44 58 C-62 34 -64 -16 -40 -60 C-18 -86 18 -86 40 -60 C64 -16 60 36 42 60 C22 82 0 86 0 86 C0 86 -22 82 -44 58 Z"
    : "M-50 52 C-66 28 -64 -12 -44 -54 C-20 -84 22 -84 46 -52 C68 -8 64 34 46 58 C24 80 0 78 0 78 C0 78 -26 82 -50 52 Z";
  g.save();
  g.clip(path(head));
  const lit = g.createRadialGradient(-16, -36, 8, 4, 8, 96);
  lit.addColorStop(0, lite(skin, 0.34));
  lit.addColorStop(0.45, skin);
  lit.addColorStop(1, dim(skin, 0.32));
  g.fillStyle = lit;
  g.fillRect(-80, -100, 160, 200);
  g.fillStyle = "rgba(90,40,28,0.13)";
  ellipse(g, 26, 18, 28, 36, "rgba(70,30,18,0.16)");
  if (fem) ellipse(g, -18, 28, 14, 8, "rgba(196,92,92,0.13)");
  if (fem) ellipse(g, 20, 28, 14, 8, "rgba(196,92,92,0.13)");
  g.restore();
  g.strokeStyle = dim(skin, 0.2);
  g.lineWidth = 1.25;
  g.stroke(path(head));

  drawEye(g, fem ? -22 : -24, s.blink, eyeColor(look.hair), fem);
  drawEye(g, fem ? 22 : 24, s.blink, eyeColor(look.hair), fem);
  g.save();
  g.translate(0, -s.brows);
  g.strokeStyle = look.hair;
  g.lineCap = "round";
  g.lineWidth = fem ? 3 : 4.8;
  g.beginPath();
  if (fem) {
    g.moveTo(-36, -28);
    g.quadraticCurveTo(-22, -38, -8, -27);
    g.moveTo(8, -27);
    g.quadraticCurveTo(22, -38, 36, -28);
  } else {
    g.moveTo(-40, -22);
    g.quadraticCurveTo(-24, -30, -8, -23);
    g.moveTo(8, -23);
    g.quadraticCurveTo(24, -30, 40, -22);
  }
  g.stroke();
  g.restore();

  // a short bridge and the nostrils, not a hooked line
  g.strokeStyle = dim(skin, 0.28);
  g.lineWidth = 2;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(0, 2);
  g.quadraticCurveTo(2, 16, 0, 24);
  g.stroke();
  ellipse(g, -5, 26, 3.4, 2.2, dim(skin, 0.25));
  ellipse(g, 6, 26, 3.4, 2.2, dim(skin, 0.22));
  drawMouth(g, s, fem, skin);
  // the hairline sits on the forehead, so the cut belongs to the head
  const fringe = [
    "M-44 -4 C-34 -46 10 -56 38 -32 C18 -18 -8 -10 -26 2 C-40 -10 -44 -2 -44 -4 Z",
    "M-48 -6 C-36 -44 4 -52 46 -8 C18 -26 -14 -28 -48 -6 Z",
    "M-28 -36 C-4 -58 22 -56 36 -32 C8 -46 -6 -44 -28 -36 Z M-54 -12 C-68 16 -60 84 -44 100 L-32 28 C-40 2 -44 -10 -54 -12 Z M54 -12 C68 16 60 84 44 100 L32 28 C40 2 44 -10 54 -12 Z",
    "M-34 -22 C-6 -44 26 -42 42 -16 C12 -30 -6 -28 -34 -22 Z",
    "",
    "M-36 -2 C-16 -36 8 -24 10 -46 C24 -26 42 -40 34 -4 C12 -16 -8 0 -36 -2 Z",
  ][look.style] ?? "";
  if (fringe) {
    g.fillStyle = look.hair;
    g.fill(path(fringe));
  }

  if (look.style === 4) {
    g.fillStyle = look.accent;
    g.fill(path("M-74 -28 Q-76 -108 0 -110 Q76 -108 74 -28 Q42 -42 0 -42 Q-42 -42 -74 -28 Z"));
    g.fillStyle = "rgba(0,0,0,0.28)";
    g.fill(path("M-74 -28 Q-40 -40 0 -40 Q40 -40 74 -28 L74 -18 Q40 -30 0 -30 Q-40 -30 -74 -18 Z"));
    g.fillStyle = look.hair;
    g.fill(path("M-18 -40 Q0 -62 18 -40 Z"));
  }
  if (look.glasses ?? look.style === 1) {
    g.save();
    g.translate(0, fem ? -8 : -4);
    g.strokeStyle = "#161616";
    g.lineWidth = 2;
    g.fillStyle = "rgba(190,214,230,0.14)";
    for (const x of [-34, 4]) {
      g.beginPath();
      g.roundRect(x, -12, 28, 16, 5);
      g.fill();
      g.stroke();
    }
    g.beginPath();
    g.moveTo(-6, -2);
    g.quadraticCurveTo(0, 1, 6, -2);
    g.stroke();
    g.restore();
  }
  if (s.sweat >= 0) {
    const f = (s.sweat % 0.9) / 0.9;
    g.save();
    g.globalAlpha *= 1 - f;
    g.translate(0, -6 + 20 * f);
    g.fillStyle = "#b7e4ff";
    g.fill(path("M54 -36 q7 12 0 16 q-7 -4 0 -16z"));
    g.fill(path("M-58 -8 q6 10 0 14 q-6 -4 0 -14z"));
    g.restore();
  }
}

/** the neck, wider where it meets the collar */
function neck(g: CanvasRenderingContext2D, skin: string, fem: boolean) {
  const w = fem ? 20 : 25;
  g.fillStyle = dim(skin, 0.08);
  g.beginPath();
  g.moveTo(-w, 72);
  g.quadraticCurveTo(-w - 6, 108, -w - 10, 128);
  g.lineTo(w + 10, 128);
  g.quadraticCurveTo(w + 6, 108, w, 72);
  g.closePath();
  g.fill();
  g.fillStyle = "rgba(40,16,8,0.2)";
  g.beginPath();
  g.moveTo(2, 78);
  g.lineTo(w + 8, 128);
  g.lineTo(6, 128);
  g.closePath();
  g.fill();
}

/** a presenter seen from the chest up, in the bust's own coordinates (viewBox -180 -110 360 420) */
export function bust(g: CanvasRenderingContext2D, look: Look, s: FaceState, photo?: Photo | null) {
  if (look.outfit && look.outfit !== "suit") return casual(g, look, s, photo);
  const fem = look.gender !== "m";
  const suit = look.suit;
  // a jacket with a shoulder, not a blob: the lapel breaks the chest
  g.fillStyle = suit;
  const jacket = fem
    ? "M-158 308 C-156 168 -108 118 -48 114 L48 114 C108 118 156 168 158 308 Z"
    : "M-172 308 C-168 156 -112 112 -52 108 L52 108 C112 112 168 156 172 308 Z";
  g.fill(path(jacket));
  g.save();
  g.clip(path(jacket));
  const shade = g.createLinearGradient(-120, 80, 150, 200);
  shade.addColorStop(0, "rgba(255,255,255,0.1)");
  shade.addColorStop(0.5, "rgba(255,255,255,0)");
  shade.addColorStop(1, "rgba(0,0,0,0.22)");
  g.fillStyle = shade;
  g.fillRect(-180, 90, 360, 230);
  g.restore();
  g.fillStyle = lite(suit, 0.14);
  g.fill(path(fem ? "M-48 116 L-16 186 L-62 148 Z" : "M-52 112 L-14 180 L-66 144 Z"));
  g.fillStyle = dim(suit, 0.18);
  g.fill(path(fem ? "M48 116 L16 186 L62 148 Z" : "M52 112 L14 180 L66 144 Z"));
  g.fillStyle = fem ? "#f7f1ea" : "#f4f5f7";
  g.fill(path(fem ? "M-34 114 L0 168 L34 114 Z" : "M-30 110 L0 196 L30 110 Z"));
  if (!fem) {
    g.fillStyle = look.accent;
    g.fill(path("M-7 118 L7 118 L12 196 L0 214 L-12 196 Z"));
    g.fillStyle = lite(look.accent, 0.35);
    g.fill(path("M-2 132 L2 132 L3 150 L0 154 L-3 150 Z"));
    // a pocket square
    g.fillStyle = look.accent;
    g.fill(path("M-98 156 L-78 156 L-74 168 L-102 168 Z"));
  }
  neck(g, look.skin, fem);
  face(g, look, s, photo);
  if (fem && !photo) {
    g.strokeStyle = look.accent;
    g.lineWidth = 2.2;
    g.beginPath();
    g.arc(0, 118, 18, 0.15 * Math.PI, 0.85 * Math.PI);
    g.stroke();
    ellipse(g, 0, 136, 3.5, 4.5, look.accent);
  }
}

/** the clothes that aren't a suit: a chosŏn-ot with its bow, a hoodie, a T-shirt, shirtsleeves */
function casual(g: CanvasRenderingContext2D, look: Look, s: FaceState, photo?: Photo | null) {
  const o = look.outfit;
  const fem = look.gender !== "m";
  const f = (d: string, c: string) => {
    g.fillStyle = c;
    g.fill(path(d));
  };
  if (o === "hanbok") {
    f("M-170 300 Q-166 150 -50 118 L50 118 Q166 150 170 300 Z", look.suit);
    f("M-120 300 Q-130 220 -100 170 Q-60 210 -40 300 Z M120 300 Q130 220 100 170 Q60 210 40 300 Z", "rgba(255,255,255,0.18)");
    f("M-50 118 L36 230 L52 216 L-30 118 Z", "#ffffff");
    f("M50 118 L-14 200 L-2 210 L64 124 Z", "#ffffff");
    f("M-50 118 L36 230 L60 300 L-20 300 Z", "rgba(0,0,0,0.06)");
    f("M20 222 Q-40 200 -36 238 Q-30 262 20 236 Z M30 222 Q90 196 88 236 Q84 262 30 236 Z", mix(look.suit, "#c2185b", 0.45));
    f("M18 232 L-10 300 L12 300 L28 238 Z M30 232 L44 300 L66 300 L36 236 Z", mix(look.suit, "#c2185b", 0.45));
    ellipse(g, 25, 230, 12, 11, mix(look.suit, "#ad1457", 0.6));
  } else if (o === "hoodie") {
    f("M-170 300 Q-160 140 -40 116 L40 116 Q160 140 170 300 Z", look.suit);
    f("M-96 150 Q-80 96 0 92 Q80 96 96 150 Q60 120 0 120 Q-60 120 -96 150 Z", "rgba(0,0,0,0.3)");
    g.strokeStyle = "#e9e9e9";
    g.lineWidth = 5;
    g.lineCap = "round";
    g.stroke(path("M-22 134 L-26 214 M22 134 L26 214"));
    f("M-70 240 L70 240 L64 300 L-64 300 Z", "rgba(255,255,255,0.08)");
    mark(g, look.accent);
  } else if (o === "tee") {
    f("M-170 300 Q-160 150 -60 124 Q0 140 60 124 Q160 150 170 300 Z", look.suit);
    f("M-36 122 Q0 150 36 122 Q0 140 -36 122 Z", "rgba(0,0,0,0.25)");
    mark(g, look.accent);
  } else {
    f("M-170 300 Q-160 140 -40 120 L40 120 Q160 140 170 300 Z", "#d9e6f6");
    f("M-40 120 L-10 160 L-30 172 Z M40 120 L10 160 L30 172 Z", "#ffffff");
    f("M-6 150 L10 150 L18 230 L4 252 L-10 230 Z", look.suit);
    f("M-8 146 L12 146 L10 162 L-6 162 Z", mix(look.suit, "#000000", 0.3));
  }
  neck(g, look.skin, fem);
  face(g, look, s, photo);
}
/** a small mark on a shirt, not a sticker star the size of the chest */
function mark(g: CanvasRenderingContext2D, c: string) {
  g.fillStyle = c;
  g.globalAlpha = 0.9;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 7 : 16;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    g.lineTo(Math.cos(a) * r, 196 + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  g.globalAlpha = 1;
}

/** arm angles (degrees) for each pose: his right arm (screen left), his left arm */
export const ARMS: Record<Pose, [number, number]> = {
  idle: [0, 0], point: [112, 0], tap: [96, 0], shock: [165, -165], cheer: [150, -150], spin: [80, -80], faint: [0, 0], sweat: [0, -38],
};

/** Theo, standing at the wall, in his own coordinates (viewBox 0 0 360 760) */
export function theo(g: CanvasRenderingContext2D, armR: number, armL: number, s: FaceState, photo?: Photo | null, look: Member = CAST[1]) {
  const shirt = look.outfit === "shirt" ? "#d9e6f6" : look.outfit === "hoodie" || look.outfit === "tee" ? look.suit : look.style === 2 || look.style === 0 ? look.suit : "#f3f5f8";
  const tie = look.outfit !== "hoodie" && look.outfit !== "tee" && look.outfit !== "hanbok" && look.style !== 2 && look.style !== 0;
  const f = (d: string, c: string) => {
    g.fillStyle = c;
    g.fill(path(d));
  };
  f("M128 440 L120 700 L168 700 L178 470 L190 470 L196 700 L244 700 L234 440 Z", "#c8b48a");
  f("M112 698 h62 q6 0 6 10 v8 h-74 q-2 -18 6 -18 z M190 698 h62 q8 0 6 18 h-74 v-8 q0 -10 6 -10 z", "#5a3a22");
  g.fillStyle = "#4a3a2a";
  g.fillRect(126, 432, 110, 14);
  // shoulders slope into the collar instead of a box
  f("M96 230 Q108 188 150 184 L210 184 Q254 188 266 230 L250 440 L112 440 Z", shirt);
  f("M150 186 L180 232 L210 186 Z", tie ? "#e7eaee" : "#f6f4f1");
  if (tie) {
    f("M172 196 L188 196 L196 328 L180 348 L164 328 Z", look.accent);
    g.strokeStyle = lite(look.accent, 0.35);
    g.lineWidth = 3;
    g.stroke(path("M174 226 l20 -8 M172 250 l24 -10"));
  }
  g.fillStyle = "rgba(20,16,12,0.12)";
  g.fill(path("M180 200 L252 240 L246 440 L180 440 Z"));
  g.save();
  g.translate(180, 148);
  g.fillStyle = look.skin;
  g.beginPath();
  g.moveTo(-26, 0);
  g.quadraticCurveTo(-30, 28, -24, 52);
  g.lineTo(24, 52);
  g.quadraticCurveTo(30, 28, 26, 0);
  g.closePath();
  g.fill();
  g.restore();
  const arm = (ox: number, oy: number, deg: number, draw: () => void) => {
    g.save();
    g.translate(ox, oy);
    g.rotate((deg * Math.PI) / 180);
    g.translate(-ox, -oy);
    draw();
    g.restore();
  };
  arm(108, 214, armR, () => {
    f("M100 206 Q86 214 86 240 L84 318 L118 320 L122 236 Z", shirt);
    f("M84 312 L118 314 L114 386 L90 386 Z", look.skin);
    ellipse(g, 104, 394, 16, 14, look.skin);
  });
  arm(252, 214, armL, () => {
    f("M260 206 Q274 214 274 240 L276 318 L242 320 L238 236 Z", shirt);
    f("M276 312 L242 314 L246 386 L270 386 Z", look.skin);
    ellipse(g, 256, 394, 16, 14, look.skin);
    const pp = path("M228 372 l50 -12 l12 46 l-50 12 z");
    g.fillStyle = "#f7f8fa";
    g.fill(pp);
    g.strokeStyle = "#c5ccd4";
    g.lineWidth = 2;
    g.stroke(pp);
  });
  g.save();
  g.translate(180, 128);
  g.scale(0.8, 0.8);
  face(g, look, s, photo);
  g.restore();
}

/** Theo's face up close (viewBox -120 -120 240 260) */
export function theoHead(g: CanvasRenderingContext2D, s: FaceState, head: (g: CanvasRenderingContext2D) => void, photo?: Photo | null, look: Member = CAST[1]) {
  const fem = look.gender !== "m";
  const shirt = look.outfit === "shirt" ? "#d9e6f6" : look.style === 2 || look.style === 0 ? look.suit : "#f3f5f8";
  g.fillStyle = shirt;
  g.fill(path("M-120 150 Q-100 78 -36 70 L36 70 Q100 78 120 150 Z"));
  g.fillStyle = look.accent;
  g.fill(path("M-8 78 L8 78 L11 140 L-11 140 Z"));
  neck(g, look.skin, fem);
  g.save();
  head(g);
  face(g, look, s, photo);
  g.restore();
}
