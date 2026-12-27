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

// ── the ground: the Election Night theme's beams of light ────────────────────────
const BEAMS = [[-260, 620, 14, BLUE, 0.5, 34], [420, 300, 14, "#6a3cff", 0.42, 58], [900, 220, -14, VIOLET, 0.34, -44], [1380, 380, -14, "#c1126b", 0.42, -30], [1760, 620, -14, RED, 0.46, -52]];
$("bg").innerHTML = BEAMS.map((b) => `<i style="width:${b[1]}px;background:linear-gradient(180deg,${b[3]},transparent 88%)"></i>`).join("");
function ground(t, lift = 1) {
  [...$("bg").children].forEach((e, i) => {
    const b = BEAMS[i];
    e.style.left = b[0] + Math.sin(t * 0.32 + i * 1.7) * b[5] + "px";
    e.style.transform = `rotate(${b[2] + Math.sin(t * 0.21 + i) * 2.4}deg)`;
    e.style.opacity = b[4] * lift * (i % 2 ? 0.92 : 1.05);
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

// ── light: streaks, sparks, confetti (drawn on one canvas, added to what is under it) ──
const fx = $("fx").getContext("2d");
function streaks(k, power, n = 90) {
  if (power <= 0) return;
  fx.save();
  fx.globalCompositeOperation = "lighter";
  fx.translate(960, 540);
  for (let i = 0; i < n; i++) {
    const a = rand(i) * Math.PI * 2, p = (rand(i + 500) + k * (0.7 + rand(i + 900))) % 1, r0 = 90 + p * p * 1300, len = (60 + 460 * p) * power;
    const g = fx.createLinearGradient(Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a) * (r0 + len), Math.sin(a) * (r0 + len));
    const c = [BLUE, "#8f7bff", VIOLET, "#ff4a5e", "#ffffff"][i % 5];
    g.addColorStop(0, "transparent");
    g.addColorStop(1, c);
    fx.globalAlpha = power * 0.55 * Math.min(1, p * 3);
    fx.strokeStyle = g;
    fx.lineWidth = 1.5 + 3.5 * p;
    fx.beginPath();
    fx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    fx.lineTo(Math.cos(a) * (r0 + len), Math.sin(a) * (r0 + len));
    fx.stroke();
  }
  fx.restore();
}
function glow(x, y, r, c, a) {
  if (a <= 0) return;
  fx.save();
  fx.globalCompositeOperation = "lighter";
  const g = fx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, c);
  g.addColorStop(1, "transparent");
  fx.globalAlpha = a;
  fx.fillStyle = g;
  fx.fillRect(x - r, y - r, r * 2, r * 2);
  fx.restore();
}
/** a flat lens streak across the screen */
function flare(x, y, w, a) {
  if (a <= 0) return;
  fx.save();
  fx.globalCompositeOperation = "lighter";
  fx.translate(x, y);
  fx.scale(1, 0.012);
  const g = fx.createRadialGradient(0, 0, 0, 0, 0, w);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.3, "#a99bff");
  g.addColorStop(1, "transparent");
  fx.globalAlpha = a;
  fx.fillStyle = g;
  fx.fillRect(-w, -w, w * 2, w * 2);
  fx.restore();
}
function confetti(age, a = 1, n = 260) {
  if (age <= 0 || a <= 0) return;
  fx.save();
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1, sp = 900 + 1100 * rand(i), ang = (52 + 34 * rand(i + 77)) * (Math.PI / 180), d = 1.6;
    const drag = (1 - Math.exp(-d * age)) / d;
    const x = 960 - side * 1010 + side * Math.cos(ang) * sp * drag * 1.25 + Math.sin(age * (2 + 3 * rand(i + 5)) + i) * 26, y = 1120 - Math.sin(ang) * sp * drag * 1.75 + 210 * age * age * (0.55 + 0.5 * rand(i + 9));
    if (y > 1140) continue;
    fx.save();
    fx.translate(x, y);
    fx.rotate(age * (3 + 5 * rand(i + 31)) + i);
    fx.scale(1, Math.cos(age * (5 + 6 * rand(i + 13)) + i));
    fx.globalAlpha = a;
    fx.fillStyle = ["#4d63ff", "#ffffff", "#b04af0", "#ff3b3b", "#d9d2ff"][i % 5];
    fx.fillRect(-8, -4, 16 + 8 * rand(i + 3), 9);
    fx.restore();
  }
  fx.restore();
}

