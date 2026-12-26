"""Cut a country's voting units along its constituencies' borders, so each unit is in one. The pieces are added after
the units there were, so saved maps still mean what they did. Used by tools/gen-fr and tools/gen-au.
Needs shapely 2.1 or later and pyproj."""
import collections, json, os, subprocess
import shapely
from pyproj import Transformer
from shapely import STRtree
from shapely.geometry import Polygon
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BASE = "f43efa1"  # the last commit with every country's units uncut

# the map's own projection (Equal Earth, scale 2000, centre 12000, 4000), in tenths as the files hold it
SPHERE = "+proj=longlat +R=2000 +no_defs"
ee = Transformer.from_crs(SPHERE, "+proj=eqearth +R=2000 +units=m", always_xy=True)
back = Transformer.from_crs("+proj=eqearth +R=2000 +units=m", SPHERE, always_xy=True)
def to_map(lon, lat):
    x, y = ee.transform(lon, lat)
    return (x + 12000) * 10, (4000 - y) * 10

def areal(g):
    return unary_union([p for p in getattr(g, "geoms", [g]) if p.geom_type in ("Polygon", "MultiPolygon")])
def unit_geom(rings):
    rs = [list(zip(r[0::2], r[1::2])) for r in rings]
    sign = lambda r: sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:] + r[:1]))
    big = max(rs, key=lambda r: abs(sign(r)))
    outer = unary_union([shapely.make_valid(Polygon(r)) for r in rs if sign(r) * sign(big) > 0])
    holes = [shapely.make_valid(Polygon(r)) for r in rs if sign(r) * sign(big) < 0]
    return areal(outer.difference(unary_union(holes)) if holes else outer)



