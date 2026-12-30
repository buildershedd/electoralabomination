#!/usr/bin/env python3
"""Writes src/data/primaries.ts: how each state voted in five past presidential primaries.

  python3 tools/primaries/build.py DIR

DIR holds these Wikipedia pages (action=render unless marked raw), named as here:
  D2008.html  Results_of_the_2008_Democratic_Party_presidential_primaries
  R2008.html  Results_of_the_2008_Republican_Party_presidential_primaries
  2008R.wiki  2008_Republican_Party_presidential_primaries (raw: delegation sizes)
  D2016.html  2016_Democratic_Party_presidential_primaries
  R2016.html  Results_of_the_2016_Republican_Party_presidential_primaries
  D2020m.html 2020_Democratic_Party_presidential_primaries
"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from tables import tables

D = sys.argv[1]
STATES = dict(zip("Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,District of Columbia,Florida,Georgia,Hawaii,Idaho,Illinois,Indiana,Iowa,Kansas,Kentucky,Louisiana,Maine,Maryland,Massachusetts,Michigan,Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,New Jersey,New Mexico,New York,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,South Carolina,South Dakota,Tennessee,Texas,Utah,Vermont,Virginia,Washington,West Virginia,Wisconsin,Wyoming".split(","),
    "AL,AK,AZ,AR,CA,CO,CT,DE,DC,FL,GA,HI,ID,IL,IN,IA,KS,KY,LA,ME,MD,MA,MI,MN,MS,MO,MT,NE,NV,NH,NJ,NM,NY,NC,ND,OH,OK,OR,PA,RI,SC,SD,TN,TX,UT,VT,VA,WA,WV,WI,WY".split(",")))

def state_of(text):
    text = text.replace("Washington, D.C.", "District of Columbia").replace("Washington, DC", "District of Columbia")
    hit = [n for n in STATES if re.search(r"\b" + n + r"\b", text)]
    return STATES[max(hit, key=len)] if hit else None

num = lambda s: int(re.sub(r"\D", "", s) or 0)

def d2008():
    out = {}
    g = next(t for t in tables(f"{D}/D2008.html") if t and t[0][:3] == ["Event date", "Location", "Uncommitted"])
    for r in g[1:]:
        st = state_of(r[1])
        # the first contest that counted support; later conventions only name the delegates
        if not st or st in out or "%" not in "".join(r[3:11]):
            continue
        def cell(i):
            c = r[i].replace("[", " ").replace("]", " ")
            pct = re.findall(r"(\d+)%", c)
            rest = re.sub(r"\d+%", " ", c)
            nums = re.findall(r"\d+", rest)
            return (float(pct[-1]) if pct else 0.0, int(nums[-1]) if nums else 0)
        unc, clinton, obama, edwards = cell(2), cell(3), cell(4), cell(6)
        others = sum(cell(i)[0] for i in (5, 7, 8, 9, 10))
        # Michigan: Obama took their name off the ballot, and "uncommitted" was mostly a vote for them
        if st == "MI":
            obama = (unc[0], obama[1])
        m = re.search(r"of (\d+)", r[1]) or re.search(r"Pledged delegates: (\d+)", r[1])
        out[st] = {"v": 0, "d": int(m.group(1)) if m else 0,
                   "sh": [obama[0], clinton[0], edwards[0], round(others, 1)],
                   "got": [obama[1], clinton[1], edwards[1], 0]}
    return out

def by_cells(path, first, names, extra_rows=()):
    """the Republican tables: each cell "43% (36 delegates) (373,721 votes)" """
    g = next(t for t in tables(path) if t and t[0][:len(first)] == first)
    head = g[0]
    out = {}
    for r in g[1:]:
        st = state_of(r[1]) if len(r) > 1 else None
        if not st or st in out:
            continue
        cells = {head[i]: r[i] for i in range(2, len(r))}
        def votes(c):
            m = re.search(r"\(([\d,]+) votes?\)", c); return num(m.group(1)) if m else 0
        def dels(c):
            m = re.search(r"\(([\d,]+) delegates?\)", c); return num(m.group(1)) if m else 0
        named = [(votes(cells.get(n, "")), dels(cells.get(n, ""))) for n in names]
        total = votes(r[-1].split(")")[-2] + ")") if "votes" in r[-1] else 0
        total = max(total, sum(v for v, _ in named))
        pledged = re.match(r"\s*([\d,]+)", r[-1])
        sh = [round(100 * v / total, 2) if total else 0 for v, _ in named]
        sh.append(round(max(0, 100 - sum(sh)), 2) if total else 0)
        out[st] = {"v": total, "d": num(pledged.group(1)) if pledged else 0, "sh": sh if total else None,
                   "got": [d for _, d in named] + [0]}
    return out

def sizes_2008r():
    """each state's voting delegation less its three party officials"""
    s = open(f"{D}/2008R.wiki").read()
    out = {}
    for t in re.findall(r"\{\|[^\n]*wikitable.*?\n\|\}", s, re.S):
        if "Total size of delegation" not in t:
            continue
        for row in re.split(r"\n\|-", t):
            cells = [c.strip() for c in re.sub(r"<ref[^>]*/>|<ref.*?</ref>", "", row, flags=re.S).split("\n|") if c.strip()]
            if len(cells) < 8:
                continue
            st = state_of(cells[1])
            sizes = [re.search(r"\d+", c.replace("'", "")) for c in cells[3:8]]
            if st and all(sizes[i] for i in (0, 1, 3)):
                out[st] = int(sizes[0].group()) + int(sizes[1].group()) + int(sizes[3].group())
    return out

