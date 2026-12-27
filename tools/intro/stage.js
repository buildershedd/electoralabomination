// The intro trailer's edit. draw(t) lays out the frame at t seconds from the recorded footage (README.md lists it), with
// nothing carried from one frame to the next, so frames can be rendered in any order. rename(t) is the short film
// that goes before it after an update: the old name's logo becoming the new one. It ends on the trailer's frame at SEAM.
import { GLYPHS } from "./glyphs.js";

export const LENGTH = 30, SEAM = 2.2, RENAME = 4.4;
const $ = (id) => document.getElementById(id);
const FPS = 60;
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, k) => a + (b - a) * k;
const at = (t, a, b) => cl((t - a) / (b - a));
const outExpo = (k) => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * k));
const out3 = (k) => 1 - Math.pow(1 - k, 3);
const in3 = (k) => k * k * k;
const io = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const back = (k) => 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
const rand = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const BLUE = "#2f46ff", VIOLET = "#9a2ad4", RED = "#e10600";

/** a smooth path through timed poses: every number moves without stopping at the poses between */
function path(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  const n = keys.length - 1;
  if (t >= keys[n][0]) return keys[n][1];
  let i = 0;
  while (t > keys[i + 1][0]) i++;
  const [t0, a] = keys[i], [t1, b] = keys[i + 1], h = t1 - t0, k = (t - t0) / h;
  const out = {};
  for (const p in a) {
    const slope = (j) => {
      if (j <= 0 || j >= n) return 0;
      const l = (keys[j][1][p] - keys[j - 1][1][p]) / (keys[j][0] - keys[j - 1][0]), r = (keys[j + 1][1][p] - keys[j][1][p]) / (keys[j + 1][0] - keys[j][0]);
      return l * r <= 0 ? 0 : (2 * l * r) / (l + r);
    };
    const k2 = k * k, k3 = k2 * k;
    out[p] = (2 * k3 - 3 * k2 + 1) * a[p] + (k3 - 2 * k2 + k) * h * slope(i) + (-2 * k3 + 3 * k2) * b[p] + (k3 - k2) * h * slope(i + 1);
  }
  return out;
}

// ── footage ─────────────────────────────────────────────────────────────────────
const waits = [];
const bitmaps = new Map();
function show(img, src) {
  if (img.dataset.src === src) return;
  img.dataset.src = src;
  img.src = src;
  waits.push(img.decode().catch(() => { throw new Error("no footage: " + src); }));
}
const COUNT = await (await fetch("/count.json")).json();
const clip = (name, frame) => `/f/${name}/${String(cl(Math.round(frame), 0, COUNT[name] - 1)).padStart(4, "0")}.jpg`;

const pool = new Map();
const used = new Set();
/** a window (or phone) in the 3D space, by name; kept between frames, hidden when a frame doesn't use it */
function win(name, kind = "pane", parent = $("world")) {
  let e = pool.get(name);
  if (!e) {
    e = document.createElement("div");
    e.className = "win " + kind;
    e.append(new Image());
    parent.append(e);
    pool.set(name, e);
  }
  used.add(e);
  return e;
}
/** put a window so that its point (cx, cy) is at (960 + x, 540 + y, z), turned and scaled about that point */
function pose(e, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, cx = 800, cy = 500, o = 1 }, extra = "") {
  e.style.transform = `translate3d(${(960 + x).toFixed(3)}px,${(540 + y).toFixed(3)}px,${z.toFixed(2)}px) rotateY(${ry.toFixed(4)}deg) rotateX(${rx.toFixed(4)}deg) rotateZ(${rz.toFixed(4)}deg) scale(${s.toFixed(5)}) translate(${(-cx).toFixed(3)}px,${(-cy).toFixed(3)}px)`;
  e.style.opacity = o;
  e.style.filter = extra;
  e.style.zIndex = Math.round(z);
}

