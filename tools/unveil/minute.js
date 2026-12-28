// The minute-long unveiling: "Electoral Abomination" becomes "elabs" in 3D, from the first second to the last chord.
// The old name has twenty letters and the new one five, so four letters turn into each, one behind the other, and close
// up into one solid letter. draw(t) makes the picture at t seconds, always the same one.
import * as THREE from "three";
import { GLYPHS } from "../intro/glyphs.js";

export const LENGTH = 60;
// where the recording turns (seconds in the film): see minute.sh
const M = { top1: 4.03, hit1: 7.92, drums: 12.55, drums2: 15.1, call: 17.8, top2: 21.75, hit2: 25.6, climb: 30.55, a: 35.2, b: 40, c: 44.2, d: 46.45, last: 49.1, off: 57.75 };
const BLUE = "#2f46ff", VIOLET = "#9a2ad4", RED = "#e10600";
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, k) => a + (b - a) * k;
const at = (t, a, b) => cl((t - a) / (b - a));
const soft = (k) => k * k * (3 - 2 * k);
const rand = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ── outlines, and which point of one becomes which point of the other ──
const N = 190;
const probe = document.createElementNS("http://www.w3.org/2000/svg", "path");
function rings(ch, size) {
  const g = GLYPHS[ch];
  return g.d.split(/Z/i).filter((s) => s.trim()).map((s) => {
    probe.setAttribute("d", s + "Z");
    const L = probe.getTotalLength();
    const p = Array.from({ length: N }, (_, i) => { const q = probe.getPointAtLength((L * i) / N); return [(q.x - g.w / 2) * size, -q.y * size]; });
    return { p, area: p.reduce((a, q, i) => { const r = p[(i + 1) % N]; return a + q[0] * r[1] - r[0] * q[1]; }, 0) / 2 };
  });
}
/** the cheapest way round both outlines together, comparing where a point sits and which way the line runs there */
function match(a, b) {
  const norm = (p) => {
    const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 || 1, h = Math.max(...ys) - y0 || 1;
    return p.map((q, i) => { const n = p[(i + 2) % N], m = p[(i + N - 2) % N], dx = n[0] - m[0], dy = n[1] - m[1], l = Math.hypot(dx, dy) || 1; return [(q[0] - x0) / w, (q[1] - y0) / h, (dx / l) * 0.32, (dy / l) * 0.32]; });
  };
  const A = norm(a), B = norm(b), cost = (i, j) => { const p = A[i % N], q = B[j % N]; return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 + (p[3] - q[3]) ** 2; };
  let best = null;
  for (let s = 0; s < N; s += 5) {
    if (cost(0, s) > 0.5) continue;
    const D = new Float64Array((N + 1) * (N + 1)).fill(1e9), W = N + 1;
    D[0] = cost(0, s);
    for (let i = 0; i <= N; i++) for (let j = Math.max(0, i - 70); j <= Math.min(N, i + 70); j++) {
      if (!i && !j) continue;
      const m = Math.min(i && j ? D[(i - 1) * W + j - 1] : 1e9, i ? D[(i - 1) * W + j] + 0.004 : 1e9, j ? D[i * W + j - 1] + 0.004 : 1e9);
      D[i * W + j] = m + cost(i, j + s);
    }
    if (!best || D[N * W + N] < best.v) best = { v: D[N * W + N], D, s };
  }
  const W = N + 1, out = [];
  let i = N, j = N;
  while (i || j) {
    out.push([a[i % N], b[(j + best.s) % N]]);
    const d = i && j ? best.D[(i - 1) * W + j - 1] : 1e9, u = i ? best.D[(i - 1) * W + j] + 0.004 : 1e9, l = j ? best.D[i * W + j - 1] + 0.004 : 1e9;
    if (d <= u && d <= l) { i--; j--; } else if (u <= l) i--; else j--;
  }
  return out.reverse();
}
/** outlines with outlines and holes with holes; one with no partner opens from, or closes to, a point of the other letter */
function pairs(a, b) {
  const big = (l) => l.reduce((m, r) => (Math.abs(r.area) > Math.abs(m.area) ? r : m));
  const out = [];
  for (const hole of [false, true]) {
    const pick = (l) => l.filter((r) => (Math.sign(r.area) !== Math.sign(big(l).area)) === hole).sort((x, y) => Math.abs(y.area) - Math.abs(x.area));
    const x = pick(a), y = pick(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      if (x[i] && y[i]) { out.push({ hole, p: match(x[i].p, y[i].p) }); continue; }
      // the same place in the other letter, by proportion
      const r = x[i] || y[i], from = big(x[i] ? a : b).p, to = big(x[i] ? b : a).p, box = (p, k) => [Math.min(...p.map((q) => q[k])), Math.max(...p.map((q) => q[k]))];
      const c = [0, 1].map((k) => { const m = r.p.reduce((s, q) => s + q[k], 0) / N, f = box(from, k), g = box(to, k); return mix(g[0], g[1], cl((m - f[0]) / (f[1] - f[0]), 0.12, 0.88)); });
      out.push({ hole, p: r.p.map((q) => { const d = [c[0] + (q[0] - c[0]) * 0.001, c[1] + (q[1] - c[1]) * 0.001]; return x[i] ? [q, d] : [d, q]; }) });
    }
  }
  return out;
}

