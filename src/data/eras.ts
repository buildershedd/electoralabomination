// The parties of each era and the presidential elections the app can start from.
//
// A slate is the parties on the ballot in one election year, Democrats and Republicans always under
// the ids D and R. Positions are on the app's three axes (economy left/right, foreign policy
// global/national, culture progressive/traditional), placed where each party stood against the
// others in its own time: the 1930s Democrats were the New Deal party of the Solid South, the
// 1952 Republicans an internationalist party, and so on. `seed` is the party's real national
// share that year; the vote model uses it to share each state's third-party vote among the minor
// parties (so 1968's "other" vote goes to Wallace, 1992's to Perot). `emblem` is a ballot emblem
// the party really used (data/emblems.ts); parties whose emblem couldn't be confirmed have none.
//
// Sources: each year's Wikipedia election article (results, tickets, home states).
import { CLIMATE, profiled } from "./candidates.ts";
import type { PartyDef, Settings, Ticket, Vec3 } from "../engine/types.ts";
import { BUILTIN_PARTIES } from "./base.ts";
import type { DecadeId } from "./decades.ts";

const P = (
  id: string,
  name: string,
  short: string,
  plural: string,
  color: string,
  colorDark: string,
  pos: Vec3,
  imp: Vec3,
  extra: { seed?: number; emblem?: string; issueBase?: Record<string, number> } = {},
): PartyDef => ({ id, name, short, plural, color, colorDark, pos, imp, ...extra });

const builtin = (id: string, extra: { seed?: number; pos?: Vec3 } = {}): PartyDef => {
  const b = BUILTIN_PARTIES.find((p) => p.id === id)!;
  return { ...b, pos: [...(extra.pos ?? b.pos)] as Vec3, imp: [...b.imp] as Vec3, ...(extra.seed !== undefined ? { seed: extra.seed } : {}) };
};
const D = (pos: Vec3, imp: Vec3 = [3, 2, 2.5], emblem?: string, issueBase?: Record<string, number>) => ({ ...builtin("D", { pos }), imp, ...(emblem ? { emblem } : {}), ...(issueBase ? { issueBase } : {}) });
const R = (pos: Vec3, imp: Vec3 = [3, 2, 2.5], emblem?: string, issueBase?: Record<string, number>) => ({ ...builtin("R", { pos }), imp, ...(emblem ? { emblem } : {}), ...(issueBase ? { issueBase } : {}) });
// civil rights before the realignment: the Democrats were the party of the Solid South, the Republicans the party of Lincoln
const SOLID_SOUTH = { civilRights: 1.8 };
const LINCOLN = { civilRights: -0.8 };

// minor parties of the twentieth century
const socialist = (seed: number) => P("SP", "Socialist", "Soc", "Socialists", "#b0186f", "#e0559f", [-3, -1, -1.2], [3, 2, 1.5], { seed, emblem: "torch" });
const communist = (seed: number) => P("CP", "Communist", "Com", "Communists", "#7a0f0f", "#c0433a", [-3, -2.5, -2], [3, 2.5, 2], { seed, emblem: "hammerSickle" });
const socialistLabor = (seed: number) => P("SLP", "Socialist Labor", "SLP", "Socialist Labor", "#8e2a2a", "#cc6a5c", [-3, -1.5, -1], [3, 2, 1.5], { seed, emblem: "armHammer" });
const prohibition = (seed: number, camel: boolean) => P("PRO", "Prohibition", "Proh", "Prohibitionists", "#6b5a2e", "#b39c5e", [0.5, 0.5, 3], [1.5, 1, 3], { seed, ...(camel ? { emblem: "camel" } : {}) });

