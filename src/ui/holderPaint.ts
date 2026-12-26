// Paints an edited US map's states so that they meet: the map, the lines traced from it and the
// infobox's map all draw them this way.
//
// Counties and precincts come from two sources, and a precinct's outline misses its county's by a
// little. Filled as they are, a county split between two states leaves slivers of the sea beside the
// whole counties round it, or runs over them. So each split county is painted inside its own outline,
// which does meet its neighbours', and what its precincts leave open takes the nearest state's colour.
import type { Feature, Geometry } from "geojson";
import type { HolderLand, SplitCounty } from "./holderLand.ts";

/** the land there is: what the coasts run round */
export const solidLand = (land: HolderLand): Feature<Geometry>[] =>
  land.whole && land.splits ? [...land.whole, ...land.splits.flatMap((s) => (s.under < 0 ? s.parts.map((p) => p.f) : [s.county]))] : land.feats;

/** how wide a gap a precinct's outline can leave, in points, where a degree is `ppd` of them */
export const gapAt = (ppd: number) => Math.max(1.5, Math.min(14, 0.03 * ppd));

export function paintHolders(
  g: CanvasRenderingContext2D,
  land: HolderLand,
  path: (f: Feature<Geometry>) => Path2D,
  style: (i: number) => string | CanvasPattern,
  o: { seen?: (f: Feature<Geometry>) => boolean; gap: number; /** a state's edges this much fatter, for tracing: a pixel between two is one's or the other's, never half empty */ edge?: number; /** once over only, while the map moves */ quick?: boolean },
) {
  const seen = o.seen ?? (() => true);
  const whole = land.whole ?? land.feats;
  const splits = (land.splits ?? []).filter((s) => seen(s.county));
  const ink = (i: number) => {
    g.fillStyle = g.strokeStyle = style(i);
  };
  g.save();
  g.lineJoin = "round";
  if (o.edge) {
    g.lineWidth = o.edge;
    whole.forEach((f, i) => {
      if (!seen(f)) return;
      ink(i);
      g.stroke(path(f));
    });
  }
  // twice: first over its outline (not out to sea), so its colours run on under its neighbours' soft edges,
  // then inside it, only its precincts (what lies under them would show along the outline)
  const county = (s: SplitCounty, inside: boolean) => {
    g.save();
    if (inside && s.under >= 0) g.clip(path(s.county));
    if (!inside && s.under >= 0) {
      ink(s.under);
      g.fill(path(s.county));
    }
    // (wide, then narrow: a gap that's still open takes the colour nearest to it)
    for (const w of s.under < 0 ? [0.5] : inside ? [3 * o.gap, o.gap] : [o.quick ? 1.5 : o.gap]) {
      g.lineWidth = w;
      for (const p of s.parts) {
        ink(p.i);
        g.stroke(path(p.f));
      }
    }
    for (const p of s.parts) {
      ink(p.i);
      g.fill(path(p.f));
    }
    g.restore();
  };
  if (o.quick) for (const s of splits) county(s, false);
  else if (splits.length) {
    const solid = new Path2D();
    for (const f of solidLand(land)) if (seen(f)) solid.addPath(path(f));
    g.save();
    g.clip(solid);
    for (const s of splits) county(s, false);
    g.restore();
    for (const s of splits) county(s, true);
  }
  whole.forEach((f, i) => {
    if (!seen(f)) return;
    ink(i);
    g.fill(path(f));
  });
  g.restore();
}
