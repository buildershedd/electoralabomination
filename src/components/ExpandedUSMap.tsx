import { useMemo, useState } from "react";
import { geoPath, geoAlbers, geoMercator, geoConicEqualArea } from "d3-geo";
import { feature } from "topojson-client";
import statesTopoRaw from "us-atlas/states-10m.json";
import expandedGeoRaw from "@/data/expandedGeo.json";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyFeature = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyFC = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyProj = any;

import { FIPS_TO_ABBR } from "@/data/fips";
import { STATES } from "@/data/states";
import { EXPANDED_STATES } from "@/data/expandedEntities";
import { PARTY_ORDER, TIED_TEXT_COLOR, type PartyId } from "@/lib/parties";
import type { PartyMeta } from "@/lib/parties";
import { partyColorById, tiedPartiesColor, type StateAllocation } from "@/lib/allocation";
import { useT, type MessageKey } from "@/lib/i18n";

// ─── Layout constants ─────────────────────────────────────────────────────────

const VIEW_W = 975;
const VIEW_H = 720;

const MAIN_RECT: Rect = [0, 4, VIEW_W, 540]; // North America (US-48 + DC + Canada)
const INSET_LABEL_DY = -4; // group label offset above each inset box

// ─── Geometry sources ─────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const statesTopo = statesTopoRaw as any;
const usFC: AnyFC = feature(statesTopo, statesTopo.objects.states);
const usByAbbr = new Map<string, AnyFeature>();
for (const f of usFC.features) {
  const id = String(f.id ?? "").padStart(2, "0");
  const abbr = FIPS_TO_ABBR[id];
  if (abbr) usByAbbr.set(abbr, f);
}

const expFC = expandedGeoRaw as AnyFC;
const expByAbbr = new Map<string, AnyFeature>();
for (const f of expFC.features) expByAbbr.set(f.properties.abbr, f);

// Alaska's Aleutian chain crosses the antimeridian (lon > 0); drop those
// far-western polygons so the shape doesn't smear across the projection when
// Alaska is drawn on the main North-America panel.
function clipPositiveLon(f: AnyFeature | undefined): AnyFeature | undefined {
  if (!f || f.geometry?.type !== "MultiPolygon") return f;
  const coords = (f.geometry.coordinates as number[][][][]).filter(
    (poly) => !poly.some((ring) => ring.some(([lon]) => lon > 0)),
  );
  return { ...f, geometry: { ...f.geometry, coordinates: coords } };
}
const AK_CLIPPED = clipPositiveLon(usByAbbr.get("AK"));

function featFor(abbr: string): AnyFeature | undefined {
  if (abbr === "AK") return AK_CLIPPED ?? usByAbbr.get("AK");
  return usByAbbr.get(abbr) ?? expByAbbr.get(abbr);
}

// Contiguous US + Alaska (Hawaii stays an inset) + DC, de-duplicated.
const MAIN_US_ABBRS = Array.from(
  new Set([
    ...STATES.map((s) => s.abbr).filter((a) => a !== "HI"),
    "DC",
  ]),
);
// Canadian provinces + the merged Northern Territories (NT = NWT + NU + YT).
const CANADA_ABBRS = [
  "AB", "BC", "MB", "NB", "NL", "NS", "NT", "ON", "PE", "QC", "SK",
];
// Off-shore entities drawn on the main map. Mexico's states and the Caribbean
// sit in the same Albers frame; fitExtent scales the panel to include them.
const MEXICO_ABBRS = [
  "AG", "BJ", "BS", "CP", "CS", "CH", "CX", "CF", "CL", "DG", "GT", "GR", "HG", "JA", "MX", "MC",
  "ML", "NA", "NX", "OA", "PU", "QT", "QR", "SP", "SI", "SO", "TB", "TM", "TL", "VZ", "YU", "ZA",
];
const CARIB_ABBRS = ["DR", "HT", "JM", "BH", "AN", "BB", "DM", "GD", "KN", "LC", "VC", "TT"];
const CENTRAL_ABBRS = ["BZ", "GM", "SV", "HN", "NG", "CR", "PN"];
const MAIN_OFFSHORE_ABBRS = ["CU", "PR", "GL", ...MEXICO_ABBRS, ...CARIB_ABBRS, ...CENTRAL_ABBRS];

// ─── Panel definitions ────────────────────────────────────────────────────────

type Rect = [number, number, number, number]; // x, y, w, h
type ProjKind = "albers" | "mercator" | "hi";

type Panel = {
  key: string;
  abbrs: string[];
  rect: Rect;
  proj: ProjKind;
  labelKey?: MessageKey;
};

// Bottom inset strip
const STRIP_Y = 568;
const STRIP_H = 138;

