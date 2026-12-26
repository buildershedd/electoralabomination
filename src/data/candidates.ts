// What the past elections' candidates (and other countries' leaders) brought with them: the sliders a
// preset opens with. A preset's votes are its real result, with all of this already in it, so nothing
// moves until a slider does (engine/candidates.ts).
//
// Per election: age, then charisma, aura, wealth, name recognition and reputation, 0–100 (50: an average
// major-party candidate). Reputation follows how many voters saw them favourably (Gallup and the exit
// polls where there were any), wealth what the campaign and its allies spent, name recognition the share
// who could rate them. Charisma and aura have no poll of their own: they are judged from the coverage of
// the time, the same way for every party.
// `div` is how far the candidate stood from the party on the economy, foreign policy and culture (within
// ±0.5), and `idiv` the same by issue (within ±1).
import type { Candidate, Ticket, Traits, Vec3 } from "../engine/types.ts";

type Row = [age: number | null, cha: number, aura: number, wealth: number, name: number, rep: number];
interface Profile {
  at: Record<number, Row>;
  div?: Vec3;
  idiv?: Record<string, number>;
  race?: Candidate["race"];
  sex?: Candidate["sex"];
}
/** a man, white unless it says otherwise */
const m = (at: Record<number, Row>, div?: Vec3, idiv?: Record<string, number>, race: Candidate["race"] = "white"): Profile => ({ at, div, idiv, race, sex: "men" });
const w = (at: Record<number, Row>, div?: Vec3, idiv?: Record<string, number>, race: Candidate["race"] = "white"): Profile => ({ at, div, idiv, race, sex: "women" });

