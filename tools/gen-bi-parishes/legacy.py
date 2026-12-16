# Which old precinct each new parish sits in, and each county's parish count -> src/data/biLegacy.ts.
# Run from the repo root after build.mjs, with the old files still in /tmp/bi/oldxd.
import json, string
from shapely.geometry import Polygon, Point
from shapely.strtree import STRtree
DIG = string.digits + string.ascii_lowercase
enc = lambda a: "".join(DIG[v // 36] + DIG[v % 36] for v in a)
out = {"oldN": {}, "old": {}, "counts": {}}
for k in ["EN", "CW", "WL", "SL", "NI", "IE"]:
    oldxd = json.load(open(f"/tmp/bi/oldxd/{k}.json")); new = json.load(open(f"public/p/{k}.json"))
    polys, owner = [], []
    for j, p in enumerate(oldxd["p"]):
        for r in p[3]:
            pts = [(r[i] / 10, r[i + 1] / 10) for i in range(0, len(r), 2)]
            if len(pts) >= 3: polys.append(Polygon(pts).buffer(0)); owner.append(j)
    tree = STRtree(polys)
    first = {}
    for j, p in enumerate(oldxd["p"]): first.setdefault(p[1], j)
    res = []
    for r in new["u"]:
        pt = Point(r[0] / 10, r[1] / 10)
        hit = next((owner[i] for i in tree.query(pt) if polys[i].contains(pt) and oldxd["p"][owner[i]][1] == r[7]), None)
        if hit is None:
            near = [(polys[i].distance(pt), owner[i]) for i in tree.query(pt.buffer(5)) if oldxd["p"][owner[i]][1] == r[7]]
            hit = min(near)[1] if near else first.get(r[7], 0)
        res.append(hit)
    cnt = [0] * len(new["c"])
    for r in new["u"]: cnt[r[7]] += 1
    out["oldN"][k] = len(oldxd["p"]); out["old"][k] = enc(res); out["counts"][k] = cnt
open("src/data/biLegacy.ts", "w").write("// Generated for 3.6 by tools/gen-bi-parishes: how the British Isles' old precinct numbers map onto\n// the parishes. `old[place]` is, for each precinct today, the old precinct it sat in (two base-36\n// digits each); `counts[place]` is how many precincts each county has, in order.\nconst legacy = " + json.dumps(out, separators=(",", ":")) + ";\nexport default legacy;\n")
