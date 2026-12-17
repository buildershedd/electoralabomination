#!/usr/bin/env python3
"""Cut the British parishes that straddle a 2024 constituency along its line (map numbering 3).

Run constituencies.mjs first: it puts the 650 constituencies (ONS "Westminster Parliamentary
Constituencies, July 2024", boundaries in /tmp/ukc/c{0,200,400,600}.json) into the map's own
units. This reads public/xd and public/p for EN CW SL WL NI as they were (numbering 2), cuts each
parish two constituencies each hold more than a tenth of (the rest goes to the biggest piece), and
cuts one more wherever a constituency would otherwise hold no precinct. A piece keeps its parish's
name, county and kind, and takes its share of the people and votes by area. Writes the new
public/xd, public/p and public/ukc.json (each precinct's constituency, by the most area), and
/tmp/wards/v3.json (each new precinct's old one, and the county counts) for src/data/biLegacy.ts.
Then run leans.py again, and copy public/ukc.json to public/w/ukwk.json."""
import json, sys
from shapely.geometry import Polygon, MultiPolygon
from shapely import STRtree, make_valid
from shapely.ops import unary_union
R = "/home/claude/electoralabomination/public/"
CON = json.load(open("/tmp/wards/con_mu.json"))
UKC = json.load(open(R + "ukc.json"))
NAT = {"EN": "E", "CW": "E", "SL": "S", "WL": "W", "NI": "N"}
NATKEY = {"EN": "EN", "CW": "EN", "SL": "SL", "WL": "WL", "NI": "NI"}
MIN_SHARE = 0.10

def polys(g):
    if g is None or g.is_empty: return []
    if g.geom_type == "Polygon": return [g]
    if hasattr(g, "geoms"): return [q for x in g.geoms for q in polys(x)]
    return []

def con_geom(c):
    ps = []
    for poly in c["polys"]:
        ps.append(make_valid(Polygon(poly[0], poly[1:])))
    return make_valid(unary_union(ps))

def prec_geom(rings):
    g = None
    for r in rings:
        pts = [(r[i], r[i + 1]) for i in range(0, len(r) - 1, 2)]
        if len(pts) < 3: continue
        p = make_valid(Polygon(pts))
        g = p if g is None else g.symmetric_difference(p)
    return make_valid(g) if g is not None else None

def flat_rings(g):
    out = []
    for q in polys(g):
        if q.area <= 0: continue
        for ring in [q.exterior] + list(q.interiors):
            cs = list(ring.coords)
            flat = []
            last = None
            for x, y in cs:
                pt = (round(x), round(y))
                if pt == last: continue
                flat += [pt[0], pt[1]]
                last = pt
            if len(flat) >= 6: out.append(flat)
    return out