def cut(bundle, country, seats, rank):
    """seats: key → {"ll": land in longitude and latitude, "name", "reg": registered voters}; rank sorts the keys.
    Writes public/w/<bundle>.json (the cut units), <country>wk.json (each unit's constituency), seats-<country>.json
    (their outlines) and src/data/<country>Legacy.ts (which unit each piece was cut from).
    Returns the keys in the order the constituencies are numbered."""
    world = json.loads(subprocess.check_output(["git", "-C", ROOT, "show", f"{BASE}:public/w/{bundle}.json"]))
    def geom(row, u):
        g = unit_geom(row[3])
        # (a speck too small to have any area: a dot where it is)
        return g if g.area > 0 else shapely.Point(u[0] * 10, u[1] * 10).buffer(1)
    geoms = {pid: [geom(row, part["p"]["u"][i]) for i, row in enumerate(part["xd"]["p"])] for pid, part in world.items()}
    for pid, part in world.items():
        assert [row[4] for row in part["xd"]["p"]] == [[i] for i in range(len(part["p"]["u"]))], pid
    lands = {pid: unary_union(g) for pid, g in geoms.items()}
    for s in seats.values():
        s["g"] = areal(shapely.make_valid(shapely.transform(s["ll"], to_map, interleaved=False)))
    where = {k: max(lands, key=lambda p: lands[p].intersection(s["g"]).area) for k, s in seats.items()}

    order, wk, outlines, parents, n0 = [], {}, {}, {}, {}
    for pid, part in world.items():
        mine = sorted((k for k in seats if where[k] == pid), key=rank)
        if not mine:
            continue
        G, raw = geoms[pid], part["p"]
        n = len(G)
        tree = STRtree([seats[k]["g"] for k in mine])
        pieces = []  # (parent, constituency, geometry)
        for i, g in enumerate(G):
            over = {}
            for j in tree.query(g, predicate="intersects"):
                x = areal(g.intersection(seats[mine[j]]["g"]))
                if x.area > 0:
                    over[int(j)] = x
            if not over:
                over = {int(tree.nearest(g)): g}
            total = sum(x.area for x in over.values())
            keep = {j: x for j, x in over.items() if x.area >= 0.04 * total} or {max(over, key=lambda j: over[j].area): g}
            rest = areal(g.difference(unary_union(list(keep.values()))))
            extra = collections.defaultdict(list)
            for q in getattr(rest, "geoms", [rest]):  # coast and slivers no border takes: to the piece they touch most
                if q.is_empty:
                    continue
                b = q.buffer(1.5)
                extra[max(keep, key=lambda j: (keep[j].intersection(b).area, -keep[j].distance(q)))].append(q)
            for j, x in sorted(keep.items(), key=lambda kv: -kv[1].area):
                pieces.append((i, j, areal(unary_union([x, *extra[j]]))))
        # a constituency no unit reached takes the biggest slice anyone has of it
        for j, k in enumerate(mine):
            if not any(p[1] == j for p in pieces):
                i = max(range(n), key=lambda i: G[i].intersection(seats[k]["g"]).area)
                x = areal(G[i].intersection(seats[k]["g"]))
                at = next(a for a, p in enumerate(pieces) if p[0] == i)
                pieces[at] = (i, pieces[at][1], areal(pieces[at][2].difference(x)))
                pieces.append((i, j, x))
        # the first (biggest) piece keeps the unit's number
        first, later = {}, []
        for p in pieces:
            later.append(p) if p[0] in first else first.__setitem__(p[0], p)
        pieces = [first[i] for i in range(n)] + later
        # people: each unit's own, shared among its pieces so the constituencies come near their registered voters
        pop = [raw["u"][i][3] for i in range(n)]
        reg = [seats[k]["reg"] for k in mine]
        scale = sum(pop) / sum(reg)
        area = collections.Counter()
        for i, _, g in pieces:
            area[i] += g.area
        w = [pop[i] * g.area / area[i] for i, _, g in pieces]
        for _ in range(200):
            col = collections.Counter()
            for (i, j, _), v in zip(pieces, w):
                col[j] += v
            w = [v * reg[j] * scale / col[j] if col[j] else v for (_, j, _), v in zip(pieces, w)]
            row = collections.Counter()
            for (i, _, _), v in zip(pieces, w):
                row[i] += v
            w = [v * pop[i] / row[i] if row[i] else v for (i, _, _), v in zip(pieces, w)]
        old = [r[:] for r in raw["u"]]
        names, kinds = raw["n"][:], [r[2] for r in part["xd"]["p"]]
        counties = [r[1] for r in part["xd"]["p"]]
        units, rows, got, shapes = [], [], [], []
        for m, ((i, j, g), people) in enumerate(zip(pieces, w)):
            src = old[i]
            f = people / pop[i] if pop[i] else g.area / area[i]
            at = g.representative_point() if area[i] > g.area * 1.001 else None
            units.append([round(at.x / 10, 1) if at else src[0], round(at.y / 10, 1) if at else src[1], round(src[2] * g.area / area[i], 2),
                          round(people), round(src[4] * f, 1), round(src[5] * f, 1), round(src[6] * f), src[7], src[8]])
            rings = []
            for q in getattr(g, "geoms", [g]):
                for ring in [q.exterior, *q.interiors]:
                    flat = []
                    for x, y in list(ring.coords)[:-1]:
                        z = [round(x), round(y)]
                        if flat[-2:] != z:
                            flat += z
                    if len(flat) >= 6 and Polygon(list(zip(flat[0::2], flat[1::2]))).area > 1:
                        rings.append(flat)
            if not rings:  # too small to draw: a speck where it is
                x, y = (round(v) for v in g.representative_point().coords[0])
                rings = [[x, y, x + 1, y, x, y + 1]]
            rows.append([raw["n"][i], counties[i], kinds[i], rings, [m]])
            shapes.append(g)
            got.append(j)
        # neighbours: as before for whole units; a cut one's pieces against its old neighbours and each other
        was = [set() for _ in range(n)]
        for i, ds in enumerate(raw["a"]):
            j = i
            for d in ds:
                j += d
                if j < n:
                    was[i].add(j)
                    was[j].add(i)
        of = collections.defaultdict(list)
        for m, (i, _, _) in enumerate(pieces):
            of[i].append(m)
        nb = [set() for _ in pieces]
        for i in range(n):
            for m in of[i]:
                for k in [i, *was[i]]:
                    for o in of[k]:
                        if o != m and ((len(of[i]) == 1 and len(of[k]) == 1) or shapes[m].distance(shapes[o]) <= 1.5):
                            nb[m].add(o)
                            nb[o].add(m)
        adj = []
        for m, s in enumerate(nb):
            ds, last = [], m
            for o in sorted(o for o in s if o > m):
                ds.append(o - last)
                last = o
            adj.append(ds)
        part["p"] = {**raw, "u": units, "n": [raw["n"][i] for i, _, _ in pieces], "a": adj}
        part["xd"]["p"] = rows
        n0[pid], parents[pid] = n, [i for i, _, _ in pieces[n:]]
        base = len(order)
        order += mine
        wk[pid] = [base + j for j in got]

        # outlines, thinned together so neighbours keep one line between them
        shp = [seats[k]["ll"] for k in mine]
        thin = shapely.coverage_simplify(shp, 0.002)
        lines, out = [], []
        for j in dict.fromkeys(got):  # in the order the app numbers them: as they first come in the table
            polys = [p for p in getattr(thin[j], "geoms", [thin[j]]) if p.geom_type == "Polygon"]
            big = max(p.area for p in polys)
            seat = []
            for p in (p for p in polys if p.area >= min(big, 4e-4)):  # no islets
                p = orient(p, sign=-1.0)  # clockwise outside, as d3 reads a sphere
                rings = []
                for ring in [p.exterior, *(h for h in p.interiors if Polygon(h).area > 4e-4)]:
                    pts = []
                    for lon, lat in ring.coords:
                        q = (round(lon * 1000), round(lat * 1000))
                        if not pts or q != pts[-1]:
                            pts.append(q)
                    if len(pts) < 4:
                        continue
                    flat, last = [], (0, 0)
                    for q in pts:
                        flat += [q[0] - last[0], q[1] - last[1]]
                        last = q
                    rings.append([len(lines)])
                    lines.append(flat)
                if rings:
                    seat.append(rings)
            out.append(seat)
        outlines[pid] = {"n": len(lines), "a": lines, "s": out}
        print(pid, len(mine), "constituencies,", n, "units →", len(pieces))

    w_ = lambda p, x: json.dump(x, open(f"{ROOT}/{p}", "w"), separators=(",", ":"), ensure_ascii=False)
    w_(f"public/w/{bundle}.json", world)
    w_(f"public/w/{country}wk.json", {"names": [seats[k]["name"] for k in order], "assign": wk})
    w_(f"public/w/seats-{country}.json", outlines)
    open(f"{ROOT}/src/data/{country}Legacy.ts", "w").write(
        f"// Generated by tools/gen-{country}: the units as they were (`units`), and the unit each new piece was cut from.\n"
        f"const legacy: Record<string, {{ units: number; parent: number[] }}> = {json.dumps({p: {'units': n0[p], 'parent': parents[p]} for p in n0}, separators=(',', ':'))};\nexport default legacy;\n")
    assert len(order) == len(seats), (len(order), len(seats))
    return order
