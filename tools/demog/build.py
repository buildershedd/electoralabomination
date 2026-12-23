"""Build src/data/demogTables.ts: who makes up each state's vote in every decade, and each county's
census profile, for Advanced mode.

Sources (tools/demog/data/):
- acs2019_counties.csv: Census ACS 2015-2019 by county (race and Hispanic origin, age 65+, adults,
  bachelor's degree), from github.com/OpenIntroStat/usdata (data-raw/acs_2019).
- black_by_state.csv: Black share of each state's population, censuses 1930-2020 (Wikipedia,
  "List of U.S. states by African-American population").
- hispanic_by_state.csv: Hispanic share, 1970-2020 (Wikipedia, "List of U.S. states by Hispanic and
  Latino population").
- religion_2023_by_state.csv: Pew Research Center, Religious Landscape Study 2023-24, by state.

The 2020s are the census figures. Other decades are estimates: Black and Hispanic shares follow
each state's own census history; Asian Americans, age, college degrees and religion follow the
national trend from each state's present-day pattern. The vote is not the population: groups are
weighted by how many of them could and did vote (Black voters in the Jim Crow South before 1965,
non-citizens, the voting age of 21 before 1971, turnout gaps by sex and education).

usage: python3 build.py <out .ts>
"""
import csv, json, sys, os

HERE = os.path.dirname(os.path.abspath(__file__))
D = lambda f: os.path.join(HERE, "data", f)
DECADES = ["1930", "1940", "1950", "1960", "1990", "2000", "2010", "2020", "2030"]
FIPS = {"01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA", "08": "CO", "09": "CT", "10": "DE", "11": "DC", "12": "FL", "13": "GA", "15": "HI", "16": "ID", "17": "IL", "18": "IN", "19": "IA", "20": "KS", "21": "KY", "22": "LA", "23": "ME", "24": "MD", "25": "MA", "26": "MI", "27": "MN", "28": "MS", "29": "MO", "30": "MT", "31": "NE", "32": "NV", "33": "NH", "34": "NJ", "35": "NM", "36": "NY", "37": "NC", "38": "ND", "39": "OH", "40": "OK", "41": "OR", "42": "PA", "44": "RI", "45": "SC", "46": "SD", "47": "TN", "48": "TX", "49": "UT", "50": "VT", "51": "VA", "53": "WA", "54": "WV", "55": "WI", "56": "WY"}
SOUTH = {"AL", "AR", "FL", "GA", "LA", "MS", "NC", "SC", "TN", "TX", "VA"}

f = lambda v: float(v) if v not in ("", None) else 0.0

# ---- counties (ACS 2015-2019) ----
counties = {}
for r in csv.DictReader(open(D("acs2019_counties.csv"))):
    if r["fips"][:2] not in FIPS or not r["pop"]: continue
    pop = f(r["pop"]); adult = f(r["adult"]) or 77.0
    w, b, h, a = f(r["white"]), f(r["black"]), f(r["hispanic"]), f(r["asian"])
    counties[r["fips"]] = dict(pop=pop, white=w, black=b, hisp=h, asian=a, s65=min(60.0, 100 * f(r["age65"]) / adult), college=f(r["college"]))

# state 2019 profile = population-weighted county profile
state = {}
for fips, c in counties.items():
    st = FIPS[fips[:2]]
    s = state.setdefault(st, dict(pop=0, white=0, black=0, hisp=0, asian=0, s65=0, college=0))
    s["pop"] += c["pop"]
    for k in ("white", "black", "hisp", "asian", "s65", "college"): s[k] += c[k] * c["pop"]
for s in state.values():
    for k in ("white", "black", "hisp", "asian", "s65", "college"): s[k] /= s["pop"]
nat = {k: sum(s[k] * s["pop"] for s in state.values()) / sum(s["pop"] for s in state.values()) for k in ("asian", "s65", "college")}