// ── the ground: the Election Night theme's slanted panels, hard-edged, sliding slowly past each other ──
const BEAMS = [[-420, 760, BLUE, 0.4, 46], [210, 300, "#4b2bd6", 0.34, -70], [640, 120, VIOLET, 0.3, 90], [1050, 420, "#5b1a94", 0.34, -54], [1500, 150, "#c1126b", 0.42, 80], [1700, 640, RED, 0.36, -46]];
$("bg").innerHTML = BEAMS.map((b) => `<i style="width:${b[1]}px;background:linear-gradient(180deg,${b[2]},transparent 92%)"></i>`).join("");
function ground(t) {
  [...$("bg").children].forEach((e, i) => {
    const b = BEAMS[i];
    e.style.left = b[0] + (t / 30 - 0.5) * 2 * b[4] * 2.4 + "px";
    e.style.transform = "skewX(-14deg)";
    e.style.opacity = b[3];
  });
}

// a still, fine grain, so the soft gradients don't show steps once compressed
{
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d"), d = g.createImageData(256, 256);
  for (let i = 0; i < 65536; i++) { const v = 255 * rand(i * 0.37); d.data.set([v, v, v, 255], i * 4); }
  g.putImageData(d, 0, 0);
  $("grain").style.backgroundImage = `url(${c.toDataURL()})`;
}

// ── the logo: the arch, then its name in the logo's own letters ───────────────────
const R = 44, r = 26;
const pt = (a, q) => `${(-q * Math.cos(a)).toFixed(3)} ${(-q * Math.sin(a)).toFixed(3)}`;
function wedge(a0, a1) {
  if (a1 - a0 < 0.001) return "";
  return `M${pt(a0, R)}A${R} ${R} 0 0 1 ${pt(a1, R)}L${pt(a1, r)}A${r} ${r} 0 0 0 ${pt(a0, r)}z`;
}
const DEFS = `<defs><linearGradient id="a" x1="-46" y1="0" x2="46" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${BLUE}"/><stop offset=".48" stop-color="${VIOLET}"/><stop offset="1" stop-color="${RED}"/></linearGradient></defs>`;
const letters = (word) => { let x = 0; return [...word].map((ch) => { const g = GLYPHS[ch], o = { ch, d: g.d, x, w: g.w }; x += g.w; return o; }); };
const NAME = letters("elabs"), NAME_W = NAME.reduce((a, l) => a + l.w, 0);
/** the lockup at rest: the arch's middle and foot, its size, and where the name starts */
const S0 = 4.4, LX = 560, LY = 640, NX = LX + 58 * S0, NS = 2.62;
function archAt(x, y, s, grow = 1, o = 1) {
  return `<path transform="translate(${x} ${y}) scale(${s})" d="${wedge(0, Math.PI * grow)}" fill="url(#a)" opacity="${o}"/>`;
}
/** what stands on the logo's foot line comes up from behind it, as a news title does: cut off there, never faded */
const foot = (inner) => `<clipPath id="foot"><rect x="0" y="0" width="1920" height="${LY + 8}"/></clipPath><g clip-path="url(#foot)">${inner}</g>`;
const nameAt = (ks) => foot(NAME.map((l, i) => (ks(i) <= 0 ? "" : `<path transform="translate(${(NX + l.x * NS).toFixed(2)} ${(LY - 1 + (1 - ks(i)) * 230).toFixed(2)}) scale(${NS})" d="${l.d}" fill="#fff"/>`)).join(""));

