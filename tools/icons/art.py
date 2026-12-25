"""The app's mark, the arch over the word, drawn once for each platform's own style of icon.

Every function returns an SVG. The word is the one in the Mac's icon file (AppIcon.icon), so all of them share it.
"""
import math, os, re

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
WORD_SVG = os.path.join(ROOT, "mac", "ElectoralAbomination", "Resources", "AppIcon.icon", "Assets", "elab.svg")

# ── the mark's geometry ──
def _pieces():
    """the word's outlines: [(command, [(x, y)…])…] for each closed piece"""
    d = re.search(r' d="([^"]+)"', open(WORD_SVG).read())[1]
    out = []
    for sub in d.split("Z"):
        if not sub.strip():
            continue
        cmds = []
        for m in re.finditer(r"([MLC])([^MLC]*)", sub):
            n = [float(v) for v in re.findall(r"-?\d+\.?\d*", m[2])]
            cmds.append((m[1], list(zip(n[::2], n[1::2]))))
        out.append(cmds)
    return out

def _box(pieces):
    xs, ys = [], []
    for p in pieces:
        x0 = y0 = 0
        for c, pts in p:
            if c == "C":
                (x1, y1), (x2, y2), (x3, y3) = pts
                for i in range(1, 17):
                    t = i / 16
                    a, b, e, f = (1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3
                    xs.append(a * x0 + b * x1 + e * x2 + f * x3)
                    ys.append(a * y0 + b * y1 + e * y2 + f * y3)
            else:
                xs.append(pts[-1][0]); ys.append(pts[-1][1])
            x0, y0 = pts[-1]
    return min(xs), min(ys), max(xs), max(ys)

PIECES = _pieces()
WORD_BOX = _box(PIECES)
# the first letter alone, for the smallest sizes
E_PIECES = [p for p in PIECES if _box([p])[2] < WORD_BOX[0] + (WORD_BOX[2] - WORD_BOX[0]) * 0.27]
E_BOX = _box(E_PIECES)

def _n(v):
    return f"{v:.3f}".rstrip("0").rstrip(".")

def word(cx, cy, width, pieces=PIECES, box=WORD_BOX):
    """the word (or its first letter) centred on a point, as path data"""
    s = width / (box[2] - box[0])
    X = lambda x: _n(cx + (x - (box[0] + box[2]) / 2) * s)
    Y = lambda y: _n(cy + (y - (box[1] + box[3]) / 2) * s)
    return "".join("".join(c + " ".join(f"{X(x)} {Y(y)}" for x, y in pts) for c, pts in p) + "Z" for p in pieces)

def letter(cx, cy, width):
    return word(cx, cy, width, E_PIECES, E_BOX)

WORD_RATIO = (WORD_BOX[3] - WORD_BOX[1]) / (WORD_BOX[2] - WORD_BOX[0])
K = 0.5522847498

def arch(cx, base, R, r, corner=0, top=None):
    """a half ring standing on `base`, its feet's corners rounded"""
    c = corner
    yb = base - c
    ho, hi = (R if top is None else top) - c, (r if top is None else top - (R - r)) - c
    f = lambda *a: " ".join(_n(v) for v in a)
    L, Rr, l, rr = cx - R, cx + R, cx - r, cx + r
    d = f"M{f(L, yb)}C{f(L, yb - K * ho)} {f(cx - K * R, yb - ho)} {f(cx, yb - ho)}C{f(cx + K * R, yb - ho)} {f(Rr, yb - K * ho)} {f(Rr, yb)}"
    if c:
        d += f"C{f(Rr, yb + K * c)} {f(Rr - c + K * c, base)} {f(Rr - c, base)}L{f(rr + c, base)}C{f(rr + c - K * c, base)} {f(rr, yb + K * c)} {f(rr, yb)}"
    else:
        d += f"L{f(rr, yb)}"
    d += f"C{f(rr, yb - K * hi)} {f(cx + K * r, yb - hi)} {f(cx, yb - hi)}C{f(cx - K * r, yb - hi)} {f(l, yb - K * hi)} {f(l, yb)}"
    if c:
        d += f"C{f(l, yb + K * c)} {f(l - c + K * c, base)} {f(l - c, base)}L{f(L + c, base)}C{f(L + c - K * c, base)} {f(L, yb + K * c)} {f(L, yb)}"
    return d + "Z"

def sweep(d, dx, dy, clip=None):
    """the area an outline passes over when it moves by dx, dy: a shadow or a thickness as one plain shape (KDE's
    drawer of SVGs doesn't do masks). `clip`: x, y, width, height, corner radius"""
    from shapely.geometry import Polygon, box
    from shapely.ops import unary_union
    polys = []
    for sub in d.split("Z"):
        pts, x0, y0 = [], 0, 0
        for m in re.finditer(r"([MLC])([^MLC]*)", sub):
            n = [float(v) for v in re.findall(r"-?\d+\.?\d*", m[2])]
            q = list(zip(n[::2], n[1::2]))
            if m[1] == "C":
                for i in range(1, 13):
                    t = i / 12
                    a, b, e, f = (1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3
                    pts.append((a * x0 + b * q[0][0] + e * q[1][0] + f * q[2][0], a * y0 + b * q[0][1] + e * q[1][1] + f * q[2][1]))
            else:
                pts.append(q[-1])
            x0, y0 = q[-1]
        if len(pts) > 2:
            polys.append(pts)
    shape = Polygon()
    for q in polys:
        shape = shape.symmetric_difference(Polygon(q).buffer(0))
    parts = [shape]
    for q in polys:
        for (ax, ay), (bx, by) in zip(q, q[1:] + q[:1]):
            quad = Polygon([(ax, ay), (bx, by), (bx + dx, by + dy), (ax + dx, ay + dy)]).buffer(0)
            if quad.area > 0:
                parts.append(quad)
    out = unary_union(parts).buffer(0.002)
    if clip:
        x, y, w, h, c = clip
        out = out.intersection(box(x + c, y + c, x + w - c, y + h - c).buffer(c, quad_segs=16) if c else box(x, y, x + w, y + h))
    out = out.simplify(0.012)
    rings = [g for poly in (out.geoms if hasattr(out, "geoms") else [out]) for g in (poly.exterior, *poly.interiors)]
    return "".join("M" + "L".join(f"{x:.2f} {y:.2f}" for x, y in g.coords[:-1]) + "Z" for g in rings)

def svg(size, body, defs=""):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">'
            + (f"<defs>{defs}</defs>" if defs else "") + body + "</svg>\n")

def grad(id, x1, y1, x2, y2, stops, units="userSpaceOnUse"):
    st = "".join(f'<stop offset="{o}" stop-color="{c}"' + (f' stop-opacity="{a[0]}"' if a else "") + "/>" for o, c, *a in stops)
    return f'<linearGradient id="{id}" gradientUnits="{units}" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">{st}</linearGradient>'

# ── Android: an adaptive icon, two layers of 108 with the mark inside the middle 66 ──
ANDROID = dict(cx=54, base=57.4, R=24.6, r=11.8, corner=1.5, word=(54, 69.2, 31))
A_BG = ("#4a219b", "#1a0440")
A_ARCH = [(0, "#4d63ff"), (0.5, "#b23ee0"), (1, "#ff3b30")]
SPLASH = "#1a0440"
def android_paths():
    a = ANDROID
    return arch(a["cx"], a["base"], a["R"], a["r"], a["corner"]), word(*a["word"])

def android(cut="square"):
    """The layers together. The phone cuts an adaptive icon to its own shape (a circle, a squircle…), so the art is a
    plain square with nothing round behind the mark; `square` is the whole of it with its corners just taken off, for
    phones that don't cut. `circle` shows a launcher's cut, and `mark` is the mark alone."""
    ar, wd = android_paths()
    a = ANDROID
    shape = {"square": '<rect x="18" y="18" width="72" height="72" rx="6.5"/>', "circle": '<circle cx="54" cy="54" r="36"/>'}.get(cut, "")
    defs = (grad("bg", 0, 18, 0, 90, [(0, A_BG[0]), (1, A_BG[1])])
            + grad("ar", a["cx"] - a["R"], 0, a["cx"] + a["R"], 0, A_ARCH)
            + f'<clipPath id="m">{shape}</clipPath>')
    mark = f'<path d="{ar}" fill="url(#ar)"/><path d="{wd}" fill="#fff" fill-rule="evenodd"/>'
    if cut == "mark":
        return svg(108, mark, defs)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="18 18 72 72"><defs>{defs}</defs>'
            f'<g clip-path="url(#m)"><rect width="108" height="108" fill="url(#bg)"/>{mark}</g></svg>')

