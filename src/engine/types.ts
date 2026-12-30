export type Vec3 = [number, number, number];

export interface EntityDef {
  id: string;
  name: string;
  /** state = one of the 50; district = DC (presidential only); expanded = Expanded-US entity */
  kind: "state" | "district" | "expanded";
  fips: string | null;
  pop: number;
  /** tile-grid position */
  col: number;
  row: number;
  /** ideology centre and axis importances: [economic, diplomatic, cultural] */
  pos: Vec3;
  imp: Vec3;
  /** certified 2024 presidential result, % [D, R, other]; null for expanded entities */
  r2024: [number, number, number] | null;
  /** the starting election's real result here: % by party id (minor parties too) */
  real?: Record<string, number>;
  /** the votes really cast in it */
  votes?: number;
  /**
   * Expanded entities: two-party share of the Democrats (or Canada's left bloc),
   * 0–1 — Canada's 2021 federal election, otherwise modelled (tools/xlean.ts)
   */
  lean?: number;
  /** one of the 3.6 world places (data/world.ts): no tile, Equal Earth map units */
  world?: boolean;
}

export interface PartyDef {
  id: string;
  name: string;
  short: string;
  /** how the party is named in a headline, e.g. "Republicans" */
  plural?: string;
  color: string;
  colorDark?: string;
  pos: Vec3;
  imp: Vec3;
  custom?: boolean;
  /** on the ballot in this place only */
  onlyIn?: string;
  /** its real national vote share (%) in its slate's year: shares each state's starting third-party vote among the minor parties */
  seed?: number;
  /** a historic ballot emblem (data/emblems.ts), shown instead of the bundled symbol */
  emblem?: string;
  /** Advanced mode: stances set by hand (-3 to +3); unset issues follow issueBase, then the party's axes */
  stances?: Partial<Record<string, number>>;
  /** Advanced mode: the era's real stance where the axes don't capture it (e.g. civil rights in the Solid South) */
  issueBase?: Partial<Record<string, number>>;
  /** Advanced mode, from the ticket: extra pull (logit) with each voter group, from who the candidates are */
  affinity?: Partial<Record<string, number>>;
  /** from the ticket, the national mood and who holds office: extra pull everywhere (logit) */
  pull?: number;
  /** from the ticket's money: extra pull (logit) where the race is close, nothing where it's safe */
  reach?: number;
  /** from the ticket: how many of the party's own voters turn out (1 = as usual) */
  zeal?: number;
  /** what its candidate's age costs, logit: most with the youngest and oldest voters */
  ageCost?: number;
  /** a slate's "Others": many small lists in one line, so voters don't gather behind it or leave it */
  lump?: boolean;
}

/** A presidential or vice-presidential candidate. */
/** what a candidate brings, 0–100 each (50: an average candidate): charisma, aura, wealth, name recognition, reputation */
export interface Traits {
  cha: number;
  aura: number;
  wealth: number;
  name: number;
  rep: number;
}
export interface Candidate {
  name: string;
  /** home state or place id */
  home: string | null;
  /** distance from the party's own position on [economic, diplomatic, cultural], each within ±0.5 */
  div: Vec3;
  /** Advanced mode: distance from the party's stance on each issue (issue id → within ±1) */
  idiv?: Record<string, number>;
  /** Advanced mode: who the candidate is (a voter-group id per dimension); unset = the usual candidate */
  race?: "white" | "black" | "hispanic" | "asian" | "otherRace";
  /** before 3.8, an age group; now worked out from `years` */
  age?: "young" | "middle" | "senior";
  /** unset: average */
  traits?: Traits;
  /** age in years; unset: average */
  years?: number;
  sex?: "men" | "women";
}
export interface Ticket {
  pres: Candidate;
  vp: Candidate;
  /** the home-state bonuses are already in the starting results (a past election's ticket) */
  baked?: boolean;
}

