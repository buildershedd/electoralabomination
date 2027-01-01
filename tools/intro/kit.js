import * as THREE from "three";
THREE.ColorManagement.enabled = false;
export { THREE };
export const W = 1080, H = 1350, G = "#170033", BLUE = "#2f46ff", VIO = "#9a2ad4", RED = "#e10600";
// ---- tools
export const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, pr = (t, a, d) => cl((t - a) / d);
export const outX = (k) => (k >= 1 ? 1 : 1 - 2 ** (-10 * k)), io = (k) => (k < .5 ? 16 * k ** 5 : 1 - (-2 * k + 2) ** 5 / 2), io3 = (k) => (k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2), out3 = (k) => 1 - (1 - k) ** 3, in3 = (k) => k ** 3;
export const spr = (t, w = 15, z = 9) => (t <= 0 ? 0 : 1 - Math.exp(-z * t) * Math.cos(w * t));
export const rnd = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
export const col = (c) => new THREE.Color(c), mixC = (a, b, k) => col(a).lerp(col(b), k), hex = (c) => "#" + c.getHexString();
export const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
export const load = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(u)); i.src = u; });
export const fmt = (n) => Math.round(n).toLocaleString("en-US");
export const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setSize(W, H); renderer.localClippingEnabled = true; renderer.autoClear = false;
document.body.append(renderer.domElement);
export const tex = (c) => { if (c.isTexture) return c; if (c._t) return c._t; const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.premultiplyAlpha = true; c._t = t; return t; };
export const mat = (o = {}) => new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true, ...o });
export const Q = new THREE.PlaneGeometry(1, 1);
export const img = (c, w, h, order = 0, o = {}) => { const m = new THREE.Mesh(Q, mat({ map: tex(c), ...o })); m.scale.set(w, h, 1); m.renderOrder = order; m.userData = { w, h }; return m; };
export const flat = (c, w, h, order = 0) => { const m = new THREE.Mesh(Q, mat({ color: col(c) })); m.scale.set(w, h, 1); m.renderOrder = order; m.userData = { w, h }; return m; };
export const fade = (m, a) => { m.visible = a > .002; if (m.material) m.material.opacity = a; return m; };
export const group = (...m) => { const g = new THREE.Group(); if (m.length) g.add(...m); return g; };
// ---- letters
const mctx = canvas(8, 8).getContext("2d");
export const width = (s, size, f) => ((mctx.font = `100px "${f}"`), (mctx.measureText(s).width * size) / 100);
export const fit = (s, w, max, f) => Math.min(max, (100 * w) / width(s, 100, f));
const glyphs = new Map();
function glyph(ch, size, color, f, deco) { const k = `${ch}|${size.toFixed(1)}|${color}|${f}|${deco ?? ""}`; let g = glyphs.get(k); if (g) return g;
  const w = width(ch, size, f), pad = size * .16, c = canvas(w + pad * 2, size * 1.45), x = c.getContext("2d"); x.font = `${size}px "${f}"`; x.textBaseline = "alphabetic"; x.lineJoin = "round";
  if (deco === "outline") { x.strokeStyle = color; x.lineWidth = Math.max(2, size * .025); x.strokeText(ch, pad, size * 1.12); } else { if (deco?.startsWith("edge:")) { x.strokeStyle = deco.slice(5); x.lineWidth = size * .14; x.strokeText(ch, pad, size * 1.12); } x.fillStyle = color; x.fillText(ch, pad, size * 1.12); }
  g = { c, w, tw: c.width, th: c.height }; glyphs.set(k, g); return g; }
/** a line of text, each letter its own piece; align -1 left, 0 centre, 1 right of its origin */
export function line(str, size, color, order, { f = "Oswald", align = 0, deco, slant = 0 } = {}) {
  const g = group(), full = width(str, size, f); g.userData = { full, size, L: [], n: 0 };
  [...str].forEach((ch, i) => { if (ch === " ") return; const x0 = width(str.slice(0, i), size, f), q = glyph(ch, size, color, f, deco), m = img(q.c, q.tw, q.th, order);
    m.userData.x = x0 + q.w / 2 - full * (.5 + align / 2); m.userData.i = g.userData.L.length; g.userData.L.push(m); g.add(m); });
  g.userData.n = g.userData.L.length; return g; }