def d2016():
    g = max((t for t in tables(f"{D}/D2016.html") if len(t) > 50 and t[0][:2] == ["Date", "State/territory"]), key=len)
    out = {}
    for r in g[3:]:
        st = state_of(r[1])
        if not st or st in out or len(r) < 12:
            continue
        def share(c):
            m = re.search(r"\(([\d.]+)%\)", c); return float(m.group(1)) if m else 0.0
        def votes(c):
            m = re.match(r"\s*([\d,]+)\s*\(", c); return num(m.group(1)) if m else 0
        c, s = r[6], r[7]
        v = votes(c) + votes(s)
        cs, ss = share(c), share(s)
        # caucuses that counted delegates, not voters, say nothing about how many voted
        counted = v > 20000 or st in ("WY", "AK", "HI")
        out[st] = {"v": round(v / max(0.5, (cs + ss) / 100)) if counted else 0, "d": num(r[2]),
                   "sh": [cs, ss, round(max(0, 100 - cs - ss), 2)], "got": [num(r[8]), num(r[11]), 0]}
    return out

def d2020():
    g = next(t for t in tables(f"{D}/D2020m.html") if t and t[0][:1] == ["Date (daily totals)"])
    out = {}
    for r in g[3:]:
        m = re.match(r"(.*?)\s([\d,]+)$", r[2])
        st = state_of(m.group(1)) if m else None
        if not st or st in out:
            continue
        got, sh = [], []
        for c in r[3:11]:
            p = re.search(r"\(([\d.]+)%\)", c)
            sh.append(float(p.group(1)) if p else 0.0)
            d = re.match(r"\s*(\d+)\s+[\d,]+\s*\(", c)
            got.append(int(d.group(1)) if d else 0)
        out[st] = {"v": num(m.group(2)), "d": num(r[1]), "sh": sh, "got": got}
    # (Iowa and Nevada: their totals are caucus-goers, which is what voted there)
    return out

r2008 = by_cells(f"{D}/R2008.html", ["Dates", "Contest", "John McCain"], ["John McCain", "Mike Huckabee", "Mitt Romney", "Ron Paul", "Rudy Giuliani", "Fred Thompson"])
for st, size in sizes_2008r().items():
    if st in r2008:
        r2008[st]["d"] = max(size, r2008[st]["d"])
    else:
        r2008[st] = {"v": 0, "d": size, "sh": None, "got": [0] * 7}
