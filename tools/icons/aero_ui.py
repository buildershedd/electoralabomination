#!/usr/bin/env python3
"""Packs the Aero theme's icons into public/icons/aero.css, which loads only while Aero is on.

    python3 tools/icons/aero_ui.py            writes the stylesheet
    python3 tools/icons/aero_ui.py --svg DIR  the drawn ones as files, to look at

Nearly all of them are existing icons of the Windows Vista and 7 years, in aero/ (aero/SOURCES.md says
whose). Drawn here is only the one nobody had made, the ballot box, in the manner of Windows 7: seen
straight on, lit from the upper left, soft gradients instead of outlines, a gloss on whatever would
shine, a soft shadow under it.
"""
import base64
import math
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FOUND = os.path.join(ROOT, "tools/icons/aero")

BLUE = ("#d4eafc", "#6db1ee", "#2a74c9", "#144a8f")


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

    def page(self, x, y, w, h, fold=6, r=0.6, tint="#e3ebf5"):
        d = f"M{n(x)} {n(y)}h{n(w - fold)}l{n(fold)} {n(fold)}v{n(h - fold)}h{n(-w)}z"
        self.path(d, self.lg("#ffffff", "#fbfcfe", tint, a=(0, 0, 0.6, 1)), "#8496ad", 0.8, ' stroke-linejoin="round"')
        if fold:
            self.path(f"M{n(x + w - fold)} {n(y)}v{n(fold)}h{n(fold)}z", self.lg("#ffffff", "#c4d2e2", a=(0, 1, 1, 0)), "#8496ad", 0.8, ' stroke-linejoin="round"')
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