export const SLATES: Record<string, PartyDef[]> = {
  "1932": [
    D([-1.5, 0.5, 1], [3, 1.5, 2], "rooster", SOLID_SOUTH),
    R([1.5, 1, 0.5], [3, 1.5, 1.5], "eagle", LINCOLN),
    socialist(2.23),
    communist(0.26),
    prohibition(0.31, false),
  ],
  "1940": [
    D([-1.5, -0.8, 1], [3, 2.5, 2], "rooster", SOLID_SOUTH),
    R([1, 0.8, 0.3], [3, 2.5, 1.5], "eagle", LINCOLN),
    socialist(0.23),
    prohibition(0.15, false),
    communist(0.1),
  ],
  // the 1940s as a decade: the parties that split the Democrats in 1948
  "1948": [
    D([-1.5, -1, 0.6], [3, 2.5, 2], "rooster", { civilRights: 0.5 }),
    R([1.2, 0, 0.3], [3, 2.5, 1.5], "eagle", { civilRights: -0.5 }),
    P("SRD", "States' Rights Democratic", "SRD", "Dixiecrats", "#c46a17", "#f0a050", [0.5, 0.5, 3], [2, 1.5, 3], { seed: 2.41, emblem: "rooster", issueBase: { civilRights: 3 } }),
    P("PROG", "Progressive", "Prog", "Progressives", "#2e8b57", "#5fc48a", [-2.5, -2.5, -1.2], [3, 3, 2], { seed: 2.37, issueBase: { civilRights: -2.5 } }),
    socialist(0.29),
    prohibition(0.21, false),
  ],
  "1952": [
    D([-1.2, -1, 0.3], [3, 2.5, 2], "rooster", { civilRights: 0.6 }),
    R([0.8, -0.5, 0.3], [3, 2.5, 1.5], "eagle", { civilRights: -0.4 }),
    P("PROG", "Progressive", "Prog", "Progressives", "#2e8b57", "#5fc48a", [-2.5, -2.5, -1.2], [3, 3, 2], { seed: 0.23 }),
    prohibition(0.12, true),
    socialistLabor(0.05),
  ],
  "1960": [
    D([-1, -1, 0], [3, 2.5, 2], "rooster", { civilRights: 0 }),
    R([0.8, -1, 0.3], [3, 2.5, 1.5], "eagle", { civilRights: -0.2 }),
    P("UD", "Unpledged Democrats", "Unpl", "Unpledged Democrats", "#9a6b2f", "#d4a868", [0.5, 0.3, 3], [2, 1.5, 3], { seed: 0.42, issueBase: { civilRights: 3 } }),
    socialistLabor(0.07),
    prohibition(0.07, true),
  ],
  "1968": [
    D([-1.2, -1, -0.5], [3, 2.5, 2.5], "rooster", { civilRights: -1.2 }),
    R([0.8, -0.3, 0.8], [3, 2.5, 2.5], "eagle", { civilRights: 0.3 }),
    P("AI", "American Independent", "AIP", "American Independents", "#a0522d", "#e08a5a", [0, 0.8, 3], [2, 2, 3], { seed: 13.53, issueBase: { civilRights: 3, crime: 3 } }),
    socialistLabor(0.05),
  ],
  "1992": [
    D([-0.5, -0.5, -1], [3, 2, 2.5]),
    R([1, -0.5, 1.5], [3, 2, 2.5]),
    P("IND", "Independent", "Ind", "Independents", "#6a3d9a", "#a77fd6", [0.3, 0.8, 0], [3, 2.5, 1.5], { seed: 18.91 }),
    builtin("L", { seed: 0.28 }),
  ],
  "2000": [
    D([-0.6, -0.6, -1.1], [3, 1.5, 2.5]),
    R([1.1, 0, 1.6], [3, 1.5, 2.5]),
    builtin("G", { seed: 2.74 }),
    { ...builtin("F", { seed: 0.43, pos: [0, 2.8, 2.6] }), imp: [2, 3, 2.5], issueBase: { immigration: 2.8 } },
    builtin("L", { seed: 0.36 }),
    builtin("C", { seed: 0.09 }),
  ],
  "2008": [
    D([-0.9, -1, -1.4], [3, 2.5, 2.5]),
    R([0.9, -0.1, 1.5], [3, 2.5, 2.5]),
    P("IND", "Independent", "Ind", "Independents", "#6a3d9a", "#a77fd6", [-2.2, -0.5, -1], [3, 2, 1.5], { seed: 0.56 }),
    builtin("L", { seed: 0.4 }),
    builtin("C", { seed: 0.15 }),
    builtin("G", { seed: 0.12 }),
  ],
  "2012": [
    D([-1, -1.2, -1.6], [3, 2, 2.5]),
    R([1.3, 0.1, 1.7], [3, 2, 2.5]),
    builtin("L", { seed: 0.99 }),
    builtin("G", { seed: 0.36 }),
    builtin("C", { seed: 0.09 }),
  ],
  "2016": [
    D([-1, -1.5, -2], [2.5, 2.5, 3]),
    R([0.8, 1.8, 2], [2.5, 2.5, 3]),
    builtin("L", { seed: 3.28 }),
    builtin("G", { seed: 1.07 }),
    P("IND", "Independent", "Ind", "Independents", "#6a3d9a", "#a77fd6", [1.5, -1, 2], [2.5, 2.5, 2.5], { seed: 0.54 }),
    builtin("C", { seed: 0.15 }),
  ],
  "2020": [
    D([-1.2, -1.8, -2.3], [2.5, 2.5, 3]),
    R([1, 2, 2], [2.5, 2.5, 3]),
    builtin("L", { seed: 1.18 }),
    builtin("G", { seed: 0.26 }),
  ],
  "2024": BUILTIN_PARTIES,
};

