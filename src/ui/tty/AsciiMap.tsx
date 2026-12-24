// The Terminal theme's map, drawn in plain ASCII: every place is filled with characters, # for a
// wide margin, then % and +, down to : for a close one, in the console colour nearest its winner's,
// with its two-letter code written over it. The map is drawn into a hidden canvas one colour per place
// and read back one character cell at a time, so it fits whatever size the pane is.
import { useEffect, useMemo, useRef, useState } from "react";
import { regionOf, regionPlaces } from "../../data/regions.ts";
import type { EntityResult, RunResult, Settings } from "../../engine/types.ts";
import { useGeo } from "../../state/geostore.ts";
import { EXP_BY_ID } from "../GeoMap.tsx";
import { useLoadPlaces } from "../loadPlaces.ts";
import { fitFrame, placeBox, statePath } from "../night/maps.ts";
import { regionBox, regionFit, regionMap, regionPath, usesRegion } from "../night/region.ts";
import { vgaPair } from "../../theme/themes.ts";
import { t } from "../../i18n/core.ts";

/** The Terminal theme shows only ASCII: symbols are swapped for plain-character spellings (letters
 *  in other alphabets stay, since they are the language itself). */
export function ascii(s: string): string {
  return s
    .replace(/[·•]/g, "-")
    .replace(/[—–−]/g, "-")
    .replace(/…/g, "...")
    .replace(/[✓✔]/g, "*")
    .replace(/↑/g, "Up")
    .replace(/↓/g, "Down")
    .replace(/≥/g, ">=")
    .replace(/≤/g, "<=")
    .replace(/[‘’‚]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/×/g, "x")
    .replace(/[█▓▒░]/g, "#")
    .replace(/[┤├│┃]/g, "|")
    .replace(/\u00a0/g, " ");
}

/** a cell: the place there (or -1), and what to print */
interface Cell {
  i: number;
  ch: string;
  fg: string;
  bg?: string;
}
/** plain ASCII only, densest for the widest margins */
export const BLOCK = (margin: number) => (margin >= 0.2 ? "#" : margin >= 0.1 ? "%" : margin >= 0.05 ? "+" : ":");

/** who carried a place (most seats, then most votes) and by how much (vote share) */
export function lead(e: EntityResult): { j: number; margin: number } {
  let j = -1;
  e.seats.forEach((v, k) => (j < 0 || v > e.seats[j] || (v === e.seats[j] && e.shares[k] > e.shares[j]) ? (j = k) : 0));
  const sorted = [...e.shares].sort((a, b) => b - a);
  return { j, margin: ((sorted[0] ?? 0) - (sorted[1] ?? 0)) / 100 };
}

function raster(run: RunResult, cols: number, rows: number, s: Settings, zoom: string | null, aspect: number, hidden = false): Cell[][] {
  // a cell is as tall, for its width, as the font's characters are
  const CW = 4;
  const CH = Math.max(4, Math.round(4 * aspect));
  const W = cols * CW;
  const H = rows * CH;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const g = cv.getContext("2d", { willReadFrequently: true });
  if (!g) return [];
  const ents = run.entities;
  const expanded = !!s.expanded;
  // any map but the US's own (and the 3.5 Expanded one) is Election night's: it has the world's outlines
  const rm = usesRegion(s) ? regionMap(s) : null;
  if (!rm && usesRegion(s)) return [];
  // where the map sits: the whole country, or one place with a little room around it
  let tf = rm ? regionFit(rm, W, H) : fitFrame(W, H, expanded);
  if (zoom) {
    const b = rm ? regionBox(rm, zoom) : placeBox(zoom, expanded);
    if (b) {
      const pad = Math.max(b[2] - b[0], b[3] - b[1]) * 0.12;
      const [x0, y0, x1, y1] = [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad];
      const k = Math.min(W / (x1 - x0), H / (y1 - y0));
      tf = { s: k, ox: (W - (x1 - x0) * k) / 2 - x0 * k, oy: (H - (y1 - y0) * k) / 2 - y0 * k };
    }
  }
  g.setTransform(tf.s, 0, 0, tf.s, tf.ox, tf.oy);
  // one colour per place, spread out so a blend along a border never reads as some other place
  const rgb = (i: number): [number, number, number] => [((i + 1) * 53) % 256, ((i + 1) * 97) % 256, 200 + ((i + 1) % 7) * 7];
  const lookup = new Map<number, number>();
  ents.forEach((_, i) => {
    const [r, gg, b] = rgb(i);
    lookup.set((r << 16) | (gg << 8) | b, i);
  });
  const code = (i: number) => `rgb(${rgb(i).join(",")})`;
  ents.forEach((e, i) => {
    const ex = expanded && !rm ? EXP_BY_ID.get(e.id) : undefined;
    // statePath takes the place's id (it follows edited borders), not its FIPS code
    const p = rm ? regionPath(rm, e.id) : ex ? ex.path : statePath(e.id);
    if (!p) return;
    g.fillStyle = code(i);
    g.fill(p);
  });
  const px = g.getImageData(0, 0, W, H).data;
  const at = (x: number, y: number) => {
    const o = (y * W + x) * 4;
    if (px[o + 3] < 250) return -1;
    return lookup.get((px[o] << 16) | (px[o + 1] << 8) | px[o + 2]) ?? -1;
  };
  const info = ents.map(lead);
  const grid: Cell[][] = [];
  const cellsOf = new Map<number, [number, number][]>();
  for (let r = 0; r < rows; r++) {
    const line: Cell[] = [];
    for (let c = 0; c < cols; c++) {
      // the middle of the cell, or a neighbour pixel if the middle falls on a border
      let i = at(c * CW + 2, r * CH + 4);
      if (i < 0) i = at(c * CW + 1, r * CH + 3);
      if (i < 0) i = at(c * CW + 3, r * CH + 5);
      if (i < 0) {
        line.push({ i: -1, ch: " ", fg: "" });
        continue;
      }
      // Mystery: the shapes without the results
      // real-time election night: a place whose polls are still open has no result yet
      const open = ents[i].live === "open";
      const { j, margin } = hidden || open ? { j: -1, margin: 0 } : info[i];
      // the bright console colour always (the dim blue would vanish into the blue screen); the
      // block character carries the margin
      const fg = j >= 0 ? vgaPair(run.parties[j].color)[0] : "#aaaaaa";
      line.push({ i, ch: hidden ? "?" : open ? "." : BLOCK(margin), fg });
      (cellsOf.get(i) ?? cellsOf.set(i, []).get(i)!).push([r, c]);
    }
    grid.push(line);
  }
  // the place codes, in the middle of each place that has room for them
  for (const [i, cells] of cellsOf) {
    const id = ents[i].id;
    // (a region's code starts with its country's: DEBY is BY)
    const label = id.length <= 3 ? id : id.slice(2, 5);
    if (cells.length < label.length + 1) continue;
    const r = Math.round(cells.reduce((a, x) => a + x[0], 0) / cells.length);
    const c0 = Math.round(cells.reduce((a, x) => a + x[1], 0) / cells.length - label.length / 2);
    if (![...label].every((_, k) => grid[r]?.[c0 + k]?.i === i)) continue;
    const fg = grid[r][c0].fg;
    [...label].forEach((ch, k) => (grid[r][c0 + k] = { i, ch, fg: "#000000", bg: fg }));
  }
  return grid;
}

