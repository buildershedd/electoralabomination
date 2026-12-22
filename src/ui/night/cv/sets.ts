// The sets. Each broadcast has a studio of its own, after the kind of coverage it's styled on, with no
// real channel's name, mark or room:
//   studio   the house set: a ribbed dark wall under a great lit arch, blue at one foot and red at the
//            other (the app's own mark), the count inside it
//   board    a US network's big-board night: blades of light, a touch wall as wide as the room, and the
//            country laid out in ice on the floor
//   alert    a US cable channel's night: flag stripes sweeping across a video wall, a truss of lamps, a
//            long curved desk in chrome and red with everyone at it
//   public   a public broadcaster's results night: tall windows on a city at night, rings on the floor, a
//            swingometer the height of the room, and two towers climbing to the line
// studio.ts places these pieces in 3D and draws the people. A set only paints its own surfaces.
import { fmt, t } from "../../../i18n/core.ts";
import { leadPair } from "../../nightScript.ts";
import type { Plan, Scene, Shot } from "../plan.ts";
import type { LookId } from "../looks.ts";
import { alpha, lin, measure, mix, pc, rad, rr, text, type Fonts } from "./draw.ts";
import { soft } from "./people.ts";

export interface Kit {
  f: Fonts;
  sc: Scene;
  lite: boolean;
}
type G = CanvasRenderingContext2D;

export interface Design {
  /** camera: the point it's on (x, y, z), its tilt and turn, how far it has moved in */
  cams: Record<Shot, number[]>;
  /** the set's light on the people in it, from the left and from the right */
  lamps: [string, string];
  /** the floor, 1950×950 (the far edge at the top), and how solid it is over the room's reflection */
  floor: (x: G, k: Kit) => void;
  floorAlpha: number;
  /** rings of light in the floor: middle (x, z), radius, colour, width on screen */
  rings?: [number, number, number, string, number][];
  /** the wall behind everything, 2200×750 */
  back: (x: G, k: Kit) => void;
  /** what the wall says: redrawn when the count changes */
  count: (x: G, k: Kit, p: Plan) => void;
  /** what moves on the wall, drawn each frame in the wall's own coordinates */
  motion?: (g: G, k: Kit, now: number, p: Plan) => void;
  /** lit columns and moving beams */
  columns?: boolean;
  beams?: boolean;
  /** the wall someone works: its middle, its turn, its size against 1500×860 */
  wall: { kind: "magic" | "touch" | "video" | "swing"; at: [number, number, number]; ry: number; s: number };
  map: { kind: "lit" | "ice"; at: [number, number, number]; s: number };
  /** two towers climbing to the majority */
  towers?: [number, number];
  desk: {
    at: [number, number, number];
    ry: number;
    /** the front is an arc: its radius, its sweep in degrees, its height (it stands on the floor) */
    r: number;
    sweep: number;
    h: number;
    depth: number;
    top: [string, string];
    edge: string;
    /** the front's main colour */
    under: string;
    /** who sits where: the slot, and how far along the desk */
    seats: [number, number][];
    /** the front, unrolled, w×240 */
    front: (x: G, k: Kit, w: number, logo: HTMLImageElement | null) => void;
  };
  /** where the one at the wall stands, or nobody does (they're at the desk) */
  stand: [number, number] | null;
}

// ── shared pieces ────────────────────────────────────────────────────────────
const star = (x: G, cx: number, cy: number, r: number) => {
  x.beginPath();
  for (let i = 0; i < 10; i++) {
    const q = i % 2 ? r * 0.42 : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q);
  }
  x.closePath();
  x.fill();
};
function dice(seed: number) {
  let q = seed;
  return () => (q = (q * 16807) % 2147483647) / 2147483647;
}
const poly = (pts: number[][]) => {
  const p = new Path2D();
  pts.forEach(([a, b], i) => (i ? p.lineTo(a, b) : p.moveTo(a, b)));
  p.closePath();
  return p;
};
/** the channel's name (or its logo) across a desk front */
function nameplate(x: G, k: Kit, w: number, logo: HTMLImageElement | null, o: { y: number; size: number; color: string | CanvasGradient; italic?: boolean; glow?: string; track?: number; /** how much of the desk's width it may take */ fit?: number }) {
  if (logo) {
    const s = Math.min(w * 0.6 / logo.naturalWidth, 150 / logo.naturalHeight);
    x.drawImage(logo, w / 2 - (logo.naturalWidth * s) / 2, o.y - 30 - (logo.naturalHeight * s) / 2, logo.naturalWidth * s, logo.naturalHeight * s);
    return;
  }
  const name = t("nb.network");
  const opt = { size: o.size, weight: 900, head: true, upper: true, italic: o.italic, track: o.track ?? 0.08 };
  const size = Math.min(o.size, (o.size * w * (o.fit ?? 0.8)) / Math.max(1, measure(x, k.f, name, opt)));
  text(x, k.f, name, w / 2, o.y, { size, weight: 900, head: true, align: "center", upper: true, italic: o.italic, track: o.track ?? 0.08, max: w, color: o.color as string, shadow: o.glow && !k.lite ? { c: o.glow, blur: 26 } : undefined });
}