black_hist = {r["st"]: r for r in csv.DictReader(open(D("black_by_state.csv")))}
hisp_hist = {r["st"]: r for r in csv.DictReader(open(D("hispanic_by_state.csv")))}

def black_ratio(st, d):
    h = black_hist[st]
    now = f(h["2020"]) or 0.1
    if d == "2030": v = 2 * f(h["2020"]) - f(h["2010"])
    elif d == "2020": v = now
    else: v = f(h.get(d) or h["1960"]) or f(h["1960"])
    return max(v, 0.05) / max(now, 0.05)

def hisp_ratio(st, d):
    h = hisp_hist[st]
    now = f(h["2020"]) or 0.1
    early = {"1930": 0.45, "1940": 0.55, "1950": 0.7, "1960": 0.85}
    if d in early: v = f(h["1970"]) * early[d]
    elif d == "2030": v = 2 * f(h["2020"]) - f(h["2010"])
    else: v = f(h[d]) if d in h else now
    return max(v, 0.05) / max(now, 0.05)

NAT_ASIAN = {"1930": 0.2, "1940": 0.2, "1950": 0.2, "1960": 0.5, "1990": 2.8, "2000": 3.7, "2010": 4.8, "2020": 5.9, "2030": 7.0}
NAT_S65_ADULT = {"1930": 8.8, "1940": 10.3, "1950": 12.3, "1960": 14.4, "1990": 17.0, "2000": 16.7, "2010": 17.1, "2020": 21.5, "2030": 26.4}
NAT_COLLEGE = {"1930": 3.9, "1940": 4.6, "1950": 6.2, "1960": 7.7, "1990": 21.3, "2000": 24.4, "2010": 28.5, "2020": 33.0, "2030": 38.0}
YOUNG = {"1930": 0.62, "1940": 0.6, "1950": 0.58, "1960": 0.55, "1990": 0.6, "2000": 0.56, "2010": 0.53, "2020": 0.52, "2030": 0.52}
WOMEN = {"1930": 0.46, "1940": 0.48, "1950": 0.49, "1960": 0.505, "1990": 0.53, "2000": 0.535, "2010": 0.535, "2020": 0.535, "2030": 0.535}
# national religious makeup by decade (evangelical, mainline, Black Protestant, Catholic, LDS, Jewish, none, other)
RELIG = {
    "1930": [22, 38, 8, 21, 0.8, 3.7, 2, 4.5], "1940": [22, 37, 8, 22, 0.9, 3.7, 2, 4.4], "1950": [23, 35, 8, 24, 1, 3.5, 2, 3.5],
    "1960": [24, 33, 8, 25, 1.3, 3.2, 2.5, 3], "1990": [26, 20, 8, 25, 1.5, 2.2, 8, 9], "2000": [26, 19, 7.5, 24, 1.6, 2, 13, 6.9],
    "2010": [25, 15, 7, 23, 1.7, 1.9, 19, 7.4],
    "2020": [23, 11, 5, 19, 1.5, 1.7, 29, 9.8], "2030": [21, 9, 5, 18, 1.5, 1.6, 34, 9.9],
}
lt1 = lambda v: 0.4 if v.strip() == "<1" else float(v)
relig_state = {}
for r in csv.DictReader(open(D("religion_2023_by_state.csv"))):
    v = {k: lt1(x) for k, x in r.items() if k != "st"}
    other = sum(v[k] for k in ("orthodox", "jw", "otherchristian", "muslim", "buddhist", "hindu", "otherworld", "somethingelse"))
    relig_state[r["st"]] = [v["evangelical"], v["mainline"], v["blackprot"], v["catholic"], v["lds"], v["jewish"], v["atheist"] + v["agnostic"] + v["nothing"], other]
relig_state["DC"] = [9, 14, 25, 18, 0.5, 4, 22, 7.5]  # no DC row in the Pew table: an estimate from its race and the national mix

