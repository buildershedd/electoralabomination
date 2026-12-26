import type { Area, DistrictResult, EntityResult, PartyDef, RunResult, Settings } from "../engine/types.ts";
import type { GeoData } from "../engine/geo.ts";
import { withTickets } from "../engine/tickets.ts";
import { ENTITIES } from "../data/base.ts";
import EXPANDED_MAP from "../data/expandedMap.json";
import { WORLD_PLACES } from "../data/world.ts";
import { sim } from "./context.ts";
import type { MapItem, Rect } from "./MapView.tsx";
import { mix, stripes } from "./mapdraw.ts";
import { colorOf, fmt, num, pct } from "./util.ts";
import { t } from "../i18n/core.ts";
import { useTheme } from "../state/prefs.ts";
import { leadIn } from "../engine/ballots.ts";
import { ARCH, vgaPair, type Theme } from "../theme/themes.ts";
/** Canada's provinces and territories: their units carry real poll results (2021) */
export const FRAME: Rect = [0, 0, 975, 610];
const ID_TO_FIPS = new Map(ENTITIES.filter((e) => e.fips).map((e) => [e.id, e.fips!])); // the open state's districts or precincts

export const bgTile = (th: Theme) => th.c.tile;

/** Election night: a close win goes to the logo's violet, on its winner's side of it; other colours to the ground */
const archShade = (c: string, sure: number, th: Theme) => (c === ARCH.blue || c === ARCH.red ? mix(c, ARCH.violet, 0.45 + 0.55 * sure) : mix(c, bgTile(th), 0.7 + 0.3 * sure));

export function marginShade(p: PartyDef, margin: number, th: Theme) {
  // the console palette has two shades per colour: bright for a clear lead, dim for a close one
  if (th.vga) return vgaPair(p.color)[margin >= 0.12 ? 0 : 1];
  if (th.id === "night") return archShade(colorOf(p, th.dark), Math.min(1, margin / 0.2), th);
  return mix(colorOf(p, th.dark), bgTile(th), 0.3 + 0.7 * Math.min(1, margin / 0.35));
}

/** A district by its winner and margin; in the average of many runs, by how surely it is won: pale at even odds. */
export const districtShade = (d: DistrictResult, parties: PartyDef[], th: Theme) =>
  marginShade(parties[d.winner], d.area ? (0.35 * d.area.seats[d.winner]) / d.area.members.length : d.odds === undefined ? d.margin : Math.max(0, d.odds * 2 - 1) * 0.35, th);
/** "3 Dem, 2 GOP": the seats of an area under the single transferable vote */
export const areaSeats = (a: Area, parties: PartyDef[]) => a.seats.map((n, j) => ({ n, j })).filter((x) => x.n > 0).sort((x, y) => y.n - x.n).map((x) => `${fmt(x.n)} ${parties[x.j].short}`).join(", ");

/** Colour a rolled-up share vector the same way a precinct is coloured. */
export function shadeShares(s: ArrayLike<number>, parties: PartyDef[], th: Theme): MapItem["fill"] {
  let win = 0;
  let top = -1;
  let second = 0;
  for (let j = 0; j < s.length; j++) {
    const x = s[j];
    if (x > top) {
      second = Math.max(second, top);
      top = x;
      win = j;
    } else if (x > second) second = x;
  }
  if (top <= 0) return bgTile(th);
  return marginShade(parties[win], Math.max(0, top - second), th);
}

/** Population-weighted (turnout, else people) mean of member units' shares. */
export function rollShares(votes: ArrayLike<number>, pop: ArrayLike<number>, src: Float64Array, members: number[], P: number): Float64Array {
  const out = new Float64Array(P);
  let w = 0;
  const n = P > 0 ? src.length / P : 0;
  for (const i of members) {
    if (i < 0 || i >= n) continue;
    const wt = votes[i] || pop[i] || 1;
    w += wt;
    const o = i * P;
    for (let j = 0; j < P; j++) out[j] += src[o + j] * wt;
  }
  if (w > 0) for (let j = 0; j < P; j++) out[j] /= w;
  return out;
}