// ── the house set ────────────────────────────────────────────────────────────
const ARCH = { x: 1180, y: 690, r: 540, w: 62 };
const BLUE = "#2f6df0", RED = "#f0384a";
const house: Design = {
  cams: {
    wall: [-60, -40, -760, 0, -7, -400],
    floor: [250, 380, -420, -48, 0, 40],
    desk: [1110, -78, -620, -7, 1, 560],
    wide: [380, 90, -800, -13, 1, -980],
  },
  lamps: ["rgba(120,160,255,0.2)", "rgba(255,96,110,0.24)"],
  floorAlpha: 0.8,
  floor: (x, { sc }) => {
    x.fillStyle = lin(x, 0, 0, 0, 950, [[0, "#04050d"], [0.6, "#0a0e22"], [1, "#0b0c1c"]]);
    x.fillRect(0, 0, 1950, 950);
    // long tiles, and the arch's two colours spilling toward us
    x.fillStyle = "rgba(255,255,255,0.05)";
    for (let i = 0; i < 1950; i += 150) x.fillRect(i, 0, 1.5, 950);
    for (let i = 0; i < 950; i += 75) x.fillRect(0, i, 1950, 1.2);
    for (const [cx, c] of [[900, BLUE], [1330, RED]] as const) {
      x.fillStyle = rad(x, cx, 60, 620, [[0, alpha(c, 0.3)], [1, alpha(c, 0)]]);
      x.fillRect(0, 0, 1950, 950);
    }
    x.fillStyle = rad(x, 860, 640, 640, [[0, alpha(sc.accent, 0.15)], [1, alpha(sc.accent, 0)]]);
    x.fillRect(0, 0, 1950, 950);
  },
  back: (x, { sc, lite }) => {
    const { x: ax, y: ay, r, w } = ARCH;
    x.fillStyle = rad(x, ax, ay - 160, 1500, [[0, mix(sc.wall, "#ffffff", 0.1)], [0.5, sc.wall], [1, "#02030a"]]);
    x.fillRect(0, 0, 2200, 750);
    // ribs, each lit along one edge
    for (let i = 0; i < 2200; i += 46) {
      const d = Math.min(1, Math.abs(i - ax) / 1200);
      x.fillStyle = lin(x, i, 0, i + 46, 0, [[0, `rgba(255,255,255,${0.11 - 0.07 * d})`], [0.12, "rgba(255,255,255,0.02)"], [0.72, "rgba(0,0,0,0.05)"], [1, "rgba(0,0,0,0.5)"]]);
      x.fillRect(i, 0, 46, 750);
    }
    // light grazing up from the floor
    x.fillStyle = lin(x, 0, 750, 0, 300, [[0, alpha(sc.accent, 0.24)], [1, alpha(sc.accent, 0)]]);
    x.fillRect(0, 300, 2200, 450);
    // the arch: dark glass inside, blue climbing to violet and down to red
    x.fillStyle = "rgba(3,4,14,0.86)";
    x.beginPath();
    x.arc(ax, ay, r - w / 2, Math.PI, 0);
    x.fill();
    const col = lin(x, ax - r, 0, ax + r, 0, [[0, BLUE], [0.36, "#6a5af0"], [0.5, "#b04bd8"], [0.64, "#e2447f"], [1, RED]]);
    if (!lite) {
      x.save();
      x.globalAlpha = 0.5;
      x.shadowColor = "#7a5cff";
      x.shadowBlur = 90;
      x.strokeStyle = col;
      x.lineWidth = w;
      x.beginPath();
      x.arc(ax, ay, r, Math.PI, 0);
      x.stroke();
      x.restore();
    }
    x.strokeStyle = col;
    x.lineWidth = w;
    x.beginPath();
    x.arc(ax, ay, r, Math.PI, 0);
    x.stroke();
    // its rounded face
    x.lineWidth = 5;
    x.strokeStyle = "rgba(255,255,255,0.75)";
    x.beginPath();
    x.arc(ax, ay, r + w * 0.24, Math.PI, 0);
    x.stroke();
    x.lineWidth = w * 0.22;
    x.strokeStyle = "rgba(4,4,20,0.34)";
    x.beginPath();
    x.arc(ax, ay, r - w * 0.4, Math.PI, 0);
    x.stroke();
  },
  count: (x, k, p) => {
    const { night, names } = k.sc;
    const [A, B] = leadPair(night);
    const { x: ax, y: ay } = ARCH;
    text(x, k.f, t("nb.show"), ax, ay - 330, { size: 40, weight: 800, head: true, color: "#ffffff", align: "center", upper: true, track: 0.2, max: 520 });
    [A, B].forEach((j, i) => {
      const cx = ax + (i ? 1 : -1) * 210;
      const col = pc(night.parties[j]);
      text(x, k.f, fmt(p.now.ev[j]), cx, ay - 140, { size: 190, weight: 900, head: true, color: mix(col, "#ffffff", 0.22), align: "center", max: 380, shadow: k.lite ? undefined : { c: col, blur: 34 } });
      text(x, k.f, names.screen(j), cx, ay - 88, { size: 34, weight: 700, head: true, color: "#e4eaf7", align: "center", max: 380 });
    });
    x.fillStyle = "rgba(255,255,255,0.3)";
    x.fillRect(ax - 1.5, ay - 290, 3, 190);
    text(x, k.f, t("nb.toWin", { n: night.majority }), ax, ay - 40, { size: 28, weight: 700, head: true, color: "#c4cde0", align: "center", upper: true, track: 0.12 });
  },
  motion: (g, k, now) => {
    // a glint travels over the arch
    if (k.lite) return;
    const q = Math.PI + ((now % 9) / 9) * Math.PI * 1.3 - 0.3;
    if (q < Math.PI || q > Math.PI * 2) return;
    const cx = ARCH.x + Math.cos(q) * ARCH.r, cy = ARCH.y + Math.sin(q) * ARCH.r;
    g.fillStyle = rad(g, cx, cy, 90, [[0, "rgba(255,255,255,0.75)"], [0.3, "rgba(255,255,255,0.25)"], [1, "rgba(255,255,255,0)"]]);
    g.fillRect(cx - 90, cy - 90, 180, 180);
  },
  columns: true,
  beams: true,
  wall: { kind: "magic", at: [-560, -90, -820], ry: 14, s: 1 },
  map: { kind: "lit", at: [220, 358, -400], s: 1.05 },
  desk: {
    at: [1180, 0, -600],
    ry: -12,
    r: 1050,
    sweep: 60,
    h: 340,
    depth: 230,
    top: ["#2a3154", "#0e1226"],
    edge: "rgba(255,255,255,0.5)",
    under: "#0e1228",
    seats: [[0, -178], [2, 178]],
    front: (x, k, w, logo) => {
      x.fillStyle = lin(x, 0, 0, 0, 240, [[0, "#1a2142"], [0.5, "#0e1228"], [1, "#05060f"]]);
      x.fillRect(0, 0, w, 240);
      // smoked panels with a seam of light between
      for (let i = 0; i <= 6; i++) {
        const px = (i / 6) * w;
        x.fillStyle = lin(x, px - 60, 0, px + 60, 0, [[0, "rgba(255,255,255,0)"], [0.5, "rgba(255,255,255,0.07)"], [1, "rgba(255,255,255,0)"]]);
        x.fillRect(px - 60, 0, 120, 240);
      }
      x.fillStyle = lin(x, 0, 0, w, 0, [[0, BLUE], [0.5, "#b04bd8"], [1, RED]]);
      x.fillRect(0, 0, w, 7);
      x.fillRect(0, 214, w, 12);
      x.globalAlpha = 0.24;
      x.fillRect(0, 150, w, 90);
      x.globalAlpha = 1;
      nameplate(x, k, w, logo, { y: 112, size: 78, color: "#ffffff", glow: k.sc.accent });
    },
  },
  stand: [250, -560],
};

