// Theme effects that CSS can't do alone. Each runs only while its theme is on.
//  · every theme: sliders get --v (how far along they are) so a theme can colour the filled part
//  · Liquid Glass: real refraction. Each glass control gets its own SVG filter whose displacement
//    map is built for that control's size and corner radius: the rim bends what's behind it like a
//    thick lens, with a slight colour fringe. Also a light that follows the pointer, the chosen
//    segment sliding between options as a stretching droplet, and a toolbar that floats in on scroll.
//  · Material You: ripples, and dynamic colour: the whole palette is built from one seed colour
//    (the leading party's), as Android builds it from the wallpaper.
//  · Every theme: data-scrolled on the root once the page has scrolled past the header.

import { installUiSound } from "../ui/uiSound.ts";

type Family = string;
const root = () => document.documentElement;
let family: Family = "";
let started = false;

export function startThemeFx() {
  if (started || typeof window === "undefined") return;
  started = true;
  const r = root();
  new MutationObserver(onThemeChange).observe(r, { attributes: true, attributeFilter: ["data-family", "data-mode"] });
  // the page's content changes all the time; batch the follow-up work into one frame
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-checked", "class", "open", "aria-expanded"] });
  document.addEventListener("input", (e) => {
    const t = e.target as HTMLInputElement;
    if (t?.type === "range") setFill(t);
  }, true);
  document.addEventListener("pointerdown", onPress, true);
  document.addEventListener("click", onClickForToast, true);
  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  installUiSound();
  onThemeChange();
  onScroll();
}

let pending = false;
function schedule() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    tick();
  });
}

function onThemeChange() {
  const f = root().dataset.family ?? "";
  if (f !== family) {
    if (family === "glass") clearGlass();
    if (family === "material") clearSeedVars();
    family = f;
  }
  if (family === "material") applySeed();
  schedule();
}

function tick() {
  document.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach(setFill);
  newGeneration();
  if (family === "glass") {
    placeThumbs();
    refract();
  }
}

// ---------- sliders ----------
function setFill(el: HTMLInputElement) {
  const min = Number(el.min || 0);
  const max = Number(el.max || 100);
  const v = Number(el.value);
  const p = max > min ? ((v - min) / (max - min)) * 100 : 0;
  const s = `${Math.max(0, Math.min(100, p)).toFixed(2)}%`;
  if (el.style.getPropertyValue("--v") !== s) el.style.setProperty("--v", s);
}

// ---------- scrolled ----------
let scrolled = false;
function onScroll() {
  const s = window.scrollY > 160;
  if (s !== scrolled) {
    scrolled = s;
    if (s) root().dataset.scrolled = "";
    else delete root().dataset.scrolled;
  }
}

// ---------- pointer: the glass light, and where a press began ----------
let lightFrame = 0;
// controls that show a light where the pointer is (glass lift, the Aero taskbar glow, Metro tilt)
const HOVERABLE = "button, select, .opt, .chip, .sticky-bar, .st-side, .tcard, .seg[role=radiogroup]";
function onPointer(e: PointerEvent) {
  const theme = root().dataset.theme;
  if (family === "glass" || theme === "aero" || theme === "view" || theme === "metro") {
    const el = (e.target as Element | null)?.closest?.(HOVERABLE) as HTMLElement | null;
    if (el) {
      const b = el.getBoundingClientRect();
      el.style.setProperty("--hx", `${(e.clientX - b.left).toFixed(0)}px`);
      el.style.setProperty("--hy", `${(e.clientY - b.top).toFixed(0)}px`);
    }
  }
  if (family !== "glass" || lightFrame) return;
  const x = e.clientX;
  const y = e.clientY;
  lightFrame = requestAnimationFrame(() => {
    lightFrame = 0;
    const a = (Math.atan2(y - innerHeight / 2, x - innerWidth / 2) * 180) / Math.PI + 90;
    root().style.setProperty("--lg-angle", `${a.toFixed(1)}deg`);
  });
}

