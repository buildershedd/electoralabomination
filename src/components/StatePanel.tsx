import React from "react";
import { STATES } from "@/data/states";
import { EXPANDED_STATES } from "@/data/expandedEntities";
import { PARTY_ORDER, type PartyId } from "@/lib/parties";
import type { RemovedParties, StateAllocation } from "@/lib/allocation";
import { useT } from "@/lib/i18n";
import { STATE_IDEOLOGY } from "@/data/stateIdeology";
import { EXPANDED_STATE_POSITIONS, EXPANDED_STATE_IMPORTANCES } from "@/data/expandedEntities";

type Props = {
  abbr: string | null;
  allocation: StateAllocation | undefined;
  removedParties?: RemovedParties;
  onClose: () => void;
};

export default function StatePanel({ abbr, allocation, removedParties, onClose }: Props) {
  const { t, tx, partyName, pct, pp, fmt, stateName, getParty } = useT();
  if (!abbr || !allocation) return null;
  const state = STATES.find((s) => s.abbr === abbr) ?? EXPANDED_STATES.find((s) => s.abbr === abbr);
  if (!state) return null;

  const removed = removedParties ?? new Set<PartyId>();
  const activeParties = PARTY_ORDER.filter((p) => !removed.has(p));

  // Build seat-by-seat ordering for the allocation strip:
  // pre-sort parties by seat count descending so the bar reads cleanly.
  const orderedParties = [...activeParties].sort(
    (a, b) => allocation.seats[b] - allocation.seats[a],
  );
  const total = allocation.totalSeats;

  return (
    <div className="bg-card border border-card-border rounded-lg shadow-sm">
      <div className="flex items-center justify-between p-4 border-b border-border">
        <div>
          <div className="text-xs uppercase tracking-wider text-muted-foreground">{state.abbr}</div>
          <div className="font-serif text-xl font-semibold leading-tight">
            {stateName(state.abbr, state.name)}
          </div>
          <div className="text-xs text-muted-foreground mt-0.5">
            {tx(
              `${fmt(total)} ${total === 1 ? t("seatSingular") : t("seatPlural")} · ${t("pviPrefix")} ${
                state.pvi >= 0 ? "D+" : "R+"
              }${fmt(Math.abs(state.pvi))}`,
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="hover-elevate active-elevate-2 border border-border rounded-md w-7 h-7 grid place-items-center text-sm"
          aria-label={t("closeStatePanel")}
        >
          ✕
        </button>
      </div>

      {/* Seat distribution strip */}
      <div className="p-4 border-b border-border">
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-1.5">
          {t("seatAllocation")}
        </div>
        <div className="flex h-5 rounded-md overflow-hidden border border-border">
          {orderedParties.map((p) => {
            const s = allocation.seats[p];
            if (s === 0) return null;
            return (
              <div
                key={p}
                className="h-full flex items-center justify-center text-[10px] font-semibold text-white tabular-nums transition-[width] duration-300"
                style={{
                  width: `${(s / total) * 100}%`,
                  background: getParty(p).color,
                  minWidth: 4,
                }}
                title={`${partyName(p)}: ${fmt(s)}/${fmt(total)}`}
              >
                {(s / total) * 100 >= 7 ? fmt(s) : ""}
              </div>
            );
          })}
        </div>
      </div>

      {/* State ideology */}
      <StatePanelIdeology abbr={abbr} />

      {/* Party rows */}
      <div className="p-4 space-y-2">
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
          {t("voteShareAndSeats")}
        </div>
        {activeParties.map((p) => {
          const seats = allocation.seats[p];
          const baseline = allocation.baselineSeats[p];
          const share = allocation.shares[p] ?? 0;
          const baselineShare = allocation.baselineShares[p] ?? 0;
          const seatPct = total === 0 ? 0 : (seats / total) * 100;
          return (
            <div key={p} className="space-y-1">
              <div className="flex items-baseline justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-sm"
                    style={{ background: getParty(p).color }}
                  />
                  <span className="text-sm font-medium" style={{ color: getParty(p).textColor }}>
                    {partyName(p)}
                  </span>
                </div>
                <div className="flex items-baseline gap-2 tabular-nums">
                  <span className="text-xs text-muted-foreground">
                    {pct(share)}
                  </span>
                  <span className="text-sm font-semibold" style={{ color: getParty(p).textColor }}>
                    {fmt(seats)}
                  </span>
                  <SeatDelta delta={seats - baseline} party={p} fmt={fmt} getParty={getParty} />
                </div>
              </div>
              <div className="relative h-1.5 rounded-full overflow-hidden bg-muted">
                <div
                  className="absolute left-0 top-0 bottom-0 transition-[width] duration-300"
                  style={{
                    width: `${share}%`,
                    background: getParty(p).colorMuted,
                  }}
                />
                <div
                  className="absolute top-0 bottom-0 transition-[width] duration-300"
                  style={{
                    left: 0,
                    width: `${seatPct}%`,
                    background: getParty(p).color,
                    opacity: 0.95,
                  }}
                />
              </div>
              {Math.abs(share - baselineShare) >= 0.1 && (
                <div className="text-[10px] text-muted-foreground tabular-nums">
                  {t("baseline")} {pct(baselineShare)} (
                  {share - baselineShare >= 0 ? "+" : ""}
                  {pp(share - baselineShare)})
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StatePanelIdeology({ abbr }: { abbr: string }) {
  const { t, fmt } = useT();
  const pos3: [number, number, number] | undefined =
    STATE_IDEOLOGY[abbr]?.pos ?? EXPANDED_STATE_POSITIONS[abbr];
  const imp3: [number, number, number] | undefined =
    STATE_IDEOLOGY[abbr]?.imp ?? EXPANDED_STATE_IMPORTANCES[abbr];
  if (!pos3 || !imp3) return null;
  const [posEcon, posDipl, posCult] = pos3;
  const [impEcon, impDipl, impCult] = imp3;

  const axes = [
    { label: t("axisEcon"), pos: posEcon, imp: impEcon },
    { label: t("axisDipl"), pos: posDipl, imp: impDipl },
    { label: t("axisCult"), pos: posCult, imp: impCult },
  ];

  const POS_MAX = 3;
  const IMP_MIN = 1;
  const IMP_MAX = 3;

  return (
    <div className="p-4 border-b border-border">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-3">
        {t("stateIdeologyHeader")}
      </div>
      <div className="grid grid-cols-[auto_1fr_1fr] gap-x-3 gap-y-2 items-center">
        {/* Column headers */}
        <div />
        <div className="text-[9px] uppercase tracking-wider text-muted-foreground text-center">
          {t("positionHeader")}
        </div>
        <div className="text-[9px] uppercase tracking-wider text-muted-foreground text-center">
          {t("importanceHeader")}
        </div>

        {axes.map(({ label, pos, imp }) => {
          const fillPosPct = (Math.abs(pos) / POS_MAX) * 50;
          const fillPosLeft = pos >= 0 ? 50 : 50 - fillPosPct;
          const fillImpPct = ((imp - IMP_MIN) / (IMP_MAX - IMP_MIN)) * 100;
          return (
            <React.Fragment key={label}>
              <div className="text-[10px] font-medium text-muted-foreground whitespace-nowrap">
                {label}
              </div>

              {/* Position mini-bar */}
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 h-2 rounded-full bg-muted overflow-hidden">
                  <div className="absolute top-0 bottom-0 bg-foreground/20 rounded-full"
                    style={{ left: `${fillPosLeft}%`, width: `${fillPosPct}%` }}
                  />
                  <div className="absolute top-0 bottom-0 w-px bg-foreground/30" style={{ left: "50%" }} />
                </div>
                <span className="text-[10px] tabular-nums text-muted-foreground w-8 text-right">
                  {pos > 0 ? "+" : ""}{fmt(pos)}
                </span>
              </div>

              {/* Importance mini-bar */}
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className="absolute left-0 top-0 bottom-0 bg-foreground/25 rounded-l-full"
                    style={{ width: `${fillImpPct}%` }}
                  />
                </div>
                <span className="text-[10px] tabular-nums text-muted-foreground w-8 text-right">
                  {fmt(imp)}
                </span>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

function SeatDelta({
  delta,
  party,
  fmt,
  getParty,
}: {
  delta: number;
  party: PartyId;
  fmt: (n: number) => string;
  getParty: (p: PartyId) => import("@/lib/parties").PartyMeta;
}) {
  if (delta === 0) {
    return (
      <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
        ±{fmt(0)}
      </span>
    );
  }
  const meta = getParty(party);
  const positive = delta > 0;
  return (
    <span
      className="text-[10px] uppercase tracking-wider font-semibold tabular-nums px-1 py-0.5 rounded border"
      style={{
        color: meta.textColor,
        borderColor: meta.color,
        background: positive
          ? "color-mix(in srgb, " + meta.color + " 12%, transparent)"
          : "transparent",
      }}
    >
      {positive ? `+${fmt(delta)}` : fmt(delta)}
    </span>
  );
}
