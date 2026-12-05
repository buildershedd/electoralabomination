#!/usr/bin/env python3
"""Admin divisions for Expanded-US places, and a rural/suburban/urban class
for every precinct on the map.

Counties are level-1 divisions, precincts level-2 (geoBoundaries gbOpen).
Run tools/xd-project.mjs first: it fits each place's real map projection
(d3 geoAlbers beside the US, geoMercator in the inset boxes) and simplifies
with mapshaper, keeping shared borders shared. This script reads its output
(<gb>/proj/*.json, already in map units) and does no simplifying of its own.
Canada's provinces use StatCan economic regions (gb ADM2) and census
subdivisions (gb ADM3). Greenland has no ADM2, so each municipality is both.
American Samoa and the US Virgin Islands are not in gbOpen; their shapes are
the TIGER units already in public/g. Votes stay on the existing units: a
division is coloured by the units whose centres fall inside it. District plans
are not rebuilt.

Sources and licences (keep these if you regenerate):
  geoBoundaries gbOpen — OGL Canada 2.0 (CAN ADM2), ODbL (CAN ADM3, JPN ADM1,
  CUB), CC BY-SA 2.0 (JPN ADM2), CC BY 3.0 (KOR ADM2), CC BY 3.0 IGO (PRK,
  PHL, VEN ADM1), CC BY-SA 3.0 (GRL), public domain (KOR ADM1, PRI, GUM, MNP).
  Natural Earth is handled by tools/prep-reference.mjs (public domain).
"""
import json, os, sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GB = "/tmp/gb"
OUT = os.path.join(ROOT, "public", "xd")
# A precinct's class is the population-majority of the voting units inside it
# (urban wins a tie). US units, including AK, HI and DC, use people per
# map-unit²: urban ≥ 12000, suburban ≥ 900. Expanded places are relative:
# area-weighted median density is the low end, population-weighted median the
# high end. A tight spread has no fake rural majority.
EPS = 0.55

EXPANDED = ["AB","BC","MB","NB","NL","NS","ON","PE","QC","SK","NT","CU","PR","VE","KR","JP","GU","AS","GL","PH","KP"]
# American Samoa districts (Census FIPS), the level above its counties.
AS_DIST = {"60010": "Eastern", "60020": "Manu'a", "60030": "Rose Island", "60040": "Swains Island", "60050": "Western"}
# US Virgin Islands, inside the Puerto Rico place.
VI_DIST = {"78010": "St. Croix", "78020": "St. John", "78030": "St. Thomas"}

def clean(name):
    s = (name or "").replace("*", " ").replace("  ", " ").strip(" -")
    return " ".join(s.split()) or "Unnamed"

def pip(x, y, rings):
    inside = False
    for ring in rings:
        n = len(ring)
        if n < 3:
            continue
        j = n - 1
        for i in range(n):
            xi, yi = ring[i]
            xj, yj = ring[j]
            if (yi > y) != (yj > y):
                xint = (xj - xi) * (y - yi) / (yj - yi) + xi
                if x < xint:
                    inside = not inside
            j = i
    return inside

def bbox(rings):
    xs = [p[0] for r in rings for p in r]
    ys = [p[1] for r in rings for p in r]
    if not xs:
        return (0, 0, 0, 0)
    return (min(xs), min(ys), max(xs), max(ys))

def ring_area(r):
    a = 0.0
    for i in range(len(r)):
        x1, y1 = r[i]
        x2, y2 = r[(i + 1) % len(r)]
        a += x1 * y2 - x2 * y1
    return a / 2

def centroid(rings):
    best = None
    best_a = -1
    for r in rings:
        a = abs(ring_area(r))
        if a > best_a and len(r) >= 3:
            best_a = a
            best = r
    if not best:
        return None
    a = cx = cy = 0.0
    for i in range(len(best)):
        x1, y1 = best[i]
        x2, y2 = best[(i + 1) % len(best)]
        f = x1 * y2 - x2 * y1
        a += f
        cx += (x1 + x2) * f
        cy += (y1 + y2) * f
    if abs(a) < 1e-12:
        return (sum(p[0] for p in best) / len(best), sum(p[1] for p in best) / len(best))
    return (cx / (3 * a), cy / (3 * a))

def polys_area(rings):
    # even-odd is awkward; geojson's first ring of each polygon is the outer.
    # We store a flat list, outer then holes, so signed sum is the net area.
    return abs(sum(ring_area(r) for r in rings))

