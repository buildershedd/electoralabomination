// Heads: the face, eyelids, brows, beard, glasses and hair of every host, sculpted from their entry in cast.ts.
// Metres, with the middle of the head at 0: y up, z towards the viewer. The face looks along +z.
import type { Cut, Member } from "../cast.ts";
import { ball, blend, both, carve, clamp, egg, join, limb, linear, mesh, noise, smooth, type MeshData, type Rgb, type Sdf } from "./sculpt.ts";

export const EYE: [number, number, number] = [0.0318, 0.003, 0.0665];
export const EYE_R = 0.0134;
/** the height of the line between the lips */
const MY = -0.0655;
/** how much higher its corners are */
const LIFT = 0.0042;

export interface HeadParts {
  skin: MeshData;
  lids: MeshData;
  brows: MeshData;
  teeth: MeshData;
  hair: MeshData | null;
  /** the hair tie, the hairpin, a cap's button: whatever isn't hair */
  trim?: MeshData | null;
}

const shapeOf = (m: Member) => ({ w: 1, jaw: 1, chin: 0, nose: 1, lip: 1, eye: 1, brow: 1, ...m.shape });
export const cutOf = (m: Member): Cut => m.cut ?? (["bob", "fade", "straight", "updo", "cap", "messy"] as Cut[])[m.style] ?? "side";

/** the skull without a face: hair sits on this */
function skull(m: Member): Sdf {
  const w = 0.5 + shapeOf(m).w * 0.5;
  return (x, y, z) => join(egg(x, y, z, 0, 0.036, -0.014, 0.0765 * w, 0.0855, 0.0985), egg(x, y, z, 0, 0.0, 0.018, 0.0665 * w, 0.078, 0.071), 0.03);
}

