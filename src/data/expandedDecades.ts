// The Expanded map in each decade: every extra place's population at that decade's census, and
// what it really was at the time (a territory, a dominion, a colony, under occupation...).
// Alaska and Hawaii were territories until 1959: in the 1930s-50s they are Expanded places.
//
// Sources: Canada's provinces and territories, censuses 1931-2021 (Wikipedia, "List of Canadian
// provinces and territories by historical population"); the US territories, the US census; the
// other countries, their national censuses or UN estimates for the nearest year, rounded. The
// 2030s are projections from the 2010s-2020s trend. Northern Territories = Yukon + Northwest
// Territories + Nunavut; Puerto Rico includes the Virgin Islands, Guam the Northern Marianas. 2000 is
// Canada's 2001 census, the 2000 census of the US and Mexico, and for places scaled from a recent count, the
// middle of their 1990 and 2010.
import type { DecadeId } from "./decades.ts";

const D: DecadeId[] = ["1930", "1940", "1950", "1960", "1990", "2000", "2010", "2020", "2030"];
const row = (...v: number[]) => Object.fromEntries(D.map((d, i) => [d, v[i]])) as Record<DecadeId, number>;

/** population by decade; the 2020s are the place's own figure in data/base.ts */
export const EXP_POP: Record<string, Record<DecadeId, number>> = {
  AB: row(731605, 796169, 939501, 1331944, 2545553, 2974807, 3645257, 4262635, 4950000),
  BC: row(694263, 817861, 1165210, 1629082, 3282061, 3907738, 4400057, 5000879, 5650000),
  MB: row(700139, 729744, 776541, 921686, 1091942, 1119583, 1208268, 1342153, 1480000),
  NB: row(408219, 457401, 515697, 597936, 723900, 729498, 751171, 775610, 800000),
  NL: row(289588, 316294, 361416, 457853, 568474, 512930, 514536, 520553, 515000),
  NS: row(512846, 577962, 642584, 737007, 899942, 908007, 921727, 969383, 1010000),
  ON: row(3431683, 3787655, 4597542, 6236092, 10084885, 11410046, 12851821, 13448494, 15600000),
  PE: row(88038, 95047, 98429, 104629, 129765, 135294, 140204, 154331, 170000),
  QC: row(2874662, 3331882, 4055681, 5259211, 6895963, 7237479, 7903001, 8501833, 9000000),
  SK: row(921785, 895992, 831728, 925181, 988928, 978933, 1033381, 1132505, 1230000),
  NT: row(13546, 16942, 25100, 37626, 85446, 92779, 107265, 117962, 128000),
  PR: row(1565925, 1894144, 2237368, 2381643, 3623846, 3917222, 3832194, 3392851, 3200000),
  AS: row(10055, 12908, 18937, 20051, 46773, 57291, 55519, 55197, 47000),
  GU: row(60000, 67000, 65800, 75000, 176500, 224026, 213200, 205269, 205000),
  VE: row(3100000, 3850000, 5030000, 7520000, 19800000, 24300000, 28400000, 28887118, 30000000),
  CU: row(3960000, 4600000, 5600000, 7030000, 10600000, 11100000, 11200000, 11333483, 10900000),
  KR: row(14000000, 15600000, 20200000, 24990000, 42900000, 46100000, 49400000, 51709098, 51200000),
  JP: row(64450000, 71930000, 84120000, 94300000, 123610000, 126930000, 128060000, 125124989, 118500000),
  KP: row(7000000, 8000000, 9700000, 10800000, 20300000, 22900000, 24500000, 25778816, 26400000),
  PH: row(13500000, 16400000, 19600000, 27100000, 60700000, 76500000, 92300000, 113880328, 125000000),
  GL: row(17000, 18900, 23600, 33100, 55600, 56100, 56500, 56081, 56000),
  // Mexican states: 2020 census scaled by Mexico's national population. Caribbean: rounded national estimates.
  BJ: row(497511, 587967, 772649, 1044019, 2427249, 2915683, 3358197, 3769020, 4070542),
  SO: row(388719, 459395, 603692, 815721, 1896477, 2278104, 2623852, 2944840, 3180427),
  CH: row(493927, 583732, 767083, 1036498, 2409764, 2894679, 3334005, 3741869, 4041219),
  CF: row(415374, 490896, 645088, 871656, 2026521, 2434316, 2803773, 3146771, 3398513),
  NX: row(763546, 902373, 1185811, 1602290, 3725181, 4474797, 5153938, 5784442, 6247197),
  TM: row(465661, 550327, 723186, 977183, 2271861, 2729027, 3143212, 3527735, 3809954),
  BS: row(105395, 124558, 163682, 221170, 514200, 617672, 711416, 798447, 862323),
  SI: row(399556, 472203, 620523, 838463, 1949351, 2341618, 2697006, 3026943, 3269098),
  DG: row(241910, 285893, 375693, 507644, 1180227, 1417723, 1632891, 1832650, 1979262),
  ZA: row(214122, 253054, 332538, 449332, 1044657, 1254873, 1445325, 1622138, 1751909),
  NA: row(163080, 192731, 253268, 342221, 795634, 955739, 1100791, 1235456, 1334292),
  AG: row(188180, 222395, 292249, 394893, 918091, 1102838, 1270216, 1425607, 1539656),
  JA: row(1101956, 1302312, 1711371, 2312438, 5376209, 6458061, 7438203, 8348151, 9016003),
  CL: row(96544, 114097, 149935, 202595, 471016, 565798, 651669, 731391, 789902),
  MC: row(626848, 740820, 973513, 1315430, 3058257, 3673668, 4231222, 4748846, 5128754),
  SP: row(372538, 440272, 578562, 781765, 1817532, 2183273, 2514629, 2822255, 3048035),
  GT: row(814035, 962042, 1264221, 1708241, 3971505, 4770689, 5494738, 6166934, 6660289),
  QT: row(312638, 369481, 485536, 656065, 1525293, 1832227, 2110304, 2368467, 2557944),
  HG: row(406935, 480923, 631982, 853947, 1985350, 2384860, 2746811, 3082841, 3329468),
  MX: row(2242999, 2650817, 3483446, 4706900, 10943117, 13145195, 15140244, 16992418, 18351811),
  CX: row(1215713, 1436751, 1888039, 2551154, 5931204, 7124737, 8206060, 9209944, 9946740),
  ML: row(260241, 307557, 404162, 546111, 1269659, 1525152, 1756624, 1971520, 2129242),
  TL: row(177273, 209504, 275310, 372005, 864877, 1038916, 1196593, 1342977, 1450415),
  PU: row(868993, 1026991, 1349572, 1823568, 4239631, 5092770, 5865701, 6583278, 7109940),
  VZ: row(1064260, 1257762, 1652829, 2233334, 5192301, 6237145, 7183758, 8062579, 8707585),
  GR: row(467370, 552347, 725840, 980770, 2280201, 2739045, 3154750, 3540685, 3823940),
  OA: row(545444, 644615, 847090, 1144605, 2661103, 3196596, 3681744, 4132148, 4462720),
  TB: row(317153, 374817, 492548, 665540, 1547321, 1858687, 2140781, 2402672, 2594886),
  CS: row(731785, 864837, 1136485, 1535640, 3570225, 4288660, 4939551, 5543828, 5987334),
  CP: row(122544, 144825, 190314, 257157, 597866, 718174, 827171, 928363, 1002632),
  YU: row(306359, 362060, 475784, 642889, 1494658, 1795428, 2067920, 2320898, 2506570),
  QR: row(245254, 289846, 380887, 514662, 1196542, 1437322, 1655465, 1857985, 2006624),
  DR: row(1400000, 1700000, 2140000, 3040000, 7170000, 8470000, 9445000, 10771504, 11400000),
  HT: row(2420000, 2750000, 3097000, 3868000, 7010000, 8460000, 10012000, 11402528, 12500000),
  JM: row(1010000, 1240000, 1403000, 1629000, 2390000, 2610000, 2705000, 2825544, 2800000),
  BH: row(60000, 70000, 79000, 110000, 255000, 304000, 353000, 398165, 420000),
  // Central America, the Caribbean, Britain, Ireland and Iceland, scaled to a recent count.
  BZ: row(90420, 115080, 147960, 197280, 271260, 306023, 345240, 411000, 443880),
  GM: row(3872440, 4928560, 6336720, 8448960, 11617320, 13106105, 14785680, 17602000, 19010160),
  SV: row(1394360, 1774640, 2281680, 3042240, 4183080, 4719151, 5323920, 6338000, 6845040),
  HN: row(2330460, 2966040, 3813480, 5084640, 6991380, 7887340, 8898120, 10593000, 11440440),
  NG: row(1521520, 1936480, 2489760, 3319680, 4564560, 5149518, 5809440, 6916000, 7469280),
  CR: row(1147960, 1461040, 1878480, 2504640, 3443880, 3885221, 4383120, 5218000, 5635440),
  PN: row(982960, 1251040, 1608480, 2144640, 2948880, 3326785, 3753120, 4468000, 4825440),
  AN: row(37600, 45120, 51700, 58280, 69560, 75855, 82720, 94000, 97760),
  BB: row(112800, 135360, 155100, 174840, 208680, 227565, 248160, 282000, 293280),
  DM: row(26800, 32160, 36850, 41540, 49580, 54067, 58960, 67000, 69680),
  GD: row(50400, 60480, 69300, 78120, 93240, 101678, 110880, 126000, 131040),
  KN: row(19200, 23040, 26400, 29760, 35520, 38735, 42240, 48000, 49920),
  LC: row(72000, 86400, 99000, 111600, 133200, 145255, 158400, 180000, 187200),
  VC: row(41200, 49440, 56650, 63860, 76220, 83118, 90640, 103000, 107120),
  TT: row(613600, 736320, 843700, 951080, 1135160, 1237891, 1349920, 1534000, 1595360),
  EN: row(44101200, 45797400, 47493600, 49755200, 51451400, 52846000, 54278400, 56540000, 58236200),
  SL: row(4282200, 4446900, 4611600, 4831200, 4995900, 5131315, 5270400, 5490000, 5654700),
  WL: row(2442960, 2536920, 2630880, 2756160, 2850120, 2927373, 3006720, 3132000, 3225960),
  NI: row(1497600, 1555200, 1612800, 1689600, 1747200, 1794558, 1843200, 1920000, 1977600),
  CW: row(444600, 461700, 478800, 501600, 518700, 532759, 547200, 570000, 587100),
  IE: row(4140240, 4299480, 4458720, 4671040, 4830280, 4961206, 5095680, 5308000, 5467240),
  IS: row(110320, 122140, 141840, 177300, 240340, 271774, 307320, 394000, 425520),
};