/** the slate a decade starts with when nothing else is chosen */
const DECADE_SLATE: Record<DecadeId, string> = { "1930": "1932", "1940": "1948", "1950": "1952", "1960": "1960", "1990": "1992", "2000": "2008", "2010": "2016", "2020": "2024", "2030": "2024" };

/** The slate for a decade and (optionally) a starting year. */
export function slateKey(decade: DecadeId, year?: number): string {
  if (year !== undefined && SLATES[String(year)]) return String(year);
  return DECADE_SLATE[decade];
}
export function eraParties(decade: DecadeId, year?: number): PartyDef[] {
  return SLATES[slateKey(decade, year)].map((p) => ({ ...p, pos: [...p.pos] as Vec3, imp: [...p.imp] as Vec3 }));
}
/** every party any era uses, by id (the first definition wins: names and colours are shared) */
export const ERA_PARTIES: Map<string, PartyDef> = (() => {
  const m = new Map<string, PartyDef>();
  for (const slate of Object.values(SLATES)) for (const p of slate) if (!m.has(p.id)) m.set(p.id, p);
  return m;
})();

const c = (name: string, home: string | null): Ticket["pres"] => ({ name, home, div: [0, 0, 0] });
const tk = (pn: string, ph: string | null, vn: string, vh: string | null): Ticket => ({ pres: c(pn, ph), vp: c(vn, vh), baked: true });
/** a ticket of its own to edit */
const own = (x: Ticket["pres"]): Ticket["pres"] => ({ ...x, div: [...x.div] as Vec3, ...(x.idiv ? { idiv: { ...x.idiv } } : {}), ...(x.traits ? { traits: { ...x.traits } } : {}) });

export interface PresTemplate {
  /** the election year, also the id */
  year: number;
  /** the census its electoral votes come from */
  decade: DecadeId;
  tickets: Record<string, Ticket>;
}

/**
 * Past presidential elections to start from: that year's parties, tickets and state results, on
 * the census its electoral votes came from. 1960 is set in the 1960s, for Alaska and Hawaii, with
 * the electoral votes it really had (electorSeats in decades.ts).
 */
