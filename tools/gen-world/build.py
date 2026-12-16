#!/usr/bin/env python3
"""The rest of the world for 3.6: every country not already on the map, split into its states or
provinces where they matter (tables.py), each with counties and precincts for drawing districts.

Inputs (see README.md): Natural Earth 10m admin-0, admin-1 and populated places, and geoBoundaries
gbOpen ADM1-ADM4 per country, in RAW (default /tmp/world).

Outputs:
  public/w/{bundle}.json   counties and precincts per place, in the shape of public/xd + public/p
  public/w/geo.json        each place's outline in longitude and latitude (globe and flat views)
  src/data/worldPlaces.ts  the places: names, people, leans, countries, bundles

Geometry is projected with Equal Earth (scale 2000, centre 12000,4000), so every place shares one
plane: d3.geoEqualEarth().scale(2000).translate([12000, 4000]). It sits well clear of the classic
map's coordinates, so nothing collides with the 3.5 places.
"""
import json, math, os, sys
from collections import defaultdict
import numpy as np
import shapely
from shapely import STRtree
from shapely.geometry import shape, mapping, Point, Polygon, MultiPolygon, box
from shapely.ops import unary_union

sys.path.insert(0, os.path.dirname(__file__))
from tables import SPLIT, PLACES, FR_OVERSEAS, LEAN, DEMO, GROW, MERGE, EXISTING, NAMES, EU

RAW = os.environ.get('RAW', '/tmp/world')
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
S, OX, OY = 2000.0, 12000.0, 4000.0
KM = 6371.0088 / S  # km per projected unit at the equator (Equal Earth is equal-area: unit² ≈ KM² km²)
ONLY = set(sys.argv[1:])

A1, A2, A3, A4 = 1.340264, -0.081106, 0.000893, 0.003796
M = math.sqrt(3) / 2


def ee(a):
    a = np.asarray(a, dtype=float)
    lam = np.radians(a[:, 0])
    phi = np.radians(np.clip(a[:, 1], -89.999, 89.999))
    th = np.arcsin(M * np.sin(phi))
    t2 = th * th
    t6 = t2 * t2 * t2
    x = lam * np.cos(th) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2)))
    y = th * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))
    return np.column_stack([OX + S * x, OY - S * y])


def ee_inv(a):
    a = np.asarray(a, dtype=float)
    x = (a[:, 0] - OX) / S
    y = (OY - a[:, 1]) / S
    th = y.copy()
    for _ in range(12):
        t2 = th * th
        t6 = t2 * t2 * t2
        fy = th * (A1 + A2 * t2 + t6 * (A3 + A4 * t2)) - y
        fpy = A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2)
        th = th - fy / fpy
    t2 = th * th
    t6 = t2 * t2 * t2
    lam = M * x * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2)) / np.cos(th)
    phi = np.arcsin(np.sin(th) / M)
    return np.column_stack([np.degrees(lam), np.degrees(phi)])


def unwrap(g):
    """Polygons that cross the antimeridian: carry the western half past 180° so the ring is continuous."""
    def fix(p):
        xs = np.asarray(p.exterior.coords)[:, 0]
        if xs.max() - xs.min() <= 180:
            return p
        sh = lambda c: np.column_stack([np.where(c[:, 0] < 0, c[:, 0] + 360, c[:, 0]), c[:, 1]])
        return Polygon(sh(np.asarray(p.exterior.coords)), [sh(np.asarray(r.coords)) for r in p.interiors])
    if g.geom_type == 'Polygon':
        return fix(g)
    if g.geom_type == 'MultiPolygon':
        return MultiPolygon([fix(p) for p in g.geoms])
    return g


def polys(g):
    if g is None or g.is_empty:
        return []
    if g.geom_type == 'Polygon':
        return [g]
    if g.geom_type in ('MultiPolygon', 'GeometryCollection'):
        out = []
        for p in g.geoms:
            out.extend(polys(p))
        return out
    return []