const PROFILES: Record<string, Profile> = {
  // ── American tickets ──
  "Kamala Harris": w({ 2020: [56, 50, 50, 60, 78, 47], 2024: [60, 52, 58, 95, 93, 46] }, [0.1, 0, 0.15], { immigration: 0.4, crime: 0.3, guns: 0.1, healthcare: 0.2 }, "black"),
  "Tim Walz": m({ 2024: [60, 55, 52, 50, 62, 47] }, [-0.1, 0, -0.05], { healthcare: -0.2, guns: 0.1 }),
  "Donald Trump": m({ 2016: [70, 64, 82, 62, 98, 36], 2020: [74, 62, 85, 78, 100, 45], 2024: [78, 64, 86, 82, 100, 46] }, [-0.25, 0.4, -0.05], { economy: -0.3, healthcare: -0.2, immigration: 0.5, foreign: 0.5, morality: -0.3, crime: 0.3, environment: 0.2 }),
  "JD Vance": m({ 2024: [40, 48, 52, 55, 65, 44] }, [-0.2, 0.3, 0.2], { economy: -0.3, foreign: 0.5, morality: 0.3, immigration: 0.4 }),
  "Joe Biden": m({ 2008: [65, 50, 44, 90, 84, 54], 2012: [69, 50, 45, 88, 94, 48], 2020: [77, 46, 45, 92, 95, 52] }, [0.2, -0.1, 0.25], { economy: 0.2, healthcare: 0.3, crime: 0.4, immigration: 0.2 }),
  "Mike Pence": m({ 2016: [57, 42, 45, 50, 55, 48], 2020: [61, 42, 46, 50, 85, 45] }, [0.3, -0.3, 0.4], { economy: 0.3, taxes: 0.2, foreign: -0.4, morality: 0.6 }),
  "Hillary Clinton": w({ 2016: [69, 38, 40, 90, 99, 40] }, [0.15, -0.35, 0.1], { economy: 0.1, healthcare: 0.3, foreign: -0.5, crime: 0.2 }),
  "Tim Kaine": m({ 2016: [58, 42, 38, 50, 45, 50] }, [0.1, 0, 0.2], { morality: 0.3, foreign: -0.1 }),
  "Barack Obama": m({ 2008: [47, 90, 86, 96, 96, 60], 2012: [51, 82, 78, 90, 100, 52] }, [0.1, 0, 0.1], { economy: 0.1, healthcare: 0.1, crime: 0.1, foreign: -0.2 }, "black"),
  "John McCain": m({ 2008: [72, 48, 62, 66, 98, 53] }, [-0.1, -0.35, -0.2], { immigration: -0.6, environment: -0.4, foreign: -0.4, taxes: 0.1, crime: -0.1 }),
  "Sarah Palin": w({ 2008: [44, 68, 70, 58, 94, 44] }, [0, 0.1, 0.25], { morality: 0.3, guns: 0.4, environment: 0.4 }),
  "Mitt Romney": m({ 2012: [65, 42, 46, 92, 98, 48] }, [0.2, -0.2, -0.1], { healthcare: 0, economy: 0.3, taxes: 0.3, immigration: 0.2, foreign: -0.2 }),
  "Paul Ryan": m({ 2012: [42, 54, 48, 70, 84, 47] }, [0.45, -0.2, 0.15], { economy: 0.5, healthcare: 0.6, taxes: 0.5, morality: 0.3 }),
  "George W. Bush": m({ 2000: [54, 62, 50, 78, 97, 55] }, [-0.1, -0.15, 0.05], { healthcare: -0.3, immigration: -0.5, taxes: 0.4, morality: 0.1 }),
  "Dick Cheney": m({ 2000: [59, 32, 48, 60, 80, 54] }, [0.3, -0.1, -0.05], { economy: 0.3, environment: 0.4, morality: -0.2 }),
  "Joe Lieberman": m({ 2000: [58, 44, 42, 58, 76, 57] }, [0.3, -0.3, 0.35], { morality: 0.3, foreign: -0.4, crime: 0.2, healthcare: 0.1 }),
  "Bill Clinton": m({ 1992: [46, 85, 62, 60, 92, 50] }, [0.3, 0, 0.35], { economy: 0.2, healthcare: -0.2, crime: 0.5, morality: 0.2, civilRights: 0.1 }),
  "Al Gore": m({ 1992: [44, 42, 45, 50, 70, 55], 2000: [52, 40, 42, 68, 97, 51] }, [0.2, -0.1, 0.2], { environment: -0.6, foreign: -0.2 }),
  "George H. W. Bush": m({ 1992: [68, 38, 36, 62, 99, 45] }, [-0.25, -0.3, -0.2], { taxes: -0.5, civilRights: -0.2, foreign: -0.5, environment: -0.3 }),
  "Dan Quayle": m({ 1992: [45, 32, 40, 50, 92, 32] }, [0.2, 0, 0.3], { morality: 0.5, economy: 0.2 }),
  "Ross Perot": m({ 1992: [62, 58, 62, 80, 92, 46] }),
  "James Stockdale": m({ 1992: [68, 25, 30, 20, 60, 45] }),
  "Hubert Humphrey": m({ 1968: [57, 46, 36, 36, 95, 47] }, [-0.1, -0.1, -0.1], { civilRights: -0.3, foreign: -0.2 }),
  "Edmund Muskie": m({ 1968: [54, 52, 45, 40, 60, 60] }, [0.1, 0, 0], { environment: -0.4 }),
  "Richard Nixon": m({ 1952: [39, 48, 52, 45, 60, 48], 1960: [47, 42, 52, 68, 97, 60], 1968: [55, 44, 50, 80, 98, 55] }, [-0.15, -0.2, -0.05], { crime: 0.4, foreign: -0.3, economy: -0.1 }),
  "Spiro Agnew": m({ 1968: [49, 42, 50, 40, 35, 42] }, [0, 0, 0.2], { crime: 0.5 }),
  "George Wallace": m({ 1968: [49, 68, 78, 42, 90, 30] }),
  "Curtis LeMay": m({ 1968: [61, 30, 45, 20, 60, 35] }, [0.2, 0.2, 0]),
  "John F. Kennedy": m({ 1960: [43, 88, 74, 72, 93, 62] }, [0.1, 0.05, 0], { foreign: -0.1, taxes: 0.1 }),
  "Lyndon B. Johnson": m({ 1960: [52, 52, 48, 55, 80, 55] }, [0.15, 0, 0.2], { civilRights: 0.2, economy: 0.1 }),
  "Henry Cabot Lodge Jr.": m({ 1960: [58, 52, 42, 50, 80, 60] }, [-0.3, -0.4, -0.3], { civilRights: -0.5, foreign: -0.5 }),
  "Adlai Stevenson": m({ 1952: [52, 53, 52, 50, 82, 55] }, [0.15, -0.1, 0], { economy: 0.1, civilRights: 0.1, foreign: -0.2 }),
  "John Sparkman": m({ 1952: [52, 42, 44, 40, 35, 50] }, [-0.1, 0, 0.4], { civilRights: 0.8 }),
  "Dwight D. Eisenhower": m({ 1952: [62, 74, 70, 72, 99, 78] }, [-0.35, -0.4, -0.1], { economy: -0.3, foreign: -0.7 }),
  "Franklin D. Roosevelt": m({ 1932: [50, 88, 80, 56, 92, 64], 1940: [58, 88, 78, 50, 100, 62] }, [-0.1, -0.1, -0.05], { economy: -0.2, foreign: -0.3 }),
  "Henry A. Wallace": m({ 1940: [52, 45, 48, 45, 60, 46] }, [-0.4, -0.3, -0.3], { economy: -0.4, civilRights: -0.5, foreign: -0.4 }),
  "Wendell Willkie": m({ 1940: [48, 64, 56, 72, 85, 54] }, [-0.3, -0.4, -0.1], { economy: -0.2, foreign: -0.7, civilRights: -0.3 }),
  "Charles L. McNary": m({ 1940: [66, 45, 42, 40, 35, 55] }, [-0.3, 0.3, 0], { foreign: 0.4 }),
  "John Nance Garner": m({ 1932: [63, 48, 48, 50, 55, 54] }, [0.4, 0.1, 0.3], { economy: 0.4, taxes: 0.3 }),
  "Herbert Hoover": m({ 1932: [58, 22, 25, 58, 100, 24] }, [0.05, 0.1, 0.1], { economy: 0.1, taxes: -0.2, morality: 0.2 }),
  "Charles Curtis": m({ 1932: [72, 38, 38, 45, 55, 42] }, [0, 0.1, 0.1], undefined, "otherRace"),

  // ── American third parties ──
  "Chase Oliver": m({ 2024: [39, 48, 42, 5, 12, 50] }, [0, 0, -0.3], { morality: -0.6 }),
  "Mike ter Maat": m({ 2024: [63, 42, 42, 5, 5, 50] }),
  "Jill Stein": w({ 2012: [62, 44, 48, 5, 14, 48], 2016: [66, 44, 50, 9, 35, 42], 2024: [74, 44, 52, 7, 45, 38] }),
  "Butch Ware": m({ 2024: [50, 48, 50, 4, 5, 48] }, undefined, undefined, "black"),
  "Claudia De la Cruz": w({ 2024: [42, 48, 52, 4, 6, 50] }, undefined, undefined, "hispanic"),
  "Karina Garcia": w({ 2024: [39, 46, 50, 4, 4, 50] }, undefined, undefined, "hispanic"),
  "Randall Terry": m({ 2024: [65, 42, 52, 5, 8, 35] }, [0, 0, 0.4], { morality: 0.8 }),
  "Stephen Broden": m({ 2024: [72, 45, 48, 4, 4, 48] }, undefined, undefined, "black"),
  "Jo Jorgensen": w({ 2020: [63, 46, 44, 8, 18, 52] }),
  "Spike Cohen": m({ 2020: [38, 52, 48, 5, 7, 50] }),
  "Howie Hawkins": m({ 2020: [67, 38, 44, 4, 12, 50] }, [-0.3, 0, 0], { economy: -0.5 }),
  "Angela Walker": w({ 2020: [46, 44, 48, 4, 4, 50] }, undefined, undefined, "black"),
  "Ralph Nader": m({ 2000: [66, 48, 64, 12, 82, 44], 2008: [74, 42, 56, 7, 88, 32] }),
  "Winona LaDuke": w({ 2000: [41, 52, 58, 6, 14, 52] }, undefined, { environment: -0.4 }, "otherRace"),
  "Pat Buchanan": m({ 2000: [62, 56, 66, 22, 90, 27] }, undefined, { immigration: 0.4, morality: 0.3 }),
  "Ezola Foster": w({ 2000: [62, 46, 50, 10, 6, 46] }, undefined, undefined, "black"),
  "Harry Browne": m({ 2000: [67, 46, 46, 6, 12, 50] }),
  "Art Olivier": m({ 2000: [43, 42, 44, 4, 3, 50] }),
  "Howard Phillips": m({ 2000: [59, 40, 50, 3, 6, 48] }),
  "Curtis Frazier": m({ 2000: [null, 40, 46, 2, 1, 50] }),
  "Matt Gonzalez": m({ 2008: [43, 52, 50, 5, 8, 50] }, undefined, undefined, "hispanic"),
  "Bob Barr": m({ 2008: [59, 40, 50, 6, 38, 38] }, [0.1, 0.2, 0.5], { crime: 0.3, morality: 0.5 }),
  "Wayne Allyn Root": m({ 2008: [47, 56, 52, 5, 6, 46] }),
  "Chuck Baldwin": m({ 2008: [56, 48, 50, 3, 6, 50] }),
  "Cynthia McKinney": w({ 2008: [53, 52, 62, 4, 32, 32] }, undefined, { civilRights: -0.3, foreign: -0.2 }, "black"),
  "Rosa Clemente": w({ 2008: [36, 54, 54, 3, 4, 50] }, undefined, undefined, "black"),
  "Jim Gray": m({ 2012: [67, 46, 44, 6, 6, 54] }),
  "Cheri Honkala": w({ 2012: [49, 50, 54, 4, 5, 50] }),
  "Virgil Goode": m({ 2012: [66, 40, 46, 3, 12, 44] }, undefined, { immigration: 0.4 }),
  "Jim Clymer": m({ 2012: [null, 40, 46, 2, 2, 50] }),
  "Gary Johnson": m({ 2012: [59, 47, 45, 8, 24, 50], 2016: [63, 48, 46, 14, 58, 42] }, [-0.2, 0, -0.1], { economy: -0.2 }),
  "Bill Weld": m({ 2016: [71, 46, 40, 14, 25, 54] }, [-0.4, -0.3, -0.2], { guns: -0.5, foreign: -0.4 }),
  "Ajamu Baraka": m({ 2016: [60, 44, 50, 4, 5, 45] }, [-0.3, 0, 0], undefined, "black"),
  "Evan McMullin": m({ 2016: [40, 50, 50, 6, 16, 56] }),
  "Mindy Finn": w({ 2016: [35, 46, 46, 5, 5, 52] }),
  "Darrell Castle": m({ 2008: [60, 40, 46, 2, 2, 50], 2016: [68, 40, 48, 3, 5, 50] }),
  "Scott Bradley": m({ 2016: [65, 40, 48, 3, 3, 50] }),
  "Andre Marrou": m({ 1992: [53, 42, 45, 7, 8, 50] }),
  "Nancy Lord": w({ 1992: [40, 45, 45, 5, 4, 50] }),
  "Henning Blomen": m({ 1968: [58, 35, 45, 2, 3, 50] }),
  "George Taylor": m({ 1968: [null, 35, 45, 2, 2, 50] }),
  "Harry F. Byrd": m({ 1960: [73, 42, 60, 12, 55, 45] }),
  "Strom Thurmond": m({ 1960: [57, 48, 62, 10, 50, 40] }),
  "Eric Hass": m({ 1952: [47, 38, 46, 2, 4, 50], 1960: [55, 38, 46, 2, 5, 50] }),
  "Georgia Cozzini": w({ 1960: [45, 40, 46, 2, 2, 50] }),
  "Rutherford Decker": m({ 1960: [56, 38, 46, 2, 3, 50] }),
  "E. Harold Munn": m({ 1960: [57, 36, 46, 2, 2, 50] }),
  "Vincent Hallinan": m({ 1952: [55, 46, 52, 4, 10, 32] }),
  "Charlotta Bass": w({ 1952: [78, 48, 54, 3, 8, 44] }, undefined, undefined, "black"),
  "Stuart Hamblen": m({ 1952: [44, 60, 50, 3, 22, 52] }),
  "Enoch Holtwick": m({ 1952: [71, 36, 46, 2, 2, 50] }),
  "Stephen Emery": m({ 1952: [44, 38, 46, 2, 2, 50] }),
  "Norman Thomas": m({ 1932: [47, 62, 60, 8, 42, 55], 1940: [55, 60, 54, 5, 48, 52] }),
  "Maynard Krueger": m({ 1940: [34, 42, 46, 3, 3, 50] }),
  "Roger Babson": m({ 1940: [65, 45, 46, 8, 38, 55] }),
  "Edgar Moorman": m({ 1940: [null, 38, 45, 3, 2, 50] }),
  "Earl Browder": m({ 1940: [49, 45, 58, 6, 32, 22] }),
  "James W. Ford": m({ 1932: [38, 46, 54, 4, 10, 35], 1940: [46, 46, 54, 4, 12, 32] }, undefined, undefined, "black"),
  "James H. Maurer": m({ 1932: [68, 45, 50, 4, 8, 52] }),
  "William Z. Foster": m({ 1932: [51, 46, 60, 5, 28, 28] }),
  "William D. Upshaw": m({ 1932: [66, 52, 50, 4, 14, 48] }),
  "Frank S. Regan": m({ 1932: [70, 38, 46, 3, 3, 50] }),
};

