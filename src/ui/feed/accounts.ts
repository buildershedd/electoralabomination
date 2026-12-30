// The feed's people. All made up: no real person, outlet or handle.
export interface Account {
  id: string;
  name: string;
  handle: string;
  color: string;
  /** which of the two leading sides they back: the left-hand one, the right-hand one, or neither */
  side?: "left" | "right";
  role: "desk" | "nerd" | "pollster" | "pundit" | "local" | "loud" | "gloomy" | "staff" | "third" | "crank" | "meme" | "abroad" | "dog";
}

export const ACCOUNTS: Account[] = [
  { id: "desk", name: "Tally Wire", handle: "tallywire", color: "#5b6470", role: "desk" },
  { id: "nerd", name: "Priya Decimal", handle: "by_the_decimals", color: "#1697a6", role: "nerd" },
  { id: "pollster", name: "Dana Crosstab", handle: "crosstab_dana", color: "#8b5a2b", role: "pollster" },
  { id: "pundit", name: "Walt Harbinger", handle: "seen_it_all", color: "#6a3d9a", role: "pundit" },
  { id: "local", name: "June Okonkwo", handle: "courthouse_june", color: "#2e8b57", role: "local" },
  { id: "loudL", name: "Kai ALL IN", handle: "kai_all_in", color: "#1b5fb4", side: "left", role: "loud" },
  { id: "loudR", name: "Big Rick", handle: "bigrick_hq", color: "#d42a2a", side: "right", role: "loud" },
  { id: "gloomL", name: "Moss", handle: "moss_is_worried", color: "#3b6ea8", side: "left", role: "gloomy" },
  { id: "gloomR", name: "Carol D.", handle: "carol_told_you", color: "#a63d3d", side: "right", role: "gloomy" },
  { id: "staffL", name: "Theo, field team", handle: "theo_knocks", color: "#2563a8", side: "left", role: "staff" },
  { id: "staffR", name: "Brooke, field team", handle: "brooke_gotv", color: "#c0392b", side: "right", role: "staff" },
  { id: "third", name: "Sunny Ballot", handle: "third_option", color: "#d99a00", role: "third" },
  { id: "crank", name: "Eagle Watcher 1776", handle: "watching_the_trucks", color: "#7a7a7a", role: "crank" },
  { id: "meme", name: "swingstate enjoyer", handle: "swingposting", color: "#d9488f", role: "meme" },
  { id: "abroad", name: "Lukas from Graz", handle: "lukas_watches", color: "#1c8a5f", role: "abroad" },
  { id: "dog", name: "Biscuit's human", handle: "biscuit_updates", color: "#b5651d", role: "dog" },
];
export const ACCOUNT = new Map(ACCOUNTS.map((a) => [a.id, a]));
