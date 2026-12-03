import { useMemo } from "react";
import { STATES } from "@/data/states";
import {
  PARTY_ORDER,
  THIRD_PARTIES,
  TIED_COLOR,
  TIED_TEXT_COLOR,
  type PartyId,
} from "@/lib/parties";
import type { PluralityId, RemovedParties, StateAllocation } from "@/lib/allocation";
import { useT } from "@/lib/i18n";

type Props = {
  allocations: StateAllocation[];
  removedParties?: RemovedParties;
  onSelectState: (abbr: string) => void;
};

type SeatChange = {
  state: string;
  party: PartyId;
  delta: number;
  abs: number;
};

export default function FlipsList({ allocations, removedParties, onSelectState }: Props) {
  const { t, fmt, stateName, getParty } = useT();
  const removed = removedParties ?? new Set<PartyId>();
  const dRemoved = removed.has("D");
  const rRemoved = removed.has("R");

  const { dGains, rGains, thirdParty, watch } = useMemo(() => {
    const changes: SeatChange[] = [];
    for (const a of allocations) {
      for (const p of PARTY_ORDER) {
        if (removed.has(p)) continue;
        const delta = a.seats[p] - a.baselineSeats[p];
        if (delta !== 0) {
          changes.push({ state: a.state, party: p, delta, abs: Math.abs(delta) });
        }
      }
    }
    const sortByMag = (a: SeatChange, b: SeatChange) => b.abs - a.abs;
    const dGains = changes.filter((c) => c.party === "D" && c.delta > 0).sort(sortByMag).slice(0, 30);
    const rGains = changes.filter((c) => c.party === "R" && c.delta > 0).sort(sortByMag).slice(0, 30);
    const thirdPartySet = new Set<PartyId>(THIRD_PARTIES);
    const thirdParty = changes
      .filter((c) => thirdPartySet.has(c.party) && c.delta !== 0)
      .sort(sortByMag)
      .slice(0, 30);

    // States closest to having a seat shift if pushed harder — find states
    // where the next D'Hondt quotient gap is smallest (sensitive states).
    const sensitivity = allocations
      .filter((a) => a.totalSeats >= 2)
      .map((a) => ({
        state: a.state,
        plurality: a.plurality,
        share: a.pluralityShare,
        seats: a.totalSeats,
      }))
      .sort((a, b) => Math.abs(a.share - 0.5) - Math.abs(b.share - 0.5))
      .slice(0, 12);

    return { dGains, rGains, thirdParty, watch: sensitivity };
  }, [allocations]);

  const columns: number =
    (dRemoved ? 0 : 1) + (rRemoved ? 0 : 1) + 2;
  const mdColsClass: string =
    columns === 4
      ? "md:grid-cols-4"
      : columns === 3
        ? "md:grid-cols-3"
        : "md:grid-cols-2";

  return (
    <div className="bg-card border border-card-border rounded-lg shadow-sm">
      <div className="p-4 border-b border-border">
        <div className="text-xs uppercase tracking-wider text-muted-foreground">{t("raceTracker")}</div>
        <div className="font-serif text-lg font-semibold leading-tight mt-0.5">
          {t("seatShiftsBaseline")}
        </div>
      </div>
      <div
        className={`grid grid-cols-1 ${mdColsClass} divide-y md:divide-y-0 md:divide-x divide-border`}
      >
        {!dRemoved && (
          <ChangeColumn
            title={t("demGains")}
            accent={getParty("D").color}
            items={dGains}
            empty={t("noDem")}
            onSelectState={onSelectState}
          />
        )}
        {!rRemoved && (
          <ChangeColumn
            title={t("gopGains")}
            accent={getParty("R").color}
            items={rGains}
            empty={t("noGop")}
            onSelectState={onSelectState}
          />
        )}
        <ChangeColumn
          title={t("minorPartyShifts")}
          accent={getParty("L").color}
          items={thirdParty}
          empty={t("noMinorParty")}
          onSelectState={onSelectState}
        />
        <ToppyColumn
          title={t("mostBalanced")}
          subtitle={t("pluralityNear50")}
          items={watch}
          onSelectState={onSelectState}
        />
      </div>
    </div>
  );
}

