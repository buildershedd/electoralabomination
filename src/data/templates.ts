// Party templates: another country's slate of parties on the same three axes as the American ones
// (economy: left −3 … right +3; foreign policy: global −3 … national +3; culture: progressive −3 …
// traditional +3), so a German or Japanese party sits where it would among the American parties.
// Positions follow expert placements of each party (the Chapel Hill Expert Survey's economic
// left–right, its GAL–TAN culture scale, and positions on the EU, alliances and nationalism for
// foreign policy), mapped onto the −3…+3 scale. "imp" is how much each axis matters to the party's
// voters. Weimar Germany is placed for the 1928–1932 Reichstag. Spain is the Cortes elected on
// 29 November 2026. Italy is the Chamber elected on 6 April 1924, the last multi-party vote before
// the dictatorship.
//
// Each party starts from what it really won (data/abroad.ts), place by place at home. On another
// country's map it keeps the pull that gives it that result at home, and each place's own politics
// move it from there.
import type { Candidate, PartyDef, PrFormula, System, Ticket, Vec3 } from "../engine/types.ts";
import { leaderProfile } from "./candidates.ts";

export interface PartyTemplate {
  id: string;
  /** the country, in English (shown through the catalog key tpl.<id>) */
  parties: PartyDef[];
  /** its two poles, left and right: they take over the Democrats' and Republicans' places where the app
   *  needs a left-right line. (How strong each party is comes from the real result, data/abroad.ts.) */
  heirs: { D: string; R: string };
  /** the country (ISO 3166 alpha-3) */
  iso?: string;
  /** the voting system its election was held under, and the size of its chamber */
  sys?: {
    system: System;
    threshold: number;
    prFormula?: PrFormula;
    seats: number;
    /** how the ballot is marked, where it isn't one vote */
    ballot?: "tworound" | "rank";
    /** how many of the seats are constituencies', where there are lists too */
    direct?: number;
    /** lists share out the whole country's vote, not each place's */
    countrywide?: boolean;
  };
}

const P = (id: string, name: string, short: string, color: string, pos: Vec3, imp: Vec3 = [2.5, 2.5, 2.5], extra: Partial<PartyDef> = {}): PartyDef => ({ id, name, short, color, pos, imp, custom: true, ...extra });

/** everyone else on the ballot, in one line */
const others = (k: string): PartyDef => P(`${k}-oth`, "Others", "Oth", "#8a8f98", [0, 0, 0], [1.5, 1.5, 1.5], { colorDark: "#a4a9b2", plural: "others", lump: true });

