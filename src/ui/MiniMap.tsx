// The small maps: the main menu's and the election gallery's thumbnails, and the infobox's world map.
// A dozen or more are on a page at once, so a place's outline is projected once (Mercator, straight
// from its longitudes and latitudes) and a picture is a scale and a shift of it, thinned to the
// picture's pixels, with only the places in the picture drawn; and the pictures are drawn a few at a
// time between frames.
import { useEffect, useRef, type CSSProperties } from "react";
import { ENTITIES } from "../data/base.ts";
import { hasUS, regionPlaces, type Region } from "../data/regions.ts";
import type { Feature, Geometry } from "geojson";
import type { WorldGeoFeature } from "../state/geostore.ts";
import { drawFaces, mapShare, type Face } from "./weekly/faces.ts";
import { useTheme } from "../state/prefs.ts";
import { seaColor, type Theme } from "../theme/themes.ts";

const STATE_IDS = new Set(ENTITIES.filter((e) => e.kind === "state").map((e) => e.id));

/** x0, y0, x1, y1 */
type Box = [number, number, number, number];
interface Shape {
  /** the rings on a Mercator map of scale 1 (x the longitude in radians, y down), one after another */
  xy: Float32Array;
  /** where each ring starts in `xy` (and where the last one ends) */
  at: Int32Array;
  box: Box;
  /** its middle on that map */
  c: [number, number];
  /** its middle in longitude and latitude */
  mid: [number, number];
  /** each of its polygons: its middle in longitude and latitude, and its box on the map */
  parts: { mid: [number, number]; box: Box }[];
  /** its outline thinned to a grid of 2^level */
  paths: Map<number, Path2D>;
}

