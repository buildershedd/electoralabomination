import { useMemo, useState } from "react";
import { geoPath, geoIdentity } from "d3-geo";
import { feature, mesh } from "topojson-client";
import statesTopoRaw from "us-atlas/states-albers-10m.json";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyFeature = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyFC = any;
import { FIPS_TO_ABBR } from "@/data/fips";
import { STATES } from "@/data/states";
import { PARTY_ORDER, TIED_TEXT_COLOR, type PartyId } from "@/lib/parties";
import type { PartyMeta } from "@/lib/parties";
import { partyColorById, tiedPartiesColor, type StateAllocation } from "@/lib/allocation";
import { useT } from "@/lib/i18n";

type Props = {
  allocations: Record<string, StateAllocation>;
  selectedState: string | null;
  onSelectState: (abbr: string | null) => void;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const statesTopo = statesTopoRaw as any;

const VIEW_W = 975;
const VIEW_H = 610;

// us-atlas states-albers-10m.json is already pre-projected in SVG (Y-down) coords.
const fc: AnyFC = feature(statesTopo, statesTopo.objects.states);
const projection = geoIdentity().fitSize([VIEW_W, VIEW_H], fc);
const path = geoPath(projection);

const stateFeatures: Array<AnyFeature & { abbr: string }> = fc.features.map(
  (f: AnyFeature) => {
    const id = String(f.id ?? "").padStart(2, "0");
    const abbr = FIPS_TO_ABBR[id] ?? "";
    return { ...f, abbr };
  },
);

const stateBorders: AnyFeature = mesh(
  statesTopo,
  statesTopo.objects.states,
  (a: unknown, b: unknown) => a !== b,
);

const stateLabelPositions = new Map<string, [number, number]>();
for (const f of stateFeatures) {
  const c = path.centroid(f);
  if (!Number.isNaN(c[0])) stateLabelPositions.set(f.abbr, c);
}

function fillForState(
  alloc: StateAllocation | undefined,
  effectiveParties: Record<PartyId, PartyMeta>,
): string {
  if (!alloc || alloc.totalSeats === 0) return "hsl(220, 14%, 92%)";
  // Intensity proportional to leading-party seat share (same scale for tied
  // and outright-plurality states so the map reads consistently).
  const s = alloc.pluralityShare;
  const intensity = Math.max(0.15, Math.min(1, (s - 0.4) / 0.6 + 0.25));
  if (alloc.plurality === "TIED") {
    // Blend the colours of every party tied for the lead, using the live
    // user-chosen colours from `effectiveParties` so custom colours feed
    // the map's tied-state blend. Falls back to grey if no leader exists.
    return tiedPartiesColor(alloc.pluralityParties, intensity, effectiveParties);
  }
  return partyColorById(alloc.plurality, intensity, effectiveParties);
}

export default function USMap({ allocations, selectedState, onSelectState }: Props) {
  const { t, effectiveParties } = useT();
  const [hoverAbbr, setHoverAbbr] = useState<string | null>(null);

  const hoverInfo = useMemo(() => {
    if (!hoverAbbr) return null;
    const alloc = allocations[hoverAbbr];
    const stateMeta = STATES.find((s) => s.abbr === hoverAbbr);
    if (!alloc || !stateMeta) return null;
    return { alloc, stateMeta };
  }, [hoverAbbr, allocations]);

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="w-full h-auto select-none block"
        role="img"
        aria-label={t("mapAriaLabel")}
      >
        <g>
          {stateFeatures.map((f) => {
            const alloc = allocations[f.abbr];
            const fill = fillForState(alloc, effectiveParties);
            const isSelected = selectedState === f.abbr;
            const isHover = hoverAbbr === f.abbr;
            return (
              <path
                key={f.abbr || f.properties?.name}
                d={path(f) ?? undefined}
                fill={fill}
                stroke={isSelected ? "hsl(var(--foreground))" : isHover ? "hsl(var(--foreground))" : "hsl(var(--card))"}
                strokeWidth={isSelected ? 2 : isHover ? 1.5 : 0.7}
                strokeLinejoin="round"
                onMouseEnter={() => setHoverAbbr(f.abbr)}
                onMouseLeave={() => setHoverAbbr(null)}
                onClick={() => onSelectState(isSelected ? null : f.abbr)}
                style={{
                  cursor: "pointer",
                  transition: "fill 220ms ease, stroke 120ms ease",
                  filter: isSelected ? "drop-shadow(0 2px 4px rgba(0,0,0,0.15))" : undefined,
                }}
              />
            );
          })}
        </g>

        <path
          d={path(stateBorders) ?? undefined}
          fill="none"
          stroke="hsl(var(--card))"
          strokeWidth={0.7}
          strokeLinejoin="round"
          pointerEvents="none"
        />

        <g pointerEvents="none">
          {stateFeatures.map((f) => {
            const pos = stateLabelPositions.get(f.abbr);
            if (!pos) return null;
            const alloc = allocations[f.abbr];
            if (!alloc) return null;
            const stateMeta = STATES.find((s) => s.abbr === f.abbr);
            if (!stateMeta) return null;
            const tiny = ["RI", "DE", "CT", "NJ", "MD", "MA", "NH", "VT"].includes(f.abbr);
            const fontSize = tiny ? 8 : 10;
            return (
              <g key={`label-${f.abbr}`} transform={`translate(${pos[0]}, ${pos[1]})`}>
                <text
                  textAnchor="middle"
                  y={tiny ? 3 : -1}
                  fontSize={fontSize}
                  fontWeight={700}
                  fill="hsl(var(--foreground))"
                  style={{ paintOrder: "stroke", stroke: "hsl(var(--card))", strokeWidth: 2.5 }}
                >
                  {f.abbr}
                </text>
                {!tiny && (
                  <SeatBreakdownLabel
                    seats={alloc.seats}
                    fontSize={fontSize - 1}
                    y={fontSize + 1}
                  />
                )}
              </g>
            );
          })}
        </g>
      </svg>

      {hoverInfo && (
        <HoverCard
          alloc={hoverInfo.alloc}
          abbr={hoverInfo.stateMeta.abbr}
          name={hoverInfo.stateMeta.name}
          pvi={hoverInfo.stateMeta.pvi}
        />
      )}
    </div>
  );
}