// ── who becomes what, and when ──
const OLD_S = 0.0155, NEW_S = 0.057;
const places = (text, size) => { let x = 0; const l = [...text].map((ch) => { const w = ch === " " ? 24 : GLYPHS[ch].w, o = { ch, x: (x + w / 2) * size }; x += w; return o; }); return l.map((o) => ({ ...o, x: o.x - (x * size) / 2 })); };
const OLD = places("Electoral Abomination", OLD_S), NEW = places("elabs", NEW_S);
// each new letter: the old ones it is made of, front one first, and the seconds its part of the change takes
const GROUPS = [
  { from: [0, 2, 3, 5], t: [0, 25] },
  { from: [1, 8, 4, 6], t: [4, 32] },
  { from: [10, 7, 12, 16], t: [11, 41] },
  { from: [11, 13, 14, 15], t: [19, 48.5] },
  { from: [20, 19, 18, 17], t: [27, 56.6] },
];
const LETTERS = GROUPS.flatMap((gr, j) => gr.from.map((i, n) => {
  const [a, b] = gr.t, lag = n * (b - a) * 0.085;
  return { i, j, n, t0: a + lag, t1: b - (3 - n) * (b - a) * 0.05, x0: OLD[i].x, x1: NEW[j].x, pairs: pairs(rings(OLD[i].ch, OLD_S), rings(NEW[j].ch, NEW_S)) };
}));

/** the ring again with evenly spaced points, and smoothed by w: halfway shapes have small kinks where points bunch up */
function even(p, n, w) {
  const m = p.length, d = [0];
  for (let i = 0; i < m; i++) d.push(d[i] + p[i].distanceTo(p[(i + 1) % m]));
  let out = [], j = 0;
  for (let i = 0; i < n; i++) {
    const at = (d[m] * i) / n;
    while (j < m - 1 && d[j + 1] <= at) j++;
    out.push(p[j].clone().lerp(p[(j + 1) % m], (at - d[j]) / (d[j + 1] - d[j] || 1)));
  }
  for (let r = 0; r < 4 && w > 0; r++) out = out.map((q, i) => q.clone().lerp(out[(i + n - 1) % n].clone().add(out[(i + 1) % n]).multiplyScalar(0.5), 0.5 * w));
  return out;
}