/** People in these units, and their ballots once the precinct count is in (not the historical turnout weight). */
export function rollAbs(
  us: { s: Float64Array; w: Float64Array; counted: boolean },
  pop: ArrayLike<number>,
  members: number[],
  P: number,
): { pop: number; cast: number; votes: Float64Array | null } {
  let people = 0;
  let cast = 0;
  const votes = us.counted ? new Float64Array(P) : null;
  const n = us.w.length;
  for (const i of members) {
    if (i < 0 || i >= n) continue;
    people += pop[i] || 0;
    if (!votes) continue;
    const w = us.w[i] || 0;
    cast += w;
    const o = i * P;
    for (let j = 0; j < P; j++) votes[j] += us.s[o + j] * w;
  }
  return { pop: people, cast, votes };
}

export function kindLabel(k: "r" | "s" | "u"): string {
  return t(k === "u" ? "gm.urban" : k === "s" ? "gm.suburban" : "gm.rural");
}

export const byMargin = (th: Theme) => th.id === "night" || th.layout === "neo";
/** a colour by how sure the win is, 0 to 1 */
export const sureShade = (p: PartyDef, sure: number, th: Theme) =>
  th.vga ? vgaPair(p.color)[sure > 0.5 ? 0 : 1] : th.id === "night" ? archShade(colorOf(p, th.dark), sure, th) : mix(colorOf(p, th.dark), bgTile(th), 0.38 + 0.62 * sure);

export function entityFill(r: EntityResult | undefined, parties: PartyDef[], th: Theme) {
  if (!r || r.total === 0 || r.live === "open") return bgTile(th);
  if (r.plurality < 0) {
    const cols = r.tiedParties.map((j) => colorOf(parties[j], th.dark));
    return (g: CanvasRenderingContext2D) => stripes(g, cols.length ? cols : ["#999"], 3);
  }
  // (in the average of many runs, a place that goes whole to its winner is as pale as it was unsure)
  const share = Math.min(r.seats[r.plurality] / r.total, r.odds ?? 1);
  if (th.vga) return vgaPair(parties[r.plurality].color)[share >= 0.75 ? 0 : 1];
  // Neo sets its places in an arch by how safe they are, and its map says the same: a whole win by its margin
  if (byMargin(th)) return sureShade(parties[r.plurality], share < 0.999 ? Math.max(0, (share - 0.5) / 0.5) : Math.min(1, leadIn(r).margin / 0.2), th);
  return mix(colorOf(parties[r.plurality], th.dark), bgTile(th), 0.38 + 0.62 * Math.min(1, Math.max(0, (share - 0.5) / 0.5)));
}

/** Current-scenario shares for every county (fractions), plus plurality index and margin, by each county's own ideology. */
type CountyResult = { s: number[]; w: number; win: number; margin: number; ballots?: number };
/** A county's results, and for counties split between states by moved precincts, each state's part. */
export function allCountyResults(geo: GeoData, run: RunResult, s: Settings): Map<number, CountyResult> & { split?: Map<number, { state: string; r: CountyResult }[]> } {
  const out: Map<number, CountyResult> & { split?: Map<number, { state: string; r: CountyResult }[]> } = new Map();
  const parts = new Map<number, { state: string; r: CountyResult }[]>();
  const eff = withTickets(s);
  const bm = sim.borderMapFor(eff);
  for (const e of run.entities) {
    const fips = ID_TO_FIPS.get(e.id);
    const def = sim.defFor(e.id);
    const edited = !!bm?.changed.has(e.id);
    if (!def || e.live === "open" || (!edited && (!fips || !geo.byState.has(fips)))) continue;
    const cs = sim.countyShares(def, eff, e.shares, geo);
    for (const [ci, v] of cs) {
      let win = 0;
      let top = -1;
      let second = 0;
      v.s.forEach((x, j) => {
        if (x > top) {
          second = Math.max(second, top);
          top = x;
          win = j;
        } else if (x > second) second = x;
      });
      const r = { ...v, win, margin: top - second };
      (parts.get(ci) ?? parts.set(ci, []).get(ci)!).push({ state: e.id, r });
      // the county as a whole goes to the state that holds it
      if (!out.has(ci) || (bm?.stateOf[ci] ?? null) === e.id) out.set(ci, r);
    }
  }
  for (const [ci, list] of parts) if (list.length > 1) (out.split ??= new Map()).set(ci, list);
  return out;
}

