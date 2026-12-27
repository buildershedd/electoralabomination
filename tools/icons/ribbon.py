#!/usr/bin/env python3
"""Packs the ribbon's icons (tools/icons/ribbon/<set>) into public/icons/ribbon/<set>.css.

    python3 tools/icons/ribbon.py

The Ribbon layout loads one of them (RIBBON_ICONS in src/theme/themes.ts) while it is on. src/layouts.css draws
the shapes in the page's ink, and the sets in colour as pictures. Whose they are: tools/icons/sets/SOURCES.md.
"""
import base64
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "public/icons/ribbon")


def picture(path):
    if path.endswith(".webp"):
        return f'url("data:image/webp;base64,{base64.b64encode(open(path, "rb").read()).decode()}")'
    svg = re.sub(r"<!--.*?-->|<\?xml.*?\?>", "", open(path).read(), flags=re.S)
    svg = re.sub(r"\s+", " ", svg).strip()
    for a, b in (("%", "%25"), ("#", "%23"), ('"', "'")):
        svg = svg.replace(a, b)
    return f'url("data:image/svg+xml,{svg}")'


os.makedirs(OUT, exist_ok=True)
for name in sorted(os.listdir(os.path.join(HERE, "ribbon"))):
    d = os.path.join(HERE, "ribbon", name)
    if not os.path.isdir(d):
        continue
    files = sorted(f for f in os.listdir(d) if f.endswith((".svg", ".webp")))
    css = [f"/* The ribbon's icons, set {name}. Made by tools/icons/ribbon.py; whose they are: tools/icons/sets/SOURCES.md */", ':root[data-layout="ribbon"] {']
    css += [f"  --rb-{f.rsplit('.', 1)[0]}: {picture(os.path.join(d, f))};" for f in files] + ["}", ""]
    out = os.path.join(OUT, name + ".css")
    open(out, "w").write("\n".join(css))
    print(name, len(files), "icons,", os.path.getsize(out) // 1024, "KB")
