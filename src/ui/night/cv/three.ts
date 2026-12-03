// A little 3D for a 2D canvas, matching CSS 3D: x right, y down, z toward the viewer, a perspective
// of d pixels from the middle of the picture. Planes are drawn as textures cut into thin strips, each
// strip mapped with an affine transform, which looks like true perspective.

export type M = Float64Array; // 4×4, column-major (like CSS matrix3d)
export type V3 = [number, number, number];

export const I = (): M => {
  const m = new Float64Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
};
export function mul(a: M, b: M): M {
  const o = new Float64Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  return o;
}
/** compose transforms written in CSS order: chain(A, B, C) = A·B·C (C applies first) */
export const chain = (...ms: M[]) => ms.reduce((a, b) => mul(a, b), I());
export function T(x: number, y: number, z = 0): M {
  const m = I();
  m[12] = x;
  m[13] = y;
  m[14] = z;
  return m;
}
export function S(x: number, y = x, z = 1): M {
  const m = I();
  m[0] = x;
  m[5] = y;
  m[10] = z;
  return m;
}
const rad = (d: number) => (d * Math.PI) / 180;
export function RX(deg: number): M {
  const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
  const m = I();
  m[5] = c;
  m[6] = s;
  m[9] = -s;
  m[10] = c;
  return m;
}
export function RY(deg: number): M {
  const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
  const m = I();
  m[0] = c;
  m[2] = -s;
  m[8] = s;
  m[10] = c;
  return m;
}
export function RZ(deg: number): M {
  const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
  const m = I();
  m[0] = c;
  m[1] = s;
  m[4] = -s;
  m[5] = c;
  return m;
}
export function apply(m: M, x: number, y: number, z = 0): V3 {
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}

/** the viewer: perspective distance and the picture's middle */
export interface View {
  d: number;
  cx: number;
  cy: number;
}
/** project a point; null when it's at or behind the viewer */
export function project(v: View, p: V3): [number, number] | null {
  const w = v.d - p[2];
  if (w < 30) return null;
  const k = v.d / w;
  return [v.cx + p[0] * k, v.cy + p[1] * k];
}

/** an element of size w×h placed like a CSS box: its middle at the origin of matrix m */
export function corners(m: M, w: number, h: number): V3[] {
  return [apply(m, -w / 2, -h / 2), apply(m, w / 2, -h / 2), apply(m, -w / 2, h / 2), apply(m, w / 2, h / 2)];
}