export default function AsciiMap({ run, settings, zoom, onPick, hidden = false }: { run: RunResult; settings: Settings; zoom: string | null; onPick: (id: string) => void; hidden?: boolean }) {
  const g = useGeo();
  const region = regionOf(settings);
  const places = useMemo(() => (region === "usa" ? null : [...regionPlaces(region)]), [region, settings.customPlaces]);
  useLoadPlaces(places);
  const box = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState({ cols: 80, rows: 30, cw: 10, ch: 20 });
  const [hover, setHover] = useState<number>(-1);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const p = probe.current?.getBoundingClientRect();
      const cw = p && p.width ? p.width / 10 : 10;
      const ch = p && p.height ? p.height : 20;
      setSize({ cols: Math.max(30, Math.floor(el.clientWidth / cw) - 1), rows: Math.max(10, Math.floor(el.clientHeight / ch) - 2), cw, ch });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const grid = useMemo(() => (g.status === "ready" ? raster(run, size.cols, size.rows, settings, zoom, size.ch / size.cw, hidden) : []), [hidden, run, size.cols, size.rows, size.ch, size.cw, settings, zoom, g.status, g.version]);
  const cellAt = (ev: { clientX: number; clientY: number; currentTarget: HTMLElement }) => {
    const r = ev.currentTarget.getBoundingClientRect();
    const c = Math.floor((ev.clientX - r.left) / size.cw);
    const w = Math.floor((ev.clientY - r.top) / size.ch);
    return grid[w]?.[c]?.i ?? -1;
  };
  const hov = hover >= 0 ? run.entities[hover] : null;
  const hl = hov && !hidden && hov.live !== "open" ? lead(hov) : null;
  return (
    <div className="tty-mapbox" ref={box}>
      <span className="tty-map-text tty-probe" ref={probe} aria-hidden="true">MMMMMMMMMM</span>
      {g.status !== "ready" ? (
        <pre className="tty-map-text">{t("map.loadingCounties")}</pre>
      ) : (
        <pre
          className="tty-map-text"
          role="img"
          aria-label={t("map.region")}
          onMouseMove={(e) => setHover(cellAt(e))}
          onMouseLeave={() => setHover(-1)}
          onClick={(e) => {
            const i = cellAt(e);
            if (i >= 0) onPick(run.entities[i].id);
          }}
        >
          {grid.map((line, r) => (
            <div key={r} className="tty-map-row">
              {runs(line).map((s, k) => (
                <span key={k} style={{ color: s.fg || undefined, background: s.bg }}>{s.text}</span>
              ))}
            </div>
          ))}
        </pre>
      )}
      <div className="tty-map-status">
        {ascii(hov && hl ? `${hov.id} ${hov.name}: ${hl.j >= 0 ? run.parties[hl.j].short : "-"} +${(hl.margin * 100).toFixed(1)}  (${hov.total})` : hov && hidden ? `${hov.id} ${hov.name}: ?` : hov ? `${hov.id} ${hov.name}: -` : t("tty.mapHint"))}
      </div>
    </div>
  );
}

/** neighbouring cells printed alike, merged into one span (nothing lights up under the pointer) */
function runs(line: Cell[]) {
  const out: { text: string; fg: string; bg?: string }[] = [];
  for (const c of line) {
    const fg = c.fg;
    const last = out[out.length - 1];
    if (last && last.fg === fg && last.bg === c.bg) last.text += c.ch;
    else out.push({ text: c.ch, fg, bg: c.bg });
  }
  return out;
}