// ── the logo: the arch, then its name in the logo's own letters ───────────────────
const R = 44, r = 26;
const pt = (a, q) => `${(-q * Math.cos(a)).toFixed(3)} ${(-q * Math.sin(a)).toFixed(3)}`;
function wedge(a0, a1) {
  if (a1 - a0 < 0.001) return "";
  return `M${pt(a0, R)}A${R} ${R} 0 0 1 ${pt(a1, R)}L${pt(a1, r)}A${r} ${r} 0 0 0 ${pt(a0, r)}z`;
}
const DEFS = `<defs><linearGradient id="a" x1="-46" y1="0" x2="46" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${BLUE}"/><stop offset=".48" stop-color="${VIOLET}"/><stop offset="1" stop-color="${RED}"/></linearGradient>
<linearGradient id="sheen" x1="0" x2="1" y1="0" y2=".35"><stop offset=".35" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".85"/><stop offset=".65" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>`;
const letters = (word) => { let x = 0; return [...word].map((ch) => { const g = GLYPHS[ch], o = { ch, d: g.d, x, w: g.w }; x += g.w; return o; }); };
const NAME = letters("elabs"), NAME_W = NAME.reduce((a, l) => a + l.w, 0);
/** the lockup at rest: the arch's middle and foot, its size, and where the name starts */
const S0 = 4.4, LX = 560, LY = 640, NX = LX + 58 * S0, NS = 2.62;
let ids = 0;
function sheenOver(d, tf, k) {
  if (k <= 0 || k >= 1) return "";
  const id = "c" + ids++;
  const x = mix(-500, 2100, k);
  return `<clipPath id="${id}"><path transform="${tf}" d="${d}"/></clipPath><g clip-path="url(#${id})"><rect x="${x - 220}" y="0" width="440" height="1080" fill="url(#sheen)"/></g>`;
}
function archAt(x, y, s, grow = 1, o = 1) {
  return `<path transform="translate(${x} ${y}) scale(${s})" d="${wedge(0, Math.PI * grow)}" fill="url(#a)" opacity="${o}"/>`;
}
/** a letter of the new name, 0 (below, unseen) to 1 (in place) */
function nameAt(ks, o = 1, dx = 0) {
  return NAME.map((l, i) => {
    const k = ks(i);
    if (k <= 0) return "";
    return `<path transform="translate(${(NX + dx + l.x * NS).toFixed(2)} ${(LY - 1 + (1 - k) * 90).toFixed(2)}) scale(${NS})" d="${l.d}" fill="#fff" opacity="${(o * cl(k * 1.6)).toFixed(3)}"/>`;
  }).join("");
}

// ── what the trailer says ─────────────────────────────────────────────────────────
// (in the app these are words over the film, in the app's language: src/ui/Intro.tsx has the same times)
export const CAPS = [
  [3.75, 6.65, "Every race, down to the precinct"],
  [7.45, 10.25, "Change the rules"],
  [11.0, 13.9, "Take it around the world"],
  [14.65, 17.25, "Strike a deal"],
  [18.0, 20.1, "Run it 1,000 times"],
  [20.85, 23.05, "Make it yours"],
  [23.75, 25.05, "Then go live"],
];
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
/** the cut lands at t = c, when the slabs cover everything */
const CUTS = [7.0, 14.2, 23.4];
function slabs(t) {
  const c = CUTS.find((x) => Math.abs(t - x) < 0.5);
  [...$("slabs").children].forEach((e, i) => {
    if (c === undefined) return void (e.style.display = "none");
    const [, lag] = SLABS[i];
    // each slab's leading and trailing edges cross the screen
    const lead = mix(-420, 2700, io(at(t, c - 0.42 + lag, c + 0.12 + lag))), tail = mix(-420, 2700, io(at(t, c - 0.14 + lag, c + 0.4 + lag)));
    const l = i === 3 ? lead - 90 : tail, w = i === 3 ? 60 : lead - tail;
    e.style.display = w > 1 && lead > -400 && l < 2600 ? "block" : "none";
    e.style.width = Math.max(1, w) + "px";
    e.style.transform = `translateX(${l}px) skewX(-14deg)`;
  });
}