function ChangeColumn({
  title,
  accent,
  items,
  empty,
  onSelectState,
}: {
  title: string;
  accent: string;
  items: SeatChange[];
  empty: string;
  onSelectState: (abbr: string) => void;
}) {
  const { fmt, stateName, getParty } = useT();
  return (
    <div className="min-w-0">
      <div className="px-4 pt-4 pb-2 flex items-baseline justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-4 rounded-sm" style={{ background: accent }} />
          <span className="font-serif text-sm font-semibold uppercase tracking-wider">{title}</span>
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">{fmt(items.length)}</span>
      </div>
      <div className="max-h-[280px] overflow-y-auto px-2 pb-3">
        {items.length === 0 ? (
          <div className="px-3 py-6 text-xs text-muted-foreground text-center">{empty}</div>
        ) : (
          items.map((c, i) => {
            const englishName = STATES.find((s) => s.abbr === c.state)?.name ?? c.state;
            const localisedName = stateName(c.state, englishName);
            const positive = c.delta > 0;
            const meta = getParty(c.party);
            return (
              <button
                key={`${c.state}-${c.party}-${i}`}
                type="button"
                onClick={() => onSelectState(c.state)}
                className="w-full px-3 py-2 flex items-center gap-2 rounded-md hover-elevate text-left"
              >
                <div
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ background: meta.color }}
                />
                <div className="flex-1 min-w-0">
                  <div className="font-mono text-xs font-medium">{c.state}</div>
                  <div className="text-[10px] text-muted-foreground truncate">{localisedName}</div>
                </div>
                <div
                  className="text-xs font-semibold tabular-nums"
                  style={{ color: meta.textColor }}
                >
                  {meta.short} {positive ? `+${fmt(c.delta)}` : fmt(c.delta)}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

function ToppyColumn({
  title,
  subtitle,
  items,
  onSelectState,
}: {
  title: string;
  subtitle: string;
  items: Array<{ state: string; plurality: PluralityId; share: number; seats: number }>;
  onSelectState: (abbr: string) => void;
}) {
  const { t, pct, fmt, stateName, getParty } = useT();
  const noStatesText = t("noStatesQualify");
  const tiedLabel = t("tied");
  return (
    <div className="min-w-0">
      <div className="px-4 pt-4 pb-2 flex items-baseline justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-4 rounded-sm bg-amber-500" />
          <span className="font-serif text-sm font-semibold uppercase tracking-wider">{title}</span>
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">{fmt(items.length)}</span>
      </div>
      <div className="px-4 pb-1 text-[10px] text-muted-foreground uppercase tracking-wider">
        {subtitle}
      </div>
      <div className="max-h-[260px] overflow-y-auto px-2 pb-3">
        {items.length === 0 ? (
          <div className="px-3 py-6 text-xs text-muted-foreground text-center">{noStatesText}</div>
        ) : (
          items.map((s) => {
            const englishName = STATES.find((x) => x.abbr === s.state)?.name ?? s.state;
            const localisedName = stateName(s.state, englishName);
            return (
              <button
                key={s.state}
                type="button"
                onClick={() => onSelectState(s.state)}
                className="w-full px-3 py-2 flex items-center gap-2 rounded-md hover-elevate text-left"
              >
                <div
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{
                    background:
                      s.plurality === "TIED" ? TIED_COLOR : getParty(s.plurality as Exclude<PluralityId, "TIED">).color,
                  }}
                />
                <div className="flex-1 min-w-0">
                  <div className="font-mono text-xs font-medium flex items-center gap-1.5">
                    {s.state}
                    {s.plurality === "TIED" && (
                      <span
                        className="text-[9px] uppercase tracking-wider font-semibold px-1 rounded"
                        style={{ background: "hsl(220, 6%, 90%)", color: TIED_TEXT_COLOR }}
                      >
                        {tiedLabel}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-muted-foreground truncate">{localisedName}</div>
                </div>
                <div className="text-xs font-semibold tabular-nums text-foreground">
                  {pct(s.share * 100, 0)}
                  <span className="text-muted-foreground font-normal">
                    {" "}/ {fmt(s.seats)}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
