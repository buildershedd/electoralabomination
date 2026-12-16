import type { MapLook } from "../theme/themes.ts";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { t as tr } from "../i18n/core.ts";
import { useTheme } from "../state/prefs.ts";
import { rgbOf } from "../theme/themes.ts";
import { decodeId, encodeId } from "./mapdraw.ts";

export interface MapItem {
  path: Path2D;
  fill: string | ((ctx: CanvasRenderingContext2D) => string | CanvasPattern);
  /** id used for picking and for border detection; -1 = not pickable */
  id: number;
  /** clip these shapes to a land outline (expanded districts, whose cells would otherwise spill) */
  clip?: Path2D;
  /** stroke this path in the fill colour, in map units, to close a gap between two traces of one state */
  grow?: number;
}

export type Rect = [number, number, number, number];

export interface MapMark {
  x: number;
  y: number;
  name: string;
  /** 0 the largest cities … 2 smaller cities, 3 towns */
  tier: 0 | 1 | 2 | 3;
  /** order of importance within its tier (0 first) */
  rank: number;
}
/** Reference layer. Coordinates are map units. Not pickable. */
export interface MapOverlay {
  /** trunk, major and minor roads, each one path */
  roads: [Path2D, Path2D, Path2D] | null;
  cities: MapMark[];
  towns: MapMark[];
  ink: string;
  halo: string;
  dark: boolean;
}

interface Props {
  /** always drawn */
  base: MapItem[];
  /** drawn over the base once the view settles (a state's districts or precincts) */
  detail: MapItem[] | null;
  /** the whole map, in map units */
  world: Rect;
  /** zoom to this box (a state); null = whole map */
  focus: Rect | null;
  lines?: { path: Path2D; color: string; width: number }[];
  /** lines drawn over the detail layer */
  detailLines?: { path: Path2D; color: string; width: number }[];
  /** cities, towns and roads, drawn over the land but not used for picking */
  overlay?: MapOverlay | null;
  /** outline round the detail shapes as a whole (screen px), for places with no border line of their own */
  detailHalo?: { color: string; width: number } | null;
  /** draw (and pick) the detail only inside this shape: units whose borders run out over the sea */
  detailClip?: Path2D | null;
  /** draw a border wherever neighbouring ids differ */
  borders?: { color: string } | null;
  /** ids to outline (hovered district from a list) */
  highlight?: { ids: Set<number>; color: string } | null;
  /** inset frames (Expanded US) */
  boxes?: { rect: Rect; label: string }[];
  tip: (id: number) => ReactNode | null;
  onPick?: (id: number) => void;
  onHover?: (id: number | null) => void;
  label: string;
  /** shown over the map (loading notes) */
  note?: ReactNode;
  controls?: ReactNode;
  /** how the theme dresses the map: shadow, sheen, texture, pixels */
  look?: MapLook;
}

/** canvas pixels per screen pixel: one for themes drawn like an old screen */
const ratio = (look?: MapLook) => (look?.pixel ? 1 : Math.min(2, window.devicePixelRatio || 1));

const unionCache = new WeakMap<MapItem[], Path2D>();
/** all the shapes of a layer as one path, for the shadow and the overlays */
function unionOf(items: MapItem[]): Path2D {
  let u = unionCache.get(items);
  if (!u) {
    u = new Path2D();
    for (const it of items) u.addPath(it.path);
    unionCache.set(items, u);
  }
  return u;
}

const textureCache = new Map<string, HTMLCanvasElement>();
/** a small repeating tile for a texture */
function textureTile(t: NonNullable<MapLook["texture"]>, dpr: number): HTMLCanvasElement {
  const key = `${t.kind}|${t.color}|${t.size}|${dpr}`;
  const hit = textureCache.get(key);
  if (hit) return hit;
  const n = Math.max(2, Math.round((t.size ?? (t.kind === "paper" ? 64 : 4)) * dpr));
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d")!;
  g.fillStyle = t.color;
  g.strokeStyle = t.color;
  if (t.kind === "halftone") {
    // a print screen: a dot in each cell, offset on alternate rows
    const r = n * 0.28;
    for (const [x, y] of [[n / 4, n / 4], [(3 * n) / 4, (3 * n) / 4]]) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  } else if (t.kind === "scanlines") {
    g.fillRect(0, n - Math.max(1, Math.round(dpr)), n, Math.max(1, Math.round(dpr)));
  } else if (t.kind === "grid") {
    g.fillRect(0, 0, n, Math.max(1, Math.round(dpr * 0.75)));
    g.fillRect(0, 0, Math.max(1, Math.round(dpr * 0.75)), n);
  } else if (t.kind === "hatch") {
    // crayon strokes: diagonal lines of uneven weight
    g.lineWidth = Math.max(1, dpr * 0.9);
    for (const o of [-n, 0, n]) {
      g.beginPath();
      g.moveTo(o, n);
      g.lineTo(o + n, 0);
      g.stroke();
    }
  } else {
    // paper grain: scattered specks (a fixed seed, so it doesn't crawl between paints)
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n * n * 0.18; i++) g.fillRect(Math.floor(rnd() * n), Math.floor(rnd() * n), 1, 1);
  }
  textureCache.set(key, c);
  return c;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const reduceMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** rgba() of a colour at an alpha */