export function arrive(g, t, mode = "drop", gap = .025, dur = 1) {
  const { L, size: s, n } = g.userData;
  for (const m of L) { const i = m.userData.i, u = (t - (mode === "split" ? Math.abs(i - (n - 1) / 2) : mode === "scatter" ? rnd(i * 7 + n) * n : i) * gap) / dur, k = spr(u); let o = cl(u / .05), x = m.userData.x, y = 0, r = 0, sx = 1, sy = 1, ry = 0;
    if (mode === "drop") { y = (1 - k) * s * 1.4; r = (1 - k) * (i % 2 ? .5 : -.5); }
    else if (mode === "rise") { y = -(1 - k) * s * 1.15; sy = mix(.25, 1, cl(k, 0, 1.12)); }
    else if (mode === "slam") { const q = outX(u / .24); sx = sy = mix(3, 1, q); y = (1 - q) * 90; }
    else if (mode === "split") x += (1 - outX(u / .34)) * (i < n / 2 ? -1 : 1) * 900;
    else if (mode === "turn") { ry = (1 - k) * 2.6; r = (1 - k) * -.6; }
    else if (mode === "scatter") { x += (1 - outX(u / .5)) * (rnd(i + 3) - .5) * 900; y = (1 - outX(u / .5)) * (rnd(i + 9) - .5) * 900; r = (1 - outX(u / .5)) * (rnd(i) - .5) * 4; }
    else if (mode === "type") { o = u > 0 ? 1 : 0; }
    else if (mode === "slide") { x -= (1 - outX(u / .4)) * 300; }
    else if (mode === "flip") { sy = Math.max(.01, Math.sin(cl(u / .2) * Math.PI / 2)); o = u > 0 ? 1 : 0; }
    else o = 1;
    m.position.set(x, y, 0); m.rotation.set(0, ry, r); m.scale.set(m.userData.w * sx, m.userData.h * sy, 1); fade(m, o * (g.userData.a ?? 1)); } }
/** letters leave: up and out, or as they came */
export function leave(g, u, mode = "up") { if (u <= 0) return; const { L, size: s, n } = g.userData; for (const m of L) { const k = in3(cl(u * 1.6 - (m.userData.i / n) * .6)); if (mode === "up") m.position.y += k * s * 2.2; else if (mode === "down") m.position.y -= k * s * 2.2; else m.position.x -= k * 1300; m.material.opacity *= 1 - cl((k - .6) / .4); m.visible = m.material.opacity > .01; } }
/** several lines, each as wide as the frame allows */
export function title(lines, { f = "Oswald", color = "#fff", accent, w = 980, max = 230, order = 800, lead = .98, mode = "drop", gap = .022, deco, caps = true, same = false } = {}) {
  const g = group(), ls = lines.map((s) => (caps ? s.toUpperCase() : s)); const sizes = ls.map((s) => fit(s, w, max, f)); const sm = Math.min(...sizes); let y = 0; g.userData.lines = [];
  ls.forEach((s, i) => { const z = same ? sm : sizes[i], hot = accent && i === ls.length - 1, l = line(s, z, hot ? accent : color, order, { f, deco }); y -= z * lead * (i ? .5 : .42); l.position.y = y; y -= z * lead * .5; l.userData.t0 = i * .16; g.add(l); g.userData.lines.push(l); });
  g.userData.h = -y; g.userData.show = (t, out = 0) => g.userData.lines.forEach((l) => { arrive(l, t - l.userData.t0, mode, gap); leave(l, out); }); return g; }
/** a number that can change every frame */
export function number(size, color, order, { f = "Oswald", digits = 3, align = 0 } = {}) {
  const g = group(), cw = width("0", size, f) * 1.02, cc = width(",", size, f), sets = Array.from({ length: digits + Math.floor((digits - 1) / 3) }, () => { const o = {}; for (const ch of "0123456789,") { const q = glyph(ch, size, color, f); const m = img(q.c, q.tw, q.th, order); m.visible = false; o[ch] = m; g.add(m); } return o; });
  g.userData.set = (v, a = 1, sq = 1) => { const s = typeof v === "string" ? v : fmt(v), ws = [...s].map((c) => (c === "," ? cc : cw)), tot = ws.reduce((p, q) => p + q, 0); let x = -tot * (.5 + align / 2); sets.forEach((o, i) => { for (const k in o) o[k].visible = false; const ch = s[i]; if (ch && o[ch]) { const m = o[ch]; m.position.set(x + ws[i] / 2, 0, 0); m.scale.set(m.userData.w, m.userData.h * sq, 1); fade(m, a); x += ws[i]; } }); g.userData.w = tot; }; return g; }