def clean(g):
    g = shapely.make_valid(g)
    ps = [p for p in polys(g) if p.area > 0]
    if not ps:
        return Polygon()
    return unary_union(ps) if len(ps) > 1 else ps[0]


def project(g):
    return clean(shapely.transform(unwrap(clean(g)), ee))


def load(name):
    with open(os.path.join(RAW, name)) as f:
        return json.load(f)['features']


def gb(iso, lvl):
    fn = os.path.join(RAW, 'gb', f'{iso}-ADM{lvl}.geojson')
    if not os.path.exists(fn):
        return None
    try:
        with open(fn) as f:
            return [x for x in json.load(f)['features'] if x.get('geometry')]
    except Exception:
        return None


def cname(s):
    s = str(s or 'Unnamed').strip()
    for suf in (' Voivodeship', ' Province', ' Municipality', ' District', ' County', ' Prefecture', ' Region', ' Oblast', ' Raion'):
        if s.endswith(suf) and len(s) > len(suf) + 2:
            s = s[: -len(suf)]
    return s


# ── countries ─────────────────────────────────────────────────────────────────────────────────────────
a0 = load('raw/ne_10m_admin_0_countries.geojson')
ne = {}
meta = {}
for f in a0:
    p = f['properties']
    a = p['ADM0_A3']
    g = shape(f['geometry'])
    tgt = MERGE.get(a, a) if a in MERGE else a
    if tgt is None:
        continue
    if tgt in ne:
        ne[tgt] = unary_union([ne[tgt], g])
    else:
        ne[tgt] = g
    if a == tgt:
        iso = p['ISO_A3_EH'] if p['ISO_A3_EH'] != '-99' else p['ISO_A3']
        if a == 'KOS':
            iso = 'XKX'
        if a == 'SDS':
            iso = 'SSD'
        meta[a] = dict(iso=iso, name=NAMES.get(iso, NAMES.get(a, p['NAME'])), pop=p['POP_EST'], cont=p['CONTINENT'], sub=p['SUBREGION'])
for a in MERGE:
    if MERGE[a] and a in meta and MERGE[a] in meta:
        meta[MERGE[a]]['pop'] += meta[a]['pop']

# Crimea and Sevastopol are Ukraine's (as the UN has it); Western Sahara is its own place
ukr1 = gb('UKR', 1)
crimea = unary_union([shape(f['geometry']) for f in ukr1 if f['properties']['shapeName'] in ('Autonomous Republic of Crimea', 'Sevastopol')])
crimea_ne = ne['RUS'].intersection(crimea.buffer(0.05))
ne['RUS'] = ne['RUS'].difference(crimea.buffer(0.05))
ne['UKR'] = unary_union([ne['UKR'], crimea_ne])
meta['RUS']['pop'] -= 2400000
meta['UKR']['pop'] += 2400000
if 'SAH' in ne:
    ne['MAR'] = ne['MAR'].difference(ne['SAH'])

countries = []
for a, m in meta.items():
    if a in EXISTING or m['pop'] < 10000 or a in MERGE:
        continue
    if ONLY and m['iso'] not in ONLY:
        continue
    countries.append(a)
countries.sort(key=lambda a: meta[a]['name'])
print(len(countries), 'countries', file=sys.stderr)

# cities: (projected point, people)
cities = []
for f in load('raw/ne_10m_populated_places_simple.geojson'):
    p = f['properties']
    pop = p.get('pop_max') or 0
    if pop < 20000:
        continue
    x, y = f['geometry']['coordinates'][:2]
    pt = ee(np.array([[x, y]]))[0]
    cities.append((Point(pt), float(pop)))
city_tree = STRtree([c[0] for c in cities])

a1 = load('raw/ne_10m_admin_1_states_provinces.geojson')