const PANELS: Panel[] = [
  {
    key: "na",
    abbrs: [...MAIN_US_ABBRS, ...CANADA_ABBRS, ...MAIN_OFFSHORE_ABBRS],
    rect: MAIN_RECT,
    proj: "albers",
  },
  { key: "hi",    abbrs: ["HI"],             rect: [8,   STRIP_Y, 110, STRIP_H], proj: "hi",       labelKey: "insetHawaii" },
  { key: "asia",  abbrs: ["KR", "KP", "JP"], rect: [128, STRIP_Y, 190, STRIP_H], proj: "mercator", labelKey: "insetEastAsia" },
  { key: "ph",    abbrs: ["PH"],             rect: [328, STRIP_Y, 130, STRIP_H], proj: "mercator", labelKey: "insetPhilippines" },
  { key: "ven",   abbrs: ["VE"],             rect: [468, STRIP_Y, 130, STRIP_H], proj: "mercator", labelKey: "insetVenezuela" },
  { key: "guam",  abbrs: ["GU"],             rect: [608, STRIP_Y, 150, STRIP_H], proj: "mercator", labelKey: "insetGuam" },
  { key: "samoa", abbrs: ["AS"],             rect: [768, STRIP_Y, 199, STRIP_H], proj: "mercator", labelKey: "insetSamoa" },
];

function makeProjection(panel: Panel): AnyProj {
  const features = panel.abbrs.map(featFor).filter(Boolean) as AnyFeature[];
  const fc: AnyFC = { type: "FeatureCollection", features };
  const [x, y, w, h] = panel.rect;
  const pad = panel.key === "na" ? 4 : 8;
  const extent: [[number, number], [number, number]] = [
    [x + pad, y + pad + (panel.labelKey ? 6 : 0)],
    [x + w - pad, y + h - pad],
  ];

  let proj: AnyProj;
  switch (panel.proj) {
    case "albers":
      proj = geoAlbers();
      break;
    case "hi":
      proj = geoConicEqualArea().rotate([157, 0]).parallels([8, 18]);
      break;
    default:
      proj = geoMercator();
  }
  proj.fitExtent(extent, fc);
  return proj;
}

// ─── Precomputed drawn features (static — projections never change) ────────────

type Drawn = {
  abbr: string;
  panel: string;
  d: string;
  cx: number;
  cy: number;
};

const DRAWN: Drawn[] = [];
for (const panel of PANELS) {
  const proj = makeProjection(panel);
  const pathGen = geoPath(proj);
  for (const abbr of panel.abbrs) {
    const f = featFor(abbr);
    if (!f) continue;
    const d = pathGen(f);
    if (!d) continue;
    const c = pathGen.centroid(f);
    DRAWN.push({
      abbr,
      panel: panel.key,
      d,
      cx: Number.isNaN(c[0]) ? 0 : c[0],
      cy: Number.isNaN(c[1]) ? 0 : c[1],
    });
  }
}

// Entities whose centroid label should suppress the seat-breakdown line
const TINY_ABBRS = new Set([
  "RI", "DE", "CT", "NJ", "MD", "MA", "NH", "VT", "DC", "PE",
]);

// ─── Color helper (same logic as USMap) ──────────────────────────────────────

function fillForAlloc(
  alloc: StateAllocation | undefined,
  effectiveParties: Record<PartyId, PartyMeta>,
): string {
  if (!alloc || alloc.totalSeats === 0) return "hsl(220, 14%, 88%)";
  const s = alloc.pluralityShare;
  const intensity = Math.max(0.15, Math.min(1, (s - 0.4) / 0.6 + 0.25));
  if (alloc.plurality === "TIED") {
    return tiedPartiesColor(alloc.pluralityParties, intensity, effectiveParties);
  }
  return partyColorById(alloc.plurality, intensity, effectiveParties);
}

// ─── Props ────────────────────────────────────────────────────────────────────

type Props = {
  allocations: Record<string, StateAllocation>;
  selectedState: string | null;
  onSelectState: (abbr: string | null) => void;
};

// ─── Main component ───────────────────────────────────────────────────────────

