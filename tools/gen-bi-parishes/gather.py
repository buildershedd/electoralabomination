# Gather the British Isles parishes (and equivalents) in lon/lat with a population weight.
import json, re
from shapely.geometry import shape, Point
from shapely.strtree import STRtree
from shapely.validation import make_valid

def title(s):
    s = re.sub(r"^Part of ", "", s.strip())
    return " ".join(w.capitalize() if w.isupper() or w.islower() else w for w in re.split(r"(\s+)", s.title() if s.isupper() else s)).strip()

out = {"EN": [], "CW": [], "WL": [], "SL": [], "NI": [], "IE": []}

# England & Wales: parishes and the unparished areas between them, Census 2021 people
ew = json.load(open("/tmp/bi/ew.geojson"))["features"]
pp = json.load(open("/tmp/bi/par_pop.json"))
lk = json.load(open("/tmp/bi/oa_par.json"))
utla = {}
for oa, (p, l, u) in lk.items():
    utla.setdefault(p, {}).setdefault(u, 0)
    utla[p][u] += 1
for f in ew:
    cd = f["properties"]["PARNCP22CD"]; nm = f["properties"]["PARNCP22NM"]
    u = max(utla[cd].items(), key=lambda kv: kv[1])[0] if cd in utla else None
    nation = "WL" if cd.startswith("W") else ("CW" if u in ("Cornwall", "Isles of Scilly") else "EN")
    out[nation].append({"name": nm, "geom": f["geometry"], "pop": pp.get(cd, 0), "hint": u})

def by_points(feats, pts, namekey, hintkey=None):
    geoms = [make_valid(shape(f["geometry"])) for f in feats]
    tree = STRtree(geoms)
    pops = [0.0] * len(feats)
    for lon, lat, w in pts:
        p = Point(lon, lat)
        hit = None
        for i in tree.query(p):
            if geoms[i].contains(p): hit = i; break
        if hit is None:
            i = tree.nearest(p); hit = int(i)
        pops[hit] += w
    return pops

# Scotland: the 871 civil parishes, people from the 2011 data zone centroids
sc = json.load(open("/tmp/bi/sc.geojson"))["features"]
sp = by_points(sc, json.load(open("/tmp/bi/dz.json")), "name")
for f, p in zip(sc, sp):
    out["SL"].append({"name": f["properties"]["name"], "geom": f["geometry"], "pop": p, "hint": None})

# Northern Ireland: no current civil-parish data is open, so its 462 wards (drawn to near-equal
# electorates inside each council), sharing out each council's 2021 census people
ni = json.load(open("/tmp/bi/ni_wards.geojson"))["features"]
lgd = {"Antrim and Newtownabbey": 145658, "Ards and North Down": 163659, "Armagh City, Banbridge and Craigavon": 218656,
       "Belfast": 345418, "Causeway Coast and Glens": 141746, "Derry City and Strabane": 150756, "Fermanagh and Omagh": 116812,
       "Lisburn and Castlereagh": 149106, "Mid and East Antrim": 138994, "Mid Ulster": 150293, "Newry, Mourne and Down": 182074}
count = {}
for f in ni: count[f["properties"]["LAD22NM"]] = count.get(f["properties"]["LAD22NM"], 0) + 1
for f in ni:
    l = f["properties"]["LAD22NM"]
    out["NI"].append({"name": f["properties"]["WD22NM"], "geom": f["geometry"], "pop": lgd[l] / count[l], "hint": l})

# Ireland: the civil parishes (each part in one county), people from the 2022 census electoral divisions
ie = [f for f in json.load(open("/tmp/bi/iep.geojson"))["features"] if f["geometry"]]
ip = by_points(ie, json.load(open("/tmp/bi/ie_edpts.json")), "ENG_NAME_VALUE")
for f, p in zip(ie, ip):
    out["IE"].append({"name": title(f["properties"]["ENG_NAME_VALUE"] or "Unnamed"), "geom": f["geometry"], "pop": p, "hint": None})

for k, v in out.items():
    print(k, len(v), round(sum(x["pop"] for x in v)), sum(1 for x in v if x["pop"] <= 0))
json.dump(out, open("/tmp/bi/bi_src.json", "w"))