// ── the big board ────────────────────────────────────────────────────────────
const board: Design = {
  cams: {
    wall: [-60, -130, -800, 0, -5, -400],
    floor: [260, 380, -380, -46, 0, -20],
    desk: [1500, -62, -600, -7, -4, 540],
    wide: [470, -20, -860, -9, 2, -1060],
  },
  lamps: ["rgba(170,205,255,0.3)", "rgba(90,140,255,0.26)"],
  floorAlpha: 0.74,
  floor: (x) => {
    x.fillStyle = lin(x, 0, 0, 0, 950, [[0, "#0a1c5c"], [0.5, "#0a1a52"], [1, "#081238"]]);
    x.fillRect(0, 0, 1950, 950);
    x.fillStyle = "rgba(160,196,255,0.09)";
    for (let i = 0; i < 1950; i += 130) x.fillRect(i, 0, 2, 950);
    x.fillStyle = rad(x, 820, 560, 700, [[0, "rgba(190,220,255,0.34)"], [1, "rgba(120,170,255,0)"]]);
    x.fillRect(0, 0, 1950, 950);
  },
  back: (x, { lite }) => {
    x.fillStyle = lin(x, 0, 0, 0, 750, [[0, "#061238"], [0.6, "#0f2f8a"], [1, "#1a4ac0"]]);
    x.fillRect(0, 0, 2200, 750);
    // tall glass, edge-lit, over a field of small stars
    const r = dice(77);
    x.fillStyle = "rgba(200,220,255,0.18)";
    for (let i = 0; i < 260; i++) star(x, r() * 2200, r() * 700, 2 + r() * 5);
    for (let i = -1; i < 15; i++) {
      const px = i * 160 + 30;
      x.save();
      x.beginPath();
      x.moveTo(px, 0);
      x.lineTo(px + 118, 0);
      x.lineTo(px + 96, 750);
      x.lineTo(px - 22, 750);
      x.closePath();
      x.clip();
      x.fillStyle = lin(x, px - 22, 0, px + 118, 0, [[0, "rgba(150,190,255,0.36)"], [0.1, "rgba(120,165,255,0.12)"], [0.8, "rgba(60,110,230,0.1)"], [1, "rgba(4,12,48,0.42)"]]);
      x.fillRect(px - 30, 0, 160, 750);
      x.restore();
      if (i % 2) continue;
      // a blade of white light on every other seam
      const blade = poly([[px - 6, 0], [px + 8, 0], [px - 14, 750], [px - 28, 750]]);
      if (!lite) soft(x, blade, 16, "rgba(150,195,255,0.85)");
      x.fillStyle = lin(x, 0, 0, 0, 750, [[0, "rgba(255,255,255,0.35)"], [0.4, "#ffffff"], [1, "#d6e6ff"]]);
      x.fill(blade);
    }
    // the lower wall: a band of lit panels
    x.fillStyle = lin(x, 0, 560, 0, 750, [[0, "rgba(255,255,255,0)"], [0.1, "rgba(220,234,255,0.5)"], [0.16, "rgba(20,60,170,0.85)"], [1, "rgba(8,26,92,0.95)"]]);
    x.fillRect(0, 560, 2200, 190);
  },
  count: (x, k) => {
    text(x, k.f, t("nb.show"), 1670, 300, { size: 104, weight: 900, head: true, upper: true, color: "#ffffff", align: "center", track: 0.02, max: 760, shadow: k.lite ? undefined : { c: "rgba(120,175,255,0.9)", blur: 40 } });
    text(x, k.f, t("nb.toWin", { n: k.sc.night.majority }), 1670, 362, { size: 40, weight: 700, head: true, upper: true, color: "#cfe0ff", align: "center", track: 0.14, max: 700 });
  },
  wall: { kind: "touch", at: [-300, -190, -930], ry: 5, s: 1.2 },
  map: { kind: "ice", at: [240, 356, -330], s: 1.12 },
  desk: {
    at: [1530, 0, -600],
    ry: -14,
    r: 820,
    sweep: 76,
    h: 340,
    depth: 230,
    top: ["#f2f6ff", "#aebfe6"],
    edge: "#ffffff",
    under: "#12369a",
    seats: [[0, -172], [2, 172]],
    front: (x, k, w, logo) => {
      x.fillStyle = lin(x, 0, 0, 0, 240, [[0, "#e9f0ff"], [0.14, "#c4d3f4"], [0.16, "#1d4ec4"], [0.7, "#0c2a86"], [1, "#071a58"]]);
      x.fillRect(0, 0, w, 240);
      x.fillStyle = "rgba(255,255,255,0.1)";
      for (let i = 0; i < 26; i++) {
        const px = (i / 26) * w;
        x.fillRect(px, 38, 2, 202);
      }
      x.fillStyle = "#ffffff";
      x.fillRect(0, 218, w, 8);
      nameplate(x, k, w, logo, { y: 128, size: 74, color: "#ffffff", track: 0.04 });
    },
  },
  stand: [820, -700],
};

