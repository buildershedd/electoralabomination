#!/usr/bin/env python3
"""Packs the Aero theme's icons into public/icons/aero.css, which loads only while Aero is on.

    python3 tools/icons/aero_ui.py            writes the stylesheet
    python3 tools/icons/aero_ui.py --svg DIR  the drawn ones as files, to look at

Nearly all of them are existing icons of the Windows Vista and 7 years, in aero/ (aero/SOURCES.md says
whose). Drawn here are only the ones nobody had made: the decades' calendars, the House sizes, the
Capitol and the ballot box, in the manner of Windows 7: seen straight on, lit from the upper left, soft
gradients instead of outlines, a gloss on whatever would shine, a soft shadow under it. Letters are
outlines of Selawik (public/fonts, SIL OFL), since a picture in a stylesheet can't load a font.
"""
import base64
import math
import os
import re
import sys

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FOUND = os.path.join(ROOT, "tools/icons/aero")
FONT = {w: TTFont(os.path.join(ROOT, "public/fonts", f"Selawik-{w}.woff2")) for w in ("Regular", "Semibold", "Bold")}

BLUE = ("#d4eafc", "#6db1ee", "#2a74c9", "#144a8f")
RED = ("#fbc3b2", "#ec6b52", "#c42e1c", "#861509")


def n(v):
    s = f"{v:.2f}".rstrip("0").rstrip(".")
    return "0" if s in ("", "-0") else s