# ── Windows: Fluent's way, an object with no tile: folded layers, soft shadows between them ──
def windows(px):
    """256 units; at 32 pixels and under the card carries the first letter alone"""
    small = px <= 32
    if small:
        cx, base, R, r, c = 128, 160, 124, 56, 12
        card = (44, 124, 168, 124, 28)
        text = letter(128, 187, 78)
    else:
        cx, base, R, r, c = 128, 152, 124, 62, 12
        card = (30, 138, 196, 104, 24)
        text = word(128, 190, 146)
    x, y, w, h, rad = card
    # the arch as three folds: blue, violet and red, each lying on the next
    ring = arch(cx, base, R, r, c)
    def wedge(a0, a1):
        P = lambda a, q: f"{_n(cx - math.cos(math.radians(a)) * q)} {_n(base - math.sin(math.radians(a)) * q)}"
        q = R * 2
        return f"M{cx} {base}L{P(a0, q)}L{P((a0 + a1) / 2, q * 1.6)}L{P(a1, q)}Z"
    defs = (f'<clipPath id="ring"><path d="{ring}"/></clipPath>'
            + grad("b", cx - R, base, cx - R * 0.2, base - R, [(0, "#1b2fd8"), (0.55, "#3d5bff"), (1, "#6f8bff")])
            + grad("v", cx - R * 0.6, base - R * 0.6, cx + R * 0.6, base - R * 0.7, [(0, "#6a2be0"), (0.5, "#a03be8"), (1, "#c95cf0")])
            + grad("r", cx + R * 0.2, base - R, cx + R, base, [(0, "#ff6a5e"), (0.5, "#f0322b"), (1, "#c30f14")])
            + grad("card", 0, y, 0, y + h, [(0, "#5a2bb8"), (1, "#2a0a63")])
            + grad("edge", 0, y, 0, y + h, [(0, "#ffffff", 0.35), (0.3, "#ffffff", 0)])
            + '<filter id="s" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>'
            + '<filter id="s2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="9"/></filter>')
    fold = "" if px <= 24 else "1"
    sh = lambda a0, a1: f'<path d="{wedge(a0, a1)}" fill="#12003a" fill-opacity="0.55" filter="url(#s)"/>' if fold else ""
    body = (f'<g clip-path="url(#ring)">'
            f'<path d="{wedge(48, 132)}" fill="url(#v)"/>'
            f'{sh(-8, 60)}<path d="{wedge(-8, 58)}" fill="url(#b)"/>'
            f'{sh(120, 188)}<path d="{wedge(122, 188)}" fill="url(#r)"/>'
            f'<rect x="{x - 2}" y="{y - 1}" width="{w + 4}" height="{h}" rx="{rad}" fill="#12003a" fill-opacity="0.6" filter="url(#s2)"/></g>'
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rad}" fill="url(#card)"/>'
            f'<rect x="{x + 1}" y="{y + 1}" width="{w - 2}" height="{h - 2}" rx="{rad - 1}" fill="none" stroke="url(#edge)" stroke-width="2"/>'
            f'<path d="{text}" fill="#fff" fill-rule="evenodd"/>')
    return svg(256, body, defs)