const RAD = Math.PI / 180;
const empty = (): Box => [Infinity, Infinity, -Infinity, -Infinity];
/** Twice the area and three times the middle, added up edge by edge (holes, wound the other way, take theirs off). */
class Middle {
  a = 0;
  x = 0;
  y = 0;
  edge(x0: number, y0: number, x1: number, y1: number) {
    const k = x0 * y1 - x1 * y0;
    this.a += k;
    this.x += (x0 + x1) * k;
    this.y += (y0 + y1) * k;
  }
  get(box: Box): [number, number] {
    return this.a ? [this.x / (3 * this.a), this.y / (3 * this.a)] : [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
  }
}

const shapes = new WeakMap<object, Shape>();
type Land = Pick<WorldGeoFeature, "geometry">;
function shapeOf(f: Land): Shape {
  const hit = shapes.get(f);
  if (hit) return hit;
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  let n = 0, rings = 0;
  for (const poly of polys) for (const r of poly) {
    n += r.length;
    rings++;
  }
  const xy = new Float32Array(2 * n);
  const at = new Int32Array(rings + 1);
  const box = empty();
  const whole = new Middle();
  // a middle in longitude and latitude is worked out on an equal-area map (y the latitude's sine)
  const land = new Middle();
  const landBox = empty();
  const parts: Shape["parts"] = [];
  const degrees = (m: [number, number]): [number, number] => [m[0] / RAD, Math.asin(Math.max(-1, Math.min(1, m[1]))) / RAD];
  let k = 0, ri = 0;
  for (const poly of polys) {
    const pb = empty(), lb = empty();
    const pm = new Middle();
    for (const r of poly) {
      at[ri++] = 2 * k;
      let px = 0, py = 0, ps = 0;
      r.forEach((ll, i) => {
        const x = ll[0] * RAD;
        const s = Math.sin(Math.max(-85, Math.min(85, ll[1])) * RAD);
        const y = -Math.atanh(s);
        xy[2 * k] = x;
        xy[2 * k + 1] = y;
        k++;
        if (x < pb[0]) pb[0] = x;
        if (y < pb[1]) pb[1] = y;
        if (x > pb[2]) pb[2] = x;
        if (y > pb[3]) pb[3] = y;
        if (s < lb[1]) lb[1] = s;
        if (s > lb[3]) lb[3] = s;
        if (i) {
          whole.edge(px, py, x, y);
          pm.edge(px, ps, x, s);
          land.edge(px, ps, x, s);
        }
        px = x;
        py = y;
        ps = s;
      });
    }
    lb[0] = pb[0];
    lb[2] = pb[2];
    for (const [to, from] of [[box, pb], [landBox, lb]]) {
      to[0] = Math.min(to[0], from[0]);
      to[1] = Math.min(to[1], from[1]);
      to[2] = Math.max(to[2], from[2]);
      to[3] = Math.max(to[3], from[3]);
    }
    parts.push({ mid: degrees(pm.get(lb)), box: pb });
  }
  at[ri] = 2 * k;
  const out: Shape = { xy, at, box, c: whole.get(box), mid: degrees(land.get(landBox)), parts, paths: new Map() };
  shapes.set(f, out);
  return out;
}

/** The outline thinned to a grid of 2^level: points are snapped to it, and one that lands where the
 *  last one did is dropped. (The snapping goes by the point alone, so a border two places share comes
 *  out the same in both and leaves no seam.) Each ring ends with a line back to its start, not
 *  closePath: in Chromium that takes longer the more the path already holds. */
function pathOf(s: Shape, level: number): Path2D {
  const hit = s.paths.get(level);
  if (hit) return hit;
  const p = new Path2D();
  const q = 2 ** level;
  for (let r = 0; r + 1 < s.at.length; r++) {
    let lx = NaN, ly = NaN, x0 = 0, y0 = 0;
    for (let i = s.at[r]; i < s.at[r + 1]; i += 2) {
      const x = Math.round(s.xy[i] / q) * q, y = Math.round(s.xy[i + 1] / q) * q;
      if (x === lx && y === ly) continue;
      if (i === s.at[r]) {
        p.moveTo(x, y);
        x0 = x;
        y0 = y;
      } else p.lineTo(x, y);
      lx = x;
      ly = y;
    }
    p.lineTo(x0, y0);
  }
  s.paths.set(level, p);
  return p;
}

// ── a few pictures at a time ──
const waiting = new Set<() => void>();
let drawing = false;
function drawSoon(go: () => void): () => void {
  waiting.add(go);
  if (!drawing) {
    drawing = true;
    requestAnimationFrame(some);
  }
  return () => waiting.delete(go);
}
function some() {
  const t0 = performance.now();
  for (const go of waiting) {
    waiting.delete(go);
    go();
    if (performance.now() - t0 > 8) break;
  }
  if (waiting.size) requestAnimationFrame(some);
  else drawing = false;
}

interface Props {
  region: Region;
  /** the world's outlines (null while they load) */
  feats: readonly WorldGeoFeature[] | null;
  w?: number;
  h?: number;
  ink?: string;
  sea?: string;
  land?: string;
  outline?: boolean;
  /** names the places itself (a country of the world map) */
  places?: ReadonlySet<string>;
  /** colours each place (a result) */
  fills?: (id: string) => string | undefined;
  /** lines between the places (with `fills`) */
  lines?: string;
  /** each place's figure, where it fits (with `fills`) */
  labels?: (id: string) => string | undefined;
  /** a place painted by its constituencies (with `fills`): each one's land and colour, and the lines between them */
  split?: (id: string) => Split | undefined;
  /** the candidates in front of it (Weekly Elections) */
  faces?: readonly Face[];
}
export interface Split {
  feats: readonly Feature<Geometry>[];
  colours: readonly string[];
  /** a MultiLineString */
  lines: Feature<Geometry>;
}

const grow = (a: Box, b: Box): Box => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
/** a gap still counted as next door: a degree of longitude, on the scale-1 map */
const NEAR = Math.PI / 180;
/** the box round a region's main body, on the scale-1 map */
function mainBody(region: Region, mine: readonly WorldGeoFeature[], feats: readonly WorldGeoFeature[]): Box {
  // the EU and the US are framed on their main body, not their far-off islands and overseas regions
  if (region === "eu") mine = mine.filter((f) => !f.properties.abbr.match(/^FR(GP|MQ|GF|RE|YT)$|^ESCN$/));
  if (region === "usa") mine = mine.filter((f) => !["AK", "HI"].includes(f.properties.abbr));
  let boxes: Box[] = (mine.length ? mine : feats).map((f) => shapeOf(f).box);
  // places far from the middle of the rest (islands, overseas regions) are drawn, not framed
  if (mine.length > 3) {
    const cs = mine.map((f) => shapeOf(f).mid);
    const mx = cs.map((c) => c[0]).sort((a, b) => a - b)[cs.length >> 1];
    const my = cs.map((c) => c[1]).sort((a, b) => a - b)[cs.length >> 1];
    const all = mine.flatMap((f) => shapeOf(f).parts);
    const parts: Box[] = [];
    let far: Box[] = [];
    for (const pt of all) (Math.hypot(pt.mid[0] - mx, pt.mid[1] - my) < 28 ? parts : far).push(pt.box);
    // ... unless they carry straight on from it (the West Coast is as far from the middle as an island)
    let [a0, b0, a1, b1] = parts.reduce(grow, empty());
    for (let more = parts.length > 0; more; ) {
      const next = far.filter((b) => b[0] < a1 + NEAR && b[2] > a0 - NEAR && b[1] < b1 + NEAR && b[3] > b0 - NEAR);
      more = next.length > 0;
      if (!more) break;
      far = far.filter((b) => !next.includes(b));
      parts.push(...next);
      [a0, b0, a1, b1] = next.reduce(grow, [a0, b0, a1, b1] as Box);
    }
    if (parts.length) boxes = parts;
  }
  return boxes.reduce(grow, empty());
}
/** the scale and shift from the scale-1 map to the picture: the main body's box, 6 points in from its edges */
function framed(region: Region, mine: readonly WorldGeoFeature[], feats: readonly WorldGeoFeature[], w: number, h: number): [number, number, number] {
  const [x0, y0, x1, y1] = mainBody(region, mine, feats);
  if (!(Number.isFinite(x0) && x1 > x0 && y1 > y0)) return whole(w, h);
  const W = w - 12, H = h - 12;
  const k = Math.min(W / (x1 - x0), H / (y1 - y0));
  return [k, 6 + (W - k * (x1 + x0)) / 2, 6 + (H - k * (y1 + y0)) / 2];
}
/** How tall a region's main body is for its width: what shape of picture suits it. */
export function tallness(region: Region, feats: readonly WorldGeoFeature[], places?: ReadonlySet<string>): number {
  const ids = places ?? regionPlaces(region);
  const [x0, y0, x1, y1] = mainBody(region, feats.filter((f) => ids.has(f.properties.abbr)), feats);
  return (y1 - y0) / (x1 - x0) || 1;
}
/** the whole world in the picture */
const whole = (w: number, h: number): [number, number, number] => [w / (2 * Math.PI), w / 2, h * 0.62];

function draw(ctx: CanvasRenderingContext2D, dpr: number, th: Theme, { region, feats, w = 240, h = 130, ink, sea, land, outline, places, fills, lines, labels, split, faces }: Props & { feats: readonly WorldGeoFeature[] }) {
  const ids = places ?? (region === "custom" ? new Set<string>() : regionPlaces(region));
  const us = !places && region !== "custom" && hasUS(region);
  const on = (f: WorldGeoFeature) => ids.has(f.properties.abbr) || (us && STATE_IDS.has(f.properties.abbr));
  const [k, tx, ty] = (region === "custom" && !places) || region === "world" ? whole(w, h) : framed(region, feats.filter(on), feats, w, faces?.length ? h * mapShare(w, h) : h);
  // what's in the picture (with room for the lines' width), thinned to about half a pixel
  const seen = [(-tx - 2) / k, (-ty - 2) / k, (w - tx + 2) / k, (h - ty + 2) / k];
  const shown = feats.filter((f) => {
    const b = shapeOf(f).box;
    return b[0] <= seen[2] && b[2] >= seen[0] && b[1] <= seen[3] && b[3] >= seen[1];
  });
  const level = Math.floor(Math.log2(0.6 / (k * dpr)));
  const pathFor = (f: WorldGeoFeature) => pathOf(shapeOf(f), level);
  const joined = (list: WorldGeoFeature[], lv = level) => {
    const p = new Path2D();
    for (const f of list) p.addPath(pathOf(shapeOf(f), lv));
    return p;
  };
  const mine = shown.filter(on);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = sea ?? seaColor(th);
  ctx.fillRect(0, 0, w, h);
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * tx, dpr * ty);
  ctx.fillStyle = land ?? th.map.fadedTile;
  ctx.fill(joined(shown.filter((f) => !on(f))));
  if (!fills) {
    const all = joined(mine);
    if (outline) {
      ctx.strokeStyle = ink ?? th.c.ink;
      ctx.lineWidth = 1 / k;
      ctx.stroke(all);
    } else {
      ctx.fillStyle = ink ?? th.c.focus;
      ctx.fill(all);
      // a shade fuller, so small islands show (a line costs far more to draw than a fill: thinner points do)
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 0.7 / k;
      ctx.stroke(joined(mine, level + 1));
    }
    return;
  }
  for (const f of mine) {
    const p = pathFor(f);
    ctx.fillStyle = ctx.strokeStyle = fills(f.properties.abbr) ?? th.map.fadedTile;
    ctx.lineWidth = 0.5 / k;
    ctx.fill(p);
    ctx.stroke(p);
    // its constituencies, inside its own outline (theirs run a little out over the sea)
    const s = split?.(f.properties.abbr);
    if (!s) continue;
    ctx.save();
    ctx.clip(p);
    const byColour = new Map<string, Path2D>();
    s.feats.forEach((x, i) => {
      const b = shapeOf(x as Land).box;
      if (b[0] > seen[2] || b[2] < seen[0] || b[1] > seen[3] || b[3] < seen[1]) return;
      (byColour.get(s.colours[i]) ?? byColour.set(s.colours[i], new Path2D()).get(s.colours[i])!).addPath(pathOf(shapeOf(x as Land), level));
    });
    for (const [c, path] of byColour) {
      ctx.fillStyle = c;
      ctx.fill(path);
    }
    if (lines) {
      const path = new Path2D();
      for (const l of (s.lines.geometry as { coordinates: number[][][] }).coordinates)
        l.forEach((ll, i) => {
          const y = -Math.atanh(Math.sin(ll[1] * RAD));
          if (i) path.lineTo(ll[0] * RAD, y);
          else path.moveTo(ll[0] * RAD, y);
        });
      ctx.strokeStyle = lines;
      ctx.lineWidth = 0.3 / k;
      ctx.stroke(path);
    }
    ctx.restore();
  }
  // the lines between places, then each place's figure where it fits (an infobox's map)
  if (lines) {
    ctx.strokeStyle = lines;
    ctx.lineWidth = 0.7 / k;
    ctx.lineJoin = "round";
    ctx.stroke(joined(mine));
  }
  if (!labels) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const f of mine) {
    const txt = labels(f.properties.abbr);
    if (!txt) continue;
    const { box, c } = shapeOf(f);
    const room = Math.min(box[2] - box[0], box[3] - box[1]) * k;
    if (room < 13) continue;
    const hex = (fills(f.properties.abbr) ?? "#888").replace("#", "");
    const n = Number.parseInt(hex.length === 3 ? [...hex].map((x) => x + x).join("") : hex.slice(0, 6), 16);
    const light = Number.isFinite(n) && 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) > 160;
    ctx.font = `700 ${Math.min(11, Math.max(8, Math.floor(room * 0.32)))}px Helvetica, Arial, sans-serif`;
    ctx.fillStyle = light ? "#202122" : "#ffffff";
    ctx.fillText(txt, c[0] * k + tx, c[1] * k + ty);
  }
}