def dp(pts, eps):
    n = len(pts)
    if n < 3:
        return pts[:]
    keep = [False] * n
    keep[0] = keep[-1] = True
    stack = [(0, n - 1)]
    eps2 = eps * eps
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a]
        bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        den = dx * dx + dy * dy
        maxd = -1.0
        idx = -1
        for i in range(a + 1, b):
            px, py = pts[i]
            if den == 0:
                d2 = (px - ax) ** 2 + (py - ay) ** 2
            else:
                t = ((px - ax) * dx + (py - ay) * dy) / den
                if t < 0:
                    t = 0
                elif t > 1:
                    t = 1
                qx, qy = ax + t * dx, ay + t * dy
                d2 = (px - qx) ** 2 + (py - qy) ** 2
            if d2 > maxd:
                maxd = d2
                idx = i
        if idx >= 0 and maxd > eps2:
            keep[idx] = True
            stack.append((a, idx))
            stack.append((idx, b))
    return [pts[i] for i in range(n) if keep[i]]

def simplify(pts, eps=EPS):
    if len(pts) >= 2 and pts[0] == pts[-1]:
        pts = pts[:-1]
    if len(pts) < 3:
        return []
    # close it for the algorithm, then drop the repeat
    closed = pts + [pts[0]]
    out = dp(closed, eps)
    e = eps
    while len(out) > 72 and e < 6:
        e *= 1.7
        out = dp(closed, e)
    if out and out[0] == out[-1]:
        out = out[:-1]
    if len(out) < 3:
        # keep a coarse triangle of the original rather than nothing
        step = max(1, len(pts) // 3)
        out = [pts[0], pts[step], pts[min(2 * step, len(pts) - 1)]]
    return out

def geo_rings(geom):
    """Polygons, each a list of rings of (lon, lat)."""
    t = geom.get("type")
    c = geom.get("coordinates") or []
    if t == "Polygon":
        return [[[(p[0], p[1]) for p in ring] for ring in c]]
    if t == "MultiPolygon":
        return [[[(p[0], p[1]) for p in ring] for ring in poly] for poly in c]
    return []

def load_fc(path):
    """Divisions from tools/xd-project.mjs: projected to map units and assigned to a place."""
    name = os.path.basename(path).replace(".geojson", "")
    proj = os.path.join(os.path.dirname(path), "proj", f"{name}.json")
    print("  load", os.path.basename(proj), flush=True)
    feats = []
    for f in json.load(open(proj)):
        rings = [[(p[0], p[1]) for p in ring] for poly in f["polys"] for ring in poly]
        if not rings:
            continue
        feats.append({"name": clean(f["name"]), "place": f["place"], "rings": rings, "cen": tuple(f["cen"])})
    return feats

def decode_topo(path):
    topo = json.load(open(path))
    sc = topo["transform"]["scale"]
    tr = topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x += dx
            y += dy
            pts.append((x * sc[0] + tr[0], y * sc[1] + tr[1]))
        arcs.append(pts)
    def build(idxs):
        pts = []
        for i in idxs:
            a = arcs[i] if i >= 0 else list(reversed(arcs[~i]))
            pts.extend(a if not pts else a[1:])
        return pts
    geoms = []
    for g in topo["objects"]["p"]["geometries"]:
        rings = []
        arcs_ = g.get("arcs") or []
        if g["type"] == "Polygon":
            rings = [build(part) for part in arcs_]
        elif g["type"] == "MultiPolygon":
            for poly in arcs_:
                rings.extend(build(part) for part in poly)
        geoms.append(rings)
    return geoms

def outlines():
    geo = json.load(open(os.path.join(ROOT, "src/data/expandedGeo.json")))
    mp = json.load(open(os.path.join(ROOT, "src/data/expandedMap.json")))
    ll = {}
    for ft in geo["features"]:
        pid = ft["properties"]["abbr"]
        polys = geo_rings(ft["geometry"])
        flat = [ring for poly in polys for ring in poly]
        ll[pid] = flat
    xy = {}
    for p in mp["places"]:
        rings = []
        # each entry is one ring, flat x10,y10
        ring = []
        raw = p["rings"]
        # rings is a list of flat arrays
        for seq in raw:
            ring = [(seq[i] / 10, seq[i + 1] / 10) for i in range(0, len(seq), 2)]
            if len(ring) >= 3:
                rings.append(ring)
        xy[p["id"]] = rings
    places = {}
    for pid in EXPANDED:
        lb = bbox(ll[pid])
        xb = bbox(xy[pid])
        places[pid] = {"ll": ll[pid], "xy": xy[pid], "lb": lb, "xb": xb}
    return places

def make_proj(place):
    lon0, lat0, lon1, lat1 = place["lb"]
    x0, y0, x1, y1 = place["xb"]
    # guard a degenerate box (a speck)
    if abs(lon1 - lon0) < 1e-6:
        lon1 = lon0 + 1e-3
    if abs(lat1 - lat0) < 1e-6:
        lat1 = lat0 + 1e-3
    def proj(lon, lat):
        x = (lon - lon0) / (lon1 - lon0) * (x1 - x0) + x0
        y = (lat1 - lat) / (lat1 - lat0) * (y1 - y0) + y0
        return (x, y)
    return proj

def assign_place(feat, ids, places):
    lon, lat = feat["cen"]
    for pid in ids:
        if pip(lon, lat, places[pid]["ll"]):
            return pid
    best, bd = ids[0], 1e18
    for pid in ids:
        for ring in places[pid]["ll"]:
            for x, y in ring[::3]:
                d = (x - lon) ** 2 + (y - lat) ** 2
                if d < bd:
                    bd = d
                    best = pid
    return best

def project_polys(polys, proj):
    return [[proj(x, y) for x, y in ring] for poly in polys for ring in poly]

def quant(rings):
    """Map units ×10 as integers. The rings come simplified (tools/xd-project.mjs, topology-aware),
    so neighbours share their border points exactly; here only repeats left by rounding go."""
    out = []
    for ring in rings:
        flat = []
        last = None
        for x, y in ring:
            q = (int(round(x * 10)), int(round(y * 10)))
            if q == last:
                continue
            last = q
            flat.extend(q)
        if len(flat) >= 4 and flat[:2] == flat[-2:]:
            flat = flat[:-2]
        # drop a ring that collapsed to a point
        if len(set(zip(flat[0::2], flat[1::2]))) >= 3:
            out.append(flat)
    return out

def nearest(pt, items):
    x, y = pt
    best, bd = 0, 1e18
    for i, it in enumerate(items):
        cx, cy = it["cen"]
        # bbox reject
        b = it["bb"]
        dx = 0 if b[0] <= x <= b[2] else min(abs(x - b[0]), abs(x - b[2]))
        dy = 0 if b[1] <= y <= b[3] else min(abs(y - b[1]), abs(y - b[3]))
        if dx * dx + dy * dy >= bd:
            continue
        if pip(x, y, it["rings"]):
            return i
        d = (cx - x) ** 2 + (cy - y) ** 2
        if d < bd:
            bd = d
            best = i
    return best

def densities(pops, areas):
    return [p / a if p > 0 and a > 1e-6 else 0.0 for p, a in zip(pops, areas)]

def weighted_median(dens, weights):
    pairs = sorted((d, w) for d, w in zip(dens, weights) if d > 0 and w > 0)
    if not pairs:
        return 0.0
    half = sum(w for _, w in pairs) * 0.5
    acc = 0.0
    for d, w in pairs:
        acc += w
        if acc >= half:
            return d
    return pairs[-1][0]

def label_at(d, urban_cut, sub_cut):
    if d >= urban_cut:
        return "u"
    if d >= sub_cut:
        return "s"
    return "r"

def classify_units(pid, pops, areas):
    dens = densities(pops, areas)
    if pid not in EXPANDED:
        return [label_at(d, 12000, 900) for d in dens]
    low = weighted_median(dens, areas)
    high = weighted_median(dens, pops)
    if high <= 0:
        return ["r"] * len(dens)
    if low <= 0:
        low = high
    if high / low < 3.5:
        urban_cut, sub_cut = 0.8 * high, 0.35 * high
    else:
        urban_cut = 0.5 * high
        sub_cut = max(low * 4, (low * high) ** 0.5)
        if sub_cut > 0.8 * urban_cut:
            sub_cut = 0.45 * urban_cut
    return [label_at(d, urban_cut, sub_cut) for d in dens]

def majority_kind(labels, pops, members):
    w = {"r": 0.0, "s": 0.0, "u": 0.0}
    for i in members:
        if i < 0 or i >= len(labels) or not labels[i]:
            continue
        w[labels[i]] += pops[i] or 1
    best = max(w.values()) if w else 0
    if best <= 0:
        return "r"
    if w["u"] >= best:
        return "u"
    if w["s"] >= best:
        return "s"
    return "r"

def stamp_kinds(pid, precincts, units):
    """Class of each precinct: majority of its member units, not its own polygon."""
    labels = classify_units(pid, [u["pop"] for u in units], [u["area"] for u in units])
    n = max((u["i"] for u in units), default=-1) + 1
    lab = [""] * n
    pop_i = [0.0] * n
    for u, k in zip(units, labels):
        lab[u["i"]] = k
        pop_i[u["i"]] = u["pop"]
    kinds = []
    for p in precincts:
        k = majority_kind(lab, pop_i, p.get("units") or [])
        p["kind"] = k
        kinds.append(k)
    return kinds

def shares(labels, pops, areas):
    tp = sum(pops) or 1
    ta = sum(areas) or 1
    sp = {k: 0 for k in "rsu"}
    sa = {k: 0 for k in "rsu"}
    for lab, p, a in zip(labels, pops, areas):
        sp[lab] += p
        sa[lab] += a
    return "pop r/s/u {r:.0%} {s:.0%} {u:.0%}  area {R:.0%} {S:.0%} {U:.0%}".format(
        r=sp["r"] / tp, s=sp["s"] / tp, u=sp["u"] / tp, R=sa["r"] / ta, S=sa["s"] / ta, U=sa["u"] / ta
    )

def units_of(pid):
    raw = json.load(open(os.path.join(ROOT, "public", "p", f"{pid}.json")))
    rows = []
    for i, row in enumerate(raw["u"]):
        rows.append({
            "i": i,
            "x": row[0] / 10,
            "y": row[1] / 10,
            "area": row[2] / 100,
            "pop": row[3],
            "region": raw["c"][row[7]] if raw.get("c") else "",
            "name": (raw.get("n") or [""])[i] if raw.get("n") else "",
            "geom": row[8],
        })
    return rows

def index_items(items):
    for it in items:
        it["bb"] = bbox(it["rings"]) if it["rings"] else (0, 0, 0, 0)
        it["cen"] = centroid(it["rings"]) or ((it["bb"][0] + it["bb"][2]) / 2, (it["bb"][1] + it["bb"][3]) / 2)
        it["area"] = polys_area(it["rings"]) if it["rings"] else 0

def link_units(items, units):
    """Each unit index onto the precinct that contains its centre."""
    for it in items:
        it["units"] = []
        it["pop"] = 0
    if not items:
        return
    for u in units:
        j = nearest((u["x"], u["y"]), items)
        items[j]["units"].append(u["i"])
        items[j]["pop"] += u["pop"]
    # a division too small to hold a voting unit's centre (a reserve, a village) shows the result
    # of the unit nearest to it, so the map has no blank pieces (its people stay counted once)
    if units:
        for it in items:
            if it["units"]:
                continue
            cx, cy = it["cen"]
            best = min(units, key=lambda u: (u["x"] - cx) ** 2 + (u["y"] - cy) ** 2)
            it["units"].append(best["i"])

def write_place(pid, counties, precincts):
    """counties/precincts: name, rings (float map xy), and precincts have county idx."""
    obj_c = []
    for c in counties:
        obj_c.append([c["name"], quant(c["rings"])])
    obj_p = []
    for p in precincts:
        obj_p.append([p["name"], p["county"], p["kind"], quant(p["rings"]), p["units"]])
    path = os.path.join(OUT, f"{pid}.json")
    json.dump({"c": obj_c, "p": obj_p}, open(path, "w"), separators=(",", ":"), ensure_ascii=False)
    print(f"  {pid}: {len(obj_c)} counties, {len(obj_p)} precincts, {os.path.getsize(path)/1e6:.2f} MB", flush=True)

def from_boundaries(county_files, precinct_files, ids, places, extra_precincts=None):
    """Split country-level files across places. extra_precincts(pid) may append map-space precincts."""
    cfeats = []
    for f in county_files:
        cfeats.extend(load_fc(f))
    pfeats = []
    for f in precinct_files:
        pfeats.extend(load_fc(f))
    by_c = defaultdict(list)
    by_p = defaultdict(list)
    for ft in cfeats:
        by_c[ft["place"]].append(ft)
    for ft in pfeats:
        by_p[ft["place"]].append(ft)
    for pid in ids:
        counties = [{"name": ft["name"], "rings": ft["rings"]} for ft in by_c[pid]]
        precincts = [{"name": ft["name"], "rings": ft["rings"], "ll": ft["cen"]} for ft in by_p[pid]]
        if extra_precincts:
            extra_precincts(pid, counties, precincts)
        if not precincts and counties:
            # one level only: the county is also the precinct
            precincts = [{"name": c["name"], "rings": c["rings"], "county_name": c["name"]} for c in counties]
        index_items(counties)
        index_items(precincts)
        # parent county
        for p in precincts:
            if "county" in p:
                continue
            if "county_name" in p:
                p["county"] = next(i for i, c in enumerate(counties) if c["name"] == p["county_name"])
                continue
            j = nearest(p["cen"], counties) if counties else 0
            p["county"] = j
        units = units_of(pid)
        link_units(precincts, units)
        kinds = stamp_kinds(pid, precincts, units)
        print(f"  {pid} divisions {shares(kinds, [p['pop'] for p in precincts], [p['area'] for p in precincts])}")
        # city spot-check
        write_place(pid, counties, precincts)
        # settlement of the underlying units, returned to the caller
        yield pid, units, precincts

def topo_precincts(pid, dist_names, only_prefix=None):
    """Existing projected shapes. County = district name, precinct = unit name."""
    geoms = decode_topo(os.path.join(ROOT, "public", "g", f"{pid}.json"))
    units = units_of(pid)
    counties = []
    county_index = {}
    precincts = []
    for u in units:
        code = str(u["region"])
        if only_prefix and not code.startswith(only_prefix):
            continue
        name = dist_names.get(code, code)
        if name not in county_index:
            county_index[name] = len(counties)
            counties.append({"name": name, "rings": []})
        ci = county_index[name]
        rings = geoms[u["geom"]] if 0 <= u["geom"] < len(geoms) else []
        counties[ci]["rings"].extend(rings)
        precincts.append({"name": clean(u["name"]) or name, "rings": rings, "county": ci, "units": [u["i"]], "pop": u["pop"]})
    index_items(counties)
    index_items(precincts)
    kinds = stamp_kinds(pid, precincts, units)
    print(f"  {pid} divisions {shares(kinds, [p['pop'] for p in precincts], [p['area'] for p in precincts])}")
    return counties, precincts, units

def spotcheck(places):
    proj_pts = {
        "ON": (-79.38, 43.65, "Toronto"),
        "BC": (-123.12, 49.28, "Vancouver"),
        "QC": (-73.57, 45.50, "Montreal"),
        "JP": (139.69, 35.68, "Tokyo"),
        "KR": (126.98, 37.57, "Seoul"),
        "PH": (120.98, 14.60, "Manila"),
        "CU": (-82.37, 23.14, "Havana"),
        "VE": (-66.90, 10.48, "Caracas"),
        "GL": (-51.72, 64.18, "Nuuk"),
        "PR": (-66.11, 18.47, "San Juan"),
        "AB": (-114.07, 51.05, "Calgary"),
    }
    print("projection check (city inside the drawn land?):")
    for pid, (lon, lat, name) in proj_pts.items():
        proj = make_proj(places[pid])
        x, y = proj(lon, lat)
        inside = pip(x, y, places[pid]["xy"])
        print(f"  {name:12} {pid} ({x:.1f},{y:.1f}) {'IN' if inside else 'OUT'}")

def main():
    os.makedirs(OUT, exist_ok=True)
    places = None  # placement and projection happen in tools/xd-project.mjs
    # country files → places
    groups = [
        (["AB","BC","MB","NB","NL","NS","ON","PE","QC","SK","NT"], [f"{GB}/CAN-ADM2.geojson"], [f"{GB}/CAN-ADM3.geojson"]),
        (["JP"], [f"{GB}/JPN-ADM1.geojson"], [f"{GB}/JPN-ADM2.geojson"]),
        (["KR"], [f"{GB}/KOR-ADM1.geojson"], [f"{GB}/KOR-ADM2.geojson"]),
        (["KP"], [f"{GB}/PRK-ADM1.geojson"], [f"{GB}/PRK-ADM2.geojson"]),
        (["PH"], [f"{GB}/PHL-ADM1.geojson"], [f"{GB}/PHL-ADM2.geojson"]),
        (["CU"], [f"{GB}/CUB-ADM1.geojson"], [f"{GB}/CUB-ADM2.geojson"]),
        (["VE"], [f"{GB}/VEN-ADM1.geojson"], [f"{GB}/VEN-ADM2.geojson"]),
        (["GL"], [f"{GB}/GRL-ADM1.geojson"], []),
    ]
    for ids, cf, pf in groups:
        print("group", ids[0] if len(ids) == 1 else "CAN", flush=True)
        list(from_boundaries(cf, pf, ids, places))
    # Guam + Northern Marianas: villages under one Guam county, four island counties
    print("group GU", flush=True)
    def gu_extra(pid, counties, precincts):
        return
    # build manually
    gum = load_fc(f"{GB}/GUM-ADM2.geojson")
    mnp = load_fc(f"{GB}/MNP-ADM2.geojson")
    counties = [{"name": "Guam", "rings": []}]
    precincts = []
    for ft in gum:
        rings = ft["rings"]
        counties[0]["rings"].extend(rings)
        precincts.append({"name": ft["name"], "rings": rings, "county": 0})
    for ft in mnp:
        rings = ft["rings"]
        counties.append({"name": ft["name"], "rings": rings})
        precincts.append({"name": ft["name"], "rings": [r[:] for r in rings], "county": len(counties) - 1})
    index_items(counties)
    index_items(precincts)
    units = units_of("GU")
    link_units(precincts, units)
    kinds = stamp_kinds("GU", precincts, units)
    print(f"  GU divisions {shares(kinds, [p['pop'] for p in precincts], [p['area'] for p in precincts])}")
    write_place("GU", counties, precincts)
    # Puerto Rico from gb, Virgin Islands from the shapes already on the map
    print("group PR", flush=True)
    list(from_boundaries([f"{GB}/PRI-ADM2.geojson"], [f"{GB}/PRI-ADM3.geojson"], ["PR"], places))
    # graft VI onto the file just written
    pr = json.load(open(os.path.join(OUT, "PR.json")))
    vi_c, vi_p, vi_units = topo_precincts("PR", VI_DIST, only_prefix="78")
    base_c = len(pr["c"])
    for c in vi_c:
        pr["c"].append([c["name"], quant(c["rings"])])
    for p in vi_p:
        pr["p"].append([p["name"], base_c + p["county"], p["kind"], quant(p["rings"]), p["units"]])
    json.dump(pr, open(os.path.join(OUT, "PR.json"), "w"), separators=(",", ":"), ensure_ascii=False)
    print(f"  PR+VI: {len(pr['c'])} counties, {len(pr['p'])} precincts")
    # American Samoa from TIGER
    print("group AS", flush=True)
    c, p, u = topo_precincts("AS", AS_DIST)
    write_place("AS", c, p)
    # settlement for every unit file (the precincts the US map already draws,
    # and the underlying units of an expanded place)
    print("classifying every unit file", flush=True)
    settle = {}
    us_report = []
    for fn in sorted(os.listdir(os.path.join(ROOT, "public", "p"))):
        if not fn.endswith(".json"):
            continue
        pid = fn[:-5]
        raw = json.load(open(os.path.join(ROOT, "public", "p", fn)))
        pops = [row[3] for row in raw["u"]]
        areas = [row[2] / 100 for row in raw["u"]]
        labels = classify_units(pid, pops, areas)
        settle[pid] = "".join(labels)
        if pid in ("CA", "WY", "NY", "VT", "TX", "ON", "JP", "PR"):
            us_report.append(f"  units {pid:4} {shares(labels, pops, areas)}")
    json.dump(settle, open(os.path.join(ROOT, "public", "settle.json"), "w"), separators=(",", ":"))
    print("unit classes:")
    print("\n".join(us_report))
    print("settle", os.path.getsize(os.path.join(ROOT, "public", "settle.json")))
    # every expanded place got a file
    missing = [pid for pid in EXPANDED if not os.path.exists(os.path.join(OUT, f"{pid}.json"))]
    if missing:
        print("MISSING", missing)
        sys.exit(1)
    print("done")

if __name__ == "__main__":
    main()
