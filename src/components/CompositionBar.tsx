import { PARTY_ORDER, type PartyId } from "@/lib/parties";
import type { NationalTotals, RemovedParties, CoalitionResult, ElectionMode } from "@/lib/allocation";
import { useT } from "@/lib/i18n";

type Props = {
  totals: NationalTotals;
  removedParties?: RemovedParties;
  /** When "presidential", segment tooltips read "electoral votes" rather than "seats". */
  electionMode?: ElectionMode;
};

export default function CompositionBar({ totals, removedParties, electionMode }: Props) {
  const { t, fmt, partyName, getParty } = useT();
  const unitPlural = electionMode === "presidential" ? t("electoralVotePlural") : t("seatPlural");
  const removed = removedParties ?? new Set<PartyId>();
  const total = totals.total || 1;
  const coalition = totals.coalition;

  const allSeated = PARTY_ORDER.filter((p) => !removed.has(p) && totals.seats[p] > 0);

  // --- Segment ordering ---
  // When a multi-party coalition exists, group members together on one side of
  // the bar (left if left-leaning lead, right if right-leaning lead), with the
  // opposition filling the other side.
  let segOrder: PartyId[];
  let coalitionOnRight = false;
  if (coalition?.isMultiParty) {
    const govtSet = new Set(coalition.members);
    const govt = allSeated
      .filter((p) => govtSet.has(p))
      .sort((a, b) => getParty(a).econ - getParty(b).econ);
    const opp = allSeated
      .filter((p) => !govtSet.has(p))
      .sort((a, b) => getParty(a).econ - getParty(b).econ);
    const leadEcon = getParty(coalition.leadParty).econ;
    coalitionOnRight = leadEcon > 0;
    segOrder = coalitionOnRight ? [...opp, ...govt] : [...govt, ...opp];
  } else {
    segOrder = allSeated.sort((a, b) => getParty(a).econ - getParty(b).econ);
  }

  const majPct = (totals.majorityThreshold / total) * 100;
  const coalitionPct = coalition ? (coalition.coalitionSeats / total) * 100 : 0;
  const leadMeta = coalition ? getParty(coalition.leadParty) : null;

  return (
    <div className="space-y-2">
      <PartyHeadline totals={totals} removed={removed} />

      {/* Main bar */}
      <div className="relative">
        <div className="relative h-7 rounded-md overflow-hidden border border-border bg-muted">
          <div className="absolute inset-0 flex">
            {segOrder.map((p) => {
              const seats = totals.seats[p];
              const pct = (seats / total) * 100;
              if (pct <= 0) return null;
              const inCoalition = coalition?.isMultiParty && coalition.members.includes(p);
              return (
                <div
                  key={p}
                  className="h-full transition-[width] duration-300 ease-out relative"
                  style={{
                    width: `${pct}%`,
                    background: getParty(p).color,
                  }}
                  title={`${partyName(p)}: ${fmt(seats)} ${unitPlural}${inCoalition ? ` (${t("coalition")})` : ""}`}
                />
              );
            })}
          </div>

          {/* Majority threshold line */}
          <div
            className="absolute top-0 bottom-0 w-px bg-foreground/80 z-10"
            style={{ left: `${majPct}%` }}
            title={t("majorityLabel", { n: fmt(totals.majorityThreshold) })}
          />
        </div>

        {/* Coalition bracket stripe — sits flush below the bar */}
        {coalition?.isMultiParty && leadMeta && (
          <div
            className="absolute -bottom-0.5 h-1 rounded-b-sm transition-[width] duration-300"
            style={{
              ...(coalitionOnRight
                ? { right: 0, width: `${coalitionPct}%` }
                : { left: 0, width: `${coalitionPct}%` }),
              background: leadMeta.color,
              opacity: 0.9,
            }}
            title={t("coalitionTooltip")}
          />
        )}

        {/* Majority threshold label */}
        <div
          className="absolute -translate-x-1/2 text-[9px] uppercase tracking-wider text-foreground/80 font-medium pointer-events-none"
          style={{ left: `${majPct}%`, top: "100%", marginTop: 6 }}
        >
          {fmt(totals.majorityThreshold)}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground gap-3 mt-1">
        <ControlBadge totals={totals} />
        <PartyLegend totals={totals} removed={removed} coalition={coalition} />
      </div>
    </div>
  );
}