class Icon:
    def __init__(self, size=32):
        self.size, self.defs, self.body, self.k = size, [], [], 0

    def _def(self, s):
        self.k += 1
        self.defs.append(s.replace("ID", f"g{self.k}", 1))
        return f"url(#g{self.k})"

    def lg(self, *stops, a=(0, 0, 0, 1)):
        """a straight gradient over the shape: colours (or (offset, colour, opacity)), top to bottom unless `a` says"""
        return self._def(f'<linearGradient id="ID" x1="{n(a[0])}" y1="{n(a[1])}" x2="{n(a[2])}" y2="{n(a[3])}">{self._stops(stops)}</linearGradient>')

    def rg(self, *stops, c=(0.5, 0.5, 0.5), f=None):
        fx = f' fx="{n(f[0])}" fy="{n(f[1])}"' if f else ""
        return self._def(f'<radialGradient id="ID" cx="{n(c[0])}" cy="{n(c[1])}" r="{n(c[2])}"{fx}>{self._stops(stops)}</radialGradient>')

    @staticmethod
    def _stops(stops):
        out = []
        for i, s in enumerate(stops):
            o, c, op = s if isinstance(s, tuple) else (i / max(1, len(stops) - 1), s, 1)
            out.append(f'<stop offset="{n(o)}" stop-color="{c}"' + (f' stop-opacity="{n(op)}"' if op != 1 else "") + "/>")
        return "".join(out)

    def add(self, s):
        self.body.append(s)
        return self

    def path(self, d, fill="none", stroke=None, w=1, extra=""):
        s = f' stroke="{stroke}" stroke-width="{n(w)}"' if stroke else ""
        return self.add(f'<path d="{d}" fill="{fill}"{s}{extra}/>')

    def rect(self, x, y, w, h, fill, r=0, stroke=None, sw=1, extra=""):
        s = f' stroke="{stroke}" stroke-width="{n(sw)}"' if stroke else ""
        rr = f' rx="{n(r)}"' if r else ""
        return self.add(f'<rect x="{n(x)}" y="{n(y)}" width="{n(w)}" height="{n(h)}"{rr} fill="{fill}"{s}{extra}/>')

    def ell(self, cx, cy, rx, ry, fill, stroke=None, sw=1, extra=""):
        s = f' stroke="{stroke}" stroke-width="{n(sw)}"' if stroke else ""
        return self.add(f'<ellipse cx="{n(cx)}" cy="{n(cy)}" rx="{n(rx)}" ry="{n(ry)}" fill="{fill}"{s}{extra}/>')

    # ---- things that come up again and again ----
    def shadow(self, cx=16, cy=29.2, rx=13, ry=2.2, op=0.42):
        return self.ell(cx, cy, rx, ry, self.rg((0, "#0b1a2e", op), (0.55, "#0b1a2e", op * 0.45), (1, "#0b1a2e", 0)))

    def text(self, s, cx, base, h, fill, weight="Semibold", squeeze=1.0, stroke=None, sw=0):
        """a word as an outline: centred on cx, standing on `base`, its digits h high"""
        f = FONT[weight]
        gs, cmap, hmtx = f.getGlyphSet(), f.getBestCmap(), f["hmtx"]
        bp = BoundsPen(gs)
        gs[cmap[ord("0")]].draw(bp)
        k = h / bp.bounds[3]
        x = -sum(hmtx[cmap[ord(c)]][0] for c in s) * k * squeeze / 2 + cx
        d = []
        for c in s:
            g = cmap[ord(c)]
            p = SVGPathPen(gs, ntos=lambda v: n(v))
            gs[g].draw(TransformPen(p, (k * squeeze, 0, 0, -k, x, base)))
            d.append(p.getCommands())
            x += hmtx[g][0] * k * squeeze
        return self.path("".join(d), fill, stroke, sw)

    def page(self, x, y, w, h, fold=6, r=0.6, tint="#e3ebf5"):
        d = f"M{n(x)} {n(y)}h{n(w - fold)}l{n(fold)} {n(fold)}v{n(h - fold)}h{n(-w)}z"
        self.path(d, self.lg("#ffffff", "#fbfcfe", tint, a=(0, 0, 0.6, 1)), "#8496ad", 0.8, ' stroke-linejoin="round"')
        if fold:
            self.path(f"M{n(x + w - fold)} {n(y)}v{n(fold)}h{n(fold)}z", self.lg("#ffffff", "#c4d2e2", a=(0, 1, 1, 0)), "#8496ad", 0.8, ' stroke-linejoin="round"')
        return self

    def lines(self, x, y, ws, step=2.6, c="#9fb1c8", t=1):
        for i, w in enumerate(ws):
            self.rect(x, y + i * step, w, t, c)
        return self

    def orb(self, cx, cy, r, c, rim=True):
        self.ell(cx, cy, r, r, self.rg((0, c[1], 1), (0.6, c[2], 1), (1, c[3], 1), c=(0.5, 0.72, 0.72)), c[3] if rim else None, r * 0.09)
        self.ell(cx, cy - r * 0.36, r * 0.74, r * 0.52, self.lg((0, "#ffffff", 0.92), (1, "#ffffff", 0.12)))
        return self

    def globe(self, cx, cy, r, grid=False):
        self.ell(cx, cy, r, r, self.rg((0, "#c9efff", 1), (0.45, "#4fb0ec", 1), (0.85, "#1d6fc0", 1), (1, "#0f4a8c", 1), c=(0.4, 0.32, 0.78)))
        g = self.lg("#c5ec8c", "#6fbf3c", "#3a8a1e")
        s = r / 10
        def at(d):
            return f'<g transform="translate({n(cx)} {n(cy)}) scale({n(s)})">{d}</g>'
        land = "M-8.6-3.4C-7.6-6-5.4-8.2-2.8-9c1.4-.2 1.6.8.6 1.6-1 .6-.4 1.4.8 1.2 1.2-.2 1.6.9.6 1.7-1 .8-2.6.6-3 1.8-.3 1 .9 1.2 1.9 1.6 1.3.5 2.4 1.4 1.9 3-.5 1.4-2 2-2.4 3.5-.3 1.2-.9 2-1.8 1.4-1.3-.9-1.1-2.7-1.6-4.1C-6.3.8-8.8.4-8.6-3.4zM3.2-6.9c1.600-.9 3.7-.2 4.8 1.3.9 1.3 1.5 2.9 1.5 4.3-.9.7-1.7-.3-2.6-.2-1 .1-.8 1.5-.2 2.2.7.9.2 2.1-.6 2.9-.9.9-1.6 2.1-2.6 1.5-1-.7-.6-2.1-1-3.2-.4-1.1-1.7-1.4-1.7-2.6 0-1.3 1.3-1.9 2-2.8.6-.9-.9-2.2.4-3.4z"
        self.add(at(f'<path d="{land}" fill="{g}" stroke="#2f7a18" stroke-width=".35"/>'))
        if grid:
            self.add(at('<path d="M-10 0h20M-8.7-4.8h17.400M-8.7 4.8h17.400M0-10v20M0-10c-6 5-6 15 0 20M0-10c6 5 6 15 0 20" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width=".5"/>'))
        self.ell(cx, cy, r, r, "none", "#0f4279", r * 0.07)
        self.ell(cx - r * 0.12, cy - r * 0.42, r * 0.72, r * 0.46, self.lg((0, "#ffffff", 0.8), (1, "#ffffff", 0.04)))
        return self

    def bust(self, cx, cy, s, c, skin=("#fbe0c4", "#e0a878")):
        """a person, head and shoulders; (cx, cy) is the chin"""
        self.path(f"M{n(cx - 6.4 * s)} {n(cy + 9 * s)}c0-{n(5.6 * s)} {n(2.4 * s)}-{n(8 * s)} {n(6.4 * s)}-{n(8 * s)}s{n(6.4 * s)} {n(2.4 * s)} {n(6.4 * s)} {n(8 * s)}c-{n(3.4 * s)} {n(1.6 * s)}-{n(9.4 * s)} {n(1.6 * s)}-{n(12.8 * s)} 0z", self.lg(c[1], c[2], c[3]), c[3], 0.7 * s)
        self.path(f"M{n(cx - 5.2 * s)} {n(cy + 5.4 * s)}c{n(0.6 * s)}-{n(2.8 * s)} {n(2.4 * s)}-{n(3.7 * s)} {n(5.2 * s)}-{n(3.7 * s)}s{n(4.6 * s)} {n(0.9 * s)} {n(5.2 * s)} {n(3.7 * s)}c-{n(3 * s)}-{n(1.2 * s)}-{n(7.4 * s)}-{n(1.2 * s)}-{n(10.4 * s)} 0z", self.lg((0, "#ffffff", 0.6), (1, "#ffffff", 0.08)))
        self.ell(cx, cy - 3.6 * s, 4 * s, 4.7 * s, self.rg((0, skin[0], 1), (0.7, skin[1], 1), (1, "#b87f52", 1), c=(0.42, 0.36, 0.72)))
        self.path(f"M{n(cx - 4.2 * s)} {n(cy - 3.6 * s)}c-{n(0.4 * s)}-{n(4 * s)} {n(1.6 * s)}-{n(5.7 * s)} {n(4.2 * s)}-{n(5.7 * s)}s{n(4.6 * s)} {n(1.7 * s)} {n(4.2 * s)} {n(5.7 * s)}c-{n(0.6 * s)}-{n(2 * s)}-{n(1.6 * s)}-{n(2.8 * s)}-{n(3 * s)}-{n(2.8 * s)}-{n(2 * s)} {n(0.6 * s)}-{n(4.4 * s)}-{n(0.4 * s)}-{n(5.4 * s)} {n(2.8 * s)}z", self.lg("#8a5a34", "#4b2c15"))
        return self

    def pie(self, cx, cy, rx, ry, depth, slices):
        """a thick pie lying down: (share, colours), clockwise from the back"""
        def pt(t, dy=0):
            return cx + rx * math.sin(t), cy - ry * math.cos(t) + dy
        t, tops = 0, []
        for share, c in slices:
            u = t + share * 2 * math.pi
            a, b = max(t, math.pi / 2), min(u, 3 * math.pi / 2)
            if b > a:
                (x1, y1), (x2, y2) = pt(a), pt(b)
                self.path(f"M{n(x1)} {n(y1)}A{n(rx)} {n(ry)} 0 0 1 {n(x2)} {n(y2)}v{n(depth)}A{n(rx)} {n(ry)} 0 0 0 {n(x1)} {n(y1 + depth)}z", self.lg(c[2], c[3], a=(0, 0, 1, 0)))
            tops.append((t, u, c))
            t = u
        for t, u, c in tops:
            (x1, y1), (x2, y2) = pt(t), pt(u)
            self.path(f"M{n(cx)} {n(cy)}L{n(x1)} {n(y1)}A{n(rx)} {n(ry)} 0 {int(u - t > math.pi)} 1 {n(x2)} {n(y2)}z", self.lg(c[0], c[1], c[2]), "#ffffff", 0.5)
        self.ell(cx, cy - ry * 0.4, rx * 0.8, ry * 0.5, self.lg((0, "#ffffff", 0.65), (1, "#ffffff", 0)))
        return self

    def arrow_ring(self, cx, cy, r, w, a0, a1, c, head=1.9):
        """a curved arrow from angle a0 to a1 (degrees, clockwise from the top)"""
        def pt(a, rr):
            a = math.radians(a)
            return cx + rr * math.sin(a), cy - rr * math.cos(a)
        big = int(abs(a1 - a0) > 180)
        cw = int(a1 > a0)
        (ox, oy), (px, py) = pt(a0, r + w / 2), pt(a1, r + w / 2)
        (qx, qy), (ix, iy) = pt(a1, r - w / 2), pt(a0, r - w / 2)
        s = 1 if cw else -1
        (hx, hy), (kx, ky), (tx, ty) = pt(a1, r + w * head / 2 + w * 0.1), pt(a1, r - w * head / 2 - w * 0.1), pt(a1 + s * math.degrees(w * 1.55 / r), r)
        self.path(f"M{n(ox)} {n(oy)}A{n(r + w / 2)} {n(r + w / 2)} 0 {big} {cw} {n(px)} {n(py)}L{n(hx)} {n(hy)}L{n(tx)} {n(ty)}L{n(kx)} {n(ky)}L{n(qx)} {n(qy)}A{n(r - w / 2)} {n(r - w / 2)} 0 {big} {1 - cw} {n(ix)} {n(iy)}z", self.lg(c[0], c[1], c[2]), c[3], 0.8, ' stroke-linejoin="round"')
        return self

    def svg(self):
        s = self.size
        d = f"<defs>{''.join(self.defs)}</defs>" if self.defs else ""
        return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {s} {s}">{d}{"".join(self.body)}</svg>'