def assign_pieces(parent, kids):
    """Clip each kid to the parent; land the parent has that no kid covers joins the kid it touches most."""
    kids = [(n, g.intersection(parent)) for n, g in kids]
    kids = [(n, clean(g)) for n, g in kids]
    kids = [(n, g) for n, g in kids if not g.is_empty and g.area > 1e-6]
    if not kids:
        return []
    cover = unary_union([g for _, g in kids])
    gap = parent.difference(cover)
    if not gap.is_empty and gap.area > 1e-5:
        tree = STRtree([g for _, g in kids])
        add = defaultdict(list)
        for piece in polys(gap):
            if piece.area < 1e-5:
                continue
            near = tree.query(piece.buffer(0.3))
            best, bl = None, -1.0
            for i in near:
                l = kids[i][1].intersection(piece.buffer(0.3)).area
                if l > bl:
                    best, bl = i, l
            if best is None:
                best = int(tree.nearest(piece))
            add[best].append(piece)
        for i, ps in add.items():
            kids[i] = (kids[i][0], clean(unary_union([kids[i][1]] + ps)))
    return kids


def owner_of(geoms_tree, geoms, g):
    best, ba = None, 0.0
    for i in geoms_tree.query(g):
        a = geoms[i].intersection(g).area
        if a > ba:
            best, ba = i, a
    return best


def grid_split(g, k, name):
    """About k pieces of g, cut on a square grid."""
    if k <= 1:
        return [(name, g)]
    x0, y0, x1, y1 = g.bounds
    side = math.sqrt(g.area / k)
    out = []
    nx = max(1, math.ceil((x1 - x0) / side))
    ny = max(1, math.ceil((y1 - y0) / side))
    cells = [box(x0 + i * side, y0 + j * side, x0 + (i + 1) * side, y0 + (j + 1) * side) for i in range(nx) for j in range(ny)]
    for c in cells:
        piece = clean(g.intersection(c))
        if piece.is_empty or piece.area < side * side * 0.02:
            continue
        out.append(piece)
    if not out:
        return [(name, g)]
    # slivers join a neighbour so every piece is a fair size
    out.sort(key=lambda p: -p.area)
    big = [p for p in out if p.area >= side * side * 0.25] or out[:1]
    small = [p for p in out if p.area < side * side * 0.25 and p not in big]
    for s in small:
        j = min(range(len(big)), key=lambda i: big[i].distance(s))
        big[j] = clean(unary_union([big[j], s]))
    covered = unary_union(big)
    rest = g.difference(covered)
    for s in polys(rest):
        if s.area < 1e-6:
            continue
        j = min(range(len(big)), key=lambda i: big[i].distance(s))
        big[j] = clean(unary_union([big[j], s]))
    return [(f'{name} {i + 1}', p) for i, p in enumerate(big)]


def people(place_g, place_pop, precs):
    """Each precinct's people: a share of the place spread by area, the rest around its cities."""
    n = len(precs)
    areas = np.array([g.area for g in precs])
    near = city_tree.query(place_g)
    cs = [(cities[i][0], cities[i][1]) for i in near if place_g.contains(cities[i][0])]
    tot_c = sum(p for _, p in cs)
    rural = max(0.3, 1 - tot_c / max(place_pop, 1))
    w = rural * place_pop * areas / max(areas.sum(), 1e-12)
    if cs:
        urban = place_pop * (1 - rural)
        tree = STRtree(precs)
        for pt, cp in cs:
            r = (1.5 + 0.0135 * math.sqrt(cp)) / KM
            disc = pt.buffer(r, 16).intersection(place_g)
            if disc.is_empty:
                continue
            share = urban * cp / tot_c
            hits = []
            for i in tree.query(disc):
                a = precs[i].intersection(disc).area
                if a > 0:
                    hits.append((i, a))
            ta = sum(a for _, a in hits)
            if ta <= 0:
                i = int(tree.nearest(pt))
                w[i] += share
                continue
            for i, a in hits:
                w[i] += share * a / ta
    w = np.maximum(w, 0)
    if w.sum() <= 0:
        w = areas.copy()
    raw = place_pop * w / w.sum()
    base = np.floor(raw).astype(int)
    left = int(place_pop - base.sum())
    order = np.argsort(-(raw - base))
    for k in range(left):
        base[order[k % n]] += 1
    return base


