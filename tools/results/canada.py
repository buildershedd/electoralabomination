"""Canada, 28 April 2025: tools/results/ca.json (abroad.py takes it in) from Elections Canada's Official Voting
Results, table 12 (candidates and their votes), and into src/data/abroad.ts.

    python3 canada.py table_tableau12.csv
    https://www.elections.ca/res/rep/off/ovrGE45/62/data_donnees/table_tableau12.csv (Open Government Licence - Canada)

Yukon and Nunavut aren't places on the map: they count in the national shares only."""
import collections, csv, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
PARTIES = {"Libéral": "ca-lpc", "Conservateur": "ca-cpc", "Bloc Québécois": "ca-bq", "NPD-Nouveau Parti démocratique": "ca-ndp",
           "Parti Vert": "ca-gpc", "Parti populaire - PPC": "ca-ppc"}
PLACES = {"Alberta": "AB", "British Columbia": "BC", "Manitoba": "MB", "New Brunswick": "NB", "Newfoundland and Labrador": "NL",
          "Nova Scotia": "NS", "Ontario": "ON", "Prince Edward Island": "PE", "Quebec": "QC", "Saskatchewan": "SK", "Northwest Territories": "NT"}
nat, places = collections.Counter(), collections.defaultdict(collections.Counter)
ridings = collections.defaultdict(collections.Counter)
for r in list(csv.reader(open(sys.argv[1], encoding="utf-8-sig")))[1:]:
    party = next((v for k, v in PARTIES.items() if r[3].endswith("/" + k) or r[3].endswith("/" + k + " ")), "ca-oth")
    n = int(r[6])
    nat[party] += n
    ridings[r[2]][party] += n
    place = PLACES.get(r[0].split("/")[0])
    if place:
        places[place][party] += n
won = collections.Counter(max(v, key=v.get) for v in ridings.values())
assert len(ridings) == 343 and won["ca-lpc"] > won["ca-cpc"], (len(ridings), won)
print(dict(won), sum(nat.values()))
pct = lambda v: {k: round(100 * x / sum(v.values()), 2) for k, x in v.most_common() if round(100 * x / sum(v.values()), 2) > 0}
out = {"home": "fptp", "threshold": 0, "votes": sum(nat.values()), "national": pct(nat),
       "places": {k: {**pct(v), "v": sum(v.values())} for k, v in sorted(places.items())}}
print(out["national"])
json.dump(out, open(f"{HERE}/ca.json", "w"), separators=(",", ":"), ensure_ascii=False)
ts = f"{HERE}/../../src/data/abroad.ts"
s = open(ts).read()
i = s.index("export const ABROAD")
j = s.index("= ", i) + 2
all_, end = json.JSONDecoder().raw_decode(s, j)
all_["ca"] = out
open(ts, "w").write(s[:j] + json.dumps(all_, separators=(",", ":"), ensure_ascii=False) + s[end:])