const PRESSABLE = "button, .opt, select, .chip, summary";
function onPress(e: PointerEvent) {
  if (!("kit" in root().dataset)) return;
  const el = (e.target as Element | null)?.closest?.(PRESSABLE + ", .st-side, .tcard") as HTMLElement | null;
  if (!el) return;
  const b = el.getBoundingClientRect();
  const x = e.clientX - b.left;
  const y = e.clientY - b.top;
  el.style.setProperty("--px", `${x}px`);
  el.style.setProperty("--py", `${y}px`);
  // Metro tilts a pressed tile toward the finger: -1…1 across each axis
  el.style.setProperty("--tx", ((x / Math.max(1, b.width)) * 2 - 1).toFixed(2));
  el.style.setProperty("--ty", ((y / Math.max(1, b.height)) * 2 - 1).toFixed(2));
  if (family === "material" && !el.matches("select, summary")) {
    // a ripple grows from the touch point to the farthest corner
    const r = Math.hypot(Math.max(x, b.width - x), Math.max(y, b.height - y)) * 2;
    el.style.setProperty("--rs", `${r}px`);
    el.classList.remove("md-ripple");
    void el.offsetWidth;
    el.classList.add("md-ripple");
    clearTimeout((el as unknown as { _rip?: number })._rip);
    (el as unknown as { _rip?: number })._rip = window.setTimeout(() => el.classList.remove("md-ripple"), 700);
  }
}

// ---------- Liquid Glass: the sliding segment ----------
const lastThumb = new WeakMap<HTMLElement, string>();
function placeThumbs() {
  document.querySelectorAll<HTMLElement>('.seg[role="radiogroup"]').forEach((g) => {
    const on = g.querySelector<HTMLElement>('button[aria-checked="true"]');
    if (!on) {
      g.style.removeProperty("--thumb-w");
      return;
    }
    const key = `${on.offsetLeft},${on.offsetTop},${on.offsetWidth},${on.offsetHeight}`;
    const prev = lastThumb.get(g);
    if (prev === key) return;
    lastThumb.set(g, key);
    g.style.setProperty("--thumb-x", `${on.offsetLeft}px`);
    g.style.setProperty("--thumb-y", `${on.offsetTop}px`);
    g.style.setProperty("--thumb-w", `${on.offsetWidth}px`);
    g.style.setProperty("--thumb-h", `${on.offsetHeight}px`);
    if (prev) {
      // while it travels it turns to clear glass and stretches, then settles
      g.classList.add("lg-moving");
      clearTimeout((g as unknown as { _mv?: number })._mv);
      (g as unknown as { _mv?: number })._mv = window.setTimeout(() => g.classList.remove("lg-moving"), 420);
    }
  });
}

// ---------- Liquid Glass: refraction ----------
// The controls that float above the content (Apple keeps glass to that layer).
const GLASS = [
  ".ballot", ".sticky-bar", ".tip", ".view-btns", ".display select", ".zoom-btns button", '.seg[role="radiogroup"]',
  ".map-mode .back", ".hemi-tools button", ".night-btn", ".ballot-reopen", ".close",
].join(",");
const chromium = typeof navigator !== "undefined" && /Chrome\/|Chromium\/|Edg\//.test(navigator.userAgent) && !/Firefox\//.test(navigator.userAgent);
let svg: SVGSVGElement | null = null;
const made = new Map<string, string>();
const sizeOf = new WeakMap<HTMLElement, string>();
let ro: ResizeObserver | null = null;
const watched = new Set<HTMLElement>();

function clearGlass() {
  watched.forEach((el) => el.style.removeProperty("--lg-f"));
  watched.clear();
  ro?.disconnect();
  root().style.removeProperty("--lg-angle");
}

function refract() {
  if (!chromium || matchMedia("(prefers-reduced-transparency: reduce)").matches) return;
  if (!ro) ro = new ResizeObserver((es) => es.forEach((e) => fit(e.target as HTMLElement)));
  // glass never sits on glass: nothing inside the sidebar gets its own
  const now = new Set([...document.querySelectorAll<HTMLElement>(GLASS)].filter((el) => el.matches(".ballot") || !el.closest(".ballot")));
  watched.forEach((el) => {
    if (!now.has(el)) {
      ro!.unobserve(el);
      watched.delete(el);
    }
  });
  now.forEach((el) => {
    if (!watched.has(el)) {
      watched.add(el);
      ro!.observe(el);
      fit(el);
    }
  });
}