/** other countries' leaders at the election their slate is built from: [age, …] as above, then the divergence */
type Leader = [...Row, div?: Vec3];
const LEADERS: Record<string, Record<string, Leader>> = {
  uk: {
    "uk-lab": [61, 42, 40, 62, 95, 44, [0.3, 0, 0.2]], "uk-con": [44, 38, 30, 66, 97, 27, [0.1, 0, 0]], "uk-ref": [60, 68, 80, 40, 97, 34], "uk-ld": [58, 56, 48, 36, 62, 48],
    "uk-grn": [38, 50, 54, 14, 25, 48], "uk-snp": [60, 46, 42, 30, 60, 45, [0.1, 0, 0.15]], "uk-pc": [51, 54, 50, 14, 35, 52], "uk-dup": [39, 46, 48, 20, 30, 45],
    "uk-sf": [55, 58, 62, 30, 65, 42], "uk-all": [52, 54, 50, 16, 45, 54], "uk-uup": [58, 50, 44, 14, 35, 50], "uk-sdlp": [41, 52, 46, 14, 40, 50],
  },
  de: {
    "de-cdu": [69, 46, 52, 66, 96, 38, [0.3, 0.1, 0.2]], "de-spd": [66, 28, 32, 58, 98, 28, [0.15, 0, 0.1]], "de-afd": [46, 54, 78, 46, 92, 32, [0.3, 0, -0.1]], "de-gru": [55, 58, 58, 44, 92, 38, [0.15, 0, 0.1]],
    "de-lin": [60, 52, 60, 22, 30, 46], "de-bsw": [55, 66, 62, 26, 90, 34], "de-fdp": [46, 50, 44, 48, 92, 26, [0.2, 0, 0]], "de-fw": [54, 52, 50, 16, 48, 40, [0.1, 0.1, 0.2]],
  },
  jp: {
    "jp-ldp": [67, 42, 38, 74, 95, 40, [-0.1, 0, -0.1]], "jp-cdp": [67, 50, 46, 48, 85, 46, [0.2, 0.1, 0.2]], "jp-ishin": [59, 40, 42, 40, 48, 38], "jp-dpfp": [55, 60, 62, 28, 60, 52],
    "jp-kom": [66, 34, 48, 46, 35, 42], "jp-jcp": [59, 46, 54, 30, 40, 40], "jp-reiwa": [49, 66, 70, 20, 62, 42], "jp-sansei": [47, 58, 70, 20, 25, 38],
  },
  kr: {
    "kr-dpk": [60, 58, 70, 60, 98, 42, [-0.1, 0.1, 0]], "kr-ppp": [51, 54, 54, 62, 92, 42], "kr-rkp": [59, 60, 72, 24, 90, 40], "kr-ref": [39, 56, 54, 20, 88, 34],
    "kr-prog": [null, 46, 54, 12, 18, 42], "kr-jus": [null, 42, 46, 10, 12, 42],
  },
  il: {
    "il-likud": [73, 72, 80, 60, 100, 44, [0, 0, -0.1]], "il-ya": [58, 60, 54, 56, 98, 44], "il-nu": [63, 48, 44, 48, 97, 48], "il-shas": [63, 52, 66, 36, 92, 36], "il-utj": [71, 34, 62, 32, 50, 38],
    "il-rz": [42, 52, 76, 34, 92, 36], "il-yb": [64, 50, 50, 42, 97, 36], "il-dem": [60, 50, 52, 24, 60, 42], "il-raam": [48, 56, 54, 16, 70, 42], "il-hadash": [47, 56, 54, 14, 66, 38],
  },
  ru: {
    "ru-ur": [56, 34, 40, 90, 99, 34], "ru-kprf": [77, 44, 56, 36, 97, 40], "ru-ldpr": [75, 72, 66, 40, 99, 38], "ru-sr": [68, 38, 42, 38, 80, 38], "ru-np": [55, 44, 42, 40, 20, 46], "ru-yab": [43, 42, 44, 14, 20, 40],
  },
  es26: {
    "es-pp": [65, 42, 46, 64, 97, 40, [-0.1, 0, -0.1]], "es-psoe": [54, 58, 56, 58, 99, 36], "es-vox": [50, 58, 74, 42, 96, 36], "es-salf": [36, 52, 70, 12, 60, 28], "es-fa": [52, 54, 48, 24, 82, 38],
    "es-erc": [57, 52, 48, 24, 78, 42], "es-bildu": [68, 50, 62, 18, 74, 34], "es-junts": [63, 54, 58, 22, 97, 26], "es-pnv": [64, 52, 46, 26, 60, 48],
  },
  weimar: {
    "wm-spd": [58, 36, 42, 38, 62, 44], "wm-nsdap": [43, 78, 90, 62, 99, 40], "wm-kpd": [46, 50, 74, 28, 85, 34], "wm-z": [51, 40, 56, 40, 58, 50], "wm-dnvp": [67, 26, 36, 74, 86, 28],
    "wm-dvp": [46, 36, 34, 44, 32, 44], "wm-ddp": [52, 34, 32, 34, 42, 48], "wm-bvp": [44, 44, 52, 28, 40, 52],
  },
  it24: {
    "it-ln": [40, 76, 82, 84, 100, 50], "it-ppi": [43, 44, 48, 30, 45, 50], "it-psu": [38, 54, 58, 22, 52, 50], "it-psi": [42, 42, 50, 20, 28, 46], "it-pcdi": [33, 46, 62, 12, 24, 38],
    "it-lib": [81, 42, 40, 34, 92, 46], "it-pri": [60, 44, 50, 12, 32, 48], "it-pdsi": [46, 44, 42, 16, 28, 46],
  },
};