export const TEMPLATES: PartyTemplate[] = [
  { id: "us", parties: [], heirs: { D: "D", R: "R" } },
  // no parties at all: the American ones stay in the list, off the ballot, for you to add your own
  { id: "blank", parties: [], heirs: { D: "", R: "" } },
  {
    id: "de",
    heirs: { D: "de-spd", R: "de-cdu" },
    iso: "DEU",
    sys: { system: "mmp", seats: 630, direct: 299, threshold: 5, prFormula: "sainte-lague", countrywide: true },
    parties: [
      P("de-cdu", "CDU/CSU", "Union", "#2b2b2b", [1.25, -0.5, 1], [2.5, 2, 2.5], { colorDark: "#a7a7a7", plural: "the Union" }),
      P("de-spd", "Social Democratic Party", "SPD", "#e3000f", [-1.25, -1.25, -0.75], [3, 2, 2], { plural: "the Social Democrats" }),
      P("de-afd", "Alternative for Germany", "AfD", "#009ee0", [1, 2.75, 2.5], [2, 3, 3]),
      P("de-gru", "Alliance 90/The Greens", "Grüne", "#46962b", [-1, -2, -2.5], [2, 2.5, 3], { plural: "the Greens" }),
      P("de-lin", "The Left", "Linke", "#be3075", [-2.75, -0.75, -2], [3, 2, 2.5]),
      P("de-bsw", "Sahra Wagenknecht Alliance", "BSW", "#792351", [-1.75, 1.75, 1.25], [3, 3, 2]),
      P("de-fdp", "Free Democratic Party", "FDP", "#d8b400", [2.25, -1.25, -0.75], [3, 2, 2], { colorDark: "#ffd500", plural: "the Free Democrats" }),
      P("de-fw", "Free Voters", "FW", "#f29200", [0.75, 0.5, 0.75], [2, 2, 2]),
      others("de"),
    ],
  },
  {
    id: "uk",
    heirs: { D: "uk-lab", R: "uk-con" },
    iso: "GBR",
    sys: { system: "fptp", seats: 650, threshold: 0 },
    parties: [
      P("uk-lab", "Labour", "Lab", "#e4003b", [-1, -0.75, -1], [3, 2, 2], { plural: "Labour" }),
      P("uk-con", "Conservative", "Con", "#0087dc", [1.5, 1.25, 1.25], [3, 2.5, 2], { plural: "the Conservatives" }),
      P("uk-ref", "Reform UK", "Reform", "#12b6cf", [1.75, 2.75, 2.25], [2, 3, 3]),
      P("uk-ld", "Liberal Democrats", "LD", "#e99a00", [-0.25, -2.25, -1.75], [2, 3, 2.5], { colorDark: "#faa61a", plural: "the Liberal Democrats" }),
      P("uk-grn", "Green Party", "Green", "#02a95b", [-2.5, -2, -2.5], [2.5, 2, 3], { plural: "the Greens" }),
      P("uk-snp", "Scottish National Party", "SNP", "#c9b800", [-1.25, -1.5, -1.5], [2, 3, 2], { colorDark: "#fdf38e" }),
      P("uk-pc", "Plaid Cymru", "PC", "#005b54", [-1.75, -1.5, -1.5], [2, 3, 2], { colorDark: "#3fa797" }),
      P("uk-sf", "Sinn Féin", "SF", "#326760", [-1.75, -1.25, -0.75], [2.5, 3, 2], { colorDark: "#5fa89c" }),
      P("uk-all", "Alliance", "Alliance", "#b8960c", [-0.25, -2, -1.75], [2, 2.5, 2.5], { colorDark: "#f6cb2f" }),
      P("uk-uup", "Ulster Unionist Party", "UUP", "#48639c", [1, 0.75, 1.25], [2, 3, 2], { colorDark: "#7d97d1" }),
      P("uk-sdlp", "Social Democratic and Labour Party", "SDLP", "#2a8c62", [-1, -1.75, -0.5], [2.5, 2.5, 2], { colorDark: "#4fc495" }),
      P("uk-dup", "Democratic Unionist Party", "DUP", "#d46a4c", [0.25, 1.75, 2.75], [2, 3, 3]),
      others("uk"),
    ],
  },
  {
    id: "kr",
    heirs: { D: "kr-dpk", R: "kr-ppp" },
    iso: "KOR",
    sys: { system: "parallel", seats: 300, direct: 254, threshold: 3, prFormula: "hare", countrywide: true },
    parties: [
      P("kr-dpk", "Democratic Party of Korea", "DPK", "#152484", [-0.75, -0.5, -0.5], [2.5, 2.5, 2], { colorDark: "#4c63d6", plural: "the Democrats" }),
      P("kr-ppp", "People Power Party", "PPP", "#e61e2b", [1.25, 1, 1.75], [2.5, 2.5, 2.5]),
      P("kr-rkp", "Rebuilding Korea Party", "RKP", "#0073cf", [-1.5, -0.75, -1], [2.5, 2, 2]),
      P("kr-ref", "Reform Party", "Reform", "#ff7210", [1.75, 0.75, 1], [3, 2, 2.5]),
      P("kr-prog", "Progressive Party", "Prog", "#d6001c", [-2.75, 0.5, -1.25], [3, 3, 2]),
      P("kr-jus", "Justice Party", "Justice", "#e5c100", [-2.25, -1.25, -2.5], [3, 2, 3], { colorDark: "#ffcc00" }),
      others("kr"),
    ],
  },
  {
    id: "jp",
    heirs: { D: "jp-cdp", R: "jp-ldp" },
    iso: "JPN",
    sys: { system: "parallel", seats: 465, direct: 289, threshold: 2, prFormula: "dhondt", countrywide: true },
    parties: [
      P("jp-ldp", "Liberal Democratic Party", "LDP", "#3ca324", [1, 1, 1.5], [2.5, 2.5, 2.5], { plural: "the Liberal Democrats" }),
      P("jp-cdp", "Constitutional Democratic Party", "CDP", "#184589", [-1, -1, -1.25], [2.5, 2.5, 2.5], { colorDark: "#4a7fd0" }),
      P("jp-ishin", "Japan Innovation Party", "Ishin", "#97a800", [2, 0.75, 0.5], [3, 2, 2]),
      P("jp-dpfp", "Democratic Party for the People", "DPFP", "#f0a800", [0.5, 0.5, 0.25], [3, 2, 2]),
      P("jp-kom", "Komeito", "Komeito", "#f55881", [-0.25, -0.75, 1], [2, 2, 2.5]),
      P("jp-jcp", "Japanese Communist Party", "JCP", "#db001c", [-2.75, -0.5, -1.75], [3, 2.5, 2]),
      P("jp-reiwa", "Reiwa Shinsengumi", "Reiwa", "#9b2c8f", [-2.5, 0.75, -0.75], [3, 2, 2]),
      P("jp-sansei", "Sanseitō", "Sanseitō", "#ff6f00", [0.5, 2.75, 2.75], [2, 3, 3]),
      others("jp"),
    ],
  },
  {
    id: "ru",
    heirs: { D: "ru-kprf", R: "ru-ur" },
    iso: "RUS",
    sys: { system: "parallel", seats: 450, direct: 225, threshold: 5, prFormula: "hare", countrywide: true },
    parties: [
      P("ru-ur", "United Russia", "UR", "#2862b3", [0.25, 2.5, 2.5], [2, 3, 2.5], { colorDark: "#5a8de0" }),
      P("ru-kprf", "Communist Party", "CPRF", "#cc0000", [-2.75, 2.5, 2], [3, 2.5, 2], { plural: "the Communists" }),
      P("ru-ldpr", "Liberal Democratic Party of Russia", "LDPR", "#d4a500", [0.5, 3, 2.5], [2, 3, 2.5], { colorDark: "#ffc400" }),
      P("ru-sr", "A Just Russia – For Truth", "SRZP", "#ff8c00", [-1.75, 2.25, 1.75], [3, 2.5, 2]),
      P("ru-np", "New People", "NP", "#00a5a5", [1.5, 0.5, -0.25], [3, 2, 2]),
      P("ru-yab", "Yabloko", "Yabloko", "#009900", [0.25, -2.25, -1.75], [2, 3, 2.5]),
      others("ru"),
    ],
  },
  {
    id: "il",
    heirs: { D: "il-ya", R: "il-likud" },
    iso: "ISR",
    sys: { system: "pr", seats: 120, threshold: 3.25, prFormula: "dhondt", countrywide: true },
    parties: [
      P("il-likud", "Likud", "Likud", "#1e5aa0", [1.25, 2.5, 1.5], [2.5, 3, 2.5], { colorDark: "#4f86cf" }),
      P("il-ya", "Yesh Atid", "Yesh Atid", "#1ca9e5", [0.5, 0.25, -1.75], [2.5, 2.5, 3]),
      P("il-nu", "National Unity", "NU", "#5b6fc4", [0.5, 1.25, -0.5], [2, 3, 2]),
      P("il-shas", "Shas", "Shas", "#3b3b3b", [-1, 1.75, 3], [2.5, 2, 3], { colorDark: "#b5b5b5" }),
      P("il-utj", "United Torah Judaism", "UTJ", "#4a3f8a", [-0.5, 1.25, 3], [2, 2, 3], { colorDark: "#8e84d1" }),
      P("il-rz", "Religious Zionism / Otzma Yehudit", "RZ", "#8b5a2b", [1, 3, 2.75], [2, 3, 3], { colorDark: "#c08a55" }),
      P("il-yb", "Yisrael Beiteinu", "YB", "#2a9db1", [1.25, 2.5, -1.75], [2.5, 3, 2.5]),
      P("il-dem", "The Democrats", "Dems", "#e31b23", [-1.75, -1.75, -2.25], [2.5, 3, 2.5]),
      P("il-raam", "United Arab List (Ra'am)", "Ra'am", "#0f7b3f", [-0.5, -1.5, 2.25], [2, 3, 2.5]),
      P("il-hadash", "Hadash–Ta'al", "Hadash", "#a3125a", [-2.5, -2.5, -0.75], [2.5, 3, 2]),
      others("il"),
    ],
  },
  {
    id: "ca",
    heirs: { D: "ca-lpc", R: "ca-cpc" },
    iso: "CAN",
    sys: { system: "fptp", seats: 343, threshold: 0 },
    parties: [
      P("ca-lpc", "Liberal Party", "Liberal", "#d71920", [-0.25, -1.25, -1], [3, 2, 2], { plural: "the Liberals" }),
      P("ca-cpc", "Conservative Party", "Con", "#1a4782", [1.5, 1, 1.25], [3, 2.5, 2], { colorDark: "#5b8ed6", plural: "the Conservatives" }),
      P("ca-bq", "Bloc Québécois", "Bloc", "#33b2cc", [-0.75, 1, -0.5], [2, 3, 2], { plural: "the Bloc" }),
      P("ca-ndp", "New Democratic Party", "NDP", "#f37021", [-1.75, -1.25, -2], [3, 2, 2.5], { plural: "the New Democrats" }),
      P("ca-gpc", "Green Party", "Green", "#3d9b35", [-1, -2, -2.5], [2, 2, 3], { plural: "the Greens" }),
      P("ca-ppc", "People's Party", "PPC", "#4e2a84", [2.25, 2.75, 2.5], [2, 3, 3], { colorDark: "#9a7bd0" }),
      others("ca"),
    ],
  },
  {
    id: "fr",
    heirs: { D: "fr-nfp", R: "fr-rn" },
    iso: "FRA",
    // the Assembly's single districts, won in two rounds: 558 of the 577 (the French abroad and the collectivities
    // aren't places on the map)
    sys: { system: "fptp", seats: 558, threshold: 0, ballot: "tworound" },
    parties: [
      P("fr-nfp", "New Popular Front", "NFP", "#c4185c", [-2.25, -1, -1.75], [3, 2, 2.5], { colorDark: "#e8558f", plural: "the New Popular Front" }),
      P("fr-ens", "Ensemble", "ENS", "#e8a300", [0.75, -2, -1], [2.5, 3, 2], { colorDark: "#ffc53d" }),
      P("fr-rn", "National Rally", "RN", "#14336b", [-0.25, 2.5, 2.5], [2, 3, 3], { colorDark: "#6f8fd0", plural: "the National Rally" }),
      P("fr-lr", "The Republicans and the right", "LR", "#1f7ae0", [1.75, 0.25, 1.5], [3, 2, 2], { plural: "the Republicans" }),
      P("fr-rec", "Reconquête", "REC", "#4a3020", [1.5, 2.9, 3], [2, 3, 3], { colorDark: "#b8957a" }),
      others("fr"),
    ],
  },
  {
    id: "au",
    heirs: { D: "au-alp", R: "au-coa" },
    iso: "AUS",
    // the House's 150 divisions, on ranked ballots counted until one candidate has most
    sys: { system: "fptp", seats: 150, threshold: 0, ballot: "rank" },
    parties: [
      P("au-alp", "Labor", "ALP", "#e13940", [-1, -0.75, -0.75], [3, 2, 2], { plural: "Labor" }),
      P("au-coa", "Liberal–National Coalition", "L/NP", "#1c4f9c", [1.5, 0.75, 1], [3, 2.5, 2], { colorDark: "#5b8ad6", plural: "the Coalition" }),
      P("au-grn", "Greens", "GRN", "#10a14b", [-1.75, -2, -2.75], [2, 2.5, 3], { plural: "the Greens" }),
      P("au-on", "One Nation", "ON", "#f36c21", [0, 2.75, 2.75], [2, 3, 3]),
      others("au"),
    ],
  },
  {
    id: "weimar",
    heirs: { D: "wm-spd", R: "wm-dnvp" },
    iso: "DEU",
    sys: { system: "pr", seats: 608, threshold: 0, prFormula: "hare", countrywide: true },
    parties: [
      P("wm-spd", "Social Democratic Party", "SPD", "#e3000f", [-2, -0.75, -1.5], [3, 2, 2], { plural: "the Social Democrats" }),
      P("wm-nsdap", "National Socialist German Workers' Party", "NSDAP", "#8b4513", [0.75, 3, 3], [2, 3, 3]),
      P("wm-kpd", "Communist Party", "KPD", "#8b0000", [-3, -1.5, -2], [3, 2.5, 2], { colorDark: "#d43a3a", plural: "the Communists" }),
      P("wm-z", "Centre Party", "Zentrum", "#3a3a3a", [0, -0.5, 2.25], [2, 2, 3], { colorDark: "#b0b0b0" }),
      P("wm-dnvp", "German National People's Party", "DNVP", "#3f7bc1", [1.75, 2.75, 2.5], [2.5, 3, 2.5], { plural: "the German Nationals" }),
      P("wm-dvp", "German People's Party", "DVP", "#c78f00", [2, 0.75, 0.5], [3, 2, 2]),
      P("wm-ddp", "German Democratic Party", "DDP", "#d9c43c", [0.75, -1.5, -1.25], [2, 2.5, 2.5], { colorDark: "#ecd95a" }),
      P("wm-bvp", "Bavarian People's Party", "BVP", "#6aa0dc", [0.5, 0.75, 2.5], [2, 2, 3]),
      others("wm"),
    ],
  },
  {
    id: "es26",
    heirs: { D: "es-psoe", R: "es-pp" },
    iso: "ESP",
    sys: { system: "pr", seats: 350, threshold: 3, prFormula: "dhondt" },
    parties: [
      P("es-pp", "People's Party", "PP", "#0056a3", [1.2, 0.5, 1.3], [2.5, 2, 2.5], { colorDark: "#4d94e0", plural: "the People's Party" }),
      P("es-psoe", "Spanish Socialist Workers' Party", "PSOE", "#e30613", [-1.2, -1.4, -1], [3, 2, 2], { plural: "the Socialists" }),
      P("es-vox", "Vox", "Vox", "#63be21", [1.5, 2.7, 2.8], [2, 3, 3]),
      P("es-salf", "The Party's Over", "SALF", "#1c1c1c", [1.4, 2.9, 2.9], [2, 3, 3], { colorDark: "#d8d8d8" }),
      P("es-fa", "Broad Front", "FA", "#e1007a", [-2.3, -1.8, -2.2], [3, 2, 2.5], { plural: "the Broad Front" }),
      P("es-erc", "Republican Left of Catalonia", "ERC", "#ffc20e", [-1, 1.8, -1.3], [2, 3, 2], { colorDark: "#ffe08a" }),
      P("es-bildu", "EH Bildu", "Bildu", "#9aab12", [-2.2, 2, -1.4], [2.5, 3, 2], { colorDark: "#d4e04a" }),
      P("es-junts", "Together for Catalonia", "Junts", "#00a3a1", [0.8, 2.2, 0.4], [2, 3, 2]),
      P("es-pnv", "Basque Nationalist Party", "PNV", "#00843d", [0.7, 1.3, 1], [2, 2.5, 2]),
      others("es"),
    ],
  },
  {
    id: "it24",
    heirs: { D: "it-psu", R: "it-ln" },
    iso: "ITA",
    sys: { system: "pr", seats: 535, threshold: 0, prFormula: "dhondt" },
    parties: [
      P("it-ln", "National Fascist Party", "PNF", "#2a2a2a", [0.8, 3, 3], [2, 3, 3], { colorDark: "#d0d0d0", plural: "the Fascists" }),
      P("it-ppi", "Italian People's Party", "PPI", "#1f4e89", [0.2, 0.5, 2.4], [2, 2, 3], { colorDark: "#6f97d4" }),
      P("it-psu", "Unitary Socialist Party", "PSU", "#e24b3a", [-1.8, -1, -1.2], [3, 2, 2], { plural: "the Unitary Socialists" }),
      P("it-psi", "Italian Socialist Party", "PSI", "#c41e3a", [-2.4, -1.2, -1.5], [3, 2, 2], { plural: "the Socialists" }),
      P("it-pcdi", "Communist Party of Italy", "PCdI", "#8b0000", [-3, -1.5, -2], [3, 2.5, 2], { colorDark: "#e05050", plural: "the Communists" }),
      P("it-lib", "Liberals", "Lib", "#c9a227", [1.8, 0.5, 0.6], [3, 2, 2], { colorDark: "#ffe08a", plural: "the Liberals" }),
      P("it-pri", "Italian Republican Party", "PRI", "#0b7a3b", [0.4, -0.5, -1.5], [2, 2, 2.5]),
      P("it-pdsi", "Italian Social Democratic Party", "PDSI", "#d4782a", [-0.3, 0, -0.4], [2, 2, 2]),
      others("it"),
    ],
  },
];