def classify(pops, areas):
    dens = [p / max(a, 1e-9) for p, a in zip(pops, areas)]

    def wmed(vals, ws):
        o = sorted([(v, w) for v, w in zip(vals, ws) if w > 0])
        tot = sum(w for _, w in o)
        acc = 0
        for v, w in o:
            acc += w
            if acc >= tot / 2:
                return v
        return o[-1][0] if o else 0
    low0 = wmed(dens, areas)
    high = wmed(dens, pops)
    if high <= 0:
        return ['r'] * len(dens)
    low = high if low0 <= 0 else low0
    if high / low < 3.5:
        urban, sub = 0.8 * high, 0.35 * high
    else:
        urban = 0.5 * high
        sub = max(low * 4, math.sqrt(low * high))
        if sub > 0.8 * urban:
            sub = 0.45 * urban
    return ['u' if d >= urban else 's' if d >= sub else 'r' for d in dens]


def rings_of(g, tol=0.12):
    g = shapely.simplify(g, tol, preserve_topology=True)
    out = []
    for p in polys(g):
        for r in [p.exterior] + list(p.interiors):
            c = np.round(np.asarray(r.coords) * 10).astype(int)
            flat = []
            px = py = None
            for x, y in c:
                if x == px and y == py:
                    continue
                flat += [int(x), int(y)]
                px, py = x, y
            if len(flat) >= 4 and flat[0] == flat[-2] and flat[1] == flat[-1]:
                flat = flat[:-2]
            if len(flat) >= 6:
                out.append(flat)
    if not out:  # too small to survive simplifying: a tiny square on its centre
        c = g.representative_point()
        x, y = int(round(c.x * 10)), int(round(c.y * 10))
        out.append([x - 1, y - 1, x + 1, y - 1, x + 1, y + 1, x - 1, y + 1])
    return out


def adjacency(geoms):
    tree = STRtree(geoms)
    out = []
    for i, g in enumerate(geoms):
        later = sorted(int(j) for j in tree.query(g.buffer(0.08)) if j > i and geoms[j].distance(g) < 0.08)
        deltas, prev = [], i
        for j in later:
            deltas.append(j - prev)
            prev = j
        out.append(deltas)
    return out


def lonlat_geom(g, tol=0.01):
    gg = shapely.transform(g, ee_inv)
    gg = shapely.simplify(gg, tol, preserve_topology=True)
    ps = []
    for p in polys(gg):
        rings = []
        for r in [p.exterior] + list(p.interiors):
            c = np.round(np.asarray(r.coords), 3)
            pts = []
            for x, y in c:
                if pts and pts[-1] == [x, y]:
                    continue
                pts.append([float(x), float(y)])
            if len(pts) >= 4:
                rings.append(pts)
        if rings:
            ps.append(rings)
    if not ps:
        c = shapely.transform(g.representative_point(), ee_inv)
        x, y = round(c.x, 3), round(c.y, 3)
        ps = [[[[x - .01, y - .01], [x + .01, y - .01], [x + .01, y + .01], [x - .01, y + .01], [x - .01, y - .01]]]]
    return {'type': 'Polygon', 'coordinates': ps[0]} if len(ps) == 1 else {'type': 'MultiPolygon', 'coordinates': ps}


def unique(names):
    seen = defaultdict(int)
    out = []
    for n in names:
        seen[n] += 1
        out.append(n if seen[n] == 1 else f'{n} {seen[n]}')
    return out


def bundle_of(a):
    if a in SPLIT:
        return a.lower()
    c = meta[a]['cont']
    sub = meta[a]['sub']
    if c == 'Europe':
        return 'eu-w' if sub in ('Western Europe', 'Northern Europe') else 'eu-e'
    if c == 'Asia':
        return 'as-w' if sub in ('Western Asia', 'Central Asia', 'Southern Asia') else 'as-e'
    if c == 'Africa':
        return 'af-n' if sub in ('Northern Africa', 'Western Africa') else 'af-s'
    if c == 'South America':
        return 'sa'
    if c == 'Oceania':
        return 'oc'
    return 'na'


