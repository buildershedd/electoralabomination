"""Delaware's and Vermont's 2012 president votes from MGGG (no other source has their precincts), written in the
form precincts-past.ts reads, so the same tool places and checks them.

python3 -I tools/results/mggg-2012.py <DE_precincts.shp> <VT_town_results.shp> <vtd_data clone> <out folder>
then: node --experimental-strip-types tools/results/precincts-past.ts <out folder> DE VT
Sources: github.com/mggg-states/DE-shapefiles, VT-shapefiles (Open Database License). Needs pyshp and pyproj."""
import csv, io, json, os, sys, zipfile

import shapefile
from pyproj import CRS, Transformer

de_shp, vt_shp, vtd, out = sys.argv[1:5]
county = json.load(open("public/h/2012.json"))
# (Vermont's counts are text, with thousands separators)
count = lambda v: round(float(str(v or 0).replace(",", "") or 0))

def inside(x, y, ring):
    hit = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit

def rings(g):
    return [r for p in ([g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]) for r in p]

# Delaware's file names no county: take the county of the 2020 voting district each precinct sits in
z = zipfile.ZipFile(os.path.join(vtd, "2020_VTD/DE", sorted(n for n in os.listdir(os.path.join(vtd, "2020_VTD/DE")) if n.startswith("Geojson_"))[-1]))
districts = [(f["properties"]["id"][:5], rings(f["geometry"])) for f in json.loads(z.read(next(n for n in z.namelist() if n.endswith(".geojson"))))["features"] if f["geometry"]]

def county_at(ring_list):
    ring = max(ring_list, key=len)
    xs, ys = [p[0] for p in ring], [p[1] for p in ring]
    # the middle, else points along the edge pulled a little inwards
    cx, cy = sum(xs) / len(xs), sum(ys) / len(ys)
    for x, y in [(cx, cy)] + [(cx + 0.9 * (p[0] - cx), cy + 0.9 * (p[1] - cy)) for p in ring[::7]]:
        for fips, rs in districts:
            if sum(inside(x, y, r) for r in rs) % 2:
                return fips
    return None

for st, path, total in (("DE", de_shp, None), ("VT", vt_shp, "TOTV12")):
    r = shapefile.Reader(path)
    to = Transformer.from_crs(CRS.from_wkt(open(path[:-4] + ".prj").read()), "EPSG:4326", always_xy=True)
    rows, features = [["GEOID20", "E_12_PRES_Total", "E_12_PRES_Dem", "E_12_PRES_Rep"]], []
    for i, sr in enumerate(r.iterShapeRecords()):
        p, g = sr.record.as_dict(), sr.shape.__geo_interface__
        move = lambda ring: [list(to.transform(*pt[:2])) for pt in ring]
        coords = [move(x) for x in g["coordinates"]] if g["type"] == "Polygon" else [[move(x) for x in poly] for poly in g["coordinates"]]
        g = {"type": g["type"], "coordinates": coords}
        fips = p["STATEFP10"] + p["COUNTYFP10"] if st == "VT" else county_at(rings(g))
        if not fips:
            continue
        d, rep = count(p["PRES12D"]), count(p["PRES12R"])
        h = county[fips]
        # where the file has no total, other candidates take the county's certified share
        all_ = count(p[total]) if total else round((d + rep) * h[2] / (h[0] + h[1]))
        key = f"{fips}{i:05d}"
        rows.append([key, max(all_, d + rep), d, rep])
        features.append({"type": "Feature", "properties": {"id": key}, "geometry": g})
    folder = os.path.join(out, "2020_VTD", st)
    os.makedirs(folder, exist_ok=True)
    text = io.StringIO()
    csv.writer(text).writerows(rows)
    with zipfile.ZipFile(f"{folder}/Election_Data_{st}.v1.zip", "w") as f:
        f.writestr("data.csv", text.getvalue())
    with zipfile.ZipFile(f"{folder}/Geojson_{st}.v1.zip", "w") as f:
        f.writestr("shapes.geojson", json.dumps({"type": "FeatureCollection", "features": features}))
    print(st, len(features), "of", len(r), "precincts")