ICONS = {}


def icon(name, size=32):
    def wrap(fn):
        i = Icon(size)
        fn(i)
        ICONS[name] = i.svg()
        return fn
    return wrap


# ---------- decades: a page of a wall calendar with the decade's number ----------
def calendar(i, digits, c=RED):
    i.shadow(cy=29.4)
    i.rect(5, 7, 22, 22, "#9fb0c4", 1.6)
    i.rect(4.5, 5.5, 23, 22.4, i.lg("#ffffff", "#ffffff", "#dde6f0"), 1.6, "#8b9db3", 0.8)
    i.path("M4.500 12.2V7.100A1.600 1.6 0 0 1 6.1 5.5H25.900A1.600 1.6 0 0 1 27.5 7.1V12.200z", i.lg(c[1], c[2], c[3]), c[3], 0.8)
    i.path("M5 8.8V7.200A1.200 1.2 0 0 1 6.2 6H25.800A1.200 1.2 0 0 1 27 7.2V8.800z", i.lg((0, "#ffffff", 0.75), (1, "#ffffff", 0.25)))
    for x in (10, 22):
        i.ell(x, 9.4, 1.5, 1.3, "#3d1510" if c is RED else "#12305a")
        i.path(f"M{x} 9.2V4.600", "none", "#7d8896", 2, ' stroke-linecap="round"').path(f"M{x - 0.3} 9V4.800", "none", "#f6f9fc", 0.8, ' stroke-linecap="round"')
    i.text(digits, 16, 24.7, 9.2, i.lg("#54667f", "#26364c"), "Semibold")
    i.rect(5.2, 26, 21.6, 0.7, "#c3cfdd")