// ── the alert desk ───────────────────────────────────────────────────────────
/** a ribbon of cloth waving across the wall: its middle line at x */
const wave = (px: number, y: number, k: number) => y + Math.sin(px / 340 + k) * 62 + Math.sin(px / 150 + k * 2.1) * 16;
const alert: Design = {
  cams: {
    wall: [-430, -40, -720, -2, -9, -290],
    floor: [240, 380, -400, -48, 0, 20],
    desk: [690, -70, -540, -7, 0, 400],
    wide: [470, 10, -800, -9, 1, -760],
  },
  lamps: ["rgba(255,90,90,0.26)", "rgba(110,160,255,0.3)"],
  floorAlpha: 0.72,
  floor: (x) => {
    x.fillStyle = lin(x, 0, 0, 0, 950, [[0, "#0a1540"], [0.55, "#0b1a50"], [1, "#0a0f2a"]]);
    x.fillRect(0, 0, 1950, 950);
    x.fillStyle = rad(x, 1115, 670, 620, [[0, "rgba(120,160,255,0.3)"], [1, "rgba(120,160,255,0)"]]);
    x.fillRect(0, 0, 1950, 950);
  },
  rings: [[760, -760, 960, "#ffffff", 3], [760, -760, 1050, "#d71920", 13], [760, -760, 1095, "#ffffff", 3], [760, -760, 1300, "rgba(90,140,255,0.6)", 4]],
  back: (x, { lite }) => {
    x.fillStyle = lin(x, 0, 0, 2200, 0, [[0, "#0a1f66"], [0.5, "#123a9e"], [1, "#081a58"]]);
    x.fillRect(0, 0, 2200, 750);
    // stripes in the wind, folded where they turn from the light
    for (let i = 0; i < 9; i++) {
      const y = 60 + i * 86;
      const h = 44;
      const band = new Path2D();
      for (let px = -40; px <= 2240; px += 20) band.lineTo(px, wave(px, y, i * 0.12));
      for (let px = 2240; px >= -40; px -= 20) band.lineTo(px, wave(px, y + h, i * 0.12 + 0.1));
      band.closePath();
      x.save();
      if (!lite) soft(x, band, 10, "rgba(0,4,30,0.5)");
      x.clip(band);
      x.fillStyle = i % 2 ? "#e9edf6" : "#c8141c";
      x.fillRect(0, 0, 2200, 750);
      for (let px = -100; px < 2300; px += 340 * Math.PI) {
        const q = lin(x, px, 0, px + 340 * Math.PI, 0, [[0, "rgba(0,0,20,0.42)"], [0.25, "rgba(255,255,255,0.2)"], [0.5, "rgba(0,0,20,0.5)"], [0.75, "rgba(255,255,255,0.16)"], [1, "rgba(0,0,20,0.42)"]]);
        x.fillStyle = q;
        x.fillRect(px, 0, 340 * Math.PI, 750);
      }
      x.restore();
    }
    // the field of stars at the left, fading into the stripes
    x.fillStyle = lin(x, 0, 0, 900, 0, [[0, "#0a1f66"], [0.62, "rgba(10,31,102,0.94)"], [1, "rgba(10,31,102,0)"]]);
    x.fillRect(0, 0, 900, 750);
    x.fillStyle = "rgba(255,255,255,0.86)";
    for (let r = 0; r < 8; r++) for (let c = 0; c < 7; c++) star(x, 50 + c * 104 + (r % 2 ? 52 : 0), 60 + r * 88, 20);
    // the screen's frame and its seams
    x.fillStyle = lin(x, 0, 0, 0, 750, [[0, "rgba(4,10,40,0.7)"], [0.3, "rgba(4,10,40,0.06)"], [0.62, "rgba(4,10,40,0.16)"], [1, "rgba(4,8,30,0.82)"]]);
    x.fillRect(0, 0, 2200, 750);
    x.fillStyle = "rgba(0,0,0,0.34)";
    for (let i = 220; i < 2200; i += 220) x.fillRect(i, 0, 3, 750);
    for (let i = 125; i < 750; i += 125) x.fillRect(0, i, 2200, 2);
    // the truss and its lamps
    x.fillStyle = "#05070f";
    x.fillRect(0, 0, 2200, 64);
    x.strokeStyle = "#7f8aa3";
    x.lineWidth = 5;
    x.beginPath();
    for (let i = -20; i < 2220; i += 60) {
      x.moveTo(i, 10);
      x.lineTo(i + 30, 54);
      x.lineTo(i + 60, 10);
    }
    x.moveTo(0, 8);
    x.lineTo(2200, 8);
    x.moveTo(0, 56);
    x.lineTo(2200, 56);
    x.stroke();
    for (let i = 60; i < 2200; i += 150) {
      if (!lite) {
        x.fillStyle = rad(x, i, 74, 110, [[0, "rgba(255,246,224,0.85)"], [0.2, "rgba(255,246,224,0.3)"], [1, "rgba(255,246,224,0)"]]);
        x.fillRect(i - 110, 0, 220, 190);
      }
      x.fillStyle = "#fffaf0";
      x.beginPath();
      x.arc(i, 74, 13, 0, Math.PI * 2);
      x.fill();
    }
  },
  count: (x, k, p) => {
    // both counts in chrome slabs either side of the desk
    const { night, names } = k.sc;
    const [A, B] = leadPair(night);
    [A, B].forEach((j, i) => {
      const cx = i ? 1790 : 870, cy = 300;
      const col = pc(night.parties[j]);
      x.fillStyle = lin(x, 0, cy - 150, 0, cy + 150, [[0, "#ffffff"], [0.2, "#97a3ba"], [0.5, "#eef2f8"], [0.8, "#7c879d"], [1, "#ffffff"]]);
      x.fillRect(cx - 190, cy - 142, 380, 284);
      x.fillStyle = lin(x, 0, cy - 132, 0, cy + 132, [[0, mix(col, "#ffffff", 0.18)], [0.5, col], [1, mix(col, "#000020", 0.5)]]);
      x.fillRect(cx - 180, cy - 132, 360, 264);
      x.fillStyle = "rgba(255,255,255,0.16)";
      x.fillRect(cx - 180, cy - 132, 360, 92);
      text(x, k.f, fmt(p.now.ev[j]), cx, cy + 56, { size: 176, weight: 900, head: true, italic: true, align: "center", max: 330, shadow: { c: "rgba(0,0,20,0.6)", blur: 0, x: 6, y: 6 } });
      text(x, k.f, names.screen(j), cx, cy + 110, { size: 36, weight: 800, head: true, italic: true, upper: true, align: "center", max: 330 });
    });
  },
  motion: (g, k, now, p) => {
    if (k.lite) return;
    // a bar of light sweeping along the stripes
    const s = ((now % 7) / 7) * 3400 - 600;
    g.fillStyle = lin(g, s, 0, s + 500, 0, [[0, "rgba(255,255,255,0)"], [0.5, p.alarm ? "rgba(255,120,120,0.34)" : "rgba(255,255,255,0.2)"], [1, "rgba(255,255,255,0)"]]);
    g.beginPath();
    g.moveTo(s + 120, 64);
    g.lineTo(s + 620, 64);
    g.lineTo(s + 380, 750);
    g.lineTo(s - 120, 750);
    g.closePath();
    g.fill();
  },
  beams: true,
  wall: { kind: "video", at: [-640, -110, -860], ry: 20, s: 0.92 },
  map: { kind: "lit", at: [220, 358, -400], s: 1.05 },
  desk: {
    at: [760, 0, -540],
    ry: 0,
    r: 900,
    sweep: 92,
    h: 344,
    depth: 240,
    top: ["#f4f6fb", "#9fabc4"],
    edge: "#ffffff",
    under: "#0f2670",
    seats: [[1, -330], [0, 0], [2, 330]],
    front: (x, k, w, logo) => {
      x.fillStyle = lin(x, 0, 0, 0, 240, [[0, "#14348c"], [0.6, "#0a1c5c"], [1, "#050d30"]]);
      x.fillRect(0, 0, w, 240);
      // red chevrons running in from both ends
      for (const s of [1, -1])
        for (let i = 0; i < 9; i++) {
          const px = w / 2 + s * (w * 0.5 - i * 62);
          x.fillStyle = i % 2 ? "rgba(255,255,255,0.92)" : "#d71920";
          x.beginPath();
          x.moveTo(px, 34);
          x.lineTo(px - s * 32, 34);
          x.lineTo(px - s * 92, 125);
          x.lineTo(px - s * 32, 210);
          x.lineTo(px, 210);
          x.lineTo(px - s * 60, 125);
          x.closePath();
          x.globalAlpha = 1 - i * 0.1;
          x.fill();
        }
      x.globalAlpha = 1;
      const chrome = lin(x, 0, 0, 0, 30, [[0, "#ffffff"], [0.35, "#8a96ad"], [0.55, "#eef2f8"], [1, "#69738a"]]);
      x.fillStyle = chrome;
      x.fillRect(0, 0, w, 30);
      x.save();
      x.translate(0, 210);
      x.fillStyle = chrome;
      x.fillRect(0, 0, w, 14);
      x.restore();
      x.fillStyle = "#ff2b33";
      x.fillRect(0, 226, w, 14);
      const pw = Math.min(980, w * 0.66);
      rr(x, w / 2 - pw / 2, 46, pw, 148, 10);
      x.fillStyle = lin(x, 0, 46, 0, 194, [[0, "#0d2a86"], [1, "#06123e"]]);
      x.fill();
      x.lineWidth = 6;
      x.strokeStyle = lin(x, 0, 46, 0, 194, [[0, "#ffffff"], [0.5, "#8994aa"], [1, "#ffffff"]]);
      x.stroke();
      nameplate(x, k, w, logo, { y: 148, size: 84, fit: (pw * 0.86) / w, italic: true, track: 0.01, color: lin(x, 0, 84, 0, 154, [[0, "#ffffff"], [0.5, "#dfe5ef"], [0.52, "#97a2b8"], [1, "#f7f9fc"]]) });
    },
  },
  stand: null,
};