/** Who led each party at the election this template is built from. The string is also the portrait name. */
export const TEMPLATE_LEADERS: Record<string, Record<string, string>> = {
  // 4 July 2024
  uk: {
    "uk-lab": "Keir Starmer",
    "uk-con": "Rishi Sunak",
    "uk-ref": "Nigel Farage",
    "uk-ld": "Ed Davey",
    "uk-grn": "Carla Denyer",
    "uk-snp": "John Swinney",
    "uk-pc": "Rhun ap Iorwerth",
    "uk-dup": "Gavin Robinson",
    "uk-sf": "Mary Lou McDonald",
    "uk-all": "Naomi Long",
    "uk-uup": "Doug Beattie",
    "uk-sdlp": "Colum Eastwood",
  },
  // 23 February 2025
  de: {
    "de-cdu": "Friedrich Merz",
    "de-spd": "Olaf Scholz",
    "de-afd": "Alice Weidel",
    "de-gru": "Robert Habeck",
    "de-lin": "Jan van Aken",
    "de-bsw": "Sahra Wagenknecht",
    "de-fdp": "Christian Lindner",
    "de-fw": "Hubert Aiwanger",
  },
  // 27 October 2024
  jp: {
    "jp-ldp": "Shigeru Ishiba",
    "jp-cdp": "Yoshihiko Noda",
    "jp-ishin": "Nobuyuki Baba",
    "jp-dpfp": "Yuichiro Tamaki",
    "jp-kom": "Keiichi Ishii",
    "jp-jcp": "Tomoko Tamura",
    "jp-reiwa": "Taro Yamamoto",
    "jp-sansei": "Sohei Kamiya",
  },
  // 10 April 2024. Justice was then the Green-Justice Party; Kim Jun-woo is the named leader.
  kr: {
    "kr-dpk": "Lee Jae-myung",
    "kr-ppp": "Han Dong-hoon",
    "kr-rkp": "Cho Kuk",
    "kr-ref": "Lee Jun-seok",
    "kr-prog": "Yoon Hee-suk",
    "kr-jus": "Kim Jun-woo",
  },
  // 1 November 2022. The Democrats are the later merger, so the face is Yair Golan, not 2022 Labor.
  il: {
    "il-likud": "Benjamin Netanyahu",
    "il-ya": "Yair Lapid",
    "il-nu": "Benny Gantz",
    "il-shas": "Aryeh Deri",
    "il-utj": "Yitzhak Goldknopf",
    "il-rz": "Bezalel Smotrich",
    "il-yb": "Avigdor Lieberman",
    "il-dem": "Yair Golan",
    "il-raam": "Mansour Abbas",
    "il-hadash": "Ayman Odeh",
  },
  // 19 September 2021
  ru: {
    "ru-ur": "Dmitry Medvedev",
    "ru-kprf": "Gennady Zyuganov",
    "ru-ldpr": "Vladimir Zhirinovsky",
    "ru-sr": "Sergey Mironov",
    "ru-np": "Alexey Nechayev",
    "ru-yab": "Nikolai Rybakov",
  },
  // 29 November 2026
  es26: {
    "es-pp": "Alberto Núñez Feijóo",
    "es-psoe": "Pedro Sánchez",
    "es-vox": "Santiago Abascal",
    "es-salf": "Alvise Pérez",
    "es-fa": "Ada Colau",
    "es-erc": "Oriol Junqueras",
    "es-bildu": "Arnaldo Otegi",
    "es-junts": "Carles Puigdemont",
    "es-pnv": "Aitor Esteban",
  },
  // 28 April 2025
  ca: {
    "ca-lpc": "Mark Carney",
    "ca-cpc": "Pierre Poilievre",
    "ca-bq": "Yves-François Blanchet",
    "ca-ndp": "Jagmeet Singh",
    "ca-gpc": "Elizabeth May",
    "ca-ppc": "Maxime Bernier",
  },
  // 30 June 2024; the New Popular Front had no one leader, so its largest party's
  fr: {
    "fr-nfp": "Jean-Luc Mélenchon",
    "fr-ens": "Gabriel Attal",
    "fr-rn": "Jordan Bardella",
    "fr-lr": "Laurent Wauquiez",
    "fr-rec": "Éric Zemmour",
  },
  // 3 May 2025
  au: {
    "au-alp": "Anthony Albanese",
    "au-coa": "Peter Dutton",
    "au-grn": "Adam Bandt",
    "au-on": "Pauline Hanson",
  },
  // July 1932. The DDP had become the German State Party; Hermann Dietrich chaired it.
  weimar: {
    "wm-spd": "Otto Wels",
    "wm-nsdap": "Adolf Hitler",
    "wm-kpd": "Ernst Thälmann",
    "wm-z": "Ludwig Kaas",
    "wm-dnvp": "Alfred Hugenberg",
    "wm-dvp": "Eduard Dingeldey",
    "wm-ddp": "Hermann Dietrich",
    "wm-bvp": "Fritz Schäffer",
  },
  // 6 April 1924
  it24: {
    "it-ln": "Benito Mussolini",
    "it-ppi": "Alcide De Gasperi",
    "it-psu": "Giacomo Matteotti",
    "it-psi": "Tito Oro Nobili",
    "it-pcdi": "Antonio Gramsci",
    "it-lib": "Giovanni Giolitti",
    "it-pri": "Eugenio Chiesa",
    "it-pdsi": "Giovanni Antonio Colonna di Cesarò",
  },
};