// ── what the trailer says ─────────────────────────────────────────────────────────
// (in the app these are words over the film, in the app's language: src/ui/Intro.tsx has the same times)
export const CAPS = [
  [3.75, 6.65, "Every race, down to the precinct"],
  [7.4, 9.6, "Change the rules"],
  [10.4, 13.6, "Take it around the world"],
  [14.4, 16.7, "Strike a deal"],
  [17.4, 19.7, "Run it 1,000 times"],
  [20.4, 22.6, "Make it yours"],
  [23.3, 24.7, "Then go live"],
];
// The cuts fall on the music's beats, two to the second. The scenes below keep the times they were first laid out in;
// this pairs those with the film's.
const BEATS = [[0, 0], [3, 3], [7, 7], [10, 10.6], [14, 14.2], [17, 17.5], [20, 20.4], [23, 23.4], [27, 27.4], [30, 30.4]];
function scene(t) {
  let i = 0;
  while (i < BEATS.length - 2 && t >= BEATS[i + 1][0]) i++;
  const [a, x] = BEATS[i], [b, y] = BEATS[i + 1];
  return mix(x, y, (t - a) / (b - a));
}
let words = true;
const CAP_X = 110;
function captions(t) {
  $("cap").innerHTML = !words ? "" : CAPS.filter(([a, b]) => t >= a && t < b + 0.35).map(([a, b, text]) => {
    const i = outExpo(at(t, a, a + 0.55)), o = in3(at(t, b, b + 0.35));
    if (o > 0.94) return "";
    const l = o * 100, rr = i * 100, sk = 34;
    const inner = text.split(" ").map((w, j) => { const k = out3(at(t, a + 0.1 + j * 0.045, a + 0.5 + j * 0.045)); return `<b style="transform:translateY(${((1 - k) * 96).toFixed(1)}px)">${w}</b>`; }).join(" ");
    return `<div class="cap" style="transform:translateX(${CAP_X + o * 60 - (1 - i) * 40}px)"><div class="plate" style="clip-path:polygon(calc(${l}% + ${sk}px) 0, ${rr}% 0, calc(${rr}% - ${sk}px) 100%, ${l}% 100%)">${inner}<u></u></div></div>`;
  }).join("");
}

// ── slabs: the cut between scenes, slanted like the app's own panels ────────────────
const SLABS = [["linear-gradient(100deg,#1c2fe0,#2f46ff)", 0, 1500], ["linear-gradient(100deg,#6d22c9,#9a2ad4)", 0.07, 1500], ["linear-gradient(100deg,#b80a45,#e10600)", 0.14, 1700], ["#fff", 0.235, 70]];
$("slabs").innerHTML = SLABS.map((x) => `<i style="position:absolute;top:-40px;height:1160px;transform-origin:0 0;background:${x[0]}"></i>`).join("");
/** a cut lands when the slabs cover everything, at one of these seconds; every other one goes right to left */
const CUTS = [0.5, 3, 7, 14, 23, 27];
/** and between scenes that run into each other, a thin ribbon of the same colours crosses */
const RIBBONS = [17.05, 20.0, 24, 25, 26];
function slabs(t) {
  const c = CUTS.find((x) => Math.abs(t - x) < 0.5), rb = c === undefined ? RIBBONS.find((x) => Math.abs(t - x) < 0.42) : undefined;
  const flip = c !== undefined ? CUTS.indexOf(c) % 2 === 1 : false;
  [...$("slabs").children].forEach((e, i) => {
    e.style.display = "none";
    let l, w;
    if (c !== undefined) {
      const lag = SLABS[i][1];
      const lead = mix(-420, 2700, io(at(t, c - 0.42 + lag, c + 0.12 + lag))), tail = mix(-420, 2700, io(at(t, c - 0.14 + lag, c + 0.4 + lag)));
      l = i === 3 ? lead - 90 : tail;
      w = i === 3 ? 60 : lead - tail;
      if (lead <= -400) return;
    } else if (rb !== undefined) {
      const k = io(at(t, rb - 0.36, rb + 0.36));
      w = [150, 90, 210, 34][i];
      l = mix(-900, 2300, k) + [0, 180, 300, 540][i];
    } else return;
    if (w <= 1 || l > 2600) return;
    e.style.display = "block";
    e.style.width = w + "px";
    e.style.transform = `translateX(${flip ? 1920 - l - w : l}px) skewX(${flip ? 14 : -14}deg)`;
  });
}