function withAlpha(c: string, a: number) {
  const [r, g, b] = rgbOf(c);
  return `rgba(${r},${g},${b},${a})`;
}

/** Road widths in screen px: they grow with the zoom, gently, and the minor roads come in later. */
const ROAD = [
  { base: 0.8, from: 0, full: 0 },
  { base: 0.55, from: 1.0, full: 1.4 },
  { base: 0.42, from: 2.0, full: 2.6 },
] as const;

/**
 * Roads, under the borders and the labels: muted, thin when the map is small, cased like a map's
 * roads once there is room (a pale line edged with the ink), drawn widest class last so junctions
 * join cleanly.
 */
function drawRoads(g: CanvasRenderingContext2D, ov: MapOverlay | null | undefined, s: number, land: Path2D | null) {
  if (!ov?.roads || s <= 0) return;
  const grow = Math.min(6, Math.max(1, s / 0.8)) ** 0.55;
  const cased = s >= 1.5;
  const core = ov.dark ? withAlpha(ov.ink, 0.62) : withAlpha(ov.halo, 0.95);
  const edge = ov.dark ? withAlpha(ov.halo, 0.75) : withAlpha(ov.ink, 0.3);
  const thin = withAlpha(ov.ink, ov.dark ? 0.42 : 0.36);
  g.save();
  // only over land: the simplified runs cut corners over bays and lakes
  if (land) g.clip(land);
  g.lineJoin = "round";
  g.lineCap = "round";
  const order = [2, 1, 0] as const;
  for (const c of order) {
    const r = ROAD[c];
    if (s < r.from) continue;
    const fade = r.full > r.from ? Math.min(1, (s - r.from) / (r.full - r.from)) : 1;
    const w = r.base * grow;
    g.globalAlpha = fade;
    if (cased && c < 2) {
      g.strokeStyle = edge;
      g.lineWidth = (w + 1.6) / s;
      g.stroke(ov.roads[c]);
      g.strokeStyle = core;
      g.lineWidth = w / s;
      g.stroke(ov.roads[c]);
    } else {
      g.strokeStyle = cased ? withAlpha(ov.ink, ov.dark ? 0.5 : 0.42) : thin;
      g.lineWidth = w / s;
      g.stroke(ov.roads[c]);
    }
  }
  g.restore();
}

/** When each tier of place shows its symbol and its name (screen px per map unit). */
const PLACE = [
  { dot: 0, label: 0.32, r: 3.6, font: 600, size: 13 },
  { dot: 0.55, label: 0.85, r: 2.9, font: 500, size: 12 },
  { dot: 0.95, label: 1.4, r: 2.4, font: 400, size: 11 },
  { dot: 1.7, label: 2.6, r: 1.8, font: 400, size: 10.5 },
] as const;

/**
 * Cities and towns: a symbol sized by tier (the largest a ringed dot), and a name with a halo,
 * placed right, left, above or below its symbol, wherever it hits no other name or symbol;
 * names that fit nowhere are left out. The most important places are placed first.
 */
function drawOverlay(g: CanvasRenderingContext2D, ov: MapOverlay | null | undefined, s: number, view: Rect, onLand?: (x: number, y: number) => boolean) {
  if (!ov || s <= 0) return;
  const [x0, y0, x1, y1] = view;
  const pad = 6 / s;
  const marks = [...ov.cities, ...ov.towns]
    .filter((m) => s >= PLACE[m.tier].dot && m.x >= x0 - pad && m.x <= x1 + pad && m.y >= y0 - pad && m.y <= y1 + pad && (!onLand || onLand(m.x, m.y)))
    .sort((a, b) => a.tier - b.tier || a.rank - b.rank);
  if (!marks.length) return;
  const font = typeof document !== "undefined" ? getComputedStyle(document.body).fontFamily || "sans-serif" : "sans-serif";
  type Box = [number, number, number, number];
  const boxes: Box[] = [];
  const hits = (b: Box) => {
    for (const o of boxes) if (b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]) return true;
    return false;
  };
  // symbols shrink a little on a small map
  const k = Math.min(1.15, Math.max(0.8, 0.7 + 0.3 * (s / 0.8)));
  // every symbol claims its own space first, so a name never covers another place
  for (const m of marks) {
    const r = (PLACE[m.tier].r * k + 1.5) / s;
    boxes.push([m.x - r, m.y - r, m.x + r, m.y + r]);
  }
  g.save();
  g.lineJoin = "round";
  g.miterLimit = 2;
  // symbols: ink with a halo ring; the largest cities a ring round a dot
  for (const m of marks) {
    const r = (PLACE[m.tier].r * k) / s;
    g.beginPath();
    g.arc(m.x, m.y, r + 1.3 / s, 0, Math.PI * 2);
    g.fillStyle = ov.halo;
    g.fill();
    g.beginPath();
    g.arc(m.x, m.y, r, 0, Math.PI * 2);
    g.fillStyle = ov.ink;
    g.fill();
    if (m.tier === 0) {
      g.beginPath();
      g.arc(m.x, m.y, r * 0.5, 0, Math.PI * 2);
      g.fillStyle = ov.halo;
      g.fill();
    }
  }
  // names
  g.textBaseline = "middle";
  for (const m of marks) {
    const t = PLACE[m.tier];
    if (s < t.label || !m.name) continue;
    const size = t.size / s;
    g.font = `${t.font} ${size}px ${font}`;
    const w = g.measureText(m.name).width;
    const h = size * 1.15;
    const gapx = (t.r * k + 3.5) / s;
    const gapy = (t.r * k + 2) / s;
    const tries: [number, number, CanvasTextAlign, Box][] = [
      [m.x + gapx, m.y, "left", [m.x + gapx, m.y - h / 2, m.x + gapx + w, m.y + h / 2]],
      [m.x - gapx, m.y, "right", [m.x - gapx - w, m.y - h / 2, m.x - gapx, m.y + h / 2]],
      [m.x, m.y - gapy - h / 2, "center", [m.x - w / 2, m.y - gapy - h, m.x + w / 2, m.y - gapy]],
      [m.x, m.y + gapy + h / 2, "center", [m.x - w / 2, m.y + gapy, m.x + w / 2, m.y + gapy + h]],
    ];
    const room = 2 / s;
    for (const [tx, ty, align, b] of tries) {
      if (b[0] < x0 + room || b[2] > x1 - room || b[1] < y0 + room || b[3] > y1 - room) continue;
      const grown: Box = [b[0] - room, b[1] - room, b[2] + room, b[3] + room];
      if (hits(grown)) continue;
      boxes.push(grown);
      g.textAlign = align;
      g.lineWidth = (m.tier === 3 ? 2.6 : 3.2) / s;
      g.strokeStyle = ov.halo;
      g.strokeText(m.name, tx, ty);
      g.fillStyle = ov.ink;
      g.fillText(m.name, tx, ty);
      break;
    }
  }
  g.restore();
}

