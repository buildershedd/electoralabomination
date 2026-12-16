// The borders editor, drawn on the same globe (or Mercator) as the election map.
// Paint still happens in the old map's units: a click is turned back into those units
// so a saved edit from the previous map lines up.
import { geoContains, geoPath } from "d3-geo";
import type { Feature } from "geojson";
import countriesTopo from "../data/countries110m.json";
import expandedGeo from "../data/expandedGeo.json";
import statesJson from "us-atlas/states-10m.json";
import { ENTITIES } from "../data/base.ts";
import { expandedOwner, unitOwner, type BorderMap, type Borders } from "../engine/borders.ts";
import type { GeoData, Polygon } from "../engine/geo.ts";
import { getAdmin, getShapePolys, getShapes, getUnits } from "../state/geostore.ts";
import { buildSphereLand } from "./sphereLand.ts";
import {
  albersUsa,
  borderKey,
  countyAtLl,
  countyFeatures,
  drawEdge,
  llToPlace,
  mapPolysFeature,
  ownerBorders,
  projectionFor,
  tenthsFeature,
  type View,
} from "./sphereLocate.ts";

const LAND = buildSphereLand(statesJson, expandedGeo, countriesTopo);
const PLACE = new Map(LAND.places.map((p) => [p.id, p]));
const FIPS = new Map(ENTITIES.filter((e) => e.fips).map((e) => [e.fips!, e.id]));

export interface EditHit {
  wx: number;
  wy: number;
  ci: number | null;
  xp: { place: string; region: number; name: string; pi?: number } | null;
}

/** Screen point to the old map, plus which county or expanded place is under it. */
export function locateEdit(sx: number, sy: number, cam: View, w: number, h: number, geo: GeoData, expanded: boolean, fine: boolean): EditHit {
  const proj = projectionFor(cam, w, h);
  const ll = proj.invert?.([sx, sy]);
  if (!ll || !Number.isFinite(ll[0]) || !Number.isFinite(ll[1])) return { wx: NaN, wy: NaN, ci: null, xp: null };
  const xy = albersUsa(ll);
  const ci = countyAtLl(geo, [ll[0], ll[1]]);
  let xp: EditHit["xp"] = null;
  if (expanded) {
    for (let i = LAND.places.length - 1; i >= 0; i--) {
      const p = LAND.places[i];
      if (p.kind !== "exp" || !geoContains(p.feature, ll)) continue;
      const ad = getAdmin(p.id);
      const mxy = llToPlace(p.id, ll[0], ll[1]);
      if (ad?.counties.length && mxy && typeof Path2D !== "undefined") {
        const ctx = hitCtx();
        const hits: { region: number; name: string; area: number }[] = [];
        for (let region = 0; region < ad.counties.length; region++) {
          const c = ad.counties[region];
          if (mxy[0] < c.bbox[0] || mxy[0] > c.bbox[2] || mxy[1] < c.bbox[1] || mxy[1] > c.bbox[3]) continue;
          if (!ctx.isPointInPath(c.path, mxy[0], mxy[1])) continue;
          hits.push({ region, name: c.name, area: Math.max(1, (c.bbox[2] - c.bbox[0]) * (c.bbox[3] - c.bbox[1])) });
        }
        hits.sort((a, b) => a.area - b.area);
        const county = hits[0] ?? null;
        if (county && fine) {
          const precHits: { name: string; area: number; pi: number }[] = [];
          for (let pi = 0; pi < ad.precincts.length; pi++) {
            const pr = ad.precincts[pi];
            if (pr.county !== county.region) continue;
            if (mxy[0] < pr.bbox[0] || mxy[0] > pr.bbox[2] || mxy[1] < pr.bbox[1] || mxy[1] > pr.bbox[3]) continue;
            if (!ctx.isPointInPath(pr.path, mxy[0], mxy[1])) continue;
            precHits.push({ name: pr.name, area: Math.max(1, (pr.bbox[2] - pr.bbox[0]) * (pr.bbox[3] - pr.bbox[1])), pi });
          }
          precHits.sort((a, b) => a.area - b.area);
          const prec = precHits[0] ?? null;
          xp = prec
            ? { place: p.id, region: county.region, name: prec.name, pi: prec.pi }
            : { place: p.id, region: county.region, name: county.name };
        } else xp = county ? { place: p.id, region: county.region, name: county.name } : { place: p.id, region: -1, name: p.id };
      } else xp = { place: p.id, region: -1, name: p.id };
      break;
    }
  }
  // an expanded place drawn on top of a US county (Alaska's old inset) loses to the smaller piece
  if (xp && ci !== null) {
    const ub = geo.counties[ci].bbox;
    const ua = Math.abs((ub[2] - ub[0]) * (ub[3] - ub[1]));
    const ad = getAdmin(xp.place);
    const piece = xp.pi !== undefined ? ad?.precincts[xp.pi] : xp.region >= 0 ? ad?.counties[xp.region] : null;
    const xa = piece ? Math.abs((piece.bbox[2] - piece.bbox[0]) * (piece.bbox[3] - piece.bbox[1])) : ua + 1;
    if (xa > ua) xp = null;
  }
  return { wx: xy?.[0] ?? NaN, wy: xy?.[1] ?? NaN, ci: xp ? null : ci, xp };
}