// the main menu shows some pictures more than once (the three whole-world maps): drawn once, then copied
const drawnAs = new WeakMap<HTMLCanvasElement, string>();
const pictures = new Map<string, HTMLCanvasElement>();
function drawOrCopy(c: HTMLCanvasElement, key: string | null, go: (ctx: CanvasRenderingContext2D) => void) {
  const ctx = c.getContext("2d");
  if (!ctx) return;
  // (some themes' pages show through the sea)
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, c.width, c.height);
  const same = key ? pictures.get(key) : undefined;
  if (same && same !== c && drawnAs.get(same) === key) ctx.drawImage(same, 0, 0);
  else go(ctx);
  drawnAs.set(c, key ?? "");
  if (!key) return;
  if (pictures.size > 12) pictures.clear();
  pictures.set(key, c);
}

/** A picture of a region: its places in the theme's accent (or `ink`), framed on them, the rest of the land faint. */
export function MiniMap(props: Props) {
  const { region, feats, w = 240, h = 130, ink, sea, land, outline, places, fills, lines, labels, split, faces } = props;
  const cv = useRef<HTMLCanvasElement>(null);
  const th = useTheme();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  useEffect(() => {
    if (!feats) return;
    return drawSoon(() => {
      if (!cv.current) return;
      const key = fills || places || region === "custom" ? null : [region, w, h, dpr, th.id, th.dark, ink, sea, land, outline].join("|");
      drawOrCopy(cv.current, key, (ctx) => {
        draw(ctx, dpr, th, { ...props, feats });
        if (faces) drawFaces(ctx, dpr, faces, w, h);
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feats, region, th, w, h, dpr, ink, sea, land, outline, places, fills, lines, labels, split, faces]);
  return <canvas ref={cv} width={w * dpr} height={h * dpr} className="mm-pic" aria-hidden="true" style={{ "--w": `${w}px` } as CSSProperties} />;
}