// ── a letter's solid: two faces, a bevel to each, and the sides ──
function solid(l, k, X, half, full) {
  const face = { pos: [], nor: [] }, side = { pos: [], nor: [], col: [] };
  const outer = [], holes = [];
  for (const r of l.pairs) {
    let p = r.p.map(([a, b]) => new THREE.Vector2(mix(a[0], b[0], k), mix(a[1], b[1], k)));
    p = even(p, 260, Math.min(1, 6 * k * (1 - k)));
    if (p.length < 8) continue;
    let area = THREE.ShapeUtils.area(p);
    if (Math.abs(area) < 0.004) continue;
    if (area > 0 === r.hole) p.reverse();
    (r.hole ? holes : outer).push(p);
  }
  const hue = (x) => { const u = cl((x + 7.4) / 14.8), c = new THREE.Color(); return u < 0.5 ? c.set(BLUE).lerp(new THREE.Color(VIOLET), u * 2) : c.set(VIOLET).lerp(new THREE.Color(RED), u * 2 - 1); };
  const ring = (p) => {
    // a small ring gets a small bevel, or its two sides would cross
    const round = p.reduce((a, q, i) => a + q.distanceTo(p[(i + 1) % p.length]), 0), bevel = Math.min(full, Math.abs(THREE.ShapeUtils.area(p)) / round * 0.7);
    const m = p.length, seg = p.map((q, i) => { const n = p[(i + 1) % m], dx = n.x - q.x, dy = n.y - q.y, d = Math.hypot(dx, dy) || 1; return [dy / d, -dx / d]; });
    const nrm = p.map((_, i) => { const a = seg[(i + m - 1) % m], b = seg[i]; let x = a[0] + b[0], y = a[1] + b[1]; const d = Math.hypot(x, y) || 1; return [x / d, y / d]; });
    const inn = p.map((q, i) => new THREE.Vector2(q.x - nrm[i][0] * bevel, q.y - nrm[i][1] * bevel));
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m, s = seg[i];
      const at2 = (n) => (n[0] * s[0] + n[1] * s[1] > 0.86 ? n : s), a = at2(nrm[i]), b = at2(nrm[j]);
      const quad = (P, zp, Q, zq, nz) => {
        const L = Math.hypot(1, nz), v = [[P[i], zp, a], [Q[i], zq, a], [Q[j], zq, b], [P[i], zp, a], [Q[j], zq, b], [P[j], zp, b]];
        for (const [q, z, n] of v) { side.pos.push(q.x + X, q.y, z); side.nor.push(n[0] / L, n[1] / L, nz / L); const c = hue(q.x + X); side.col.push(c.r, c.g, c.b); }
      };
      quad(inn, half, p, half - bevel, 1);
      quad(p, half - bevel, p, -half + bevel, 0);
      quad(p, -half + bevel, inn, -half, -1);
    }
    return inn;
  };
  const O = outer.map(ring), H = holes.map(ring);
  O.forEach((o, i) => {
    const hs = i ? [] : H, all = [o, ...hs].flat();
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(o, hs)) for (const [z, order] of [[half, [a, b, c]], [-half, [c, b, a]]]) for (const v of order) { face.pos.push(all[v].x + X, all[v].y, z); face.nor.push(0, 0, Math.sign(z)); }
  });
  const geo = (o) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(o.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(o.nor, 3)); if (o.col) g.setAttribute("color", new THREE.Float32BufferAttribute(o.col, 3)); return g; };
  return [geo(face), geo(side)];
}

// ── the hall: slanted panels all round, a polished floor, and their light on the letters ──
const W = 1920, H = 816;
const canvas = document.createElement("canvas");
const gl = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
gl.setSize(W, H, false);
gl.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.background = new THREE.Color("#050010");
const cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 400);
const hall = new THREE.Group();
scene.add(hall);
const fade = (() => { const c = document.createElement("canvas"); c.width = 4; c.height = 256; const g = c.getContext("2d"), f = g.createLinearGradient(0, 0, 0, 256); f.addColorStop(0, "#fff"); f.addColorStop(0.5, "#eee"); f.addColorStop(0.84, "#000"); g.fillStyle = f; g.fillRect(0, 0, 4, 256); return new THREE.CanvasTexture(c); })();
const TINTS = [BLUE, "#4b2bd6", VIOLET, "#5b1a94", "#c1126b", RED, "#c1126b", VIOLET, "#4b2bd6"];
const panels = [];
for (let i = 0; i < 27; i++) {
  const a = (i / 27) * Math.PI * 2 + rand(i) * 0.12, w = mix(5, 17, rand(i + 40)), g = new THREE.PlaneGeometry(w, 130), p = g.attributes.position;
  for (let v = 0; v < p.count; v++) p.setX(v, p.getX(v) + p.getY(v) * 0.25);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: TINTS[i % TINTS.length], alphaMap: fade, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  m.userData = { a, r: mix(48, 62, rand(i + 80)), o: mix(0.22, 0.5, rand(i + 7)), v: mix(-1, 1, rand(i + 21)) };
  panels.push(m); hall.add(m);
}
const floor = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.MeshBasicMaterial({ color: "#050010", transparent: true, opacity: 0.8 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -0.06; floor.renderOrder = 5; scene.add(floor);
// what the metal reflects: big soft lamps in the same slant and colours, white in front
{
  const env = new THREE.Scene(); env.background = new THREE.Color("#07010f");
  const lamp = (c, power, w, h, x, y, z, tilt = -0.25) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(power), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); m.rotateZ(tilt); env.add(m); };
  lamp("#ffffff", 6, 9, 16, -3, 7, 14); lamp("#efe9ff", 3.2, 5, 18, 9, 5, 12); lamp("#ffffff", 5, 18, 7, 0, 16, 1);
  lamp(BLUE, 9, 7, 20, -15, 4, 1); lamp(RED, 9, 7, 20, 15, 4, 1); lamp(VIOLET, 8, 9, 18, 0, 5, -15); lamp("#ffffff", 5, 4, 16, -9, 6, -12); lamp("#c1126b", 6, 5, 16, 10, 5, -11);
  const pm = new THREE.PMREMGenerator(gl); scene.environment = pm.fromScene(env, 0.02).texture;
}
const faceMat = new THREE.MeshStandardMaterial({ color: "#f3efff", metalness: 0.55, roughness: 0.3 });
const sideMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.32, envMapIntensity: 0.68 });
const key = new THREE.DirectionalLight("#ffffff", 2); scene.add(key, key.target);
const word = new THREE.Group(), under = new THREE.Group(); under.scale.y = -1; under.position.y = -0.12; scene.add(word, under);
const meshes = LETTERS.map(() => [word, under].map((g) => { const m = [new THREE.Mesh(undefined, faceMat), new THREE.Mesh(undefined, sideMat)]; g.add(...m); return m; }));

