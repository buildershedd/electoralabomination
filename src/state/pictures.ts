// Uploaded pictures: candidates, party symbols, and the broadcast's logo and presenters.
// Kept in this browser, and also stored on the server under an id the share link carries,
// so opening that link loads the same images.
import { useSyncExternalStore } from "react";
import { registerResettable, setPicturePack } from "./store.ts";
import { loadPicturePack, savePicturePack } from "./packs.functions.ts";

const KEY = "ea-pictures";
let pics: Record<string, string> = {};
const subs = new Set<() => void>();
/** Read saved pictures after the page is in the browser (not during server render). */
export function loadPictures() {
  if (typeof localStorage === "undefined") return;
  try {
    pics = JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    pics = {};
  }
  subs.forEach((f) => f());
}
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(pics));
  } catch {
    /* storage full or unavailable: the picture stays for this visit */
  }
  subs.forEach((f) => f());
  scheduleUpload();
};

export const picKey = (party: string, role: "pres" | "vp" | "sym" | "lead") => `${party}:${role}`;
/** the infobox's flag, when the user has set their own */
export const FLAG_PIC = "ib:flag";
/** the broadcast's own pictures: the network logo, and each presenter's picture and how it's used */
export const NB_LOGO = "nb:logo";
export const nbPic = (who: number) => `nb:p${who}`;
export const nbMode = (who: number) => `nb:m${who}`;
export const usePictures = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => pics,
    () => pics,
  );

export const getPictures = () => pics;
/** Swap in a whole set of pictures (opening a scenario file). */
export function replacePictures(next: Record<string, string>) {
  pics = { ...next };
  save();
}

registerResettable({
  snapshot: () => pics,
  clear: () => replacePictures({}),
  restore: (snap) => replacePictures(snap as Record<string, string>),
});

export function setPicture(key: string, url: string | null) {
  pics = { ...pics };
  if (url) pics[key] = url;
  else delete pics[key];
  save();
}

/** The picture id on the current address, if this page was opened from a share link. */
export function packIdFromHash(): string {
  if (typeof location === "undefined") return "";
  const h = location.hash.slice(1);
  const parts = h.split("~");
  const i = parts.indexOf("p");
  let id = i >= 0 ? (parts[i + 1] ?? "").split("-")[0] : "";
  if (!id) id = h.match(/-p-([a-z2-7]{8,32})$/)?.[1] ?? "";
  return /^[A-Za-z0-9_-]{8,32}$/.test(id) ? id : "";
}

let uploadTimer: ReturnType<typeof setTimeout> | undefined;
let inflight: Promise<void> | null = null;
let queued = false;

function scheduleUpload() {
  if (typeof window === "undefined") return;
  clearTimeout(uploadTimer);
  uploadTimer = setTimeout(() => {
    void kickUpload();
  }, 500);
}

async function uploadPack() {
  const body = pics;
  if (!Object.keys(body).length) {
    setPicturePack("");
    return;
  }
  try {
    const { id } = await savePicturePack({ data: { pics: body } });
    setPicturePack(id);
  } catch {
    /* the pictures stay in this browser; the link just won't carry them */
  }
}

function kickUpload(): Promise<void> {
  if (inflight) {
    queued = true;
    return inflight.then(() => (queued ? kickUpload() : undefined));
  }
  queued = false;
  inflight = uploadPack().finally(() => {
    inflight = null;
  });
  return inflight.then(() => (queued ? kickUpload() : undefined));
}

/** Finish saving pictures so a share link copied right away still carries them. */
export function whenPicturesReady(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  clearTimeout(uploadTimer);
  return kickUpload();
}

/** If the address names a picture pack, load it (and keep that id on the link). */
export function loadSharedPictures() {
  const id = packIdFromHash();
  if (!id) {
    if (Object.keys(pics).length) scheduleUpload();
    return;
  }
  setPicturePack(id);
  void loadPicturePack({ data: id }).then((res) => {
    if (!res.pics || packIdFromHash() !== id) return;
    pics = res.pics;
    try {
      localStorage.setItem(KEY, JSON.stringify(pics));
    } catch {
      /* still shown for this visit */
    }
    subs.forEach((f) => f());
  });
}

/** the smallest image format this browser can write that keeps transparency (WebP, else PNG) */
function alphaFormat(): string {
  const c = document.createElement("canvas");
  c.width = c.height = 2;
  return c.toDataURL("image/webp").startsWith("data:image/webp") ? "image/webp" : "image/png";
}

/** Read a picture keeping its shape and transparency, at most `max` pixels on its long side. */
export function shrinkFigure(file: File, max = 280): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      // opaque pictures are smaller as JPEG
      const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
      let clear = false;
      for (let i = 3; i < d.length; i += 4 * 7)
        if (d[i] < 250) {
          clear = true;
          break;
        }
      const fmt = clear ? alphaFormat() : "image/jpeg";
      resolve(c.toDataURL(fmt, 0.8));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("not an image"));
    };
    img.src = url;
  });
}

/** Read an image file, crop it to the centre square and shrink it to size × size. */
/** An image cut down to fit `max` px on its longer side, its shape kept (a flag). */
export function fitImage(file: File, max = 320): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/png"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("not an image"));
    };
    img.src = url;
  });
}