const named = (name: string): Candidate => ({ name, home: null, div: [0, 0, 0] });

/** Leaders for a foreign slate, or nothing for the American parties and the blank slate. */
export function templateLeaders(id: string): Record<string, Ticket> | undefined {
  const names = TEMPLATE_LEADERS[id];
  if (!names) return undefined;
  return Object.fromEntries(Object.entries(names).map(([party, name]) => [party, { pres: { ...named(name), ...leaderProfile(id, party) }, vp: named("") }]));
}

/** Each slate's parties under their own names, used when the app is in that country's language. */
export const NATIVE: Record<string, { lang: string; names: Record<string, [name: string, short: string]> }> = {
  de: {
    lang: "de",
    names: {
      "de-cdu": ["CDU/CSU", "Union"], "de-spd": ["Sozialdemokratische Partei Deutschlands", "SPD"], "de-afd": ["Alternative für Deutschland", "AfD"],
      "de-gru": ["Bündnis 90/Die Grünen", "Grüne"], "de-lin": ["Die Linke", "Linke"], "de-bsw": ["Bündnis Sahra Wagenknecht", "BSW"],
      "de-fdp": ["Freie Demokratische Partei", "FDP"], "de-fw": ["Freie Wähler", "FW"],
    },
  },
  weimar: {
    lang: "de",
    names: {
      "wm-spd": ["Sozialdemokratische Partei Deutschlands", "SPD"], "wm-nsdap": ["Nationalsozialistische Deutsche Arbeiterpartei", "NSDAP"],
      "wm-kpd": ["Kommunistische Partei Deutschlands", "KPD"], "wm-z": ["Deutsche Zentrumspartei", "Zentrum"], "wm-dnvp": ["Deutschnationale Volkspartei", "DNVP"],
      "wm-dvp": ["Deutsche Volkspartei", "DVP"], "wm-ddp": ["Deutsche Demokratische Partei", "DDP"], "wm-bvp": ["Bayerische Volkspartei", "BVP"],
    },
  },
  kr: {
    lang: "ko",
    names: { "kr-dpk": ["더불어민주당", "민주"], "kr-ppp": ["국민의힘", "국힘"], "kr-rkp": ["조국혁신당", "혁신"], "kr-ref": ["개혁신당", "개혁"], "kr-prog": ["진보당", "진보"], "kr-jus": ["정의당", "정의"] },
  },
  jp: {
    lang: "ja",
    names: {
      "jp-ldp": ["自由民主党", "自民"], "jp-cdp": ["立憲民主党", "立憲"], "jp-ishin": ["日本維新の会", "維新"], "jp-dpfp": ["国民民主党", "国民"],
      "jp-kom": ["公明党", "公明"], "jp-jcp": ["日本共産党", "共産"], "jp-reiwa": ["れいわ新選組", "れいわ"], "jp-sansei": ["参政党", "参政"],
    },
  },
  ru: {
    lang: "ru",
    names: { "ru-ur": ["Единая Россия", "ЕР"], "ru-kprf": ["КПРФ", "КПРФ"], "ru-ldpr": ["ЛДПР", "ЛДПР"], "ru-sr": ["Справедливая Россия — За правду", "СРЗП"], "ru-np": ["Новые люди", "НЛ"], "ru-yab": ["Яблоко", "Яблоко"] },
  },
  il: {
    lang: "he",
    names: {
      "il-likud": ["הליכוד", "ליכוד"], "il-ya": ["יש עתיד", "יש עתיד"], "il-nu": ["המחנה הממלכתי", "המחנה"], "il-shas": ["ש״ס", "ש״ס"],
      "il-utj": ["יהדות התורה", "יהדות התורה"], "il-rz": ["הציונות הדתית / עוצמה יהודית", "הציונות הדתית"], "il-yb": ["ישראל ביתנו", "ישראל ביתנו"],
      "il-dem": ["הדמוקרטים", "הדמוקרטים"], "il-raam": ["רע״ם", "רע״ם"], "il-hadash": ["חד״ש–תע״ל", "חד״ש"],
    },
  },
  es26: {
    lang: "es",
    names: {
      "es-pp": ["Partido Popular", "PP"], "es-psoe": ["Partido Socialista Obrero Español", "PSOE"], "es-vox": ["Vox", "Vox"],
      "es-salf": ["Se Acabó La Fiesta", "SALF"],
      "es-fa": ["Frente Amplio", "FA"], "es-erc": ["Esquerra Republicana de Catalunya", "ERC"], "es-bildu": ["EH Bildu", "Bildu"],
      "es-junts": ["Junts per Catalunya", "Junts"], "es-pnv": ["Partido Nacionalista Vasco", "PNV"],
    },
  },
  ca: {
    lang: "fr",
    names: {
      "ca-lpc": ["Parti libéral", "PLC"], "ca-cpc": ["Parti conservateur", "PCC"], "ca-bq": ["Bloc Québécois", "Bloc"],
      "ca-ndp": ["Nouveau Parti démocratique", "NPD"], "ca-gpc": ["Parti Vert", "Vert"], "ca-ppc": ["Parti populaire", "PPC"],
    },
  },
  fr: {
    lang: "fr",
    names: {
      "fr-nfp": ["Nouveau Front populaire", "NFP"], "fr-ens": ["Ensemble", "ENS"], "fr-rn": ["Rassemblement national", "RN"],
      "fr-lr": ["Les Républicains et la droite", "LR"], "fr-rec": ["Reconquête", "REC"],
    },
  },
  it24: {
    lang: "it",
    names: {
      "it-ln": ["Partito Nazionale Fascista", "PNF"], "it-ppi": ["Partito Popolare Italiano", "PPI"], "it-psu": ["Partito Socialista Unitario", "PSU"],
      "it-psi": ["Partito Socialista Italiano", "PSI"], "it-pcdi": ["Partito Comunista d'Italia", "PCdI"], "it-lib": ["Liberali", "Lib"],
      "it-pri": ["Partito Repubblicano Italiano", "PRI"], "it-pdsi": ["Partito Democratico Sociale Italiano", "PDSI"],
    },
  },
};