// ── the public broadcaster's results studio ──────────────────────────────────
function skyline(x: G, x0: number, w: number, base: number, lite: boolean) {
  const r = dice(4021);
  const row = (h0: number, h1: number, c: string, lit: number) => {
    for (let px = x0 - 40; px < x0 + w; ) {
      const bw = 40 + r() * 80, bh = h0 + r() * (h1 - h0);
      x.fillStyle = c;
      x.fillRect(px, base - bh, bw, bh);
      if (r() < 0.3) x.fillRect(px + bw * 0.4, base - bh - 24, 5, 24);
      if (lit)
        for (let wy = base - bh + 10; wy < base - 8; wy += 11)
          for (let wx = px + 6; wx < px + bw - 6; wx += 9)
            if (r() < lit) {
              x.fillStyle = r() < 0.7 ? "rgba(255,214,140,0.75)" : "rgba(190,214,255,0.7)";
              x.fillRect(wx, wy, 4, 5);
            }
      px += bw + r() * 6;
    }
  };
  row(110, 230, "#2a1420", lite ? 0 : 0.1);
  row(60, 150, "#1a0c16", lite ? 0 : 0.2);
  // a domed assembly in the middle, floodlit
  const cx = x0 + w * 0.52;
  x.fillStyle = "#d9b98a";
  x.fillRect(cx - 170, base - 84, 340, 84);
  x.fillStyle = "#c8a472";
  x.fillRect(cx - 64, base - 128, 128, 46);
  x.beginPath();
  x.arc(cx, base - 126, 52, Math.PI, 0);
  x.fill();
  x.fillRect(cx - 7, base - 206, 14, 34);
  x.fillStyle = "rgba(60,26,16,0.55)";
  for (let i = -9; i <= 9; i++) x.fillRect(cx + i * 18 - 3, base - 74, 6, 60);
  x.fillStyle = lin(x, 0, base - 200, 0, base, [[0, "rgba(40,14,24,0.5)"], [1, "rgba(40,14,24,0)"]]);
  x.fillRect(cx - 180, base - 210, 360, 210);
}
const pub: Design = {
  cams: {
    wall: [-330, -50, -760, 0, -6, -390],
    floor: [150, 130, -560, -19, 2, -430],
    desk: [1290, -66, -620, -7, 0, 540],
    wide: [330, 20, -820, -10, 1, -980],
  },
  lamps: ["rgba(255,236,220,0.2)", "rgba(255,70,90,0.2)"],
  floorAlpha: 0.82,
  floor: (x) => {
    x.fillStyle = lin(x, 0, 0, 0, 950, [[0, "#1a0a12"], [0.6, "#24101a"], [1, "#160910"]]);
    x.fillRect(0, 0, 1950, 950);
    x.fillStyle = rad(x, 850, 470, 720, [[0, "rgba(255,226,214,0.17)"], [1, "rgba(255,226,214,0)"]]);
    x.fillRect(0, 0, 1950, 950);
  },
  rings: [[-300, -760, 760, "rgba(255,255,255,0.3)", 2], [-300, -760, 940, "#e1001a", 8], [-300, -760, 1120, "rgba(255,255,255,0.22)", 2], [-300, -760, 1300, "rgba(255,255,255,0.14)", 2]],
  back: (x, { lite }) => {
    // the city beyond the glass
    x.fillStyle = lin(x, 0, 0, 0, 750, [[0, "#12060f"], [0.55, "#4a1526"], [0.86, "#a83a35"], [1, "#d8683f"]]);
    x.fillRect(0, 0, 2200, 750);
    skyline(x, 0, 2200, 640, lite);
    x.fillStyle = lin(x, 0, 640, 0, 750, [[0, "#3a1420"], [1, "#160810"]]);
    x.fillRect(0, 640, 2200, 110);
    const r = dice(9);
    for (let i = 0; i < 120; i++) {
      x.fillStyle = `rgba(255,200,140,${0.05 + r() * 0.16})`;
      x.fillRect(r() * 2200, 644 + r() * 80, 20 + r() * 80, 2);
    }
    // mullions, deep and dark, a warm edge on each
    for (let i = 0; i <= 11; i++) {
      const px = i * 200 - 14;
      x.fillStyle = "#0b0509";
      x.fillRect(px, 0, 40, 750);
      x.fillStyle = "rgba(255,150,120,0.34)";
      x.fillRect(px + 38, 0, 2.5, 750);
    }
    x.fillStyle = "#0b0509";
    x.fillRect(0, 0, 2200, 96);
    x.fillRect(0, 704, 2200, 46);
    x.fillStyle = "#e1001a";
    x.fillRect(0, 92, 2200, 7);
    // the room's own light on the glass
    x.fillStyle = lin(x, 0, 0, 2200, 750, [[0.3, "rgba(255,255,255,0)"], [0.42, "rgba(255,255,255,0.05)"], [0.5, "rgba(255,255,255,0)"]]);
    x.fillRect(0, 0, 2200, 750);
  },
  count: () => {},
  wall: { kind: "swing", at: [-430, -80, -900], ry: 7, s: 1.16 },
  map: { kind: "lit", at: [430, 356, -330], s: 0.86 },
  towers: [-330, -660],
  desk: {
    at: [1270, 0, -600],
    ry: -8,
    r: 760,
    sweep: 88,
    h: 334,
    depth: 230,
    top: ["#ffffff", "#c9c2c4"],
    edge: "#e1001a",
    under: "#e9e4e5",
    seats: [[0, -172], [2, 172]],
    front: (x, k, w, logo) => {
      x.fillStyle = lin(x, 0, 0, 0, 240, [[0, "#ffffff"], [0.55, "#ece7e8"], [1, "#b9b0b3"]]);
      x.fillRect(0, 0, w, 240);
      x.fillStyle = "#e1001a";
      x.fillRect(0, 176, w, 12);
      x.fillStyle = "#1a0a10";
      x.fillRect(0, 206, w, 34);
      if (logo) nameplate(x, k, w, logo, { y: 130, size: 70, color: "#111" });
      else {
        const s = t("nb.network");
        x.fillStyle = "#e1001a";
        x.fillRect(w / 2 - 330, 42, 660, 96);
        text(x, k.f, s, w / 2, 112, { size: 62, weight: 700, head: true, align: "center", color: "#ffffff", max: 620 });
      }
    },
  },
  stand: [560, -640],
};

export const DESIGNS: Partial<Record<LookId, Design>> & { studio: Design } = { studio: house, board, alert, public: pub };