r2016 = by_cells(f"{D}/R2016.html", ["Dates", "Contest", "Donald Trump"], ["Donald Trump", "Ted Cruz", "Marco Rubio", "John Kasich", "Ben Carson", "Jeb Bush"])

# How the Republicans handed out each state's delegates. "pr": by share among those over the cut-off.
# "most": the same, unless someone passes half and takes all. "wta": the leader takes all. "district": the
# leader of each congressional district takes its three, the state's leader the rest.
# 2016: the schedule table of "2016 Republican Party presidential primaries". 2008: by hand from each
# state's article, so approximate.
def rules(spec):
    out = {}
    for part in spec.split():
        kind, _, states = part.partition(":")
        kind, _, cut = kind.partition("@")
        for st in states.split(","):
            out[st] = [kind, float(cut or 0)]
    return out

R2016_RULES = rules("""pr:IA,VA,WY,HI,NC,CO,ND pr@10:NH,KS,MN,RI pr@3.33:NV pr@13:AK pr@5:MA,KY pr@20:LA pr@3.57:OR pr@15:NM
  district:SC,IL,MO,WI,WV,MD,IN,CA most@20:AL,GA,TN,TX,VT,ID,NY,CT,WA,OK most@15:AR,MI,MS,DC,UT most@10:ME
  wta:FL,OH,AZ,DE,PA,MT,NJ,NE,SD""")
R2008_RULES = rules("""wta:AZ,NY,NJ,CT,DE,FL,VT,VA,MT,UT,SD,NM,OH,DC district:SC,CA,GA,OK,MI,WI,TX,IL,MD,MS,IN,MO,PA
  pr@10:NH,AK,ID,OR,NV,ME,IA,CO,MN,HI,KS,ND,WA,WY,WV,NE,LA pr@15:MA,KY,NC,RI most@20:AL,TN most@10:AR""")

def field(path_states, ids, rule_of=None):
    states = {}
    for st in sorted(path_states):
        x = path_states[st]
        s = {"v": x["v"], "d": x["d"], "sh": x["sh"], "got": x["got"]}
        if rule_of:
            s["rule"] = rule_of[st]
        states[st] = s
    return states

FIELDS = {
    "2008D": field(d2008(), 4), "2008R": field(r2008, 7, R2008_RULES), "2016D": field(d2016(), 3),
    "2016R": field(r2016, 7, R2016_RULES), "2020D": field(d2020(), 8),
}
body = "".join(
    f'  "{k}": {{\n' + "".join(f'    {st}: {json.dumps(v, separators=(",", ":"))},\n' for st, v in f.items()) + "  },\n"
    for k, f in FIELDS.items())
open("src/data/primaryResults.ts", "w").write('''// Generated by tools/primaries/build.py from Wikipedia's result tables (read December 30, 2026). Don't edit.

/** A state's primary or caucus: the votes cast (0 where only delegates were counted), its pledged
 *  delegates, each candidate's share (%, in the field's order, "others" last; null where nobody voted),
 *  the delegates they really got, and how Republicans divided them. */
export interface PrimaryState {
  v: number;
  d: number;
  sh: number[] | null;
  got: number[];
  rule?: [string, number];
}
export const PRIMARY_RESULTS: Record<string, Record<string, PrimaryState>> = {
''' + body.replace('"rule"', '"rule"') + "} as unknown as Record<string, Record<string, PrimaryState>>;\n")
for k, f in FIELDS.items():
    n = len(next(iter(f.values()))["got"])
    print(k, len(f), "states, delegates", sum(s["d"] for s in f.values()), "got", [sum(s["got"][i] for s in f.values()) for i in range(n)],
          "votes", sum(s["v"] for s in f.values()), "no vote:", [st for st, s in f.items() if not s["sh"] or sum(s["sh"]) < 90])
    print("   missing", sorted(set(STATES.values()) - set(f)))