export const PRES_TEMPLATES: PresTemplate[] = [
  { year: 2024, decade: "2020", tickets: { D: tk("Kamala Harris", "CA", "Tim Walz", "MN"), R: tk("Donald Trump", "FL", "JD Vance", "OH"), L: tk("Chase Oliver", "GA", "Mike ter Maat", "VA"), G: tk("Jill Stein", "MA", "Butch Ware", "CA"), P: tk("Claudia De la Cruz", "NY", "Karina Garcia", "CA"), C: tk("Randall Terry", "FL", "Stephen Broden", "TX") } },
  { year: 2020, decade: "2010", tickets: { D: tk("Joe Biden", "DE", "Kamala Harris", "CA"), R: tk("Donald Trump", "FL", "Mike Pence", "IN"), L: tk("Jo Jorgensen", "SC", "Spike Cohen", "SC"), G: tk("Howie Hawkins", "NY", "Angela Walker", null) } },
  { year: 2016, decade: "2010", tickets: { D: tk("Hillary Clinton", "NY", "Tim Kaine", "VA"), R: tk("Donald Trump", "NY", "Mike Pence", "IN"), L: tk("Gary Johnson", "NM", "Bill Weld", "MA"), G: tk("Jill Stein", "MA", "Ajamu Baraka", "IL"), IND: tk("Evan McMullin", "UT", "Mindy Finn", "TX"), C: tk("Darrell Castle", "TN", "Scott Bradley", "UT") } },
  { year: 2012, decade: "2010", tickets: { D: tk("Barack Obama", "IL", "Joe Biden", "DE"), R: tk("Mitt Romney", "MA", "Paul Ryan", "WI"), L: tk("Gary Johnson", "NM", "Jim Gray", "CA"), G: tk("Jill Stein", "MA", "Cheri Honkala", "PA"), C: tk("Virgil Goode", "VA", "Jim Clymer", "PA") } },
  { year: 2008, decade: "2000", tickets: { D: tk("Barack Obama", "IL", "Joe Biden", "DE"), R: tk("John McCain", "AZ", "Sarah Palin", "AK"), IND: tk("Ralph Nader", "CT", "Matt Gonzalez", "CA"), L: tk("Bob Barr", "GA", "Wayne Allyn Root", "NV"), C: tk("Chuck Baldwin", "FL", "Darrell Castle", "TN"), G: tk("Cynthia McKinney", "GA", "Rosa Clemente", "NC") } },
  { year: 2000, decade: "1990", tickets: { D: tk("Al Gore", "TN", "Joe Lieberman", "CT"), R: tk("George W. Bush", "TX", "Dick Cheney", "WY"), G: tk("Ralph Nader", "CT", "Winona LaDuke", "MN"), F: tk("Pat Buchanan", "VA", "Ezola Foster", "CA"), L: tk("Harry Browne", "TN", "Art Olivier", "CA"), C: tk("Howard Phillips", "VA", "Curtis Frazier", "MO") } },
  { year: 1992, decade: "1990", tickets: { D: tk("Bill Clinton", "AR", "Al Gore", "TN"), R: tk("George H. W. Bush", "TX", "Dan Quayle", "IN"), IND: tk("Ross Perot", "TX", "James Stockdale", "CA"), L: tk("Andre Marrou", "NV", "Nancy Lord", "NV") } },
  { year: 1968, decade: "1960", tickets: { D: tk("Hubert Humphrey", "MN", "Edmund Muskie", "ME"), R: tk("Richard Nixon", "NY", "Spiro Agnew", "MD"), AI: tk("George Wallace", "AL", "Curtis LeMay", "CA"), SLP: tk("Henning Blomen", "MA", "George Taylor", null) } },
  { year: 1960, decade: "1960", tickets: { D: tk("John F. Kennedy", "MA", "Lyndon B. Johnson", "TX"), R: tk("Richard Nixon", "CA", "Henry Cabot Lodge Jr.", "MA"), UD: tk("Harry F. Byrd", "VA", "Strom Thurmond", "SC"), SLP: tk("Eric Hass", "NY", "Georgia Cozzini", "WI"), PRO: tk("Rutherford Decker", "MO", "E. Harold Munn", "MI") } },
  { year: 1952, decade: "1950", tickets: { D: tk("Adlai Stevenson", "IL", "John Sparkman", "AL"), R: tk("Dwight D. Eisenhower", "NY", "Richard Nixon", "CA"), PROG: tk("Vincent Hallinan", "CA", "Charlotta Bass", "CA"), PRO: tk("Stuart Hamblen", "CA", "Enoch Holtwick", "IL"), SLP: tk("Eric Hass", "NY", "Stephen Emery", "NY") } },
  { year: 1940, decade: "1930", tickets: { D: tk("Franklin D. Roosevelt", "NY", "Henry A. Wallace", "IA"), R: tk("Wendell Willkie", "NY", "Charles L. McNary", "OR"), SP: tk("Norman Thomas", "NY", "Maynard Krueger", "IL"), PRO: tk("Roger Babson", "MA", "Edgar Moorman", "IL"), CP: tk("Earl Browder", "NY", "James W. Ford", "NY") } },
  { year: 1932, decade: "1930", tickets: { D: tk("Franklin D. Roosevelt", "NY", "John Nance Garner", "TX"), R: tk("Herbert Hoover", "CA", "Charles Curtis", "KS"), SP: tk("Norman Thomas", "NY", "James H. Maurer", "PA"), CP: tk("William Z. Foster", "NY", "James W. Ford", "NY"), PRO: tk("William D. Upshaw", "GA", "Frank S. Regan", "IL") } },
];

