// "Electoral Abomination" becomes "elabs": ten seconds, only the name. draw(t) makes the picture at t seconds, always
// the same one. Every letter of the old name changes shape into one of the new name's five and travels to its place.
import { GLYPHS } from "../intro/glyphs.js";

export const LENGTH = 10;
/** when the change starts and when it has landed: set these by the music */
const GO = 2.7, LAND = 7.5;
/** the one hit, where the new name slams into place */
const HIT = LAND + 0.35;
const BLUE = "#2f46ff", VIOLET = "#9a2ad4", RED = "#e10600";
const g = document.getElementById("c").getContext("2d");
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, k) => a + (b - a) * k;
const at = (t, a, b) => cl((t - a) / (b - a));
const io = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const outExpo = (k) => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * k));
const rand = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ── letters as rings of points, so one can turn into another ──
const N = 160;
const probe = document.createElementNS("http://www.w3.org/2000/svg", "path");
function rings(d) {
  return d.split(/Z/i).filter((s) => s.trim()).map((s) => {
    probe.setAttribute("d", s + "Z");
    const L = probe.getTotalLength();
    let p = Array.from({ length: N }, (_, i) => { const q = probe.getPointAtLength((L * i) / N); return [q.x, q.y]; });
    // every ring starts at its top left, so points pair up without the letter twisting
    let from = 0;
    p.forEach((q, i) => { if (q[0] + q[1] < p[from][0] + p[from][1]) from = i; });
    p = p.slice(from).concat(p.slice(0, from));
    const area = p.reduce((a, q, i) => { const r = p[(i + 1) % N]; return a + q[0] * r[1] - r[0] * q[1]; }, 0) / 2;
    const c = p.reduce((a, q) => [a[0] + q[0] / N, a[1] + q[1] / N], [0, 0]);
    return { p, area, c };
  });
}
function word(text, size) {
  let x = 0;
  const out = [...text].map((ch) => {
    const gl = GLYPHS[ch], l = ch === " " ? null : { x, d: gl.d };
    x += ch === " " ? 24 : gl.w;
    return l;
  });
  const left = 960 - (x * size) / 2;
  return out.map((l) => l && rings(l.d).map((r) => ({ p: r.p.map(([a, b]) => [left + (l.x + a) * size, b * size]), area: r.area, c: [left + (l.x + r.c[0]) * size, r.c[1] * size] })));
}
const OLD = word("Electoral Abomination", 1.5), NEW = word("elabs", 5.7);
// which new letter each old one turns into: e←E, l←lectoral, a←A, b←bom, s←ination
const INTO = [0, 1, 1, 1, 1, 1, 1, 2, 2, null, 2, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4];
const BASE_OLD = 588, BASE_NEW = 690;
// the letter that becomes each new one; the others of its group are taken into it on the way
const LEAD = [0, 1, 10, 11, 20];

/** outlines pair with outlines and holes with holes, biggest first; one with no partner closes up to a point */
function pair(a, b) {
  const out = [];
  const sign = (l) => Math.sign(l.reduce((m, r) => (Math.abs(r.area) > Math.abs(m.area) ? r : m)).area);
  for (const hole of [false, true]) {
    const pick = (l) => l.filter((r) => (Math.sign(r.area) !== sign(l)) === hole).sort((x, y) => Math.abs(y.area) - Math.abs(x.area));
    const x = pick(a), y = pick(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const dot = (r) => ({ p: Array(N).fill(r.c) });
      out.push([x[i] || dot(y[i]), y[i] || dot(x[i])]);
    }
  }
  return out;
}
const LETTERS = OLD.map((l, i) => l && { i, lead: LEAD.includes(i), to: NEW[INTO[i]], pairs: pair(l, NEW[INTO[i]]) }).filter(Boolean)
  // drawn back to front: the ones that are taken in first, so each leading letter stays in front
  .sort((a, b) => a.lead - b.lead);

