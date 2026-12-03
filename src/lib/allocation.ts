import type { PartyId, PartyMeta } from "./parties";
import { PARTIES, PARTY_ORDER, THIRD_PARTIES, TIED_COLOR, parseHsl } from "./parties";
import type { VoteShares, PartyImportances } from "@/data/voteShares";
import { buildBaseShares } from "@/data/voteShares";
import { buildBaseShares2024 } from "@/data/results2024";
import { PARTY_IMPORTANCES } from "@/data/stateIdeology";
export type { PartyImportances };
import { STATES } from "@/data/states";
import { apportion, apportionEqual } from "@/data/populations";
import {
  EXPANDED_STATES,
  EXPANDED_STATE_POSITIONS,
  apportionExpanded,
  apportionEqualExpanded,
} from "@/data/expandedEntities";
import {
  DEMOGRAPHICS,
  DEMO_KEYS,
  DEMO_NATIONAL_AVG,
  DEMO_SENSITIVITY,
  type DemoKey,
} from "@/data/demographics";
import {
  redistributeRemovedByIdeology,
  DEFAULT_PARTY_POSITIONS,
  type IdeologyCoord,
} from "./ideology";

export type ApportionMode = "hh" | "equal";

/**
 * Which election we are simulating.
 * - house: variable size, apportioned among states (current behaviour).
 * - senate: 2 seats per state, fixed 100 total. `houseSize` is ignored.
 * - presidential: each state gets (apportioned house seats + 2) electors,
 *   mirroring the Electoral College. Total = houseSize + 100.
 */
export type ElectionMode = "house" | "senate" | "presidential";

/**
 * How vote shares are computed.
 * - model ("New"): live synthetic baseline from the 3D ideology kernel,
 *   with sliders, ideology shifts and the major-party boost layered on top.
 * - frozen ("Old"): baseline replaced with the certified 2024 U.S.
 *   Presidential general-election results per state. Sliders, removals,
 *   and the major-party boost still apply on top of that 2024 baseline so
 *   the user can sweep changes against the real recent result.
 */
export type PredictionMode = "model" | "frozen";

/** Source of the per-state pre-adjustment vote-share vector. */
export type BaselineSource = "synthetic" | "real2024";

const SENATE_SEATS_PER_STATE = 2;
const PRESIDENTIAL_BONUS_PER_STATE = 2;

export type PluralityId = PartyId | "TIED";

export type StateAllocation = {
  state: string;
  totalSeats: number;
  shares: VoteShares;          // post-adjustment vote shares (% summing to 100)
  baselineShares: VoteShares;  // pre-adjustment baseline (also reflects removed parties)
  seats: Record<PartyId, number>;
  baselineSeats: Record<PartyId, number>;
  plurality: PluralityId;      // party with the most seats, or TIED
  pluralityShare: number;      // its seat share (0..1)
  pluralityParties: PartyId[]; // parties tied for the lead (length 1 if not tied)
};

/**
 * Result of the coalition-building process.
 * `members[0]` is always the plurality (lead) party; subsequent entries are
 * coalition partners added in order of ideological proximity until the bloc
 * reaches majority. `isMultiParty` is false when the lead party already held
 * an outright majority on its own.
 */
export type CoalitionResult = {
  leadParty: PartyId;
  members: PartyId[];
  coalitionSeats: number;
  isMultiParty: boolean;
};

export type NationalTotals = {
  total: number;
  seats: Record<PartyId, number>;
  baselineSeats: Record<PartyId, number>;
  shareOfSeats: Record<PartyId, number>; // 0..1
  voteShare: Record<PartyId, number>;    // weighted by population, 0..100
  control: PartyId | "Hung";
  majorityThreshold: number;
  topMargin: number; // seats by which leading party leads runner-up
  coalition: CoalitionResult | null;
};

/** Per-party national share tweak in percentage points. Applies to D, R, and every minor. */
export type PartyTweaks = Partial<Record<PartyId, number>>;

/** Per-demographic national shift in percentage points (-10 .. +10). */
export type DemoShifts = Partial<Record<DemoKey, number>>;

/** Set of parties to fully exclude from the model (zero share everywhere). */
export type RemovedParties = ReadonlySet<PartyId>;

/** Set of parties that receive the hidden major-party structural bonus. */
export type MajorParties = ReadonlySet<PartyId>;

/** Additive share bonus applied to major parties before renormalisation. */
export const MAJOR_PARTY_BOOST = 100;

