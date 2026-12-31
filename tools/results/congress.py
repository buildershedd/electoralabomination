"""Every House district and Senate race of the app's election years, for src/data/congress.ts.

python3 -I tools/results/congress.py <folder> <out.ts>. The folder holds Wikipedia's articles as
rendered pages (…/index.php?title=<year>_United_States_House_of_Representatives_elections&action=render,
and …_Senate_elections), saved as h<year>.html and s<year>.html. Read from the articles' own
per-state tables, which give each candidate's share; a row's winner is the one marked."""
import json, os, re, sys

sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "primaries"))
from tables import tables  # noqa: E402

YEARS = [1932, 1940, 1952, 1960, 1968, 1992, 2000, 2006, 2008, 2010, 2012, 2016, 2020, 2024, 2026]
AB = dict(zip(
    "Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,Florida,Georgia,Hawaii,Idaho,Illinois,Indiana,Iowa,Kansas,Kentucky,Louisiana,Maine,Maryland,Massachusetts,Michigan,Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,New Jersey,New Mexico,New York,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,South Carolina,South Dakota,Tennessee,Texas,Utah,Vermont,Virginia,Washington,West Virginia,Wisconsin,Wyoming".split(","),
    "AL,AK,AZ,AR,CA,CO,CT,DE,FL,GA,HI,ID,IL,IN,IA,KS,KY,LA,ME,MD,MA,MI,MN,MS,MO,MT,NE,NV,NH,NJ,NM,NY,NC,ND,OH,OK,OR,PA,RI,SC,SD,TN,TX,UT,VT,VA,WA,WV,WI,WY".split(",")))
ORD = re.compile(r"^(%s)\s+(at[- ]large(?:\s+seat\s+[A-Z])?|\d+)" % "|".join(sorted(AB, key=len, reverse=True)))
STATE = re.compile(r"^(%s)\b\s*(\(.*)?$" % "|".join(sorted(AB, key=len, reverse=True)))


def party(label):
    l = label.lower()
    if re.search(r"democrat|\bdfl\b|d-npl|popular democratic", l) and "independent democrat" not in l:
        return "D"
    if l.startswith("republican") or l.startswith("independent-republican") or l == "independent republican":
        return "R"
    return "O"


def candidates(cell):
    """[(name, party, share or None, won)] of one "Candidates" cell, its first round"""
    # (a lone unopposed name is sometimes written without the bar)
    text = cell if "▌" in cell else "▌ " + cell if re.match(r"^\s*(Y|√|✓)\s", cell) else cell
    last = None
    if re.search(r"runoff\s*:", text, re.I):
        parts = re.split(r"(?:instant runoff|general runoff|runoff)\s*:", text, flags=re.I)
        if len(parts) > 1:
            text, last = parts[0], parts[-1]

    def read(t):
        out = []
        for c in t.split("▌")[1:]:
            c = c.strip()
            won = bool(re.match(r"^(Y|√|✓|✔)\s+", c))
            c = re.sub(r"^(Y|√|✓|✔)\s+", "", c)
            labels = re.findall(r"\(([^()]*(?:\([^()]*\))?[^()]*)\)", c)
            # the share follows the party; one in brackets after it is the runoff's
            after = c[c.rfind(labels[-1] + ")") + len(labels[-1]) + 1:] if labels else c
            if labels and re.fullmatch(r"\d+(\.\d+)?%", labels[-1].strip()):
                after = c[c.find(")") + 1:] if ")" in c else c
            pct = re.search(r"(\d+(?:\.\d+)?)\s*%(?:\s*\((\d+(?:\.\d+)?)\s*%\))?", after)
            name = c.split(" (")[0]
            named = [x for x in labels if not re.fullmatch(r"\d+(\.\d+)?%", x.strip())]
            if named and named is not labels:
                after = c[c.find(named[-1] + ")") + len(named[-1]) + 1:]
                pct = re.search(r"(\d+(?:\.\d+)?)\s*%(?:\s*\((\d+(?:\.\d+)?)\s*%\))?", after)
            out.append((name, party(named[-1]) if named else "O", float(pct[1]) if pct else None, won, float(pct[2]) if pct and pct[2] else None))
        if any(x[4] is not None for x in out):
            out = [(n, p, r, w, None) for n, p, _, w, r in out if r is not None]
        return [x[:4] for x in out]

    got = read(text)
    final = read(last) if last else []
    winner = next((p for _, p, _, w in final if w), None) or next((p for _, p, _, w in got if w), None) or (got[0][1] if got else None)
    # the shares of the round that decided the seat
    return final or got, winner