// ── the camera: what point of the picture is in the middle, and how close ──
// the whole old name, then in close: the camera travels along the word as it changes, and pulls out on the new one
const drift = (k) => mix(k, k * k * (3 - 2 * k), 0.6);
const out3 = (k) => 1 - Math.pow(1 - k, 3);
const SHOTS = [
  // time, x, y, zoom, tilt in degrees, how it gets there
  [0, 960, 548, 0.93, 0],
  [GO - 0.35, 960, 550, 1.06, 0, drift],
  [GO + 0.7, 450, 565, 2.25, -2.5, io],
  [LAND - 0.55, 1420, 575, 2.15, 2, drift],
  [HIT - 0.12, 960, 548, 0.8, 0, io],
  [HIT + 0.1, 960, 548, 1.1, 0, out3],
  [HIT + 0.5, 960, 548, 1.03, 0, io],
  [LENGTH, 960, 548, 1.14, 0, drift],
];
function camera(t) {
  let i = 1;
  while (i < SHOTS.length - 1 && t > SHOTS[i][0]) i++;
  const a = SHOTS[i - 1], b = SHOTS[i], k = b[5](at(t, a[0], b[0]));
  return { x: mix(a[1], b[1], k), y: mix(a[2], b[2], k), z: Math.exp(mix(Math.log(a[3]), Math.log(b[3]), k)), r: (mix(a[4], b[4], k) * Math.PI) / 180 };
}

