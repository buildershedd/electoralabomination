// The presidential primaries the app can start from, and who ran in them. Positions are on the app's
// three axes (economy left/right, foreign policy global/national, culture progressive/traditional),
// placed against the other candidates of the same party. How each state voted: primaryResults.ts.
import type { Vec3 } from "../engine/types.ts";

export interface PrimaryCandidate {
  id: string;
  name: string;
  color: string;
  pos: Vec3;
  home: string | null;
  /** the field's small candidates in one line */
  others?: boolean;
}
export interface PrimaryField {
  id: string;
  year: number;
  party: "D" | "R";
  candidates: PrimaryCandidate[];
}

const c = (id: string, name: string, color: string, pos: Vec3, home: string | null): PrimaryCandidate => ({ id, name, color, pos, home });
const others = (pos: Vec3): PrimaryCandidate => ({ id: "others", name: "Others", color: "#8a8f98", pos, home: null, others: true });

export const PRIMARY_FIELDS: PrimaryField[] = [
  { id: "2020D", year: 2020, party: "D", candidates: [
    c("biden", "Joe Biden", "#1b5fb4", [-0.7, -0.9, -1], "DE"), c("sanders", "Bernie Sanders", "#1c8a5f", [-2.4, -0.3, -1.6], "VT"),
    c("warren", "Elizabeth Warren", "#7b3fb5", [-2, -0.8, -1.9], "MA"), c("bloomberg", "Michael Bloomberg", "#c0392b", [0.2, -1.2, -0.9], "NY"),
    c("buttigieg", "Pete Buttigieg", "#d99a00", [-0.7, -1.1, -1.4], "IN"), c("klobuchar", "Amy Klobuchar", "#1697a6", [-0.4, -0.9, -0.9], "MN"),
    c("gabbard", "Tulsi Gabbard", "#d9488f", [-1.4, 0.8, -0.6], "HI"), others([-1, -0.8, -1.4]),
  ] },
  { id: "2016D", year: 2016, party: "D", candidates: [
    c("clinton", "Hillary Clinton", "#1b5fb4", [-0.7, -1.2, -1.2], "NY"), c("sanders", "Bernie Sanders", "#1c8a5f", [-2.4, -0.3, -1.5], "VT"), others([-1, -1, -1.2]),
  ] },
  { id: "2016R", year: 2016, party: "R", candidates: [
    c("trump", "Donald Trump", "#d42a2a", [0.2, 2.2, 1.2], "NY"), c("cruz", "Ted Cruz", "#7a3fa0", [2, 0.6, 2.4], "TX"),
    c("rubio", "Marco Rubio", "#e08a00", [1.4, -0.8, 1.6], "FL"), c("kasich", "John Kasich", "#1697a6", [0.8, -0.7, 0.7], "OH"),
    c("carson", "Ben Carson", "#2e8b57", [1.5, 0.6, 2.2], "FL"), c("bush", "Jeb Bush", "#3b6ea8", [1.2, -0.9, 0.9], "FL"), others([1.4, 0, 1.6]),
  ] },
  { id: "2008D", year: 2008, party: "D", candidates: [
    c("obama", "Barack Obama", "#1b5fb4", [-0.9, -0.8, -1.4], "IL"), c("clinton", "Hillary Clinton", "#7b3fb5", [-0.7, -0.6, -1.1], "NY"),
    c("edwards", "John Edwards", "#1c8a5f", [-1.8, -0.5, -0.8], "NC"), others([-1, -0.8, -1]),
  ] },
  { id: "2008R", year: 2008, party: "R", candidates: [
    c("mccain", "John McCain", "#d42a2a", [0.7, -0.8, 0.8], "AZ"), c("huckabee", "Mike Huckabee", "#e08a00", [0.3, 0.3, 2.5], "AR"),
    c("romney", "Mitt Romney", "#7a3fa0", [1.3, -0.4, 1.4], "MA"), c("paul", "Ron Paul", "#2e8b57", [2.6, 2, 0.8], "TX"),
    c("giuliani", "Rudy Giuliani", "#1697a6", [1, -0.8, 0], "NY"), c("thompson", "Fred Thompson", "#8b5a2b", [1.5, 0, 1.9], "TN"), others([1.2, 0, 1.4]),
  ] },
];
export const primaryField = (id: string | undefined) => PRIMARY_FIELDS.find((f) => f.id === id);
/** the colours a candidate added by hand takes, in turn */
export const PRIMARY_COLORS = ["#1b5fb4", "#d42a2a", "#1c8a5f", "#7b3fb5", "#e08a00", "#1697a6", "#d9488f", "#8b5a2b", "#5b6470"];
