// 3.6 government templates. Under the UK template there are no state lines: each country's places
// are joined into one (named for the country) and its constituencies are drawn across all of it,
// as UK boundary commissions do; Britain keeps its four nations apart (Cornwall goes with England).
// This is done as a border edit the user never sees, so the borders editor's machinery draws it.
import type { Borders } from "./borders.ts";
import type { GeoData } from "./geo.ts";
import type { EntityDef } from "./types.ts";
import { inRegion, isoOf, type Region } from "../data/regions.ts";
import { WORLD_BY_ID } from "../data/world.ts";

const NATION: Record<string, string> = { EN: "EN", CW: "EN", SL: "SL", WL: "WL", NI: "NI" };
const cache = new Map<string, Borders | null>();

/** The joined-up map for the UK template in a region (null: nothing to join). */
export function nationBorders(region: Region, geo: GeoData, entities: readonly EntityDef[], key = ""): Borders | null {
  const k = `${region}|${key}`;
  if (cache.has(k)) return cache.get(k)!;
  const groups = new Map<string, EntityDef[]>();
  for (const e of entities) {
    if ((e.kind !== "state" && e.kind !== "expanded") || !inRegion(region, e)) continue;
    const iso = isoOf(e.id);
    const g = iso === "GBR" ? `GBR-${NATION[e.id] ?? e.id}` : iso;
    (groups.get(g) ?? groups.set(g, []).get(g)!).push(e);
  }
  const b: Borders = { moves: {}, added: [], removed: [], xmoves: {}, renamed: {} };
  let any = false;
  for (const [g, list] of groups) {
    if (list.length < 2) continue;
    any = true;
    const holder = list.reduce((a, e) => (e.pop > a.pop ? e : a));
    const name = g === "USA" ? "United States" : g.startsWith("GBR") ? holder.name : (WORLD_BY_ID.get(holder.id)?.country ?? holder.name);
    b.renamed![holder.id] = { name, short: g.startsWith("GBR") ? holder.id : g.slice(0, 3) };
    for (const e of list) {
      if (e === holder) continue;
      if (e.kind === "state" && e.fips) {
        for (const ci of geo.byState.get(e.fips) ?? []) b.moves[geo.counties[ci].fips] = holder.id;
      } else b.xmoves![`${e.id}:*`] = holder.id;
    }
  }
  const out = any ? b : null;
  cache.set(k, out);
  return out;
}