export function face(m: Member): Sdf {
  const s = shapeOf(m);
  const man = m.gender === "m";
  const w = 0.5 + s.w * 0.5;
  const jaw = 0.55 + s.jaw * 0.45;
  const nose = 0.5 + s.nose * 0.5;
  const lip = 0.45 + s.lip * 0.55;
  const old = m.years ?? 0;
  const chin = -0.1 - s.chin * 0.0008 - (man ? 0.004 : 0);
  const cr = man ? 0.0205 : 0.0165;
  const base = skull(m);
  return (px, y, z) => {
    const x = Math.abs(px);
    let d = base(x, y, z);
    // the jaw, its corners, the chin
    d = join(d, egg(x, y, z, 0, -0.058, 0.03, 0.0545 * w * jaw, 0.044, 0.055), 0.03);
    d = join(d, ball(x, y, z, 0.041 * w * jaw, -0.052, 0.012, man ? 0.0165 : 0.0125), 0.034);
    d = join(d, limb(x, y, z, 0, chin + cr * 0.55, 0.066, man ? 0.0165 * jaw : 0.0065, chin + cr * 0.6, 0.062, cr, cr * 0.9), 0.042);
    // cheekbones and cheeks
    d = join(d, limb(x, y, z, 0.036 * w, -0.021, 0.0605, 0.058 * w, -0.012, 0.03, 0.0155, 0.0155), 0.026);
    d = join(d, ball(x, y, z, 0.034 * w, -0.045, 0.056, man ? 0.013 : 0.0155), 0.03);
    // the brow ridge, heavier on men, and the hollow of the eyes
    d = join(d, limb(x, y, z, 0.01, 0.0225, 0.0785, 0.046 * w, 0.024, 0.0585, man ? 0.0125 : 0.0095, man ? 0.0115 : 0.0095), 0.018);
    d = carve(d, egg(x, y, z, EYE[0] + 0.0005, EYE[1] + 0.0005, 0.0905, 0.0215 * s.eye, 0.0135 * s.eye, 0.0182), 0.012);
    d = carve(d, ball(x, y, z, EYE[0], EYE[1], EYE[2], EYE_R + 0.0004), 0.002);
    // the muzzle the lips sit on
    d = join(d, egg(x, y, z, 0, -0.063, 0.062, 0.031, 0.024, 0.0295), 0.018);
    // the nose: bridge, tip, wings
    const tip = 0.1085 + (nose - 1) * 0.012;
    d = join(d, limb(x, y, z, 0, 0.016, 0.0795, 0, -0.027, tip - 0.0055, 0.0062 * nose, 0.0082 * nose), 0.012);
    d = join(d, ball(x, y, z, 0, -0.0315, tip - 0.003, 0.0103 * nose), 0.007);
    d = join(d, egg(x, y, z, 0.0118 * nose, -0.0355, tip - 0.0145, 0.0072 * nose, 0.0065, 0.0095), 0.006);
    d = carve(d, egg(x, y, z, 0.0062 * nose, -0.0428, tip - 0.0095, 0.0034 * nose, 0.0032, 0.0046), 0.003);
    // philtrum
    d = carve(d, limb(x, y, z, 0, -0.045, 0.0975, 0, -0.054, 0.0985, 0.0022, 0.0022), 0.006);
    // lips, open a little: `talk` closes them
    const lx = clamp(x / 0.0255);
    // (the corners sit higher than the middle: a face at rest that isn't glum)
    const my = MY + LIFT * lx * lx;
    const dip = 0.0014 * Math.exp(-((x / 0.0035) ** 2));
    const ly = my + 0.0075 - 0.0022 * lx * lx - dip;
    const lz = 0.0885 - 0.0135 * lx * lx;
    const up = Math.hypot(y - ly, (z - lz) * 0.9, Math.max(0, x - 0.0255)) - (0.0046 * lip * (1 - 0.62 * lx * lx) + 0.0004);
    const low = Math.hypot(y - (my - 0.0078 + 0.0072 * lx * lx), (z - lz + 0.0012) * 0.9, Math.max(0, x - 0.0235)) - (0.0058 * lip * (1 - 0.66 * lx * lx) + 0.0004);
    d = join(d, up, 0.0035);
    d = join(d, low, 0.0035);
    d = carve(d, egg(x, y - LIFT * lx * lx, z, 0, MY, 0.0855, 0.0232, 0.0042, 0.024), 0.0018);
    // the crease under the lower lip
    d = carve(d, limb(x, y, z, 0, -0.0845, 0.0945, 0.012, -0.0835, 0.0885, 0.003, 0.003), 0.012);
    // ears: a cup with a rim and a lobe
    const ex = x - 0.0745 * w - (z < 0 ? -z * 0.35 : 0) * 0.6, ey = y + 0.004, ez = z + 0.012;
    if (ex > -0.03) {
      const c = Math.cos(0.18), q = Math.sin(0.18);
      const ry = ey * c - ez * q, rz = ey * q + ez * c;
      let e = egg(ex, ry, rz, 0, 0, 0, 0.0065, 0.0305, 0.0175);
      e = carve(e, egg(ex, ry, rz, 0.0065, 0.004, 0.002, 0.0055, 0.0195, 0.0098), 0.004);
      e = join(e, ball(ex, ry, rz, 0.001, -0.0015, 0.0115, 0.004), 0.005);
      d = join(d, e, 0.006);
    }
    // a lived-in face: the fold from the nose to the mouth
    if (old) d = carve(d, limb(x, y, z, 0.0185, -0.037, 0.0925, 0.0325, -0.058, 0.081, 0.0004 * old, 0.0001), 0.016);
    return d;
  };
}

/** how far the lips and jaw move from sculpted-open to shut, and further open when speaking */
function mouthMove(x: number, y: number, z: number): { shut: number; drop: number } {
  const ax = Math.abs(x);
  y -= LIFT * clamp(ax / 0.0255) ** 2 * smooth(0.02, 0.012, Math.abs(y - MY));
  const front = smooth(0.005, 0.05, z);
  const corner = 1 - smooth(0.009, 0.0245, ax) * Math.exp(-(((y - MY) / 0.0115) ** 2));
  if (y < MY) return { shut: 0.0052 * front * corner * (1 - smooth(0, 0.05, MY - y) * 0.55), drop: -0.0095 * front * corner };
  const near = Math.exp(-(((y - MY) / 0.0125) ** 2));
  return { shut: -0.0034 * front * corner * near, drop: 0.0012 * front * corner * near };
}

