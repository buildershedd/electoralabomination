// Weekly Elections: the week's calendar, the places votes are counted in and the made-up polls.
// No DOM and no database here; lib/weekly.server.ts keeps the votes.
import { invNorm, clamp, hash } from "./math.ts";

export type Phase = "soon" | "announce" | "primaries" | "primaryNight" | "general" | "generalNight";

/** the first week (the Sunday it starts on): it opens at the general, with tickets already made */
export const FIRST_WEEK = "2026-12-27";
const ZONE = "America/Chicago";
const DAY = 86_400_000;

/** [phase, day after Sunday, hour in US Central it starts at] */
const WEEK: [Phase, number, number][] = [
  ["announce", 0, 1],
  ["primaries", 2, 0],
  ["primaryNight", 4, 18],
  ["general", 5, 1],
  ["generalNight", 6, 18],
];

/** how far the zone's clock is from UTC at an instant, in ms */
function offset(at: number): number {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(at));
  const n = (type: string) => Number(p.find((x) => x.type === type)?.value);
  return Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second")) - Math.floor(at / 1000) * 1000;
}
/** the instant the zone's clock reads `wall` (ms, as if it were UTC) */
function instant(wall: number): number {
  const first = wall - offset(wall);
  return wall - offset(first);
}
const startOf = (sunday: number, k: number) => instant(sunday + WEEK[k][1] * DAY + WEEK[k][2] * 3_600_000);

export interface Clock {
  /** the Sunday the week starts on, "YYYY-MM-DD" */
  week: string;
  phase: Phase;
  /** when this phase began and ends (ms since 1970) */
  since: number;
  until: number;
}

export function clockAt(now: number): Clock {
  const wall = now + offset(now);
  let sunday = Math.floor(wall / DAY) * DAY;
  sunday -= new Date(sunday).getUTCDay() * DAY;
  // (the first hour of a Sunday still belongs to the week before)
  if (now < startOf(sunday, 0)) sunday -= 7 * DAY;
  const week = new Date(sunday).toISOString().slice(0, 10);
  let k = WEEK.length - 1;
  while (k > 0 && now < startOf(sunday, k)) k--;
  const general = WEEK.findIndex((x) => x[0] === "general");
  const first = Date.parse(FIRST_WEEK);
  // nothing before the first week's general
  if (sunday < first || (sunday === first && k < general)) return { week: FIRST_WEEK, phase: "soon", since: 0, until: startOf(first, general) };
  return { week, phase: WEEK[k][0], since: startOf(sunday, k), until: k + 1 < WEEK.length ? startOf(sunday, k + 1) : startOf(sunday + 7 * DAY, 0) };
}

/** electoral votes by state (the 2024 apportionment); Maine and Nebraska split theirs by district */
export const ELECTORS: Record<string, number> = {
  AL: 9, AK: 3, AZ: 11, AR: 6, CA: 54, CO: 10, CT: 7, DE: 3, DC: 3, FL: 30, GA: 16, HI: 4, ID: 4, IL: 19, IN: 11, IA: 6, KS: 6, KY: 8, LA: 8, ME: 4,
  MD: 10, MA: 11, MI: 15, MN: 10, MS: 6, MO: 10, MT: 4, NE: 5, NV: 6, NH: 4, NJ: 14, NM: 5, NY: 28, NC: 16, ND: 3, OH: 17, OK: 7, OR: 8, PA: 19,
  RI: 4, SC: 9, SD: 3, TN: 11, TX: 40, UT: 6, VT: 3, VA: 13, WA: 12, WV: 4, WI: 10, WY: 3,
};
export const STATE_IDS = Object.keys(ELECTORS);
export const DISTRICTS: Record<string, number> = { ME: 2, NE: 3 };
export const ABROAD = "abroad";
/** the US places that count as abroad */
export const TERRITORIES = ["PR", "GU", "VI", "AS", "MP", "UM"];

/** the place a vote is counted in: a state ("TX"), a district of Maine or Nebraska ("ME-2"), or abroad (primaries only) */
export function placeFor(state: string, district: number | null, general: boolean): string | null {
  if (state === ABROAD) return general ? null : ABROAD;
  if (!(state in ELECTORS)) return null;
  const n = DISTRICTS[state];
  // (a primary counts Maine and Nebraska whole)
  if (!n || !general) return state;
  return district !== null && Number.isInteger(district) && district >= 1 && district <= n ? `${state}-${district}` : null;
}

/** fewer votes than this and no poll is published */
export const POLL_MIN = 10;
export const POLL_EVERY = 6 * 3_600_000;
const POLLSTERS = ["Caliper Research", "Harbor Street Poll", "Meridian Field Desk", "Quill & Slate", "Tallgrass Institute", "Northlight Surveys"];

export interface Poll {
  at: number;
  pollster: string;
  /** people "asked" and the margin of error, in points */
  sample: number;
  moe: number;
  /** each candidate's share in % (to a whole point), by id */
  shares: Record<string, number>;
}

/** A made-up pollster's look at the votes so far: the true shares, its lean and its noise. */
export function makePoll(votes: Record<string, number>, seed: string, at: number): Poll | null {
  const ids = Object.keys(votes).sort();
  const total = ids.reduce((a, id) => a + votes[id], 0);
  if (total < POLL_MIN || !ids.length) return null;
  let k = 0;
  const r = () => (hash(`${seed}:${k++}`) % 1_000_003) / 1_000_003;
  const gauss = () => invNorm(clamp(r(), 1e-6, 1 - 1e-6));
  const pollster = POLLSTERS[Math.floor(r() * POLLSTERS.length)];
  const sample = 400 + 50 * Math.floor(r() * 23);
  const moe = 4 + Math.round(r() * 50) / 10;
  const lean = ids[Math.floor(r() * ids.length)];
  const lift = (r() - 0.35) * moe * 0.6;
  const raw = ids.map((id) => Math.max(0.5, (100 * votes[id]) / total + (gauss() * moe) / 2 + (id === lean ? lift : 0)));
  const sum = raw.reduce((a, b) => a + b, 0);
  return { at, pollster, sample, moe, shares: Object.fromEntries(ids.map((id, i) => [id, Math.round((100 * raw[i]) / sum)])) };
}

/** what stands for someone with no picture: the first letters of their first and last names */
export function initials(name: string, short: string): string {
  const w = name.trim().split(/\s+/).filter(Boolean);
  if (!w.length) return short.slice(0, 3);
  return (w.length > 1 ? [...w[0]][0] + [...w[w.length - 1]][0] : [...w[0]].slice(0, 2).join("")).toLocaleUpperCase();
}
