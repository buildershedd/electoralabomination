// A small sculpting kit: a shape is a function giving the distance to its surface (negative inside), shapes are
// blended smoothly like clay, and `mesh` turns the result into triangles with smooth normals and painted colours.
// The broadcast's people are modelled with it (head.ts, body.ts), so no model files are downloaded.
export type Sdf = (x: number, y: number, z: number) => number;
export type Rgb = [number, number, number];
export interface MeshData {
  position: Float32Array;
  normal: Float32Array;
  color: Float32Array;
  index: Uint32Array;
  /** a fourth painted value (which strand of hair, how much a cloth is creased) */
  aux?: Float32Array;
  /** shapes it can bend to: how far each point moves */
  morphs?: Record<string, Float32Array>;
}

export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** a union with a soft join `k` wide */
export function join(a: number, b: number, k: number): number {
  const h = k - Math.abs(a - b);
  return h > 0 ? Math.min(a, b) - (h * h) / (4 * k) : Math.min(a, b);
}
/** a carved from b, with a soft edge */
export const carve = (base: number, tool: number, k: number) => -join(-base, tool, k);
/** where both are, with a soft edge */
export const both = (a: number, b: number, k: number) => -join(-a, -b, k);
export function ball(x: number, y: number, z: number, cx: number, cy: number, cz: number, r: number): number {
  return Math.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) - r;
}
export function egg(x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number): number {
  const px = x - cx, py = y - cy, pz = z - cz;
  const a = px / rx, b = py / ry, c = pz / rz;
  const k0 = Math.sqrt(a * a + b * b + c * c);
  if (k0 < 1e-6) return -Math.min(rx, ry, rz);
  const d = px / (rx * rx), e = py / (ry * ry), f = pz / (rz * rz);
  return (k0 * (k0 - 1)) / Math.sqrt(d * d + e * e + f * f);
}
/** a tapered limb from a (radius ra) to b (radius rb) */
export function limb(x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb = ra): number {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const px = x - ax, py = y - ay, pz = z - az;
  const h = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz));
  return Math.sqrt((px - dx * h) ** 2 + (py - dy * h) ** 2 + (pz - dz * h) ** 2) - (ra + (rb - ra) * h);
}
/** a box with rounded edges */
export function block(x: number, y: number, z: number, cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, r: number): number {
  const qx = Math.abs(x - cx) - hx + r, qy = Math.abs(y - cy) - hy + r, qz = Math.abs(z - cz) - hz + r;
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
  return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - r;
}

export interface MeshOpts {
  min: [number, number, number];
  max: [number, number, number];
  /** grid step */
  cell: number;
  paint?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => Rgb;
  aux?: (x: number, y: number, z: number) => number;
}