function SeatBreakdownLabel({
  seats,
  fontSize,
  y,
}: {
  seats: Record<PartyId, number>;
  fontSize: number;
  y: number;
}) {
  const { fmt, getParty } = useT();
  // Build a compact "5–3–1" label of nonzero parties in canonical order.
  const parts = PARTY_ORDER.filter((p) => seats[p] > 0);
  if (parts.length === 0) return null;
  return (
    <text
      textAnchor="middle"
      y={y}
      fontSize={fontSize}
      fontWeight={700}
      style={{ paintOrder: "stroke", stroke: "hsl(var(--card))", strokeWidth: 2.4 }}
    >
      {parts.map((p, idx) => (
        <tspan key={p}>
          {idx > 0 && (
            <tspan fill="hsl(var(--muted-foreground))">–</tspan>
          )}
          <tspan fill={getParty(p).textColor}>{fmt(seats[p])}</tspan>
        </tspan>
      ))}
    </text>
  );
}

function HoverCard({
  alloc,
  abbr,
  name,
  pvi,
}: {
  alloc: StateAllocation;
  abbr: string;
  name: string;
  pvi: number;
}) {
  const { t, tx, pct, fmt, stateName, getParty } = useT();
  const seatChanges = PARTY_ORDER.map((p) => ({
    p,
    delta: alloc.seats[p] - alloc.baselineSeats[p],
  })).filter((x) => x.delta !== 0);
  const isTied = alloc.plurality === "TIED";
  return (
    <div className="absolute top-2 right-2 bg-card text-card-foreground border border-card-border rounded-md shadow-md px-3 py-2 text-sm pointer-events-none min-w-[210px]">
      <div className="font-semibold flex items-center gap-2">
        {stateName(abbr, name)}
        {isTied && (
          <span
            className="text-[10px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded"
            style={{ background: "hsl(220, 6%, 88%)", color: TIED_TEXT_COLOR }}
          >
            {t("tied")}
          </span>
        )}
      </div>
      <div className="text-xs text-muted-foreground">
        {tx(
          `${fmt(alloc.totalSeats)} ${
            alloc.totalSeats === 1 ? t("seatSingular") : t("seatPlural")
          } · ${t("pviPrefix")} ${pvi >= 0 ? "D+" : "R+"}${fmt(Math.abs(pvi))}`,
        )}
      </div>

      <div className="mt-1.5 space-y-0.5">
        {PARTY_ORDER.filter((p) => alloc.seats[p] > 0 || (alloc.shares[p] ?? 0) >= 1).map((p) => {
          const meta = getParty(p);
          return (
            <div key={p} className="flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="inline-block w-2 h-2 rounded-sm" style={{ background: meta.color }} />
                <span className="font-medium" style={{ color: meta.textColor }}>
                  {meta.short}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  {pct(alloc.shares[p] ?? 0)}
                </span>
              </div>
              <span className="font-semibold tabular-nums">{fmt(alloc.seats[p])}</span>
            </div>
          );
        })}
      </div>

      {seatChanges.length > 0 && (
        <div className="mt-1 pt-1 border-t border-border flex flex-wrap gap-1 text-[10px]">
          {seatChanges.map((c) => {
            const meta = getParty(c.p);
            return (
              <span
                key={c.p}
                className="px-1 rounded font-semibold tabular-nums"
                style={{
                  background: "hsl(var(--card))",
                  color: meta.textColor,
                  border: `1px solid ${meta.color}`,
                }}
              >
                {meta.short} {c.delta > 0 ? `+${fmt(c.delta)}` : fmt(c.delta)}
              </span>
            );
          })}
        </div>
      )}
      <div className="text-[10px] text-muted-foreground mt-1">{t("clickToDrillIn")}</div>
    </div>
  );
}