/** a box with words in it */
export function tag(str, { size = 50, f = "Oswald", fg = G, bg = "#fff", pad = 24, h = 1.5, order = 600, skew = 0, w: fw } = {}) {
  const tw = Math.max(fw ?? 0, width(str, size, f) + pad * 2), th = size * h, S = 1.5, sk = skew * th, c = canvas((tw + Math.abs(sk)) * S, th * S), x = c.getContext("2d"); x.scale(S, S);
  if (bg) { x.fillStyle = bg; x.beginPath(); x.moveTo(Math.max(0, sk), 0); x.lineTo(tw + Math.max(0, sk), 0); x.lineTo(tw + Math.max(0, -sk), th); x.lineTo(Math.max(0, -sk), th); x.fill(); }
  x.fillStyle = fg; x.font = `${size}px "${f}"`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(str, (tw + Math.abs(sk)) / 2, th * .53); return img(c, tw + Math.abs(sk), th, order); }
export const words = (str, o = {}) => tag(str, { bg: null, fg: "#fff", pad: 6, ...o });
// ---- data
export const META = await fetch("out/meta.json").then((r) => r.json());
const bin = async (n, k, T) => new T(await fetch(`out/${n}.${k}`).then((r) => r.arrayBuffer()));
const GEO = {};
export async function geo(n) { return (GEO[n] ??= (async () => { const [p, id, ix] = await Promise.all([bin(n, "pos", Float32Array), bin(n, "id", Float32Array), bin(n, "idx", Uint32Array)]); const g = new THREE.BufferGeometry(); const q = new Float32Array((p.length / 2) * 3); for (let i = 0; i < p.length / 2; i++) { q[i * 3] = p[i * 2]; q[i * 3 + 1] = -p[i * 2 + 1]; } g.setAttribute("position", new THREE.BufferAttribute(q, 3)); g.setAttribute("aid", new THREE.BufferAttribute(id, 1)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return { g, ...META.geo[n] }; })()); }
await Promise.all(Object.keys(META.geo).map(geo));
/** shapes that can each have their own colour, size, and place */
export async function shapes(n, order) {
  const G0 = await geo(n), N = G0.n, TW = 128, TH = Math.ceil(N / TW), mk = () => { const t = new THREE.DataTexture(new Float32Array(TW * TH * 4), TW, TH, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }, tc = mk(), tp = mk(), te = mk();
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const P = G0.g.attributes.position.array; for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); }
  for (let i = 0; i < N; i++) { te.image.data[i * 4] = G0.cen[i]?.[0] ?? 0; te.image.data[i * 4 + 1] = -(G0.cen[i]?.[1] ?? 0); tp.image.data[i * 4] = 1; tc.image.data[i * 4 + 3] = 1; }
  const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { tc: { value: tc }, tp: { value: tp }, te: { value: te }, op: { value: 1 } },
    vertexShader: `attribute float aid; uniform highp sampler2D tc,tp,te; varying vec4 vc; void main(){ int i=int(aid+.5); ivec2 q=ivec2(i%${TW},i/${TW}); vec4 p=texelFetch(tp,q,0); vec2 c=texelFetch(te,q,0).xy; vc=texelFetch(tc,q,0); vec2 d=position.xy-c; float a=p.w; d=mat2(cos(a),sin(a),-sin(a),cos(a))*d*p.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(c+d+p.yz,0.,1.); }`,
    fragmentShader: `varying vec4 vc; uniform float op; void main(){ float a=vc.a*op; if(a<.004) discard; gl_FragColor=vec4(vc.rgb*a,a); }` });
  const mesh = new THREE.Mesh(G0.g, m); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.position.set(-(x0 + x1) / 2, -(y0 + y1) / 2, 0); const g = group(mesh);
  g.userData = { N, cen: G0.cen.map(([x, y, a]) => [x - (x0 + x1) / 2, -y - (y0 + y1) / 2, a]), w: x1 - x0, h: y1 - y0, st: G0.st, op: (v) => { m.uniforms.op.value = v; mesh.visible = v > .003; },
    set(i, c, a = 1, s = 1, dx = 0, dy = 0, r = 0) { const k = i * 4, d = tc.image.data, e = tp.image.data; d[k] = c.r; d[k + 1] = c.g; d[k + 2] = c.b; d[k + 3] = a; e[k] = s; e[k + 1] = dx; e[k + 2] = dy; e[k + 3] = r; }, done() { tc.needsUpdate = tp.needsUpdate = true; } };
  return g; }