def row_of(got, winner):
    s = {"D": 0.0, "R": 0.0, "O": 0.0}
    for _, p, v, _ in got:
        if v is not None:
            s[p] += v
    # an article's row that leaves out a rival this big has left out the other major party
    short = 100 - sum(s.values())
    if 20 <= short and not all(v is None for _, _, v, _ in got):
        for p in ("R", "D"):
            if s[p] == 0 and s["D" if p == "R" else "R"] > 0:
                s[p] = short
                break
    if not any(v is not None for _, _, v, _ in got):
        s = None  # unopposed, or the article gives no figures
    return [winner] + ([round(s["D"], 2), round(s["R"], 2), round(s["O"], 2)] if s else [])


def read_tables(path):
    for g in tables(path):
        for k, head in enumerate(g[:3]):
            if any(h.strip().startswith("Candidates") for h in head):
                col = next(i for i, h in enumerate(head) if h.strip().startswith("Candidates"))
                yield g[k + 1:], col, head
                break


house, senate = {}, {}
for y in YEARS:
    hs = {}
    for body, col, _ in read_tables(f"{sys.argv[1]}/h{y}.html"):
        for r in body:
            if len(r) <= col:
                continue
            m = ORD.match(r[0])
            if not m or not re.search(r"▌|^\s*(Y|√|✓)\s", r[col]):
                continue
            got, winner = candidates(r[col])
            if not winner:
                continue
            # a special election for the old term stands in the same table form, before the general one
            key = f"{AB[m[1]]}-{'AL' + m[2].split()[-1] if 'seat' in m[2] else 'AL' if m[2].startswith('at') else m[2]}"
            row = row_of(got, winner)
            if key.endswith("-AL") and sum(w for *_, w in got) > 1:
                # a general ticket: one seat to each marked name (every member's row lists them all)
                hs[key] = [[p, *row[1:]] for _, p, _, w in got if w]
            else:
                hs[key] = [row]
    # Virginia elected everyone statewide in 1932 (the article still lists its old 10th district)
    if y == 1932:
        hs.pop("VA-10", None)
        hs["VA-AL"] = hs["VA-AL"][:9]
    house[y] = hs
    ss = {}
    for body, col, head in read_tables(f"{sys.argv[1]}/s{y}.html"):
        for r in body:
            if len(r) <= col:
                continue
            m = STATE.match(r[0])
            if not m or "▌" not in r[col]:
                continue
            got, winner = candidates(r[col])
            if not winner:
                continue
            special = bool(m[2]) and re.search(r"Class|special", r[0], re.I) is not None
            ss.setdefault(AB[m[1]], []).append([r[0], row_of(got, winner), " ".join(r[1:col])])
    # an appointee's seat can be listed twice, for the rest of the old term and for the new one: one race
    for st, rows in ss.items():
        sitting = {}
        for r in rows:
            who = re.split(r" (?:Democratic|Republican|Independent)", r[2])[0]
            if who not in sitting or "(Class" in sitting[who][0]:
                sitting[who] = r
        ss[st] = list(sitting.values())
    senate[y] = ss
    print(y, "house", sum(len(v) for v in hs.values()), "seats in", len({k.split('-')[0] for k in hs}), "states; senate", sum(len(v) for v in ss.values()), "rows in", len(ss), file=sys.stderr)

j = lambda x: json.dumps(x, separators=(",", ":"))
with open(sys.argv[2], "w") as f:
    f.write("""// GENERATED by tools/results/congress.py from Wikipedia's House and Senate election articles.
/** [winning party, then % for Democrats, Republicans and everyone else]; no figures: unopposed or unreported */
export type Race = [string] | [string, number, number, number];
/** by election year, "ST-n" or "ST-AL" (members elected statewide, one row each) */
export const HOUSE_RACES: Record<number, Record<string, Race[]>> = """ + j(house) + """;
/** by election year and state: that year's Senate races, each [label, race] */
export const SENATE_RACES: Record<number, Record<string, [string, Race][]>> = """ + j({y: {st: [[r[0], r[1]] for r in v] for st, v in d.items()} for y, d in senate.items()}) + """;
""")
