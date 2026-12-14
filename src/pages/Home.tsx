import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import USMap from "@/components/USMap";
import ExpandedUSMap from "@/components/ExpandedUSMap";
import CompositionBar from "@/components/CompositionBar";
import StatePanel from "@/components/StatePanel";
import PartyEditor from "@/components/PartyEditor";
import PartyDialog, { type PartyDialogResult } from "@/components/PartyDialog";
import ParliamentChart from "@/components/ParliamentChart";
import {
  buildAllocations,
  tallyNational,
  type AllocationMethod,
  type ApportionMode,
  type ElectionMode,
  type MajorParties,
  type NationalTotals,
  type PartyImportances,
  type PartyTweaks,
  type PredictionMode,
  type RemovedParties,
  DEFAULT_MAJOR_PARTIES,
} from "@/lib/allocation";
import { PARTY_IMPORTANCES } from "@/data/stateIdeology";
import {
  FIXED_PARTY_IDS,
  PARTIES,
  PARTY_ORDER,
  USER_SLOT_IDS,
  type PartyId,
  type PartyMeta,
} from "@/lib/parties";
import { DEFAULT_PARTY_POSITIONS, type IdeologyCoord } from "@/lib/ideology";
import {
  LANGUAGES,
  LangProvider,
  useT,
  type Lang,
  type MessageKey,
} from "@/lib/i18n";
import { readUrlScenario, writeUrlScenario, type ScenarioState, type Theme } from "@/lib/urlState";
import {
  EXPANDED_STATES,
  EXPANDED_WYOMING_RULE_SIZE,
  EXPANDED_ENTITY_ABBRS,
} from "@/data/expandedEntities";

/** Subset of PartyMeta the user can override per slot via the dialog. */
type PartyOverride = Partial<
  Pick<PartyMeta, "name" | "short" | "color" | "colorMuted" | "textColor">
>;
type PartyOverrides = Partial<Record<PartyId, PartyOverride>>;

const HOUSE_SIZE_OPTIONS: Array<{ size: number; label: string; subKey: MessageKey }> = [
  { size: 50,     label: "50",      subKey: "mini"           },
  { size: 100,    label: "100",     subKey: "compact"        },
  { size: 435,    label: "435",     subKey: "today"          },
  { size: 500,    label: "500",     subKey: "rounded"        },
  { size: 538,    label: "538",     subKey: "electors"       },
  { size: 1000,   label: "1,000",   subKey: "bigChamber"     },
  { size: 11048,  label: "11,048",  subKey: "wyomingRule"    },
  { size: 100000, label: "100,000", subKey: "pureAbomination"},
];
/**
 * House-size presets for Expanded US mode (107 entities in the House).
 * 50 is replaced by 107 (entity minimum); Wyoming Rule is computed from the
 * expanded populations (the label stays in sync with EXPANDED_WYOMING_RULE_SIZE).
 */
const EXPANDED_HOUSE_SIZE_OPTIONS: Array<{ size: number; label: string; subKey: MessageKey }> = [
  { size: 107,                    label: "107",      subKey: "mini"           },
  { size: 100,                    label: "100",      subKey: "compact"        },
  { size: 435,                    label: "435",      subKey: "today"          },
  { size: 500,                    label: "500",      subKey: "rounded"        },
  { size: 538,                    label: "538",      subKey: "electors"       },
  { size: 1000,                   label: "1,000",    subKey: "bigChamber"     },
  { size: EXPANDED_WYOMING_RULE_SIZE, label: EXPANDED_WYOMING_RULE_SIZE.toLocaleString("en-US"), subKey: "wyomingRule" },
  { size: 100000,                 label: "100,000",  subKey: "pureAbomination"},
];
/** Sizes that support the Equal-by-State apportionment mode (each divides by 50 evenly). */
const EQUAL_STATE_ELIGIBLE = new Set([100, 500, 1000]);

const ELECTION_MODE_OPTIONS: Array<{
  id: ElectionMode;
  labelKey: MessageKey;
  subKey: MessageKey;
}> = [
  { id: "house",        labelKey: "modeHouse",        subKey: "modeHouseSub"        },
  { id: "senate",       labelKey: "modeSenate",       subKey: "modeSenateSub"       },
  { id: "presidential", labelKey: "modePresidential", subKey: "modePresidentialSub" },
];

const PREDICTION_MODE_OPTIONS: Array<{
  id: PredictionMode;
  labelKey: MessageKey;
  subKey: MessageKey;
}> = [
  { id: "model",  labelKey: "predModel",  subKey: "predModelSub"  },
  { id: "frozen", labelKey: "predFrozen", subKey: "predFrozenSub" },
];

const METHOD_OPTIONS: Array<{
  id: AllocationMethod;
  labelKey: MessageKey;
  subKey: MessageKey;
}> = [
  { id: "PR",    labelKey: "methodPR",    subKey: "methodPRSub" },
  { id: "FPTP",  labelKey: "methodFPTP",  subKey: "methodFPTPSub" },
  { id: "MIXED", labelKey: "methodMixed", subKey: "methodMixedSub" },
  { id: "WTA",   labelKey: "methodWTA",   subKey: "methodWTASub" },
];

/** Defaults on first paint. A shared-link hash is applied after mount so the
 *  server HTML and the first client render stay identical. */
const INITIAL_URL_STATE: Partial<ScenarioState> | null = null;

export default function Home() {
  const [lang, setLang] = useState<Lang>(INITIAL_URL_STATE?.lang ?? "en");
  const [partyPositions, setPartyPositions] = useState<
    Record<PartyId, IdeologyCoord>
  >(INITIAL_URL_STATE?.partyPositions ?? DEFAULT_PARTY_POSITIONS);
  // Per-party metadata overrides (name, short, colour) populated by the
  // Create / Edit Party dialog. Empty slots fall back to the static `PARTIES`
  // entry; user-slot defaults are placeholders ("Party 1", grey) so an
  // un-instantiated slot never leaks into the UI.
  const [partyOverrides, setPartyOverrides] = useState<PartyOverrides>(
    INITIAL_URL_STATE?.partyOverrides ?? {},
  );
  const [partyImportances, setPartyImportances] = useState<PartyImportances>(
    () => ({ ...PARTY_IMPORTANCES }),
  );

  // Build effectiveParties so getParty(p) reflects every live edit:
  //  • econ / dipl / cult  ← partyPositions
  //  • econImp / diplImp / cultImp  ← partyImportances
  //  • name, short, colour palette  ← partyOverrides
  const effectiveParties = useMemo<Record<PartyId, PartyMeta>>(() => {
    const out = {} as Record<PartyId, PartyMeta>;
    for (const p of PARTY_ORDER) {
      const ov = partyOverrides[p] ?? {};
      const imp = partyImportances[p] ?? PARTY_IMPORTANCES[p];
      out[p] = {
        ...PARTIES[p],
        ...ov,
        econ: partyPositions[p].econ,
        dipl: partyPositions[p].dipl,
        cult: partyPositions[p].cult,
        econImp: imp[0],
        diplImp: imp[1],
        cultImp: imp[2],
      };
    }
    return out;
  }, [partyPositions, partyOverrides, partyImportances]);

  return (
    <LangProvider lang={lang} effectiveParties={effectiveParties}>
      <HomePage
        lang={lang}
        setLang={setLang}
        partyPositions={partyPositions}
        setPartyPositions={setPartyPositions}
        partyOverrides={partyOverrides}
        setPartyOverrides={setPartyOverrides}
        partyImportances={partyImportances}
        setPartyImportances={setPartyImportances}
        effectiveParties={effectiveParties}
      />
    </LangProvider>
  );
}

