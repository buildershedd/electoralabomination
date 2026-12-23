"""2016 county votes for public/h/2016.json from the MIT Election Lab's certified county returns
(countypres_2000-2016.csv), replacing an election-night count; every state is then fitted to its certified total.
python3 counties2016.py countypres_2000-2016.csv"""
import collections, csv, json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
F = f"{ROOT}/public/h/2016.json"
h = json.load(open(F))
c = collections.defaultdict(lambda: [0, 0, 0])
n = lambda x: float(x) if x not in ("NA", "") else 0
for r in csv.DictReader(open(sys.argv[1])):
    if r["year"] != "2016" or r["FIPS"] in ("NA", "") or r["state_po"] == "AK": continue
    f = r["FIPS"].zfill(5)
    if r["party"] == "democrat": c[f][0] += n(r["candidatevotes"])
    elif r["party"] == "republican": c[f][1] += n(r["candidatevotes"])
    c[f][2] = max(c[f][2], n(r["totalvotes"]))
hit = 0
for f in h:
    if c.get(f) and c[f][0] + c[f][1] > 0: h[f] = c[f]; hit += 1
US = json.loads(re.search(r"US_RESULTS[^=]*= (\{.*?\});\n", open(f"{ROOT}/src/data/usResults.ts").read()).group(1))["2016"]
POSTAL = {"AL": "01", "AK": "02", "AZ": "04", "AR": "05", "CA": "06", "CO": "08", "CT": "09", "DE": "10", "DC": "11", "FL": "12", "GA": "13", "HI": "15", "ID": "16", "IL": "17", "IN": "18", "IA": "19", "KS": "20", "KY": "21", "LA": "22", "ME": "23", "MD": "24", "MA": "25", "MI": "26", "MN": "27", "MS": "28", "MO": "29", "MT": "30", "NE": "31", "NV": "32", "NH": "33", "NJ": "34", "NM": "35", "NY": "36", "NC": "37", "ND": "38", "OH": "39", "OK": "40", "OR": "41", "PA": "42", "RI": "44", "SC": "45", "SD": "46", "TN": "47", "TX": "48", "UT": "49", "VT": "50", "VA": "51", "WA": "53", "WV": "54", "WI": "55", "WY": "56"}
for ab, x in US.items():
    cs = [f for f in h if f.startswith(POSTAL[ab])]
    s = [sum(h[f][k] for f in cs) for k in range(3)]
    want = [x["D"] * x["v"] / 100, x["R"] * x["v"] / 100, x["v"]]
    o, O = s[2] - s[0] - s[1], want[2] - want[0] - want[1]
    big = max(abs(s[k] / want[k] - 1) for k in range(3))
    if big > 0.02: print(ab, "scaled", [round(want[k] / s[k], 3) for k in range(3)])
    for f in cs:
        d, r, t = h[f]
        nd, nr = d * want[0] / s[0], r * want[1] / s[1]
        h[f] = [nd, nr, nd + nr + max(0, t - d - r) * O / max(o, 1)]
json.dump({k: [round(v) for v in x] for k, x in sorted(h.items())}, open(F, "w"), separators=(",", ":"))
print(hit, "of", len(h), "counties from the certified returns")