// ── the scenes ─────────────────────────────────────────────────────────────────────
const nightImg = (() => { const e = new Image(); e.style.cssText = "position:absolute;inset:0;width:100%;height:100%"; $("night").append(e); return e; })();
const COUNTRIES = ["c-uk", "c-de", "c-jp", "c-kr", "c-ca", "c-fr", "c-au"];
const LOOKS = ["ballot", "aero", "blueprint", "broadsheet", "holo", "terminal", "aqua", "material", "charter", "metro", "view", "fluent", "redmond", "breeze", "altnet", "encyclopedia"];
const theme = (n) => `/f/themes/${n}.jpg`;

/** the app comes up through the arch, then dives into the map */
function sUS(t) {
  if (t < 3 || t > 7.05) return;
  const e = win("us");
  show(e.firstChild, clip("us", (t - 3.15) * FPS));
  const p = path(t, [
    [3.0, { x: 260, y: 20, z: -900, rx: 6, ry: -26, s: 1.12, cx: 800, cy: 500 }],
    [3.55, { x: 40, y: 0, z: -200, rx: 5, ry: -12, s: 1.12, cx: 800, cy: 500 }],
    [4.1, { x: 20, y: -10, z: -90, rx: 4, ry: -7, s: 1.13, cx: 790, cy: 505 }],
    [5.1, { x: 0, y: -30, z: 0, rx: 3, ry: 7, s: 1.32, cx: 660, cy: 560 }],
    [6.0, { x: 0, y: -50, z: 0, rx: 2, ry: 3, s: 1.5, cx: 600, cy: 600 }],
    [7.05, { x: 0, y: -20, z: 300, rx: 0, ry: -4, s: 1.72, cx: 590, cy: 620 }],
  ]);
  pose(e, p);
}
/** one menu, three voting systems */
function sRules(t) {
  if (t < 7 || t > 10.95) return;
  const e = win("rules");
  show(e.firstChild, clip("rules", (t - 7.12) * FPS));
  const p = path(t, [
    [7.0, { x: 120, y: 60, z: -500, rx: 10, ry: 24, s: 1.2, cx: 760, cy: 480 }],
    [7.6, { x: 20, y: 0, z: 0, rx: 6, ry: 11, s: 1.3, cx: 700, cy: 380 }],
    [8.5, { x: 40, y: -60, z: 60, rx: 4, ry: 4, s: 1.42, cx: 700, cy: 300 }],
    [9.6, { x: 0, y: -10, z: 0, rx: 4, ry: -8, s: 1.22, cx: 800, cy: 440 }],
    [10.4, { x: -40, y: -10, z: -260, rx: 4, ry: -12, s: 1.16, cx: 800, cy: 480 }],
    [10.95, { x: -2100, y: -10, z: -900, rx: 2, ry: 38, s: 1.0, cx: 800, cy: 500 }],
  ]);
  pose(e, p);
}
/** a turn through seven countries' own maps */
function sWorld(t) {
  if (t < 10.4 || t > 14.25) return;
  const cam = path(t, [[10.4, { c: -1.7 }], [10.95, { c: -0.15 }], [13.55, { c: 5.75 }], [14.25, { c: 7.0 }]]).c;
  COUNTRIES.forEach((n, i) => {
    const u = i - cam;
    if (Math.abs(u) > 2.6) return;
    const e = win(n);
    show(e.firstChild, clip(n, (t - 10.4) * 24));
    const a = Math.abs(u), m = Math.sign(u) * Math.min(1, a);
    pose(e, { x: Math.sign(u) * (a < 1 ? 1050 * a : 1050 + 620 * (a - 1)), y: -20 + 26 * a, z: -80 - 760 * Math.min(1, a) - 420 * Math.max(0, a - 1), ry: -44 * m, rx: 2, s: 1.1, o: cl(2.6 - a) }, a > 0.35 ? `brightness(${(1 - 0.28 * Math.min(1, a - 0.35)).toFixed(3)})` : "");
  });
}
/** the talks, on a phone */
function sTalks(t) {
  if (t < 14.2 || t > 18.0) return;
  const b = win("talksback");
  show(b.firstChild, clip("c-de", 69));
  const pb = path(t, [[14.2, { x: -330, y: 0, z: -900, rx: 3, ry: 26, s: 1.25 }], [17.5, { x: -430, y: -10, z: -1040, rx: 3, ry: 20, s: 1.25 }], [18.0, { x: -700, y: 0, z: -2600, rx: 3, ry: 40, s: 1.2 }]]);
  pose(b, { ...pb, o: 1 - at(t, 17.5, 17.9) }, "brightness(.62) blur(3px)");
  const e = win("phone", "phone");
  show(e.lastChild.nodeName === "IMG" ? e.lastChild : e.firstChild, clip("talks", (t - 14.42) * FPS));
  const p = path(t, [
    [14.2, { x: 900, y: 120, z: -300, rx: 8, ry: -52, rz: 6, s: 1.08, cx: 220, cy: 454 }],
    [14.95, { x: 400, y: 0, z: 0, rx: 4, ry: -17, rz: 1, s: 1.12, cx: 220, cy: 454 }],
    [15.8, { x: 370, y: 40, z: 180, rx: 3, ry: -9, rz: 0, s: 1.22, cx: 220, cy: 430 }],
    [17.3, { x: 380, y: 50, z: 230, rx: 3, ry: 8, rz: -1, s: 1.24, cx: 220, cy: 400 }],
    [18.0, { x: 1500, y: -80, z: 200, rx: 0, ry: 60, rz: -8, s: 1.2, cx: 220, cy: 454 }],
  ]);
  pose(e, p);
}
/** many elections, then the one they average to */
function sSim(t) {
  if (t < 17.4 || t > 20.9) return;
  const N = 40, C = 8;
  const turn = path(t, [[17.4, { ry: 24, z: -500, x: 260 }], [18.9, { ry: -8, z: 120, x: -40 }], [19.4, { ry: 0, z: 0, x: 0 }]]);
  for (let i = 0; i < N; i++) {
    const c = (i % C) - (C - 1) / 2, w = Math.floor(i / C) - 2;
    const born = 17.4 + 0.5 * rand(i + 3), k = out3(at(t, born, born + 0.6)), g = in3(at(t, 18.62 + 0.22 * rand(i + 60), 19.06 + 0.16 * rand(i + 60)));
    if (k <= 0 || g >= 1) continue;
    const e = win("wall" + i);
    show(e.firstChild, clip("wall", i));
    const ry = (turn.ry * Math.PI) / 180, X = c * 470, Z0 = -260 * 0 + Math.pow(Math.abs(c), 1.6) * 34 + (1 - k) * 1700;
    pose(e, { x: turn.x + (X * Math.cos(ry) + Z0 * Math.sin(ry)) * (1 - g), y: (w * 296 + (1 - k) * (rand(i) - 0.5) * 900) * (1 - g), z: (turn.z - X * Math.sin(ry) + Z0 * Math.cos(ry)) * (1 - g) - 420 * g, ry: turn.ry * (1 - g) - c * 3.4 * (1 - g), s: mix(0.276, 0.5, g), o: Math.min(1, k * 1.5) * (1 - 0.6 * g) });
  }
  if (t > 18.72) {
    const e = win("sim");
    show(e.firstChild, clip("sim", 20 + (t - 18.86) * FPS));
    const p = path(t, [[18.72, { x: 0, y: 0, z: -2200, rx: 0, ry: 0, s: 1.1, cx: 800, cy: 500 }], [19.25, { x: 0, y: -10, z: 0, rx: 5, ry: 7, s: 1.12, cx: 800, cy: 470 }], [20.3, { x: 0, y: -10, z: 90, rx: 4, ry: -5, s: 1.16, cx: 800, cy: 440 }], [20.9, { x: 0, y: 0, z: -110, rx: 0, ry: 0, s: 1.06, cx: 800, cy: 500 }]]);
    pose(e, { ...p, o: at(t, 18.72, 18.95) * (t < 20.9 ? 1 : 0) });
  }
}
/** one window, every look; then all of them */
function sLooks(t) {
  if (t < 20.35 || t > 23.45) return;
  const pull = io(at(t, 22.05, 22.95)), drift = at(t, 20.35, 23.45);
  // the same grid all along: the camera starts on its middle window
  const HOME = 5, W = 1720, H = 1090;
  const s = mix(1.06, 0.315, pull), ry = mix(-5 + 7 * at(t, 20.35, 22.05), 13 - 6 * at(t, 22.4, 23.45), pull), rx = mix(3, 7, pull);
  const hx = HOME % 4, hy = Math.floor(HOME / 4);
  const cx = mix(0, 1.5 - hx, pull) * W, cy = mix(0, 1.5 - hy, pull) * H;
  for (let i = 0; i < 16; i++) {
    if (i !== HOME && pull <= 0) continue;
    const c = (i % 4) - hx, w = Math.floor(i / 4) - hy;
    const e = win("look" + i);
    if (i !== HOME) show(e.firstChild, theme(LOOKS[i]));
    pose(e, { x: 0, y: -10, z: -110 + 90 * drift, ry, rx, s, cx: 800 + cx - c * W, cy: 500 + cy - w * H, o: 1 });
    if (i === HOME) {
      // its looks wash over it from the right, each behind a slanted edge
      // the light ones, then the dark: light and dark in turn would flicker
      const order = ["ballot", "aero", "broadsheet", "charter", "blueprint", "metro", "holo", LOOKS[HOME]];
      while (e.children.length < order.length + 1) e.append(new Image());
      const base = e.children[0];
      show(base, clip("sim", 129));
      order.forEach((n, j) => {
        const im = e.children[j + 1], k = at(t, 20.5 + j * 0.205, 21.14 + j * 0.205), edge = mix(1700, -420, io(k));
        show(im, theme(n));
        im.style.display = k > 0 ? "block" : "none";
        im.style.clipPath = k >= 1 ? "none" : `polygon(${edge + 300}px 0, 1700px 0, 1700px 1000px, ${edge}px 1000px)`;
      });
    }
  }
}
/** the broadcast: four shots, a second each and then the winner (these are the film's own seconds) */
const CUTLIST = [[23, 24, "n1", 6], [24, 25, "n2", 14], [25, 26, "n3", 20], [26, 27.02, "n4", 26]];
function sNight(t) {
  const el = $("night"), c = CUTLIST.find(([a, b]) => t >= a && t < b);
  el.style.display = c ? "block" : "none";
  if (!c) return;
  const [a, b, name, from] = c;
  show(nightImg, clip(name, from + Math.floor((t - a) * 30 + 0.01)));
  const push = a > 23 ? outExpo(at(t, a, a + 0.35)) : 1;
  el.style.transform = `translate(${(1 - push) * 330}px,0px) scale(${(1 + (0.02 * (t - a)) / (b - a)) * (1 + 0.36 * (1 - push))})`;
}
/** the lockup, behind the slabs that open the film and the ones that close it */
function logo(t) {
  const o = t < 3 ? 0.42 : t >= 27 ? 26.98 : null;
  if (o === null) return void ($("logo").innerHTML = "");
  const g = io(at(t, o + 0.05, o + 0.62));
  $("logo").innerHTML = DEFS + archAt(LX, LY, S0, g) + nameAt((i) => outExpo(at(t, o + 0.3 + i * 0.06, o + 0.85 + i * 0.06)));
}