export function skin(m: Member, cell: number): MeshData {
  const tone = linear(m.skin);
  const dark = tone[0] + tone[1] + tone[2] < 0.75;
  const flush: Rgb = dark ? [tone[0] * 1.12, tone[1] * 0.78, tone[2] * 0.72] : [tone[0] * 1.02, tone[1] * 0.72, tone[2] * 0.68];
  const lipc: Rgb = m.lips ? linear(m.lips) : dark ? [tone[0] * 0.92, tone[1] * 0.62, tone[2] * 0.6] : [tone[0] * 0.86, tone[1] * 0.5, tone[2] * 0.5];
  const beard = linear(m.hair);
  const s = shapeOf(m);
  const lip = 0.45 + s.lip * 0.55;
  const f = face(m);
  const out = mesh(f, {
    min: [-0.098, -0.128, -0.12],
    max: [0.098, 0.13, 0.124],
    cell,
    paint: (px, y, z, _nx, _ny, nz) => {
      const x = Math.abs(px);
      let c: Rgb = [...tone];
      const mottled = 1 + noise(px * 70, y * 70, z * 70) * 0.035;
      c = [c[0] * mottled, c[1] * mottled, c[2] * mottled];
      // cheeks, nose tip, ears and chin hold more blood
      const rosy = 0.34 * Math.exp(-((x - 0.04) ** 2 + (y + 0.027) ** 2) / 0.00042) * smooth(0.02, 0.06, z) + 0.3 * Math.exp(-(x * x + (y + 0.032) ** 2) / 0.00012) * smooth(0.09, 0.105, z) + 0.28 * smooth(0.074, 0.084, x) * smooth(0.02, -0.02, z);
      c = blend(c, flush, rosy);
      // the shade round the eyes
      const ex = (x - EYE[0]) / 0.021, ey = (y - EYE[1] - 0.002) / 0.0125;
      c = blend(c, [flush[0] * 0.72, flush[1] * 0.66, flush[2] * 0.7], 0.42 * Math.exp(-(ex * ex + ey * ey) * 1.1) * smooth(0.03, 0.06, z));
      if (m.years) c = blend(c, [tone[0] * 0.72, tone[1] * 0.6, tone[2] * 0.58], 0.2 * m.years * Math.exp(-((y + 0.0165) ** 2) / 0.00002 - ((x - 0.031) ** 2) / 0.0002) * smooth(0.04, 0.06, z));
      // lips
      const lx = clamp(x / 0.0258);
      const top = MY + LIFT * lx * lx + 0.0125 * lip - 0.0076 * lx * lx - 0.0022 * Math.exp(-((x / 0.0035) ** 2));
      const bot = MY + LIFT * lx * lx - 0.0142 * lip + 0.0146 * lx * lx;
      const on = smooth(-0.0007, 0.0009, top - y) * smooth(-0.0007, 0.0009, y - bot) * smooth(0.0275, 0.0245, x) * smooth(0.066, 0.072, z);
      c = blend(c, lipc, on * (m.lips ? 0.94 : 0.72));
      // inside the mouth
      const deep = z < 0.0905 - 0.0135 * lx * lx - 0.004 && Math.abs(y - MY - LIFT * lx * lx) < 0.007 && x < 0.026 && z > 0.055 && nz < 0.9;
      if (deep) c = [0.045, 0.012, 0.012];
      // nostrils
      c = blend(c, [0.06, 0.02, 0.015], Math.exp(-(((x - 0.0065) / 0.0032) ** 2 + ((y + 0.0425) / 0.0022) ** 2)) * smooth(0.09, 0.096, z) * 0.9);
      if (m.beard) {
        // the beard's edge: down the sideburns, along the cheek, round the mouth
        const a = Math.atan2(x, z);
        const line = a < 0.45 ? -0.047 : a < 1.1 ? -0.047 + (a - 0.45) * 0.045 : -0.018 + (a - 1.1) * 0.12;
        const chinGap = smooth(0.012, 0.006, Math.hypot(x * 0.55, (y + 0.082) * 1.5));
        const cover = smooth(0.004, -0.006, y - line + noise(px * 260, y * 260, z * 260) * 0.0035) * (1 - on) * smooth(1.62, 1.45, a) * (1 - chinGap * 0.45) * smooth(-0.125, -0.108, y);
        const grain = 0.72 + 0.28 * noise(px * 900, y * 900, z * 900);
        c = blend(c, [beard[0] * 1.1 + 0.004, beard[1] * 1.1 + 0.003, beard[2] * 1.1 + 0.003], clamp(cover * grain * (0.4 + m.beard * 0.75)));
      } else if (m.gender === "m") c = blend(c, [tone[0] * 0.72, tone[1] * 0.72, tone[2] * 0.78], 0.16 * smooth(-0.042, -0.062, y) * (1 - on));
      return c;
    },
  });
  const n = out.position.length / 3;
  const talk = new Float32Array(n * 3), smile = new Float32Array(n * 3), round = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = out.position[i * 3], y = out.position[i * 3 + 1], z = out.position[i * 3 + 2];
    const mv = mouthMove(x, y, z);
    out.position[i * 3 + 1] = y + mv.shut;
    talk[i * 3 + 1] = mv.drop - mv.shut * 0.8;
    const ax = Math.abs(x), sg = Math.sign(x);
    const at = Math.exp(-((ax - 0.0265) ** 2 / 0.00011 + (y - MY) ** 2 / 0.00016)) * smooth(0.03, 0.06, z);
    const cheek = Math.exp(-((ax - 0.038) ** 2 / 0.0002 + (y + 0.034) ** 2 / 0.0002)) * smooth(0.03, 0.05, z);
    smile[i * 3] = sg * 0.0042 * at;
    smile[i * 3 + 1] = 0.0048 * at + 0.0022 * cheek;
    smile[i * 3 + 2] = -0.0025 * at + 0.0026 * cheek;
    const lips = Math.exp(-((y - MY) ** 2) / 0.00018) * smooth(0.034, 0.012, ax) * smooth(0.06, 0.08, z);
    round[i * 3] = -x * 0.3 * lips;
    round[i * 3 + 2] = 0.0045 * lips;
  }
  out.morphs = { talk, smile, round };
  return out;
}