function PartyLegend({
  totals,
  removed,
  coalition,
}: {
  totals: NationalTotals;
  removed: RemovedParties;
  coalition: CoalitionResult | null;
}) {
  const { t, fmt, getParty } = useT();
  const govtSet = new Set(coalition?.isMultiParty ? coalition.members : []);

  // Build two groups: government (coalition) then opposition, in PARTY_ORDER.
  const govtParties = PARTY_ORDER.filter(
    (p) => !removed.has(p) && totals.seats[p] > 0 && govtSet.has(p),
  );
  const oppParties = PARTY_ORDER.filter(
    (p) => !removed.has(p) && totals.seats[p] > 0 && !govtSet.has(p),
  );

  const renderPill = (p: PartyId) => {
    const meta = getParty(p);
    const inCoalition = govtSet.has(p);
    return (
      <span
        key={p}
        className="flex items-center gap-1.5 tabular-nums"
        style={inCoalition ? { opacity: 1 } : { opacity: 0.7 }}
      >
        <span
          className="inline-block w-2.5 h-2.5 rounded-sm"
          style={{ background: meta.color }}
        />
        <span className="font-semibold" style={{ color: meta.textColor }}>
          {fmt(totals.seats[p])}
        </span>
        <span className="text-muted-foreground">{meta.short}</span>
        <ChangeBadge n={totals.seats[p] - totals.baselineSeats[p]} />
      </span>
    );
  };

  if (!coalition?.isMultiParty) {
    return (
      <div className="flex items-center gap-3 flex-wrap justify-end">
        {PARTY_ORDER.filter((p) => !removed.has(p) && totals.seats[p] > 0).map(renderPill)}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 flex-wrap justify-end">
      {/* Government coalition group */}
      {govtParties.length > 0 && (
        <span className="flex items-center gap-2">
          <span
            className="text-[9px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded"
            style={{
              color: getParty(coalition.leadParty).textColor,
              background: `color-mix(in srgb, ${getParty(coalition.leadParty).color} 15%, transparent)`,
              border: `1px solid ${getParty(coalition.leadParty).color}50`,
            }}
          >
            {t("coalition")}
          </span>
          {govtParties.map((p, i) => (
            <span key={p} className="flex items-center gap-2">
              {i > 0 && <span className="text-muted-foreground/60 text-[10px]">+</span>}
              {renderPill(p)}
            </span>
          ))}
        </span>
      )}
      {/* Opposition separator */}
      {oppParties.length > 0 && govtParties.length > 0 && (
        <span className="text-muted-foreground/40 mx-1">|</span>
      )}
      {/* Opposition group */}
      {oppParties.map(renderPill)}
    </div>
  );
}

function PartyHeadline({
  totals,
  removed,
}: {
  totals: NationalTotals;
  removed: RemovedParties;
}) {
  const { fmt, getParty, t } = useT();
  const coalition = totals.coalition;

  if (coalition?.isMultiParty) {
    const leadMeta = getParty(coalition.leadParty);
    const oppSeats = totals.total - coalition.coalitionSeats;
    return (
      <div className="flex items-end justify-between gap-4">
        <div className="flex items-baseline gap-2">
          <span
            className="font-serif text-3xl font-semibold tabular-nums"
            style={{ color: leadMeta.textColor }}
          >
            {fmt(coalition.coalitionSeats)}
          </span>
          <div className="flex flex-col gap-0">
            <span className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: leadMeta.textColor }}>
              {t("coalition")}
            </span>
            <span className="text-[10px] text-muted-foreground uppercase tracking-wider leading-tight">
              {coalition.members.map((p) => getParty(p).short).join(" + ")}
            </span>
          </div>
        </div>
        {oppSeats > 0 && (
          <div className="flex items-baseline gap-2">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
              {t("opposition")}
            </span>
            <span className="font-serif text-3xl font-semibold tabular-nums text-muted-foreground">
              {fmt(oppSeats)}
            </span>
          </div>
        )}
      </div>
    );
  }

  // Default: show top-two parties
  const candidates = PARTY_ORDER.filter((p) => !removed.has(p))
    .map((p) => ({ p, n: totals.seats[p] }))
    .sort((a, b) => b.n - a.n);
  const first = candidates[0];
  const second = candidates[1];

  if (!first) {
    return (
      <div className="text-sm text-muted-foreground">{t("noActiveParties")}</div>
    );
  }
  return (
    <div className="flex items-end justify-between gap-4">
      <div className="flex items-baseline gap-2">
        <span
          className="font-serif text-3xl font-semibold tabular-nums"
          style={{ color: getParty(first.p).textColor }}
        >
          {fmt(first.n)}
        </span>
        <span className="text-xs text-muted-foreground uppercase tracking-wider">
          {getParty(first.p).short}
        </span>
        <ChangeBadge n={first.n - totals.baselineSeats[first.p]} />
      </div>
      {second && (
        <div className="flex items-baseline gap-2">
          <ChangeBadge n={second.n - totals.baselineSeats[second.p]} />
          <span className="text-xs text-muted-foreground uppercase tracking-wider">
            {getParty(second.p).short}
          </span>
          <span
            className="font-serif text-3xl font-semibold tabular-nums"
            style={{ color: getParty(second.p).textColor }}
          >
            {fmt(second.n)}
          </span>
        </div>
      )}
    </div>
  );
}

function ChangeBadge({ n }: { n: number }) {
  const { fmt } = useT();
  if (n === 0) {
    return (
      <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
        ±{fmt(0)}
      </span>
    );
  }
  const positive = n > 0;
  return (
    <span
      className={`text-[10px] uppercase tracking-wider font-semibold tabular-nums px-1.5 py-0.5 rounded ${
        positive
          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
          : "bg-rose-500/15 text-rose-700 dark:text-rose-400"
      }`}
    >
      {positive ? "+" : ""}
      {fmt(n)}
    </span>
  );
}

function ControlBadge({ totals }: { totals: NationalTotals }) {
  const { t, fmt, getParty } = useT();
  const coalition = totals.coalition;

  // Multi-party coalition: show coalition badge
  if (coalition?.isMultiParty) {
    const leadMeta = getParty(coalition.leadParty);
    const margin = coalition.coalitionSeats - totals.majorityThreshold + 1;
    return (
      <span
        className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full"
        style={{ background: leadMeta.color, color: "white" }}
        title={t("coalitionTooltip")}
      >
        {leadMeta.short} {t("coalitionSuffix", { n: fmt(margin) })}
      </span>
    );
  }

  // Outright majority
  if (totals.control !== "Hung") {
    return (
      <span
        className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full"
        style={{
          background: getParty(totals.control).color,
          color: "white",
        }}
      >
        {getParty(totals.control).short} {t("majoritySuffix", { n: fmt(totals.topMargin) })}
      </span>
    );
  }

  // Hung with no coalition (all parties removed or zero seats)
  return (
    <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full border border-border bg-muted">
      {t("hungHouse", { n: fmt(totals.topMargin) })}
    </span>
  );
}
