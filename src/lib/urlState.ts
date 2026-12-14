/**
 * URL hash serialisation for Electoral Abomination.
 *
 * All mutable scenario state is packed into a base64url-encoded JSON object
 * stored in window.location.hash so users can share/bookmark their scenario.
 *
 * Format:  #<base64url(JSON.stringify(UrlState))>
 */

import type { PartyId } from "./parties";
import { PARTY_ORDER, USER_SLOT_IDS, FIXED_PARTY_IDS } from "./parties";
import { EXPANDED_WYOMING_RULE_SIZE } from "@/data/expandedEntities";
import { DEFAULT_PARTY_POSITIONS, type IdeologyCoord } from "./ideology";
import type {
  AllocationMethod,
  ApportionMode,
  ElectionMode,
  MajorParties,
  PartyTweaks,
  PredictionMode,
} from "./allocation";
import { DEFAULT_MAJOR_PARTIES } from "./allocation";
import type { Lang } from "./i18n";

/** Subset of PartyMeta the user can override via the dialog. */
type PartyOverride = Partial<{
  name: string;
  short: string;
  color: string;
  colorMuted: string;
  textColor: string;
}>;
type PartyOverrides = Partial<Record<PartyId, PartyOverride>>;

export interface ScenarioState {
  lang: Lang;
  partyTweaks: PartyTweaks;
  partyPositions: Record<PartyId, IdeologyCoord>;
  partyOverrides: PartyOverrides;
  removedParties: Set<PartyId>;
  instantiatedSlots: Set<PartyId>;
  houseSize: number;
  method: AllocationMethod;
  /** Presidential-mode size (electoral votes). Default 435. */
  presidentialSize: number;
  /** Presidential-mode allocation method. Default "WTA". */
  presidentialMethod: AllocationMethod;
  majorPartiesEnabled: boolean;
  majorParties: Set<PartyId>;
  /** Scale multiplier for the Major-Party System (0..2). Default 1. */
  majorPartyScale: number;
  title: string;
  note: string;
  apportionMode: ApportionMode;
  electionMode: ElectionMode;
  predictionMode: PredictionMode;
  /** Visual theme. Default "light". */
  theme: Theme;
  /** Expanded US mode — includes 20 additional entities. Default false. */
  expandedMode: boolean;
}

/** Visual theme codes. */
export type Theme = "light" | "dark" | "rwb" | "roma";

/** Internal JSON shape stored in the hash. Only non-default values are stored. */
interface UrlPayload {
  v: 1;
  lang?: Lang;
  tweaks?: Partial<Record<string, number>>;
  /** Only positions that differ from DEFAULT_PARTY_POSITIONS (saves space). */
  positions?: Partial<Record<string, { e: number; d: number; c: number }>>;
  overrides?: PartyOverrides;
  /** Fixed parties that have been removed from the model. */
  removedFixed?: string[];
  /** User-slot party IDs that the user has instantiated (created). */
  instantiatedUser?: string[];
  /** User-slot party IDs that are instantiated but also removed. */
  removedUser?: string[];
  houseSize?: number;
  method?: AllocationMethod;
  /** Presidential-mode size — omitted when 435. */
  presidentialSize?: number;
  /** Presidential-mode method — omitted when "WTA". */
  presidentialMethod?: AllocationMethod;
  /** false = major party boost disabled (default: true = enabled) */
  mpe?: boolean;
  /** Party IDs designated as "major" — omitted when equal to default ["D","R"] */
  mp?: string[];
  /** Major-Party System scale multiplier (0..2). Omitted when 1. */
  mps?: number;
  /** User-supplied scenario title (max 120 chars). */
  t?: string;
  /** User-supplied scenario note / description (max 500 chars). */
  n?: string;
  /** Apportionment mode: omitted = "hh" (Huntington–Hill), "equal" = every state same. */
  apm?: string;
  /** Election mode: omitted = "house", "senate" or "presidential". */
  em?: string;
  /** Prediction mode: omitted = "model", "frozen" = bypass tweaks/major boost. */
  pm?: string;
  /** Visual theme: omitted = "light"; "dark" | "rwb" | "roma". */
  tm?: string;
  /** Expanded US mode: omitted = false; true = 70-entity mode. */
  xp?: boolean;
}

const POSITION_THRESHOLD = 0.01;

