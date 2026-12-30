/**
 * Democratic seats each state elected to the House (the rest went to Republicans), so an election
 * the app starts from opens on the split that really came out of it. Counted from the district
 * tables of Wikipedia's "<year> United States House of Representatives elections" articles
 * (2026: its per-state table, unofficial, read December 30, 2026).
 */
export const HOUSE_D_SEATS: Record<number, Record<string, number>> = {
  2006: { AL: 2, AK: 0, AZ: 4, AR: 3, CA: 34, CO: 4, CT: 4, DE: 0, FL: 9, GA: 6, HI: 2, ID: 0, IL: 10, IN: 5, IA: 3, KS: 2, KY: 2, LA: 2, ME: 2, MD: 6, MA: 10, MI: 6, MN: 5, MS: 2, MO: 4, MT: 0, NE: 0, NV: 1, NH: 2, NJ: 7, NM: 1, NY: 23, NC: 7, ND: 1, OH: 7, OK: 1, OR: 4, PA: 11, RI: 2, SC: 2, SD: 1, TN: 5, TX: 13, UT: 1, VT: 1, VA: 3, WA: 6, WV: 2, WI: 5, WY: 0 },
  2010: { AL: 1, AK: 0, AZ: 3, AR: 1, CA: 34, CO: 3, CT: 5, DE: 1, FL: 6, GA: 5, HI: 2, ID: 0, IL: 8, IN: 3, IA: 3, KS: 0, KY: 2, LA: 1, ME: 2, MD: 6, MA: 10, MI: 6, MN: 4, MS: 1, MO: 3, MT: 0, NE: 0, NV: 1, NH: 0, NJ: 7, NM: 2, NY: 21, NC: 7, ND: 0, OH: 5, OK: 1, OR: 4, PA: 7, RI: 2, SC: 1, SD: 0, TN: 2, TX: 9, UT: 1, VT: 1, VA: 3, WA: 5, WV: 1, WI: 3, WY: 0 },
  2026: { AL: 2, AK: 0, AZ: 5, AR: 0, CA: 48, CO: 7, CT: 5, DE: 1, FL: 8, GA: 5, HI: 2, ID: 0, IL: 14, IN: 3, IA: 3, KS: 1, KY: 2, LA: 1, ME: 1, MD: 7, MA: 9, MI: 9, MN: 5, MS: 1, MO: 3, MT: 1, NE: 1, NV: 4, NH: 2, NJ: 11, NM: 3, NY: 20, NC: 11, ND: 0, OH: 8, OK: 0, OR: 5, PA: 11, RI: 2, SC: 2, SD: 0, TN: 1, TX: 14, UT: 1, VT: 1, VA: 8, WA: 8, WV: 0, WI: 4, WY: 0 },
};

/** The House elected before each of those: [seats, % of the vote]. 2004, 2008 and 2024. */
const PREVIOUS: Record<number, Record<string, [number, number]>> = {
  2006: { D: [202, 46.8], R: [232, 49.4] },
  2010: { D: [257, 53.2], R: [178, 42.6] },
  2026: { D: [215, 47.2], R: [220, 49.7] },
};

/** `run` with the previous House's seats and vote in place of its own, for the three elections above. */
export function previousHouse<T extends { parties: { id: string }[]; totals: number[]; votes: number[] }>(run: T, chamber: string | undefined, year: number | undefined): T {
  const was = chamber === "house" && year !== undefined ? PREVIOUS[year] : undefined;
  if (!was) return run;
  return { ...run, totals: run.parties.map((p) => was[p.id]?.[0] ?? 0), votes: run.parties.map((p, j) => was[p.id]?.[1] ?? run.votes[j]) };
}