export type Chamber = "house" | "senate" | "president";
export type System = "pr" | "fptp" | "mmp" | "parallel" | "wta" | "stv";
export type PrFormula = "dhondt" | "sainte-lague" | "hare";
export type Baseline = "2024" | "2006" | "2010" | "2026" | "ideology";
export type Gov = "us" | "uk" | "de" | "wu" | "wc";

export interface Settings {
  /** the decade (census) the election is set in, e.g. "1930"; absent = the 2020s */
  decade?: string;
  /** the presidential election the starting point is built from, when not the decade's own (a past election template) */
  year?: number;
  chamber: Chamber;
  /** a presidential primary (engine/primary.ts): the parties are its candidates, the seats its delegates */
  primary?: { field: string; rules: "real" | "pr" | "wta" | "district" };
  /** Advanced mode: votes weigh issues by voter group (race, age, gender, education, religion) */
  advanced?: boolean;
  /** Advanced mode: how much each issue matters against its era's weight (1 = as it was) */
  issueWeight?: Partial<Record<string, number>>;
  /** Advanced mode: how many of a party's own voters turn out (1 = as usual, 0 = none, 2 = twice) */
  baseTurnout?: Partial<Record<string, number>>;
  /** Advanced mode: how many of a voter group turn out (1 = as usual) */
  groupTurnout?: Partial<Record<string, number>>;
  /** how the country feels about the way things are going: −100 angry … 100 content. Falls on the party in power */
  mood?: number;
  /** the party in power, and whether its leader (the president) is running again */
  incumbent?: string;
  running?: boolean;
  houseSize: number;
  system: System;
  /** how a race with one winner is voted on and decided; absent: one vote, most votes wins */
  ballot?: import("./ballots.ts").BallotRule;
  /** single transferable vote: seats in each area (3 to 9; absent: 5) */
  stvSeats?: number;
  prFormula: PrFormula;
  /** statewide vote threshold for PR / list seats, in % */
  threshold: number;
  baseline: Baseline;
  /** the map has places beyond the 50 states (3.6: derived from `region`; true for every region but the USA) */
  expanded: boolean;
  /** 3.6: which places are on the map (data/regions.ts); absent = before 3.6 (Expanded → "legacy") */
  region?: import("../data/regions.ts").Region;
  /** 3.6: how districts are drawn: US (seats per state, districts inside it), UK (no state lines, equal constituencies), Germany (states, half by list) */
  gov?: Gov;
  /** 3.6: the places of a map made in the main menu (region "custom") */
  customPlaces?: string[];
  /** 0 = no two-party squeeze, 1 = real world, 2 = double */
  majorEffect: number;
  /** Electoral College winner-take-all: split Maine & Nebraska by district (real rules) */
  splitMeNe: boolean;
  parties: PartyDef[];
  removed: string[];
  majors: string[];
  /** when a major party is off the ballot, the party that takes over its place (else the closest one) */
  heirs?: Record<string, string>;
  /** the party template in use (a country's slate), if any */
  template?: string;
  /** national uniform swing per party, percentage points */
  tweaks: Record<string, number>;
  /** places where a party or ticket is off the ballot (party id → place ids) */
  ballotOff?: Record<string, string[]>;
  /** Advanced mode. Points a place sits off the national share (place id → party id → points). */
  stateDiv?: Record<string, Record<string, number>>;
  /** Advanced mode. A place's preference offset from its own position. */
  statePref?: Record<string, Vec3>;
  /**
   * Advanced mode. A county's vote-share divergence from its place's share
   * (place id → county index → party id → points).
   */
  countyDiv?: Record<string, Record<string, Record<string, number>>>;
  /** Advanced mode. A county's preference offset from its place. */
  countyPref?: Record<string, Record<string, Vec3>>;
  /**
   * Advanced mode. A district's vote-share divergence from its place's share
   * (place id → district index → party id → points).
   */
  districtDiv?: Record<string, Record<string, Record<string, number>>>;
  /** Advanced mode. A district's preference offset from its place. */
  districtPref?: Record<string, Record<string, Vec3>>;
  /**
   * Advanced mode. A precinct's vote-share divergence from its place's share, in points
   * (place id → precinct index → party id → points). +5 means five points above the place.
   */
  precinctDiv?: Record<string, Record<string, Record<string, number>>>;
  /**
   * Advanced mode. How far a precinct's preferences sit from its state's, on the three axes
   * (place id → precinct index → [economic, diplomatic, cultural]).
   */
  precinctPref?: Record<string, Record<string, Vec3>>;
  /** presidential tickets by party id (names, home states, divergences) */
  tickets: Record<string, Ticket>;
  /** House and Senate: each party's leader (the ticket's first name; the second is unused) */
  leaders?: Record<string, Ticket>;
  /** edited state borders (counties moved, states added or deleted); absent = the real map */
  borders?: import("./borders.ts").Borders;
  /** the precinct numbering this was saved with (absent: before 3.6, migrated on load) */
  mapVersion?: number;
  /** derived, never stored: extra points per place and party (home-state bonuses) */
  homeSwing?: Record<string, Record<string, number>>;
}