export function shrinkImage(file: File, size = 160): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const g = c.getContext("2d")!;
      const s = Math.min(img.naturalWidth, img.naturalHeight);
      // faces sit high in most portraits: crop nearer the top
      const sx = (img.naturalWidth - s) / 2;
      const sy = Math.max(0, (img.naturalHeight - s) * 0.25);
      g.drawImage(img, sx, sy, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.84));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("not an image"));
    };
    img.src = url;
  });
}

/**
 * Turn a logo or symbol into a one-colour shape: a white image whose transparency carries the shape,
 * so it can be filled with any party colour (CSS mask). Transparent PNGs keep their own outline;
 * otherwise the background is read from the edges and whatever stands out from it becomes the shape.
 */
export function symbolMask(file: File, size = 128): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const g = c.getContext("2d", { willReadFrequently: true })!;
      const k = Math.min(size / img.naturalWidth, size / img.naturalHeight) * 0.92;
      const w = img.naturalWidth * k;
      const h = img.naturalHeight * k;
      g.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      URL.revokeObjectURL(url);
      const d = g.getImageData(0, 0, size, size);
      const px = d.data;
      const n = size * size;
      const lum = new Float32Array(n);
      for (let i = 0; i < n; i++) lum[i] = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255;
      // the drawn area (the canvas around it is empty padding, not the image's own transparency)
      const x0 = Math.ceil((size - w) / 2) + 1;
      const y0 = Math.ceil((size - h) / 2) + 1;
      const x1 = Math.floor((size + w) / 2) - 2;
      const y1 = Math.floor((size + h) / 2) - 2;
      let transparent = 0;
      let inside = 0;
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          inside++;
          if (px[(y * size + x) * 4 + 3] < 200) transparent++;
        }
      const useAlpha = transparent > inside * 0.08;
      // background brightness from the image's own edge
      let bg = 0;
      let cnt = 0;
      for (let x = x0; x <= x1; x++)
        for (const y of [y0, y1]) {
          bg += lum[y * size + x];
          cnt++;
        }
      for (let y = y0; y <= y1; y++)
        for (const x of [x0, x1]) {
          bg += lum[y * size + x];
          cnt++;
        }
      bg /= Math.max(1, cnt);
      let far = 0;
      for (let i = 0; i < n; i++) if (px[i * 4 + 3] > 0) far = Math.max(far, Math.abs(lum[i] - bg));
      const smooth = (a: number, b: number, x: number) => {
        const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
        return t * t * (3 - 2 * t);
      };
      const mask = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const a0 = px[i * 4 + 3] / 255;
        mask[i] = useAlpha ? a0 : a0 * smooth(0.18, 0.62, far > 0.05 ? Math.abs(lum[i] - bg) / far : 0);
      }
      // A filled disc (a badge with the mark drawn on it) would otherwise become a plain circle.
      // Keep the mark: the pixels that aren't the disc's own colour.
      let minX = size, minY = size, maxX = 0, maxY = 0, ink = 0;
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++)
          if (mask[y * size + x] > 0.15) {
            ink++;
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
      if (ink > 40) {
        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        let inside = 0, filled = 0;
        for (let y = minY; y <= maxY; y += 2)
          for (let x = minX; x <= maxX; x += 2) {
            const dx = (x - cx) / (bw / 2);
            const dy = (y - cy) / (bh / 2);
            if (dx * dx + dy * dy > 1) continue;
            inside++;
            if (mask[y * size + x] > 0.15) filled++;
          }
        const fill = filled / Math.max(1, inside);
        if (fill > 0.88 && bw / bh > 0.75 && bw / bh < 1.35) {
          const bins = new Map<number, number>();
          for (let y = minY; y <= maxY; y++)
            for (let x = minX; x <= maxX; x++) {
              const i = (y * size + x) * 4;
              if (px[i + 3] < 180) continue;
              const key = ((px[i] >> 3) << 16) | ((px[i + 1] >> 3) << 8) | (px[i + 2] >> 3);
              bins.set(key, (bins.get(key) ?? 0) + 1);
            }
          let dom = 0, best = 0;
          for (const [k, v] of bins) if (v > best) { best = v; dom = k; }
          const dr = (dom >> 16) << 3, dg = ((dom >> 8) & 255) << 3, db = (dom & 255) << 3;
          const sym = new Uint8Array(n);
          let nsym = 0, rim = 0;
          const R = Math.min(bw, bh) / 2;
          for (let y = 0; y < size; y++)
            for (let x = 0; x < size; x++) {
              const i = (y * size + x) * 4;
              if (px[i + 3] < 180) continue;
              const dist = Math.hypot(px[i] - dr, px[i + 1] - dg, px[i + 2] - db);
              if (dist <= 55) continue;
              sym[y * size + x] = 1;
              nsym++;
              if (Math.hypot(x - cx, y - cy) > R * 0.78) rim++;
            }
          if (nsym > 120 && nsym < n * 0.5 && rim / nsym < 0.65) for (let i = 0; i < n; i++) mask[i] = sym[i];
        }
      }
      for (let i = 0; i < n; i++) {
        px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 255;
        px[i * 4 + 3] = Math.round(mask[i] * 255);
      }
      g.putImageData(d, 0, 0);
      resolve(c.toDataURL("image/png"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("not an image"));
    };
    img.src = url;
  });
}