# ── Windows 7: Aero's way, polished glass: a rounded arch with light along its top, a glossy plate, a shadow under it ──
def aero(px):
    small = px <= 32
    if small:
        cx, base, R, r, c = 128, 160, 122, 54, 10
        x, y, w, h, rad = 44, 122, 168, 122, 26
        text = letter(128, 185, 78)
    else:
        cx, base, R, r, c = 128, 150, 120, 58, 10
        x, y, w, h, rad = 30, 134, 196, 100, 22
        text = word(128, 185, 146)
    ring = arch(cx, base, R, r, c)
    q = r / R
    at = lambda t: round(q + (1 - q) * t, 4)
    radial = lambda id, stops: f'<radialGradient id="{id}" gradientUnits="userSpaceOnUse" cx="{cx}" cy="{base}" r="{R}">' + "".join(f'<stop offset="{at(t)}" stop-color="{col}" stop-opacity="{o}"/>' for t, col, o in stops) + "</radialGradient>"
    mid = y + h * 0.47
    defs = (grad("a", cx - R, 0, cx + R, 0, [(0, "#0a3fd6"), (0.22, "#2f6bff"), (0.5, "#9a35e6"), (0.78, "#ff3a34"), (1, "#c20812")])
            + radial("tube", [(0, "#05002a", 0.62), (0.16, "#05002a", 0.22), (0.4, "#ffffff", 0.16), (0.62, "#ffffff", 0.3), (0.84, "#05002a", 0.05), (1, "#05002a", 0.5)])
            + radial("shine", [(0.5, "#ffffff", 0), (0.6, "#ffffff", 0.75), (0.86, "#ffffff", 0.9), (0.93, "#ffffff", 0)])
            + grad("fade", 0, base - R, 0, base - R * 0.12, [(0, "#ffffff", 1), (0.55, "#ffffff", 0.42), (1, "#ffffff", 0)])
            + '<mask id="top" maskUnits="userSpaceOnUse" x="0" y="0" width="256" height="256"><rect width="256" height="256" fill="url(#fade)"/></mask>'
            + grad("p", 0, y, 0, y + h, [(0, "#8d62ea"), (0.47, "#5524b8"), (0.471, "#320c86"), (1, "#5a22c4")])
            + f'<radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="{cx}" cy="{y + h}" r="{w * 0.55}" gradientTransform="translate(0 {(y + h) * 0.5}) scale(1 0.5)"><stop offset="0" stop-color="#d9a6ff" stop-opacity="0.85"/><stop offset="1" stop-color="#d9a6ff" stop-opacity="0"/></radialGradient>'
            + grad("gl", 0, y, 0, mid, [(0, "#ffffff", 0.72), (1, "#ffffff", 0.16)])
            + f'<clipPath id="cp"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rad}"/></clipPath><clipPath id="cr"><path d="{ring}"/></clipPath>'
            + '<filter id="b3" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="3"/></filter>'
            + '<filter id="b7" x="-30%" y="-90%" width="160%" height="280%"><feGaussianBlur stdDeviation="6"/></filter>')
    thin = 3 if small else 2
    body = (f'<ellipse cx="{cx}" cy="{y + h + 3}" rx="{w * 0.5}" ry="7" fill="#000" fill-opacity="0.55" filter="url(#b7)"/>'
            f'<path d="{ring}" fill="url(#a)"/><path d="{ring}" fill="url(#tube)"/>'
            f'<path d="{ring}" fill="url(#shine)" mask="url(#top)"/>'
            f'<g clip-path="url(#cr)"><path d="{ring}" fill="none" stroke="#fff" stroke-opacity="0.45" stroke-width="{thin * 2.6}"/>'
            f'<rect x="{x - 3}" y="{y - 2}" width="{w + 6}" height="{h}" rx="{rad}" fill="#05002a" fill-opacity="0.75" filter="url(#b7)"/></g>'
            f'<path d="{ring}" fill="none" stroke="#12053f" stroke-opacity="0.8" stroke-width="{thin}"/>'
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rad}" fill="url(#p)"/>'
            f'<g clip-path="url(#cp)"><rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#glow)"/></g>'
            f'<path d="{text}" fill="#0c0233" fill-opacity="0.8" fill-rule="evenodd" filter="url(#b3)" transform="translate(0 2)"/>'
            f'<path d="{text}" fill="#fff" fill-rule="evenodd"/>'
            f'<g clip-path="url(#cp)"><path d="M{x} {y}h{w}v{mid - y - 8}q{-w / 2} 16 {-w} 0z" fill="url(#gl)" fill-opacity="{0.3 if px <= 24 else 0.62}"/></g>'
            f'<rect x="{x + thin}" y="{y + thin}" width="{w - 2 * thin}" height="{h - 2 * thin}" rx="{rad - thin}" fill="none" stroke="#fff" stroke-opacity="0.5" stroke-width="{thin}"/>'
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rad}" fill="none" stroke="#1a0752" stroke-width="{thin}"/>')
    return svg(256, body, defs)