/** a strip of surface from a grid of points */
function sheet(nu: number, nv: number, at: (u: number, v: number) => [number, number, number], paint: (u: number, v: number) => Rgb, flip = false): MeshData {
  const count = (nu + 1) * (nv + 1);
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), color = new Float32Array(count * 3);
  const index: number[] = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const q = i + j * (nu + 1);
      const u = i / nu, v = j / nv;
      position.set(at(u, v), q * 3);
      color.set(paint(u, v), q * 3);
      if (i < nu && j < nv) {
        const a = q, b = q + 1, c = q + nu + 1, d = c + 1;
        if (flip) index.push(a, c, b, b, c, d);
        else index.push(a, b, c, b, d, c);
      }
    }
  for (let q = 0; q < index.length; q += 3) {
    const [a, b, c] = [index[q] * 3, index[q + 1] * 3, index[q + 2] * 3];
    const ux = position[b] - position[a], uy = position[b + 1] - position[a + 1], uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a], vy = position[c + 1] - position[a + 1], vz = position[c + 2] - position[a + 2];
    for (const k of [a, b, c]) {
      normal[k] += uy * vz - uz * vy;
      normal[k + 1] += uz * vx - ux * vz;
      normal[k + 2] += ux * vy - uy * vx;
    }
  }
  for (let q = 0; q < count; q++) {
    const l = Math.hypot(normal[q * 3], normal[q * 3 + 1], normal[q * 3 + 2]) || 1;
    normal[q * 3] /= l;
    normal[q * 3 + 1] /= l;
    normal[q * 3 + 2] /= l;
  }
  return { position, normal, color, index: Uint32Array.from(index) };
}

/** several meshes as one */
export function merge(parts: MeshData[]): MeshData {
  const count = parts.reduce((a, p) => a + p.position.length, 0);
  const out: MeshData = { position: new Float32Array(count), normal: new Float32Array(count), color: new Float32Array(count), index: new Uint32Array(parts.reduce((a, p) => a + p.index.length, 0)) };
  const names = new Set(parts.flatMap((p) => Object.keys(p.morphs ?? {})));
  if (names.size) out.morphs = Object.fromEntries([...names].map((k) => [k, new Float32Array(count)]));
  if (parts.some((p) => p.aux)) out.aux = new Float32Array(count / 3);
  let v = 0, i = 0;
  for (const p of parts) {
    out.position.set(p.position, v);
    out.normal.set(p.normal, v);
    out.color.set(p.color, v);
    if (p.aux) out.aux!.set(p.aux, v / 3);
    for (const k of names) if (p.morphs?.[k]) out.morphs![k].set(p.morphs[k], v);
    for (let q = 0; q < p.index.length; q++) out.index[i + q] = p.index[q] + v / 3;
    v += p.position.length;
    i += p.index.length;
  }
  return out;
}

