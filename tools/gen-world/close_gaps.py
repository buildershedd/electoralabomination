#!/usr/bin/env python3
"""Close the thin gaps inside a place's outline in public/w/geo.json (run after geo_extra.py).

Some places are several source shapes put together (the "NT" place is Yukon, the Northwest
Territories and Nunavut), and where their edges don't quite meet a long sliver of sea shows through
the land on the flat and globe maps. Each place's polygons are joined into one shape, and any hole
left inside it that is thin (a sliver, not a lake) or tiny is filled.

Long straight edges (a border along a parallel, like 60°N) get a point every degree: d3 draws an
edge as a great circle, so a long one bows away from its neighbour's (which has more points) and
opens a lens of sea between them.

  python3 tools/gen-world/close_gaps.py [path to geo.json]
"""
import json, os, sys
import shapely
from shapely.geometry import shape, mapping, Polygon, MultiPolygon
from shapely.ops import unary_union

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
gp = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'public/w/geo.json')
geo = json.load(open(gp))


def sliver(ring):
    h = Polygon(ring)
    a = h.area
    # thin: perimeter² far above a round hole's (4π ≈ 12.6); tiny: under ~0.002 square degrees
    return a < 0.002 or h.length ** 2 / max(a, 1e-12) > 60


def r(c):
    return [round(c[0], 3), round(c[1], 3)]


fixed = 0
for f in geo['features']:
    g = shape(f['geometry'])
    u = unary_union([p.buffer(0) for p in getattr(g, 'geoms', [g])])
    polys = []
    filled = 0
    for p in getattr(u, 'geoms', [u]):
        keep = [ri for ri in p.interiors if not sliver(ri.coords)]
        filled += len(p.interiors) - len(keep)
        polys.append(Polygon(p.exterior.coords, [ri.coords for ri in keep]))
    out = shapely.segmentize(MultiPolygon(polys) if len(polys) > 1 else polys[0], 1.0)
    if not filled and len(polys) == len(getattr(g, 'geoms', [g])) and shapely.get_num_coordinates(out) == shapely.get_num_coordinates(g):
        continue
    fixed += 1
    m = mapping(out)
    if m['type'] == 'Polygon':
        f['geometry'] = {'type': 'Polygon', 'coordinates': [[r(c) for c in ring] for ring in m['coordinates']]}
    else:
        f['geometry'] = {'type': 'MultiPolygon', 'coordinates': [[[r(c) for c in ring] for ring in poly] for poly in m['coordinates']]}
json.dump(geo, open(gp, 'w'), separators=(',', ':'))
print(fixed, 'places joined or closed')