# ── Breeze: KDE's flat tile: its palette, a hard bottom edge, long shadows down to the right ──
def breeze(px=48):
    """48 units; at 24 pixels and under the arch stands alone"""
    small = px <= 24
    cx, base, R, r = (24, 32.5, 17, 7) if small else (24, 26.5, 15, 7)
    ar = arch(cx, base, R, r, 0)
    wd = "" if small else word(24, 33.6, 21)
    def seg(a0, a1):
        P = lambda a, q: f"{_n(cx - math.cos(math.radians(a)) * q)} {_n(base - math.sin(math.radians(a)) * q)}"
        return f"M{P(a0, R)}A{R} {R} 0 0 1 {P(a1, R)}L{P(a1, r)}A{r} {r} 0 0 0 {P(a0, r)}Z"
    defs = (grad("t", 0, 44, 0, 4, [(0, "#4a2583"), (1, "#7d4fc4")])
            + grad("sh", 10, 10, 44, 44, [(0, "#1c0a38", 0.55), (1, "#1c0a38", 0.12)]))
    body = (f'<rect x="4" y="4" width="40" height="40" rx="3" fill="url(#t)"/>'
            f'<path d="{sweep(ar + wd, 40, 40, (4, 4, 40, 40, 3))}" fill="url(#sh)" fill-rule="evenodd"/>'
            f'<path d="M4 40v1a3 3 0 0 0 3 3h34a3 3 0 0 0 3-3v-1a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" fill="#1c0a38" fill-opacity="0.45"/>'
            f'<path d="M4 8V7a3 3 0 0 1 3-3h34a3 3 0 0 1 3 3v1a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3z" fill="#fcfcfc" fill-opacity="0.2"/>'
            f'<path d="{seg(0, 60)}" fill="#3daee9"/><path d="{seg(60, 120)}" fill="#b07ce8"/><path d="{seg(120, 180)}" fill="#da4453"/>'
            + (f'<path d="{wd}" fill="#fcfcfc" fill-rule="evenodd"/>' if wd else ""))
    return svg(48, body, defs)