/** The eyelids, cut to an almond on the ball of the eye, with lashes; `blink` shuts them and `wide` opens them. */
export function lids(m: Member): MeshData {
  const tone = linear(m.skin);
  const man = m.gender === "m";
  const big = shapeOf(m).eye * (man ? 0.96 : 1.04);
  const shade: Rgb = m.lips && !man ? blend(tone, linear("#6b4038"), 0.4) : [tone[0] * 0.84, tone[1] * 0.72, tone[2] * 0.7];
  const lash: Rgb = [0.012, 0.008, 0.007];
  const monolid = /3a2216|2f1b12/.test(m.eyes ?? "") && m.gender === "f";
  const parts: MeshData[] = [];
  const HALF = 1.02;
  const edge = (u: number, side: 1 | -1, open: number) => {
    // u: 0 at the nose, 1 at the temple
    const w = u * 2 - 1;
    const arch = Math.max(0, 1 - Math.abs(w) ** 2.3) * (side > 0 ? 1 - 0.12 * w : 1 + 0.18 * w);
    const tilt = 0.045 * w;
    return tilt + (side > 0 ? 0.43 * (monolid ? 0.84 : 1) * open : -0.31) * arch * big;
  };
  for (const eye of [1, -1])
    for (const side of [1, -1] as const) {
      const R = EYE_R + (side > 0 ? 0.0011 : 0.0008);
      const point = (open: number) => (u: number, v: number): [number, number, number] => {
        const lon = (u * 2 - 1) * HALF;
        const from = edge(u, side, open);
        const to = side > 0 ? 1.12 : -1.02;
        // the first bit of the upper lid is the lashes, standing off the eye
        const l = side > 0 ? 0.12 : 0.06;
        const k = v < l ? 0 : (v - l) / (1 - l);
        const lat = from + (to - from) * k;
        const out = v < l ? (1 - v / l) * (side > 0 ? (man ? 0.0008 : 0.0022) * (0.55 + 0.6 * u) : 0.0004) : 0;
        const r = R + out - 0.0002 * k;
        const lift = v < l && side > 0 ? out * 0.35 : 0;
        return [eye * (EYE[0] + Math.sin(lon) * Math.cos(lat) * r), EYE[1] + Math.sin(lat) * r + lift, EYE[2] + Math.cos(lon) * Math.cos(lat) * r];
      };
      const paint = (_u: number, v: number): Rgb => {
        const l = side > 0 ? 0.12 : 0.06;
        if (v <= l) return side > 0 ? lash : [tone[0] * 0.8, tone[1] * 0.55, tone[2] * 0.52];
        return blend(shade, tone, smooth(l, side > 0 ? 0.9 : 0.5, v));
      };
      const flip = (side > 0) !== (eye > 0) ? true : false;
      const s = sheet(22, 9, point(1), paint, flip);
      const shut = sheet(22, 9, point(-0.7), paint, flip);
      const wide = sheet(22, 9, point(1.42), paint, flip);
      s.morphs = { blink: shut.position.map((v, i) => v - s.position[i]) as Float32Array, wide: wide.position.map((v, i) => v - s.position[i]) as Float32Array };
      parts.push(s);
    }
  return merge(parts);
}

export function brows(m: Member, f: Sdf): MeshData {
  const man = m.gender === "m";
  const thick = shapeOf(m).brow * (man ? 1 : 0.72);
  const c = linear(m.hair);
  const grey = m.years === 2;
  const col: Rgb = grey ? blend(c, [0.25, 0.24, 0.23], 0.5) : [c[0] * 0.62, c[1] * 0.58, c[2] * 0.56];
  const parts: MeshData[] = [];
  for (const side of [1, -1]) {
    const at = (u: number, v: number): [number, number, number] => {
      const x = 0.0125 + u * 0.036;
      const mid = EYE[1] + (man ? 0.0175 : 0.0205) + (man ? 0.0045 : 0.0068) * Math.sin(Math.min(1, u * 1.18) * Math.PI * 0.72) - u * u * 0.0062;
      const half = 0.0036 * thick * (0.62 + 0.55 * Math.sin(Math.min(1, u * 1.6 + 0.35) * 1.5)) * (1 - 0.72 * smooth(0.45, 1, u));
      const y = mid + (v * 2 - 1) * half;
      // drop it onto the brow ridge
      let z = 0.11;
      for (let i = 0; i < 24; i++) {
        const d = f(x, y, z);
        if (d < 0.0002) break;
        z -= Math.max(0.0002, d * 0.8);
      }
      const puff = 0.0014 * thick * Math.sin(v * Math.PI) * (1 - u * 0.55);
      return [side * x, y, z + 0.0002 + puff];
    };
    const s = sheet(26, 6, at, (u, v) => blend(col, [col[0] * 1.5, col[1] * 1.45, col[2] * 1.4], 0.5 + 0.5 * noise(u * 34, v * 2, side)), side < 0);
    parts.push(s);
  }
  return merge(parts);
}

