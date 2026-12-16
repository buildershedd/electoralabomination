import json, glob
from shapely.geometry import shape
from shapely.strtree import STRtree
from shapely.validation import make_valid

def overlay(targets, sources):
    """sources: list of (geom, pop). Returns pop per target, shared by overlapping area."""
    tg = [make_valid(shape(g)) for g in targets]
    tree = STRtree(tg)
    out = [0.0] * len(tg)
    lost = 0.0
    for g, w in sources:
        if not w: continue
        s = make_valid(shape(g))
        a = s.area
        if a <= 0: continue
        parts = []
        for i in tree.query(s):
            inter = tg[i].intersection(s).area
            if inter > 0: parts.append((int(i), inter))
        tot = sum(x for _, x in parts)
        if not parts:
            out[int(tree.nearest(s.representative_point()))] += w; continue
        for i, x in parts: out[i] += w * x / tot
    return out

src = json.load(open("/tmp/bi/bi_src.json"))
# Scotland: 2011 data zones
pop = {}
for f in glob.glob("/tmp/bi/dz_*.json"):
    for x in json.load(open(f))["features"]: pop[x["properties"]["datazone"]] = x["properties"]["respop2011"]
dz = []
for f in glob.glob("/tmp/bi/dzg_*.json"):
    for x in json.load(open(f))["features"]:
        if x["geometry"]: dz.append((x["geometry"], pop.get(x["properties"]["datazone"], 0)))
print("dz", len(dz), sum(w for _, w in dz))
sp = overlay([x["geom"] for x in src["SL"]], dz)
for x, p in zip(src["SL"], sp): x["pop"] = p
# Ireland: 2022 electoral divisions
cso = json.load(open("/tmp/bi/cso.json"))
size = cso["size"]; val = cso["value"]
eds = list(cso["dimension"]["C04167V04938"]["category"]["index"])
ai = list(cso["dimension"]["C03737V04485"]["category"]["index"]).index("AGET")
sb = list(cso["dimension"]["C03738V04487"]["category"]["index"]).index("B")
edpop = {}
for ei, g in enumerate(eds):
    idx = ((ai * size[3]) + sb) * size[4] + ei
    v = val[idx] if isinstance(val, list) else val.get(str(idx))
    edpop[g.replace("-", "").upper()] = v or 0
ed = []
for f in glob.glob("/tmp/bi/iedg_*.json"):
    for x in json.load(open(f))["features"]:
        if x["geometry"]: ed.append((x["geometry"], edpop.get(x["properties"]["GUID_"].upper(), 0)))
print("ed", len(ed), sum(w for _, w in ed))
ip = overlay([x["geom"] for x in src["IE"]], ed)
for x, p in zip(src["IE"], ip): x["pop"] = p
for k, v in src.items():
    print(k, len(v), round(sum(x["pop"] for x in v)), sum(1 for x in v if x["pop"] < 1))
json.dump(src, open("/tmp/bi/bi_src.json", "w"))
