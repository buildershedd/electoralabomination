import { useEffect, useMemo, useState } from "react";
import { PARTY_ORDER, type PartyId } from "@/lib/parties";
import type { NationalTotals, RemovedParties } from "@/lib/allocation";
import { useT } from "@/lib/i18n";

type Props = {
  totals: NationalTotals;
  removedParties: RemovedParties;
};

/**
 * Parliament seating chart.
 *
 * Layout is fully dynamic: seat radius and number of rows are computed from
 * the total seat count so the chart looks natural at every house size (50 to
 * 11 000+).  The SVG viewBox scales accordingly, so the component always
 * fills its container without layout shifts.
 */

const BASE_SR   = 5.5;   // target seat radius (SVG units) at REF_N
const REF_N     = 435;   // reference N for BASE_SR
const MIN_SR    = 2.0;   // minimum visible seat radius
const GAP_M     = 2.3;   // centre-to-centre distance = GAP_M × seat_diameter
const INNER_R   = 70;    // inner-arc radius (SVG units, fixed)

type SeatPos = { x: number; y: number };

function distributeToRows(N: number, radii: number[]): number[] {
  const totalR = radii.reduce((a, r) => a + r, 0);
  const floors = radii.map(r => Math.floor(N * r / totalR));
  const rems   = radii.map((r, i) => N * r / totalR - floors[i]);
  let sum = floors.reduce((a, b) => a + b, 0);
  const order = rems.map((_, i) => i).sort((a, b) => rems[b] - rems[a]);
  for (let i = 0; sum < N; i++) { floors[order[i]]++; sum++; }
  return floors;
}

interface Layout {
  positions: SeatPos[];
  seatR: number;
  svgW: number;
  svgH: number;
  cx: number;
  cy: number;
  outerR: number;
}

function r4(n: number): number {
  return Math.round(n * 1e4) / 1e4;
}

function buildLayout(N: number): Layout {
  // Scale seat radius gently with N so larger chambers stay legible
  const seatR = Math.max(MIN_SR, BASE_SR * Math.pow(REF_N / N, 0.25));
  const step  = seatR * GAP_M;

  // Find the minimum number of rows whose combined arc capacity ≥ N
  let nRows = 0;
  let totalCap = 0;
  while (totalCap < N) {
    nRows++;
    const r = INNER_R + (nRows - 1) * step;
    totalCap += Math.max(2, Math.floor(Math.PI * r / step));
  }

  const outerR = INNER_R + (nRows - 1) * step;
  const cx     = outerR + step * 0.8 + seatR;
  const cy     = outerR + seatR * 2;
  const svgW   = Math.ceil(cx * 2);
  const svgH   = Math.ceil(cy + seatR * 2.5);

  const radii       = Array.from({ length: nRows }, (_, i) => INNER_R + i * step);
  const seatsPerRow = distributeToRows(N, radii);

  const seats: SeatPos[] = [];
  for (let row = 0; row < nRows; row++) {
    const n = seatsPerRow[row];
    const r = radii[row];
    for (let j = 0; j < n; j++) {
      const angle = n === 1 ? Math.PI / 2 : Math.PI - (j * Math.PI) / (n - 1);
      seats.push({
        x: r4(cx + r * Math.cos(angle)),
        y: r4(cy - r * Math.sin(angle)),
      });
    }
  }
  // Sort seats by angle from the hemicycle centre (cx, cy), going from π
  // (leftmost) down to 0 (rightmost). The downstream party-colour assignment
  // sweeps this list in order, so sorting by angle puts each party into a
  // radial wedge of the chart instead of a vertical stripe. Within a single
  // angle bucket (e.g. seats from different rows that share the same angle)
  // a tiny tiebreak on y keeps the inner-row seats first, so wedge edges
  // stay visually clean.
  seats.sort((a, b) => {
    const angA = r4(Math.atan2(cy - a.y, a.x - cx));
    const angB = r4(Math.atan2(cy - b.y, b.x - cx));
    if (angA !== angB) return angB - angA;
    // Inner-row seats have a larger y (closer to the floor cy), so b.y - a.y
    // puts the inner row first within an equal-angle bucket.
    return b.y - a.y;
  });

  return { positions: seats, seatR, svgW, svgH, cx, cy, outerR };
}