/** draw the source triangle (s0,s1,s2) onto the screen triangle (d0,d1,d2), slightly enlarged so seams close */
function tri(g: CanvasRenderingContext2D, src: CanvasImageSource, s0: number[], s1: number[], s2: number[], d0: number[], d1: number[], d2: number[]) {
  const cx = (d0[0] + d1[0] + d2[0]) / 3, cy = (d0[1] + d1[1] + d2[1]) / 3;
  const grow = (p: number[]) => {
    const dx = p[0] - cx, dy = p[1] - cy;
    const l = Math.hypot(dx, dy) || 1;
    return [p[0] + (dx / l) * 0.7, p[1] + (dy / l) * 0.7];
  };
  const a = grow(d0), b = grow(d1), c = grow(d2);
  // the affine map taking the source triangle to the screen triangle
  const den = s0[0] * (s1[1] - s2[1]) + s1[0] * (s2[1] - s0[1]) + s2[0] * (s0[1] - s1[1]);
  if (Math.abs(den) < 1e-9) return;
  const m11 = (d0[0] * (s1[1] - s2[1]) + d1[0] * (s2[1] - s0[1]) + d2[0] * (s0[1] - s1[1])) / den;
  const m12 = (d0[1] * (s1[1] - s2[1]) + d1[1] * (s2[1] - s0[1]) + d2[1] * (s0[1] - s1[1])) / den;
  const m21 = (d0[0] * (s2[0] - s1[0]) + d1[0] * (s0[0] - s2[0]) + d2[0] * (s1[0] - s0[0])) / den;
  const m22 = (d0[1] * (s2[0] - s1[0]) + d1[1] * (s0[0] - s2[0]) + d2[1] * (s1[0] - s0[0])) / den;
  const dx = (d0[0] * (s1[0] * s2[1] - s2[0] * s1[1]) + d1[0] * (s2[0] * s0[1] - s0[0] * s2[1]) + d2[0] * (s0[0] * s1[1] - s1[0] * s0[1])) / den;
  const dy = (d0[1] * (s1[0] * s2[1] - s2[0] * s1[1]) + d1[1] * (s2[0] * s0[1] - s0[0] * s2[1]) + d2[1] * (s0[0] * s1[1] - s1[0] * s0[1])) / den;
  g.save();
  g.beginPath();
  g.moveTo(a[0], a[1]);
  g.lineTo(b[0], b[1]);
  g.lineTo(c[0], c[1]);
  g.closePath();
  g.clip();
  g.transform(m11, m12, m21, m22, dx, dy);
  // only the part of the source this triangle needs (plus a pixel)
  const x0 = Math.max(0, Math.floor(Math.min(s0[0], s1[0], s2[0]) - 1)), y0 = Math.max(0, Math.floor(Math.min(s0[1], s1[1], s2[1]) - 1));
  const sw = (src as HTMLCanvasElement).width, sh = (src as HTMLCanvasElement).height;
  const x1 = Math.min(sw, Math.ceil(Math.max(s0[0], s1[0], s2[0]) + 1)), y1 = Math.min(sh, Math.ceil(Math.max(s0[1], s1[1], s2[1]) + 1));
  if (x1 > x0 && y1 > y0) g.drawImage(src, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
  g.restore();
}

/**
 * Draw `src` (sw×sh pixels) onto the plane of a w×h box under matrix m: cut into strips across the
 * direction the depth changes most, each strip drawn as two triangles (so the seams always meet).
 * A plane facing the viewer is drawn in one piece. `alpha` multiplies the current alpha.
 */
export function plane(g: CanvasRenderingContext2D, v: View, m: M, w: number, h: number, src: CanvasImageSource, sw: number, sh: number, n = 12, alpha = 1) {
  const c = corners(m, w, h);
  const dzRows = Math.abs(c[0][2] - c[2][2]) + Math.abs(c[1][2] - c[3][2]);
  const dzCols = Math.abs(c[0][2] - c[1][2]) + Math.abs(c[2][2] - c[3][2]);
  const rows = dzRows >= dzCols;
  const depth = Math.max(dzRows, dzCols) / 2;
  const prevA = g.globalAlpha;
  g.globalAlpha = prevA * alpha;
  // facing the viewer (little depth across it): one affine piece is exact enough
  const zMid = (c[0][2] + c[3][2]) / 2;
  if (depth < (v.d - zMid) * 0.004) {
    g.save();
    if (faceOn(g, v, m, w, h)) g.drawImage(src, 0, 0, sw, sh, 0, 0, w, h);
    g.restore();
    g.globalAlpha = prevA;
    return;
  }
  const steps = Math.max(3, Math.min(n, Math.ceil((depth / Math.max(1, v.d - zMid)) * 60)));
  const at = (u: number, t: number) => project(v, apply(m, (u - 0.5) * w, (t - 0.5) * h));
  for (let i = 0; i < steps; i++) {
    const a0 = i / steps, a1 = (i + 1) / steps;
    // strip corners in unit coordinates: (u,t) pairs
    const q = rows ? [[0, a0], [1, a0], [1, a1], [0, a1]] : [[a0, 0], [a1, 0], [a1, 1], [a0, 1]];
    const d = q.map(([u, t]) => at(u, t));
    if (d.some((p) => !p)) continue;
    const s = q.map(([u, t]) => [u * sw, t * sh]);
    tri(g, src, s[0], s[1], s[2], d[0]!, d[1]!, d[2]!);
    tri(g, src, s[0], s[2], s[3], d[0]!, d[2]!, d[3]!);
  }
  g.globalAlpha = prevA;
}

/**
 * Set the canvas transform so that drawing in a box's own pixel coordinates (0..w, 0..h) lands on
 * its projected plane (affine: good for planes that face the viewer). Returns false if off screen.
 */
export function faceOn(g: CanvasRenderingContext2D, v: View, m: M, w: number, h: number): boolean {
  const c = corners(m, w, h);
  const q0 = project(v, c[0]), q1 = project(v, c[1]), q2 = project(v, c[2]);
  if (!q0 || !q1 || !q2) return false;
  g.transform((q1[0] - q0[0]) / w, (q1[1] - q0[1]) / w, (q2[0] - q0[0]) / h, (q2[1] - q0[1]) / h, q0[0], q0[1]);
  return true;
}

/** the projected outline of a box (for filling shapes like light beams) */
export function quad(v: View, m: M, w: number, h: number): [number, number][] | null {
  const c = corners(m, w, h).map((p) => project(v, p));
  if (c.some((p) => !p)) return null;
  return [c[0]!, c[1]!, c[3]!, c[2]!];
}

/** CSS cubic-bezier easing */
export function bezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sy = (t: number) => ((ay * t + by) * t + cy) * t;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const e = sx(t) - x;
      const d = (3 * ax * t + 2 * bx) * t + cx;
      if (Math.abs(e) < 1e-5 || !d) break;
      t -= e / d;
    }
    return sy(Math.max(0, Math.min(1, t)));
  };
}
export const easeInOut = bezier(0.42, 0, 0.58, 1);
export const easeOut = bezier(0, 0, 0.58, 1);
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