const BLOCK = 4;
/** Turn a shape into a mesh (surface nets). Only the blocks of space near the surface are looked at closely. */
export function mesh(f: Sdf, o: MeshOpts): MeshData {
  const { min, cell: s } = o;
  const n = [0, 1, 2].map((i) => Math.ceil((o.max[i] - min[i]) / s / BLOCK) * BLOCK + 1);
  const [nx, ny, nz] = n;
  const sy = nx, sz = nx * ny;
  const grid = new Float32Array(nx * ny * nz).fill(NaN);
  const half = (BLOCK * s) / 2;
  // (distances of stretched and blended shapes are only roughly right, so look a little further)
  const reach = half * Math.sqrt(3) * 1.45 + s;
  const blocks: number[] = [];
  for (let k = 0; k + BLOCK < nz + 1; k += BLOCK)
    for (let j = 0; j + BLOCK < ny + 1; j += BLOCK)
      for (let i = 0; i + BLOCK < nx + 1; i += BLOCK) {
        if (Math.abs(f(min[0] + i * s + half, min[1] + j * s + half, min[2] + k * s + half)) > reach) continue;
        blocks.push(i, j, k);
        for (let c = k; c <= k + BLOCK && c < nz; c++)
          for (let b = j; b <= j + BLOCK && b < ny; b++)
            for (let a = i; a <= i + BLOCK && a < nx; a++) {
              const q = a + b * sy + c * sz;
              if (Number.isNaN(grid[q])) grid[q] = f(min[0] + a * s, min[1] + b * s, min[2] + c * s);
            }
      }
  const ids = new Map<number, number>();
  const pos: number[] = [];
  const corner = new Float32Array(8);
  for (let q = 0; q < blocks.length; q += 3)
    for (let k = blocks[q + 2]; k < blocks[q + 2] + BLOCK && k < nz - 1; k++)
      for (let j = blocks[q + 1]; j < blocks[q + 1] + BLOCK && j < ny - 1; j++)
        for (let i = blocks[q]; i < blocks[q] + BLOCK && i < nx - 1; i++) {
          const g = i + j * sy + k * sz;
          let inside = 0;
          for (let c = 0; c < 8; c++) {
            corner[c] = grid[g + (c & 1) + ((c >> 1) & 1) * sy + (c >> 2) * sz];
            if (corner[c] < 0) inside++;
          }
          if (inside === 0 || inside === 8) continue;
          // the vertex sits at the middle of where the surface crosses the cell's edges
          let x = 0, y = 0, z = 0, m = 0;
          for (let c = 0; c < 8; c++)
            for (let ax = 1; ax < 8; ax <<= 1) {
              const e = c | ax;
              if (e === c || corner[c] < 0 === corner[e] < 0) continue;
              const u = corner[c] / (corner[c] - corner[e]);
              x += (c & 1) + (ax === 1 ? u : 0);
              y += ((c >> 1) & 1) + (ax === 2 ? u : 0);
              z += (c >> 2) + (ax === 4 ? u : 0);
              m++;
            }
          ids.set(g, pos.length / 3);
          pos.push(min[0] + (i + x / m) * s, min[1] + (j + y / m) * s, min[2] + (k + z / m) * s);
        }
  const index: number[] = [];
  const quad = (a: number | undefined, b: number | undefined, c: number | undefined, d: number | undefined, flip: boolean) => {
    if (a === undefined || b === undefined || c === undefined || d === undefined) return;
    if (flip) index.push(a, c, b, b, c, d);
    else index.push(a, b, c, b, d, c);
  };
  for (const g of ids.keys()) {
    const here = grid[g] < 0;
    if (here !== grid[g + 1] < 0) quad(ids.get(g - sy - sz), ids.get(g - sz), ids.get(g - sy), ids.get(g), !here);
    if (here !== grid[g + sy] < 0) quad(ids.get(g - 1 - sz), ids.get(g - sz), ids.get(g - 1), ids.get(g), here);
    if (here !== grid[g + sz] < 0) quad(ids.get(g - 1 - sy), ids.get(g - sy), ids.get(g - 1), ids.get(g), !here);
  }
  const count = pos.length / 3;
  const position = Float32Array.from(pos);
  const normal = new Float32Array(count * 3);
  const color = new Float32Array(count * 3).fill(1);
  const h = s * 0.5;
  for (let v = 0; v < count; v++) {
    let x = position[v * 3], y = position[v * 3 + 1], z = position[v * 3 + 2];
    const a = f(x + h, y - h, z - h), b = f(x - h, y - h, z + h), c = f(x - h, y + h, z - h), d = f(x + h, y + h, z + h);
    let ex = a - b - c + d, ey = -a - b + c + d, ez = -a + b - c + d;
    const len = Math.hypot(ex, ey, ez) || 1;
    ex /= len;
    ey /= len;
    ez /= len;
    // settle onto the surface itself
    const off = clamp((a + b + c + d) / 4, -s * 0.5, s * 0.5);
    x -= ex * off;
    y -= ey * off;
    z -= ez * off;
    position.set([x, y, z], v * 3);
    normal.set([ex, ey, ez], v * 3);
    if (o.paint) color.set(o.paint(x, y, z, ex, ey, ez), v * 3);
  }
  const out: MeshData = { position, normal, color, index: Uint32Array.from(index) };
  if (o.aux) {
    out.aux = new Float32Array(count);
    for (let v = 0; v < count; v++) out.aux[v] = o.aux(position[v * 3], position[v * 3 + 1], position[v * 3 + 2]);
  }
  return out;
}

/** a colour as linear light, the way the renderer mixes it */
export function linear(hex: string): Rgb {
  const v = parseInt(hex.replace("#", ""), 16);
  const f = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return [f(((v >> 16) & 255) / 255), f(((v >> 8) & 255) / 255), f((v & 255) / 255)];
}
export const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** smooth random bumps, the same every time */
export function noise(x: number, y: number, z: number): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const u = x - X, v = y - Y, w = z - Z;
  const r = (a: number, b: number, c: number) => {
    let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2147483647 - 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const e = (t: number) => t * t * (3 - 2 * t);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const [a, b, c] = [e(u), e(v), e(w)];
  return l(l(l(r(X, Y, Z), r(X + 1, Y, Z), a), l(r(X, Y + 1, Z), r(X + 1, Y + 1, Z), a), b), l(l(r(X, Y, Z + 1), r(X + 1, Y, Z + 1), a), l(r(X, Y + 1, Z + 1), r(X + 1, Y + 1, Z + 1), a), b), c) * 2 - 1;
}
