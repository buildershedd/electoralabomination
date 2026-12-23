"""Certified presidential results by state, for src/data/usResults.ts.

python3 us.py <folder> <out.ts>. The folder holds:
  us<year>.txt   the wikitext of Wikipedia's article on that election (its "Results by state" table)
  med.json       1992 and 2016 (and 2012's Virgil Goode) by candidate, from the MIT Election Lab's state returns (1976-2016-president.csv)
Shares are in per cent; `v` is the votes cast for president."""
import json, re, sys
from wt import rows, tables, num
H, OUT = sys.argv[1], sys.argv[2]
AB = {"Alabama":"AL","Alaska":"AK","Arizona":"AZ","Arkansas":"AR","California":"CA","Colorado":"CO","Connecticut":"CT","Delaware":"DE","District of Columbia":"DC","D.C.":"DC","Florida":"FL","Georgia":"GA","Hawaii":"HI","Idaho":"ID","Illinois":"IL","Indiana":"IN","Iowa":"IA","Kansas":"KS","Kentucky":"KY","Louisiana":"LA","Maine":"ME","Maryland":"MD","Massachusetts":"MA","Michigan":"MI","Minnesota":"MN","Mississippi":"MS","Missouri":"MO","Montana":"MT","Nebraska":"NE","Nevada":"NV","New Hampshire":"NH","New Jersey":"NJ","New Mexico":"NM","New York":"NY","North Carolina":"NC","North Dakota":"ND","Ohio":"OH","Oklahoma":"OK","Oregon":"OR","Pennsylvania":"PA","Rhode Island":"RI","South Carolina":"SC","South Dakota":"SD","Tennessee":"TN","Texas":"TX","Utah":"UT","Vermont":"VT","Virginia":"VA","Washington":"WA","West Virginia":"WV","Wisconsin":"WI","Wyoming":"WY"}
# each table's columns of votes: party id -> column ("*" is everyone else); the total is the last number
COLS = {1932: {"D": 2, "R": 5, "SP": 8, "*": 11}, 1940: {"D": 2, "R": 5, "SP": 8, "*": 11},
        1952: {"R": 2, "D": 5, "PROG": 8, "PRO": 11, "SLP": 14}, 1960: {"D": 2, "R": 5, "UD": 8, "SLP": 11},
        1968: {"R": 2, "D": 5, "AI": 8}, 2000: {"R": 2, "D": 5, "G": 8, "F": 11, "L": 14, "C": 17, "*": 23},
        2008: {"D": 2, "R": 5, "IND": 8, "L": 11, "C": 14, "G": 17, "*": 20}, 2012: {"D": 1, "R": 4, "L": 7, "G": 10, "*": 13}, 2020: {"D": 1, "R": 4, "L": 7, "G": 10, "*": 13},
        2024: {"R": 1, "D": 4, "G": 7, "F": 10, "L": 13, "*": 16}}
# who the "others" were, by their shares of the national vote
REST = {1932: {"CP": 0.26, "PRO": 0.21}, 1940: {"PRO": 0.12, "CP": 0.10}, 2020: {}, 2024: {"P": 0.11, "C": 0.03}}
out = {}
for y, cols in COLS.items():
    t = open(f"{H}/us{y}.txt").read()
    a = re.search(r"=== ?Results by state ?===", t).start()
    tb = [x for x in tables(t[a:a + 160000]) if "Alabama" in x and "Wyoming" in x][0]
    st = {}
    for r in rows(tb):
        ab = AB.get(re.sub(r"\s*[†‡*].*$", "", r[0]).strip())
        # (2012's table names each state twice, flag and link: its postal code is in the last column)
        if y == 2012: ab = (re.match(r"^([A-Z]{2})(–AL)?$", r[-1]) or [None, None])[1]
        if not ab or ab in st: continue
        v = {p: (num(r[c]) or 0) for p, c in cols.items()}
        tot = max(x for x in (num(c) for c in r[1:]) if x is not None)
        st[ab] = (v, tot)
    out[y] = st