for key, d in (("1930", "30"), ("1940", "40"), ("1950", "50"), ("1960", "60"), ("1990", "90"), ("2000", "00"), ("2010", "10"), ("2020", "20")):
    icon(f"d{key}")(lambda i, d=d: calendar(i, d))
icon("d2030")(lambda i: calendar(i, "30", BLUE))  # still to come: blue


# ---------- the chambers ----------
MARBLE, EDGE = ("#ffffff", "#eef2f7", "#b9c5d4"), "#8493a8"


@icon("house")
def _(i):
    i.shadow()
    m = i.lg(*MARBLE)
    i.rect(2.5, 19.5, 27, 7, m, 0, EDGE, 0.7)
    for x in (4.2, 6.7, 9.2, 21.4, 23.9, 26.4):
        i.rect(x, 21, 1.3, 4.3, i.lg("#5a7ba3", "#8fabcb"))
    i.rect(10.5, 17.8, 11, 8.7, i.lg("#ffffff", "#dbe3ec"), 0, EDGE, 0.7)
    i.path("M9.700 18L16 14.8 22.3 18z", m, EDGE, 0.7)
    for x in (11.6, 13.7, 15.4, 17.1, 19.2):
        i.rect(x, 18.9, 1.2, 7.3, i.lg("#ffffff", "#c3cedb", a=(0, 0, 1, 0)), 0, "#9aa8ba", 0.3)
    i.rect(11.3, 11.8, 9.4, 3.4, m, 0, EDGE, 0.6)
    for x in (12.3, 14.1, 15.9, 17.7, 19.3):
        i.rect(x, 12.4, 0.7, 2.3, "#7690b0")
    i.path("M10.600 12C10.600 7.3 13.2 4.9 16 4.9S21.400 7.3 21.4 12z", i.rg((0, "#ffffff", 1), (0.6, "#dfe7f0", 1), (1, "#93a4ba", 1), c=(0.36, 0.3, 0.85)), EDGE, 0.7)
    i.path("M13.200 11.7C13.200 8.4 14.5 6 16 5.2 17.5 6 18.8 8.4 18.8 11.7M16 5.2V11.700", "none", "#aebccd", 0.5)
    i.rect(14.9, 2.9, 2.2, 2.2, m, 0.5, EDGE, 0.5)
    i.path("M16 .8V3", "none", "#7d8896", 0.8)
    i.rect(1.5, 26.3, 29, 1.3, i.lg("#ffffff", "#cbd5e1"), 0, EDGE, 0.5).rect(0.8, 27.6, 30.4, 1.5, i.lg("#f4f7fa", "#b3c0d0"), 0, EDGE, 0.5)


