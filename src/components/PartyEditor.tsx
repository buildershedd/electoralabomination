import { PARTY_ORDER, USER_SLOT_IDS, type PartyId } from "@/lib/parties";
import type { MajorParties, PartyTweaks, RemovedParties } from "@/lib/allocation";
import { MAJOR_PARTY_SCALE_MAX, MAJOR_PARTY_SCALE_MIN } from "@/lib/allocation";
import { useT } from "@/lib/i18n";

type Props = {
  tweaks: PartyTweaks;
  onChange: (next: PartyTweaks) => void;
  removedParties: RemovedParties;
  onToggleRemoved: (p: PartyId) => void;
  /** Slots currently shown in the editor; un-instantiated user slots are excluded. */
  instantiatedSlots: ReadonlySet<PartyId>;
  /** Open the Create / Edit Party dialog for a specific party (or for "new"). */
  onEditParty: (p: PartyId) => void;
  onCreateParty: () => void;
  /** True if at least one user slot remains free. */
  hasFreeSlot: boolean;
  /** True if any tweak / removal / override / position is active — enables Reset. */
  hasAnyChange: boolean;
  onReset: () => void;
  /** Whether the Major Party System is globally enabled. */
  majorPartiesEnabled: boolean;
  onToggleMajorSystem: () => void;
  /** Set of parties currently designated as major (receive the +100pp boost). */
  majorParties: MajorParties;
  onToggleMajorParty: (p: PartyId) => void;
  /** Scale multiplier for the Major-Party System effects (0..2, default 1). */
  majorPartyScale: number;
  onChangeMajorPartyScale: (next: number) => void;
};

const TWEAK_MIN = -50;
const TWEAK_MAX = 50;
const TWEAK_STEP = 0.5;

function clampTweak(v: number): number {
  return Math.max(TWEAK_MIN, Math.min(TWEAK_MAX, Math.round(v * 2) / 2));
}