function begin() {
  waits.length = 0;
  used.clear();
}
async function done() {
  for (const e of pool.values()) e.style.display = used.has(e) ? "block" : "none";
  await Promise.all(waits);
}
export async function draw(t, withWords = true) {
  words = withWords;
  begin();
  const o = scene(t);
  ground(t);
  sUS(o);
  sRules(o);
  sWorld(o);
  sTalks(o);
  sSim(o);
  sLooks(o);
  sNight(t);
  logo(t);
  slabs(t);
  captions(t);
  $("veil").style.opacity = 0;
  await done();
}

// ── after an update: "Electoral Abomination" becomes "elabs" ─────────────────────────
const OLD = letters("Electoral Abomination"), OLD_W = OLD.reduce((a, l) => a + l.w, 0);
const KEEP = { 0: 0, 1: 1, 10: 2, 11: 3 }; // E, l, A, b: the letters that stay, and where they go
export async function rename(t) {
  words = false;
  begin();
  ground(SEAM - (RENAME - t));
  $("night").style.display = "none";
  slabs(t < 1.1 ? t + 0.15 : 99);
  captions(99);
  let h = "";
  // the old lockup: its mark (the arch over "elab") and the whole name beside it
  const s1 = 2.35, os = 1.24, ox = 960 - (92 * s1 + 40 + OLD_W * os) / 2 + 44 * s1, oy = 572, nx0 = ox + 46 * s1 + 40, ny0 = 560;
  const go = io(at(t, 1.9, 2.6));
  if (t > 0.35) {
    h += archAt(mix(ox, LX, go), mix(oy, LY, go), mix(s1, S0, go));
    // the small "elab" is taken up behind the old arch's foot
    const small = letters("elab"), sw = small.reduce((a, l) => a + l.w, 0), ss = 0.3 * s1, up = in3(at(t, 1.5, 1.85));
    if (up < 1) h += `<clipPath id="under"><rect x="0" y="${oy + 2}" width="1920" height="200"/></clipPath><g clip-path="url(#under)">${small.map((l) => `<path transform="translate(${ox - (sw * ss) / 2 + l.x * ss} ${oy + 26 * s1 - up * 70}) scale(${ss})" d="${l.d}" fill="#fff"/>`).join("")}</g>`;
    let spare = "";
    OLD.forEach((l, i) => {
      const x0 = nx0 + l.x * os;
      if (i in KEEP) {
        const j = KEEP[i], n = NAME[j], k = io(at(t, 1.9, 2.62));
        const x = mix(x0, NX + n.x * NS, k), y = mix(ny0, LY - 1, k), s = mix(os, NS, k), swap = at(k, 0.3, 0.7);
        // a capital turns over into the small letter, like a board's
        const d = l.ch !== n.ch && swap < 0.5 ? l.d : n.d, sy = l.ch === n.ch ? 1 : Math.abs(1 - 2 * swap);
        h += `<path transform="translate(${x} ${y - (1 - sy) * 32 * s}) scale(${s} ${s * Math.max(0.02, sy)})" d="${d}" fill="#fff"/>`;
      } else if (l.ch !== " ") {
        // the rest drop behind the line they stand on, left to right
        const e = in3(at(t, 1.4 + i * 0.016, 1.72 + i * 0.016));
        if (e < 1) spare += `<path transform="translate(${x0} ${ny0 + e * 130}) scale(${os})" d="${l.d}" fill="#fff"/>`;
      }
    });
    if (spare) h += `<clipPath id="line"><rect x="0" y="0" width="1920" height="${ny0 + 4}"/></clipPath><g clip-path="url(#line)">${spare}</g>`;
    // the new letter comes up as the name's others do
    const n = NAME[4], k = outExpo(at(t, 2.62, 3.15));
    if (k > 0) h += foot(`<path transform="translate(${NX + n.x * NS} ${LY - 1 + (1 - k) * 230}) scale(${NS})" d="${n.d}" fill="#fff"/>`);
  }
  $("logo").innerHTML = DEFS + h;
  $("veil").style.opacity = 0;
  await done();
}
window.film = { draw, rename, LENGTH, RENAME };
await document.fonts.load("700 80px Oswald");
await document.fonts.ready;
document.title = "ready";
