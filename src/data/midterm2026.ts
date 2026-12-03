/**
 * 2026 midterms: U.S. House popular vote by state, November 3, 2026
 * [Democratic, Republican, other] votes, unofficial, as compiled by The Green
 * Papers ("2026 General Election 120th U.S. House Popular Vote and FEC Total
 * Receipts by Party", thegreenpapers.com/G26/HouseVoteByParty.phtml, read
 * December 1, 2026). Democratic and Republican include their fusion lines
 * (Working Families, Conservative, …). Races with a single candidate count as
 * the state reports them (some states print no votes for them).
 *
 * Alaska: the final ranked-choice round (Republican Nick Begich 51.4%,
 * independent Bill Hill 48.6%; Alaska Beacon, November 18, 2026), with Hill in
 * the Democrats' place: the Democratic nominee was a minor candidate.
 *
 * DC (no voting member) and the Expanded places have no House vote: they move
 * from their usual lean by the national two-party swing.
 */
export const HOUSE_2026: Record<string, [number, number, number]> = {
  AL: [763449, 914959, 1828],
  AK: [486, 514, 0],
  AZ: [1394467, 1114604, 51047],
  AR: [349872, 513912, 15382],
  CA: [8934908, 3814458, 114569],
  CO: [1608744, 969169, 97827],
  CT: [806352, 460270, 17122],
  DE: [243687, 135016, 212],
  FL: [3868278, 4041906, 94871],
  GA: [2344946, 1826685, 0],
  HI: [256268, 105749, 30411],
  ID: [243268, 415585, 53170],
  IL: [2642861, 1535073, 21057],
  IN: [996981, 926535, 16557],
  IA: [669151, 651142, 31142],
  KS: [522206, 545079, 29173],
  KY: [622448, 765229, 34923],
  LA: [646131, 789939, 23926],
  ME: [415654, 300642, 0],
  MD: [1566918, 651280, 29437],
  MA: [1760733, 519333, 112715],
  MI: [2534125, 2108297, 102755],
  MN: [1575155, 1214887, 27877],
  MS: [453780, 496196, 19373],
  MO: [1008238, 1022982, 60230],
  MT: [206311, 253026, 28966],
  NE: [310846, 404557, 37595],
  NV: [615635, 430692, 36118],
  NH: [366663, 258760, 8248],
  NJ: [1877726, 1030557, 45615],
  NM: [445149, 277632, 0],
  NY: [3713346, 2242808, 193502],
  NC: [2397783, 1758700, 53038],
  ND: [86088, 134636, 14246],
  OH: [2318450, 2178153, 53928],
  OK: [454743, 644286, 18983],
  OR: [1153704, 787410, 22805],
  PA: [2833563, 2149053, 17628],
  RI: [233139, 118811, 6952],
  SC: [978431, 1031280, 23017],
  SD: [109997, 195589, 0],
  TN: [896349, 1095895, 39360],
  TX: [5145910, 4590522, 43622],
  UT: [491225, 485346, 70276],
  VT: [198758, 94078, 18674],
  VA: [2156844, 1436524, 61053],
  WA: [2013782, 1159952, 13847],
  WV: [181320, 263196, 6921],
  WI: [1455023, 1106957, 25195],
  WY: [61689, 99906, 30118],
};

/** the state's 2026 House vote as % [D, R, other] */
export function house2026(id: string): [number, number, number] | null {
  const v = HOUSE_2026[id];
  if (!v) return null;
  const t = v[0] + v[1] + v[2];
  return [(v[0] / t) * 100, (v[1] / t) * 100, (v[2] / t) * 100];
}