/**
 * Canvas map with a moving camera: flies to a state when one is chosen, pans
 * and zooms with drag, wheel, pinch and the +/− buttons, picks shapes from an
 * offscreen id canvas, and traces borders between differently-numbered shapes.
 */
export default function MapView(props: Props) {
  const { base, detail, world, focus, lines = [], detailLines = [], borders, highlight, boxes, tip, onPick, onHover, label, note, controls, overlay = null } = props;
  const box = useRef<HTMLDivElement>(null);
  const zoomBar = useTheme().id === "aero";
  const cv = useRef<HTMLCanvasElement>(null);
  const idc = useRef<HTMLCanvasElement | null>(null);
  const hl = useRef<HTMLCanvasElement>(null);
  /** decoded id per device pixel from the last finished frame (-1 = none) */
  const idBuf = useRef<{ ids: Int16Array; w: number; h: number; dpr: number } | null>(null);
  const drawHighlightRef = useRef<() => void>(() => {});
  const cache = useRef<{ img: HTMLCanvasElement; rect: Rect } | null>(null);
  const [size, setSize] = useState({ W: 800, H: 500 });
  const size$ = useRef(size);
  size$.current = size;
  const [hover, setHover] = useState<{ id: number; x: number; y: number } | null>(null);
  const [settled, setSettled] = useState(true);
  const rect = useRef<Rect>(world);
  const anim = useRef<number>(0);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const props$ = useRef(props);
  props$.current = props;
  const btnsRef = useRef<HTMLDivElement>(null);
  /** true while the view is the fitted one (not zoomed or panned by hand) */
  const fitted = useRef(true);

  // size: full width, height from the map's shape, capped by the window
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const W = el.clientWidth;
      const [x0, y0, x1, y1] = world;
      const maxH = Math.max(320, Math.min(window.innerHeight * 0.82, 1100));
      // at least the map's own shape; on wide screens a little taller, so an open state has room
      const natural = ((y1 - y0) / (x1 - x0)) * W;
      const H = Math.round(Math.min(maxH, Math.max(300, natural, W >= 700 ? Math.min(window.innerHeight * 0.68, W * 0.78) : Math.min(window.innerHeight * 0.55, W))));
      setSize((s) => (s.W === W && s.H === H ? s : { W, H }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [world]);

  const xform = useCallback(
    (r: Rect) => {
      const { W, H } = size;
      const pad = 10;
      const s = Math.min((W - 2 * pad) / (r[2] - r[0]), (H - 2 * pad) / (r[3] - r[1]));
      return { s, tx: W / 2 - s * ((r[0] + r[2]) / 2), ty: H / 2 - s * ((r[1] + r[3]) / 2) };
    },
    [size],
  );

  /**
   * Grow a box to fit so nothing is drawn under the map's buttons: a gutter on
   * the right (when no buttons sit on the left), or room above the map.
   */
  const clearOfButtons = useCallback((r: Rect): Rect => {
    const btns = btnsRef.current;
    const { W, H } = size$.current;
    if (!btns || W <= 0 || H <= 0) return r;
    const pad = 10;
    const ch = btns.offsetHeight + 12;
    const cw = btns.offsetWidth + 12;
    const w = r[2] - r[0];
    const h = r[3] - r[1];
    const Wa = W - 2 * pad;
    const Ha = H - 2 * pad;
    // smallest growth e (map units) for which ok(e) holds; ok is monotone in e
    const grow = (ok: (e: number) => boolean, max: number) => {
      if (ok(0)) return 0;
      if (!ok(max)) return max;
      let lo = 0;
      let hi = max;
      for (let i = 0; i < 30; i++) {
        const mid = (lo + hi) / 2;
        if (ok(mid)) hi = mid;
        else lo = mid;
      }
      return hi;
    };
    const sTop = (e: number) => Math.min(Wa / w, Ha / (h + e));
    const eTop = grow((e) => H / 2 - (sTop(e) * (h - e)) / 2 >= ch, h * 2);
    const top: Rect = [r[0], r[1] - eTop, r[2], r[3]];
    if (props$.current.controls) return top;
    const sRight = (e: number) => Math.min(Wa / (w + e), Ha / h);
    const eRight = grow((e) => W / 2 + (sRight(e) * (w - e)) / 2 <= W - cw, w * 2);
    // a gutter keeps the map centred, so take it unless it costs a tenth of the size
    return sRight(eRight) >= 0.9 * sTop(eTop) ? [r[0], r[1], r[2] + eRight, r[3]] : top;
  }, []);

  const target = useCallback((): Rect => {
    const f = props$.current.focus;
    if (!f) return clearOfButtons(props$.current.world);
    const w = f[2] - f[0];
    const h = f[3] - f[1];
    const m = Math.max(w, h) * 0.06;
    return clearOfButtons([f[0] - m, f[1] - m, f[2] + m, f[3] + m]);
  }, [clearOfButtons]);

  /** Draw. full = with the detail layer, id canvas and borders (when the view is still). */
  const paint = useCallback(
    (full: boolean) => {
      const c = cv.current;
      if (!c) return;
      const p = props$.current;
      const { W, H } = size;
      const look = p.look;
      const dpr = ratio(look);
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
        c.width = Math.round(W * dpr);
        c.height = Math.round(H * dpr);
        c.style.width = `${W}px`;
        c.style.height = `${H}px`;
      }
      c.style.imageRendering = look?.pixel ? "pixelated" : "";
      const g = c.getContext("2d")!;
      const { s, tx, ty } = xform(rect.current);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      if (!full && cache.current) {
        // moving: slide the last finished picture instead of redrawing every shape
        const cr = cache.current.rect;
        const a = xform(cr);
        const k = s / a.s;
        g.imageSmoothingEnabled = true;
        g.setTransform(k, 0, 0, k, dpr * (tx - a.tx * k), dpr * (ty - a.ty * k));
        g.drawImage(cache.current.img, 0, 0);
        g.setTransform(1, 0, 0, 1, 0, 0);
        return;
      }
      g.setTransform(dpr * s, 0, 0, dpr * s, dpr * tx, dpr * ty);
      g.lineJoin = look?.pixel ? "miter" : "round";
      // the land's shadow or glow, cast once by all its shapes together
      if (look?.shadow && p.base.length) {
        g.save();
        g.shadowColor = look.shadow.color;
        g.shadowBlur = look.shadow.blur * dpr;
        g.shadowOffsetX = (look.shadow.dx ?? 0) * dpr;
        g.shadowOffsetY = (look.shadow.dy ?? 0) * dpr;
        g.fillStyle = "#808080";
        g.fill(unionOf(p.base));
        g.restore();
      }
      const drawItems = (items: MapItem[]) => {
        let open: Path2D | null = null;
        const end = () => {
          if (open) g.restore();
          open = null;
        };
        for (const it of items) {
          const clip = it.clip ?? null;
          if (clip !== open) {
            end();
            if (clip) {
              g.save();
              g.clip(clip);
              open = clip;
            }
          }
          const f = typeof it.fill === "function" ? it.fill(g) : it.fill;
          g.fillStyle = f;
          g.fill(it.path, "evenodd");
          g.strokeStyle = f;
          // a bridge is map units wide; everything else is a hairline, so a shared edge does not leave a crack
          g.lineWidth = it.grow && it.grow > 0 ? it.grow : 0.9 / s;
          g.stroke(it.path);
        }
        end();
      };
      drawItems(p.base);
      const showDetail = full && p.detail;
      if (!showDetail && p.overlay?.roads) drawRoads(g, p.overlay, s, unionOf(p.base));
      for (const l of p.lines ?? []) {
        g.strokeStyle = l.color;
        g.lineWidth = l.width / s;
        g.stroke(l.path);
      }
      if (p.boxes && !p.focus) {
        g.strokeStyle = getComputedStyle(c).color;
        g.globalAlpha = 0.35;
        g.lineWidth = 1 / s;
        for (const b of p.boxes) g.strokeRect(b.rect[0], b.rect[1], b.rect[2] - b.rect[0], b.rect[3] - b.rect[1]);
        g.globalAlpha = 1;
      }
      if (showDetail) {
        if (p.detailClip) {
          g.save();
          g.clip(p.detailClip);
        }
        // a halo under everything: the shapes cover all of it but the rim round their outer edge
        if (p.detailHalo) {
          g.strokeStyle = p.detailHalo.color;
          g.lineWidth = (2.2 + 2 * p.detailHalo.width) / s;
          for (const it of p.detail!) g.stroke(it.path);
        }
        // fat strokes first fill hairline gaps between simplified precinct shapes
        for (const it of p.detail!) {
          const f = typeof it.fill === "function" ? it.fill(g) : it.fill;
          g.strokeStyle = f;
          g.lineWidth = 2.2 / s;
          g.stroke(it.path);
        }
        drawItems(p.detail!);
        if (p.detailClip) g.restore();
        if (p.overlay?.roads) drawRoads(g, p.overlay, s, unionOf(p.base));
      }
      // over the land: a colour multiplied in, a printed texture, a sheen from the top of the frame
      if (look && (look.tint || look.texture || look.gloss) && p.base.length) {
        g.save();
        g.clip(unionOf(p.base));
        g.setTransform(1, 0, 0, 1, 0, 0);
        if (look.tint) {
          g.globalCompositeOperation = "multiply";
          g.fillStyle = look.tint;
          g.fillRect(0, 0, c.width, c.height);
          g.globalCompositeOperation = "source-over";
        }
        if (look.texture) {
          const pat = g.createPattern(textureTile(look.texture, dpr), "repeat");
          if (pat) {
            g.fillStyle = pat;
            g.fillRect(0, 0, c.width, c.height);
          }
        }
        if (look.gloss) {
          const gr = g.createLinearGradient(0, 0, 0, c.height);
          for (const [at, col] of look.gloss) gr.addColorStop(at, col);
          g.fillStyle = gr;
          g.fillRect(0, 0, c.width, c.height);
        }
        g.restore();
      }
      if (!full || !c.width || !c.height) return;
      // id canvas: picking and borders
      const ic = idc.current ?? (idc.current = document.createElement("canvas"));
      ic.width = c.width;
      ic.height = c.height;
      const h = ic.getContext("2d", { willReadFrequently: true })!;
      h.setTransform(dpr * s, 0, 0, dpr * s, dpr * tx, dpr * ty);
      h.clearRect(-1e6, -1e6, 2e6, 2e6);
      const idItems = (items: MapItem[], fat: boolean) => {
        let open: Path2D | null = null;
        const end = () => {
          if (open) h.restore();
          open = null;
        };
        for (const it of items) {
          if (it.id < 0) continue;
          const clip = it.clip ?? null;
          if (clip !== open) {
            end();
            if (clip) {
              h.save();
              h.clip(clip);
              open = clip;
            }
          }
          const col = encodeId(it.id);
          h.fillStyle = col;
          h.strokeStyle = col;
          if (fat) {
            h.lineWidth = 2.2 / s;
            h.stroke(it.path);
          }
          h.lineWidth = 1.2 / s;
          h.fill(it.path, "evenodd");
          h.stroke(it.path);
        }
        end();
      };
      idItems(p.base, false);
      if (showDetail) {
        if (p.detailClip) {
          h.save();
          h.clip(p.detailClip);
        }
        for (const it of p.detail!) {
          if (it.id < 0) continue;
          h.strokeStyle = encodeId(it.id);
          h.lineWidth = 2.2 / s;
          h.stroke(it.path);
        }
        idItems(p.detail!, false);
        if (p.detailClip) h.restore();
      }
      {
        // decode the id canvas once: picking, borders and the highlight all read it
        const img = h.getImageData(0, 0, ic.width, ic.height).data;
        const n = ic.width * ic.height;
        const ids = new Int16Array(n);
        for (let i = 0, j = 0; i < n; i++, j += 4) ids[i] = img[j + 3] >= 250 ? decodeId(img[j], img[j + 1], img[j + 2]) : -1;
        idBuf.current = { ids, w: ic.width, h: ic.height, dpr };
      }
      if (p.borders && (showDetail || !p.detail)) {
        const { ids, w } = idBuf.current!;
        const out = g.createImageData(ic.width, ic.height);
        const o = out.data;
        const m = rgbOf(p.borders.color);
        for (let y = 0; y < ic.height - 1; y++)
          for (let x = 0; x < w - 1; x++) {
            const i = y * w + x;
            const a = ids[i];
            if (a < 0) continue;
            const r = ids[i + 1];
            const d = ids[i + w];
            if ((r >= 0 && a !== r) || (d >= 0 && a !== d)) {
              const k = i * 4;
              o[k] = m[0];
              o[k + 1] = m[1];
              o[k + 2] = m[2];
              o[k + 3] = 235;
            }
          }
        const tmp = document.createElement("canvas");
        tmp.width = ic.width;
        tmp.height = ic.height;
        tmp.getContext("2d")!.putImageData(out, 0, 0);
        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.drawImage(tmp, 0, 0);
        g.restore();
      }
      if (showDetail)
        for (const l of p.detailLines ?? []) {
          g.strokeStyle = l.color;
          g.lineWidth = l.width / s;
          g.stroke(l.path);
        }
      {
        // a place shows only on land: the id raster says what is drawn under each point
        const ib = idBuf.current;
        const onLand = ib
          ? (x: number, y: number) => {
              const px = Math.round(ib.dpr * (s * x + tx));
              const py = Math.round(ib.dpr * (s * y + ty));
              const r = Math.max(1, Math.round(1.5 * ib.dpr));
              for (let dy = -r; dy <= r; dy += r)
                for (let dx = -r; dx <= r; dx += r) {
                  const X = px + dx;
                  const Y = py + dy;
                  if (X >= 0 && Y >= 0 && X < ib.w && Y < ib.h && ib.ids[Y * ib.w + X] >= 0) return true;
                }
              return false;
            }
          : undefined;
        drawOverlay(g, p.overlay, s, rect.current, onLand);
      }
      // keep the finished picture for smooth panning
      const snap = cache.current?.img ?? document.createElement("canvas");
      snap.width = c.width;
      snap.height = c.height;
      snap.getContext("2d")!.drawImage(c, 0, 0);
      cache.current = { img: snap, rect: [...rect.current] as Rect };
      // redraw the highlight from the id raster without a state update (a setState
      // here retriggers this effect while county shapes are streaming in)
      drawHighlightRef.current();
    },
    [size, xform],
  );

  drawHighlightRef.current = () => {
    const c = hl.current;
    const buf = idBuf.current;
    if (!c) return;
    const g = c.getContext("2d")!;
    const { W, H } = size;
    const dpr = ratio(props$.current.look);
    c.style.imageRendering = props$.current.look?.pixel ? "pixelated" : "";
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
      c.style.width = `${W}px`;
      c.style.height = `${H}px`;
    }
    g.clearRect(0, 0, c.width, c.height);
    if (!settled || !buf || !highlight || !highlight.ids.size || buf.w !== c.width || buf.h !== c.height) return;
    const { ids, w, h } = buf;
    const out = g.createImageData(w, h);
    const o = out.data;
    const m = rgbOf(highlight.color);
    const set = highlight.ids;
    const mark = (i: number) => {
      const k = i * 4;
      o[k] = m[0];
      o[k + 1] = m[1];
      o[k + 2] = m[2];
      o[k + 3] = 255;
    };
    const t = Math.max(1, Math.round(dpr)); // line half-width in device pixels
    for (let y = t; y < h - t; y++)
      for (let x = t; x < w - t; x++) {
        const i = y * w + x;
        const inside = set.has(ids[i]);
        if (!inside) continue;
        if (!set.has(ids[i + 1]) || !set.has(ids[i - 1]) || !set.has(ids[i + w]) || !set.has(ids[i - w])) for (let dy = -t; dy <= t; dy++) for (let dx = -t; dx <= t; dx++) mark(i + dy * w + dx);
      }
    g.putImageData(out, 0, 0);
  };
  // highlight overlay: outline the chosen ids from the decoded id raster (no full redraw)
  useEffect(() => {
    drawHighlightRef.current();
  }, [highlight, settled, size]);

  const settle = useCallback(
    (delay: number) => {
      clearTimeout(settleTimer.current);
      setSettled(false);
      settleTimer.current = setTimeout(() => {
        paint(true);
        setSettled(true);
      }, delay);
    },
    [paint],
  );

  /** Fly the camera to a box. */
  const flyTo = useCallback(
    (to: Rect, ms = 700) => {
      cancelAnimationFrame(anim.current);
      const from = rect.current.slice() as Rect;
      if (reduceMotion() || ms <= 0) {
        rect.current = to;
        cache.current = null;
        paint(true);
        setSettled(true);
        return;
      }
      setHover(null);
      setSettled(false);
      const t0 = performance.now();
      const w0 = from[2] - from[0];
      const w1 = to[2] - to[0];
      const h0 = from[3] - from[1];
      const h1 = to[3] - to[1];
      const c0 = [(from[0] + from[2]) / 2, (from[1] + from[3]) / 2];
      const c1 = [(to[0] + to[2]) / 2, (to[1] + to[3]) / 2];
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / ms);
        const e = ease(t);
        // size changes geometrically, so the zoom feels even
        const w = w0 * (w1 / w0) ** e;
        const h = h0 * (h1 / h0) ** e;
        const cx = c0[0] + (c1[0] - c0[0]) * e;
        const cy = c0[1] + (c1[1] - c0[1]) * e;
        rect.current = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
        cache.current = null;
        paint(false); // vector base only while moving
        if (t < 1) anim.current = requestAnimationFrame(step);
        else {
          paint(true);
          setSettled(true);
        }
      };
      // first moving frame without the detail layer
      cache.current = null;
      anim.current = requestAnimationFrame(step);
    },
    [paint],
  );

  // redraw on data / size changes; fly when the focus changes
  const lastFocus = useRef<Rect | null | undefined>(undefined);
  const lastWorld = useRef<Rect | null>(null);
  useEffect(() => {
    const worldChanged = lastWorld.current && lastWorld.current.join() !== world.join();
    lastWorld.current = world;
    const f = focus ? focus.join() : "";
    const prev = lastFocus.current === undefined ? undefined : lastFocus.current ? lastFocus.current.join() : "";
    lastFocus.current = focus;
    if (prev === undefined || worldChanged) {
      rect.current = target();
      fitted.current = true;
      cache.current = null;
      paint(true);
      return;
    }
    if (prev !== f) {
      fitted.current = true;
      flyTo(target());
      return;
    }
    // a new size (or new controls) moves the fitted view with it; a hand-set view stays
    if (fitted.current && settled) {
      const t = target();
      if (t.join() !== rect.current.join()) {
        rect.current = t;
        cache.current = null;
      }
    }
    if (settled) paint(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, world, size, base, detail, lines, detailLines, borders, boxes, !!controls, overlay]);

  // ── interaction ──────────────────────────────────────────────────────────
  const ptrs = useRef(new Map<number, [number, number]>());
  const drag = useRef<{ moved: boolean; last: [number, number]; pinch?: { d: number; rect: Rect; cx: number; cy: number } } | null>(null);
  const toWorld = (x: number, y: number) => {
    const { s, tx, ty } = xform(rect.current);
    return [(x - tx) / s, (y - ty) / s];
  };
  const zoomAt = (k: number, x: number, y: number) => {
    cancelAnimationFrame(anim.current);
    const [wx, wy] = toWorld(x, y);
    const r = rect.current;
    const minW = (world[2] - world[0]) / 400;
    const maxW = (world[2] - world[0]) * 1.4;
    const nw = Math.min(maxW, Math.max(minW, (r[2] - r[0]) / k));
    const kk = (r[2] - r[0]) / nw;
    rect.current = [wx - (wx - r[0]) / kk, wy - (wy - r[1]) / kk, wx + (r[2] - wx) / kk, wy + (r[3] - wy) / kk];
    fitted.current = false;
    setHover(null);
    paint(false);
    settle(180);
  };
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const wheel = (e: WheelEvent) => {
      // only zoom with the wheel once the map is in use (a state open, or a modifier key), so the page still scrolls
      if (!props$.current.focus && !e.ctrlKey && !e.metaKey && !e.altKey) return;
      e.preventDefault();
      const b = c.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX - b.left, e.clientY - b.top);
    };
    c.addEventListener("wheel", wheel, { passive: false });
    return () => c.removeEventListener("wheel", wheel);
  });

  const pickAt = (x: number, y: number): number | null => {
    const buf = idBuf.current;
    if (!buf) return null;
    const { ids, w, h, dpr } = buf;
    const cx = Math.floor(x * dpr);
    const cy = Math.floor(y * dpr);
    const R = 4;
    const votes = new Map<number, number>();
    const at = (xx: number, yy: number) => (xx < 0 || yy < 0 || xx >= w || yy >= h ? -1 : ids[yy * w + xx]);
    for (let yy = cy - R + 1; yy < cy + R; yy++)
      for (let xx = cx - R + 1; xx < cx + R; xx++) {
        const v = at(xx, yy);
        if (v < 0 || v !== at(xx - 1, yy) || v !== at(xx + 1, yy) || v !== at(xx, yy - 1) || v !== at(xx, yy + 1)) continue;
        votes.set(v, (votes.get(v) ?? 0) + 1 / (1 + Math.abs(xx - cx) + Math.abs(yy - cy)));
      }
    if (!votes.size)
      for (let yy = cy - R; yy <= cy + R; yy++)
        for (let xx = cx - R; xx <= cx + R; xx++) {
          const v = at(xx, yy);
          if (v >= 0) votes.set(v, (votes.get(v) ?? 0) + 1);
        }
    let best = -1;
    let bestN = 0;
    for (const [id, n] of votes) if (n > bestN) [best, bestN] = [id, n];
    return best >= 0 ? best : null;
  };

  const local = (e: React.PointerEvent) => {
    const b = cv.current!.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top] as [number, number];
  };
  const onDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    ptrs.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.current.size === 1) drag.current = { moved: false, last: [e.clientX, e.clientY] };
    if (ptrs.current.size === 2 && drag.current) {
      const [a, b] = [...ptrs.current.values()];
      const bb = cv.current!.getBoundingClientRect();
      drag.current.pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), rect: [...rect.current] as Rect, cx: (a[0] + b[0]) / 2 - bb.left, cy: (a[1] + b[1]) / 2 - bb.top };
      drag.current.moved = true;
    }
  };
  const onMove = (e: React.PointerEvent) => {
    const [x, y] = local(e);
    const d = drag.current;
    if (d && ptrs.current.has(e.pointerId)) {
      ptrs.current.set(e.pointerId, [e.clientX, e.clientY]);
      if (d.pinch && ptrs.current.size === 2) {
        const [a, b] = [...ptrs.current.values()];
        const dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
        rect.current = d.pinch.rect;
        fitted.current = false;
        zoomAt(dist / d.pinch.d, d.pinch.cx, d.pinch.cy);
        return;
      }
      const dx = e.clientX - d.last[0];
      const dy = e.clientY - d.last[1];
      if (!d.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      // panning the whole map only once zoomed in (or a state is open), so touch scrolling still works
      const zoomed = props$.current.focus || rect.current[2] - rect.current[0] < (world[2] - world[0]) * 0.98;
      if (!zoomed && e.pointerType !== "mouse") return;
      if (!d.moved) cv.current!.setPointerCapture(e.pointerId);
      d.moved = true;
      d.last = [e.clientX, e.clientY];
      const { s } = xform(rect.current);
      const r = rect.current;
      rect.current = [r[0] - dx / s, r[1] - dy / s, r[2] - dx / s, r[3] - dy / s];
      fitted.current = false;
      setHover(null);
      paint(false);
      settle(160);
      return;
    }
    if (!settled) return;
    const id = pickAt(x, y);
    const next = id !== null && tip(id) !== null ? { id, x, y } : null;
    setHover((h) => (h?.id === next?.id && h?.x === next?.x && h?.y === next?.y ? h : next));
    onHover?.(next ? next.id : null);
  };
  const onUp = (e: React.PointerEvent) => {
    const had = ptrs.current.delete(e.pointerId);
    const d = drag.current;
    if (ptrs.current.size === 0) drag.current = null;
    if (!had || !d || d.moved || e.type !== "pointerup") return;
    const [x, y] = local(e);
    const id = settled ? pickAt(x, y) : null;
    if (id !== null && onPick) onPick(id);
  };

  // keep the tooltip inside the map whatever its size (rich tooltips are wider and taller)
  const tipEl = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = tipEl.current;
    if (!el || !hover) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    el.style.left = `${Math.max(4, Math.min(hover.x + 14, size.W - w - 4))}px`;
    el.style.top = `${hover.y + 16 + h > size.H - 4 ? Math.max(4, hover.y - h - 10) : hover.y + 16}px`;
  });
  const t = hover ? tip(hover.id) : null;
  const reset = () => {
    fitted.current = true;
    flyTo(target(), 450);
  };
  const zoomBtn = (k: number) => zoomAt(k, size.W / 2, size.H / 2);
  // Aero: a Windows 7 zoom bar (minus ball, slider, plus ball). The slider is the zoom level as a log
  const ZMAX = Math.log(400);
  const ZMIN = Math.log(1 / 1.4);
  const level = () => Math.log((world[2] - world[0]) / Math.max(1e-9, rect.current[2] - rect.current[0]));
  const [zl, setZl] = useState(0);
  useEffect(() => {
    if (settled) setZl(level());
  }, [settled]);
  const zoomBy = (k: number) => {
    zoomBtn(k);
    setZl(level());
  };
  return (
    <div className="mapview" ref={box} dir="ltr">
      <canvas
        ref={cv}
        role="img"
        aria-label={label}
        className={onPick ? "pick" : undefined}
        style={{ touchAction: focus ? "none" : "pan-y" }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={() => {
          setHover(null);
          onHover?.(null);
        }}
        onDoubleClick={(e) => {
          const b = cv.current!.getBoundingClientRect();
          zoomAt(2, e.clientX - b.left, e.clientY - b.top);
        }}
      />
      <canvas ref={hl} className="map-hl" aria-hidden="true" />
      <div className="map-ctl">
        {controls}
        <div className="zoom-btns" ref={btnsRef} hidden={zoomBar}>
          <button type="button" onClick={() => zoomBtn(1.6)} aria-label={tr("mv.zoomIn")}>+</button>
          <button type="button" onClick={() => zoomBtn(1 / 1.6)} aria-label={tr("mv.zoomOut")}>−</button>
          <button type="button" onClick={reset} aria-label={tr("mv.fit")}>⤢</button>
        </div>
      </div>
      {zoomBar && (
        <div className="zoom-bar" role="group" aria-label={tr("mv.zoomIn")}>
          <button type="button" className="zb-ball" onClick={() => zoomBy(1 / 1.6)} aria-label={tr("mv.zoomOut")}>
            <svg width="9" height="9" viewBox="0 0 9 9" aria-hidden="true"><path d="M1 4.5h7" stroke="currentColor" strokeWidth="1.8" /></svg>
          </button>
          <input
            type="range"
            min={ZMIN}
            max={ZMAX}
            step={0.01}
            value={zl}
            aria-label={tr("mv.zoomIn")}
            onChange={(e) => {
              const v = Number(e.target.value);
              zoomBtn(Math.exp(v - level()));
              setZl(v);
            }}
          />
          <button type="button" className="zb-ball" onClick={() => zoomBy(1.6)} aria-label={tr("mv.zoomIn")}>
            <svg width="9" height="9" viewBox="0 0 9 9" aria-hidden="true"><path d="M1 4.5h7M4.5 1v7" stroke="currentColor" strokeWidth="1.8" /></svg>
          </button>
          <button type="button" className="zb-fit" onClick={() => { reset(); setTimeout(() => setZl(level()), 500); }} aria-label={tr("mv.fit")} title={tr("mv.fit")}>
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1 4V1h3M8 1h3v3M11 8v3H8M4 11H1V8" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
          </button>
        </div>
      )}
      {boxes && settled && !focus && (
        <div className="box-labels" aria-hidden="true">
          {boxes.map((b) => {
            const { s, tx, ty } = xform(rect.current);
            return (
              <span key={b.label} style={{ left: b.rect[0] * s + tx + 4, top: b.rect[1] * s + ty + 2, fontSize: Math.max(8, Math.min(12, s * 34)), maxWidth: Math.max(20, (b.rect[2] - b.rect[0]) * s - 6) }}>
                {b.label}
              </span>
            );
          })}
        </div>
      )}
      {note && <div className="map-note">{note}</div>}
      {hover && t && (
        <div className="tip" ref={tipEl} style={{ left: Math.max(4, Math.min(hover.x + 14, size.W - 236)), top: hover.y + 16 > size.H - 120 ? Math.max(4, hover.y - 130) : hover.y + 16 }}>
          {t}
        </div>
      )}
    </div>
  );
}