// ── Expanded US ───────────────────────────────────────────────────────────────
const XMAP = EXPANDED_MAP as unknown as { places: { id: string; rings: number[][] }[]; boxes: [number, number, number, number, string][] };
const HAS_PATH = typeof Path2D !== "undefined";
export const EXP = XMAP.places.map((p) => {
  const path = HAS_PATH ? new Path2D() : (null as unknown as Path2D);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const r of p.rings) {
    for (let i = 0; i < r.length; i += 2) {
      const x = r[i] / 10;
      const y = r[i + 1] / 10;
      if (HAS_PATH) {
        if (i) path.lineTo(x, y);
        else path.moveTo(x, y);
      }
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
    // a line back to the start, not closePath (Chromium's closePath slows as the path grows)
    if (HAS_PATH && r.length >= 2) path.lineTo(r[0] / 10, r[1] / 10);
  }
  return { id: p.id, path, bbox: [x0, y0, x1, y1] as Rect, world: false };
});
// 3.6: the world places follow, their outlines filled in once public/w/geo.json is in (worldOutlines)
for (const w of WORLD_PLACES) EXP.push({ id: w.id, path: HAS_PATH ? new Path2D() : (null as unknown as Path2D), bbox: [Infinity, Infinity, -Infinity, -Infinity], world: true });
const EXP_BOXES = XMAP.boxes.map((b) => ({ rect: [b[0], b[1], b[2], b[3]] as Rect, label: b[4] }));
export const EXP_WORLD: Rect = (() => {
  let [x0, y0, x1, y1] = FRAME;
  for (const p of EXP) {
    if (p.world) continue;
    x0 = Math.min(x0, p.bbox[0]);
    y0 = Math.min(y0, p.bbox[1]);
    x1 = Math.max(x1, p.bbox[2]);
    y1 = Math.max(y1, p.bbox[3]);
  }
  for (const b of EXP_BOXES) {
    x0 = Math.min(x0, b.rect[0]);
    y0 = Math.min(y0, b.rect[1]);
    x1 = Math.max(x1, b.rect[2]);
    y1 = Math.max(y1, b.rect[3]);
  }
  return [x0 - 6, y0 - 6, x1 + 6, y1 + 6];
})();
export const EXP_BY_ID = new Map(EXP.map((p) => [p.id, p]));
/** islands too small for a border line: drawn with a stroke of their own colour instead */
export const SPECKS = new Set(["GU","AS","AN","BB","DM","GD","KN","LC","VC"]);
/** every other Expanded place's outline, for the borders between provinces */
export const EXP_ALL = (() => {
  if (!HAS_PATH) return null as unknown as Path2D;
  const p = new Path2D();
  for (const e of EXP) if (!e.world && !SPECKS.has(e.id)) p.addPath(e.path);
  return p;
})();
/** the 50 states' own extent (Alaska's westernmost islands reach past the 975 × 610 frame) */
const usWorldCache = new WeakMap<GeoData, Rect>();
export function usWorld(geo: GeoData): Rect {
  let r = usWorldCache.get(geo);
  if (!r) {
    let [x0, y0, x1, y1] = FRAME;
    for (const b of geo.stateBBox.values()) {
      x0 = Math.min(x0, b[0]);
      y0 = Math.min(y0, b[1]);
      x1 = Math.max(x1, b[2]);
      y1 = Math.max(y1, b[3]);
    }
    r = [x0 - 4, y0 - 4, x1 + 4, y1 + 4];
    usWorldCache.set(geo, r);
  }
  return r;
}