export default function PartyEditor({
  tweaks,
  onChange,
  removedParties,
  onToggleRemoved,
  instantiatedSlots,
  onEditParty,
  onCreateParty,
  hasFreeSlot,
  hasAnyChange,
  onReset,
  majorPartiesEnabled,
  onToggleMajorSystem,
  majorParties,
  onToggleMajorParty,
  majorPartyScale,
  onChangeMajorPartyScale,
}: Props) {
  const { t, partyName, num, getParty } = useT();
  const setOne = (p: PartyId, v: number) => {
    onChange({ ...tweaks, [p]: clampTweak(v) });
  };

  const visibleParties = PARTY_ORDER.filter(
    (p) => instantiatedSlots.has(p) && !removedParties.has(p),
  );
  // Removed-but-instantiated parties appear in the restore strip; un-instantiated
  // user slots stay hidden so the strip never exposes empty placeholders.
  const removedList = PARTY_ORDER.filter(
    (p) => instantiatedSlots.has(p) && removedParties.has(p),
  );

  return (
    <div className="space-y-5">
      {/* Major Party System section */}
      <section className="pb-4 border-b border-border space-y-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold">{t("majorPartySystem")}</div>
            <div className="text-[11px] text-muted-foreground leading-snug">
              {t("majorPartySystemDesc")}
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleMajorSystem}
            data-testid="major-party-system-toggle"
            className={`shrink-0 text-[11px] font-semibold px-2 py-1 rounded-md border transition-colors ${
              majorPartiesEnabled
                ? "bg-foreground text-background border-foreground"
                : "border-border text-muted-foreground hover-elevate"
            }`}
          >
            {majorPartiesEnabled ? t("on") : t("off")}
          </button>
        </div>

        {/* Scale slider — controls how strongly the Major-Party System tilts
            outcomes. Hidden when the system is off entirely. */}
        {majorPartiesEnabled && (
          <div className="pt-1 space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 flex-wrap">
              <div className="text-[11px] font-medium text-muted-foreground">
                {t("majorPartyScale")}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onChangeMajorPartyScale(1)}
                  disabled={Math.abs(majorPartyScale - 1) < 0.005}
                  data-testid="major-party-scale-reset"
                  className={`text-[10px] px-1.5 py-0.5 rounded border ${
                    Math.abs(majorPartyScale - 1) < 0.005
                      ? "border-border/50 text-muted-foreground/60 cursor-not-allowed"
                      : "border-border hover-elevate active-elevate-2"
                  }`}
                >
                  {t("resetAll")}
                </button>
                <span
                  className="text-[11px] tabular-nums font-semibold w-10 text-right"
                  data-testid="major-party-scale-value"
                >
                  {Math.round(majorPartyScale * 100)}%
                </span>
              </div>
            </div>
            <input
              type="range"
              min={MAJOR_PARTY_SCALE_MIN}
              max={MAJOR_PARTY_SCALE_MAX}
              step={0.05}
              value={majorPartyScale}
              onChange={(e) => onChangeMajorPartyScale(Number(e.target.value))}
              data-testid="major-party-scale-slider"
              aria-label={t("majorPartyScale")}
              className="w-full accent-foreground"
            />
            <div className="text-[10px] text-muted-foreground leading-snug">
              {t("majorPartyScaleDesc")}
            </div>
          </div>
        )}
      </section>

      {/* Boost / Shrink section */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-3 flex-wrap">
          <div>
            <div className="text-sm font-semibold">{t("boostShrink")}</div>
            <div className="text-[11px] text-muted-foreground">
              {t("boostShrinkDesc")}
            </div>
          </div>
          <button
            type="button"
            onClick={onReset}
            disabled={!hasAnyChange}
            data-testid="party-editor-reset"
            className={`text-[11px] px-2 py-1 rounded-md border ${
              hasAnyChange
                ? "border-border hover-elevate active-elevate-2"
                : "border-border/50 text-muted-foreground/60 cursor-not-allowed"
            }`}
          >
            {t("resetAll")}
          </button>
        </div>

        <div className="space-y-2">
          {visibleParties.map((p) => {
            const v = tweaks[p] ?? 0;
            const meta = getParty(p);
            const name = partyName(p);
            const fillPct = (Math.abs(v) / TWEAK_MAX) * 50;
            const fillLeft = v >= 0 ? 50 : 50 - fillPct;
            return (
              <div
                key={p}
                className={`grid items-center gap-3 ${
                  majorPartiesEnabled
                    ? "grid-cols-[140px_1fr_140px_28px_28px_28px]"
                    : "grid-cols-[140px_1fr_140px_28px_28px]"
                }`}
                data-testid={`party-row-${p}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3 h-3 rounded-sm shrink-0"
                    style={{ background: meta.color }}
                  />
                  <span
                    className="text-sm font-semibold truncate"
                    style={{ color: meta.textColor }}
                  >
                    {name}
                  </span>
                </div>

                <div className="relative">
                  <div
                    className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-2 rounded-full bg-muted"
                    aria-hidden
                  />
                  <div
                    className="absolute top-1/2 -translate-y-1/2 h-2"
                    style={{
                      left: `${fillLeft}%`,
                      width: `${fillPct}%`,
                      background: v >= 0 ? meta.color : meta.colorMuted,
                    }}
                    aria-hidden
                  />
                  <div
                    className="absolute top-1/2 -translate-y-1/2 w-px h-3 bg-foreground/40"
                    style={{ left: "50%" }}
                    aria-hidden
                  />
                  <input
                    type="range"
                    min={TWEAK_MIN}
                    max={TWEAK_MAX}
                    step={TWEAK_STEP}
                    value={v}
                    onChange={(e) => setOne(p, parseFloat(e.target.value))}
                    className="relative w-full h-6 appearance-none bg-transparent cursor-pointer accent-foreground"
                    aria-label={t("shareAdjustment", { party: name })}
                  />
                </div>

                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => setOne(p, v - TWEAK_STEP)}
                    className="w-6 h-6 grid place-items-center rounded border border-border text-xs hover-elevate active-elevate-2"
                    aria-label={t("decrease", { party: name })}
                    disabled={v <= TWEAK_MIN + 0.0001}
                  >
                    −
                  </button>
                  <span
                    className="text-xs font-semibold tabular-nums min-w-[44px] text-center"
                    style={
                      Math.abs(v) >= 0.05
                        ? { color: meta.textColor }
                        : { color: "hsl(var(--muted-foreground))" }
                    }
                  >
                    {v >= 0 ? "+" : ""}
                    {num(v)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOne(p, v + TWEAK_STEP)}
                    className="w-6 h-6 grid place-items-center rounded border border-border text-xs hover-elevate active-elevate-2"
                    aria-label={t("increase", { party: name })}
                    disabled={v >= TWEAK_MAX - 0.0001}
                  >
                    +
                  </button>
                </div>

                {majorPartiesEnabled && (
                  <button
                    type="button"
                    onClick={() => onToggleMajorParty(p)}
                    className="w-6 h-6 grid place-items-center rounded hover-elevate active-elevate-2"
                    aria-label={t("toggleMajorParty")}
                    title={t("toggleMajorParty")}
                    data-testid={`major-party-${p}`}
                  >
                    <span
                      aria-hidden
                      className={`text-sm leading-none transition-colors ${
                        majorParties.has(p)
                          ? "text-amber-500"
                          : "text-foreground/25"
                      }`}
                    >
                      ★
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onEditParty(p)}
                  className="w-6 h-6 grid place-items-center rounded text-muted-foreground hover-elevate active-elevate-2"
                  aria-label={t("editPartyBtn", { party: name })}
                  title={t("editPartyBtn", { party: name })}
                  data-testid={`edit-party-${p}`}
                >
                  <span aria-hidden className="text-[13px] leading-none">
                    ✎
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleRemoved(p)}
                  className="w-6 h-6 grid place-items-center rounded text-muted-foreground hover-elevate active-elevate-2"
                  aria-label={t("removeFromModel", { party: name })}
                  title={t("removeFromModel", { party: name })}
                >
                  <span aria-hidden className="text-sm leading-none">
                    ×
                  </span>
                </button>
              </div>
            );
          })}

          {visibleParties.length === 0 && (
            <div className="text-sm text-muted-foreground text-center py-6 border border-dashed border-border rounded-md">
              {t("allRemoved")}
            </div>
          )}
        </div>

        {/* Create Party button — anchors the bottom of the boost/shrink section. */}
        <div className="pt-1">
          <button
            type="button"
            onClick={onCreateParty}
            disabled={!hasFreeSlot}
            data-testid="create-party-btn"
            className={`w-full text-sm font-semibold px-3 py-2 rounded-md border-2 border-dashed transition-colors ${
              hasFreeSlot
                ? "border-border hover-elevate active-elevate-2 text-foreground"
                : "border-border/40 text-muted-foreground/60 cursor-not-allowed"
            }`}
            title={hasFreeSlot ? undefined : t("noFreeSlots")}
          >
            {t("createPartyBtn")}
          </button>
          {!hasFreeSlot && (
            <div className="text-[11px] text-muted-foreground mt-1.5 text-center">
              {t("noFreeSlots")}
            </div>
          )}
        </div>
      </section>

      {removedList.length > 0 && (
        <div className="pt-2 border-t border-border space-y-1.5">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
            {t("removedHeader")}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {removedList.map((p) => {
              const meta = getParty(p);
              const name = partyName(p);
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => onToggleRemoved(p)}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full border border-border text-xs hover-elevate active-elevate-2"
                  aria-label={`${t("restoreLabel")} ${name}`}
                >
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-sm opacity-50"
                    style={{ background: meta.color }}
                  />
                  <span className="line-through text-muted-foreground">
                    {name}
                  </span>
                  <span className="text-foreground font-medium">
                    {t("restoreLabel")}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// Re-export USER_SLOT_IDS for callers that want to count free slots without
// re-importing from `@/lib/parties` directly.
export { USER_SLOT_IDS };