function teeth(): MeshData {
  const row = (y0: number, h: number, z: number, w: number, tint: number, flip: boolean) =>
    sheet(20, 3, (u, v) => {
      const a = (u * 2 - 1) * 1.05;
      return [Math.sin(a) * w, y0 + v * h, z - (1 - Math.cos(a)) * 0.024 - (v > 0.8 ? 0.0004 : 0)];
    }, (u) => {
      const gap = 1 - 0.3 * smooth(0.36, 0.5, Math.abs(((u * 10 + 0.5) % 1) - 0.5));
      return [0.72 * gap * tint, 0.68 * gap * tint, 0.6 * gap * tint];
    }, flip);
  return merge([row(MY - 0.0015, 0.0085, 0.0845, 0.0215, 1, false)]);
}

// ── hair ─────────────────────────────────────────────────────────────────────
/** the lowest hair at each angle round the head (0 the forehead, π the nape), for hair cut above the ears */
function hairline(a: number, front: number, burn: number, nape: number): number {
  const pts: [number, number][] = [[0, front], [0.42, front - 0.002], [0.72, front - 0.012], [0.95, front - 0.032], [1.12, burn + 0.004], [1.3, burn], [1.42, 0.024], [1.72, 0.034], [2.0, 0.008], [2.35, nape + 0.014], [3.15, nape]];
  for (let i = 1; i < pts.length; i++)
    if (a <= pts[i][0]) {
      const [a0, y0] = pts[i - 1], [a1, y1] = pts[i];
      return y0 + (y1 - y0) * smooth(0, 1, (a - a0) / (a1 - a0));
    }
  return nape;
}