// what each candidate brought that year (data/candidates.ts)
for (const t of PRES_TEMPLATES) for (const [id, x] of Object.entries(t.tickets)) t.tickets[id] = profiled(x, t.year);

/** who held the presidency going into each template's election */
export const INCUMBENT_BY_YEAR: Record<number, [string, string]> = {
  1932: ["Herbert Hoover", "R"],
  1940: ["Franklin D. Roosevelt", "D"],
  1952: ["Harry S. Truman", "D"],
  1960: ["Dwight D. Eisenhower", "R"],
  1968: ["Lyndon B. Johnson", "D"],
  1992: ["George H. W. Bush", "R"],
  2000: ["Bill Clinton", "D"],
  2008: ["George W. Bush", "R"],
  2012: ["Barack Obama", "D"],
  2016: ["Barack Obama", "D"],
  2020: ["Donald Trump", "R"],
  2024: ["Joe Biden", "D"],
};

/** the election years the app has state results for, and so can start from */
export const START_YEARS = PRES_TEMPLATES.map((t) => t.year);

/** a US general election that is not for president: the House, on that year's vote */
export const GENERAL_ELECTIONS = [2026, 2010, 2006] as const;
export const isGeneralElection = (year?: number): year is (typeof GENERAL_ELECTIONS)[number] => year !== undefined && (GENERAL_ELECTIONS as readonly number[]).includes(year);
/** the census a general election is fought on. 2026 is the 2020s, stored as no decade. */
const GENERAL_DECADE: { [K in (typeof GENERAL_ELECTIONS)[number]]?: "2000" } = { 2006: "2000", 2010: "2000" };
export const generalDecade = (year: number): "2000" | undefined => (isGeneralElection(year) ? GENERAL_DECADE[year] : undefined);
export const generalBaseline = (year: (typeof GENERAL_ELECTIONS)[number]): Settings["baseline"] => (year === 2006 ? "2006" : year === 2010 ? "2010" : "2026");

/** The settings a past-election template sets: that year's census, parties, tickets and results. */
export function templateSettings(year: number): Partial<Settings> | null {
  if (isGeneralElection(year)) {
    const decade = generalDecade(year);
    return {
      chamber: "house",
      system: "fptp",
      ballot: undefined,
      houseSize: 435,
      majorEffect: 1,
      gov: undefined,
      splitMeNe: false,
      decade,
      year,
      baseline: generalBaseline(year),
      parties: eraParties(decade ?? "2020", year),
      removed: [],
      majors: ["D", "R"],
      heirs: undefined,
      template: undefined,
      tweaks: {},
      leaders: undefined,
      tickets: {},
      mood: undefined,
      incumbent: undefined,
      running: undefined,
    };
  }
  const t = PRES_TEMPLATES.find((x) => x.year === year);
  if (!t) return null;
  const parties = eraParties(t.decade, year);
  return {
    chamber: "president",
    system: "wta",
    ballot: undefined,
    // the House it had, and the real pull of its voting system
    houseSize: 435,
    majorEffect: 1,
    gov: undefined,
    // Maine split its electors by district from 1972, Nebraska from 1992
    splitMeNe: year >= 1992,
    decade: t.decade === "2020" ? undefined : t.decade,
    year,
    baseline: "2024",
    parties,
    removed: [],
    majors: ["D", "R"],
    heirs: undefined,
    template: undefined,
    tweaks: {},
    leaders: undefined,
    mood: CLIMATE[year]?.mood,
    incumbent: CLIMATE[year]?.incumbent,
    running: CLIMATE[year]?.running,
    tickets: Object.fromEntries(Object.entries(t.tickets).filter(([id]) => parties.some((p) => p.id === id)).map(([id, x]) => [id, { pres: own(x.pres), vp: own(x.vp), baked: true }])),
  };
}
