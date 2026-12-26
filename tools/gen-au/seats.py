"""Australia's 150 divisions (the 2025 election's) for the map, and their results. tools/gen-cut does the cutting:
public/w/aus.json (the cut units), auwk.json, seats-au.json and src/data/auLegacy.ts.

    python3 tools/gen-au/seats.py <folder of AUS_ELB_region.shp> <folder of the preference reports>

Boundaries: https://www.aec.gov.au/Electorates/files/2025/AUS-March-2025-esri.zip (Commonwealth of Australia
(Australian Electoral Commission), CC BY 4.0). Needs pyshp, pyproj, shapely 2.1 or later."""
import os, sys
import shapefile, shapely
from shapely.geometry import shape

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path[:0] = [os.path.join(ROOT, "tools/results"), os.path.join(ROOT, "tools/gen-cut")]
import australia  # noqa: E402
from cut import cut  # noqa: E402

votes, two = australia.read(sys.argv[2])
seats = {}
spelt = {n.lower(): n for n in votes}  # (the shapefile writes "Mcewen")
for r in shapefile.Reader(os.path.join(sys.argv[1], "AUS_ELB_region")).iterShapeRecords():
    name = spelt[r.record["Elect_div"].lower()]
    # (GDA94 is WGS84 to well within the map's precision; thinned, the coast being very fine)
    ll = shapely.make_valid(shapely.simplify(shapely.make_valid(shape(r.shape.__geo_interface__)), 0.001))
    seats[name] = {"ll": ll, "name": name, "reg": sum(votes[name].values())}
assert sorted(seats) == sorted(votes), set(seats) ^ set(votes)
order = cut("aus", "au", seats, lambda k: k)
import json  # noqa: E402

wk = json.load(open(os.path.join(ROOT, "public/w/auwk.json")))["assign"]
places = {order[c]: place for place, a in wk.items() for c in a}
australia.build(votes, two, order, places)