/** state borders, in the same place as shapes("g435") */
export function borders(order, color, a = .5) { const v = []; for (const l of META.stateLines) for (let i = 0; i + 3 < l.length; i += 2) v.push(l[i], -l[i + 1], 0, l[i + 2], -l[i + 3], 0); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: col(color), transparent: true, opacity: a, depthTest: false })); m.renderOrder = order; m.frustumCulled = false; return m; }
// ---- seats
const SHAPE = { dot: () => new THREE.CircleGeometry(1, 24), square: () => new THREE.PlaneGeometry(1.8, 1.8), star: () => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? .5 : 1.2; s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ShapeGeometry(s); } };
export function seats(n, order, shape = "dot") { const m = new THREE.InstancedMesh(SHAPE[shape](), mat({ color: col("#fff") }), n); m.frustumCulled = false; m.renderOrder = order; const D = new THREE.Object3D(), c0 = col("#fff"); for (let i = 0; i < n; i++) { D.scale.setScalar(0); D.updateMatrix(); m.setMatrixAt(i, D.matrix); m.setColorAt(i, c0); }
  m.userData = { n, put(i, x, y, r, c, a = 0) { D.position.set(x, y, 0); D.rotation.z = a; D.scale.set(r, r, 1); D.updateMatrix(); m.setMatrixAt(i, D.matrix); m.setColorAt(i, c); }, done() { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }; return m; }
/** places in a half circle, left to right */
export function hemi(n, rows, r0, r1, cy = 0) { const R = Array.from({ length: rows }, (_, i) => mix(r0, r1, rows > 1 ? i / (rows - 1) : 1)), S = R.reduce((a, b) => a + b, 0), cnt = R.map((r) => Math.round((n * r) / S)); let d = n - cnt.reduce((a, b) => a + b, 0); for (let i = rows - 1; d; i = (i - 1 + rows) % rows) { cnt[i] += Math.sign(d); d -= Math.sign(d); }
  const o = []; R.forEach((r, j) => { for (let i = 0; i < cnt[j]; i++) { const a = Math.PI * (1 - (cnt[j] > 1 ? i / (cnt[j] - 1) : .5)); o.push([Math.cos(a) * r, Math.sin(a) * r + cy, a, j]); } }); o.sort((p, q) => q[2] - p[2] || p[3] - q[3]); o.r = ((r1 - r0) / Math.max(1, rows - 1)) * .42; return o; }
// ---- drawing a moment: in-between pictures averaged
const acc = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType }), rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }), oc = new THREE.OrthographicCamera(-.5, .5, .5, -.5, -1, 1);
const s1 = new THREE.Scene(), m1 = new THREE.MeshBasicMaterial({ map: rt.texture, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, depthTest: false }), s2 = new THREE.Scene(); s1.add(new THREE.Mesh(Q, m1)); s2.add(new THREE.Mesh(Q, new THREE.MeshBasicMaterial({ map: acc.texture, depthTest: false })));
export const camera = () => { const c = new THREE.PerspectiveCamera((2 * Math.atan(H / 2 / 1700) * 180) / Math.PI, W / H, 10, 20000); c.position.z = 1700; return c; };
export const target = (w = W, h = H, s = 4) => new THREE.WebGLRenderTarget(w, h, { samples: s });
export function film(render, samples = () => 6, fps = +(new URLSearchParams(location.search).get('fps') || 60)) { return (t, n) => { n ??= Math.max(4, Math.ceil(samples(t) * (fps > 60 ? .6 : 1))); m1.opacity = 1 / n; renderer.setRenderTarget(acc); renderer.setClearColor(0, 1); renderer.clear(); for (let i = 0; i < n; i++) { render(Math.max(0, t + ((i + .5) / n - .5) * (.55 / fps)), rt); renderer.setRenderTarget(acc); renderer.render(s1, oc); } renderer.setRenderTarget(null); renderer.render(s2, oc); }; }
