"""County votes for public/h/<year>.json from the MIT Election Lab's certified county returns
(countypres_2000-2016.csv): 2000, 2008, 2012 and 2016. Every state is then fitted to its certified total.
python3 counties.py countypres_2000-2016.csv [year ...]

A county the returns don't have that year (Alaska's boroughs, which are never reported; Connecticut's planning
regions; Broomfield, Colorado, before 2001) votes as it did in 2016, moved by as much as its state was."""
import collections, csv, json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
POSTAL = {"AL": "01", "AK": "02", "AZ": "04", "AR": "05", "CA": "06", "CO": "08", "CT": "09", "DE": "10", "DC": "11", "FL": "12", "GA": "13", "HI": "15", "ID": "16", "IL": "17", "IN": "18", "IA": "19", "KS": "20", "KY": "21", "LA": "22", "ME": "23", "MD": "24", "MA": "25", "MI": "26", "MN": "27", "MS": "28", "MO": "29", "MT": "30", "NE": "31", "NV": "32", "NH": "33", "NJ": "34", "NM": "35", "NY": "36", "NC": "37", "ND": "38", "OH": "39", "OK": "40", "OR": "41", "PA": "42", "RI": "44", "SC": "45", "SD": "46", "TN": "47", "TX": "48", "UT": "49", "VT": "50", "VA": "51", "WA": "53", "WV": "54", "WI": "55", "WY": "56"}
# counties renamed or merged since, and Kansas City, which counts its own votes: most of it is in Jackson County
NOW = {"46113": "46102", "51515": "51019", "12025": "12086", "36000": "29095"}
US = json.loads(re.search(r"US_RESULTS[^=]*= (\{.*?\});\n", open(f"{ROOT}/src/data/usResults.ts").read()).group(1))
n = lambda x: float(x) if x not in ("NA", "") else 0
rows = list(csv.DictReader(open(sys.argv[1])))
h16 = {k: [float(v) for v in x] for k, x in json.load(open(f"{ROOT}/public/h/2016.json")).items()}
for year in sys.argv[2:] or ["2016", "2000", "2008", "2012"]:
    raw = collections.defaultdict(lambda: [0, 0, 0])
    for r in rows:
        if r["year"] != year or r["FIPS"] in ("NA", "") or r["state_po"] == "AK": continue
        f = r["FIPS"].zfill(5)
        if r["party"] == "democrat": raw[f][0] += n(r["candidatevotes"])
        elif r["party"] == "republican": raw[f][1] += n(r["candidatevotes"])
        raw[f][2] += n(r["candidatevotes"])  # (Virginia's `totalvotes` add a city to the county of the same name)
    c = collections.defaultdict(lambda: [0, 0, 0])
    for f, v in raw.items():
        for k in range(3): c[NOW.get(f, f)][k] += v[k]
    h, missing = {}, []
    for ab, x in US[year].items():
        cs = [f for f in h16 if f.startswith(POSTAL[ab])]
        want = [x["D"] * x["v"] / 100, x["R"] * x["v"] / 100, x["v"]]
        s16 = [sum(h16[f][k] for f in cs) for k in range(3)]
        for f in cs:
            if f in c and c[f][0] + c[f][1] > 0: h[f] = c[f]; continue
            missing.append(f)
            d, r, t = h16[f]
            T = t * want[2] / s16[2]
            h[f] = [T * max(0.01, d / t + want[0] / want[2] - s16[0] / s16[2]), T * max(0.01, r / t + want[1] / want[2] - s16[1] / s16[2]), T]
        s = [sum(h[f][k] for f in cs) for k in range(3)]
        o, O = s[2] - s[0] - s[1], want[2] - want[0] - want[1]
        if max(abs(s[k] / want[k] - 1) for k in range(3)) > 0.02: print(year, ab, "scaled", [round(want[k] / s[k], 3) for k in range(3)])
        for f in cs:
            d, r, t = h[f]
            nd, nr = d * want[0] / s[0], r * want[1] / s[1]
            h[f] = [nd, nr, nd + nr + max(0, t - d - r) * O / max(o, 1)]
    json.dump({k: [round(v) for v in x] for k, x in sorted(h.items())}, open(f"{ROOT}/public/h/{year}.json", "w"), separators=(",", ":"))
    print(year, len(h), "counties;", len(missing), "not in the returns:", [f for f in missing if f[:2] not in ("02", "09")], "| only in the returns:", [f for f in c if f not in h][:12])
