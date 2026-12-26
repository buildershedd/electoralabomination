"""Canada's ridings for the map: which riding each voting unit is in (public/w/cawk.json), the ridings' outlines
(public/w/seats-ca.json) and each riding's 2025 result (tools/results/ca.json, via ../results/canada.py).

    node tools/gen-ca/units.mjs units.json
    python3 tools/gen-ca/seats.py units.json <folder of FED_CA_2025_EN.shp> table_tableau12.csv

Elections Canada, Open Government Licence - Canada:
  https://www.elections.ca/res/cir/mapsCorner/vector/FederalElectoralDistricts_2025_SHP.zip
Needs pyshp, pyproj, shapely 2.1 or later."""
import collections, json, os, subprocess, sys
import shapefile, shapely
from pyproj import CRS, Transformer
from shapely import STRtree
from shapely.geometry import Point, shape
from shapely.ops import transform, unary_union

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
units = json.load(open(sys.argv[1]))
src = os.path.join(sys.argv[2], "FED_CA_2025_EN")
PROVINCE = {"10": "NL", "11": "PE", "12": "NS", "13": "NB", "24": "QC", "35": "ON", "46": "MB", "47": "SK", "48": "AB", "59": "BC", "60": "NT", "61": "NT", "62": "NT"}
crs = CRS.from_wkt(open(src + ".prj").read())
to_m = Transformer.from_crs("EPSG:4269", crs, always_xy=True).transform
to_ll = Transformer.from_crs(crs, "EPSG:4269", always_xy=True).transform
parts, names = collections.defaultdict(list), {}
for r in shapefile.Reader(src, encoding="utf-8").iterShapeRecords():
    num = str(r.record["FED_NUM"])
    parts[num].append(shapely.make_valid(shape(r.shape.__geo_interface__)))
    names[num] = r.record["ED_NAMEE"]
# (the map's "NT" is the Northern Territories: Yukon (60), the Northwest Territories (61) and Nunavut (62))
ids = sorted(n for n in parts if n[:2] in PROVINCE)
geoms = [unary_union(parts[n]) for n in ids]
assert len(ids) == 343, len(ids)
assign = {}
for place in sorted(set(PROVINCE.values())):
    mine = [i for i, n in enumerate(ids) if PROVINCE[n[:2]] == place]
    tree = STRtree([geoms[i] for i in mine])
    pts = [Point(to_m(*ll)) for ll in units[place]]
    got = [None] * len(pts)
    for k, j in zip(*tree.query(pts, predicate="within")):
        got[k] = mine[j]
    for k, v in enumerate(got):  # just off the coast, or over a line
        if v is None:
            got[k] = mine[tree.nearest(pts[k])]
    held = collections.Counter(got)
    for i in mine:  # a riding too small to hold a unit's middle takes the nearest one that can be spared
        if not held[i]:
            at = geoms[i].representative_point()
            k = min((k for k in range(len(pts)) if held[got[k]] > 1), key=lambda k: at.distance(pts[k]))
            held[got[k]] -= 1; got[k] = i; held[i] = 1
            print("given a unit:", names[ids[i]])
    assign[place] = got
    print(place, len(mine), "ridings,", len(got), "units, fewest", min(held[i] for i in mine))
w = lambda p, x: json.dump(x, open(p, "w"), separators=(",", ":"), ensure_ascii=False)
w(f"{ROOT}/public/w/cawk.json", {"names": [names[n] for n in ids], "assign": assign})

# outlines: thinned together, so neighbours keep one line between them
thin = shapely.coverage_simplify(geoms, 250)
out = {}
for place, a in assign.items():
    lines, seats = [], []
    for i in dict.fromkeys(a):  # in the order the app numbers them: as they first come in the table
        polys = [p for p in getattr(thin[i], "geoms", [thin[i]]) if p.geom_type == "Polygon"]
        big = max(p.area for p in polys)
        keep = [p for p in polys if p.area >= min(big, 4e6)]  # no islets
        shp = []
        for p in keep:
            rings = []
            for ring in [p.exterior, *(h for h in p.interiors if shapely.Polygon(h).area > 4e6)]:
                pts = []
                for x, y in ring.coords:
                    lon, lat = to_ll(x, y)
                    q = (round(lon * 1000), round(lat * 1000))
                    if not pts or q != pts[-1]:
                        pts.append(q)
                if len(pts) < 4:
                    continue
                flat, last = [], (0, 0)
                for q in pts:
                    flat += [q[0] - last[0], q[1] - last[1]]
                    last = q
                rings.append([len(lines)])
                lines.append(flat)
            if rings:
                shp.append(rings)
        seats.append(shp)
    out[place] = {"n": len(lines), "a": lines, "s": seats}
w(f"{ROOT}/public/w/seats-ca.json", out)
subprocess.run([sys.executable, f"{ROOT}/tools/results/canada.py", sys.argv[3], *ids], check=True)