/** each letter at t: its outline's change, its place, and its layer */
function letters(t) {
  const close = soft(at(t, M.last, M.off));
  LETTERS.forEach((l, i) => {
    const raw = at(t, l.t0, l.t1), k = mix(raw, soft(raw), 0.75);
    // to its layer first, then along and up in size
    const layer = soft(at(t, l.t0 - 2.5, mix(l.t0, l.t1, 0.35)));
    const half = mix(0.13, 0.3, k), bevel = mix(0.022, 0.06, k);
    const z = -l.n * mix(1.75, 0.6, close) * layer;
    const x = mix(l.x0, l.x1, k);
    const [f, s] = solid(l, k, x, half, bevel);
    for (const [a, b] of meshes[i]) { a.geometry.dispose(); b.geometry.dispose(); a.geometry = f; b.geometry = s; a.position.z = b.position.z = z; }
  });
}

// ── where the camera stands. [from, position, looks at, lens] → [position, looks at, lens]; every one cuts on the music ──
const SHOTS = [
  [0, [0, 1.0, 21.5], [0, .62, 0], 24, [0, .9, 18], [0, .62, 0], 24],                                  // the old name, whole
  [M.top1, [-9.6, .25, 3.6], [-6.4, .9, 0], 34, [-8.2, .5, 4.4], [-5.7, 1.0, 0], 34],                // low at the E
  [M.hit1, [9, 7, 13.5], [.7, .2, -.5], 34, [2.5, 8.4, 13.5], [0, .2, -.5], 34],                           // from the crane
  [M.drums, [-11.6, 1.3, 1.1], [-2, 1.2, -1.1], 32, [-10.4, 1.5, 1.9], [-2, 1.2, -1.1], 32],           // along the word
  [M.drums2, [-3.6, .12, 3.4], [-4.2, 2.3, -1.5], 50, [-1.8, .12, 3.8], [-2.6, 2.1, -1.5], 50],      // from the floor
  [M.call, [-5.5, 1.5, 7.5], [-4.2, 1.6, 0], 34, [1.5, 1.3, 7.5], [1.0, 1.0, 0], 34],                // passing along the front
  [M.top2, [5, 2.4, -13], [-1, 1.3, 0], 38, [-2, 3.2, -14], [-1.2, 1.4, 0], 38],                     // behind it
  [M.hit2, [-11, 1.6, 11], [-1.2, 1.7, -1], 32, [-4, 2.8, 15.5], [0, 1.7, -1], 32],                     // round the front
  [M.climb, [-1, 18.5, .2], [-.4, 0, -2.9], 34, [1, 16.5, .8], [.2, 0, -2.9], 34],                    // straight down
  [M.a, [-2.4, .8, 5.2], [0, 1.6, -1], 42, [1.2, 1.1, 5.6], [2.2, 1.7, -1], 42],                     // close on the a and b
  [M.b, [12.2, 2.2, 4], [2.8, 1.5, -2.6], 32, [11.2, 2.7, 6.2], [2.4, 1.5, -2.4], 32],               // from the far end
  [M.c, [4.2, .3, 6], [6, 1.5, -1], 40, [5.2, .5, 5.2], [6, 1.5, -1], 40],                           // the s, low
  [M.d, [-9, 6.5, -11], [0, 1.6, -1], 42, [-11.5, 4.6, -8], [0, 1.6, -1], 42],                       // over the back
];
function camera(t) {
  let p, l, f;
  if (t >= M.last) {
    // the last chord: one long move from the side of the stacks to straight in front, arriving as they close
    const k = soft(at(t, M.last, M.off)), a = mix(-0.95, 0, k), r = mix(14.5, 20.5, k) - 0.9 * at(t, M.off, LENGTH);
    p = [Math.sin(a) * r, mix(0.7, 2.0, k), Math.cos(a) * r - 1]; l = [mix(-.6, 0, k), mix(1.9, 1.75, k), mix(-2, 0, k)]; f = mix(34, 26, k);
  } else {
    let i = SHOTS.length - 1; while (t < SHOTS[i][0]) i--;
    const s = SHOTS[i], end = i + 1 < SHOTS.length ? SHOTS[i + 1][0] : M.last, k = at(t, s[0], end), m = (a, b) => a.map((v, j) => mix(v, b[j], k));
    p = m(s[1], s[4]); l = m(s[2], s[5]); f = mix(s[3], s[6], k);
  }
  cam.position.set(...p); cam.up.set(0, Math.abs(p[0] - l[0]) + Math.abs(p[2] - l[2]) < 5 && p[1] > 10 ? 0 : 1, p[1] > 13 ? -1 : 0); cam.lookAt(...l); cam.fov = f; cam.updateProjectionMatrix();
}
/** the light follows the piece: dark, up with each call, a step at each full chord */
function light(t) {
  const curve = [[0, 0], [1.2, .28], [M.top1, .42], [M.hit1 - .1, .5], [M.hit1, .72], [M.hit1 + .8, .95], [M.drums, .8], [M.call, .5], [M.top2, .55], [M.hit2 - .1, .66], [M.hit2 + .1, .92], [M.a, 1], [M.last - .1, 1.05], [M.last + .15, 1.35], [M.off, 1.3], [LENGTH - 1.2, 1.2], [LENGTH - .1, 0]];
  let i = 1; while (i < curve.length - 1 && t > curve[i][0]) i++;
  return mix(curve[i - 1][1], curve[i][1], soft(at(t, curve[i - 1][0], curve[i][0])));
}