const traitsOf = ([, cha, aura, wealth, name, rep]: Row): Traits => ({ cha, aura, wealth, name, rep });

/** What a candidate of the past elections brought in the year asked for (or the nearest one they ran in). */
export function profileOf(name: string, year?: number): Partial<Candidate> | null {
  const p = PROFILES[name.trim()];
  if (!p) return null;
  const years = Object.keys(p.at).map(Number);
  const y = year === undefined ? years[years.length - 1] : years.reduce((a, b) => (Math.abs(b - year) < Math.abs(a - year) ? b : a));
  const row = p.at[y];
  return {
    div: p.div ? ([...p.div] as Vec3) : [0, 0, 0],
    traits: traitsOf(row),
    ...(row[0] !== null ? { years: row[0] } : {}),
    ...(p.idiv ? { idiv: { ...p.idiv } } : {}),
    ...(p.race ? { race: p.race } : {}),
    ...(p.sex ? { sex: p.sex } : {}),
  };
}

/**
 * A candidate given another name. Someone from the past elections comes with what they brought; anyone
 * else who takes the place of one starts as an average candidate, without the last one's record.
 */
export function renamed(c: Candidate, name: string, year?: number): Candidate {
  const known = profileOf(name, year);
  const old = profileOf(c.name, year);
  if (known) return { ...c, ...known, name };
  if (old && JSON.stringify(c.traits) === JSON.stringify(old.traits)) return { name, home: c.home, div: [0, 0, 0] };
  return { ...c, name };
}

