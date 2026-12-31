// The first Weekly Election's tickets (the owner's), with their portraits in public/weekly/first/.
const at = (file: string) => `/weekly/first/${file}`;
const ticket = (id: string, party: string, partyName: string, partyShort: string, color: string, name: string, home: string, mateName: string, mateHome: string, file: string, symbol: string | null = null) => ({
  id, party, partyName, partyShort, color, name, home, pronoun: "his", symbol,
  pic: at(`${file}-pres.jpg`),
  mate: { name: mateName, home: mateHome, pic: at(`${file}-vp.jpg`) },
});

export const FIRST_TICKETS = [
  ticket("first-d", "D", "Democratic", "Dem", "#1b5fb4", "Mateo O. Algo", "NM", "Shitoko", "TX", "d"),
  ticket("first-r", "R", "Republican", "GOP", "#d42a2a", "Case Baker", "AR", "Ken Paxton", "TX", "r"),
  ticket("first-l", "L", "Libertarian", "Lib", "#c18a00", "Luc J. Gagnon", "WI", "TesterIsDone", "MT", "l"),
  ticket("first-keys", "keys", "Keys", "KEY", "#7a8a00", "Keis", "GL", "Joe Bart", "CA", "keys", at("keys-sym.png")),
  ticket("first-wpk", "wpk", "Korean Worker's", "WPK", "#9e1515", "Kim Jong Un", "KP", "Yoon Suk Yeol", "KR", "wpk", at("wpk-sym.png")),
];