report = {}
v2to3 = {}
new_assign = {}
for pid in ["EN", "CW", "SL", "WL", "NI"]:
    xd = json.load(open(R + f"xd/{pid}.json"))
    pu = json.load(open(R + f"p/{pid}.json"))
    cons = [c for c in CON if c["code"][0] == NAT[pid]]
    names = UKC["names"][NATKEY[pid]]
    cidx = {c["name"]: names.index(c["name"]) for c in cons}
    CG = [con_geom(c) for c in cons]
    tree = STRtree(CG)
    P = [prec_geom(row[3]) for row in xd["p"]]
    # each precinct's overlaps with the constituencies
    hits = []
    for i, g in enumerate(P):
        if g is None or g.is_empty or g.area <= 0:
            hits.append([]); continue
        hs = []
        for j in tree.query(g):
            a = CG[j].intersection(g).area
            if a > 0: hs.append((int(j), a))
        hs.sort(key=lambda h: -h[1])
        hits.append(hs)
    # split where two constituencies each hold a real share; then make sure every constituency
    # holds at least one precinct (a town inside one big unparished area)
    split = {}
    for i, hs in enumerate(hits):
        if not hs: continue
        big = [j for j, a in hs if a > MIN_SHARE * P[i].area]
        if len(big) >= 2: split[i] = big
    owner = {}
    for i, hs in enumerate(hits):
        if hs: owner[i] = split[i] if i in split else [hs[0][0]]
    held = {j for js in owner.values() for j in js}
    for j in range(len(cons)):
        if j in held: continue
        best = max(((i, a) for i, hs in enumerate(hits) for jj, a in hs if jj == j), key=lambda t: t[1], default=None)
        if not best: continue
        i = best[0]
        cur = split.get(i, [hits[i][0][0]])
        if j not in cur: split[i] = cur + [j]
        held.add(j)
    missing = [cons[j]["name"] for j in range(len(cons)) if j not in held]
    # the new precincts, county by county as before
    names_out, xrows, urows, parent, assign, counts = [], [], [], [], [], [0] * len(xd["c"])
    for i, row in enumerate(xd["p"]):
        u = pu["u"][i]
        if i in split:
            g = P[i]
            pieces = [[j, CG[j].intersection(g)] for j in split[i]]
            rest = g.difference(unary_union([p for _, p in pieces]))
            k = max(range(len(pieces)), key=lambda t: pieces[t][1].area)
            pieces[k][1] = unary_union([pieces[k][1], rest])
            tot = sum(p.area for _, p in pieces)
            for j, pg in pieces:
                rings = flat_rings(pg)
                if not rings or pg.area <= 0: continue
                f = pg.area / tot
                c = pg.representative_point() if not pg.centroid.within(pg) else pg.centroid
                newi = len(xrows)
                xrows.append([row[0], row[1], row[2], rings, [newi]])
                urows.append([round(c.x, 1), round(c.y, 1), round(u[2] * f, 2), round(u[3] * f), round(u[4] * f, 1), round(u[5] * f, 1), round(u[6] * f, 1), u[7], -1])
                names_out.append(pu["n"][i])
                parent.append(i)
                assign.append(cidx[cons[j]["name"]])
                counts[row[1]] += 1
        else:
            newi = len(xrows)
            xrows.append([row[0], row[1], row[2], row[3], [newi]])
            urows.append(u)
            names_out.append(pu["n"][i])
            parent.append(i)
            o = owner.get(i)
            assign.append(cidx[cons[o[0]]["name"]] if o else UKC["assign"][pid][i])
            counts[row[1]] += 1
    # neighbours: the old ones, carried to the pieces that touch them, and pieces of one parish
    kids = {}
    for ni, pi in enumerate(parent): kids.setdefault(pi, []).append(ni)
    G3 = [prec_geom(r[3]) for r in xrows]
    old_nb = [set() for _ in range(len(xd["p"]))]
    for i, row in enumerate(pu["a"]):
        j = i
        for dlt in row:
            j += dlt
            if j < len(old_nb): old_nb[i].add(j); old_nb[j].add(i)
    nb = [set() for _ in range(len(xrows))]
    def touch(a, b):
        ga, gb = G3[a], G3[b]
        if ga is None or gb is None: return True
        return ga.distance(gb) < 2.0
    for pi, ks in kids.items():
        for a in ks:
            for b in ks:
                if a < b and touch(a, b): nb[a].add(b); nb[b].add(a)
        for q in old_nb[pi]:
            for a in ks:
                for b in kids.get(q, []):
                    if a == b: continue
                    if (len(ks) == 1 and len(kids.get(q, [])) == 1) or touch(a, b): nb[a].add(b); nb[b].add(a)
    arows = []
    for i in range(len(xrows)):
        later = sorted(j for j in nb[i] if j > i)
        d, last = [], i
        for j in later: d.append(j - last); last = j
        arows.append(d)
    xd2 = {"c": xd["c"], "p": xrows}
    pu2 = dict(pu); pu2["n"] = names_out; pu2["u"] = urows; pu2["a"] = arows
    json.dump(xd2, open(R + f"xd/{pid}.json", "w"), separators=(",", ":"))
    json.dump(pu2, open(R + f"p/{pid}.json", "w"), separators=(",", ":"))
    v2to3[pid] = parent
    new_assign[pid] = assign
    report[pid] = {"before": len(xd["p"]), "after": len(xrows), "split": len(split), "constituencies": len(set(assign)), "of": len(cons), "missing": missing[:5], "counts": counts}
    print(pid, {k: v for k, v in report[pid].items() if k != "counts"}, flush=True)
UKC["assign"] = new_assign
json.dump(UKC, open(R + "ukc.json", "w"), separators=(",", ":"))
json.dump({"v2to3": v2to3, "counts": {k: v["counts"] for k, v in report.items()}}, open("/tmp/wards/v3.json", "w"))