# ---------- House sizes: the chamber, fuller each time ----------
def seats(i, rows, d):
    i.shadow(cy=27.6, op=0.3)
    cy, outer, inner = 25.4, 14.3 - d / 2, 5.4 if rows > 2 else 7.2
    grad = '<linearGradient id="ID" gradientUnits="userSpaceOnUse" x1="0" y1="10" x2="0" y2="27">'
    left, right = (i._def(grad + Icon._stops(c[1:]) + "</linearGradient>") for c in (BLUE, RED))
    for r in range(rows):
        rr = outer - r * (outer - inner) / max(1, rows - 1)
        half = max(2, round((math.pi * rr / (d * 1.22) + 1) / 2))  # dots in half the row; the two halves meet at the top
        e = (half - 1) * math.pi / (2 * half - 1)
        for col, s in ((left, -1), (right, 1)):
            # one stroke whose dashes of no length have round ends
            i.path(f"M{n(16 + s * rr)} {n(cy)}A{n(rr)} {n(rr)} 0 0 {int(s < 0)} {n(16 + s * rr * math.cos(e))} {n(cy - rr * math.sin(e))}", "none", col, d, f' pathLength="{half - 1 + 0.02:.2f}" stroke-dasharray="0 1" stroke-linecap="round"')
    i.path("M2.5 16.5A14 14 0 0 1 29.5 16.5C24 12.8 8 12.8 2.5 16.5z", i.lg((0, "#ffffff", 0.5), (1, "#ffffff", 0)))
    i.rect(1.5, 27.4, 29, 1.3, i.lg("#f4f7fa", "#aebccd"), 0.6, EDGE, 0.4)


