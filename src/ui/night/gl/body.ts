// Bodies and clothes, sculpted like the heads. Metres, with the base of the neck at 0: y up, z forward, x to the
// host's left. Every piece is its own mesh in one material, so edges stay clean: skin, jacket, shirt, tie, trousers.
import type { Member } from "../cast.ts";
import { ball, blend, block, both, carve, clamp, egg, join, limb, linear, mesh, noise, smooth, type MeshData, type Rgb, type Sdf } from "./sculpt.ts";
import { merge } from "./head.ts";

export type Cloth = "skin" | "wool" | "cotton" | "silk" | "crepe";
export interface Piece {
  mesh: MeshData;
  cloth: Cloth;
}
/** where the joints are and how long the arms are */
export interface Frame {
  shoulder: [number, number, number];
  upper: number;
  fore: number;
  man: boolean;
}
export const frameOf = (m: Member): Frame => (m.gender === "m" ? { shoulder: [0.176, -0.062, -0.014], upper: 0.285, fore: 0.255, man: true } : { shoulder: [0.146, -0.058, -0.014], upper: 0.262, fore: 0.236, man: false });

const creases = (x: number, y: number, z: number, amt: number) => amt * (noise(x * 13, y * 21, z * 13) * 0.7 + noise(x * 31, y * 44, z * 31) * 0.3);

function torso(man: boolean): Sdf {
  if (man)
    return (px, y, z) => {
      const x = Math.abs(px);
      let d = egg(x, y, z, 0, -0.165, -0.004, 0.158, 0.19, 0.104);
      d = join(d, egg(x, y, z, 0, -0.39, 0.004, 0.142, 0.2, 0.098), 0.09);
      d = join(d, egg(x, y, z, 0, -0.55, -0.004, 0.15, 0.13, 0.104), 0.08);
      d = join(d, limb(x, y, z, 0, 0.018, -0.03, 0.165, -0.056, -0.016, 0.036, 0.043), 0.06);
      return join(d, egg(x, y, z, 0.066, -0.13, 0.05, 0.062, 0.055, 0.042), 0.05);
    };
  return (px, y, z) => {
    const x = Math.abs(px);
    let d = egg(x, y, z, 0, -0.15, -0.008, 0.128, 0.17, 0.088);
    d = join(d, egg(x, y, z, 0, -0.33, 0, 0.108, 0.16, 0.08), 0.07);
    d = join(d, egg(x, y, z, 0, -0.52, -0.004, 0.148, 0.14, 0.104), 0.09);
    d = join(d, limb(x, y, z, 0, 0.01, -0.028, 0.137, -0.054, -0.016, 0.028, 0.036), 0.05);
    return join(d, ball(x, y, z, 0.057, -0.168, 0.04, 0.05), 0.075);
  };
}

const plain = (c: Rgb) => (x: number, y: number, z: number): Rgb => {
  const v = 1 + noise(x * 24, y * 24, z * 24) * 0.05;
  return [c[0] * v, c[1] * v, c[2] * v];
};