// Alaska on the Expanded map: in its true place it would dwarf everything (and
// cross the date line), so its usual inset moves into a box at the top left,
// beside the Yukon. Hawaii's usual inset now lies on top of Mexico, so it moves
// into a box under the other Pacific insets. A scale and a shift, applied to every shape.
const AK_BOX = EXP_BOXES.find((b) => b.label === "Alaska")?.rect;
const HI_BOX = EXP_BOXES.find((b) => b.label === "Hawaii")?.rect;
/** room for a box's label, in map units (as in tools/prep-expanded.ts) */
const BOX_LABEL = 64;
type Move = { k: number; tx: number; ty: number };
function fitBox(geo: GeoData, fips: string, box: Rect | undefined): Move | null {
  if (!box) return null;
  const b = geo.stateBBox.get(fips);
  if (!b) return null;
  const [x0, y0, x1, y1] = [box[0] + 8, box[1] + BOX_LABEL, box[2] - 8, box[3] - 8];
  const k = Math.min((x1 - x0) / (b[2] - b[0]), (y1 - y0) / (b[3] - b[1]));
  return { k, tx: (x0 + x1) / 2 - (k * (b[0] + b[2])) / 2, ty: (y0 + y1) / 2 - (k * (b[1] + b[3])) / 2 };
}
let akMoveCache: { geo: GeoData; m: Move } | null = null;
let hiMoveCache: { geo: GeoData; m: Move } | null = null;
/** Alaska on the Expanded map, moved into its box at the top left. */
export function akMove(geo: GeoData): Move | null {
  if (akMoveCache?.geo === geo) return akMoveCache.m;
  const m = fitBox(geo, "02", AK_BOX);
  if (!m) return null;
  akMoveCache = { geo, m };
  return m;
}
/** Hawaii on the Expanded map. Its usual inset sits on top of Mexico, so it moves
 *  into a box of its own under the other Pacific insets. */
export function hiMove(geo: GeoData): Move | null {
  if (hiMoveCache?.geo === geo) return hiMoveCache.m;
  const m = fitBox(geo, "15", HI_BOX);
  if (!m) return null;
  hiMoveCache = { geo, m };
  return m;
}
const movedPaths = new WeakMap<Path2D, Path2D>();
export function movePath(p: Path2D, m: Move): Path2D {
  let q = movedPaths.get(p);
  if (!q) {
    q = new Path2D();
    q.addPath(p, new DOMMatrix([m.k, 0, 0, m.k, m.tx, m.ty]));
    movedPaths.set(p, q);
  }
  return q;
}
export const moveRect = (r: Rect, m: Move): Rect => [r[0] * m.k + m.tx, r[1] * m.k + m.ty, r[2] * m.k + m.tx, r[3] * m.k + m.ty];

const ax = (v: number) => `${v > 0.05 ? "+" : v < -0.05 ? "−" : ""}${num(Math.abs(v))}`;

export function DistrictTip({ name, seat, dr, parties, pop }: { name: string; /** a real constituency's own name */ seat?: string | null; dr: { area?: Area; winner: number; margin: number; shares: number[]; votes?: number[]; pos?: number[] }; parties: PartyDef[]; pop?: number }) {
  const th = useTheme();
  return (
    <>
      <b>{seat ?? t("gm.district", { name })}</b>
      <span>{dr.area ? t("rb.elects", { list: areaSeats(dr.area, parties) }) : dr.winner >= 0 ? t("gm.by", { party: parties[dr.winner].short, m: num(dr.margin * 100) }) : t("gm.noWinner")}</span>
      {pop !== undefined && <span>{t("gm.people", { n: pop })}</span>}
      {dr.votes && <span>{t("gm.ballots", { n: dr.votes.reduce((a, b) => a + b, 0) })}</span>}
      {dr.pos && (
        <span className="tip-axes">
          {t("gm.axes", { a: ax(dr.pos[0]), b: ax(dr.pos[1]), c: ax(dr.pos[2]) })}
        </span>
      )}
      {dr.shares.length > 0 &&
        dr.shares
          .map((v, j) => [v, j] as [number, number])
          .filter(([v]) => v > 0.005)
          .sort((a, b) => b[0] - a[0])
          .slice(0, 3)
          .map(([v, j]) => (
            <span key={j} className="tip-row">
              <i style={{ background: colorOf(parties[j], th.dark) }} />
              {parties[j].short}
              {dr.votes ? ` ${fmt(dr.votes[j])}` : ""} <em>{pct(v * 100)}</em>
            </span>
          ))}
    </>
  );
}