const g = document.getElementById("c").getContext("2d");
const grain = (() => { const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"), d = x.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const v = 255 * rand(i * 1.618 + (i >> 8) * 7.31); d.data.set([v, v, v, 9], i * 4); } x.putImageData(d, 0, 0); return g.createPattern(c, "repeat"); })();
function draw(t) {
  letters(t);
  camera(t);
  const b = light(t);
  scene.environmentIntensity = 0.95 * b;
  // the sun of the piece: it starts behind and below, and is high in front by the last chord
  const up = at(t, 0, M.last);
  key.position.set(mix(-14, -5, up), mix(1, 12, up), mix(4, 14, up)); key.intensity = 1.5 * b;
  for (const p of panels) { const u = p.userData, a = u.a + (t / LENGTH) * 0.5 * u.v; p.position.set(Math.sin(a) * u.r, 42, Math.cos(a) * u.r); p.rotation.y = a + Math.PI; p.material.opacity = u.o * cl(b * 0.95) * 1.35; }
  gl.render(scene, cam);
  g.fillStyle = "#000"; g.fillRect(0, 0, 1920, 1080);
  g.drawImage(canvas, 0, 132);
  const v = g.createRadialGradient(960, 540, 560, 960, 540, 1200); v.addColorStop(0, "rgba(3,0,12,0)"); v.addColorStop(1, "rgba(3,0,12,.6)"); g.fillStyle = v; g.fillRect(0, 132, 1920, 816);
  g.fillStyle = grain; g.fillRect(0, 132, 1920, 816);
}
window.film = { draw, LENGTH };
document.title = "ready";