for k, (rows, d) in enumerate(((2, 5), (2, 4), (3, 3.5), (3, 3), (4, 2.6), (4, 2.3), (5, 1.95), (6, 1.6), (7, 1.35), (9, 1.05))):
    icon(f"seats{k}")(lambda i, rows=rows, d=d: seats(i, rows, d))


def star(cx, cy, r, inner=0.42):
    p = [(cx + (r if k % 2 == 0 else r * inner) * math.sin(k * math.pi / 5), cy - (r if k % 2 == 0 else r * inner) * math.cos(k * math.pi / 5)) for k in range(10)]
    return "M" + "L".join(f"{n(x)} {n(y)}" for x, y in p) + "z"


# ---------- elections ----------
@icon("ballotbox")
def _(i):
    i.shadow(rx=14)
    i.add('<g transform="rotate(-7 16 9)">').page(10.5, 1.5, 11, 14, 0).path("M13 7.5l2.200 2.4 4-5.2", "none", "#3f951c", 1.9, ' stroke-linecap="round" stroke-linejoin="round"').add("</g>")
    i.path("M5.500 11.5H26.500L29 15.5H3z", i.lg("#e8f1fb", "#a9c4e2"), "#33557f", 0.8, ' stroke-linejoin="round"').rect(9, 12.9, 14, 1.3, "#1b3555", 0.6)
    i.rect(3, 15.5, 26, 13, i.lg(BLUE[1], BLUE[2], BLUE[3]), 0.8, "#103a72", 0.8)
    i.rect(3.9, 16.3, 24.2, 5, i.lg((0, "#ffffff", 0.55), (1, "#ffffff", 0.1)), 0.4)
    i.path(star(16, 22.3, 4.4), "#ffffff", extra=' fill-opacity=".95"')


def uri(svg):
    svg = re.sub(r"(?<![\d.#\w])0(\.\d)", r"\1", svg)  # .5, not 0.5
    for a, b in (("%", "%25"), ("#", "%23"), ('"', "'")):
        svg = svg.replace(a, b)
    return f'url("data:image/svg+xml,{svg}")'


def webp(name):
    return f'url("data:image/webp;base64,{base64.b64encode(open(os.path.join(FOUND, name + ".webp"), "rb").read()).decode()}")'


def main():
    if len(sys.argv) > 2 and sys.argv[1] == "--svg":
        os.makedirs(sys.argv[2], exist_ok=True)
        for k, s in ICONS.items():
            open(os.path.join(sys.argv[2], k + ".svg"), "w").write(s)
        return print(len(ICONS), "icons")
    names = sorted(f[:-5] for f in os.listdir(FOUND) if f.endswith(".webp") and "@" not in f)
    out = ["/* Aero's icons. Made by tools/icons/aero_ui.py from tools/icons/aero (SOURCES.md there: whose they are). */", ':root[data-theme="aero"] {']
    out += [f"  --ico-{k}: {uri(s)};" for k, s in ICONS.items()]
    out += [f"  --ico-{k}: {webp(k)};" for k in names]
    # the double-size ones for a phone or a sharp screen
    out += ["}", "@media (min-resolution: 1.25dppx) {", '  :root[data-theme="aero"] {']
    out += [f"    --ico-{k}: {webp(k + '@2x')};" for k in names] + ["  }", "}", ""]
    css = "\n".join(out)
    os.makedirs(os.path.join(ROOT, "public/icons"), exist_ok=True)
    open(os.path.join(ROOT, "public/icons/aero.css"), "w").write(css)
    print(len(ICONS), "drawn,", len(names), "found,", len(css) // 1024, "KB")


main()