def norm(v):
    t = sum(v) or 1
    return [x / t for x in v]

def vote_weights(st, d):
    """how much of each group's population votes, relative to everyone else"""
    y = int(d)
    black = 1.0
    if st in SOUTH and y < 1965: black = {1930: 0.05, 1940: 0.08, 1950: 0.2, 1960: 0.35}[y]
    elif y < 1965: black = 0.85
    hisp = 0.45 if y < 1990 else 0.55
    asian = 0.15 if y < 1952 else 0.5 if y < 1990 else 0.6
    return black, hisp, asian

out_state = {}
for st, s in state.items():
    row = {}
    for d in DECADES:
        b = s["black"] * black_ratio(st, d)
        h = s["hisp"] * hisp_ratio(st, d)
        a = s["asian"] * NAT_ASIAN[d] / NAT_ASIAN["2020"]
        if st == "HI": a = {"1930": 45, "1940": 45, "1950": 45, "1960": 50, "1990": 42, "2000": 41.6}.get(d, a)
        other = max(0.0, 100 - s["white"] - s["black"] - s["hisp"] - s["asian"])
        w = max(1.0, 100 - b - h - a - other)
        wb, wh, wa = vote_weights(st, d)
        race = norm([w, b * wb, h * wh, a * wa, other * 0.7])
        s65 = min(0.6, s["s65"] / 100 * NAT_S65_ADULT[d] / NAT_S65_ADULT["2020"])
        rest = 1 - s65
        young_share = YOUNG[d] * (0.85 if int(d) < 1990 else 1.0)
        age = norm([rest * young_share, rest * (1 - young_share), s65 * 1.15])
        sex = [1 - WOMEN[d], WOMEN[d]]
        col = min(0.8, s["college"] / 100 * NAT_COLLEGE[d] / NAT_COLLEGE["2020"]) * 1.25
        edu = norm([col, 1 - col])
        base = relig_state[st]
        rel = [base[k] * RELIG[d][k] / RELIG["2020"][k] for k in range(8)]
        rel[2] = base[2] * black_ratio(st, d) * (vote_weights(st, d)[0] if int(d) < 1965 else 1)
        rel = norm(rel)
        row[d] = [round(x, 4) for x in race + age + sex + edu + rel]
    out_state[st] = row

# county base profile: white, black, hispanic, asian, share 65+ of adults, college (%), rounded
cty = {fips: [round(c["white"], 1), round(c["black"], 1), round(c["hisp"], 1), round(c["asian"], 1), round(c["s65"], 1), round(c["college"], 1)] for fips, c in sorted(counties.items())}
base = {st: [round(s["white"], 2), round(s["black"], 2), round(s["hisp"], 2), round(s["asian"], 2), round(s["s65"], 2), round(s["college"], 2)] for st, s in sorted(state.items())}

lines = [
    "// Written by tools/demog/build.py: who makes up each state's vote by decade, and each county's census profile.",
    "// See that script for the sources and how the decades before the 2020s are estimated.",
    "/** [decade][state] = shares of the vote in each category, in CATEGORY order (data/issues.ts) */",
    f"export const STATE_COMP: Record<string, Record<string, number[]>> = {json.dumps({d: {st: out_state[st][d] for st in sorted(out_state)} for d in DECADES}, separators=(',', ':'))};",
    "/** the state's own 2015-2019 census profile: % white (non-Hispanic), Black, Hispanic, Asian, % of adults 65+, % with a degree */",
    f"export const STATE_BASE: Record<string, number[]> = {json.dumps(base, separators=(',', ':'))};",
    "/** the same profile for each county, by FIPS code */",
    f"export const COUNTY_BASE: Record<string, number[]> = {json.dumps(cty, separators=(',', ':'))};",
]
open(sys.argv[1], "w").write("\n".join(lines) + "\n")
print(len(out_state), "states", len(cty), "counties", os.path.getsize(sys.argv[1]), "bytes")