/**
 * Above this seat count the chart renders one SVG <circle> per seat, which
 * starts to cause noticeable jank (browsers struggle past ~20k DOM nodes for
 * a single SVG).  The "Pure Abomination" 100,000-seat option exceeds this by
 * design, so we skip the seating chart entirely above the cap and let the
 * composition bar carry the visualisation instead.
 */
const MAX_RENDERED_SEATS = 20000;

export default function ParliamentChart({ totals, removedParties }: Props) {
  const { t, fmt, getParty } = useT();
  const N = totals.total;
  const tooLarge = N > MAX_RENDERED_SEATS;
  // When the chart is over the soft cap, hide it behind a disclaimer plus a
  // "Melt it!" opt-in button — clicking forces the chart to render even
  // though it will be heavy. The override resets automatically when N
  // drops back below the cap, so each fresh visit to a Pure Abomination
  // size starts from the safe disclaimer state.
  const [forceRender, setForceRender] = useState(false);
  const reallyRender = !tooLarge || forceRender;

  const layout = useMemo<Layout | null>(() => {
    if (N === 0 || !reallyRender) return null;
    return buildLayout(N);
  }, [N, reallyRender]);

  // If the user navigates to a smaller chamber while "Melt it!" is on,
  // silently turn the override off so the next visit to a Pure Abomination
  // size starts from the safe default again.
  useEffect(() => {
    if (!tooLarge && forceRender) setForceRender(false);
  }, [tooLarge, forceRender]);

  const { colors } = useMemo(() => {
    if (!layout || N === 0) return { colors: [] as string[] };

    const visible = PARTY_ORDER.filter(
      p => !removedParties.has(p) && (totals.seats[p] ?? 0) > 0,
    );
    visible.sort((a, b) => getParty(a).econ - getParty(b).econ);

    const colors: string[] = [];
    for (const p of visible) {
      const count = totals.seats[p] ?? 0;
      for (let i = 0; i < count; i++) colors.push(getParty(p).color);
    }
    return { colors };
  }, [layout, N, totals.seats, removedParties, getParty]);

  if (N === 0) return null;
  if (tooLarge && !forceRender) {
    return (
      <div>
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-1">
          {t("seatingChart")}
        </div>
        <div
          className="w-full rounded-md border border-dashed border-border bg-secondary/30 p-4 text-xs text-muted-foreground italic flex flex-col sm:flex-row items-center sm:items-start gap-3 text-center sm:text-left"
          data-testid="seating-chart-skipped"
        >
          <div className="flex-1">
            {t("seatingChartSkipped").replace("{n}", fmt(N))}
          </div>
          <button
            type="button"
            onClick={() => setForceRender(true)}
            data-testid="seating-chart-melt-it"
            className="flex-shrink-0 px-3 py-1.5 rounded-md border border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-semibold not-italic hover-elevate transition-colors"
          >
            {t("meltIt")}
          </button>
        </div>
      </div>
    );
  }
  if (!layout) return null;

  const { positions, seatR, svgW, svgH, cx, cy, outerR } = layout;
  const maj = totals.majorityThreshold;

  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-1">
        {t("seatingChart")}
      </div>
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full"
        aria-label={t("seatingChart")}
        style={{ display: "block" }}
      >
        {/* Floor baseline */}
        <line
          x1={cx - outerR - seatR * 2}
          y1={cy}
          x2={cx + outerR + seatR * 2}
          y2={cy}
          stroke="currentColor"
          strokeWidth={1}
          strokeOpacity={0.1}
        />
        {/* Majority dashed line */}
        <line
          x1={cx}
          y1={cy - INNER_R + seatR}
          x2={cx}
          y2={cy - outerR - seatR}
          stroke="currentColor"
          strokeWidth={1}
          strokeOpacity={0.22}
          strokeDasharray={`${seatR * 1.2} ${seatR * 0.8}`}
        />
        {/* Majority label */}
        <text
          x={cx + seatR * 0.8}
          y={cy - outerR - seatR * 1.2}
          fontSize={Math.max(7, seatR * 2)}
          fill="currentColor"
          opacity={0.38}
          fontFamily="sans-serif"
        >
          {fmt(maj)}
        </text>
        {/* Seats */}
        {positions.map((pos, i) => (
          <circle
            key={i}
            cx={pos.x}
            cy={pos.y}
            r={seatR}
            fill={colors[i] ?? "hsl(220,6%,65%)"}
            opacity={0.9}
          />
        ))}
      </svg>
    </div>
  );
}