// ── the scenes ─────────────────────────────────────────────────────────────────────
const nightImg = (() => { const e = new Image(); e.style.cssText = "position:absolute;inset:0;width:100%;height:100%"; $("night").append(e); return e; })();
const COUNTRIES = ["c-uk", "c-de", "c-jp", "c-kr", "c-ca", "c-fr", "c-au"];
const LOOKS = ["ballot", "aero", "blueprint", "broadsheet", "holo", "terminal", "aqua", "material", "charter", "metro", "view", "fluent", "redmond", "breeze", "altnet", "encyclopedia"];
const theme = (n) => `/f/themes/${n}.jpg`;

/** the app comes up through the arch, then dives into the map */
function sUS(t) {
  if (t < 2.45 || t > 7.05) return;
  const e = win("us");
  show(e.firstChild, clip("us", (t - 3.15) * FPS));
  const p = path(t, [
    [2.45, { x: 0, y: 40, z: -9000, rx: 0, ry: 0, s: 1, cx: 800, cy: 500 }],
    [3.15, { x: 0, y: 6, z: -900, rx: 5, ry: -15, s: 1.12, cx: 800, cy: 500 }],
    [3.95, { x: 20, y: -10, z: -120, rx: 4, ry: -9, s: 1.12, cx: 790, cy: 505 }],
    [5.1, { x: 0, y: -30, z: 0, rx: 3, ry: 7, s: 1.32, cx: 660, cy: 560 }],
    [6.0, { x: 0, y: -50, z: 0, rx: 2, ry: 3, s: 1.5, cx: 600, cy: 600 }],
    [7.05, { x: 0, y: -20, z: 300, rx: 0, ry: -4, s: 1.72, cx: 590, cy: 620 }],
  ]);
  pose(e, { ...p, o: at(t, 2.45, 2.7) });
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
/** the broadcast: four cuts */
const CUTLIST = [[23.4, 24.45, "n1", 6], [24.45, 25.4, "n2", 14], [25.4, 26.3, "n3", 20], [26.3, 28.2, "n4", 26]];
function sNight(t) {
  const el = $("night");
  const c = CUTLIST.find(([a, b]) => t >= a && t < b);
  if (!c) return void (el.style.display = "none");
  el.style.display = "block";
  const [a, b, name, from] = c;
  show(nightImg, clip(name, from + Math.floor((t - a) * 30)));
  const k = (t - a) / (b - a);
  // cuts after the first are pushed in from the right
  const push = a > 23.4 ? outExpo(at(t, a, a + 0.4)) : 1;
  const shrink = in3(at(t, 27.42, 28.0));
  const s = (1 + 0.02 * k) * mix(1, 0.03, shrink);
  el.style.transform = `translate(${(1 - push) * 330 + mix(0, LX - 960, shrink)}px,${mix(0, LY - 60 - 540, shrink)}px) scale(${s * (1 + 0.36 * (1 - push))})`;
  el.style.opacity = 1 - at(t, 27.9, 28.0);
  el.style.borderRadius = shrink > 0 ? "30px" : "0";
  el.style.overflow = "hidden";
}
function logo(t) {
  const svg = $("logo");
  let h = "";
  if (t < 3.15) {
    // drawn from its blue foot to its red one, then the camera goes through it
    const g = io(at(t, 0.3, 1.25)), go = in3(at(t, 2.3, 3.1));
    const s = S0 * (1 + 17 * go), y = LY + 640 * go * 2.2, x = mix(LX, 960, io(at(t, 2.25, 2.75)));
    h += archAt(x, y, s, g, 1 - at(t, 2.95, 3.12));
    h += sheenOver(wedge(0, Math.PI), `translate(${x} ${y}) scale(${s})`, at(t, 1.35, 2.1));
    const off = in3(at(t, 2.25, 2.6));
    h += nameAt((i) => back(at(t, 0.95 + i * 0.07, 1.5 + i * 0.07)), 1 - off, off * 900);
    if (g > 0 && g < 1) {
      const a = Math.PI * g, q = 35 * S0;
      glow(LX - q * Math.cos(a), LY - q * Math.sin(a), 170, ["#7f8dff", "#d07bff", "#ff7a6b"][Math.min(2, Math.floor(g * 3))], 0.9);
      flare(LX - q * Math.cos(a), LY - q * Math.sin(a), 620, 0.75 * Math.sin(Math.PI * g));
    }
    glow(LX + 330, LY - 60, 900, "#4b1fa8", 0.34 * at(t, 0.5, 1.6) * (1 - at(t, 2.3, 2.8)));
  }
  if (t > 27.4) {
    // the broadcast goes back into the arch
    const k = outExpo(at(t, 27.45, 28.45)), s = S0 * mix(17, 1, k), x = mix(960, LX, io(at(t, 27.5, 28.2)));
    h += archAt(x, LY + 1300 * (1 - k), s, 1, at(t, 27.42, 27.6));
    h += nameAt((i) => back(at(t, 28.05 + i * 0.06, 28.6 + i * 0.06)));
    const sh = at(t, 28.75, 29.6);
    h += sheenOver(wedge(0, Math.PI), `translate(${LX} ${LY}) scale(${S0})`, sh);
    glow(LX + 330, LY - 60, 1000, "#5a25c4", 0.42 * at(t, 28.0, 28.7));
    flare(960, LY + 4, 1500, 0.8 * Math.sin(Math.PI * at(t, 28.0, 28.9)));
  }
  svg.innerHTML = h ? DEFS + h : "";
}

function begin() {
  waits.length = 0;
  used.clear();
  ids = 0;
  fx.setTransform(1, 0, 0, 1, 0, 0);
  fx.clearRect(0, 0, 1920, 1080);
}
async function done() {
  for (const e of pool.values()) e.style.display = used.has(e) ? "block" : "none";
  await Promise.all(waits);
}
export async function draw(t, withWords = true) {
  words = withWords;
  begin();
  ground(t, 1);
  sUS(t);
  sRules(t);
  sWorld(t);
  sTalks(t);
  sSim(t);
  sLooks(t);
  sNight(t);
  logo(t);
  streaks(t * 1.6, Math.sin(Math.PI * at(t, 2.3, 3.5)));
  streaks(t * 1.8, 0.85 * Math.sin(Math.PI * at(t, 10.5, 11.3)), 60);
  streaks(t * 1.8, 0.9 * Math.sin(Math.PI * at(t, 18.55, 19.3)), 80);
  glow(960, 540, 900, "#7a3cff", 0.5 * Math.sin(Math.PI * at(t, 18.7, 19.5)));
  confetti(t - 27.6, 1 - at(t, 29.2, 29.9));
  slabs(t);
  captions(t);
  $("veil").style.opacity = Math.max(1 - at(t, 0, 0.35), 0);
  await done();
}

// ── after an update: "Electoral Abomination" becomes "elabs" ─────────────────────────
const OLD = letters("Electoral Abomination"), OLD_W = OLD.reduce((a, l) => a + l.w, 0);
const KEEP = { 0: 0, 1: 1, 10: 2, 11: 3 }; // E, l, A, b: the letters that stay, and where they go
export async function rename(t) {
  words = false;
  begin();
  const E = RENAME;
  ground(SEAM - (E - t), 1);
  for (const e of [$("night")]) e.style.display = "none";
  slabs(99);
  captions(99);
  let h = "";
  // the old lockup: its mark (the arch over "elab") and the whole name beside it
  const s1 = 2.35, os = 1.24, ox = 960 - (92 * s1 + 40 + OLD_W * os) / 2 + 44 * s1, oy = 572, nx0 = ox + 46 * s1 + 40, ny0 = 560;
  const go = io(at(t, 1.55, 2.75));
  const ax = mix(ox, LX, go), ay = mix(oy, LY, go), as = mix(s1, S0, go);
  const seen = at(t, 0.15, 0.6);
  h += archAt(ax, ay, as, 1, seen);
  // the small "elab" under the old arch
  const small = letters("elab"), sw = small.reduce((a, l) => a + l.w, 0), ss = 0.3 * s1, gone = at(t, 1.35, 1.75);
  if (gone < 1) h += small.map((l) => `<path transform="translate(${ox - (sw * ss) / 2 + l.x * ss} ${oy + 26 * s1 + gone * 24}) scale(${ss})" d="${l.d}" fill="#fff" opacity="${seen * (1 - gone)}"/>`).join("");
  OLD.forEach((l, i) => {
    const x0 = nx0 + l.x * os;
    if (i in KEEP) {
      const j = KEEP[i], n = NAME[j], k = io(at(t, 1.6 + j * 0.05, 2.7 + j * 0.05));
      const x = mix(x0, NX + n.x * NS, k), y = mix(ny0, LY - 1, k) - Math.sin(Math.PI * k) * 46 * (j % 2 ? 1 : -0.6), s = mix(os, NS, k);
      const swap = l.ch === n.ch ? 1 : at(k, 0.35, 0.65);
      // a capital becomes the small letter on the way
      if (swap < 1) h += `<path transform="translate(${x} ${y}) scale(${s * mix(1, 0.86, swap)})" d="${l.d}" fill="#fff" opacity="${seen * (1 - swap)}"/>`;
      if (swap > 0) h += `<path transform="translate(${x} ${y}) scale(${s})" d="${n.d}" fill="#fff" opacity="${seen * swap}"/>`;
    } else if (l.ch !== " ") {
      const d = 1.35 + 0.5 * rand(i + 2), k = at(t, d, d + 0.75), e = in3(k);
      if (k >= 1) return;
      h += `<path transform="translate(${x0 + (rand(i + 20) - 0.3) * 240 * e} ${ny0 - (120 + 260 * rand(i + 40)) * e}) rotate(${(rand(i + 60) - 0.5) * 90 * e}) scale(${os * (1 - 0.55 * e)})" d="${l.d}" fill="#fff" opacity="${seen * (1 - k)}"/>`;
      // what is left of it is light
      for (let q = 0; q < 5; q++) glow(x0 + 30 + (rand(i * 9 + q) - 0.3) * 420 * out3(k), ny0 - 40 - (80 + 320 * rand(i * 7 + q)) * out3(k), 16 + 14 * rand(q + i), ["#8f9bff", "#d58bff", "#ff8a7a"][(i + q) % 3], 0.9 * Math.sin(Math.PI * k));
    }
  });
  // the new letter
  const sK = at(t, 2.6, 3.15);
  if (sK > 0) { const n = NAME[4], k = back(sK); h += `<path transform="translate(${NX + n.x * NS + (1 - k) * 220} ${LY - 1}) scale(${NS})" d="${n.d}" fill="#fff" opacity="${cl(sK * 1.8)}"/>`; }
  const sh = at(t, 2.95, 3.9);
  h += sheenOver(wedge(0, Math.PI), `translate(${LX} ${LY}) scale(${S0})`, sh);
  glow(LX + 330, LY - 60, 900, "#4b1fa8", 0.34 * at(t, 1.6, 3.0));
  flare(mix(LX, 1500, at(t, 2.5, 3.5)), LY + 4, 900, 0.8 * Math.sin(Math.PI * at(t, 2.5, 3.6)));
  $("logo").innerHTML = DEFS + h;
  $("veil").style.opacity = 1 - at(t, 0, 0.3);
  await done();
}
window.film = { draw, rename, LENGTH, RENAME };
await document.fonts.load("700 80px Oswald");
await document.fonts.ready;
document.title = "ready";