# ── Adwaita: GNOME's: a block seen a little from above, in its palette, thick enough to pick up ──
def adwaita(px=128):
    """128 units; at 24 pixels and under the arch stands alone"""
    small = px <= 24
    cx, base, R, r = (64, 84, 44, 18) if small else (64, 65, 40, 18.5)
    ar = arch(cx, base, R, r, 3)
    wd = "" if small else word(64, 86.5, 60)
    lip = lambda d, fill, n: f'<path d="{sweep(d, 0, n)}" fill="{fill}" fill-rule="evenodd"/>'
    defs = (grad("face", 0, 8, 0, 112, [(0, "#613583"), (1, "#4f2a6e")])
            + grad("a", cx - R, 0, cx + R, 0, [(0, "#3584e4"), (0.5, "#a347ba"), (1, "#e01b24")])
            + grad("al", cx - R, 0, cx + R, 0, [(0, "#1a5fb4"), (0.5, "#613583"), (1, "#9b0f16")])
            + grad("lp", 12, 0, 116, 0, [(0, "#4b2966"), (0.05, "#2f1642"), (0.95, "#2f1642"), (1, "#4b2966")]))
    body = (f'<rect x="12" y="20" width="104" height="100" rx="10" fill="url(#lp)"/>'
            f'<rect x="12" y="10" width="104" height="104" rx="10" fill="url(#face)"/>'
            f'<path d="M12 20a10 10 0 0 1 10-10h84a10 10 0 0 1 10 10v1a10 10 0 0 0-10-10H22a10 10 0 0 0-10 10z" fill="#fff" fill-opacity="0.16"/>'
            + lip(ar, "url(#al)", 4) + f'<path d="{ar}" fill="url(#a)"/>'
            + (lip(wd, "#2f1642", 2) + f'<path d="{wd}" fill="#ffffff" fill-rule="evenodd"/>' if wd else ""))
    return svg(128, body, defs)

def symbolic():
    """16 units, one colour: what GNOME draws in its panel and lists (and Android 13's tinted icons do the same)"""
    return svg(16, f'<path d="{arch(8, 9, 7, 3, 0.6)}" fill="#2e3436"/><path d="{word(8, 12.7, 12)}" fill="#2e3436" fill-rule="evenodd"/>')
