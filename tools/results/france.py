"""France, 30 June 2024, the first round: tools/results/fr.json (abroad.py takes it in) and src/data/abroad.ts, from
the Interior Ministry's definitive results by region (Licence Ouverte 2.0):

    python3 france.py resultats-definitifs-par-regions.csv
    https://www.data.gouv.fr/datasets/elections-legislatives-des-30-juin-et-7-juillet-2024-resultats-definitifs-du-1er-tour

The Ministry labels each candidate with a "nuance"; the parties here are the blocs they stood in. The deputies for
the French abroad and the overseas collectivities aren't in the regions, so they aren't counted."""
import collections, csv, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
BLOC = {"UG": "fr-nfp", "ENS": "fr-ens", "HOR": "fr-ens", "RN": "fr-rn", "UXD": "fr-rn", "LR": "fr-lr", "DVD": "fr-lr", "UDI": "fr-lr", "REC": "fr-rec"}
PLACES = {1: "FRGP", 2: "FRMQ", 3: "FRGF", 4: "FRRE", 6: "FRYT", 11: "FRIF", 24: "FRCV", 27: "FRBF", 28: "FRNO", 32: "FRHF",
          44: "FRGE", 52: "FRPL", 53: "FRBR", 75: "FRNA", 76: "FROC", 84: "FRAR", 93: "FRPA", 94: "FRCO"}
rows = list(csv.reader(open(sys.argv[1], encoding="utf-8-sig"), delimiter=";"))
head = rows[0]
at = [k for k, h in enumerate(head) if h.startswith("Nuance candidat")]
nat, places = collections.Counter(), collections.defaultdict(collections.Counter)
for r in rows[1:]:
    place = PLACES[int(r[0])]
    cast = int(r[head.index("Exprimés")])
    for k in at:
        if r[k]:
            party = BLOC.get(r[k], "fr-oth")
            places[place][party] += int(r[k + 1])
            nat[party] += int(r[k + 1])
    # (the Ministry's own file is a couple of votes out in one region)
    assert abs(sum(places[place].values()) - cast) < 10, (place, sum(places[place].values()), cast)
assert len(places) == 18
pct = lambda v: {k: round(100 * x / sum(v.values()), 2) for k, x in v.most_common() if round(100 * x / sum(v.values()), 2) > 0}
out = {"home": "fptp", "threshold": 0, "votes": sum(nat.values()), "national": pct(nat),
       "places": {k: {**pct(v), "v": sum(v.values())} for k, v in sorted(places.items())}}
print(sum(nat.values()), out["national"])
json.dump(out, open(f"{HERE}/fr.json", "w"), separators=(",", ":"), ensure_ascii=False)
ts = f"{HERE}/../../src/data/abroad.ts"
s = open(ts).read()
j = s.index("= ", s.index("export const ABROAD")) + 2
all_, end = json.JSONDecoder().raw_decode(s, j)
all_["fr"] = out
open(ts, "w").write(s[:j] + json.dumps(all_, separators=(",", ":"), ensure_ascii=False) + s[end:])