function hair(m: Member, cell: number): { hair: MeshData | null; trim: MeshData | null } {
  const cut = cutOf(m);
  const sk = skull(m);
  const col = linear(m.hair);
  const man = m.gender === "m";
  const deep: Rgb = [col[0] * 0.5, col[1] * 0.47, col[2] * 0.46];
  const glow: Rgb = [Math.min(1, col[0] * 1.28 + 0.006), Math.min(1, col[1] * 1.22 + 0.004), Math.min(1, col[2] * 1.1 + 0.002)];
  const paintBy = (strand: (x: number, y: number, z: number) => number) => (x: number, y: number, z: number): Rgb => {
    const s = strand(x, y, z);
    const v = 0.5 + 0.32 * noise(s * 1.6, y * 9, 3) + 0.3 * noise(s * 5.5, y * 16, 7);
    return v < 0.5 ? blend(deep, col, v * 2) : blend(col, glow, (v - 0.5) * 2);
  };
  const ang = (x: number, z: number) => Math.atan2(Math.abs(x), z);
  const part = man ? 0.03 : 0.022;
  let f: Sdf;
  let strand = (x: number, _y: number, z: number) => Math.atan2(x, z + 0.012) * 14;
  let lo: [number, number, number] = [-0.12, -0.12, -0.15], hi: [number, number, number] = [0.12, 0.17, 0.13];
  let trim: MeshData | null = null;
  const lock = (s: number, y: number, amt: number) => amt * (Math.sin(s * 2.1 + y * 14) * 0.6 + Math.sin(s * 4.7 - y * 22) * 0.4);
  const cap = (x: number, y: number, z: number, t: number, edge: number, k = 0.012) => both(sk(x, y, z) - t, (edge - y) * 0.72, k);
  if (cut === "fade") {
    f = (x, y, z) => {
      const a = ang(x, z);
      const t = 0.0028 + 0.0095 * smooth(0.035, 0.09, y) + noise(x * 210, y * 210, z * 210) * 0.0011;
      return cap(x, y, z, t, hairline(a, 0.0835, -0.004, -0.03) + 0.002, 0.006);
    };
    strand = (x, y, z) => noise(x * 240, y * 240, z * 240) * 12;
  } else if (cut === "bald") {
    f = (x, y, z) => {
      const a = ang(x, z);
      const top = 0.03 + 0.022 * smooth(1.15, 1.9, a) - 0.006 * smooth(2.2, 3.1, a);
      const ring = both(cap(x, y, z, 0.0045 + lock(a * 14, y, 0.0007), hairline(a, 0.2, -0.006, -0.052), 0.008), (y - top) * 0.55, 0.022);
      return both(ring, (1.12 - a) * 0.05, 0.008);
    };
  } else if (cut === "side" || cut === "swept" || cut === "messy") {
    const messy = cut === "messy";
    const sweep = cut === "swept";
    strand = (x, y, z) => (sweep ? Math.atan2(y - 0.02, Math.abs(x) + 0.004) * 17 : ((z - 0.02) * 0.9 + (x + part) * 0.35 - y * 0.35) * 210) + (messy ? noise(x * 28, y * 28, z * 28) * 7 : 0);
    f = (x, y, z) => {
      const a = ang(x, z);
      const top = smooth(0.045, 0.1, y);
      const s = strand(x, y, z);
      let t = 0.0052 + top * (sweep ? 0.017 : messy ? 0.02 : 0.0155);
      // more volume at the front, swept up and across from the parting
      t += smooth(0.035, 0.085, z) * smooth(0.06, 0.09, y) * (sweep ? 0.012 : messy ? 0.008 : 0.011 * smooth(-0.06, 0.02, x + part));
      if (!sweep && !messy) t -= 0.0085 * Math.exp(-(((x + part) / 0.0035) ** 2)) * top;
      t += lock(s * 0.5, y * 0.4, messy ? 0.0034 : 0.0013) * (0.35 + top);
      if (messy) t += noise(x * 46, y * 46, z * 46) * 0.0065 * (0.3 + top);
      const front = (sweep ? 0.081 : messy ? 0.066 : 0.077) + (messy ? noise(x * 95, 0, 0) * 0.009 : 0);
      return cap(x, y, z, t, hairline(a, front, -0.008, -0.05), messy ? 0.01 : 0.012);
    };
  } else if (cut === "pixie") {
    strand = (x, y, z) => ((x + part) * 0.75 + z * 0.35 - y * 0.55) * 200;
    f = (x, y, z) => {
      const a = ang(x, z);
      const top = smooth(0.03, 0.09, y);
      const s = strand(x, y, z);
      const t = 0.0075 + top * 0.013 + lock(s * 0.5, y * 0.3, 0.0024) * (0.4 + top);
      // a fringe brushed to one side
      const front = 0.056 + (x + part) * 0.24 + noise(x * 80, 0, 0) * 0.005;
      return cap(x, y, z, t, front + (hairline(a, 0.05, -0.022, -0.07) - front) * smooth(0.6, 1.05, a), 0.01);
    };
  } else if (cut === "cap") {
    f = (x, y, z) => cap(x, y, z, 0.007 + lock(ang(x, z) * 14, y, 0.0014), hairline(ang(x, z), 0.07, -0.018, -0.066), 0.01);
  } else {
    // long and set hair: a mass that falls from a parting, open at the face
    const len = cut === "bob" ? -0.1 : cut === "updo" ? -0.03 : cut === "blowout" ? -0.172 : -0.185;
    const vol = cut === "blowout" ? 1.55 : cut === "bob" ? 1.1 : 0.92;
    lo = [-0.15, len - 0.03, -0.17];
    hi = [0.15, 0.19, 0.14];
    strand = (x, y, z) => {
      const side = x + part > 0 ? 1 : -1;
      const over = Math.atan2(Math.abs(x + part) + 0.004, Math.max(0.002, y + 0.03 > 0 ? y * 0.6 : 0.002));
      return Math.atan2(z + 0.02, Math.abs(x) + 0.02) * 16 * side + over * 0.8;
    };
    f = (x, y, z) => {
      const a = ang(x, z);
      const s = strand(x, y, z);
      const top = smooth(0.02, 0.1, y);
      if (cut === "updo") {
        // brushed back off the forehead and pinned in a roll behind
        const st = Math.atan2(y - 0.01, Math.abs(x) + 0.004) * 15;
        let d = cap(x, y, z, 0.0085 + top * 0.022 + lock(st * 0.5, y * 0.2, 0.0012), hairline(a, 0.0775, -0.002, -0.05) - 0.002, 0.014);
        d = join(d, egg(x, y, z, 0, 0.012, -0.108, 0.05, 0.043, 0.036) + lock(y * 160, 0, 0.0012), 0.016);
        return d;
      }
      let t = (0.0095 + top * 0.0125) * vol;
      t -= 0.0055 * Math.exp(-(((x + part) / 0.003) ** 2)) * smooth(0.06, 0.1, y);
      t += lock(s * 0.42, y * 0.35, 0.0016);
      const helmet = sk(x, y, z) - t;
      // the fall: from the temples down past the jaw, a curtain round the back and sides
      const down = clamp((0.03 - y) / (0.03 - len));
      const curl = cut === "bob" ? 0.0075 * Math.sin(down * 2.9) - 0.012 * smooth(0.72, 1, down) : 0.008 * down;
      const wave = cut === "blowout" ? Math.sin(y * 48 + s * 0.12) * 0.0065 * smooth(0.02, -0.06, y) + 0.012 * Math.sin(down * 2.6) : 0;
      const wide = 0.0815 + (vol - 1) * 0.016 + curl + wave;
      const depth = 0.089 + (vol - 1) * 0.02 + wave * 0.6 + curl * 0.5;
      const back = -0.014 - 0.016 * smooth(-0.05, -0.2, y);
      const q = Math.hypot(x / wide, (z - back) / depth);
      const shell = Math.abs(q - 1) * Math.min(wide, depth) - (0.0125 * vol * (1 - 0.45 * smooth(0.55, 1, down)) + lock(s * 0.42, y * 0.35, 0.0017));
      const tip = len + 0.0035 * Math.sin(s * 0.9) + (cut === "bob" ? -z * 0.16 : 0);
      const fall = both(shell, Math.max(y - 0.03, tip - y), 0.016);
      const d = join(both(helmet, (-0.02 - y) * 0.8, 0.03), fall, 0.05);
      // the opening for the face: two curtains parting from a point at the hairline
      const up = clamp((y + 0.01) / 0.099);
      const off = -part * 0.85 * smooth(0.0, 0.085, y);
      const w = y > 0.089 ? 0.089 - y : (cut === "blowout" ? 0.0635 : 0.0625) * (1 - up ** 2.1) ** 0.72 - 0.005 * smooth(-0.03, -0.1, y);
      return carve(d, Math.max(Math.abs(x - off) - w, 0.014 - z), 0.014);
    };
    const base = strand;
    if (cut === "updo") strand = (x, y) => Math.atan2(y - 0.01, Math.abs(x) + 0.004) * 15;
    else strand = base;
  }
  const hm = mesh(f, { min: lo, max: hi, cell, paint: paintBy(strand), aux: strand });
  if (cut === "cap") {
    // a baseball cap on backwards
    const c = linear(m.accent);
    trim = mesh(
      (x, y, z) => {
        let d = both(sk(x, y, z) - 0.0145, (0.052 + 0.1 * Math.max(0, -z) * -0.25 - y) * 0.9, 0.006);
        const brim = Math.max(Math.abs(y - 0.036 + (z + 0.11) * -0.22 + x * x * 2.2) - 0.0028, Math.hypot(x / 0.074, (z + 0.075) / 0.105) * 0.075 - 0.075);
        d = join(d, both(brim, z + 0.06, 0.004), 0.006);
        return join(d, ball(x, y, z, 0, 0.1375, -0.014, 0.006), 0.003);
      },
      { min: [-0.12, 0, -0.2], max: [0.12, 0.16, 0.12], cell, paint: (x, _y, z) => (Math.abs(Math.sin(Math.atan2(x, z + 0.014) * 3)) < 0.035 ? [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6] : c) },
    );
  }
  if (cut === "updo") trim = mesh((x, y, z) => join(limb(x, y, z, -0.078, 0.03, -0.112, 0.078, 0.018, -0.112, 0.0035), ball(x, y, z, 0.082, 0.018, -0.112, 0.008), 0.004), { min: [-0.1, -0.01, -0.135], max: [0.1, 0.06, -0.09], cell, paint: () => [0.75, 0.5, 0.12] });
  return { hair: hm, trim };
}

/** a whole head; `cell` is how fine the sculpting is (about 0.0022 on a computer) */
export function sculptHead(m: Member, cell: number): HeadParts {
  const f = face(m);
  const h = hair(m, cell * 1.15);
  return { skin: skin(m, cell), lids: lids(m), brows: brows(m, f), teeth: teeth(), hair: h.hair, trim: h.trim };
}
