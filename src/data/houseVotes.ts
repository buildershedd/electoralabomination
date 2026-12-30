/**
 * U.S. House popular vote by state for a general election, [Democratic, Republican, other].
 * Fifty states only. The District of Columbia and the territories elect no voting member, so
 * they are left out: they move from their usual lean by that year's national two-party swing.
 *
 * 2006 and 2010: the Federal Election Commission's general-election columns,
 * "Votes Cast for the U.S. House of Representatives by Party"
 * (2006: fec.gov/documents/1640/2006tables.pdf;
 * 2010: fec.gov/documents/1674/federalelections2010.pdf).
 * A blank cell is no reported vote. Unopposed candidates count only when the state tabulated them.
 * The Commission's national line also includes delegate races; these tables do not.
 *
 * 2026 stays in midterm2026.ts (The Green Papers, unofficial, read December 1, 2026).
 */
import { HOUSE_2026, house2026 } from "./midterm2026.ts";

/** November 7, 2006. General-election votes. */
export const HOUSE_2006: Record<string, [number, number, number]> = {
  AL: [502046, 627501, 10605],
  AK: [93879, 132743, 8023],
  AZ: [627259, 771246, 94645],
  AR: [456569, 306442, 0],
  CA: [4720164, 3314398, 261254],
  CO: [832888, 623784, 82236],
  CT: [642859, 419895, 11985],
  DE: [97565, 143897, 10232],
  FL: [1599968, 2182833, 69141],
  GA: [932143, 1138048, 116],
  HI: [219810, 118134, 0],
  ID: [177376, 248105, 19825],
  IL: [1987114, 1442969, 23625],
  IN: [812496, 831785, 22641],
  IA: [492937, 522388, 18363],
  KS: [369191, 459267, 16669],
  KY: [601723, 611780, 40023],
  LA: [357926, 579702, 27034],
  ME: [350681, 163155, 22029],
  MD: [1099441, 546862, 54899],
  MA: [1632307, 198550, 92800],
  MI: [1923485, 1624865, 100152],
  MN: [1152621, 924636, 101717],
  MS: [260330, 304308, 36059],
  MO: [992258, 1049346, 55718],
  MT: [158916, 239124, 8094],
  NE: [261910, 334177, 0],
  NV: [287879, 260317, 26631],
  NH: [209434, 189615, 3620],
  NJ: [1207784, 903176, 25882],
  NM: [313124, 247825, 135],
  NY: [2448964, 1120966, 565448],
  NC: [1026915, 913893, 0],
  ND: [142934, 74687, 0],
  OH: [2081737, 1870390, 9068],
  OK: [372888, 518025, 14281],
  OR: [765853, 557491, 34090],
  PA: [2229091, 1732163, 52134],
  RI: [265028, 41856, 66498],
  SC: [461600, 599615, 24991],
  SD: [230468, 97864, 5230],
  TN: [860861, 799547, 55018],
  TX: [1890869, 2111137, 248168],
  UT: [244483, 292235, 32972],
  VT: [139815, 117023, 5888],
  VA: [947103, 1222790, 127343],
  WA: [1244095, 798005, 11956],
  WV: [263822, 190893, 98],
  WI: [1003156, 1040071, 20186],
  WY: [92324, 93336, 7709],
};

/** November 2, 2010. General-election votes. */
export const HOUSE_2010: Record<string, [number, number, number]> = {
  AL: [418957, 914445, 34345],
  AK: [77606, 175384, 1345],
  AZ: [711837, 900510, 85798],
  AR: [317975, 435422, 20728],
  CA: [5148511, 4195588, 303774],
  CO: [804069, 886057, 78341],
  CT: [634947, 457976, 45279],
  DE: [173543, 125442, 6651],
  FL: [1853600, 3004225, 259595],
  GA: [940347, 1528142, 191],
  HI: [226430, 129127, 4564],
  ID: [150884, 263699, 32561],
  IL: [1876316, 1720016, 99827],
  IN: [740342, 1087586, 103501],
  IA: [479874, 597414, 29303],
  KS: [274992, 528136, 32401],
  KY: [506319, 844369, 3610],
  LA: [311221, 675386, 49340],
  ME: [316156, 248170, 42],
  MD: [1104056, 674246, 47170],
  MA: [1335738, 808305, 80212],
  MI: [1415212, 1671707, 107982],
  MN: [1002026, 970741, 117824],
  MS: [350695, 423579, 14275],
  MO: [708064, 1103290, 109321],
  MT: [121954, 217696, 20691],
  NE: [137524, 327986, 20036],
  NV: [317835, 357369, 27584],
  NH: [200563, 230265, 19697],
  NJ: [1024730, 1055299, 41555],
  NM: [308473, 289217, 0],
  NY: [2452531, 1647843, 585376],
  NC: [1204635, 1440913, 17001],
  ND: [106542, 129802, 793],
  OH: [1611112, 2053075, 161087],
  OK: [221966, 519562, 51451],
  OR: [733369, 657007, 38980],
  PA: [1882202, 2034145, 40054],
  RI: [185711, 126951, 22405],
  SC: [537323, 753932, 48934],
  SD: [146589, 153703, 19134],
  TN: [541527, 955078, 62524],
  TX: [1450197, 3058228, 237188],
  UT: [218236, 390969, 31290],
  VT: [154006, 76403, 8112],
  VA: [911116, 1186098, 92627],
  WA: [1296502, 1135166, 47741],
  WV: [227857, 283085, 3431],
  WI: [938690, 1165761, 36031],
  WY: [45768, 131661, 9540],
};

const RAW: Record<number, Record<string, [number, number, number]>> = {
  2006: HOUSE_2006,
  2010: HOUSE_2010,
  2026: HOUSE_2026,
};

/** the state's House vote that year, as % [D, R, other]; null when it has none */
export function houseVote(year: number, id: string): [number, number, number] | null {
  if (year === 2026) return house2026(id);
  const v = RAW[year]?.[id];
  if (!v) return null;
  const t = v[0] + v[1] + v[2];
  if (!t) return null;
  return [(v[0] / t) * 100, (v[1] / t) * 100, (v[2] / t) * 100];
}

/** the ballots cast for the House in a state at a general election, or null where there's no record */
export function houseBallots(year: number, id: string): number | null {
  const v = year === 2026 ? HOUSE_2026[id] : RAW[year]?.[id];
  const t = v ? v[0] + v[1] + v[2] : 0;
  return t > 0 ? t : null;
}
