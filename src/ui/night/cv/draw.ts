// Drawing helpers for the canvas broadcast: colours, text that fits, avatars.
import type { PartyDef } from "../../../engine/types.ts";
import { colorOf } from "../../util.ts";

export interface Fonts {
  head: string;
  body: string;
  locale: string;
  rtl: boolean;
}

// ── colours ──────────────────────────────────────────────────────────────────
const rgbCache = new Map<string, [number, number, number, number]>();
let probe: CanvasRenderingContext2D | null = null;
export function rgba(c: string): [number, number, number, number] {
  let v = rgbCache.get(c);
  if (v) return v;
  const m = c.trim().match(/^#([0-9a-f]{3,8})$/i);
  if (m) {
    let h = m[1];
    if (h.length <= 4) h = [...h].map((x) => x + x).join("");
    v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
  } else {
    const r = c.match(/rgba?\(([^)]+)\)/);
    if (r) {
      const p = r[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      v = [p[0], p[1], p[2], p[3] ?? 1];
    } else {
      // a named or modern colour: let a canvas parse it
      probe ??= (typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null) as CanvasRenderingContext2D | null;
      if (probe) {
        probe.fillStyle = "#000";
        probe.fillStyle = c;
        v = rgba(String(probe.fillStyle) === c ? "#888888" : String(probe.fillStyle));
      } else v = [136, 136, 136, 1];
    }
  }
  rgbCache.set(c, v);
  return v;
}
/** mix colour a toward b by t (like color-mix in srgb) */
export function mix(a: string, b: string, t: number): string {
  const x = rgba(a), y = rgba(b);
  return `rgba(${Math.round(x[0] + (y[0] - x[0]) * t)},${Math.round(x[1] + (y[1] - x[1]) * t)},${Math.round(x[2] + (y[2] - x[2]) * t)},${x[3] + (y[3] - x[3]) * t})`;
}
export function alpha(c: string, a: number): string {
  const x = rgba(c);
  return `rgba(${x[0]},${x[1]},${x[2]},${x[3] * a})`;
}
export const pc = (p: PartyDef) => colorOf(p, true);

// ── text ─────────────────────────────────────────────────────────────────────
export interface TextOpt {
  size: number;
  weight?: number;
  head?: boolean;
  color?: string;
  align?: CanvasTextAlign;
  base?: CanvasTextBaseline;
  max?: number;
  upper?: boolean;
  /** letter spacing in em */
  track?: number;
  shadow?: { c: string; blur: number; x?: number; y?: number };
  stroke?: { c: string; w: number };
  italic?: boolean;
}
export function setFont(g: CanvasRenderingContext2D, f: Fonts, o: TextOpt) {
  g.font = `${o.italic ? "italic " : ""}${o.weight ?? 400} ${o.size}px ${o.head ? f.head : f.body}`;
  const ls = (o.track ?? 0) * o.size;
  if ("letterSpacing" in g) (g as unknown as { letterSpacing: string }).letterSpacing = `${ls}px`;
}
export const up = (f: Fonts, s: string, o: { upper?: boolean }) => (o.upper ? s.toLocaleUpperCase(f.locale) : s);

/** draw one line of text, shrinking it (down to 70%) and then cutting it with an ellipsis to fit `max` */
export function text(g: CanvasRenderingContext2D, f: Fonts, s: string, x: number, y: number, o: TextOpt): number {
  s = up(f, s, o);
  let size = o.size;
  setFont(g, f, { ...o, size });
  let w = g.measureText(s).width;
  if (o.max && w > o.max) {
    size = Math.max(o.size * 0.7, (o.size * o.max) / w);
    setFont(g, f, { ...o, size });
    w = g.measureText(s).width;
    if (w > o.max) {
      let lo = 0, hi = s.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (g.measureText(s.slice(0, mid) + "…").width <= o.max) lo = mid;
        else hi = mid - 1;
      }
      s = s.slice(0, lo) + "…";
      w = g.measureText(s).width;
    }
  }
  g.textAlign = o.align ?? "left";
  g.textBaseline = o.base ?? "alphabetic";
  if (o.shadow) {
    g.save();
    g.shadowColor = o.shadow.c;
    g.shadowBlur = o.shadow.blur;
    g.shadowOffsetX = o.shadow.x ?? 0;
    g.shadowOffsetY = o.shadow.y ?? 0;
  }
  if (o.stroke) {
    g.lineWidth = o.stroke.w;
    g.strokeStyle = o.stroke.c;
    g.lineJoin = "round";
    g.strokeText(s, x, y);
  }
  g.fillStyle = o.color ?? "#fff";
  g.fillText(s, x, y);
  if (o.shadow) g.restore();
  if ("letterSpacing" in g) (g as unknown as { letterSpacing: string }).letterSpacing = "0px";
  return w;
}
export function measure(g: CanvasRenderingContext2D, f: Fonts, s: string, o: TextOpt): number {
  setFont(g, f, o);
  const w = g.measureText(up(f, s, o)).width;
  if ("letterSpacing" in g) (g as unknown as { letterSpacing: string }).letterSpacing = "0px";
  return w;
}

