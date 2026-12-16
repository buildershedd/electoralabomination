#!/usr/bin/env python3
"""Add the 3.5 places to public/w/geo.json, so the globe and the flat map can draw every place in
longitude and latitude: the 50 states and DC from Natural Earth admin-1 (by postal code), and the
3.5 Expanded places from src/data/expandedGeo.json. Run after build.py."""
import json, os
import shapely
from shapely.geometry import shape, mapping
RAW = os.environ.get('RAW', '/tmp/world')
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
gp = os.path.join(ROOT, 'public/w/geo.json')
geo = json.load(open(gp))
world = [f for f in geo['features'] if f['properties'].get('w', 1)]
for f in world:
    f['properties']['w'] = 1

def rounded(g, tol):
    g = shapely.simplify(g, tol, preserve_topology=True)
    m = mapping(g)
    def r(c):
        return [round(c[0], 3), round(c[1], 3)]
    if m['type'] == 'Polygon':
        return {'type': 'Polygon', 'coordinates': [[r(c) for c in ring] for ring in m['coordinates']]}
    return {'type': 'MultiPolygon', 'coordinates': [[[r(c) for c in ring] for ring in poly] for poly in m['coordinates']]}

extra = []
for f in json.load(open(os.path.join(RAW, 'raw/ne_10m_admin_1_states_provinces.geojson')))['features']:
    p = f['properties']
    if p['adm0_a3'] != 'USA':
        continue
    extra.append({'type': 'Feature', 'properties': {'abbr': p['postal'], 'w': 0}, 'geometry': rounded(shape(f['geometry']), 0.02)})
for f in json.load(open(os.path.join(ROOT, 'src/data/expandedGeo.json')))['features']:
    extra.append({'type': 'Feature', 'properties': {'abbr': f['properties']['abbr'], 'w': 0}, 'geometry': rounded(shape(f['geometry']), 0.02)})
geo['features'] = world + extra
json.dump(geo, open(gp, 'w'), separators=(',', ':'))
print(len(world), 'world,', len(extra), 'more')
