"""Canada, 28 April 2025: tools/results/ca.json (abroad.py takes it in) from Elections Canada's Official Voting
Results, table 12 (candidates and their votes), and into src/data/abroad.ts.

    python3 canada.py table_tableau12.csv <riding numbers, in cawk.json's order>    (tools/gen-ca/seats.py runs it)
    https://www.elections.ca/res/rep/off/ovrGE45/62/data_donnees/table_tableau12.csv (Open Government Licence - Canada)

The map's "NT" is the Northern Territories: Yukon, the Northwest Territories and Nunavut together."""
import collections, csv, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
PARTIES = {"Libéral": "ca-lpc", "Conservateur": "ca-cpc", "Bloc Québécois": "ca-bq", "NPD-Nouveau Parti démocratique": "ca-ndp",
           "Parti Vert": "ca-gpc", "Parti populaire - PPC": "ca-ppc"}
PLACES = {"Alberta": "AB", "British Columbia": "BC", "Manitoba": "MB", "New Brunswick": "NB", "Newfoundland and Labrador": "NL",
          "Nova Scotia": "NS", "Ontario": "ON", "Prince Edward Island": "PE", "Quebec": "QC", "Saskatchewan": "SK", "Northwest Territories": "NT", "Yukon": "NT", "Nunavut": "NT"}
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
# each riding's result: ‰ by party, then its valid votes, the real winner kept ahead in a close race
IDS = [*PARTIES.values(), "ca-oth"]
def row(v):
    got = [round(1000 * v[p] / sum(v.values())) for p in IDS]
    first = IDS.index(max(IDS, key=lambda p: v[p]))
    second = max(x for i, x in enumerate(got) if i != first)
    # (by 0.4 points at least: balancing a province's ridings to its total moves the closest by about that)
    if got[first] < second + 4:
        got[first] = second + 4
    return got + [sum(v.values())]
seats = {"ids": IDS, "votes": {"CA": [row(ridings[n]) for n in sys.argv[2:]]}}
assert len(seats["votes"]["CA"]) == 343
json.dump({"election": out, "seats": seats}, open(f"{HERE}/ca.json", "w"), separators=(",", ":"), ensure_ascii=False)
ts = f"{HERE}/../../src/data/abroad.ts"
s = open(ts).read()
i = s.index("export const ABROAD")
j = s.index("= ", i) + 2
all_, end = json.JSONDecoder().raw_decode(s, j)
all_["ca"] = out
s = s[:j] + json.dumps(all_, separators=(",", ":"), ensure_ascii=False) + s[end:]
# (the type before it has an "=" of its own)
j = s.index('= {"', s.index("export const SEATS")) + 2
all_, end = json.JSONDecoder().raw_decode(s, j)
all_["ca"] = seats
open(ts, "w").write(s[:j] + json.dumps(all_, separators=(",", ":"), ensure_ascii=False) + s[end:])
