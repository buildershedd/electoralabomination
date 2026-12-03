import { useEffect, useMemo, useRef, useState } from "react";
import {
  PRESET_PARTY_COLORS,
  deriveColorPalette,
  hexToHslString,
  hslStringToHex,
  type PartyId,
  type PartyMeta,
} from "@/lib/parties";
import { useT, type MessageKey } from "@/lib/i18n";

const IDE_MIN = -3;
const IDE_MAX = 3;
const IDE_STEP = 0.5;
const IMP_MIN = 1.0;
const IMP_MAX = 3.0;
const IMP_STEP = 0.5;

function clampIde(v: number): number {
  return Math.max(IDE_MIN, Math.min(IDE_MAX, Math.round(v * 2) / 2));
}

function clampImp(v: number): number {
  return Math.max(IMP_MIN, Math.min(IMP_MAX, Math.round(v * 2) / 2));
}

function ideologyLabelKey(v: number): MessageKey {
  if (v <= -2.5) return "farLeft";
  if (v <= -1.5) return "leftLabel";
  if (v <= -0.5) return "ctrLeft";
  if (v < 0.5) return "ctr";
  if (v < 1.5) return "ctrRight";
  if (v < 2.5) return "rightLabel";
  return "farRight";
}

function importanceLabelKey(v: number): MessageKey {
  if (v <= 1.5) return "impLow";
  if (v <= 2.0) return "impMedium";
  return "impHigh";
}

export type PartyDialogResult = {
  id: PartyId;
  name: string;
  short: string;
  color: string;
  colorMuted: string;
  textColor: string;
  econ: number;
  dipl: number;
  cult: number;
  econImp: number;
  diplImp: number;
  cultImp: number;
};

type Mode =
  | { kind: "edit"; partyId: PartyId; initial: PartyMeta }
  | { kind: "create"; partyId: PartyId };

type Props = {
  mode: Mode;
  /** If true, the Delete button is shown (edit mode for any party). */
  canDelete: boolean;
  onSave: (next: PartyDialogResult) => void;
  onDelete?: () => void;
  onClose: () => void;
};

/**
 * Modal dialog for creating a brand-new user-slot party or editing any
 * existing party (fixed or user-slot). Owns its own draft state and only
 * pushes the result back via `onSave` when the user clicks Save.
 *
 * For brand-new parties, the parent should supply a fresh user-slot id
 * (U1–U5) plus a starting palette via `mode = { kind: "create", ... }`.
 */