let scratch: CanvasRenderingContext2D | null = null;
function hitCtx() {
  if (!scratch) scratch = document.createElement("canvas").getContext("2d")!;
  return scratch;
}

export function drawRoundEditor(
  ctx: CanvasRenderingContext2D,
  o: {
    w: number;
    h: number;
    dpr: number;
    cam: View;
    geo: GeoData;
    stateOf: readonly (string | null)[];
    mapKey: string;
    sea: boolean;
    fillOf: (owner: string | null) => string | CanvasPattern;
    ink: string;
    seam: string;
    expanded: boolean;
    draft: Borders;
    /** county owners, including precinct splits, so an old save paints the same land */
    border: BorderMap | null;
    hoverCi: number;
    mode: "states" | "districts";
    assign: Int32Array | null;
    unitPolys: Polygon[][] | null;
    unitCounty: Int32Array | null;
    /** colour of district i, already a css colour */
    districtFill: ((d: number) => string) | null;
    labels: { text: string; lon: number; lat: number }[];
  },
) {
  const { w, h, dpr, cam } = o;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w * dpr, h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const proj = projectionFor(cam, w, h);
  const path = geoPath(proj, ctx);
  if (cam.mode === "globe") {
    const r = proj.scale();
    const g = ctx.createRadialGradient(w / 2 - r * 0.32, h / 2 - r * 0.36, r * 0.15, w / 2, h / 2, r);
    g.addColorStop(0, "#d7eef8");
    g.addColorStop(0.55, "#5aa0c8");
    g.addColorStop(1, "#1d5680");
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, r + 0.5, 0, Math.PI * 2);
    ctx.clip();
  }
  const paint = (feature: Feature, owner: string | null) => {
    if (o.sea && !owner) return;
    ctx.beginPath();
    path(feature);
    const fill = o.fillOf(owner);
    ctx.fillStyle = fill;
    ctx.fill("evenodd");
    if (typeof fill === "string") {
      ctx.strokeStyle = fill;
      ctx.lineWidth = 1.05;
      ctx.stroke();
    }
  };
  if (o.mode === "districts" && o.assign && o.unitPolys && o.unitCounty && o.districtFill) {
    const mine = new Set<number>(o.unitCounty);
    ctx.globalAlpha = 0.35;
    const { features } = countyFeatures(o.geo);
    features.forEach((f, ci) => {
      if (mine.has(ci)) return;
      paint(f, null);
    });
    ctx.globalAlpha = 1;
    for (let i = 0; i < o.assign.length; i++) {
      const polys = o.unitPolys[i];
      if (!polys?.length) continue;
      const feat = mapPolysFeature(`ed|${o.mapKey}|${i}|${polys[0]?.[0]?.length ?? 0}`, polys);
      if (!feat) continue;
      ctx.beginPath();
      path(feat);
      ctx.fillStyle = o.districtFill(o.assign[i]);
      ctx.fill();
    }
  } else {
    const { features } = countyFeatures(o.geo);
    const split = new Set<number>();
    const homes = new Set<string>();
    for (const [home, moved] of o.border?.pmoves ?? []) {
      homes.add(home);
      const u = getUnits(home);
      if (u) for (const k of moved.keys()) split.add(u.county[k]);
    }
    features.forEach((f, ci) => {
      if (split.has(ci)) return;
      paint(f, o.stateOf[ci]);
    });
    if (o.border) {
      for (const home of homes) {
        const u = getUnits(home);
        const polys = getShapePolys(home);
        if (!u || !polys) {
          getShapes(home);
          continue;
        }
        for (let k = 0; k < u.n; k++) {
          if (!split.has(u.county[k])) continue;
          const id = unitOwner(o.border, home, k, u.county[k]);
          const g = u.geom[k];
          const feat = g >= 0 ? mapPolysFeature(`ed:${home}:${g}`, polys[g] ?? []) : features[u.county[k]];
          if (feat) paint(feat, id);
        }
      }
    }
    if (o.expanded) {
      for (const p of LAND.places) {
        if (p.kind !== "exp") continue;
        const ad = getAdmin(p.id);
        if (ad?.counties.length) {
          const prec = Object.keys(o.draft.xmoves ?? {}).some((k) => k.startsWith(`${p.id}:`) && k.includes("."));
          if (!prec) {
            ad.counties.forEach((c, i) => {
              const id = expandedOwner(o.draft, p.id, i);
              const feat = tenthsFeature(p.id, c.rings, `ed:${p.id}:${i}`);
              if (feat) paint(feat, id || null);
            });
          } else {
            ad.precincts.forEach((pr, pi) => {
              const id = expandedOwner(o.draft, p.id, pr.county, pi);
              const feat = tenthsFeature(p.id, pr.rings, `edp:${p.id}:${pi}`);
              if (feat) paint(feat, id || null);
            });
          }
        } else {
          const id = expandedOwner(o.draft, p.id, "*");
          paint(p.feature, id || null);
        }
      }
    }
    ctx.beginPath();
    ctx.strokeStyle = o.ink;
    ctx.lineWidth = 1.15;
    for (const line of ownerBorders(o.geo, o.stateOf, o.mapKey, o.sea)) {
      let on = false;
      for (let i = 0; i < line.length; i++) {
        const q = proj(line[i]);
        if (!q) {
          on = false;
          continue;
        }
        if (!on) ctx.moveTo(q[0], q[1]);
        else ctx.lineTo(q[0], q[1]);
        on = true;
      }
    }
    ctx.stroke();
    const owned = new Set<string>();
    o.geo.counties.forEach((c, i) => {
      if (!o.stateOf[i]) return;
      const id = FIPS.get(c.state);
      if (id) owned.add(id);
    });
    const keyOf = (id: string) => {
      const p = PLACE.get(id);
      if (!p) return "";
      const quiet = () => borderKey(o.sea ? "water" : "quiet", LAND.placeCountry.get(id) ?? id);
      if (p.kind === "us") return owned.has(id) ? id : quiet();
      if (!o.expanded) return quiet();
      const h = expandedOwner(o.draft, id, "*");
      return h ? h : quiet();
    };
    ctx.beginPath();
    ctx.strokeStyle = o.ink;
    ctx.lineWidth = 1.15;
    for (const e of LAND.edges) {
      const a = PLACE.get(e.a);
      const b = PLACE.get(e.b);
      if (a?.kind === "us" && b?.kind === "us") continue;
      if (!drawEdge(keyOf(e.a), keyOf(e.b))) continue;
      const p0 = proj([e.ax, e.ay]);
      const p1 = proj([e.bx, e.by]);
      if (!p0 || !p1 || Math.abs(e.ax - e.bx) > 120) continue;
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p1[0], p1[1]);
    }
    ctx.stroke();
    if (o.hoverCi >= 0 && features) {
      ctx.beginPath();
      path(features[o.hoverCi]);
      ctx.strokeStyle = o.ink;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.font = "700 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const l of o.labels) {
    const q = proj([l.lon, l.lat]);
    if (!q) continue;
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.strokeText(l.text, q[0], q[1]);
    ctx.fillStyle = o.ink;
    ctx.fillText(l.text, q[0], q[1]);
  }
  if (cam.mode === "globe") {
    ctx.restore();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, proj.scale(), 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(8,40,64,0.45)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