/**
 * Penalty (in pre-renorm share points) applied to non-major, non-removed parties
 * when the Major-Party System is on. Mirrors the boost: with the default scale
 * of 1.0 the boost is +100 and the shrink is -50.
 */
export const MAJOR_PARTY_SHRINK = 50;

/** Default major parties: the two principal US parties. */
export const DEFAULT_MAJOR_PARTIES: MajorParties = new Set<PartyId>(["D", "R"]);

/**
 * Default scale multiplier for the Major-Party System effects.
 * 0   = no effect (equivalent to disabling the system).
 * 1   = full historical effect (+100 / −50).
 * 2   = double effect.
 */
export const DEFAULT_MAJOR_PARTY_SCALE = 1;
export const MAJOR_PARTY_SCALE_MIN = 0;
export const MAJOR_PARTY_SCALE_MAX = 2;

/**
 * How strongly a national demographic shift tilts every state's D-R lean,
 * in addition to its geographic-concentration effect.
 */
const NATIONAL_TILT_FACTOR = 8;

const EMPTY_REMOVED: RemovedParties = new Set();

function emptySeats(): Record<PartyId, number> {
  return {
    D: 0, R: 0, L: 0, G: 0, C: 0, F: 0, P: 0,
    U1: 0, U2: 0, U3: 0, U4: 0, U5: 0,
    U6: 0, U7: 0, U8: 0, U9: 0, U10: 0,
    U11: 0, U12: 0, U13: 0, U14: 0, U15: 0,
    U16: 0, U17: 0, U18: 0, U19: 0, U20: 0,
  };
}