// ── the ground: the Election Night theme's slanted panels ──
const BEAMS = [[-420, 760, BLUE, 0.42, 46], [210, 300, "#4b2bd6", 0.36, -70], [640, 120, VIOLET, 0.32, 90], [1050, 420, "#5b1a94", 0.36, -54], [1500, 150, "#c1126b", 0.44, 80], [1700, 640, RED, 0.38, -46]];
const grain = (() => { const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"), d = x.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const v = 255 * rand(i * 0.37); d.data.set([v, v, v, 11], i * 4); } x.putImageData(d, 0, 0); return g.createPattern(c, "repeat"); })();
function skewed(x, w, y, h, fill, o = 1, lean = -0.25) {
  g.save(); g.globalAlpha = o; g.translate(x, 0); g.transform(1, 0, lean, 1, -lean * 540, 0); g.fillStyle = fill; g.fillRect(0, y, w, h); g.restore();
}
function ground(t) {
  g.fillStyle = "#0d001f"; g.fillRect(0, 0, 1920, 1080);
  const cam = camera(t), far = 1 + (cam.z - 1) * 0.14;
  g.save(); g.translate(960, 540); g.scale(far, far); g.rotate(cam.r * 0.4); g.translate(-960 - (cam.x - 960) * 0.22, -540);
  // they drift, hurry while the name changes, and settle again
  const run = t / 10 - 0.5 + 0.9 * io(at(t, GO - 0.4, LAND + 0.4));
  for (const [x, w, colour, o, slide] of BEAMS) {
    const f = g.createLinearGradient(0, -54, 0, 1134); f.addColorStop(0, colour); f.addColorStop(0.92, colour + "00");
    skewed(x + run * slide * 3.2, w, -54, 1188, f, o);
  }
  g.restore();
  // the house lights are down until the new name arrives
  g.fillStyle = `rgba(3,0,10,${mix(0.62, 0, io(at(t, HIT - 0.15, HIT + 0.1)))})`; g.fillRect(0, 0, 1920, 1080);
  const v = g.createRadialGradient(960, 540, 500, 960, 540, 1250); v.addColorStop(0, "rgba(6,0,18,0)"); v.addColorStop(1, "rgba(6,0,18,.6)");
  g.fillStyle = v; g.fillRect(0, 0, 1920, 1080);
}

// ── the name: white letters with a solid side in the arch's blue, violet and red ──
function trace(rings) {
  const path = new Path2D();
  for (const p of rings) { path.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) path.lineTo(p[i][0], p[i][1]); path.closePath(); }
  return path;
}
function side(dy, shade) {
  const f = g.createLinearGradient(150, 0, 1770, 0);
  f.addColorStop(0, shade ? "#1a2796" : BLUE); f.addColorStop(0.5, shade ? "#561879" : VIOLET); f.addColorStop(1, shade ? "#7d0300" : RED);
  return f;
}
function name(t) {
  const whole = LAND - GO;
  const shapes = LETTERS.map((l) => {
    // left to right, each letter takes the same time and they overlap
    const lag = (l.i / 20) * whole * 0.65, k = io(at(t, GO + lag, GO + lag + whole * 0.35));
    const rise = 0;
    const base = mix(BASE_OLD, BASE_NEW, k), lift = l.lead ? 0 : Math.sin(Math.PI * k) * (l.i % 2 ? -110 : 90);
    // a letter that is taken in closes up toward the middle of the one that takes it
    const shrink = l.lead ? 1 : Math.pow(1 - k, 1.7);
    const all = l.to.flatMap((r) => r.p), cx = all.reduce((a, p) => a + p[0], 0) / all.length, cy = all.reduce((a, p) => a + p[1], 0) / all.length;
    const to = (x, c) => c + (x - c) * shrink;
    return { path: trace(l.pairs.map(([a, b]) => a.p.map(([x, y], i) => [to(mix(x, b.p[i][0], k), mix(x, cx, k)) , to(mix(y, b.p[i][1], k), mix(y, cy, k)) + base + lift + rise]))), up: rise < 299 && shrink > 0.02 };
  }).filter((s) => s.up);
  const cam = camera(t), since = t - HIT;
  const shake = since > 0 && since < 0.6 ? 24 * Math.exp(-since * 9) * Math.sin(since * 75) : 0;
  /** the view, d steps behind the letters' faces */
  const view = (d) => {
    const back = 1 - d * 0.0021;
    g.setTransform(back, 0, 0, back, 960 * (1 - back), 1010 * (1 - back));
    g.translate(960 + shake * 0.4, 540 + shake); g.scale(cam.z, cam.z); g.rotate(cam.r); g.translate(-cam.x, -cam.y);
  };
  const depth = Math.round(mix(26, 48, outExpo(at(t, HIT - 0.1, HIT + 0.4))));
  const solid = (list) => {
    for (let d = depth; d > 0; d--) {
      view(d);
      g.fillStyle = side(d, d > depth * 0.4);
      for (const s of list) g.fill(s.path);
    }
    view(0);
    const face = g.createLinearGradient(0, BASE_NEW - 420, 0, BASE_NEW);
    face.addColorStop(0, "#ffffff"); face.addColorStop(1, "#cfc6ee");
    g.fillStyle = face;
    for (const s of list) g.fill(s.path);
  };
  g.save();
  // while they move, each letter is its own solid, so one passing another can be told from it
  if (t > GO && t < LAND) shapes.forEach((s) => solid([s]));
  else solid(shapes);
  g.restore();
}

// ── wipes, in the app's own colours ──
const SLABS = [["#2f46ff", 0, 1500], [VIOLET, 0.07, 1500], [RED, 0.14, 1700]];
/** three thin bands crossing above and below the name */
function ribbons(t, c, flip) {
  const k = at(t, c - 0.5, c + 0.5);
  if (k <= 0 || k >= 1) return;
  [[190, 34, BLUE], [236, 14, VIOLET], [930, 34, RED]].forEach(([y, h, colour], i) => {
    const x = mix(-1400, 2100, io(k)) + i * 120;
    skewed(flip === (i < 2) ? 1920 - x - 1100 : x, 1100, y, h, colour);
  });
}
function draw(t) {
  ground(t);
  name(t);
  ribbons(t, GO, false);
  ribbons(t, HIT, true);
  if (t < 1.1) { g.fillStyle = "#000"; g.globalAlpha = 1 - at(t, 0.15, 1.1); g.fillRect(0, 0, 1920, 1080); g.globalAlpha = 1; }
  g.fillStyle = "#000"; g.fillRect(0, 0, 1920, 132); g.fillRect(0, 948, 1920, 132);
  g.fillStyle = grain; g.fillRect(0, 0, 1920, 1080);
}
window.film = { draw, LENGTH };
document.title = "ready";