export default function PartyDialog({
  mode,
  canDelete,
  onSave,
  onDelete,
  onClose,
}: Props) {
  const { t, num } = useT();
  const initial = mode.kind === "edit" ? mode.initial : null;

  const [name, setName] = useState(initial?.name ?? "");
  const [short, setShort] = useState(initial?.short ?? "");
  const [colorHsl, setColorHsl] = useState(
    initial?.color ?? PRESET_PARTY_COLORS[0],
  );
  const [econ, setEcon] = useState(initial?.econ ?? 0);
  const [dipl, setDipl] = useState(initial?.dipl ?? 0);
  const [cult, setCult] = useState(initial?.cult ?? 0);
  const [econImp, setEconImp] = useState(initial?.econImp ?? 2.0);
  const [diplImp, setDiplImp] = useState(initial?.diplImp ?? 2.0);
  const [cultImp, setCultImp] = useState(initial?.cultImp ?? 2.0);
  const [error, setError] = useState<string | null>(null);

  const palette = useMemo(() => deriveColorPalette(colorHsl), [colorHsl]);

  const dialogRef = useRef<HTMLDivElement>(null);
  const firstInputRef = useRef<HTMLInputElement>(null);

  // Focus the name field on open and trap Escape to close.
  useEffect(() => {
    firstInputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleSave = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t("partyNameRequired"));
      firstInputRef.current?.focus();
      return;
    }
    const shortVal = short.trim() || trimmed.slice(0, 4).toUpperCase();
    onSave({
      id: mode.partyId,
      name: trimmed,
      short: shortVal,
      color: palette.color,
      colorMuted: palette.colorMuted,
      textColor: palette.textColor,
      econ: clampIde(econ),
      dipl: clampIde(dipl),
      cult: clampIde(cult),
      econImp: clampImp(econImp),
      diplImp: clampImp(diplImp),
      cultImp: clampImp(cultImp),
    });
  };

  const titleKey: MessageKey =
    mode.kind === "edit" ? "editPartyTitle" : "newPartyTitle";

  const customHex = hslStringToHex(colorHsl);

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="party-dialog-title"
      onMouseDown={(e) => {
        // Click outside (on the backdrop) closes the dialog.
        if (e.target === e.currentTarget) onClose();
      }}
      data-testid="party-dialog"
    >
      <div
        ref={dialogRef}
        className="w-full max-w-md bg-card border border-card-border rounded-xl shadow-xl overflow-hidden"
      >
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-4 h-4 rounded-sm shrink-0 border border-card-border"
              style={{ background: palette.color }}
              aria-hidden
            />
            <h2
              id="party-dialog-title"
              className="font-serif text-base font-semibold truncate"
            >
              {t(titleKey)}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 grid place-items-center rounded-md text-muted-foreground hover-elevate active-elevate-2"
            aria-label={t("closeDialog")}
            data-testid="party-dialog-close"
          >
            <span aria-hidden className="text-base leading-none">
              ×
            </span>
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Name */}
          <div className="space-y-1.5">
            <label
              className="text-[11px] uppercase tracking-wider font-medium text-muted-foreground"
              htmlFor="party-dialog-name"
            >
              {t("partyNameLabel")}
            </label>
            <input
              ref={firstInputRef}
              id="party-dialog-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder={t("partyNamePlaceholder")}
              className="w-full px-3 py-2 text-sm rounded-md border border-border bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
              data-testid="party-dialog-name"
            />
          </div>

          {/* Short code */}
          <div className="space-y-1.5">
            <label
              className="text-[11px] uppercase tracking-wider font-medium text-muted-foreground"
              htmlFor="party-dialog-short"
            >
              {t("partyShortLabel")}
            </label>
            <input
              id="party-dialog-short"
              type="text"
              value={short}
              onChange={(e) => setShort(e.target.value.slice(0, 6))}
              placeholder={t("partyShortPlaceholder")}
              maxLength={6}
              className="w-full px-3 py-2 text-sm rounded-md border border-border bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
              data-testid="party-dialog-short"
            />
          </div>

          {/* Color picker */}
          <div className="space-y-2">
            <div className="text-[11px] uppercase tracking-wider font-medium text-muted-foreground">
              {t("colorLabel")}
            </div>
            <div className="flex flex-wrap gap-1.5" role="radiogroup">
              {PRESET_PARTY_COLORS.map((c) => {
                const active = c === colorHsl;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColorHsl(c)}
                    role="radio"
                    aria-checked={active}
                    aria-label={c}
                    className={`w-7 h-7 rounded-md border-2 transition-shadow ${
                      active
                        ? "border-foreground shadow-sm"
                        : "border-transparent hover-elevate"
                    }`}
                    style={{ background: c }}
                    data-testid={`party-dialog-preset-${c}`}
                  />
                );
              })}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <label
                className="text-[11px] text-muted-foreground"
                htmlFor="party-dialog-custom-color"
              >
                {t("customColorLabel")}
              </label>
              <input
                id="party-dialog-custom-color"
                type="color"
                value={customHex}
                onChange={(e) => setColorHsl(hexToHslString(e.target.value))}
                className="w-10 h-7 rounded border border-border bg-transparent cursor-pointer"
                data-testid="party-dialog-custom-color"
              />
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {customHex.toUpperCase()}
              </span>
            </div>
          </div>

          {/* Economic axis */}
          <IdeologyEditor
            label={t("econPositionLabel")}
            value={econ}
            color={palette.color}
            onChange={(v) => setEcon(clampIde(v))}
            valueLabel={t(ideologyLabelKey(econ))}
            num={num}
            testIdSuffix="econ"
          />

          {/* Diplomatic axis */}
          <IdeologyEditor
            label={t("diplPositionLabel")}
            value={dipl}
            color={palette.color}
            onChange={(v) => setDipl(clampIde(v))}
            valueLabel={t(ideologyLabelKey(dipl))}
            num={num}
            testIdSuffix="dipl"
          />

          {/* Cultural axis */}
          <IdeologyEditor
            label={t("cultPositionLabel")}
            value={cult}
            color={palette.color}
            onChange={(v) => setCult(clampIde(v))}
            valueLabel={t(ideologyLabelKey(cult))}
            num={num}
            testIdSuffix="cult"
          />

          {/* Importance divider */}
          <div className="pt-1 border-t border-border">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-3">
              {t("importanceHeader")}
            </div>

            <ImportanceEditor
              label={t("econImpLabel")}
              value={econImp}
              color={palette.color}
              onChange={(v) => setEconImp(clampImp(v))}
              valueLabel={t(importanceLabelKey(econImp))}
              num={num}
              testIdSuffix="econ-imp"
            />
            <div className="mt-3">
              <ImportanceEditor
                label={t("diplImpLabel")}
                value={diplImp}
                color={palette.color}
                onChange={(v) => setDiplImp(clampImp(v))}
                valueLabel={t(importanceLabelKey(diplImp))}
                num={num}
                testIdSuffix="dipl-imp"
              />
            </div>
            <div className="mt-3">
              <ImportanceEditor
                label={t("cultImpLabel")}
                value={cultImp}
                color={palette.color}
                onChange={(v) => setCultImp(clampImp(v))}
                valueLabel={t(importanceLabelKey(cultImp))}
                num={num}
                testIdSuffix="cult-imp"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="text-xs text-destructive"
              data-testid="party-dialog-error"
            >
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 p-4 border-t border-border bg-secondary/30">
          {canDelete && onDelete ? (
            <button
              type="button"
              onClick={onDelete}
              className="text-xs px-3 py-1.5 rounded-md border border-destructive/40 text-destructive hover-elevate active-elevate-2"
              data-testid="party-dialog-delete"
            >
              {t("deletePartyBtn")}
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="text-xs px-3 py-1.5 rounded-md border border-border hover-elevate active-elevate-2"
              data-testid="party-dialog-cancel"
            >
              {t("cancelBtn")}
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="text-xs font-semibold px-4 py-1.5 rounded-md text-background hover-elevate active-elevate-2"
              style={{ background: palette.color }}
              data-testid="party-dialog-save"
            >
              {t("saveBtn")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function IdeologyEditor({
  label,
  value,
  color,
  onChange,
  valueLabel,
  num,
  testIdSuffix,
}: {
  label: string;
  value: number;
  color: string;
  onChange: (v: number) => void;
  valueLabel: string;
  num: (n: number, fractionDigits?: number) => string;
  testIdSuffix: string;
}) {
  const fillPct = (Math.abs(value) / IDE_MAX) * 50;
  const fillLeft = value >= 0 ? 50 : 50 - fillPct;
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <label className="text-[11px] uppercase tracking-wider font-medium text-muted-foreground">
          {label}
        </label>
        <span className="text-xs font-semibold tabular-nums">
          {value > 0 ? "+" : ""}
          {num(value)}{" "}
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground font-normal">
            · {valueLabel}
          </span>
        </span>
      </div>
      <div className="relative h-6">
        <div
          className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-2 rounded-full bg-muted"
          aria-hidden
        />
        <div
          className="absolute top-1/2 -translate-y-1/2 h-2"
          style={{
            left: `${fillLeft}%`,
            width: `${fillPct}%`,
            background: color,
            opacity: 0.85,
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
          min={IDE_MIN}
          max={IDE_MAX}
          step={IDE_STEP}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="relative w-full h-6 appearance-none bg-transparent cursor-pointer accent-foreground"
          aria-label={label}
          data-testid={`party-dialog-${testIdSuffix}`}
        />
      </div>
    </div>
  );
}

function ImportanceEditor({
  label,
  value,
  color,
  onChange,
  valueLabel,
  num,
  testIdSuffix,
}: {
  label: string;
  value: number;
  color: string;
  onChange: (v: number) => void;
  valueLabel: string;
  num: (n: number, fractionDigits?: number) => string;
  testIdSuffix: string;
}) {
  const fillPct = ((value - IMP_MIN) / (IMP_MAX - IMP_MIN)) * 100;
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <label className="text-[11px] uppercase tracking-wider font-medium text-muted-foreground">
          {label}
        </label>
        <span className="text-xs font-semibold tabular-nums">
          {num(value)}{" "}
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground font-normal">
            · {valueLabel}
          </span>
        </span>
      </div>
      <div className="relative h-6">
        <div
          className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-2 rounded-full bg-muted"
          aria-hidden
        />
        <div
          className="absolute left-0 top-1/2 -translate-y-1/2 h-2 rounded-l-full"
          style={{
            width: `${fillPct}%`,
            background: color,
            opacity: 0.7,
          }}
          aria-hidden
        />
        <input
          type="range"
          min={IMP_MIN}
          max={IMP_MAX}
          step={IMP_STEP}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="relative w-full h-6 appearance-none bg-transparent cursor-pointer accent-foreground"
          aria-label={label}
          data-testid={`party-dialog-${testIdSuffix}`}
        />
      </div>
    </div>
  );
}