med = json.load(open(f"{H}/med.json"))
WHO = {"1992": [("D", "Clinton"), ("R", "Bush"), ("IND", "Perot"), ("L", "Marrou")], "2016": [("D", "Clinton"), ("R", "Trump"), ("L", "Johnson"), ("G", "Stein"), ("IND", "McMullin|Mcmullin"), ("C", "Castle")]}
for k, d in med.items():
    y, ab = k.split("|")
    if y == "2012":  # Virgil Goode is among that table's others
        v, tot = out[2012][ab]
        v["C"] = sum(n for c, p, n in d["c"] if re.search("Goode", c or ""))
    if y not in WHO: continue
    v = {}
    # the returns count blank ballots in New York as votes; South Carolina's 1992 rows are off (its official figures)
    if k == "1992|SC":
        out.setdefault(1992, {})[ab] = ({"D": 479514, "R": 577507, "IND": 138872, "L": 2719, "*": 3915}, 1202527)
        continue
    blank = sum(n for c, p, n in d["c"] if re.search("blank", c or "", re.I))
    d["tot"] -= blank
    d["c"] = [x for x in d["c"] if not re.search("blank", x[0] or "", re.I)]
    for c, p, n in d["c"]:
        id = next((i for i, w in WHO[y] if re.search(w, c or "", re.I)), "*")
        v[id] = v.get(id, 0) + n
    out.setdefault(int(y), {})[ab] = (v, d["tot"])
final = {}
for y, st in sorted(out.items()):
    N = {}; T = 0
    final[y] = {}
    for ab, (v, tot) in sorted(st.items()):
        if y == 1960 and ab == "AL":  # the ballot listed electors one by one: the usual split of the Democratic slate's votes
            tot = v["R"] + max(v["D"], v["UD"]) ; v = {"D": v["D"], "R": v["R"], "UD": max(0, tot - v["D"] - v["R"])}
        named = {p: n for p, n in v.items() if p != "*"}
        rest = max(0, tot - sum(named.values()))
        split = REST.get(y, {})
        if split:
            s = sum(split.values())
            for p, w in split.items(): named[p] = named.get(p, 0) + rest * w / s
        elif y == 2016:
            named["IND"] = named.get("IND", 0) + rest
        else:  # votes for nobody on the app's ballot go to the year's minor parties, in their shares there
            m = sum(n for p, n in named.items() if p not in "DR")
            if m > 0:
                for p in named:
                    if p not in "DR": named[p] *= 1 + rest / m
            elif rest: named["PROG" if y == 1952 else "SLP"] = rest
        T += tot
        for p, n in named.items(): N[p] = N.get(p, 0) + n
        near = 4 if abs(named["D"] - named["R"]) < tot * 0.002 else 2  # Florida in 2000 was 537 votes: a hundredth of a point
        final[y][ab] = {**{p: round(100 * n / tot, near) for p, n in named.items() if n > 0}, "v": int(tot)}
    print(y, len(st), {p: round(100 * n / T, 2) for p, n in sorted(N.items(), key=lambda x: -x[1])}, int(T))
TAIL = """
/** a state's real result in a year, as a place carries it (undefined: no vote there) */
export function realOf(year: string, id: string): { r2024: [number, number, number]; real: Record<string, number>; votes: number } | undefined {
  const x = US_RESULTS[year]?.[id];
  if (!x) return undefined;
  const { v, ...real } = x;
  const d = real.D ?? 0;
  const r = real.R ?? 0;
  return { r2024: [d, r, Math.max(0, Math.round((100 - d - r) * 100) / 100)], real, votes: v };
}
"""
j = lambda x: json.dumps(x, separators=(",", ":"))
open(OUT, "w").write("// GENERATED by tools/results/us.py. Certified presidential results by state (sources listed there).\n/** by year and place: each party's % of the vote, and `v`, the votes cast */\nexport const US_RESULTS: Record<string, Record<string, Record<string, number>>> = " + j(final) + ";\n" + TAIL)
