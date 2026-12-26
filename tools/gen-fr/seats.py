"""France's 2024 constituencies for the map. Its voting units are cut along the constituencies' borders (so each is in
one), and the pieces are added after the units there were, so saved maps still mean what they did.

    python3 tools/gen-fr/seats.py circonscriptions-legislatives-p10.geojson \
        resultats-1er-tour-par-circonscription.csv resultats-2nd-tour-par-circonscription.csv

(tools/gen-cut does the cutting.) Writes public/w/fra.json (the cut units), public/w/frwk.json (each unit's constituency), public/w/seats-fr.json (their
outlines), src/data/frLegacy.ts (which unit each piece was cut from) and, via ../results/france.py, each
constituency's result. It always starts from the units as they were (BASE).

Constituencies: https://www.data.gouv.fr/datasets/contours-geographiques-des-circonscriptions-legislatives (Licence
Ouverte 2.0). Needs shapely 2.1 or later and pyproj."""
import json, os, sys
import shapely
from shapely.geometry import shape

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path[:0] = [os.path.join(ROOT, "tools/results"), os.path.join(ROOT, "tools/gen-cut")]
import france  # noqa: E402
from cut import cut  # noqa: E402

results = france.read_round(sys.argv[2])
seats = {}
for f in json.load(open(sys.argv[1]))["features"]:
    code = f["properties"]["codeCirconscription"]
    dept = {"ZA": "971", "ZB": "972", "ZC": "973", "ZD": "974", "ZM": "976"}.get(code[:2], code[:2])
    key = (dept.lstrip("0"), int(code[2:]))
    if key in results:
        seats[key] = {"ll": shapely.make_valid(shape(f["geometry"])), "name": f"{f['properties']['nomDepartement']} {int(code[2:])}", "reg": results[key]["reg"]}
assert len(seats) == 558, len(seats)
order = cut("fra", "fr", seats, lambda k: (k[0].zfill(3), k[1]))
france.constituencies(sys.argv[2], sys.argv[3], order)