/** Alaska and Hawaii before statehood: territory populations (US census) and a lean from their first state results (1960) */
export const TERRITORY_STATES: Record<string, { pop: Partial<Record<DecadeId, number>>; lean: number }> = {
  AK: { pop: { "1930": 59278, "1940": 72524, "1950": 128643 }, lean: 0.49 },
  HI: { pop: { "1930": 368336, "1940": 423330, "1950": 499794 }, lean: 0.5 },
};

export type ExpStatus =
  | "usTerritory" | "usCommonwealth" | "phCommonwealth" | "independent" | "province" | "nlDominion" | "caTerritories"
  | "guamMandate" | "guamTrust" | "japanRule" | "occupied" | "empire" | "danishColony" | "danish"
  | "mxState" | "mxTerritory" | "britishColony" | "ukCountry" | "englishCounty";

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
    case "DR":
    case "HT":
      return "independent";
    case "JM":
      return y < 1962 ? "britishColony" : "independent";
    case "BH":
      return y < 1973 ? "britishColony" : "independent";
    case "BJ":
      return y < 1952 ? "mxTerritory" : "mxState";
    case "BS":
    case "QR":
      return y < 1974 ? "mxTerritory" : "mxState";
    case "AG":
    case "CP":
    case "CS":
    case "CH":
    case "CF":
    case "CL":
    case "DG":
    case "GT":
    case "GR":
    case "HG":
    case "JA":
    case "MC":
    case "ML":
    case "NA":
    case "NX":
    case "OA":
    case "PU":
    case "QT":
    case "SP":
    case "SI":
    case "SO":
    case "TB":
    case "TM":
    case "TL":
    case "VZ":
    case "YU":
    case "ZA":
    case "CX":
    case "MX":
      return "mxState";
    case "BZ":
      return y < 1981 ? "britishColony" : "independent";
    case "AN":
      return y < 1981 ? "britishColony" : "independent";
    case "BB":
      return y < 1966 ? "britishColony" : "independent";
    case "DM":
      return y < 1978 ? "britishColony" : "independent";
    case "GD":
      return y < 1974 ? "britishColony" : "independent";
    case "KN":
      return y < 1983 ? "britishColony" : "independent";
    case "LC":
      return y < 1979 ? "britishColony" : "independent";
    case "VC":
      return y < 1979 ? "britishColony" : "independent";
    case "TT":
      return y < 1962 ? "britishColony" : "independent";
    case "GM":
    case "SV":
    case "HN":
    case "NG":
    case "CR":
    case "PN":
      return "independent";
    case "IE":
      return "independent";
    case "IS":
      return y < 1944 ? "danish" : "independent";
    case "EN":
    case "SL":
    case "WL":
    case "NI":
      return "ukCountry";
    case "CW":
      return "englishCounty";
  }
  return null;
}
