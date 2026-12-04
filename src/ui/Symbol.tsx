// A party's symbol: an uploaded shape, its era's ballot emblem, or the bundled election symbol, filled with the party colour
// (or white on a party-coloured tile). A chosen symbol replaces the election symbol; clearing it
// brings the election symbol back. With neither, a plain swatch.
import type { CSSProperties } from "react";
import type { PartyDef } from "../engine/types.ts";
import { picKey, usePictures } from "../state/pictures.ts";
import { cssColor } from "./util.ts";
import { defaultLogo, logoAspect } from "../data/logos.ts";
import { EMBLEMS } from "../data/emblems.ts";

export function useSymbol(id: string): string | undefined {
  return usePictures()[picKey(id, "sym")];
}

/** Keep a wide election symbol wide enough to read. Square marks stay on the stylesheet size. */
function symbolSize(id: string, className: string): CSSProperties {
  if (/\brt-dot\b|\bemblem-sym\b|\bwb-sym\b/.test(className)) return {};
  const a = logoAspect(id);
  if (a <= 1.4) return {};
  const h = className === "" ? 26 : 16;
  const w = Math.min(className === "" ? 40 : 108, Math.round(h * a));
  return { width: w, height: Math.max(12, Math.round(w / a)) };
}

export function Symbol({ party, className = "sw", onTile = false }: { party: PartyDef; className?: string; onTile?: boolean }) {
  const chosen = useSymbol(party.id);
  const emblem = party.emblem ? EMBLEMS[party.emblem] : undefined;
  const src = chosen ?? emblem ?? defaultLogo(party.id);
  if (!src) return <i className={className} style={{ background: cssColor(party) }} aria-hidden="true" />;
  const mask = `url("${src}")`;
  return (
    <i
      className={`${className} sym`}
      style={{
        background: onTile ? "#fff" : cssColor(party),
        WebkitMaskImage: mask,
        maskImage: mask,
        ...(chosen || emblem ? {} : symbolSize(party.id, className)),
      }}
      aria-hidden="true"
    />
  );
}