function positionsDiffer(a: IdeologyCoord, b: IdeologyCoord): boolean {
  return (
    Math.abs(a.econ - b.econ) > POSITION_THRESHOLD ||
    Math.abs(a.dipl - b.dipl) > POSITION_THRESHOLD ||
    Math.abs(a.cult - b.cult) > POSITION_THRESHOLD
  );
}

function toBase64url(str: string): string {
  return btoa(unescape(encodeURIComponent(str)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64url(str: string): string {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4;
  const padded2 = pad ? padded + "=".repeat(4 - pad) : padded;
  return decodeURIComponent(escape(atob(padded2)));
}

export function encodeScenario(state: ScenarioState): string {
  const payload: UrlPayload = { v: 1 };

  if (state.lang !== "en") payload.lang = state.lang;

  const nonZeroTweaks = Object.fromEntries(
    Object.entries(state.partyTweaks).filter(([, v]) => Math.abs(v ?? 0) > 0.001),
  );
  if (Object.keys(nonZeroTweaks).length > 0) payload.tweaks = nonZeroTweaks;

  const diffPositions: UrlPayload["positions"] = {};
  for (const p of PARTY_ORDER) {
    const cur = state.partyPositions[p];
    const def = DEFAULT_PARTY_POSITIONS[p];
    if (positionsDiffer(cur, def)) {
      diffPositions[p] = {
        e: Math.round(cur.econ * 100) / 100,
        d: Math.round(cur.dipl * 100) / 100,
        c: Math.round(cur.cult * 100) / 100,
      };
    }
  }
  if (Object.keys(diffPositions).length > 0) payload.positions = diffPositions;

  if (Object.keys(state.partyOverrides).length > 0)
    payload.overrides = state.partyOverrides;

  const removedFixed = FIXED_PARTY_IDS.filter((p) => state.removedParties.has(p));
  if (removedFixed.length > 0) payload.removedFixed = removedFixed;

  const instantiatedUser = USER_SLOT_IDS.filter((p) =>
    state.instantiatedSlots.has(p),
  );
  if (instantiatedUser.length > 0) payload.instantiatedUser = instantiatedUser;

  const removedUser = USER_SLOT_IDS.filter(
    (p) =>
      state.instantiatedSlots.has(p) && state.removedParties.has(p),
  );
  if (removedUser.length > 0) payload.removedUser = removedUser;

  if (state.houseSize !== 435) payload.houseSize = state.houseSize;
  if (state.method !== "FPTP") payload.method = state.method;
  if (state.presidentialSize !== 435) payload.presidentialSize = state.presidentialSize;
  if (state.presidentialMethod !== "WTA")
    payload.presidentialMethod = state.presidentialMethod;
  if (!state.majorPartiesEnabled) payload.mpe = false;

  const defaultMajorIds = [...DEFAULT_MAJOR_PARTIES].sort();
  const currentMajorIds = [...state.majorParties].sort();
  const majorPartiesDiffer =
    defaultMajorIds.length !== currentMajorIds.length ||
    defaultMajorIds.some((id, i) => id !== currentMajorIds[i]);
  if (majorPartiesDiffer) payload.mp = currentMajorIds;

  if (
    typeof state.majorPartyScale === "number" &&
    isFinite(state.majorPartyScale) &&
    Math.abs(state.majorPartyScale - 1) > 0.005
  ) {
    payload.mps = Math.round(state.majorPartyScale * 100) / 100;
  }

  if (state.title.trim()) payload.t = state.title.slice(0, 120);
  if (state.note.trim()) payload.n = state.note.slice(0, 500);
  if (state.apportionMode !== "hh") payload.apm = state.apportionMode;
  if (state.electionMode !== "house") payload.em = state.electionMode;
  if (state.predictionMode !== "model") payload.pm = state.predictionMode;
  if (state.theme !== "light") payload.tm = state.theme;
  if (state.expandedMode) payload.xp = true;

  return toBase64url(JSON.stringify(payload));
}

/** Valid allocation methods. */
const VALID_METHODS: readonly AllocationMethod[] = ["PR", "FPTP", "MIXED", "WTA"];
/** Valid language codes. */
const VALID_LANGS: readonly Lang[] = ["en", "es", "de", "la", "fr", "it", "ru", "he", "oe"];
/** Valid house sizes (standard + expanded-mode presets). */
const VALID_HOUSE_SIZES: readonly number[] = [50, 71, 107, 100, 435, 500, 538, 1000, 11048, EXPANDED_WYOMING_RULE_SIZE, 100000];
const EQUAL_STATE_SIZES: readonly number[] = [100, 500, 1000];
/** Ideology axis range. */
const COORD_MIN = -3;
const COORD_MAX = 3;

function clampCoord(n: unknown): number {
  const v = typeof n === "number" && isFinite(n) ? n : 0;
  return Math.max(COORD_MIN, Math.min(COORD_MAX, v));
}

export function decodeScenario(hash: string): Partial<ScenarioState> | null {
  try {
    const raw = hash.startsWith("#") ? hash.slice(1) : hash;
    if (!raw) return null;
    const parsed = JSON.parse(fromBase64url(raw)) as unknown;
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      (parsed as Record<string, unknown>).v !== 1
    ) {
      return null;
    }
    const p = parsed as Record<string, unknown>;

    const result: Partial<ScenarioState> = {};

    // lang — must be one of the known codes, else ignore
    if (typeof p.lang === "string" && VALID_LANGS.includes(p.lang as Lang)) {
      result.lang = p.lang as Lang;
    }

    // method — must be a known AllocationMethod, else ignore
    if (
      typeof p.method === "string" &&
      VALID_METHODS.includes(p.method as AllocationMethod)
    ) {
      result.method = p.method as AllocationMethod;
    }

    // houseSize — must be one of the known presets, else ignore
    if (
      typeof p.houseSize === "number" &&
      VALID_HOUSE_SIZES.includes(p.houseSize)
    ) {
      result.houseSize = p.houseSize;
    }

    // presidentialMethod — must be a known AllocationMethod
    if (
      typeof p.presidentialMethod === "string" &&
      VALID_METHODS.includes(p.presidentialMethod as AllocationMethod)
    ) {
      result.presidentialMethod = p.presidentialMethod as AllocationMethod;
    }

    // presidentialSize — must be one of the known presets (and not the
    // House-only Pure Abomination 100,000)
    if (
      typeof p.presidentialSize === "number" &&
      VALID_HOUSE_SIZES.includes(p.presidentialSize) &&
      p.presidentialSize !== 100000
    ) {
      result.presidentialSize = p.presidentialSize;
    }

    // majorPartiesEnabled — explicit false disables it; default is true
    if (p.mpe === false) result.majorPartiesEnabled = false;

    // majorParties — array of valid PartyIds; default is ["D","R"]
    if (Array.isArray(p.mp)) {
      const validMajors = (p.mp as unknown[]).filter(
        (x): x is PartyId =>
          typeof x === "string" && PARTY_ORDER.includes(x as PartyId),
      );
      result.majorParties = new Set<PartyId>(validMajors);
    }

    // majorPartyScale — finite number clamped to [0, 2]; default is 1
    if (typeof p.mps === "number" && isFinite(p.mps)) {
      result.majorPartyScale = Math.max(0, Math.min(2, p.mps));
    }

    // partyTweaks — only include entries where key is a valid PartyId and value is a finite number
    if (typeof p.tweaks === "object" && p.tweaks !== null) {
      const tweaks: PartyTweaks = {};
      for (const [k, v] of Object.entries(p.tweaks as Record<string, unknown>)) {
        if (
          PARTY_ORDER.includes(k as PartyId) &&
          typeof v === "number" &&
          isFinite(v)
        ) {
          tweaks[k as PartyId] = Math.max(-100, Math.min(100, v));
        }
      }
      if (Object.keys(tweaks).length > 0) result.partyTweaks = tweaks;
    }

    // partyOverrides — keep only valid party ids and string fields
    if (typeof p.overrides === "object" && p.overrides !== null) {
      const overrides: PartyOverrides = {};
      for (const [k, v] of Object.entries(p.overrides as Record<string, unknown>)) {
        if (!PARTY_ORDER.includes(k as PartyId)) continue;
        if (typeof v !== "object" || v === null) continue;
        const ov = v as Record<string, unknown>;
        const safe: Partial<{
          name: string; short: string; color: string;
          colorMuted: string; textColor: string;
        }> = {};
        if (typeof ov.name === "string") safe.name = ov.name.slice(0, 64);
        if (typeof ov.short === "string") safe.short = ov.short.slice(0, 6);
        if (typeof ov.color === "string") safe.color = ov.color.slice(0, 32);
        if (typeof ov.colorMuted === "string") safe.colorMuted = ov.colorMuted.slice(0, 32);
        if (typeof ov.textColor === "string") safe.textColor = ov.textColor.slice(0, 32);
        overrides[k as PartyId] = safe;
      }
      if (Object.keys(overrides).length > 0) result.partyOverrides = overrides;
    }

    // partyPositions — start from defaults, overlay only valid PartyId entries
    if (typeof p.positions === "object" && p.positions !== null) {
      const positions = { ...DEFAULT_PARTY_POSITIONS };
      for (const [k, v] of Object.entries(p.positions as Record<string, unknown>)) {
        if (!PARTY_ORDER.includes(k as PartyId)) continue;
        if (typeof v !== "object" || v === null) continue;
        const coords = v as Record<string, unknown>;
        positions[k as PartyId] = {
          econ: clampCoord(coords.e),
          dipl: clampCoord(coords.d),
          cult: clampCoord(coords.c),
        };
      }
      result.partyPositions = positions;
    }

    // removedFixed — only accept valid FIXED_PARTY_IDs
    const removedFixed = new Set<PartyId>(
      Array.isArray(p.removedFixed)
        ? (p.removedFixed as unknown[]).filter(
            (x): x is PartyId =>
              typeof x === "string" && FIXED_PARTY_IDS.includes(x as PartyId),
          )
        : [],
    );

    // instantiatedUser — only accept valid USER_SLOT_IDs
    const instantiatedUser = new Set<PartyId>(
      Array.isArray(p.instantiatedUser)
        ? (p.instantiatedUser as unknown[]).filter(
            (x): x is PartyId =>
              typeof x === "string" && USER_SLOT_IDS.includes(x as PartyId),
          )
        : [],
    );

    // removedUser — only accept user slots that are also instantiated
    const removedUser = new Set<PartyId>(
      Array.isArray(p.removedUser)
        ? (p.removedUser as unknown[]).filter(
            (x): x is PartyId =>
              typeof x === "string" &&
              USER_SLOT_IDS.includes(x as PartyId) &&
              instantiatedUser.has(x as PartyId),
          )
        : [],
    );

    const removedParties = new Set<PartyId>([
      ...removedFixed,
      ...USER_SLOT_IDS.filter((s) => !instantiatedUser.has(s)),
      ...removedUser,
    ]);
    result.removedParties = removedParties;

    const instantiatedSlots = new Set<PartyId>([
      ...FIXED_PARTY_IDS,
      ...instantiatedUser,
    ]);
    result.instantiatedSlots = instantiatedSlots;

    // title and note — plain strings, bounded
    if (typeof p.t === "string") result.title = p.t.slice(0, 120);
    if (typeof p.n === "string") result.note = p.n.slice(0, 500);

    // apportionMode — only "equal" is non-default; must also match a supported size
    if (
      p.apm === "equal" &&
      typeof result.houseSize === "number" &&
      EQUAL_STATE_SIZES.includes(result.houseSize)
    ) {
      result.apportionMode = "equal";
    }

    // electionMode — only "senate" / "presidential" are non-default
    if (p.em === "senate" || p.em === "presidential") {
      result.electionMode = p.em;
    }

    // predictionMode — only "frozen" is non-default
    if (p.pm === "frozen") {
      result.predictionMode = "frozen";
    }

    // theme — only "dark" / "rwb" / "roma" are non-default
    if (p.tm === "dark" || p.tm === "rwb" || p.tm === "roma") {
      result.theme = p.tm;
    }

    // expandedMode — only true is non-default
    if (p.xp === true) {
      result.expandedMode = true;
    }

    return result;
  } catch {
    return null;
  }
}

/** Read the URL hash and return decoded state (or null if missing/invalid). */
export function readUrlScenario(): Partial<ScenarioState> | null {
  if (typeof window === "undefined") return null;
  return decodeScenario(window.location.hash);
}

/** Write encoded state to window.location.hash (replaceState to avoid history spam). */
export function writeUrlScenario(state: ScenarioState): void {
  if (typeof window === "undefined") return;
  const encoded = encodeScenario(state);
  const newHash = `#${encoded}`;
  if (window.location.hash !== newHash) {
    window.history.replaceState(null, "", newHash);
  }
}
