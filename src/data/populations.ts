// 2020 Census apportionment populations (used to allocate the 435 House seats).
// Source: U.S. Census Bureau 2020 Apportionment Results.
export const POPULATIONS: Record<string, number> = {
  AL: 5030053, AK: 736081, AZ: 7158923, AR: 3013756, CA: 39576757,
  CO: 5782171, CT: 3608298, DE: 990837, FL: 21570527, GA: 10725274,
  HI: 1460137, ID: 1841377, IL: 12822739, IN: 6790280, IA: 3192406,
  KS: 2940865, KY: 4509342, LA: 4661468, ME: 1363582, MD: 6185278,
  MA: 7033469, MI: 10084442, MN: 5709752, MS: 2961279, MO: 6160281,
  MT: 1085407, NE: 1963333, NV: 3108462, NH: 1377529, NJ: 9294493,
  NM: 2120220, NY: 20215751, NC: 10453948, ND: 779702, OH: 11808848,
  OK: 3963516, OR: 4241500, PA: 13011844, RI: 1098163, SC: 5124712,
  SD: 887770, TN: 6916897, TX: 29183290, UT: 3275252, VT: 643503,
  VA: 8654542, WA: 7715946, WV: 1795045, WI: 5897473, WY: 577719,
};

/**
 * DC's 2020 Census population. Kept separate from `POPULATIONS` because DC has
 * no House representation and must NOT participate in the 435-seat
 * apportionment (its inclusion would steal a seat from a real state). DC gets
 * a fixed 3 electoral votes in Presidential mode per the 23rd Amendment cap.
 */
export const DC_POPULATION = 689545;

/**
 * Equal-state apportionment: every state receives the same number of seats
 * (houseSize / 50, rounding any remainder to the most-populous states).
 * Only intended for house sizes that divide evenly by 50 (100, 500, 1000).
 */
export function apportionEqual(houseSize: number): Record<string, number> {
  const states = Object.keys(POPULATIONS);
  const base = Math.floor(houseSize / states.length);
  const remainder = houseSize % states.length;
  const sorted = [...states].sort((a, b) => POPULATIONS[b] - POPULATIONS[a]);
  const seats: Record<string, number> = {};
  for (const s of states) seats[s] = base;
  for (let i = 0; i < remainder; i++) seats[sorted[i]] += 1;
  return seats;
}

/**
 * Huntington–Hill method of equal proportions, the algorithm Congress
 * actually uses to apportion House seats among the states.
 *
 * Every state starts with 1 seat, then the remaining seats are awarded one
 * at a time to whichever state currently has the highest priority value
 * P / sqrt(n*(n+1)), where n is its current seat count.
 */
export function apportion(houseSize: number): Record<string, number> {
  const states = Object.keys(POPULATIONS);
  if (houseSize < states.length) {
    throw new Error(`House size must be at least ${states.length}`);
  }
  const seats: Record<string, number> = {};
  for (const s of states) seats[s] = 1;
  let remaining = houseSize - states.length;

  // Use a max-heap-ish approach: recompute priorities each round is O(N*S)
  // which is fine here (S=50, N up to ~11k → ~550k ops).
  const priorities: Record<string, number> = {};
  for (const s of states) {
    const n = seats[s];
    priorities[s] = POPULATIONS[s] / Math.sqrt(n * (n + 1));
  }

  while (remaining > 0) {
    let bestState = states[0];
    let bestPri = priorities[bestState];
    for (let i = 1; i < states.length; i++) {
      const s = states[i];
      if (priorities[s] > bestPri) {
        bestPri = priorities[s];
        bestState = s;
      }
    }
    seats[bestState] += 1;
    const n = seats[bestState];
    priorities[bestState] = POPULATIONS[bestState] / Math.sqrt(n * (n + 1));
    remaining -= 1;
  }
  return seats;
}