def grow_of(a):
    c, sub = meta[a]['cont'], meta[a]['sub']
    if sub in GROW:
        return sub
    return c if c in GROW else 'Asia'


def demo_of(a):
    c, sub = meta[a]['cont'], meta[a]['sub']
    return DEMO.get(sub) or DEMO.get(c) or DEMO['Asia']


def pos_of(lean):
    e = max(-2.5, min(2.5, round((0.5 - lean) * 16) / 2))
    dipl = max(-2, min(2, round(e) / 2))
    return [e, dipl, e]


places_out = []   # metadata for the TS module
geo_out = []      # lon/lat outlines
bundles = defaultdict(dict)

for a in countries:
    m = meta[a]
    iso = m['iso']
    O = project(ne[a])
    lean0 = LEAN.get(iso, LEAN.get(a, 0.45))
    if a in SPLIT:
        pl, cl, prl = SPLIT[a]
        table = PLACES[a]
        src = []
        if pl == 'ne':
            for f in a1:
                if f['properties']['adm0_a3'] == a:
                    src.append((f['properties']['name'], shape(f['geometry'])))
        else:
            for f in gb(iso, pl):
                src.append((f['properties']['shapeName'], shape(f['geometry'])))
        kids = []
        for n, g in src:
            if n not in table:
                if n in ('Other Territories', 'Taiwan Province'):
                    continue
                raise SystemExit(f'{a}: no table entry for {n!r}')
            kids.append((n, project(g)))
        if a == 'FRA':
            for f in a1:
                n = f['properties']['name']
                if f['properties']['adm0_a3'] == 'FRA' and n in FR_OVERSEAS:
                    kids.append((n, project(shape(f['geometry']))))
            table = {**table, **FR_OVERSEAS}
        missing = set(table) - {n for n, _ in kids}
        if missing:
            raise SystemExit(f'{a}: missing places {missing}')
        placed = assign_pieces(O, kids)
        plist = [(table[n][0], table[n][1], table[n][2] * 1000, max(0.05, min(0.95, lean0 + table[n][3])), g) for n, g in placed]
    else:
        pl, cl, prl = 0, 1, 2
        plist = [(iso, m['name'], m['pop'], lean0, O)]

    # counties and precincts, by country
    cfeat = gb(iso, cl) if cl else None
    pfeat = gb(iso, prl) if prl and prl != cl else None
    if pfeat and len(pfeat) > 9000:
        pfeat = None
    cgeo = [(cname(f['properties'].get('shapeName')), project(shape(f['geometry']))) for f in (cfeat or [])]
    cgeo = [(n, g) for n, g in cgeo if not g.is_empty]
    pgeo = [(cname(f['properties'].get('shapeName')), project(shape(f['geometry']))) for f in (pfeat or [])]
    pgeo = [(n, g) for n, g in pgeo if not g.is_empty]
    ptree_geoms = [p[4] for p in plist]
    ptree = STRtree(ptree_geoms)
    cby = defaultdict(list)
    for n, g in cgeo:
        o = owner_of(ptree, ptree_geoms, g)
        if o is not None:
            cby[o].append((n, g))
    country_pop = sum(p[2] for p in plist)
    pmax = max(50000, min(500000, country_pop / 1500))

    for pi, (pid, pname, ppop, plean, pg) in enumerate(plist):
        counties = assign_pieces(pg, cby.get(pi, [])) if cl != pl else []
        if not counties:
            counties = [(pname, pg)]
        cgs = [g for _, g in counties]
        ctree = STRtree(cgs)
        prec_by_c = defaultdict(list)
        if pgeo:
            for n, g in pgeo:
                if not g.intersects(pg):
                    continue
                o = owner_of(ctree, cgs, g)
                if o is not None:
                    prec_by_c[o].append((n, g))
        precs = []  # (name, county index, geometry)
        for ci, (cn, cg) in enumerate(counties):
            kids = assign_pieces(cg, prec_by_c.get(ci, [])) if prec_by_c.get(ci) else [(cn, cg)]
            for n, g in kids:
                precs.append((n, ci, g))
        # split the crowded ones
        pops = people(pg, ppop, [g for _, _, g in precs])
        if pops.max() > pmax:
            nxt = []
            for (n, ci, g), pp in zip(precs, pops):
                k = int(math.ceil(pp / pmax))
                for n2, g2 in grid_split(g, k, n):
                    nxt.append((n2, ci, g2))
            precs = nxt
            pops = people(pg, ppop, [g for _, _, g in precs])
        areas = [g.area for _, _, g in precs]
        kinds = classify(list(pops), areas)
        # a place's towns lean left of its countryside; the place as a whole keeps its own lean
        dens = np.log(np.maximum(np.array(pops) / np.maximum(np.array(areas), 1e-9), 1e-3))
        wts = np.maximum(np.array(pops, dtype=float), 1)
        mu = float((dens * wts).sum() / wts.sum())
        sd = float(math.sqrt(((dens - mu) ** 2 * wts).sum() / wts.sum())) or 1.0
        lean = np.clip(plean + 0.06 * (dens - mu) / max(sd, 0.5), plean - 0.15, plean + 0.15)
        lean = np.clip(lean + (plean - float((lean * wts).sum() / wts.sum())), 0.03, 0.97)
        names = unique([n for n, _, _ in precs])
        cnames = unique([n for n, _ in counties])
        u = []
        xdp = []
        for i, ((n, ci, g), pp) in enumerate(zip(precs, pops)):
            c = g.representative_point() if not g.centroid.within(g) else g.centroid
            ballots = max(1, round(int(pp) * 0.55))
            d = round(ballots * float(lean[i]), 1)
            u.append([round(c.x * 10, 1), round(c.y * 10, 1), round(g.area * 100, 2), int(pp), d, round(ballots - d, 1), ballots, ci, -1])
            xdp.append([names[i], ci, kinds[i], rings_of(g), [i]])
        xd = {'c': [[cnames[ci], rings_of(cg, 0.2)] for ci, (_, cg) in enumerate(counties)], 'p': xdp}
        pj = {'x': 1, 'c': cnames, 'n': names, 'u': u, 'a': adjacency([g for _, _, g in precs])}
        b = bundle_of(a)
        bundles[b][pid] = {'xd': xd, 'p': pj}
        ll = lonlat_geom(pg, 0.01 if a in SPLIT else 0.02)
        geo_out.append({'type': 'Feature', 'properties': {'abbr': pid}, 'geometry': ll})
        cen = shapely.transform(pg.representative_point(), ee_inv)
        places_out.append({
            'id': pid, 'name': pname, 'iso': iso, 'country': m['name'], 'pop': int(ppop), 'lean': round(float(plean), 3),
            'pos': pos_of(plean), 'imp': [2, 1.5, 2], 'demo': demo_of(a), 'grow': grow_of(a), 'bundle': b,
            'eu': iso in EU, 'cont': m['cont'], 'll': [round(cen.x, 2), round(cen.y, 2)], 'split': a in SPLIT,
        })
        print(f'{pid:5} {pname[:28]:28} {int(ppop):>11,} {len(counties):4} counties {len(precs):5} precincts', file=sys.stderr)

os.makedirs(os.path.join(ROOT, 'public/w'), exist_ok=True)
for b, d in bundles.items():
    with open(os.path.join(ROOT, 'public/w', f'{b}.json'), 'w') as f:
        json.dump(d, f, separators=(',', ':'))
if not ONLY:
    with open(os.path.join(ROOT, 'public/w/geo.json'), 'w') as f:
        json.dump({'type': 'FeatureCollection', 'features': geo_out}, f, separators=(',', ':'))
    with open(os.path.join(RAW, 'places.json'), 'w') as f:
        json.dump(places_out, f)
print('done', len(places_out), 'places', file=sys.stderr)
