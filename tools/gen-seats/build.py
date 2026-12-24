"""The real constituencies' outlines, for the maps of a whole country (public/w/seats-uk.json, -de, -jp, -kr).

  python3 tools/gen-seats/build.py <folder>     each place's constituencies traced from its precincts
  node --experimental-strip-types tools/gen-seats/project.ts <folder>   into longitude and latitude

(The second needs d3-geo: run it with the repository's node_modules.) Run both again when a country's precincts (xd/, w/deu.json)
or its constituency table (w/ukwk.json, dewk.json, jpwk.json, krwk.json) change.

Each place's precincts are painted on a fine grid by constituency, the gaps between them and a strip out over
the sea filled from the nearest one (the map clips them to the place's own coast), and the lines where two
constituencies meet are traced and thinned. Neighbours share their line, so no gap opens between them.
Constituencies are numbered as the app numbers them (state/geostore.ts): in the order they first come in the
place's table, or for Japan and South Korea, one place each, by the table's own numbers.
Needs numpy, scipy and opencv."""
import json, os, sys
import cv2, numpy as np
from scipy.ndimage import distance_transform_edt

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public")
load = lambda p: json.load(open(os.path.join(ROOT, p)))
# country: table, places (England's constituencies go on into Cornwall's), grid cells a map unit, strip and slack in cells
COUNTRIES = {
    "uk": ("w/ukwk.json", [["EN", "CW"], ["SL"], ["WL"], ["NI"]], 20, 30, 1.1),
    "de": ("w/dewk.json", None, 20, 30, 1.1),
    "jp": ("w/jpwk.json", [["JP"]], 30, 30, 1.0),
    "kr": ("w/krwk.json", [["KR"]], 30, 30, 1.0),
}
out_dir = sys.argv[1]
os.makedirs(out_dir, exist_ok=True)
deu = None


def precincts(id):
    global deu
    if id.startswith("DE"):
        deu = deu or load("w/deu.json")
        return deu[id]["xd"]["p"]
    return load(f"xd/{id}.json")["p"]