export interface DistrictResult {
  /** vote shares (fractions) aligned with the run's party list */
  shares: number[];
  winner: number;
  /** winner minus runner-up, fraction */
  margin: number;
  /** a real constituency's second round or final count, by party, where `shares` is the first */
  final?: number[];
  /** the district's own ideology position [economic, diplomatic, cultural] */
  pos?: Vec3;
  /** in the average of many runs (odds.ts): how many of them its winner won, 0 to 1 */
  odds?: number;
  /** single transferable vote: the area whose seats it shares; its own winner is the area's member who did best here */
  area?: Area;
  /** whole votes per party, once the precinct count is in */
  votes?: number[];
}

/** Several seats elected together from ranked ballots. */
export interface Area {
  /** its districts, by index */
  members: number[];
  /** first choices, fractions */
  shares: number[];
  seats: number[];
  /** the party that took the last seat, and how near the best loser came to one, as a share of the area's votes */
  last: number;
  margin: number;
}

export interface EntityResult {
  id: string;
  name: string;
  seats: number[];
  total: number;
  /** statewide vote shares, % aligned with party list */
  shares: number[];
  /** votes cast */
  cast?: number;
  districts: DistrictResult[] | null;
  /** single transferable vote: the areas its districts are gathered into */
  areas?: Area[];
  /** MMP/parallel: list/PR seats per party (subset of `seats`) */
  listSeats: number[] | null;
  overhang: number;
  /** Germany's rule since 2025: constituencies won by parties whose list votes don't cover the seat (the winner gets none) */
  uncovered?: number;
  /** a race with one winner decided by more than first choices: who won the place, and by how much at the end (fraction) */
  race?: { winner: number; margin: number };
  /** the average of many runs (odds.ts): the share of them its leader carried the place in */
  odds?: number;
  /** index of the party with the most seats, -1 if tied/none */
  plurality: number;
  tiedParties: number[];
  drawer: "R" | "D" | null;
  drawerBasis: string | null;
  /** districts come from a county-drawn map (vs. simulated while it's drawn) */
  drawn: boolean;
  /** key of the county-drawn plan, when there is one */
  planKey: string | null;
  /** votes counted, per party: the sum of the place's precincts (absent when its precincts aren't loaded) */
  counted?: number[];
  /** ballots relative to the usual turnout (absent = 1); set when Advanced mode changes who turns out */
  turnout?: number;
  /** real-time election night: polls still open, counting, or called (absent outside it) */
  live?: "open" | "counting" | "called";
  /** real-time election night: share of the expected vote counted, 0 to 1 */
  liveIn?: number;
}

export interface RunResult {
  parties: PartyDef[];
  entities: EntityResult[];
  totals: number[];
  totalSeats: number;
  majority: number;
  /** national vote %, weighted by population */
  votes: number[];
  /** states whose county-drawn districts are still being drawn */
  pending: number;
  /** votes counted nationally, per party, from every counted place */
  counted?: number[];
  /** pop-weighted model shares before any place is moved off the country */
  national?: number[];
}