function HomePage({
  lang,
  setLang,
  partyPositions,
  setPartyPositions,
  partyOverrides,
  setPartyOverrides,
  partyImportances,
  setPartyImportances,
  effectiveParties,
}: {
  lang: Lang;
  setLang: (l: Lang) => void;
  partyPositions: Record<PartyId, IdeologyCoord>;
  setPartyPositions: (p: Record<PartyId, IdeologyCoord>) => void;
  partyOverrides: PartyOverrides;
  setPartyOverrides: React.Dispatch<React.SetStateAction<PartyOverrides>>;
  partyImportances: PartyImportances;
  setPartyImportances: React.Dispatch<React.SetStateAction<PartyImportances>>;
  effectiveParties: Record<PartyId, PartyMeta>;
}) {
  const { t, tx, fmt, pct, getParty } = useT();
  // House mode keeps the historical default of 435 seats / FPTP.
  const [houseSize, setHouseSize] = useState(INITIAL_URL_STATE?.houseSize ?? 435);
  const [method, setMethod] = useState<AllocationMethod>(INITIAL_URL_STATE?.method ?? "FPTP");
  // Presidential mode has its own preferences, defaulting to 435 electors
  // (House-only Electoral College, no Senate +2 bonus) and Winner-Take-All.
  // House and Presidential pickers update independent state so changing one
  // doesn't bleed into the other.
  const [presidentialSize, setPresidentialSize] = useState(
    INITIAL_URL_STATE?.presidentialSize ?? 435,
  );
  const [presidentialMethod, setPresidentialMethod] = useState<AllocationMethod>(
    INITIAL_URL_STATE?.presidentialMethod ?? "WTA",
  );
  const [apportionMode, setApportionMode] = useState<ApportionMode>(
    INITIAL_URL_STATE?.apportionMode ?? "hh",
  );
  const [electionMode, setElectionMode] = useState<ElectionMode>(
    INITIAL_URL_STATE?.electionMode ?? "house",
  );
  const [predictionMode, setPredictionMode] = useState<PredictionMode>(
    INITIAL_URL_STATE?.predictionMode ?? "model",
  );
  const isFrozen = predictionMode === "frozen";

  // Expanded US mode: adds 57 non-US entities (Canadian provinces, the merged
  // Northern Territories, Mexico's states, US territories, Venezuela, Cuba,
  // the Dominican Republic, Haiti, Jamaica, the Bahamas, the Koreas, Japan,
  // the Philippines, and Greenland) to the model.
  const [expandedMode, setExpandedMode] = useState<boolean>(
    INITIAL_URL_STATE?.expandedMode ?? false,
  );
  // When toggling expanded mode, auto-correct sizes that are specific to one
  // mode: 50↔107 (entity minimum) and 11,048↔Wyoming Rule.
  const toggleExpandedMode = (next: boolean) => {
    setExpandedMode(next);
    if (next) {
      if (houseSize === 50) setHouseSize(107);
      else if (houseSize === 11048) setHouseSize(EXPANDED_WYOMING_RULE_SIZE);
      if (presidentialSize === 50) setPresidentialSize(107);
      else if (presidentialSize === 11048) setPresidentialSize(EXPANDED_WYOMING_RULE_SIZE);
    } else {
      if (houseSize === 107) setHouseSize(50);
      else if (houseSize === EXPANDED_WYOMING_RULE_SIZE) setHouseSize(11048);
      if (presidentialSize === 107) setPresidentialSize(50);
      else if (presidentialSize === EXPANDED_WYOMING_RULE_SIZE) setPresidentialSize(11048);
    }
  };

  // Visual theme. Light is the default; dark / rwb / roma each set a class
  // on <html> that flips the CSS variables in index.css.
  const [theme, setTheme] = useState<Theme>(INITIAL_URL_STATE?.theme ?? "light");
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("dark", "theme-rwb", "theme-roma");
    if (theme === "dark") root.classList.add("dark");
    else if (theme === "rwb") root.classList.add("theme-rwb");
    else if (theme === "roma") root.classList.add("theme-roma");
  }, [theme]);
  const showHouseSizePicker = electionMode !== "senate";
  // Pure Abomination (100,000 seats) is only meaningful in the House. It is
  // hidden from Presidential and Senate pickers.
  const allowPureAbomination = electionMode === "house";
  // Senate elections always use Mixed allocation (a mix of statewide PR and
  // FPTP across each state's two seats), and the user is not given the
  // option to change it. The previously-chosen House/Presidential method
  // values are preserved so switching back restores the user's preference.
  const showMethodPicker = electionMode !== "senate";

  // The size and method actually fed into buildAllocations depend on mode.
  // Senate ignores the size (always 100 across the 50 fullStates) but we
  // still pass `houseSize` into buildAllocations for consistency.
  const effectiveHouseSize =
    electionMode === "presidential" ? presidentialSize : houseSize;
  const effectiveMethod: AllocationMethod =
    electionMode === "senate"
      ? "MIXED"
      : electionMode === "presidential"
        ? presidentialMethod
        : method;
  // The size displayed in the picker (matches whichever per-mode state we
  // are currently editing). Senate hides the picker entirely.
  const displaySize =
    electionMode === "presidential" ? presidentialSize : houseSize;
  // The method displayed as "active" in the method picker.
  const displayMethod =
    electionMode === "presidential" ? presidentialMethod : method;

  const setDisplaySize = (size: number) => {
    if (electionMode === "presidential") setPresidentialSize(size);
    else setHouseSize(size);
  };
  const setDisplayMethod = (m: AllocationMethod) => {
    if (electionMode === "presidential") setPresidentialMethod(m);
    else setMethod(m);
  };

  // Active house-size options depend on expanded mode.
  const activeSizeOptions = expandedMode ? EXPANDED_HOUSE_SIZE_OPTIONS : HOUSE_SIZE_OPTIONS;
  // Active equal-state sizes: in expanded mode, no standard presets divide evenly
  // by 70, so equal-state apportionment is disabled.
  const activeEqualStateEligible = expandedMode ? new Set<number>() : EQUAL_STATE_ELIGIBLE;

  // Auto-reset equal-state mode when switching to a size that doesn't support it.
  useEffect(() => {
    if (!activeEqualStateEligible.has(effectiveHouseSize)) setApportionMode("hh");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveHouseSize, expandedMode]);
  // Pure Abomination is only meaningful in House mode — bounce back to 435 if
  // the user switches to Senate/Presidential while House size is still 100,000.
  useEffect(() => {
    if (!allowPureAbomination && houseSize === 100000) setHouseSize(435);
  }, [allowPureAbomination, houseSize]);
  const [selectedState, setSelectedState] = useState<string | null>(null);
  // Fullscreen overlay for the map + National Overview block.
  const [isFullscreen, setIsFullscreen] = useState(false);
  // Esc closes the fullscreen overlay; body scroll is locked while it's open.
  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen]);
  const [partyTweaks, setPartyTweaks] = useState<PartyTweaks>(
    INITIAL_URL_STATE?.partyTweaks ?? {},
  );
  // User-slot parties (U1–U5) start removed: they exist in the data model
  // but don't appear anywhere until the user clicks Create Party, which
  // promotes the next free slot via `instantiatedSlots` and lifts it out
  // of `removedParties` here.
  const [removedParties, setRemovedParties] = useState<Set<PartyId>>(
    () => INITIAL_URL_STATE?.removedParties ?? new Set<PartyId>(USER_SLOT_IDS),
  );
  // Slots currently active (i.e. shown in the editor / map / charts).
  // Initial value: just the seven canonical fixed parties.
  const [instantiatedSlots, setInstantiatedSlots] = useState<Set<PartyId>>(
    () => INITIAL_URL_STATE?.instantiatedSlots ?? new Set<PartyId>(FIXED_PARTY_IDS),
  );
  // Dialog control: null = closed, "new" = create-mode, PartyId = edit-mode.
  const [dialogTarget, setDialogTarget] = useState<PartyId | "new" | null>(
    null,
  );

  // Major Party System: global on/off + per-party star designation.
  const [majorPartiesEnabled, setMajorPartiesEnabled] = useState(
    INITIAL_URL_STATE?.majorPartiesEnabled ?? true,
  );
  const [majorParties, setMajorParties] = useState<Set<PartyId>>(
    () => INITIAL_URL_STATE?.majorParties ?? new Set<PartyId>(DEFAULT_MAJOR_PARTIES as Set<PartyId>),
  );
  // Scale multiplier for the Major-Party System effects (0 = none, 1 = full,
  // 2 = double). Lets users dial how strong the structural advantage is.
  const [majorPartyScale, setMajorPartyScale] = useState<number>(
    INITIAL_URL_STATE?.majorPartyScale ?? 1,
  );

  const activeMajorParties = useMemo<MajorParties>(
    () =>
      majorPartiesEnabled
        ? majorParties
        : (new Set<PartyId>() as MajorParties),
    [majorPartiesEnabled, majorParties],
  );

  // Scenario title and note (encoded in URL).
  const [scenarioTitle, setScenarioTitle] = useState(INITIAL_URL_STATE?.title ?? "");
  const [scenarioNote, setScenarioNote] = useState(INITIAL_URL_STATE?.note ?? "");

  // Title editor dialog open/close state.
  const [titleDialogOpen, setTitleDialogOpen] = useState(false);

  // Copy-link button state: show a brief "Copied!" confirmation.
  const [copied, setCopied] = useState(false);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyLink = useCallback(() => {
    navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true);
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
      copyTimeoutRef.current = setTimeout(() => setCopied(false), 2000);
    });
  }, []);

  // Apply a shared-link hash after mount. The write effect waits for this
  // so the first commit cannot clobber the hash with defaults.
  const [urlReady, setUrlReady] = useState(false);
  useEffect(() => {
    const url = readUrlScenario();
    if (url) {
      if (url.lang) setLang(url.lang);
      if (url.partyPositions) setPartyPositions(url.partyPositions);
      if (url.partyOverrides) setPartyOverrides(url.partyOverrides);
      if (url.houseSize != null) setHouseSize(url.houseSize);
      if (url.method) setMethod(url.method);
      if (url.presidentialSize != null) setPresidentialSize(url.presidentialSize);
      if (url.presidentialMethod) setPresidentialMethod(url.presidentialMethod);
      if (url.apportionMode) setApportionMode(url.apportionMode);
      if (url.electionMode) setElectionMode(url.electionMode);
      if (url.predictionMode) setPredictionMode(url.predictionMode);
      if (url.expandedMode != null) setExpandedMode(url.expandedMode);
      if (url.theme) setTheme(url.theme);
      if (url.partyTweaks) setPartyTweaks(url.partyTweaks);
      if (url.removedParties) setRemovedParties(new Set(url.removedParties));
      if (url.instantiatedSlots) setInstantiatedSlots(new Set(url.instantiatedSlots));
      if (url.majorPartiesEnabled != null) setMajorPartiesEnabled(url.majorPartiesEnabled);
      if (url.majorParties) setMajorParties(new Set(url.majorParties));
      if (url.majorPartyScale != null) setMajorPartyScale(url.majorPartyScale);
      if (url.title != null) setScenarioTitle(url.title);
      if (url.note != null) setScenarioNote(url.note);
    }
    setUrlReady(true);
  }, [setLang, setPartyPositions, setPartyOverrides]);

  // Sync all mutable state to the URL hash on every change.
  useEffect(() => {
    if (!urlReady) return;
    writeUrlScenario({
      lang,
      partyTweaks,
      partyPositions,
      partyOverrides,
      removedParties,
      instantiatedSlots,
      houseSize,
      method,
      presidentialSize,
      presidentialMethod,
      majorPartiesEnabled,
      majorParties,
      majorPartyScale,
      title: scenarioTitle,
      note: scenarioNote,
      apportionMode,
      electionMode,
      predictionMode,
      theme,
      expandedMode,
    });
  }, [urlReady, lang, partyTweaks, partyPositions, partyOverrides, removedParties, instantiatedSlots, houseSize, method, presidentialSize, presidentialMethod, majorPartiesEnabled, majorParties, majorPartyScale, scenarioTitle, scenarioNote, apportionMode, electionMode, predictionMode, theme, expandedMode]);

  const toggleRemoved = (p: PartyId) => {
    setRemovedParties((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
    setPartyTweaks((prev) => {
      if (!prev[p]) return prev;
      const next = { ...prev };
      delete next[p];
      return next;
    });
  };

  // Find the lowest-numbered user slot that is not currently instantiated.
  const nextFreeSlot = USER_SLOT_IDS.find((s) => !instantiatedSlots.has(s));
  const hasFreeSlot = nextFreeSlot !== undefined;

  const openCreateDialog = () => {
    if (!hasFreeSlot) return;
    setDialogTarget("new");
  };
  const openEditDialog = (p: PartyId) => setDialogTarget(p);
  const closeDialog = () => setDialogTarget(null);

  /**
   * Persist a party edit/create from the dialog. For "new" we promote the
   * pre-allocated free slot; for an edit we just update the override map.
   * Ideology coords are tracked separately in `partyPositions` so the
   * redistribution logic picks them up immediately.
   */
  const saveParty = (result: PartyDialogResult) => {
    setPartyOverrides((prev) => ({
      ...prev,
      [result.id]: {
        name: result.name,
        short: result.short,
        color: result.color,
        colorMuted: result.colorMuted,
        textColor: result.textColor,
      },
    }));
    setPartyPositions({
      ...partyPositions,
      [result.id]: { econ: result.econ, dipl: result.dipl, cult: result.cult },
    });
    setPartyImportances((prev) => ({
      ...prev,
      [result.id]: [result.econImp, result.diplImp, result.cultImp] as [number, number, number],
    }));
    if (dialogTarget === "new") {
      setInstantiatedSlots((prev) => {
        const next = new Set(prev);
        next.add(result.id);
        return next;
      });
      setRemovedParties((prev) => {
        const next = new Set(prev);
        next.delete(result.id);
        return next;
      });
    }
    closeDialog();
  };

  /**
   * Delete a party. For user-slot parties, the slot is fully decommissioned:
   * removed from `instantiatedSlots`, returned to `removedParties` so the
   * data model still has zero contributions from it, override / position /
   * tweak cleared. For fixed parties, "delete" reverts the override and
   * removes the party from the model (chip strip restores it later).
   */
  const deleteParty = (p: PartyId) => {
    setPartyOverrides((prev) => {
      if (!prev[p]) return prev;
      const next = { ...prev };
      delete next[p];
      return next;
    });
    setPartyPositions({
      ...partyPositions,
      [p]: { ...DEFAULT_PARTY_POSITIONS[p] },
    });
    setPartyImportances((prev) => ({
      ...prev,
      [p]: [...PARTY_IMPORTANCES[p]] as [number, number, number],
    }));
    setPartyTweaks((prev) => {
      if (!prev[p]) return prev;
      const next = { ...prev };
      delete next[p];
      return next;
    });
    setRemovedParties((prev) => {
      const next = new Set(prev);
      next.add(p);
      return next;
    });
    if (USER_SLOT_IDS.includes(p)) {
      setInstantiatedSlots((prev) => {
        const next = new Set(prev);
        next.delete(p);
        return next;
      });
    }
    closeDialog();
  };

  const resetEditor = () => {
    setPartyTweaks({});
    setRemovedParties(new Set<PartyId>(USER_SLOT_IDS));
    setPartyPositions(DEFAULT_PARTY_POSITIONS);
    setPartyOverrides({});
    setPartyImportances({ ...PARTY_IMPORTANCES });
    setInstantiatedSlots(new Set<PartyId>(FIXED_PARTY_IDS));
    setMajorPartiesEnabled(true);
    setMajorParties(new Set<PartyId>(DEFAULT_MAJOR_PARTIES as Set<PartyId>));
    setMajorPartyScale(1);
    setApportionMode("hh");
    setScenarioTitle("");
    setScenarioNote("");
  };

  // Aggregate "any change" check for the Reset button.
  const tweaksActive = Object.values(partyTweaks).some(
    (v) => Math.abs(v ?? 0) > 0.05,
  );
  const positionsActive = PARTY_ORDER.some((p) => {
    const cur = partyPositions[p];
    const def = DEFAULT_PARTY_POSITIONS[p];
    return (
      Math.abs(cur.econ - def.econ) > 0.05 ||
      Math.abs(cur.dipl - def.dipl) > 0.05 ||
      Math.abs(cur.cult - def.cult) > 0.05
    );
  });
  const overridesActive = Object.keys(partyOverrides).length > 0;
  const removalsActive = FIXED_PARTY_IDS.some((p) => removedParties.has(p));
  const userSlotsActive = USER_SLOT_IDS.some((p) => instantiatedSlots.has(p));
  const importancesActive = PARTY_ORDER.some((p) => {
    const cur = partyImportances[p];
    const def = PARTY_IMPORTANCES[p];
    return (
      Math.abs(cur[0] - def[0]) > 0.05 ||
      Math.abs(cur[1] - def[1]) > 0.05 ||
      Math.abs(cur[2] - def[2]) > 0.05
    );
  });
  const majorPartySystemChanged =
    !majorPartiesEnabled ||
    majorParties.size !== 2 ||
    !majorParties.has("D") ||
    !majorParties.has("R") ||
    Math.abs(majorPartyScale - 1) > 0.005;
  const titleOrNoteActive = scenarioTitle.trim().length > 0 || scenarioNote.trim().length > 0;
  const hasAnyChange =
    tweaksActive ||
    positionsActive ||
    importancesActive ||
    overridesActive ||
    removalsActive ||
    userSlotsActive ||
    majorPartySystemChanged ||
    titleOrNoteActive;

  // "New" mode (synthetic) and "Old" mode (frozen, 2024 baseline) differ
  // ONLY in the source of the per-state pre-adjustment vote shares. Everything
  // else — sliders, removed parties, major-party boost, ideology shifts —
  // applies in both modes, so the user can sweep adjustments against either
  // baseline and watch the seat counts move from there.
  const baselineSource = isFrozen ? "real2024" : "synthetic";

  const set = useMemo(
    () =>
      buildAllocations(
        effectiveHouseSize,
        partyTweaks,
        {},
        removedParties,
        effectiveMethod,
        partyPositions,
        activeMajorParties,
        partyImportances,
        apportionMode,
        electionMode,
        majorPartyScale,
        baselineSource,
        expandedMode,
      ),
    [effectiveHouseSize, partyTweaks, removedParties, effectiveMethod, partyPositions, activeMajorParties, partyImportances, apportionMode, electionMode, majorPartyScale, baselineSource, expandedMode],
  );
  const totals = useMemo(() => tallyNational(set), [set]);

  // "Hypothetical" only flags House mode size changes; Presidential 538 is the
  // canonical Electoral College count, not a hypothetical.
  const isHypothetical = electionMode === "house" && houseSize !== 435;
  const totalSeatChanges = useMemo(() => {
    let n = 0;
    for (const a of set.states) {
      for (const p of PARTY_ORDER) {
        n += Math.abs(a.seats[p] - a.baselineSeats[p]);
      }
    }
    return n / 2;
  }, [set]);

  const tiedStates = useMemo(
    () => set.states.filter((a) => a.plurality === "TIED" && a.totalSeats > 0).length,
    [set],
  );

  const partyTweakCount = Object.entries(partyTweaks).filter(
    ([p, v]) =>
      instantiatedSlots.has(p as PartyId) &&
      !removedParties.has(p as PartyId) &&
      Math.abs(v ?? 0) > 0.05,
  ).length;
  // Only count "removed" parties the user can actually see — un-instantiated
  // user slots live permanently in `removedParties` for safety, but they
  // shouldn't inflate the editor badge.
  const removedCount = Array.from(removedParties).filter((p) =>
    instantiatedSlots.has(p),
  ).length;
  const userPartiesCount = USER_SLOT_IDS.filter((p) =>
    instantiatedSlots.has(p),
  ).length;
  const editorBadgeCount = partyTweakCount + removedCount + userPartiesCount;

  const visibleParties = PARTY_ORDER.filter(
    (p) => instantiatedSlots.has(p) && !removedParties.has(p),
  );
  const majorityParty = totals.coalition?.leadParty ?? null;
  const minorityParty = useMemo(() => {
    if (!totals.coalition) return null;
    const coalSet = new Set(totals.coalition.members);
    let best: (typeof PARTY_ORDER)[number] | null = null;
    let bestSeats = -1;
    for (const p of visibleParties) {
      if (!coalSet.has(p)) {
        const s = totals.seats[p] ?? 0;
        if (s > bestSeats) { bestSeats = s; best = p; }
      }
    }
    return best;
  }, [totals, visibleParties]);

  // Header subtitle reflects the election mode and total chamber size.
  // - house: "435 seats" or "1,000 hypothetical seats"
  // - senate: "Senate · 100 seats"
  // - presidential: "Presidential · 538 electors"
  let seatsLabel: string;
  if (electionMode === "senate") {
    seatsLabel = `${t("modeSenate")} · ${fmt(set.effectiveSize)} ${t("seats")}`;
  } else if (electionMode === "presidential") {
    seatsLabel = `${t("modePresidential")} · ${fmt(set.effectiveSize)} ${t("electors")}`;
  } else {
    seatsLabel = isHypothetical
      ? `${fmt(set.effectiveSize)} ${t("hypothetical")}`
      : `${fmt(435)} ${t("seatPlural")}`;
  }

  return (
    <div className="min-h-screen w-full bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="max-w-7xl mx-auto px-6 py-5 flex items-center justify-between gap-6 flex-wrap">
          <div className="flex items-center gap-3 min-w-0 max-w-full">
            <div
              className="w-9 h-9 rounded-md grid place-items-center font-serif text-lg font-bold text-white flex-shrink-0"
              style={{
                background:
                  "linear-gradient(135deg, hsl(212, 75%, 42%), hsl(358, 70%, 48%))",
              }}
            >
              ☆
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <div className="font-serif text-xl font-semibold leading-tight truncate">
                  {scenarioTitle.trim()
                    ? scenarioTitle.trim()
                    : electionMode === "senate"
                      ? tx(`${t("appTitle")} · ${t("modeSenate")}`)
                      : tx(
                          `${t("appTitle")} · ${t(
                            METHOD_OPTIONS.find((o) => o.id === effectiveMethod)!.labelKey,
                          )} ${t("perStateSuffix")}`,
                        )}
                </div>
                <button
                  type="button"
                  onClick={() => setTitleDialogOpen(true)}
                  aria-label={t("editScenarioTitle")}
                  title={t("editScenarioTitle")}
                  className="flex-shrink-0 p-1 rounded hover:bg-secondary/60 text-muted-foreground hover:text-foreground transition-colors"
                >
                  <svg width="13" height="13" viewBox="0 0 13 13" fill="none" aria-hidden="true">
                    <path d="M9.5 1.5a1.414 1.414 0 012 2L4 11H1.5V8.5L9.5 1.5z" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </button>
              </div>
              <div className="text-xs text-muted-foreground">
                {scenarioNote.trim()
                  ? scenarioNote.trim()
                  : tx(`${t("subtitleSeats")} ${seatsLabel}`)}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4 flex-wrap justify-end">
            <button
              type="button"
              onClick={copyLink}
              data-testid="copy-link-btn"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors ${
                copied
                  ? "border-green-500/60 bg-green-500/10 text-green-700 dark:text-green-400"
                  : "border-border bg-secondary/40 text-foreground hover-elevate"
              }`}
            >
              {copied ? (
                <>
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                    <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  {t("linkCopied")}
                </>
              ) : (
                <>
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                    <rect x="4" y="1" width="7" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.2"/>
                    <path d="M1 4.5v5A1.5 1.5 0 002.5 11H8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
                  </svg>
                  {t("copyLink")}
                </>
              )}
            </button>
            <LanguageSwitcher lang={lang} setLang={setLang} />
            <ThemeSwitcher theme={theme} setTheme={setTheme} />
            <div className="hidden md:flex items-center gap-3 text-xs text-muted-foreground flex-wrap justify-end max-w-[420px]">
              {visibleParties.map((p) => (
                <Legend key={p} label={getParty(p).short} color={getParty(p).color} />
              ))}
              <Legend label={t("tied")} color="hsl(220, 6%, 65%)" />
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {/* Election mode + Prediction mode */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Election mode (House / Senate / Presidential) */}
          <div className="bg-card border border-card-border rounded-xl shadow-sm p-4 flex flex-col gap-3 min-w-0">
            <div className="min-w-0">
              <div className="text-xs uppercase tracking-wider text-muted-foreground">
                {t("electionMode")}
              </div>
              <div className="font-serif text-base font-semibold">
                {t("electionModeQuestion")}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {t("electionModeDesc")}
              </div>
            </div>
            <div
              className="inline-flex items-center rounded-lg border border-border bg-secondary/40 p-1 self-start flex-wrap gap-1 max-w-full"
              role="tablist"
              aria-label={t("electionMode")}
            >
              {ELECTION_MODE_OPTIONS.map((opt) => {
                const active = electionMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setElectionMode(opt.id)}
                    aria-pressed={active}
                    data-testid={`election-mode-${opt.id}`}
                    className={`px-3 py-1.5 rounded-md text-sm font-medium leading-tight transition-colors min-w-0 ${
                      active
                        ? "bg-foreground text-background shadow-sm"
                        : "text-foreground hover-elevate"
                    }`}
                  >
                    <div className="truncate">{t(opt.labelKey)}</div>
                    <div
                      className={`text-[10px] uppercase tracking-wider mt-0.5 truncate ${
                        active ? "text-background/70" : "text-muted-foreground"
                      }`}
                    >
                      {t(opt.subKey)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Prediction mode (Model vs Frozen real results) */}
          <div className="bg-card border border-card-border rounded-xl shadow-sm p-4 flex flex-col gap-3 min-w-0">
            <div className="min-w-0">
              <div className="text-xs uppercase tracking-wider text-muted-foreground">
                {t("predictionMode")}
              </div>
              <div className="font-serif text-base font-semibold">
                {t("predictionModeQuestion")}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {t(predictionMode === "frozen" ? "predFrozenSub" : "predModelSub")}
              </div>
            </div>
            <div
              className="inline-flex items-center rounded-lg border border-border bg-secondary/40 p-1 self-start flex-wrap gap-1 max-w-full"
              role="tablist"
              aria-label={t("predictionMode")}
            >
              {PREDICTION_MODE_OPTIONS.map((opt) => {
                const active = predictionMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPredictionMode(opt.id)}
                    aria-pressed={active}
                    data-testid={`prediction-mode-${opt.id}`}
                    className={`px-3 py-1.5 rounded-md text-sm font-medium leading-tight transition-colors min-w-0 ${
                      active
                        ? "bg-foreground text-background shadow-sm"
                        : "text-foreground hover-elevate"
                    }`}
                  >
                    <div className="truncate">{t(opt.labelKey)}</div>
                    <div
                      className={`text-[10px] uppercase tracking-wider mt-0.5 truncate ${
                        active ? "text-background/70" : "text-muted-foreground"
                      }`}
                    >
                      {t(opt.subKey)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Expanded US mode toggle */}
        <div className="bg-card border border-card-border rounded-xl shadow-sm p-4 flex items-start gap-4">
          <div className="flex-1 min-w-0">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">
              {t("expandedSection")}
            </div>
            <div className="font-serif text-base font-semibold">
              {t("expandedQuestion")}
            </div>
            <div className="text-xs text-muted-foreground mt-0.5">
              {t("expandedDesc", { wyoming: EXPANDED_WYOMING_RULE_SIZE.toLocaleString("en-US") })}
            </div>
          </div>
          <button
            type="button"
            onClick={() => toggleExpandedMode(!expandedMode)}
            aria-pressed={expandedMode}
            data-testid="expanded-mode-toggle"
            title={expandedMode ? t("expandedTitleOn") : t("expandedTitleOff")}
            className={`flex-shrink-0 mt-1 relative w-11 h-6 rounded-full transition-colors border ${
              expandedMode
                ? "bg-foreground border-foreground"
                : "bg-secondary border-border"
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-background shadow-sm transition-transform ${
                expandedMode ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {/* Allocation method + House size */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {showMethodPicker ? (
            <div className="bg-card border border-card-border rounded-xl shadow-sm p-4 flex flex-col gap-3">
              <div>
                <div className="text-xs uppercase tracking-wider text-muted-foreground">
                  {t("method")}
                </div>
                <div className="font-serif text-base font-semibold">
                  {t("methodQuestion")}
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  {t("methodDesc")}
                </div>
              </div>
              <div
                className="inline-flex items-center rounded-lg border border-border bg-secondary/40 p-1 self-start flex-wrap gap-1"
                role="tablist"
                aria-label={t("method")}
              >
                {METHOD_OPTIONS.map((opt) => {
                  const active = displayMethod === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDisplayMethod(opt.id)}
                      aria-pressed={active}
                      data-testid={`method-${opt.id}`}
                      className={`px-3 py-1.5 rounded-md text-sm font-medium leading-tight transition-colors ${
                        active
                          ? "bg-foreground text-background shadow-sm"
                          : "text-foreground hover-elevate"
                      }`}
                    >
                      <div>{t(opt.labelKey)}</div>
                      <div
                        className={`text-[10px] uppercase tracking-wider mt-0.5 ${
                          active ? "text-background/70" : "text-muted-foreground"
                        }`}
                      >
                        {t(opt.subKey)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            // Senate mode: method is fixed and not user-selectable. Render an
            // empty placeholder div so the grid stays balanced (the second
            // column — house size / senate notice — still renders below).
            <div />
          )}

          <div className="bg-card border border-card-border rounded-xl shadow-sm p-4 flex flex-col gap-3">
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground">
                {t("houseSize")}
              </div>
              <div className="font-serif text-base font-semibold">
                {t("houseSizeQuestion")}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {t("houseSizeDesc")}
              </div>
            </div>
            {showHouseSizePicker ? (
              <div className="inline-flex items-center rounded-lg border border-border bg-secondary/40 p-1 self-start flex-wrap gap-1 max-w-full">
                {activeSizeOptions
                  // Pure Abomination is only meaningful in House mode.
                  .filter((opt) => opt.size !== 100000 || allowPureAbomination)
                  .map((opt) => {
                    const active = displaySize === opt.size;
                    return (
                      <button
                        key={opt.size}
                        type="button"
                        onClick={() => setDisplaySize(opt.size)}
                        aria-pressed={active}
                        data-testid={`house-size-${opt.size}`}
                        className={`px-4 py-2 rounded-md text-sm font-medium leading-tight transition-colors min-w-0 ${
                          active
                            ? "bg-foreground text-background shadow-sm"
                            : "text-foreground hover-elevate"
                        }`}
                      >
                        <div className="tabular-nums">{fmt(opt.size)}</div>
                        <div
                          className={`text-[10px] uppercase tracking-wider mt-0.5 truncate ${
                            active ? "text-background/70" : "text-muted-foreground"
                          }`}
                        >
                          {t(opt.subKey)}
                        </div>
                      </button>
                    );
                  })}
              </div>
            ) : (
              <div className="text-xs text-muted-foreground italic px-1">
                {t("modeSenate")} · {fmt(100)} {t("seats")}
              </div>
            )}

            {/* Equal-state apportionment toggle — only for 100 / 500 / 1000 (disabled in expanded mode) */}
            {activeEqualStateEligible.has(effectiveHouseSize) && (
              <div className="flex flex-col gap-1.5">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
                  {t("apportionSection")}
                </div>
                <div className="inline-flex items-center rounded-lg border border-border bg-secondary/40 p-1 self-start gap-1">
                  {(["hh", "equal"] as const).map((mode) => {
                    const active = apportionMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setApportionMode(mode)}
                        aria-pressed={active}
                        data-testid={`apportion-${mode}`}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                          active
                            ? "bg-foreground text-background shadow-sm"
                            : "text-foreground hover-elevate"
                        }`}
                      >
                        {mode === "hh" ? t("huntingtonHill") : t("equalState")}
                      </button>
                    );
                  })}
                </div>
                {apportionMode === "equal" && (
                  <p className="text-[10px] text-muted-foreground leading-snug max-w-xs">
                    {t("equalStateDesc")}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Composition + headline stats */}
        <div className="bg-card border border-card-border rounded-xl shadow-sm overflow-hidden p-5">
          <CompositionBar totals={totals} removedParties={removedParties} electionMode={electionMode} />
          <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-2 text-center">
            {majorityParty && (
              <SmallStat
                label={t("voteMajority")}
                value={pct(totals.voteShare[majorityParty] ?? 0)}
                tone={getParty(majorityParty).textColor}
              />
            )}
            <SmallStat
              label={t("seatShifts")}
              value={fmt(Math.round(totalSeatChanges))}
              highlight={totalSeatChanges > 0}
            />
            <SmallStat
              label={t("tiedStates")}
              value={fmt(tiedStates)}
              highlight={tiedStates > 0}
              tone={tiedStates > 0 ? "hsl(220, 10%, 38%)" : undefined}
            />
            {minorityParty && (
              <SmallStat
                label={t("voteMinority")}
                value={pct(totals.voteShare[minorityParty] ?? 0)}
                tone={getParty(minorityParty).textColor}
              />
            )}
          </div>
        </div>

        {/* What-if editors */}
        <div className="bg-card border border-card-border rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-border flex items-center justify-between gap-3 flex-wrap">
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground">
                {t("whatIfEditors")}
              </div>
              <div className="font-serif text-base font-semibold">
                {t("reshapeElectorate")}
                {editorBadgeCount > 0 && (
                  <span className="ml-2 inline-flex items-center justify-center text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/40 align-middle">
                    {fmt(editorBadgeCount)} {t("active")}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                {t("reshapeDesc")}
              </div>
            </div>
          </div>

          <div className="p-5">
            <PartyEditor
              tweaks={partyTweaks}
              onChange={setPartyTweaks}
              removedParties={removedParties}
              onToggleRemoved={toggleRemoved}
              instantiatedSlots={instantiatedSlots}
              onEditParty={openEditDialog}
              onCreateParty={openCreateDialog}
              hasFreeSlot={hasFreeSlot}
              hasAnyChange={hasAnyChange}
              onReset={resetEditor}
              majorPartiesEnabled={majorPartiesEnabled}
              onToggleMajorSystem={() =>
                setMajorPartiesEnabled((e) => !e)
              }
              majorParties={majorParties}
              onToggleMajorParty={(p) => {
                setMajorParties((prev) => {
                  const next = new Set(prev);
                  if (next.has(p)) next.delete(p);
                  else next.add(p);
                  return next;
                });
              }}
              majorPartyScale={majorPartyScale}
              onChangeMajorPartyScale={setMajorPartyScale}
            />
          </div>
        </div>

        {/* Map + side panel */}
        <div
          className={
            isFullscreen
              ? "fixed inset-0 z-50 bg-background overflow-auto p-4 grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start"
              : "grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start"
          }
        >
          <div className="bg-card border border-card-border rounded-xl shadow-sm p-4">
            <div className="flex items-center justify-between mb-3 px-1">
              <div>
                <div className="text-xs uppercase tracking-wider text-muted-foreground">
                  {t("geographicMap")}
                </div>
                <div className="font-serif text-base font-semibold">
                  {t("geographicMapDesc")}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {selectedState && (
                  <button
                    type="button"
                    onClick={() => setSelectedState(null)}
                    className="text-xs px-2.5 py-1 rounded-md border border-border hover-elevate"
                  >
                    {t("clearSelection")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsFullscreen((v) => !v)}
                  aria-pressed={isFullscreen}
                  data-testid="fullscreen-toggle"
                  className="text-xs px-2.5 py-1 rounded-md border border-border hover-elevate"
                >
                  {isFullscreen ? t("fullscreenExit") : t("fullscreenEnter")}
                </button>
              </div>
            </div>
            {expandedMode ? (
              <ExpandedUSMap
                allocations={set.byState}
                selectedState={selectedState}
                onSelectState={setSelectedState}
              />
            ) : (
              <USMap
                allocations={set.byState}
                selectedState={selectedState}
                onSelectState={setSelectedState}
              />
            )}
          </div>

          <div>
            {selectedState && !isFullscreen ? (
              <StatePanel
                abbr={selectedState}
                allocation={set.byState[selectedState]}
                removedParties={removedParties}
                onClose={() => setSelectedState(null)}
              />
            ) : (
              <NationalPanel totals={totals} removedParties={removedParties} electionMode={electionMode} />
            )}
          </div>
        </div>

        {/* Seating chart */}
        <div className="bg-card border border-card-border rounded-xl shadow-sm overflow-hidden p-5">
          <ParliamentChart totals={totals} removedParties={removedParties} />
        </div>

        <footer className="text-xs text-muted-foreground text-center pb-6">
          {t("footer")}
        </footer>
      </main>

      {dialogTarget !== null && (() => {
        const partyId: PartyId =
          dialogTarget === "new" ? (nextFreeSlot as PartyId) : dialogTarget;
        const isNew = dialogTarget === "new";
        const initial: PartyMeta = effectiveParties[partyId];
        return (
          <PartyDialog
            mode={
              isNew
                ? { kind: "create", partyId }
                : { kind: "edit", partyId, initial }
            }
            canDelete={!isNew}
            onSave={saveParty}
            onDelete={isNew ? undefined : () => deleteParty(partyId)}
            onClose={closeDialog}
          />
        );
      })()}

      {titleDialogOpen && (
        <ScenarioTitleDialog
          initialTitle={scenarioTitle}
          initialNote={scenarioNote}
          onSave={(title, note) => {
            setScenarioTitle(title);
            setScenarioNote(note);
            setTitleDialogOpen(false);
          }}
          onClose={() => setTitleDialogOpen(false)}
        />
      )}
    </div>
  );
}

function LanguageSwitcher({
  lang,
  setLang,
}: {
  lang: Lang;
  setLang: (l: Lang) => void;
}) {
  const { t } = useT();
  return (
    <div
      className="inline-flex items-center rounded-lg border border-border bg-secondary/40 p-1"
      role="group"
      aria-label={t("language")}
    >
      {LANGUAGES.map((l) => {
        const active = lang === l.code;
        return (
          <button
            key={l.code}
            type="button"
            onClick={() => setLang(l.code)}
            aria-pressed={active}
            data-testid={`lang-${l.code}`}
            title={l.label}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold leading-tight transition-colors ${
              active
                ? "bg-foreground text-background shadow-sm"
                : "text-foreground hover-elevate"
            }`}
          >
            {l.flag}
          </button>
        );
      })}
    </div>
  );
}

/** Available themes for the ThemeSwitcher.  The glyph stays compact in the
 *  header chrome; the full label is exposed through the accessible title /
 *  aria-label so screen readers and tooltips announce it properly. */
const THEME_OPTIONS: Array<{ code: Theme; glyph: string; labelKey: MessageKey }> = [
  { code: "light", glyph: "☀",  labelKey: "themeLight" },
  { code: "dark",  glyph: "☾",  labelKey: "themeDark"  },
  { code: "rwb",   glyph: "★",  labelKey: "themeRwb"   },
  { code: "roma",  glyph: "❦",  labelKey: "themeRoma"  },
];

function ThemeSwitcher({
  theme,
  setTheme,
}: {
  theme: Theme;
  setTheme: (t: Theme) => void;
}) {
  const { t } = useT();
  return (
    <div
      className="inline-flex items-center rounded-lg border border-border bg-secondary/40 p-1"
      role="group"
      aria-label={t("theme")}
    >
      {THEME_OPTIONS.map((opt) => {
        const active = theme === opt.code;
        const label = t(opt.labelKey);
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => setTheme(opt.code)}
            aria-pressed={active}
            aria-label={label}
            data-testid={`theme-${opt.code}`}
            title={label}
            className={`px-2.5 py-1 rounded-md text-[13px] leading-none transition-colors ${
              active
                ? "bg-foreground text-background shadow-sm"
                : "text-foreground hover-elevate"
            }`}
          >
            <span aria-hidden="true">{opt.glyph}</span>
          </button>
        );
      })}
    </div>
  );
}

function Legend({ label, color }: { label: string; color: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span
        className="inline-block w-3 h-3 rounded-sm border border-card-border"
        style={{ background: color }}
      />
      {label}
    </span>
  );
}

function SmallStat({
  label,
  value,
  highlight = false,
  tone,
}: {
  label: string;
  value: string | number;
  highlight?: boolean;
  tone?: string;
}) {
  return (
    <div
      className={`rounded-md border border-border py-2 px-2 ${
        highlight ? "bg-amber-500/10 border-amber-500/40" : "bg-secondary/30"
      }`}
    >
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
        {label}
      </div>
      <div
        className="font-serif text-xl font-semibold tabular-nums leading-tight mt-0.5"
        style={tone ? { color: tone } : undefined}
      >
        {value}
      </div>
    </div>
  );
}

function NationalPanel({
  totals,
  removedParties,
  electionMode,
}: {
  totals: NationalTotals;
  removedParties: RemovedParties;
  electionMode: ElectionMode;
}) {
  const { t, tx, partyName, pct, fmt, getParty } = useT();
  const activeParties = PARTY_ORDER.filter((p) => !removedParties.has(p));
  const orderedParties = [...activeParties].sort(
    (a, b) => (totals.seats[b] ?? 0) - (totals.seats[a] ?? 0),
  );
  const total = totals.total;

  return (
    <div className="bg-card border border-card-border rounded-lg shadow-sm">
      {/* Header */}
      <div className="p-4 border-b border-border">
        <div className="font-serif text-xl font-semibold leading-tight">
          {t("nationalOverview")}
        </div>
        <div className="text-xs text-muted-foreground mt-0.5">
          {tx(
            `${fmt(total)} ${
              electionMode === "presidential"
                ? t("electoralVotePlural")
                : total === 1 ? t("seatSingular") : t("seatPlural")
            } · ${t("majorityLabel").replace("{n}", fmt(totals.majorityThreshold))}`,
          )}
        </div>
      </div>

      {/* Seat distribution strip */}
      <div className="p-4 border-b border-border">
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-1.5">
          {electionMode === "presidential" ? t("electoralVoteAllocation") : t("seatAllocation")}
        </div>
        <div className="flex h-5 rounded-md overflow-hidden border border-border">
          {orderedParties.map((p) => {
            const s = totals.seats[p] ?? 0;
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

      {/* Party rows */}
      <div className="p-4 space-y-2">
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
          {t("voteShareAndSeats")}
        </div>
        {activeParties.map((p) => {
          const seats = totals.seats[p] ?? 0;
          const baseline = totals.baselineSeats[p] ?? 0;
          const share = totals.voteShare[p] ?? 0;
          const seatPct = total === 0 ? 0 : (seats / total) * 100;
          const delta = seats - baseline;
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
                  <span className="text-xs text-muted-foreground">{pct(share)}</span>
                  <span className="text-sm font-semibold" style={{ color: getParty(p).textColor }}>
                    {fmt(seats)}
                  </span>
                  {delta === 0 ? (
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
                      ±{fmt(0)}
                    </span>
                  ) : (
                    <span
                      className="text-[10px] uppercase tracking-wider font-semibold tabular-nums px-1 py-0.5 rounded border"
                      style={{
                        color: getParty(p).textColor,
                        borderColor: getParty(p).color,
                        background:
                          delta > 0
                            ? `color-mix(in srgb, ${getParty(p).color} 12%, transparent)`
                            : "transparent",
                      }}
                    >
                      {delta > 0 ? `+${fmt(delta)}` : fmt(delta)}
                    </span>
                  )}
                </div>
              </div>
              <div className="relative h-1.5 rounded-full overflow-hidden bg-muted">
                <div
                  className="absolute left-0 top-0 bottom-0 transition-[width] duration-300"
                  style={{ width: `${share}%`, background: getParty(p).colorMuted }}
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
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ScenarioTitleDialog({
  initialTitle,
  initialNote,
  onSave,
  onClose,
}: {
  initialTitle: string;
  initialNote: string;
  onSave: (title: string, note: string) => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const [title, setTitle] = useState(initialTitle);
  const [note, setNote] = useState(initialNote);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(title.trim(), note.trim());
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 backdrop-blur-sm pt-24 px-4"
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-label={t("editScenarioTitle")}
    >
      <div className="bg-card border border-border rounded-xl shadow-xl w-full max-w-md p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="font-serif text-base font-semibold">{t("editScenarioTitle")}</div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("closeDialog")}
            className="p-1 rounded hover:bg-secondary/60 text-muted-foreground hover:text-foreground transition-colors"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              {t("scenarioTitleLabel")}
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value.slice(0, 120))}
              placeholder={t("scenarioTitlePlaceholder")}
              maxLength={120}
              autoFocus
              className="w-full rounded-md border border-border bg-secondary/30 px-3 py-2 text-sm placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              {t("scenarioNoteLabel")}
            </label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 500))}
              placeholder={t("scenarioNotePlaceholder")}
              maxLength={500}
              rows={3}
              className="w-full rounded-md border border-border bg-secondary/30 px-3 py-2 text-sm placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-md border border-border text-sm hover-elevate"
            >
              {t("cancelBtn")}
            </button>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-md bg-foreground text-background text-sm font-medium hover:opacity-90 transition-opacity"
            >
              {t("saveScenarioTitle")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