export default function ExpandedUSMap({ allocations, selectedState, onSelectState }: Props) {
  const { effectiveParties, t } = useT();
  const [hoverAbbr, setHoverAbbr] = useState<string | null>(null);

  const hoverInfo = useMemo(() => {
    if (!hoverAbbr) return null;
    const alloc = allocations[hoverAbbr];
    const meta =
      STATES.find((s) => s.abbr === hoverAbbr) ??
      EXPANDED_STATES.find((s) => s.abbr === hoverAbbr);
    if (!alloc || !meta) return null;
    return { alloc, meta };
  }, [hoverAbbr, allocations]);

  function handleHover(abbr: string | null) { setHoverAbbr(abbr); }
  function handleClick(abbr: string) {
    onSelectState(selectedState === abbr ? null : abbr);
  }

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="w-full h-auto select-none block"
        role="img"
        aria-label={t("mapAriaLabel")}
      >
        {/* ── Inset panel backgrounds + group labels ──────────────────────── */}
        {PANELS.filter((p) => p.key !== "na").map((p) => {
          const [x, y, w, h] = p.rect;
          return (
            <g key={`panel-${p.key}`}>
              <rect
                x={x} y={y} width={w} height={h}
                rx={6}
                fill="hsl(var(--muted) / 0.35)"
                stroke="hsl(var(--border))"
                strokeWidth={0.6}
                strokeDasharray="2 2"
              />
              {p.labelKey && (
                <text
                  x={x + 4} y={y + INSET_LABEL_DY + 4}
                  fontSize={7} fontWeight={600} fill="hsl(var(--muted-foreground))"
                  style={{ textTransform: "uppercase", letterSpacing: "0.05em" }}
                >
                  {t(p.labelKey)}
                </text>
              )}
            </g>
          );
        })}

        {/* ── All entity shapes ───────────────────────────────────────────── */}
        <g>
          {DRAWN.map((s) => {
            const alloc = allocations[s.abbr];
            const fill = fillForAlloc(alloc, effectiveParties);
            const isSelected = selectedState === s.abbr;
            const isHover = hoverAbbr === s.abbr;
            return (
              <path
                key={`${s.panel}-${s.abbr}`}
                d={s.d}
                fill={fill}
                stroke={
                  isSelected || isHover
                    ? "hsl(var(--foreground))"
                    : "hsl(var(--card))"
                }
                strokeWidth={isSelected ? 1.6 : isHover ? 1.3 : 0.6}
                strokeLinejoin="round"
                onMouseEnter={() => handleHover(s.abbr)}
                onMouseLeave={() => handleHover(null)}
                onClick={() => handleClick(s.abbr)}
                style={{
                  cursor: "pointer",
                  transition: "fill 220ms ease, stroke 120ms ease",
                  filter: isSelected
                    ? "drop-shadow(0 2px 4px rgba(0,0,0,0.18))"
                    : undefined,
                }}
              />
            );
          })}
        </g>

        {/* ── Centroid labels (abbr + seat breakdown) ─────────────────────── */}
        <g pointerEvents="none">
          {DRAWN.map((s) => {
            const alloc = allocations[s.abbr];
            if (!alloc) return null;
            if (s.cx === 0 && s.cy === 0) return null;
            const tiny = TINY_ABBRS.has(s.abbr);
            const fontSize = tiny ? 7 : 9;
            return (
              <g key={`label-${s.panel}-${s.abbr}`} transform={`translate(${s.cx}, ${s.cy})`}>
                <text
                  textAnchor="middle"
                  y={tiny ? 2 : -1}
                  fontSize={fontSize}
                  fontWeight={700}
                  fill="hsl(var(--foreground))"
                  style={{ paintOrder: "stroke", stroke: "hsl(var(--card))", strokeWidth: 2.4 }}
                >
                  {s.abbr}
                </text>
                {!tiny && (
                  <SeatBreakdownLabel
                    seats={alloc.seats}
                    x={0}
                    y={fontSize + 1}
                    fontSize={fontSize - 1}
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
          abbr={hoverInfo.meta.abbr}
          name={hoverInfo.meta.name}
          pvi={hoverInfo.meta.pvi}
        />
      )}
    </div>
  );
}

// ─── SeatBreakdownLabel ───────────────────────────────────────────────────────

function SeatBreakdownLabel({
  seats,
  x,
  y,
  fontSize,
}: {
  seats: Record<PartyId, number>;
  x: number;
  y: number;
  fontSize: number;
}) {
  const { fmt, getParty } = useT();
  const parts = PARTY_ORDER.filter((p) => seats[p] > 0);
  if (parts.length === 0) return null;
  return (
    <text
      textAnchor="middle"
      x={x}
      y={y}
      fontSize={fontSize}
      fontWeight={700}
      style={{ paintOrder: "stroke", stroke: "hsl(var(--card))", strokeWidth: 2.4 }}
      pointerEvents="none"
    >
      {parts.map((p, idx) => (
        <tspan key={p}>
          {idx > 0 && <tspan fill="hsl(var(--muted-foreground))">–</tspan>}
          <tspan fill={getParty(p).textColor}>{fmt(seats[p])}</tspan>
        </tspan>
      ))}
    </text>
  );
}

// ─── HoverCard ────────────────────────────────────────────────────────────────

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
  const isUSState = !!STATES.find((s) => s.abbr === abbr);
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
          }${isUSState ? ` · ${t("pviPrefix")} ${pvi >= 0 ? "D+" : "R+"}${fmt(Math.abs(pvi))}` : ""}`,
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
