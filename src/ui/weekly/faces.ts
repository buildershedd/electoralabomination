// This week's candidates on the main menu's Weekly Elections card: their pictures, drawn over its map.
import { initials } from "../../engine/weekly.ts";
import { weeklyUrl, type PublicCandidate } from "../../state/weekly.ts";

export interface Face {
  /** null where there is no picture, or it couldn't be had: the initials stand in */
  img: HTMLImageElement | null;
  initials: string;
  color: string;
}

/** a card has room for this many */
const MOST = 6;
/** Every nominee; of a primary's crowd, some of them, drawn afresh each time so that none is always left out. */
export function facesOf(all: readonly PublicCandidate[]): Promise<Face[]> {
  const some = all.length > MOST ? all.map((c) => [Math.random(), c] as const).sort((a, b) => a[0] - b[0]).slice(0, MOST).map((x) => x[1]) : all;
  return Promise.all(
    some.map(async (c) => {
      const face: Face = { img: null, initials: initials(c.name, c.partyShort), color: c.color };
      if (!c.pic) return face;
      const img = new Image();
      img.src = weeklyUrl(c.pic);
      await img.decode().then(() => (face.img = img), () => {});
      return face;
    }),
  );
}

/** a picture over a box as `object-fit: cover` has it */
function cover(ctx: CanvasRenderingContext2D, f: Face, x: number, y: number, w: number, h: number) {
  if (f.img) {
    const { naturalWidth: iw, naturalHeight: ih } = f.img;
    const k = Math.max(w / iw, h / ih);
    ctx.drawImage(f.img, (iw - w / k) / 2, (ih - h / k) / 2, w / k, h / k, x, y, w, h);
    return;
  }
  ctx.fillStyle = f.color;
  ctx.fillRect(x, y, w, h);
  const n = Number.parseInt(f.color.slice(1), 16);
  ctx.fillStyle = 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) > 150 ? "#111" : "#fff";
  ctx.font = `700 ${Math.min(w, h) * 0.42}px Helvetica, Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(f.initials, x + w / 2, y + h / 2);
}

/** how much of the picture's height is left to the map above the faces */
export const mapShare = (w: number, h: number) => (w < 100 ? 1 : h > w ? 0.7 : 0.8);

/** The candidates in a row along the foot of the map, each ringed in the party's colour. In a small picture they
 *  fill it, tiled; a list's icon is too small for any. */
export function drawFaces(ctx: CanvasRenderingContext2D, dpr: number, faces: readonly Face[], w: number, h: number) {
  const n = faces.length;
  if (!n || w < 48) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (w < 100) {
    const top = n > 3 ? Math.ceil(n / 2) : n;
    const rows = n > top ? 2 : 1;
    faces.forEach((f, i) => {
      const row = i < top ? 0 : 1;
      const cells = row ? n - top : top;
      const cw = w / cells;
      const x = (row ? i - top : i) * cw;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, (row * h) / rows, cw, h / rows);
      ctx.clip();
      cover(ctx, f, x, (row * h) / rows, cw, h / rows);
      ctx.restore();
    });
    return;
  }
  // (each overlaps the one before it a little; a tall picture takes them in two rows)
  const rows = h > w && n > 3 ? 2 : 1;
  const per = Math.ceil(n / rows);
  const step = 0.86;
  const d = Math.min((w * 0.94) / (1 + (per - 1) * step), (h * 0.5) / (rows === 2 ? 1.3 : 1));
  const ring = Math.max(1.5, d * 0.06);
  faces.forEach((f, i) => {
    const row = Math.floor(i / per);
    const count = Math.min(per, n - row * per);
    const wide = d * (1 + (count - 1) * step);
    const cx = (w - wide) / 2 + d / 2 + (i % per) * d * step;
    const cy = h - h * 0.05 - d / 2 - (rows - 1 - row) * d * 0.92;
    const disc = (r: number, c: string) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 2 * Math.PI);
      ctx.fill();
    };
    disc(d / 2, "#fff");
    disc(d / 2 - ring * 0.4, f.color);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, d / 2 - ring * 1.4, 0, 2 * Math.PI);
    ctx.clip();
    cover(ctx, f, cx - d / 2, cy - d / 2, d, d);
    ctx.restore();
  });
}
