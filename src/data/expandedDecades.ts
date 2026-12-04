// The Expanded map in each decade: every extra place's population at that decade's census, and
// what it really was at the time (a territory, a dominion, a colony, under occupation...).
// Alaska and Hawaii were territories until 1959: in the 1930s-50s they are Expanded places.
//
// Sources: Canada's provinces and territories, censuses 1931-2021 (Wikipedia, "List of Canadian
// provinces and territories by historical population"); the US territories, the US census; the
// other countries, their national censuses or UN estimates for the nearest year, rounded. The
// 2030s are projections from the 2010s-2020s trend. Northern Territories = Yukon + Northwest
// Territories + Nunavut; Puerto Rico includes the Virgin Islands, Guam the Northern Marianas.
import type { DecadeId } from "./decades.ts";

const D: DecadeId[] = ["1930", "1940", "1950", "1960", "1990", "2010", "2020", "2030"];
const row = (...v: number[]) => Object.fromEntries(D.map((d, i) => [d, v[i]])) as Record<DecadeId, number>;

/** population by decade; the 2020s are the place's own figure in data/base.ts */
export const EXP_POP: Record<string, Record<DecadeId, number>> = {
  AB: row(731605, 796169, 939501, 1331944, 2545553, 3645257, 4262635, 4950000),
  BC: row(694263, 817861, 1165210, 1629082, 3282061, 4400057, 5000879, 5650000),
  MB: row(700139, 729744, 776541, 921686, 1091942, 1208268, 1342153, 1480000),
  NB: row(408219, 457401, 515697, 597936, 723900, 751171, 775610, 800000),
  NL: row(289588, 316294, 361416, 457853, 568474, 514536, 520553, 515000),
  NS: row(512846, 577962, 642584, 737007, 899942, 921727, 969383, 1010000),
  ON: row(3431683, 3787655, 4597542, 6236092, 10084885, 12851821, 13448494, 15600000),
  PE: row(88038, 95047, 98429, 104629, 129765, 140204, 154331, 170000),
  QC: row(2874662, 3331882, 4055681, 5259211, 6895963, 7903001, 8501833, 9000000),
  SK: row(921785, 895992, 831728, 925181, 988928, 1033381, 1132505, 1230000),
  NT: row(13546, 16942, 25100, 37626, 85446, 107265, 117962, 128000),
  PR: row(1565925, 1894144, 2237368, 2381643, 3623846, 3832194, 3392851, 3200000),
  AS: row(10055, 12908, 18937, 20051, 46773, 55519, 55197, 47000),
  GU: row(60000, 67000, 65800, 75000, 176500, 213200, 205269, 205000),
  VE: row(3100000, 3850000, 5030000, 7520000, 19800000, 28400000, 28887118, 30000000),
  CU: row(3960000, 4600000, 5600000, 7030000, 10600000, 11200000, 11333483, 10900000),
  KR: row(14000000, 15600000, 20200000, 24990000, 42900000, 49400000, 51709098, 51200000),
  JP: row(64450000, 71930000, 84120000, 94300000, 123610000, 128060000, 125124989, 118500000),
  KP: row(7000000, 8000000, 9700000, 10800000, 20300000, 24500000, 25778816, 26400000),
  PH: row(13500000, 16400000, 19600000, 27100000, 60700000, 92300000, 113880328, 125000000),
  GL: row(17000, 18900, 23600, 33100, 55600, 56500, 56081, 56000),
};

/** Alaska and Hawaii before statehood: territory populations (US census) and a lean from their first state results (1960) */
export const TERRITORY_STATES: Record<string, { pop: Partial<Record<DecadeId, number>>; lean: number }> = {
  AK: { pop: { "1930": 59278, "1940": 72524, "1950": 128643 }, lean: 0.49 },
  HI: { pop: { "1930": 368336, "1940": 423330, "1950": 499794 }, lean: 0.5 },
};

export type ExpStatus =
  | "usTerritory" | "usCommonwealth" | "phCommonwealth" | "independent" | "province" | "nlDominion" | "caTerritories"
  | "guamMandate" | "guamTrust" | "japanRule" | "occupied" | "empire" | "danishColony" | "danish";

/** what a place really was in a decade (null: nothing to say beyond its name) */
export function statusOf(id: string, decade: DecadeId): ExpStatus | null {
  const y = Number(decade);
  switch (id) {
    case "AK":
    case "HI":
      return y < 1959 ? "usTerritory" : null;
    case "AB": case "BC": case "MB": case "NB": case "NS": case "ON": case "PE": case "QC": case "SK":
      return "province";
    case "NL":
      return y < 1949 ? "nlDominion" : "province";
    case "NT":
      return "caTerritories";
    case "PR":
      return y < 1952 ? "usTerritory" : "usCommonwealth";
    case "AS":
      return "usTerritory";
    case "GU":
      return y < 1945 ? "guamMandate" : y < 1986 ? "guamTrust" : "usTerritory";
    case "PH":
      return y < 1946 ? "phCommonwealth" : "independent";
    case "KR":
    case "KP":
      return y < 1945 ? "japanRule" : "independent";
    case "JP":
      return y < 1945 ? "empire" : y < 1952 ? "occupied" : "independent";
    case "GL":
      return y < 1953 ? "danishColony" : "danish";
    case "CU":
    case "VE":
      return "independent";
  }
  return null;
}