def thin(pts, tol):
    """Douglas and Peucker, on an open line."""
    p = np.asarray(pts, float)
    keep = np.zeros(len(p), bool)
    keep[0] = keep[-1] = True
    stack = [(0, len(p) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        d = p[b] - p[a]
        q = p[a + 1 : b] - p[a]
        n = np.hypot(*d)
        far = np.abs(d[0] * q[:, 1] - d[1] * q[:, 0]) / n if n else np.hypot(q[:, 0], q[:, 1])
        k = int(far.argmax())
        if far[k] > tol:
            k += a + 1
            keep[k] = True
            stack += [(a, k), (k, b)]
    return p[keep]


def trace(L):
    """Every line between two labels: (points as grid corners, label on its left, label on its right)."""
    H, W = L.shape
    # edges out of each corner: 0 right, 1 down (y grows down), 2 left, 3 up
    right = np.zeros((H + 1, W + 1), bool)
    down = np.zeros((H + 1, W + 1), bool)
    right[1:H, 0:W] = L[: H - 1] != L[1:]
    down[0:H, 1:W] = L[:, : W - 1] != L[:, 1:]
    deg = right.astype(int) + down
    deg[:, 1:] += right[:, :-1]
    deg[1:] += down[:-1]
    has = lambda y, x, d: right[y, x] if d == 0 else down[y, x] if d == 1 else (x > 0 and right[y, x - 1]) if d == 2 else (y > 0 and down[y - 1, x])
    step = [(0, 1), (1, 0), (0, -1), (-1, 0)]
    done = set()

    def sides(y, x, d):
        # the labels left and right of an edge walked in direction d
        if d == 0: return L[y - 1, x], L[y, x]
        if d == 2: return L[y, x - 1], L[y - 1, x - 1]
        if d == 1: return L[y, x], L[y, x - 1]
        return L[y - 1, x - 1], L[y - 1, x]

    def edge(y, x, d):
        return (y, x, d) if d < 2 else (y, x - 1, 0) if d == 2 else (y - 1, x, 1)

    def walk(y, x, d):
        lr = sides(y, x, d)
        pts = [(x, y)]
        while True:
            done.add(edge(y, x, d))
            y, x = y + step[d][0], x + step[d][1]
            pts.append((x, y))
            if deg[y, x] != 2 or (x, y) == pts[0]:
                return pts, int(lr[0]), int(lr[1])
            d = next(e for e in (d, (d + 1) % 4, (d + 3) % 4) if has(y, x, e))

    arcs = []
    for y, x in zip(*np.nonzero(deg > 2)):
        for d in range(4):
            if has(y, x, d) and edge(y, x, d) not in done:
                arcs.append(walk(y, x, d))
    # rings with no junction on them (a constituency inside another, an island)
    for grid, d in ((right, 0), (down, 1)):
        for y, x in zip(*np.nonzero(grid)):
            if (y, x, d) not in done:
                arcs.append(walk(y, x, d))
    return arcs


for name, (table, groups, res, strip, slack) in COUNTRIES.items():
    t = load(table)
    places = {}
    for ids in groups or [[i] for i in t["assign"]]:
        # (the table's own numbers where it holds one place)
        order, polys, xs, ys = ({c: c for c in range(len(t["names"]))} if ids[0] in ("JP", "KR") else {}), [], [], []
        for id in ids:
            seat = [order.setdefault(c, len(order)) for c in t["assign"][id]]
            for _, _, _, rings, units in precincts(id):
                got = [seat[u] for u in units]
                if not got:
                    continue
                s = max(set(got), key=got.count)
                rs = [np.asarray(r, float).reshape(-1, 2) / 10 for r in rings if len(r) >= 6]
                polys.append((s, rs))
                for r in rs:
                    xs += [r[:, 0].min(), r[:, 0].max()]
                    ys += [r[:, 1].min(), r[:, 1].max()]
        x0, y0 = min(xs) - (strip + 3) / res, min(ys) - (strip + 3) / res
        W, H = int((max(xs) - x0) * res) + strip + 4, int((max(ys) - y0) * res) + strip + 4
        L = np.full((H, W), -1, np.int32)
        area = [sum(abs(cv2.contourArea(r.astype(np.float32))) for r in rs) for _, rs in polys]
        # the biggest first, so a small precinct inside another isn't painted over
        for i in sorted(range(len(polys)), key=lambda i: -area[i]):
            s, rs = polys[i]
            for r in rs:
                q = np.round((r - [x0, y0]) * res * 16 - 8).astype(np.int32)
                cv2.fillPoly(L, [q.reshape(-1, 1, 2)], int(s), shift=4)
        d, near = distance_transform_edt(L < 0, return_indices=True)
        L = np.where(d <= strip, L[tuple(near)], -1).astype(np.int32)
        missing = set(range(len(order))) - set(np.unique(L).tolist())
        arcs = trace(L)
        lines, seats = [], [[] for _ in order]
        arcs.sort(key=lambda a: a[1] < 0 or a[2] < 0)
        inner = sum(a[1] >= 0 and a[2] >= 0 for a in arcs)
        for k, (pts, l, r) in enumerate(arcs):
            tol = slack if k < inner else 6
            if pts[0] == pts[-1]:
                far = max(range(len(pts)), key=lambda i: (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2)
                p = np.vstack([thin(pts[: far + 1], tol)[:-1], thin(pts[far:], tol)])
                if len(p) < 4:
                    p = np.asarray(pts, float)
            else:
                p = thin(pts, tol)
            lines.append([[round(x0 + x / res, 4), round(y0 + y / res, 4)] for x, y in p])
            # a ring keeps its constituency on the left: its arcs, end to start (~k: walked backwards)
            if l >= 0: seats[l].append((pts[0], pts[-1], k))
            if r >= 0: seats[r].append((pts[-1], pts[0], ~k))
        rings = []
        for own in seats:
            from_ = {}
            for a, b, k in own:
                from_.setdefault(a, []).append((b, k))
            got = []
            while from_:
                start = next(iter(from_))
                at, ring = start, []
                while True:
                    nxt = from_[at]
                    b, k = nxt.pop()
                    if not nxt:
                        del from_[at]
                    ring.append(k)
                    at = b
                    if at == start:
                        break
                got.append(ring)
            rings.append(got)
        places[ids[0]] = {"inner": inner, "arcs": lines, "seats": rings}
        print(name, ids[0], len(order), "constituencies", f"{W}x{H}", len(arcs), "arcs", sum(map(len, lines)), "points", "missing" if missing else "", missing or "")
    json.dump(places, open(os.path.join(out_dir, f"{name}.json"), "w"))
