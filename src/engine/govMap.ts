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
/** the countries whose places aren't in the world list, which has the others' names */
const COUNTRY: Record<string, string> = { USA: "United States", GBR: "United Kingdom", CAN: "Canada", MEX: "Mexico" };
const cache = new Map<string, Borders | null>();

/** The joined-up map for a template in a region (null: nothing to join). "uk": each country one place,
 *  Britain's nations apart; "wc" (World Government, each country a state): each country one place,
 *  Britain too; "wu" (World Government, unitary): the whole map one place. */
export function nationBorders(region: Region, geo: GeoData, entities: readonly EntityDef[], key = "", mode: "uk" | "wc" | "wu" = "uk"): Borders | null {
  const k = `${mode}|${region}|${key}`;
  if (cache.has(k)) return cache.get(k)!;
  const groups = new Map<string, EntityDef[]>();
  for (const e of entities) {
    if ((e.kind !== "state" && e.kind !== "expanded") || !inRegion(region, e)) continue;
    const iso = isoOf(e.id);
    const g = mode === "wu" ? "ONE" : iso === "GBR" && mode === "uk" ? `GBR-${NATION[e.id] ?? e.id}` : iso;
    (groups.get(g) ?? groups.set(g, []).get(g)!).push(e);
  }
  const b: Borders = { moves: {}, added: [], removed: [], xmoves: {}, renamed: {} };
  let any = false;
  for (const [g, list] of groups) {
    if (list.length < 2) continue;
    any = true;
    const holder = list.reduce((a, e) => (e.pop > a.pop ? e : a));
    const countries = new Set(list.map((e) => isoOf(e.id)));
    const name =
      g === "ONE" ? (countries.size > 1 ? "World" : COUNTRY[[...countries][0]] ?? (WORLD_BY_ID.get(holder.id)?.country ?? holder.name))
      : COUNTRY[g] ? COUNTRY[g] : g.startsWith("GBR") ? holder.name : (WORLD_BY_ID.get(holder.id)?.country ?? holder.name);
    b.renamed![holder.id] = { name, short: g === "ONE" ? (countries.size > 1 ? "WLD" : [...countries][0]) : g.startsWith("GBR-") ? holder.id : g.slice(0, 3) };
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