/** wrap text into lines no wider than max (words; CJK by character) */
export function wrap(g: CanvasRenderingContext2D, f: Fonts, s: string, max: number, o: TextOpt): string[] {
  setFont(g, f, o);
  const cjk = /[぀-ヿ㐀-鿿]/.test(s);
  const units = cjk ? [...s] : s.split(/(\s+)/);
  const lines: string[] = [];
  let cur = "";
  for (const u of units) {
    const next = cur + u;
    if (cur && g.measureText(next.trim()).width > max) {
      lines.push(cur.trim());
      cur = u.trimStart();
    } else cur = next;
  }
  if (cur.trim()) lines.push(cur.trim());
  if ("letterSpacing" in g) (g as unknown as { letterSpacing: string }).letterSpacing = "0px";
  return lines;
}

// ── shapes ───────────────────────────────────────────────────────────────────
export function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}
export function lin(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
}
export function rad(g: CanvasRenderingContext2D, x: number, y: number, r: number, stops: [number, string][], x0 = x, y0 = y) {
  const gr = g.createRadialGradient(x0, y0, 0, x, y, r);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
}

// ── avatars ──────────────────────────────────────────────────────────────────
const imgs = new Map<string, HTMLImageElement>();
/** an uploaded picture as an image (null until it has loaded) */
export function picture(src: string | undefined): HTMLImageElement | null {
  if (!src) return null;
  let im = imgs.get(src);
  if (!im) {
    im = new Image();
    im.src = src;
    imgs.set(src, im);
  }
  return im.complete && im.naturalWidth ? im : null;
}
export async function loadPictures(srcs: (string | undefined)[]) {
  await Promise.all(
    srcs.filter(Boolean).map(
      (s) =>
        new Promise<void>((res) => {
          const im = imgs.get(s!) ?? new Image();
          imgs.set(s!, im);
          if (im.complete && im.naturalWidth) return res();
          im.onload = () => res();
          im.onerror = () => res();
          if (!im.src) im.src = s!;
        }),
    ),
  );
}
export function initials(name: string, short: string): string {
  const w = name.trim().split(/\s+/).filter(Boolean);
  if (!w.length) return short.slice(0, 3);
  return (w.length > 1 ? [...w[0]][0] + [...w[w.length - 1]][0] : [...w[0]].slice(0, 2).join("")).toLocaleUpperCase();
}
/** a round avatar: the picture, or the initials on the party's colour */
export function avatar(g: CanvasRenderingContext2D, f: Fonts, x: number, y: number, size: number, party: PartyDef, name: string, src?: string) {
  const r = size / 2;
  g.save();
  g.beginPath();
  g.arc(x + r, y + r, r, 0, Math.PI * 2);
  g.clip();
  const im = picture(src);
  if (im) {
    const k = Math.max(size / im.naturalWidth, size / im.naturalHeight);
    g.drawImage(im, x + r - (im.naturalWidth * k) / 2, y + r - (im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k);
  } else {
    g.fillStyle = pc(party);
    g.fillRect(x, y, size, size);
    text(g, f, initials(name, party.short), x + r, y + r + size * 0.02, { size: size * 0.36, weight: 800, align: "center", base: "middle", color: "#fff" });
  }
  g.restore();
}