/** A foreign slate's leader, by party. */
export function leaderProfile(template: string, party: string): Partial<Candidate> | null {
  const l = LEADERS[template]?.[party];
  if (!l) return null;
  const row = l.slice(0, 6) as Row;
  return { div: l[6] ? ([...l[6]] as Vec3) : [0, 0, 0], traits: traitsOf(row), ...(row[0] !== null ? { years: row[0] } : {}) };
}

export interface Climate {
  /** how the country felt about the way things were going, −100 (angry) to 100 (content) */
  mood: number;
  /** the party in power, and whether its leader was running again */
  incumbent?: string;
  running?: boolean;
}
/**
 * The national mood each American election was held in, from the president's approval and the share of
 * people satisfied with how things were going (Gallup, from 1940), and the economy for 1932.
 */
export const CLIMATE: Record<string, Climate> = {
  1932: { mood: -90, incumbent: "R", running: true },
  1940: { mood: 25, incumbent: "D", running: true },
  1952: { mood: -45, incumbent: "D" },
  1960: { mood: 20, incumbent: "R" },
  1968: { mood: -30, incumbent: "D" },
  1992: { mood: -45, incumbent: "R", running: true },
  2000: { mood: 40, incumbent: "D" },
  2008: { mood: -80, incumbent: "R" },
  2012: { mood: -10, incumbent: "D", running: true },
  2016: { mood: -5, incumbent: "D" },
  2020: { mood: -40, incumbent: "R", running: true },
  2024: { mood: -40, incumbent: "D" },
  // other countries: the head of government's party, and how far voters were behind the government
  uk: { mood: -60, incumbent: "uk-con", running: true },
  de: { mood: -50, incumbent: "de-spd", running: true },
  jp: { mood: -35, incumbent: "jp-ldp", running: true },
  kr: { mood: -35, incumbent: "kr-ppp" },
  il: { mood: -15, incumbent: "il-ya", running: true },
  ru: { mood: 5, incumbent: "ru-ur" },
  ca: { mood: -15, incumbent: "ca-lpc", running: true },
  au: { mood: 5, incumbent: "au-alp", running: true },
  fr: { mood: -45, incumbent: "fr-ens", running: true },
  es26: { mood: -30, incumbent: "es-psoe", running: true },
  weimar: { mood: -90 },
  it24: { mood: 15, incumbent: "it-ln", running: true },
};

/** a preset's ticket with everything its candidates brought */
export function profiled(t: Ticket, year: number): Ticket {
  return { ...t, pres: { ...t.pres, ...profileOf(t.pres.name, year) }, vp: { ...t.vp, ...profileOf(t.vp.name, year) } };
}