function emptyShares(): VoteShares {
  return {
    D: 0, R: 0, L: 0, G: 0, C: 0, F: 0, P: 0,
    U1: 0, U2: 0, U3: 0, U4: 0, U5: 0,
    U6: 0, U7: 0, U8: 0, U9: 0, U10: 0,
    U11: 0, U12: 0, U13: 0, U14: 0, U15: 0,
    U16: 0, U17: 0, U18: 0, U19: 0, U20: 0,
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * D'Hondt highest-averages method. Awards each seat to whichever party
 * currently maximises votes / (seats_already + 1).
 */
export function dhondt(votes: VoteShares, totalSeats: number): Record<PartyId, number> {
  const seats = emptySeats();
  if (totalSeats <= 0) return seats;
  for (let i = 0; i < totalSeats; i++) {
    let best: PartyId | null = null;
    let bestQ = -Infinity;
    for (const p of PARTY_ORDER) {
      const v = votes[p] ?? 0;
      if (v <= 0) continue;
      const q = v / (seats[p] + 1);
      if (q > bestQ) {
        bestQ = q;
        best = p;
      }
    }
    // No party has any vote share to award — leave the remaining seats empty
    // rather than defaulting them to a single party.
    if (best === null) break;
    seats[best] += 1;
  }
  return seats;
}

/**
 * Allocate via the **cube law** — the classic empirical regularity of
 * single-member-district FPTP systems where seat share ≈ vote^3 / Σ vote^3.
 * Without district-level data this is the standard way to approximate FPTP
 * outcomes from statewide vote shares: it amplifies the leading party's
 * majority the way real SMD plurality elections do. Rounded via the
 * largest-remainder method so seats sum exactly to `totalSeats`.
 */
export function fptpCubeLaw(
  votes: VoteShares,
  totalSeats: number,
): Record<PartyId, number> {
  const seats = emptySeats();
  if (totalSeats <= 0) return seats;

  const cubed: Partial<Record<PartyId, number>> = {};
  let sum = 0;
  for (const p of PARTY_ORDER) {
    const v = votes[p] ?? 0;
    if (v <= 0) continue;
    const c = v * v * v;
    cubed[p] = c;
    sum += c;
  }
  if (sum <= 0) return seats;

  // Largest-remainder rounding.
  const quotas: Array<{ p: PartyId; floor: number; rem: number }> = [];
  let allocated = 0;
  for (const p of PARTY_ORDER) {
    const c = cubed[p] ?? 0;
    if (c <= 0) continue;
    const exact = (c / sum) * totalSeats;
    const fl = Math.floor(exact);
    seats[p] = fl;
    allocated += fl;
    quotas.push({ p, floor: fl, rem: exact - fl });
  }
  let leftover = totalSeats - allocated;
  quotas.sort((a, b) => b.rem - a.rem);
  for (let i = 0; leftover > 0 && i < quotas.length; i++) {
    seats[quotas[i].p] += 1;
    leftover -= 1;
  }
  return seats;
}

/**
 * FNV-1a hash of a string → uint32. Used to seed the WTA tie-break so the
 * "random" pick is stable for a given (state, vote-shares) combination —
 * otherwise re-renders (e.g. switching theme) would flicker the winner.
 */
function fnv1a(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Winner-take-all: every seat in the state goes to the leading party. If
 * multiple parties are tied for the lead and a `tieSeed` is supplied, ONE
 * of the tied parties is picked at (deterministic-pseudo-)random and gets
 * every seat — modelling a real-world tiebreaker (coin flip, drawing of
 * lots, etc.) rather than splitting the delegation. Without a seed (e.g.
 * legacy callers and unit tests), seats are split as evenly as possible
 * among the tied leaders, remainder going to the earlier parties in
 * `PARTY_ORDER` (deterministic).
 */
export function winnerTakeAll(
  votes: VoteShares,
  totalSeats: number,
  tieSeed?: string,
): Record<PartyId, number> {
  const seats = emptySeats();
  if (totalSeats <= 0) return seats;
  let max = -Infinity;
  for (const p of PARTY_ORDER) {
    const v = votes[p] ?? 0;
    if (v > max) max = v;
  }
  if (max <= 0) return seats;
  const leaders: PartyId[] = [];
  for (const p of PARTY_ORDER) {
    if ((votes[p] ?? 0) === max) leaders.push(p);
  }
  if (leaders.length === 1) {
    seats[leaders[0]] = totalSeats;
    return seats;
  }
  if (tieSeed !== undefined) {
    const idx = fnv1a(tieSeed) % leaders.length;
    seats[leaders[idx]] = totalSeats;
    return seats;
  }
  const base = Math.floor(totalSeats / leaders.length);
  let remainder = totalSeats - base * leaders.length;
  for (const p of leaders) {
    seats[p] = base + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder -= 1;
  }
  return seats;
}

export type AllocationMethod = "PR" | "FPTP" | "MIXED" | "WTA";

/**
 * Dispatch to the requested allocation method. `MIXED` awards `ceil(N/2)` of
 * the seats by D'Hondt PR and the remainder by FPTP cube law (a simplified
 * mixed-member-proportional model); the two halves are summed per party.
 */
export function allocateState(
  votes: VoteShares,
  totalSeats: number,
  method: AllocationMethod,
  tieSeed?: string,
): Record<PartyId, number> {
  switch (method) {
    case "PR":
      return dhondt(votes, totalSeats);
    case "FPTP":
      return fptpCubeLaw(votes, totalSeats);
    case "WTA":
      return winnerTakeAll(votes, totalSeats, tieSeed);
    case "MIXED": {
      const prHalf = Math.ceil(totalSeats / 2);
      const fptpHalf = totalSeats - prHalf;
      const a = dhondt(votes, prHalf);
      const b = fptpCubeLaw(votes, fptpHalf);
      const out = emptySeats();
      for (const p of PARTY_ORDER) out[p] = a[p] + b[p];
      return out;
    }
  }
}

/**
 * Compose the full per-state share calculation:
 *   baseline → strip removed parties → ideology-weighted redistribution
 *            → demographic shifts → per-party tweaks → renorm.
 *
 * - Removed parties are zeroed first; they never receive vote share.
 * - The vote share freed up by removal is redistributed to the *remaining*
 *   parties using a state-aware ideology model: each state has (econ, dipl, cult)
 *   coordinates, and the freed share flows to whichever remaining parties sit
 *   closest in 3D ideology space (inverse-distance weights).
 *   See `lib/ideology.ts` for details.
 * - Demographic shifts move the D-R lean based on each state's profile (skipped
 *   if either major is removed).
 * - Per-party tweaks add (or subtract) percentage points to any party's share.
 *   The net delta is absorbed proportionally by other non-tweaked, non-removed
 *   parties, so the tweak's intended pp value is preserved as much as possible.
 */
export function buildShares(
  abbr: string,
  baseShares: VoteShares,
  demoShifts: DemoShifts,
  partyTweaks: PartyTweaks,
  removedParties: RemovedParties = EMPTY_REMOVED,
  partyPositions: Record<PartyId, IdeologyCoord> = DEFAULT_PARTY_POSITIONS,
  majorParties: MajorParties = DEFAULT_MAJOR_PARTIES,
  majorPartyScale: number = DEFAULT_MAJOR_PARTY_SCALE,
): VoteShares {
  const s: VoteShares = { ...baseShares };

  // 0. Zero out removed parties up-front, then redistribute 75 % of their
  //    freed share to the 2 closest remaining parties (by Euclidean distance
  //    in ideology space). The remaining 25 % is treated as abstentions and
  //    disappears from the pool, corrected by the renormalisation below.
  if (removedParties.size > 0) {
    for (const p of PARTY_ORDER) {
      if (removedParties.has(p)) s[p] = 0;
    }
    const next = redistributeRemovedByIdeology(s, baseShares, removedParties, partyPositions);
    for (const p of PARTY_ORDER) s[p] = next[p];
  }

  // 1. Demographic D-R lean. Two components: state divergence + national tilt.
  //    Skipped entirely if either major is removed (the shift has no D↔R balance to move).
  if (!removedParties.has("D") && !removedParties.has("R")) {
    let demoDLean = 0;
    const demo = DEMOGRAPHICS[abbr];
    if (demo) {
      for (const k of DEMO_KEYS) {
        const shift = demoShifts[k] ?? 0;
        if (shift === 0) continue;
        const divergence = demo[k] - DEMO_NATIONAL_AVG[k];
        const sensitivity = DEMO_SENSITIVITY[k];
        demoDLean += shift * divergence * sensitivity;
        demoDLean += shift * sensitivity * NATIONAL_TILT_FACTOR;
      }
    }
    s.D = Math.max(0, s.D + demoDLean);
    s.R = Math.max(0, s.R - demoDLean);
  }

  // 1.5. Hidden major-party structural effects. Applied after ideology
  //      redistribution and demographic shifts, before user-visible tweaks.
  //      Removed parties are unaffected.  The user-controllable
  //      `majorPartyScale` multiplies both the boost and the shrink, so a
  //      scale of 0 is a no-op and a scale of 2 doubles the effect.
  const scale = Math.max(
    MAJOR_PARTY_SCALE_MIN,
    Math.min(MAJOR_PARTY_SCALE_MAX, majorPartyScale),
  );
  if (majorParties.size > 0 && scale > 0) {
    const boost = MAJOR_PARTY_BOOST * scale;
    const shrink = MAJOR_PARTY_SHRINK * scale;
    for (const p of PARTY_ORDER) {
      if (removedParties.has(p)) continue;
      if (majorParties.has(p)) {
        s[p] = (s[p] ?? 0) + boost;
      } else {
        s[p] = (s[p] ?? 0) - shrink;
      }
    }
  }

  // 2. Per-party tweaks. Apply each, track net delta, then absorb the negative
  //    of the net into the non-tweaked, non-removed parties (proportional to
  //    their current share). Removed parties never receive any share.
  let netDelta = 0;
  const tweaked = new Set<PartyId>();
  for (const p of PARTY_ORDER) {
    if (removedParties.has(p)) continue;
    const t = partyTweaks[p] ?? 0;
    if (t === 0) continue;
    tweaked.add(p);
    const before = s[p];
    const after = Math.max(0, before + t);
    s[p] = after;
    netDelta += after - before;
  }

  if (Math.abs(netDelta) > 0.0001) {
    const absorbers: PartyId[] = [];
    let absorberTotal = 0;
    for (const p of PARTY_ORDER) {
      if (removedParties.has(p)) continue;
      if (tweaked.has(p)) continue;
      if (s[p] > 0) {
        absorbers.push(p);
        absorberTotal += s[p];
      }
    }
    if (absorberTotal > 0) {
      for (const p of absorbers) {
        s[p] = Math.max(0, s[p] - netDelta * (s[p] / absorberTotal));
      }
    }
    // If there are no untouched absorbers, the renormalisation step below
    // distributes the imbalance proportionally across all remaining parties.
  }

  // 3. Renormalise to 100. Floor all shares at 0 first so that negative
  //    values (e.g. minor parties suppressed below zero by structural effects)
  //    don't distort the pie. Removed parties stay at 0.
  for (const p of PARTY_ORDER) {
    if (!removedParties.has(p)) s[p] = Math.max(0, s[p]);
  }
  let total = 0;
  for (const p of PARTY_ORDER) total += s[p];
  if (total <= 0) return emptyShares();
  const k = 100 / total;
  const out = emptyShares();
  for (const p of PARTY_ORDER) {
    out[p] = removedParties.has(p) ? 0 : round1(s[p] * k);
  }
  return out;
}

function pluralityOf(seats: Record<PartyId, number>): {
  plurality: PluralityId;
  parties: PartyId[];
} {
  let max = -1;
  let leaders: PartyId[] = [];
  for (const p of PARTY_ORDER) {
    const s = seats[p];
    if (s > max) {
      max = s;
      leaders = [p];
    } else if (s === max && s > 0) {
      leaders.push(p);
    }
  }
  if (leaders.length === 0 || max <= 0) {
    return { plurality: "TIED", parties: [] };
  }
  if (leaders.length > 1) {
    return { plurality: "TIED", parties: leaders };
  }
  return { plurality: leaders[0], parties: leaders };
}

export type AllocationSet = {
  houseSize: number;
  /**
   * Effective total chamber size for this election (e.g. 100 for senate,
   * houseSize+100 for presidential, houseSize for house). Used downstream
   * for majority threshold, composition bar, etc.
   */
  effectiveSize: number;
  seatsByState: Record<string, number>;
  states: StateAllocation[];
  byState: Record<string, StateAllocation>;
  removedParties: RemovedParties;
  method: AllocationMethod;
  partyPositions: Record<PartyId, IdeologyCoord>;
  apportionMode: ApportionMode;
  electionMode: ElectionMode;
};

/**
 * Build the full allocation set: apportion `houseSize` seats among the states
 * via Huntington–Hill, then allocate each state's seats proportionally
 * (D'Hondt) at both baseline and post-adjustment vote shares.
 *
 * The baseline reflects `removedParties` too — removing a party is a structural
 * change to the model, not a tweak to compare against, so seat-shift counts
 * only reflect actual user adjustments.
 */
export function buildAllocations(
  houseSize: number,
  partyTweaks: PartyTweaks = {},
  demoShifts: DemoShifts = {},
  removedParties: RemovedParties = EMPTY_REMOVED,
  method: AllocationMethod = "PR",
  partyPositions: Record<PartyId, IdeologyCoord> = DEFAULT_PARTY_POSITIONS,
  majorParties: MajorParties = DEFAULT_MAJOR_PARTIES,
  partyImportances: PartyImportances = PARTY_IMPORTANCES,
  apportionMode: ApportionMode = "hh",
  electionMode: ElectionMode = "house",
  majorPartyScale: number = DEFAULT_MAJOR_PARTY_SCALE,
  baselineSource: BaselineSource = "synthetic",
  expandedMode: boolean = false,
): AllocationSet {
  // Compute per-state seat counts based on the election mode.
  // DC (presidentialOnly) participates only in Presidential elections.
  // In expanded mode all 70 entities (50 US states + 20 new) participate;
  // DC retains its presidentialOnly flag and expanded entities are full members.
  const allStates = expandedMode ? [...STATES, ...EXPANDED_STATES] : STATES;
  const fullStates = allStates.filter((s) => !s.presidentialOnly);
  // Ideology positions to use for the baseline synthesis.
  // In expanded mode the user's unified 70-entity dataset overrides the default
  // US-only positions so that all entities share a consistent model.
  const statePositionsOverride = expandedMode ? EXPANDED_STATE_POSITIONS : undefined;
  let seatsByState: Record<string, number>;
  let effectiveSize: number;
  let activeStates: typeof allStates;
  if (electionMode === "senate") {
    seatsByState = {};
    for (const st of fullStates) seatsByState[st.abbr] = SENATE_SEATS_PER_STATE;
    effectiveSize = fullStates.length * SENATE_SEATS_PER_STATE;
    activeStates = fullStates;
  } else if (electionMode === "presidential") {
    const houseSeats = expandedMode
      ? (apportionMode === "equal" ? apportionEqualExpanded(houseSize) : apportionExpanded(houseSize))
      : (apportionMode === "equal" ? apportionEqual(houseSize) : apportion(houseSize));
    seatsByState = {};
    for (const st of fullStates) {
      seatsByState[st.abbr] = (houseSeats[st.abbr] ?? 0) + PRESIDENTIAL_BONUS_PER_STATE;
    }
    // 23rd Amendment: DC is capped at the number of electors held by the
    // smallest state. Smallest = min Senate(2) + min House seats among full
    // states. For 435-seat House this is 3.
    let smallestStateEVs = Infinity;
    for (const st of fullStates) {
      if (seatsByState[st.abbr] < smallestStateEVs) smallestStateEVs = seatsByState[st.abbr];
    }
    const dcEVs = Math.min(3, isFinite(smallestStateEVs) ? smallestStateEVs : 3);
    const dc = allStates.find((s) => s.abbr === "DC");
    if (dc) seatsByState[dc.abbr] = dcEVs;
    effectiveSize = houseSize + fullStates.length * PRESIDENTIAL_BONUS_PER_STATE + dcEVs;
    activeStates = allStates;
  } else {
    seatsByState = expandedMode
      ? (apportionMode === "equal" ? apportionEqualExpanded(houseSize) : apportionExpanded(houseSize))
      : (apportionMode === "equal" ? apportionEqual(houseSize) : apportion(houseSize));
    effectiveSize = houseSize;
    activeStates = fullStates;
  }
  const out: StateAllocation[] = [];
  for (const st of activeStates) {
    const totalSeats = seatsByState[st.abbr] ?? 0;
    // Compute raw baseline. In "real2024" mode the baseline is the
    // certified 2024 Presidential per-state result; in "synthetic" mode
    // it comes from live ideology positions so that UI edits to party
    // positions (including the diplomatic axis) immediately drive map
    // colours and seat tallies without requiring a page reload.
    // Non-US entities always use the synthetic baseline since they don't
    // have 2024 US election results.
    const isExpandedEntity = expandedMode && EXPANDED_STATES.some((e) => e.abbr === st.abbr);
    const rawShares = (baselineSource === "real2024" && !isExpandedEntity)
      ? buildBaseShares2024(st.abbr, removedParties)
      : buildBaseShares(st.abbr, partyPositions, partyImportances, removedParties, statePositionsOverride);
    // Baseline = same removal structure but no tweaks/shifts. Run through
    // buildShares so any zero-edit diff vs adjusted is exactly zero (no
    // rounding artefacts).
    const baselineShares = buildShares(st.abbr, rawShares, {}, {}, removedParties, partyPositions, majorParties, majorPartyScale);
    const shares = buildShares(st.abbr, rawShares, demoShifts, partyTweaks, removedParties, partyPositions, majorParties, majorPartyScale);
    // For WTA tie-breaking we want the chosen winner to be "random" but
    // STABLE for a given (state, vote-shares) — otherwise the winner would
    // flicker on every re-render even though nothing changed.  Seed with
    // state abbr + shares so any nudge to the inputs re-rolls the draw.
    const sharesKey = PARTY_ORDER.map((p) => (shares[p] ?? 0).toFixed(6)).join(",");
    const baselineKey = PARTY_ORDER.map((p) => (baselineShares[p] ?? 0).toFixed(6)).join(",");
    const seats = allocateState(shares, totalSeats, method, `${st.abbr}|${sharesKey}`);
    const baselineSeats = allocateState(baselineShares, totalSeats, method, `${st.abbr}|${baselineKey}`);
    const { plurality, parties } = pluralityOf(seats);
    const leadingSeats = plurality === "TIED"
      ? (parties[0] ? seats[parties[0]] : 0)
      : seats[plurality];
    out.push({
      state: st.abbr,
      totalSeats,
      shares,
      baselineShares,
      seats,
      baselineSeats,
      plurality,
      pluralityShare: totalSeats === 0 ? 0 : leadingSeats / totalSeats,
      pluralityParties: parties,
    });
  }
  const byState: Record<string, StateAllocation> = {};
  for (const a of out) byState[a.state] = a;
  return {
    houseSize,
    effectiveSize,
    seatsByState,
    states: out,
    byState,
    removedParties,
    method,
    partyPositions,
    apportionMode,
    electionMode,
  };
}

/**
 * Build a coalition starting from the plurality party by repeatedly adding the
 * next-closest party (by 3D Euclidean distance in econ×dipl×cult space) until
 * the bloc reaches the majority threshold.  Returns null if there are no seated parties.
 */
function computeCoalition(
  seats: Record<PartyId, number>,
  majorityThreshold: number,
  partyPositions: Record<PartyId, IdeologyCoord>,
  removedParties: RemovedParties,
): CoalitionResult | null {
  // Find plurality party among unseated-or-removed candidates.
  let leadParty: PartyId | null = null;
  let maxSeats = 0;
  for (const p of PARTY_ORDER) {
    if (removedParties.has(p)) continue;
    if (seats[p] > maxSeats) {
      maxSeats = seats[p];
      leadParty = p;
    }
  }
  if (!leadParty || maxSeats === 0) return null;

  // If the plurality party already has an outright majority, report it as-is.
  if (maxSeats >= majorityThreshold) {
    return { leadParty, members: [leadParty], coalitionSeats: maxSeats, isMultiParty: false };
  }

  // Build the coalition: add partners in order of ideological proximity (3D).
  const leadPos = partyPositions[leadParty] ?? { econ: 0, dipl: 0, cult: 0 };
  const partners = PARTY_ORDER
    .filter((p) => p !== leadParty && !removedParties.has(p) && seats[p] > 0)
    .map((p) => {
      const pos = partyPositions[p] ?? { econ: 0, dipl: 0, cult: 0 };
      const dx = pos.econ - leadPos.econ;
      const dz = pos.dipl - leadPos.dipl;
      const dy = pos.cult - leadPos.cult;
      return { p, dist: Math.sqrt(dx * dx + dz * dz + dy * dy) };
    })
    .sort((a, b) => a.dist - b.dist);

  const members: PartyId[] = [leadParty];
  let coalitionSeats = maxSeats;
  for (const { p } of partners) {
    if (coalitionSeats >= majorityThreshold) break;
    members.push(p);
    coalitionSeats += seats[p];
  }

  return { leadParty, members, coalitionSeats, isMultiParty: members.length > 1 };
}

export function tallyNational(set: AllocationSet): NationalTotals {
  const seats = emptySeats();
  const baselineSeats = emptySeats();
  for (const a of set.states) {
    for (const p of PARTY_ORDER) {
      seats[p] += a.seats[p];
      baselineSeats[p] += a.baselineSeats[p];
    }
  }
  const voteAccum = emptyShares();
  let weightSum = 0;
  for (const a of set.states) {
    weightSum += a.totalSeats;
    for (const p of PARTY_ORDER) {
      voteAccum[p] += (a.shares[p] ?? 0) * a.totalSeats;
    }
  }
  const voteShare = emptyShares();
  if (weightSum > 0) {
    for (const p of PARTY_ORDER) {
      voteShare[p] = round1(voteAccum[p] / weightSum);
    }
  }
  const total = set.effectiveSize;
  const majorityThreshold = Math.floor(total / 2) + 1;
  let leader: PartyId = "D";
  let leaderSeats = -1;
  let runnerUp = -1;
  for (const p of PARTY_ORDER) {
    if (seats[p] > leaderSeats) {
      runnerUp = leaderSeats;
      leaderSeats = seats[p];
      leader = p;
    } else if (seats[p] > runnerUp) {
      runnerUp = seats[p];
    }
  }
  const control: PartyId | "Hung" = leaderSeats >= majorityThreshold ? leader : "Hung";
  const shareOfSeats = emptyShares();
  for (const p of PARTY_ORDER) {
    shareOfSeats[p] = total ? seats[p] / total : 0;
  }
  const coalition = computeCoalition(seats, majorityThreshold, set.partyPositions, set.removedParties);
  return {
    total,
    seats,
    baselineSeats,
    shareOfSeats,
    voteShare,
    control,
    majorityThreshold,
    topMargin: leaderSeats - Math.max(0, runnerUp),
    coalition,
  };
}

type ColorBase = { h: number; s: number; lFull: number; lPale: number };

/**
 * Static fallback colour bases for the seven fixed parties — used when no
 * `effectiveParties` is supplied (e.g. by older callers). The user-slot
 * entries (U1–U5) are neutral grey so they never produce a meaningful colour
 * unless the live `effectiveParties` is threaded through.
 */
const PARTY_COLOR_BASE: Record<PartyId, ColorBase> = {
  D:  { h: 212, s: 75, lFull: 38, lPale: 75 },
  R:  { h: 358, s: 70, lFull: 42, lPale: 75 },
  L:  { h: 45,  s: 90, lFull: 48, lPale: 78 },
  G:  { h: 140, s: 55, lFull: 38, lPale: 75 },
  C:  { h: 20,  s: 60, lFull: 32, lPale: 72 },
  F:  { h: 265, s: 55, lFull: 46, lPale: 78 },
  P:  { h: 335, s: 75, lFull: 42, lPale: 78 },
  U1:  { h: 220, s: 8, lFull: 45, lPale: 75 },
  U2:  { h: 220, s: 8, lFull: 45, lPale: 75 },
  U3:  { h: 220, s: 8, lFull: 45, lPale: 75 },
  U4:  { h: 220, s: 8, lFull: 45, lPale: 75 },
  U5:  { h: 220, s: 8, lFull: 45, lPale: 75 },
  U6:  { h: 220, s: 8, lFull: 45, lPale: 75 },
  U7:  { h: 220, s: 8, lFull: 45, lPale: 75 },
  U8:  { h: 220, s: 8, lFull: 45, lPale: 75 },
  U9:  { h: 220, s: 8, lFull: 45, lPale: 75 },
  U10: { h: 220, s: 8, lFull: 45, lPale: 75 },
  U11: { h: 220, s: 8, lFull: 45, lPale: 75 },
  U12: { h: 220, s: 8, lFull: 45, lPale: 75 },
  U13: { h: 220, s: 8, lFull: 45, lPale: 75 },
  U14: { h: 220, s: 8, lFull: 45, lPale: 75 },
  U15: { h: 220, s: 8, lFull: 45, lPale: 75 },
  U16: { h: 220, s: 8, lFull: 45, lPale: 75 },
  U17: { h: 220, s: 8, lFull: 45, lPale: 75 },
  U18: { h: 220, s: 8, lFull: 45, lPale: 75 },
  U19: { h: 220, s: 8, lFull: 45, lPale: 75 },
  U20: { h: 220, s: 8, lFull: 45, lPale: 75 },
};

/**
 * Resolve a `ColorBase` for a given party, preferring the live colour string
 * carried by `effectiveParties[p].color` (so user-chosen colours from the
 * Create / Edit Party dialog feed the map's tied-state blending and the
 * `partyColorById` intensity ramp). Falls back to the static
 * `PARTY_COLOR_BASE` when the live colour cannot be parsed.
 */
function resolveColorBase(
  p: PartyId,
  effectiveParties?: Record<PartyId, PartyMeta>,
): ColorBase {
  const meta = effectiveParties?.[p] ?? PARTIES[p];
  const parsed = meta ? parseHsl(meta.color) : null;
  if (parsed) {
    return {
      h: parsed.h,
      s: parsed.s,
      lFull: parsed.l,
      lPale: Math.min(85, parsed.l + 32),
    };
  }
  return PARTY_COLOR_BASE[p];
}

/**
 * Map a party (or TIED) to a fill colour. `intensity` maps 0 → pale, 1 → full.
 */
export function partyColorById(
  p: PluralityId,
  intensity = 1,
  effectiveParties?: Record<PartyId, PartyMeta>,
): string {
  if (p === "TIED") {
    const k = Math.max(0, Math.min(1, intensity));
    const l = 80 - (80 - 50) * k;
    return `hsl(220, 6%, ${l}%)`;
  }
  const base = resolveColorBase(p, effectiveParties);
  const k = Math.max(0, Math.min(1, intensity));
  const l = base.lPale - (base.lPale - base.lFull) * k;
  return `hsl(${base.h}, ${base.s}%, ${l}%)`;
}

/* HSL → RGB conversion for blending. h ∈ [0,360), s/l ∈ [0,100]. */
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const sn = s / 100;
  const ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60)       { r = c; g = x; b = 0; }
  else if (h < 120) { r = x; g = c; b = 0; }
  else if (h < 180) { r = 0; g = c; b = x; }
  else if (h < 240) { r = 0; g = x; b = c; }
  else if (h < 300) { r = x; g = 0; b = c; }
  else              { r = c; g = 0; b = x; }
  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ];
}

/**
 * Blend the colours of the parties tied for the lead in a state. Intensity is
 * applied identically to each tied party (so the blend stays at the same
 * lightness as a non-tied state of similar plurality share). Returns an
 * `rgb(...)` string suitable for SVG `fill`.
 */
export function tiedPartiesColor(
  parties: PartyId[],
  intensity = 1,
  effectiveParties?: Record<PartyId, PartyMeta>,
): string {
  if (parties.length === 0) return partyColorById("TIED", intensity);
  if (parties.length === 1) return partyColorById(parties[0], intensity, effectiveParties);
  const k = Math.max(0, Math.min(1, intensity));
  let r = 0, g = 0, b = 0;
  for (const p of parties) {
    const base = resolveColorBase(p, effectiveParties);
    const l = base.lPale - (base.lPale - base.lFull) * k;
    const [pr, pg, pb] = hslToRgb(base.h, base.s, l);
    r += pr; g += pg; b += pb;
  }
  const n = parties.length;
  return `rgb(${Math.round(r / n)}, ${Math.round(g / n)}, ${Math.round(b / n)})`;
}

export { TIED_COLOR, THIRD_PARTIES };