export function sculptBody(m: Member, cell: number, stands: boolean): Piece[] {
  const man = m.gender === "m";
  const t = torso(man);
  const outfit = m.outfit ?? "suit";
  const tone = linear(m.skin);
  const suit = linear(m.suit);
  const low = stands ? -0.66 : -0.56;
  const box = { min: [-0.24, low, -0.17] as [number, number, number], max: [0.24, 0.06, 0.2] as [number, number, number] };
  const out: Piece[] = [];
  const add = (cloth: Cloth, x: MeshData) => out.push({ cloth, mesh: x });

  // the neck, and the chest a collar leaves showing
  const nr = man ? 0.0545 : 0.0445;
  const collared = outfit === "shirt" || (outfit === "suit" && man);
  add("skin", mesh((px, y, z) => {
    const x = Math.abs(px);
    let d = limb(x, y, z, 0, 0.135, -0.004, 0, -0.01, -0.022, nr, nr * 1.08);
    d = join(d, limb(x, y, z, 0.044, 0.11, -0.012, 0.014, -0.012, 0.031, 0.008, 0.0075), 0.02);
    if (man) d = join(d, ball(x, y, z, 0, 0.062, 0.0425, 0.0075), 0.014);
    if (collared) return d;
    d = join(d, both(t(x, y, z), y - 0.05, 0.01), 0.035);
    d = join(d, limb(x, y, z, 0.014, -0.02, 0.044, 0.105, -0.022, 0.02, 0.0055, 0.0055), 0.02);
    return both(d, -0.2 - y, 0.005);
  }, { min: [-0.2, -0.21, -0.14], max: [0.2, 0.15, 0.14], cell: cell * 0.8, paint: (x, y, z) => {
    const v = 1 + noise(x * 60, y * 60, z * 60) * 0.03;
    const s = 1 - 0.28 * smooth(0.03, 0.085, y);
    return [tone[0] * v * s, tone[1] * v * s * (0.94 + 0.06 * s), tone[2] * v * s * (0.92 + 0.08 * s)];
  } }));

  const white = linear("#f1f1ee");
  /** a shirt collar standing round the neck, with its two points */
  const collar = (x0: number, y: number, z: number) => {
    const x = Math.abs(x0);
    const ring = Math.max(Math.abs(Math.hypot(x, (z + 0.019) * 0.97) - (nr + 0.0105 + (0.045 - y) * 0.16)) - 0.0032, y - 0.047 + smooth(0.0, 0.05, z) * 0.017, -0.012 - y);
    const pts = (ax: number, ay: number, bx: number, by: number) => ((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / Math.hypot(bx - ax, by - ay);
    const flap = Math.max(pts(0.004, 0.026, 0.036, -0.038), -pts(0.052, 0.014, 0.036, -0.038), y - 0.03, -z);
    return join(ring, both(Math.abs(Math.hypot(x, (z + 0.019) * 0.97) - (nr + 0.0155 + (0.045 - y) * 0.34)) - 0.003, flap, 0.002), 0.003);
  };
  const tie = (c: Rgb, from: Sdf, end: number, bar: Rgb | null) => mesh((x, y, z) => {
    const w = 0.0145 + 0.024 * smooth(-0.02, end + 0.05, y) - Math.max(0, end + 0.045 - y) * 0.75;
    const blade = both(Math.abs(from(x, y, z) - 0.0125 - (z > 0 ? 0 : 1)) - 0.0028, Math.max(Math.abs(x) - w, end - y, y + 0.004), 0.004);
    const knot = both(egg(x, y, z, 0, 0.004, nr + 0.0135, 0.0195 - (0.004 - y) * 0.22, 0.0205, 0.0125), Math.abs(y - 0.004) - 0.017, 0.004);
    return join(blade, knot, 0.004);
  }, { min: [-0.05, end - 0.01, 0], max: [0.05, 0.035, 0.2], cell: cell * 0.72, paint: (x, y) => (bar && ((x * 0.8 + y) * 34 + 100) % 1 < 0.24 ? bar : c) });

  /** a tailored jacket: the V, lapels with a notch, a button */
  const jacket = (c: Rgb, vee: number, vw: number, lw: number) => {
    const wide = (y: number) => vw * clamp((y - vee) / (0.03 - vee)) ** 0.9;
    const f: Sdf = (px, y, z) => {
      const x = Math.abs(px);
      const b = t(px, y, z);
      const flare = 0.012 * smooth(-0.4, -0.6, y);
      let d = both(b - 0.0165 - flare - creases(px, y, z, 0.0032), low + 0.03 - y, 0.01);
      // the shoulders, squared a little
      d = join(d, limb(x, y, z, 0.05, -0.012, -0.018, man ? 0.176 : 0.146, man ? -0.05 : -0.05, -0.014, 0.035, man ? 0.05 : 0.041), 0.03);
      const w = wide(y);
      const front = Math.max(x - w, -z + 0.01);
      d = carve(d, y > vee ? front : Math.hypot(x, y - vee) + 0.0, 0.003);
      // the neck comes through
      d = carve(d, Math.hypot(x, (z + 0.018) * 0.95) - (nr + 0.0165 + Math.max(0, 0.02 - y) * 0.2) + Math.max(0, -0.03 - y) * 3, 0.004);
      // lapels: a second layer along the V
      const k = clamp((y - vee) / (-0.075 - vee));
      const lap = y < -0.075 ? lw * k ** 0.85 : lw * (1 - 0.35 * smooth(-0.075, -0.06, y)) * (1 - 0.3 * smooth(-0.05, 0.03, y));
      const strip = Math.max(w - 0.001 - x, x - w - lap, -z + 0.005, vee + 0.004 - y);
      let lapel = both(Math.abs(b - 0.0215) - 0.0036, strip, 0.0028);
      lapel = carve(lapel, Math.max(Math.abs(y + 0.0725 + (x - w) * 0.35) - 0.0032, w + lap * 0.45 - x), 0.0015);
      d = Math.min(d, lapel);
      // the front edges below the button, a breast pocket
      if (y < vee) d = carve(d, Math.max(Math.abs(px - 0.012 - (vee - y) * 0.03) - 0.0012, Math.abs(b - 0.0185) - 0.0045, -z), 0.002);
      return d;
    };
    add("wool", mesh(f, { ...box, cell, paint: (x, y, z) => {
      const v = 1 + noise(x * 24, y * 24, z * 24) * 0.05 + noise(x * 420, y * 420, z * 420) * 0.12;
      return [c[0] * v, c[1] * v, c[2] * v];
    } }));
    const bz = (y: number) => {
      let z = 0.2;
      for (let i = 0; i < 40 && t(0.004, y, z) > 0.0195; i++) z -= Math.max(0.0005, (t(0.004, y, z) - 0.0195) * 0.8);
      return z;
    };
    const buttons = [vee - 0.014, vee - 0.105].map((y) => mesh((x, yy, z) => Math.max(Math.hypot(x - 0.004, yy - y) - 0.0085, Math.abs(z - bz(y)) - 0.0028), { min: [-0.01, y - 0.014, bz(y) - 0.008], max: [0.018, y + 0.014, bz(y) + 0.008], cell: 0.0017, paint: () => [c[0] * 0.35 + 0.01, c[1] * 0.35 + 0.01, c[2] * 0.35 + 0.01] }));
    add("silk", merge(buttons));
  };

  if (outfit === "suit") {
    if (man) {
      add("cotton", mesh((x, y, z) => Math.min(both(t(x, y, z) - 0.0065, Math.max(Math.abs(x) - 0.095, -z, y - 0.012), 0.004), collar(x, y, z)), { min: [-0.11, -0.4, -0.1], max: [0.11, 0.06, 0.17], cell: cell * 0.72, paint: plain(white) }));
      add("silk", tie(linear(m.accent), t, -0.325, m.years ? blend(linear(m.accent), [1, 1, 1], 0.45) : null));
      jacket(suit, -0.3, 0.058, 0.074);
      // a folded square in the pocket
      add("cotton", mesh((x, y, z) => both(Math.abs(t(x, y, z) - 0.0195) - 0.0022, Math.max(Math.abs(x - 0.088) - 0.021, Math.abs(y + 0.138 + (x - 0.088) * 0.18) - 0.0065), 0.001), { min: [0.06, -0.155, 0.02], max: [0.115, -0.12, 0.14], cell: 0.0022, paint: plain(white) }));
    } else {
      const shell = linear(m.shell ?? "#f4efe8");
      add("silk", mesh((x, y, z) => both(t(x, y, z) - 0.0055 - creases(x, y, z, 0.0022), Math.max(y + 0.058 - Math.min(0.045, x * x * 9), -z, Math.abs(x) - 0.12), 0.004), { min: [-0.13, -0.4, -0.02], max: [0.13, 0.01, 0.16], cell: cell * 0.8, paint: plain(shell) }));
      jacket(suit, -0.265, 0.07, 0.06);
    }
  } else if (outfit === "shirt") {
    const shirt = linear(m.glasses && m.beard === undefined ? "#cfe0f6" : "#eef1f6");
    add("cotton", mesh((x, y, z) => {
      let d = both(t(x, y, z) - 0.011 - creases(x, y, z, 0.0055), Math.max(low + 0.09 - y, y - 0.022), 0.008);
      d = join(d, limb(Math.abs(x), y, z, 0.05, -0.012, -0.018, 0.17, -0.055, -0.014, 0.03, 0.045), 0.03);
      d = carve(d, Math.hypot(x, (z + 0.018) * 0.95) - (nr + 0.006), 0.003);
      return d;
    }, { ...box, cell, paint: plain(shirt) }));
    add("cotton", mesh((x, y, z) => collar(x, y, z), { min: [-0.09, -0.05, -0.1], max: [0.09, 0.06, 0.08], cell: cell * 0.6, paint: plain(shirt) }));
    add("silk", tie(linear(m.accent), (x, y, z) => t(x, y, z) - 0.006, -0.42, null));
    // a pass on a ribbon round the neck
    const rib = linear("#3aa0d8");
    add("silk", mesh((px, y, z) => {
      const x = Math.abs(px);
      const w = 0.062 * clamp((y + 0.33) / 0.33) ** 0.7;
      return both(Math.abs(t(px, y, z) - 0.0165) - 0.0016, Math.max(Math.abs(x - w - 0.002) - 0.0048, -0.33 - y, y - 0.01, -z), 0.001);
    }, { min: [-0.09, -0.34, 0], max: [0.09, 0.02, 0.18], cell: cell * 0.7, paint: () => rib }));
    add("cotton", mesh((x, y, z) => Math.min(block(x, y, z, 0, -0.368, 0.128, 0.029, 0.04, 0.0022, 0.002), block(x, y, z, 0, -0.327, 0.127, 0.006, 0.006, 0.003, 0.002)), { min: [-0.035, -0.415, 0.115], max: [0.035, -0.315, 0.14], cell: 0.0022, paint: (x, y) => (y > -0.345 ? rib : Math.hypot(x, y + 0.36) < 0.011 ? linear(m.suit) : y < -0.384 && y > -0.39 && Math.abs(x) < 0.018 ? [0.1, 0.1, 0.12] : white) }));
  } else if (outfit === "dress") {
    add("crepe", mesh((x, y, z) => {
      let d = both(t(x, y, z) - 0.0085 - creases(x, y, z, 0.003), low + 0.03 - y, 0.01);
      d = join(d, limb(Math.abs(x), y, z, 0.075, -0.026, -0.018, 0.146, -0.052, -0.014, 0.02, 0.038), 0.025);
      const neck = z > 0 ? y + 0.082 - Math.abs(x) ** 1.35 * 1.05 : y + 0.01;
      return both(d, Math.max(neck, 0) > 0 ? neck : neck, 0.004);
    }, { ...box, cell, paint: plain(suit) }));
    const gold: Rgb = [0.8, 0.55, 0.16];
    add("silk", mesh((x, y, z) => {
      const yy = -0.046 + x * x * 10;
      return Math.hypot(y - yy, t(x, y, z) - 0.0015) - (Math.abs(x) < 0.007 ? 0.0052 : 0.0019);
    }, { min: [-0.075, -0.06, 0], max: [0.075, 0.02, 0.1], cell: 0.0022, paint: () => gold }));
  } else if (outfit === "hanbok") {
    const pink = suit;
    const trim = linear(m.accent);
    // the short jacket, its crossed white collar, and the full skirt tied under the chest
    add("silk", mesh((x, y, z) => {
      let d = both(t(x, y, z) - 0.02 - creases(x, y, z, 0.004), -0.27 - y, 0.012);
      d = join(d, limb(Math.abs(x), y, z, 0.05, -0.02, -0.018, 0.146, -0.056, -0.014, 0.034, 0.055), 0.04);
      return carve(d, Math.max(Math.abs(x + 0.006 * (z > 0 ? 1 : 0)) - 0.052 * clamp((y + 0.16) / 0.17), -z + 0.01, -0.16 - y), 0.004);
    }, { ...box, cell, paint: plain(pink) }));
    const band = (side: number, tint: Rgb, wide: number, lift: number) => mesh((x, y, z) => {
      const w = side * 0.052 * clamp((y + 0.16) / 0.17) - 0.004;
      return both(Math.abs(t(x, y, z) - lift) - 0.004, Math.max(Math.abs(x - w - side * wide * 0.5) - wide, y - 0.03, -0.185 - y, -z), 0.003);
    }, { min: [-0.1, -0.2, 0], max: [0.1, 0.04, 0.16], cell: cell * 0.7, paint: () => tint });
    add("silk", band(-1, blend(pink, [1, 1, 1], 0.2), 0.014, 0.024));
    add("silk", band(1, blend(pink, [1, 1, 1], 0.2), 0.014, 0.028));
    add("cotton", band(1, [0.95, 0.95, 0.95], 0.0065, 0.031));
    add("cotton", band(-1, [0.95, 0.95, 0.95], 0.0065, 0.027));
    add("silk", mesh((x, y, z) => {
      let d = egg(x, y, z, 0.03, -0.185, 0.128, 0.03, 0.016, 0.012);
      d = join(d, egg(x, y, z, -0.006, -0.18, 0.13, 0.016, 0.013, 0.012), 0.008);
      d = join(d, limb(x, y, z, 0.005, -0.19, 0.128, 0.022, -0.42, 0.135, 0.013, 0.017), 0.008);
      return join(d, limb(x, y, z, 0.0, -0.19, 0.126, -0.014, -0.36, 0.136, 0.012, 0.015), 0.008);
    }, { min: [-0.04, -0.45, 0.09], max: [0.08, -0.15, 0.17], cell: cell * 0.7, paint: () => trim }));
    add("silk", mesh((x, y, z) => {
      const k = smooth(-0.2, -0.6, y);
      const fold = Math.sin(Math.atan2(x, z) * 26) * (0.002 + 0.006 * k);
      return Math.max(Math.hypot(x / (0.15 + 0.12 * k), z / (0.12 + 0.12 * k)) * 0.16 - 0.16 + fold, y + 0.2, low - y);
    }, { min: [-0.3, low, -0.27], max: [0.3, -0.18, 0.27], cell: cell * 1.3, paint: () => blend(pink, trim, 0.28) }));
  }

  if (stands) {
    // trousers or a skirt's worth of legs, and shoes
    const legs = linear(m.legs ?? (outfit === "shirt" ? "#2b303b" : m.suit));
    const foot = -1.475;
    const heel = 0.055;
    if (outfit === "dress") {
      // a straight skirt to the knee, bare legs, heels
      add("crepe", mesh((x, y, z) => {
        const k = clamp((-0.5 - y) / 0.5);
        const d = Math.max(Math.hypot(x / (0.162 - 0.02 * k), z / (0.116 - 0.012 * k)) * 0.13 - 0.13, y + 0.5, -1.0 - y);
        return join(both(t(x, y, z) - 0.0085, y + 0.44, 0.005), d - creases(x, y, z, 0.004), 0.03);
      }, { min: [-0.2, -1.02, -0.16], max: [0.2, -0.42, 0.16], cell: cell * 1.2, paint: plain(suit) }));
      add("skin", mesh((px, y, z) => {
        const x = Math.abs(px);
        let d = limb(x, y, z, 0.066, -0.94, 0.004, 0.066, -1.1, -0.006, 0.05, 0.048);
        d = join(d, limb(x, y, z, 0.066, -1.1, -0.012, 0.064, foot + heel + 0.05, -0.02, 0.047, 0.03), 0.02);
        return join(d, limb(x, y, z, 0.064, foot + heel + 0.03, -0.02, 0.066, foot + 0.022, 0.09, 0.028, 0.02), 0.02);
      }, { min: [-0.14, foot, -0.1], max: [0.14, -0.9, 0.14], cell: cell * 1.1, paint: () => tone }));
      add("silk", mesh((px, y, z) => {
        const x = Math.abs(px);
        let d = both(limb(x, y, z, 0.064, foot + heel + 0.028, -0.026, 0.066, foot + 0.02, 0.092, 0.0325, 0.0265), (z + 0.004) * (z < 0.03 ? 1 : 1) + y - (foot + heel + 0.016), 0.004);
        d = join(d, limb(x, y, z, 0.066, foot + 0.02, 0.09, 0.066, foot + 0.012, 0.112, 0.024, 0.011), 0.012);
        return both(join(d, limb(x, y, z, 0.064, foot + heel, -0.042, 0.064, foot, -0.045, 0.011, 0.005), 0.01), foot - y, 0.002);
      }, { min: [-0.12, foot - 0.005, -0.08], max: [0.12, foot + 0.12, 0.15], cell: cell * 0.8, paint: () => linear(m.accent === "#ffffff" ? "#1a1a1e" : m.accent) }));
      return out;
    }
    add("wool", mesh((px, y, z) => {
      const x = Math.abs(px);
      let d = both(t(px, y, z) - 0.008, y + (outfit === "shirt" ? 0.5 : 0.56), 0.004);
      d = join(d, limb(x, y, z, 0.078, -0.6, -0.004, 0.092, -0.99, 0.006, 0.083, 0.061), 0.03);
      d = join(d, limb(x, y, z, 0.092, -0.99, 0.006, 0.1, foot + 0.045, -0.018, 0.061, 0.052), 0.02);
      d -= creases(px, y, z, 0.004) + 0.0022 * Math.exp(-(((x - 0.09) / 0.006) ** 2)) * (z > 0 ? 1 : 0);
      return both(d, foot + 0.04 - y, 0.008);
    }, { min: [-0.2, foot + 0.02, -0.15], max: [0.2, -0.48, 0.15], cell: cell * 1.35, paint: plain(legs) }));
    add("silk", mesh((px, y, z) => both(join(egg(px < 0 ? -px : px, y, z, 0.103, foot + 0.03, 0.04, 0.041, 0.038, 0.098), egg(Math.abs(px), y, z, 0.1, foot + 0.045, -0.025, 0.037, 0.045, 0.05), 0.02), foot - y, 0.004), { min: [-0.16, foot - 0.01, -0.09], max: [0.16, foot + 0.1, 0.19], cell: cell * 1.2, paint: () => (outfit === "shirt" ? [0.05, 0.028, 0.016] : [0.012, 0.012, 0.014]) }));
    if (outfit === "shirt") add("silk", mesh((x, y, z) => Math.min(both(Math.abs(t(x, y, z) - 0.0105) - 0.004, Math.abs(y + 0.502) - 0.016, 0.003), Math.max(block(x, y, z, 0, -0.502, 0.115, 0.02, 0.018, 0.008, 0.003), -block(x, y, z, 0, -0.502, 0.115, 0.013, 0.011, 0.02, 0.002))), { min: [-0.2, -0.53, -0.14], max: [0.2, -0.47, 0.14], cell: 0.004, paint: (x, _y, z) => (z > 0.09 && Math.abs(x) < 0.023 ? [0.7, 0.68, 0.62] : [0.05, 0.028, 0.016]) }));
  }
  return out;
}

export interface Arm {
  upper: Piece[];
  fore: Piece[];
}
/** an arm hanging down (-y), its joint at 0: the upper part, and the forearm from the elbow */
export function sculptArm(m: Member, cell: number): Arm {
  const { upper: U, fore: F, man } = frameOf(m);
  const outfit = m.outfit ?? "suit";
  const tone = linear(m.skin);
  const cloth: Cloth = outfit === "suit" ? "wool" : outfit === "shirt" ? "cotton" : outfit === "dress" ? "crepe" : "silk";
  const c = linear(outfit === "shirt" ? (m.glasses && m.beard === undefined ? "#cfe0f6" : "#eef1f6") : m.suit);
  const wide = outfit === "hanbok" ? 0.016 : outfit === "suit" ? 0.004 : outfit === "dress" ? 0.003 : 0;
  const k = man ? 1 : 0.86;
  const R = [0.0555 * k + wide, 0.0445 * k + wide, 0.0425 * k + wide, 0.0345 * k + wide];
  const pad = 0.08 + wide;
  const amt = outfit === "shirt" ? 0.0045 : outfit === "suit" ? 0.0032 : 0.003;
  const paint = cloth === "wool" ? (x: number, y: number, z: number): Rgb => {
    const v = 1 + noise(x * 24, y * 24, z * 24) * 0.05 + noise(x * 420, y * 420, z * 420) * 0.12;
    return [c[0] * v, c[1] * v, c[2] * v];
  } : plain(c);
  const fold = (y: number, at: number, w: number) => Math.exp(-(((y - at) / w) ** 2));
  const up = mesh((x, y, z) => limb(x, y, z, 0, 0, 0, 0, -U, 0, R[0], R[1]) - creases(x, y, z, amt) - 0.0026 * Math.sin(y * 190 + x * 40) * fold(y, -U + 0.02, 0.05), { min: [-pad, -U - pad, -pad], max: [pad, pad, pad], cell: cell * 1.1, paint });
  const fore: Piece[] = [];
  const skinArm = (from: number) => mesh((x, y, z) => limb(x, y, z, 0, -from, 0, 0, -F, 0, 0.0375 * k, 0.0235 * k) - 0.004 * fold(y, -0.09, 0.05), { min: [-0.06, -F - 0.04, -0.06], max: [0.06, -from + 0.05, 0.06], cell, paint: () => tone });
  if (outfit === "shirt") {
    // sleeves rolled to below the elbow
    fore.push({ cloth, mesh: mesh((x, y, z) => join(both(limb(x, y, z, 0, 0, 0, 0, -0.12, 0, R[2], R[2] * 0.95) - creases(x, y, z, amt), -0.09 - y, 0.004), both(Math.abs(Math.hypot(x, z) - R[2] * 0.98) - 0.0055, Math.abs(y + 0.086) - 0.017, 0.006), 0.006), { min: [-0.08, -0.13, -0.08], max: [0.08, 0.08, 0.08], cell: cell * 0.9, paint }) }, { cloth: "skin", mesh: skinArm(0.05) });
    fore.push({ cloth: "silk", mesh: mesh((x, y, z) => join(Math.max(Math.abs(Math.hypot(x, z) - 0.0262 * k) - 0.0025, Math.abs(y + F - 0.02) - 0.009), Math.max(Math.hypot(x, y + F - 0.02) - 0.017, Math.abs(z + 0.028 * k) - 0.0045), 0.002), { min: [-0.04, -F - 0.01, -0.045], max: [0.04, -F + 0.05, 0.04], cell: 0.0025, paint: (x, y, z) => (z < -0.03 && Math.hypot(x, y + F - 0.02) < 0.0125 ? [0.02, 0.025, 0.035] : [0.03, 0.03, 0.032]) }) });
  } else {
    const end = outfit === "hanbok" ? F + 0.005 : F - 0.012;
    fore.push({ cloth, mesh: mesh((x, y, z) => {
      const bell = outfit === "hanbok" ? 0.028 * Math.sin(clamp(-y / F) * 2.7) : 0;
      let d = limb(x, y, z, 0, 0, 0, 0, -F - 0.03, 0, R[2], R[3]) - bell - creases(x, y, z, amt) - 0.0026 * Math.sin(y * 190 - x * 40) * fold(y, -0.03, 0.045);
      d = both(d, -end - y, 0.004);
      return carve(d, Math.max(Math.hypot(x, z) - 0.0285 * k - wide * 0.5, y + end - 0.03), 0.002);
    }, { min: [-pad - 0.02, -F - 0.04, -pad - 0.02], max: [pad + 0.02, pad, pad + 0.02], cell: cell * 1.1, paint }) }, { cloth: "skin", mesh: skinArm(F - 0.03) });
    if (outfit === "suit" && man) fore.push({ cloth: "cotton", mesh: mesh((x, y, z) => Math.max(Math.abs(Math.hypot(x, z) - 0.0295 * k) - 0.0024, Math.abs(y + F - 0.012) - 0.017), { min: [-0.04, -F - 0.02, -0.04], max: [0.04, -F + 0.04, 0.04], cell: 0.003, paint: () => [0.92, 0.92, 0.9] }) });
    if (!man && outfit !== "hanbok") fore.push({ cloth: "silk", mesh: mesh((x, y, z) => Math.hypot(Math.hypot(x, z) - 0.0262 * k, y + F - 0.004) - 0.0024, { min: [-0.035, -F - 0.01, -0.035], max: [0.035, -F + 0.012, 0.035], cell: 0.0018, paint: () => [0.8, 0.56, 0.18] }) });
  }
  return { upper: [{ cloth, mesh: up }], fore };
}

export type Grip = "rest" | "point" | "open" | "fist" | "flat";
const CURL: Record<Grip, [number, number, number, number, number]> = {
  // index, middle, ring, little, thumb: how bent each is
  rest: [0.34, 0.42, 0.48, 0.55, 0.35],
  point: [0.03, 1.25, 1.35, 1.4, 0.95],
  open: [0.1, 0.16, 0.2, 0.26, 0.05],
  fist: [1.45, 1.48, 1.5, 1.5, 1.1],
  flat: [0.08, 0.08, 0.1, 0.12, 0.2],
};
/** a right hand hanging from the wrist at 0: fingers down (-y), palm towards +z, thumb on the +x side */
export function sculptHand(m: Member, grip: Grip, cell: number): MeshData {
  const tone = linear(m.skin);
  const man = m.gender === "m";
  const k = man ? 1 : 0.88;
  const nail: Rgb = m.lips ? linear(m.lips) : blend(tone, [1, 0.8, 0.76], 0.35);
  type Bone = [number, number, number, number, number, number, number, number];
  const fingers: Bone[][] = [];
  const nails: [number, number, number, number, number, number][] = [];
  const xs = [0.0292, 0.0098, -0.0096, -0.0278], len = [0.071, 0.079, 0.073, 0.057], base = [-0.0855, -0.089, -0.086, -0.079];
  for (let i = 0; i < 4; i++) {
    const c = CURL[grip][i];
    let [x, y, z] = [xs[i], base[i], 0];
    const spread = (xs[i] / 0.03) * (grip === "open" ? 0.16 : 0.05);
    let a = c * 0.55;
    const bones: Bone[] = [];
    for (const [j, part] of [0.45, 0.3, 0.25].entries()) {
      const l = len[i] * part;
      const nx = x + Math.sin(spread) * l * Math.cos(a), ny = y - Math.cos(a) * l * Math.cos(spread), nz = z + Math.sin(a) * l;
      const r = (0.0088 - j * 0.0007) * (i === 3 ? 0.88 : 1);
      bones.push([x, y, z, nx, ny, nz, r, r - 0.0007]);
      if (j === 2) nails.push([nx + (x - nx) * 0.3, ny + (y - ny) * 0.3 - Math.sin(a) * 0.0068, nz + (z - nz) * 0.3 - Math.cos(a) * 0.0068, 0.0052, 0, 0]);
      [x, y, z] = [nx, ny, nz];
      a += c * (j === 0 ? 1 : 0.7);
    }
    fingers.push(bones);
  }
  const tc = CURL[grip][4];
  const tx = 0.0525 - tc * 0.012, tz = 0.012 + tc * 0.014;
  const thumb: Bone[] = [
    [0.022, -0.02, 0.003, tx - 0.008, -0.052, tz * 0.7, 0.0128, 0.0105],
    [tx - 0.008, -0.052, tz * 0.7, tx + 0.004 - tc * 0.022, -0.083 + tc * 0.008, tz + tc * 0.012, 0.0103, 0.0084],
  ];
  return mesh((X, Y, Z) => {
    const x = X / k, y = Y / k, z = Z / k;
    let d = egg(x, y, z, 0, 0, 0, 0.0262, 0.036, 0.0185);
    d = join(d, block(x, y, z, 0.001, -0.05, 0, 0.0385 - 0.006 * smooth(-0.04, -0.015, y), 0.04, 0.0128, 0.0122), 0.022);
    d = join(d, egg(x, y, z, 0.022, -0.034, 0.009, 0.0165, 0.025, 0.0125), 0.012);
    for (const b of fingers) {
      let g = 1;
      for (const s of b) g = join(g, limb(x, y, z, s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7]), 0.003);
      // knuckles
      g = join(g, ball(x, y, z, b[0][0], b[0][1], b[0][2] - 0.0025, 0.0085), 0.005);
      d = join(d, g, 0.0045);
    }
    let q = 1;
    for (const s of thumb) q = join(q, limb(x, y, z, s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7]), 0.005);
    return join(d, q, 0.011) * k;
  }, { min: [-0.06 * k, -0.18 * k, -0.05 * k], max: [0.075 * k, 0.045 * k, 0.095 * k], cell: cell * k, paint: (X, Y, Z) => {
    const x = X / k, y = Y / k, z = Z / k;
    let c: Rgb = [...tone];
    const knuckle = fingers.reduce((a, b) => a + Math.exp(-((x - b[0][0]) ** 2 + (y - b[0][1]) ** 2 + (z - b[0][2] + 0.01) ** 2) / 0.00005) + Math.exp(-((x - b[1][0]) ** 2 + (y - b[1][1]) ** 2 + (z - b[1][2]) ** 2) / 0.00006) * 0.7, 0);
    c = blend(c, [tone[0] * 0.98, tone[1] * 0.72, tone[2] * 0.68], clamp(knuckle) * 0.45);
    for (const n of nails) if (Math.hypot(x - n[0], (y - n[1]) * 0.8, z - n[2]) < n[3]) c = nail;
    return c;
  } });
}
