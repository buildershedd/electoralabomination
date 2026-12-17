"""Cities, towns and roads for the flat and globe views, in longitude and latitude.

Natural Earth (public domain): populated places (10m, simple) and roads (10m). Writes
  public/w/places.json  {"c": [[lon100, lat100, name, popK, minZoom10, capital], ...]}
                        most important first; lon and lat in hundredths of a degree
  public/w/roads.json   {"r": [[class, minZoom10, lon, lat, dlon, dlat, ...], ...]}
                        thousandths of a degree, each point after the first as a step from the one
                        before; class 0 trunk, 1 major, 2 minor
min_zoom is Natural Earth's own: the web-map zoom from which a place or road is meant to be shown.

Run: RAW=/path/to/natural-earth python3 tools/gen-world/reference.py
(RAW holds ne_10m_populated_places_simple.geojson and ne_10m_roads.geojson, or raw/ under it)
"""
import json
import math
import os
import sys

RAW = os.environ.get("RAW", "/tmp/world")
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")


def find(name):
    for d in (RAW, os.path.join(RAW, "raw")):
        p = os.path.join(d, name)
        if os.path.exists(p):
            return p
    sys.exit(f"missing {name} under {RAW}")


def dp(pts, eps):
    """Douglas-Peucker in degrees (longitude scaled by the cosine of the latitude)."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a]
        bx, by = pts[b]
        c = math.cos(math.radians((ay + by) / 2))
        dx, dy = (bx - ax) * c, by - ay
        L = math.hypot(dx, dy)
        best, bi = -1.0, -1
        for i in range(a + 1, b):
            px, py = (pts[i][0] - ax) * c, pts[i][1] - ay
            d = abs(px * dy - py * dx) / L if L > 0 else math.hypot(px, py)
            if d > best:
                best, bi = d, i
        if best > eps:
            keep[bi] = True
            stack.append((a, bi))
            stack.append((bi, b))
    return [p for p, k in zip(pts, keep) if k]


# ── places ──
SKIP = {"Scientific station", "Meteorological Station", "Historic place"}
places = []
for f in json.load(open(find("ne_10m_populated_places_simple.geojson")))["features"]:
    p = f["properties"]
    if p["featurecla"] in SKIP or not p.get("name"):
        continue
    lon, lat = f["geometry"]["coordinates"][:2]
    pop = int(p.get("pop_max") or 0)
    cap = 1 if p.get("adm0cap") else 0
    mz = p.get("min_zoom") or 9
    places.append((mz, -pop, p["name"], round(lon * 100), round(lat * 100), round(pop / 1000), round(mz * 10), cap))
places.sort()
out = [[x[3], x[4], x[2], x[5], x[6], x[7]] for x in places]
with open(os.path.join(ROOT, "public/w/places.json"), "w") as fh:
    json.dump({"c": out}, fh, ensure_ascii=False, separators=(",", ":"))
print(len(out), "places", file=sys.stderr)

# ── roads ──
TRUNK = {"Major Highway", "Beltway"}
runs = []
npts = 0
for f in json.load(open(find("ne_10m_roads.geojson")))["features"]:
    p = f["properties"]
    ty = p.get("type") or ""
    if ty.startswith("Ferry") or ty == "Track":
        continue
    mz = p.get("min_zoom") or 8
    if mz <= 4.5 or (ty in TRUNK and mz <= 5.5):
        cls = 0
    elif mz <= 6.5 or ty in TRUNK:
        cls = 1
    else:
        cls = 2
    g = f["geometry"]
    lines = [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]
    for ln in lines:
        pts = dp([(x, y) for x, y, *_ in ln], 0.008)
        q = [(round(x * 1000), round(y * 1000)) for x, y in pts]
        flat = [cls, round(mz * 10), q[0][0], q[0][1]]
        for (x0, y0), (x1, y1) in zip(q, q[1:]):
            if x1 == x0 and y1 == y0:
                continue
            flat += [x1 - x0, y1 - y0]
        if len(flat) >= 6:
            runs.append(flat)
            npts += (len(flat) - 2) // 2
runs.sort(key=lambda r: (r[0], r[1]))
with open(os.path.join(ROOT, "public/w/roads.json"), "w") as fh:
    json.dump({"r": runs}, fh, separators=(",", ":"))
print(len(runs), "road runs,", npts, "points", file=sys.stderr)