function fit(el: HTMLElement) {
  if (family !== "glass") return;
  const w = Math.round(el.offsetWidth);
  const h = Math.round(el.offsetHeight);
  if (w < 8 || h < 8) return;
  const cs = getComputedStyle(el);
  const r = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, w / 2, h / 2);
  const key = `${w}x${h}r${Math.round(r)}`;
  if (sizeOf.get(el) === key) return;
  sizeOf.set(el, key);
  el.style.setProperty("--lg-f", `url(#${filterFor(w, h, r)})`);
}

/** One SVG filter per size and radius: blur a touch, bend by the map, split the colours a little. */
function filterFor(w: number, h: number, r: number): string {
  const key = `${w}x${h}r${Math.round(r)}`;
  const have = made.get(key);
  if (have) return have;
  if (!svg) {
    svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none";
    svg.innerHTML = "<defs></defs>";
    document.body.appendChild(svg);
  }
  // bigger panels get a wider, gentler rim; small buttons a tighter, stronger one
  const bezel = Math.max(5, Math.min(r * 0.6 + 4, Math.min(w, h) * 0.3, 26));
  const scale = Math.round(Math.min(bezel * 1.6, 40));
  const id = `lg-${key}`;
  const map = displacementMap(w, h, r, bezel);
  const f = document.createElementNS("http://www.w3.org/2000/svg", "filter");
  f.setAttribute("id", id);
  f.setAttribute("x", "0");
  f.setAttribute("y", "0");
  f.setAttribute("width", String(w));
  f.setAttribute("height", String(h));
  f.setAttribute("filterUnits", "userSpaceOnUse");
  f.setAttribute("primitiveUnits", "userSpaceOnUse");
  f.setAttribute("color-interpolation-filters", "sRGB");
  f.innerHTML = `
    <feGaussianBlur in="SourceGraphic" stdDeviation="0.5" result="soft" />
    <feImage href="${map}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map" />
    <feDisplacementMap in="soft" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="dr" />
    <feDisplacementMap in="soft" in2="map" scale="${Math.round(scale * 0.9)}" xChannelSelector="R" yChannelSelector="G" result="dg" />
    <feDisplacementMap in="soft" in2="map" scale="${Math.round(scale * 0.8)}" xChannelSelector="R" yChannelSelector="G" result="db" />
    <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
    <feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
    <feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
    <feBlend in="r" in2="g" mode="screen" result="rg" />
    <feBlend in="rg" in2="b" mode="screen" />`;
  svg.querySelector("defs")!.appendChild(f);
  made.set(key, id);
  return id;
}

/**
 * The displacement map: neutral grey in the flat middle; across the rim each pixel points inward,
 * harder toward the edge, following a squircle-shaped bevel (flat top, steep edge), so whatever is
 * behind gets pulled in and magnified at the edge the way a thick glass lens does.
 */
function displacementMap(w: number, h: number, r: number, bezel: number): string {
  const k = Math.max(w, h) > 400 ? 0.5 : 1; // big panels: half-size map, scaled up smoothly
  const cw = Math.max(2, Math.round(w * k));
  const chh = Math.max(2, Math.round(h * k));
  const c = document.createElement("canvas");
  c.width = cw;
  c.height = chh;
  const g = c.getContext("2d")!;
  const img = g.createImageData(cw, chh);
  const d = img.data;
  const hw = w / 2;
  const hh = h / 2;
  for (let j = 0; j < chh; j++) {
    const py = (j + 0.5) / k - hh;
    for (let i = 0; i < cw; i++) {
      const px = (i + 0.5) / k - hw;
      // signed distance to the rounded rectangle (positive inside) and the outward normal
      const ax = Math.abs(px);
      const ay = Math.abs(py);
      const qx = ax - (hw - r);
      const qy = ay - (hh - r);
      let dist: number;
      let nx: number;
      let ny: number;
      if (qx > 0 && qy > 0) {
        const l = Math.hypot(qx, qy) || 1;
        dist = r - l;
        nx = qx / l;
        ny = qy / l;
      } else if (qx > qy) {
        dist = r - qx;
        nx = 1;
        ny = 0;
      } else {
        dist = r - qy;
        nx = 0;
        ny = 1;
      }
      nx *= Math.sign(px) || 1;
      ny *= Math.sign(py) || 1;
      const o = (j * cw + i) * 4;
      let m = 0;
      if (dist < bezel) {
        const t = Math.max(0, Math.min(1, dist / bezel)); // 0 at the edge, 1 where the rim meets the flat
        // slope of a squircle bevel y = (1 - (1 - t)^4)^(1/4): steep at the edge, flat inside
        const u = 1 - t;
        m = Math.pow(u, 3) / Math.pow(Math.max(1e-3, 1 - Math.pow(u, 4)), 0.75);
        m = Math.min(1, m * 0.55);
      }
      d[o] = Math.round(128 - nx * m * 127);
      d[o + 1] = Math.round(128 - ny * m * 127);
      d[o + 2] = 128;
      d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL("image/png");
}

// ---------- Material You: dynamic colour ----------
let seed = "#6750a4";
/** The leading party's colour, which Material You builds its palette from. */
export function setThemeSeed(hex: string) {
  if (!/^#[0-9a-f]{6}$/i.test(hex) || hex.toLowerCase() === seed) return;
  seed = hex.toLowerCase();
  if (family === "material") applySeed();
}

const SEED_VARS = [
  "--md-primary", "--md-on-primary", "--md-primary-container", "--md-on-primary-container", "--md-secondary-container", "--md-on-secondary-container",
  "--md-tertiary-container", "--md-surface", "--md-s-lowest", "--md-s-low", "--md-s", "--md-s-high", "--md-s-highest", "--md-on-surface", "--md-on-variant",
  "--md-outline", "--md-outline-variant", "--md-tertiary", "--md-secondary",
];
function clearSeedVars() {
  SEED_VARS.forEach((v) => root().style.removeProperty(v));
}

function applySeed() {
  const dark = root().dataset.mode === "dark";
  const [, sc, sh] = toOklch(seed);
  // the tonal palettes: primary keeps the seed's hue at a lively chroma; the rest are quieter
  const P = (t: number) => tone(t, sh, Math.max(0.09, Math.min(0.16, sc)));
  const S = (t: number) => tone(t, sh, 0.04);
  const T = (t: number) => tone(t, sh + 60, 0.07);
  const N = (t: number) => tone(t, sh, 0.01);
  const NV = (t: number) => tone(t, sh, 0.022);
  const set: Record<string, string> = dark
    ? {
        "--md-primary": P(80), "--md-on-primary": P(20), "--md-primary-container": P(30), "--md-on-primary-container": P(90),
        "--md-secondary": S(80), "--md-secondary-container": S(30), "--md-on-secondary-container": S(90), "--md-tertiary": T(80), "--md-tertiary-container": T(30),
        "--md-surface": N(6), "--md-s-lowest": N(4), "--md-s-low": N(10), "--md-s": N(12), "--md-s-high": N(17), "--md-s-highest": N(22),
        "--md-on-surface": N(90), "--md-on-variant": NV(80), "--md-outline": NV(60), "--md-outline-variant": NV(30),
      }
    : {
        "--md-primary": P(40), "--md-on-primary": P(100), "--md-primary-container": P(90), "--md-on-primary-container": P(10),
        "--md-secondary": S(40), "--md-secondary-container": S(90), "--md-on-secondary-container": S(10), "--md-tertiary": T(40), "--md-tertiary-container": T(90),
        "--md-surface": N(98), "--md-s-lowest": N(100), "--md-s-low": N(96), "--md-s": N(94), "--md-s-high": N(92), "--md-s-highest": N(90),
        "--md-on-surface": N(10), "--md-on-variant": NV(30), "--md-outline": NV(50), "--md-outline-variant": NV(80),
      };
  for (const [k, v] of Object.entries(set)) root().style.setProperty(k, v);
}

// colour maths: tone is CIE L* (as Material's HCT uses); built in OKLCH, pulled into sRGB by lowering chroma
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
function toOklch(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}
function oklchToRgb(L: number, C: number, H: number): [number, number, number] | null {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  if (rgb.some((v) => v < -0.0005 || v > 1.0005)) return null;
  return rgb.map((v) => Math.round(gam(Math.max(0, Math.min(1, v))) * 255)) as [number, number, number];
}
function tone(t: number, hue: number, chroma: number): string {
  if (t >= 100) return "#ffffff";
  if (t <= 0) return "#000000";
  // L* → relative luminance → OKLab lightness (exact for greys)
  const fy = (t + 16) / 116;
  const Y = t > 8 ? fy ** 3 : t / 903.3;
  const L = Math.cbrt(Y);
  let c = chroma;
  for (let i = 0; i < 40; i++) {
    const rgb = oklchToRgb(L, c, hue);
    if (rgb) return "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("");
    c *= 0.9;
  }
  const v = Math.round(gam(Y) * 255).toString(16).padStart(2, "0");
  return `#${v}${v}${v}`;
}

// ---------- toasts ----------
// Each kit theme shows feedback the way its platform does: a snackbar (Material), a toast (GNOME),
// a balloon tip from the taskbar (Aero), a toast from the top right (Metro), a banner drop (Liquid
// Glass), an alert strip (New Generation). The page already announces the same text to screen
// readers, so the toast itself is hidden from them.
function onClickForToast(e: MouseEvent) {
  if (!("kit" in root().dataset)) return;
  const el = (e.target as Element | null)?.closest?.("button") as HTMLButtonElement | null;
  if (!el) return;
  if (el.matches(".resim-btn")) {
    setTimeout(() => toast(document.querySelector(".view-btns .sr-only")?.textContent ?? ""), 60);
  } else if (el.matches(".ballot-foot .primary")) {
    const before = el.textContent;
    setTimeout(() => {
      const now = el.textContent ?? "";
      if (now && now !== before) toast(now);
    }, 400);
  }
}

let toastEl: HTMLDivElement | null = null;
let toastTimer = 0;
export function toast(text: string) {
  text = text.trim();
  if (!text) return;
  if (!toastEl) {
    toastEl = document.createElement("div");
    toastEl.className = "ea-toast";
    toastEl.setAttribute("aria-hidden", "true");
    document.body.appendChild(toastEl);
  }
  const t = toastEl;
  t.textContent = text;
  t.classList.remove("show");
  void t.offsetWidth;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove("show"), 3200);
}

// ---------- New Generation: the readout strip, and title cards that re-flash on a new result ----------
let ngClock = 0;
let ngLast = "";
function newGeneration() {
  const on = root().dataset.theme === "newgen";
  const strip = document.querySelector<HTMLElement>(".ng-readout");
  if (!on) {
    if (strip) strip.remove();
    if (ngClock) clearInterval(ngClock);
    ngClock = 0;
    ngLast = "";
    return;
  }
  const mast = document.querySelector<HTMLElement>(".masthead");
  if (mast && !strip) {
    // a timecode since the page opened, and a stream of hex words: decoration, numbers only, so it reads the same in every language
    const el = document.createElement("div");
    el.className = "ng-readout";
    el.setAttribute("aria-hidden", "true");
    const words: string[] = [];
    let seed = 0x5eed;
    for (let i = 0; i < 48; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      words.push((seed >>> 8).toString(16).toUpperCase().padStart(6, "0").slice(0, 4));
    }
    const line = words.join(" ");
    el.innerHTML = `<span class="ng-tc">T+00:00:00</span><span class="ng-stream"><span>${line} ${line}</span></span><span class="ng-pips"><i></i><i></i><i></i></span>`;
    mast.appendChild(el);
    const t0 = performance.now();
    const tc = el.querySelector<HTMLElement>(".ng-tc")!;
    if (ngClock) clearInterval(ngClock);
    ngClock = window.setInterval(() => {
      const sec = Math.floor((performance.now() - t0) / 1000);
      const p = (n: number) => String(n).padStart(2, "0");
      tc.textContent = `T+${p(Math.floor(sec / 3600))}:${p(Math.floor(sec / 60) % 60)}:${p(sec % 60)}`;
    }, 1000);
  }
  // a new headline gets the title-card flash again
  const f = document.querySelector<HTMLElement>(".finding");
  const text = f?.textContent ?? "";
  if (f && text !== ngLast) {
    if (ngLast) {
      f.classList.remove("ng-retitle");
      void f.offsetWidth;
      f.classList.add("ng-retitle");
    }
    ngLast = text;
  }
}
