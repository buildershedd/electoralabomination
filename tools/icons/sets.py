#!/usr/bin/env python3
"""Packs the system themes' icon sets (tools/icons/sets/<theme>) into public/icons/<theme>.css.

    python3 tools/icons/sets.py

Each picture is a shape only: the page draws it in the colour of the words beside it (`.ic` in
src/themes-bars.css). themes.ts loads a theme's file while that theme is on. Whose they are:
tools/icons/sets/SOURCES.md.
"""
import base64
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))


def picture(path):
    if path.endswith(".webp"):
        return f'url("data:image/webp;base64,{base64.b64encode(open(path, "rb").read()).decode()}")'
    svg = re.sub(r"\s+", " ", open(path).read()).strip()
    for a, b in (("%", "%25"), ("#", "%23"), ('"', "'")):
        svg = svg.replace(a, b)
    return f'url("data:image/svg+xml,{svg}")'


for theme in sorted(os.listdir(os.path.join(HERE, "sets"))):
    d = os.path.join(HERE, "sets", theme)
    if not os.path.isdir(d):
        continue
    files = sorted(f for f in os.listdir(d) if f.endswith((".svg", ".webp")))
    css = [f"/* {theme}'s icons. Made by tools/icons/sets.py; whose they are: tools/icons/sets/SOURCES.md */", f':root[data-family="{theme}"] {{']
    css += [f"  --ico-{f.rsplit('.', 1)[0]}: {picture(os.path.join(d, f))};" for f in files] + ["}", ""]
    out = os.path.join(ROOT, "public/icons", theme + ".css")
    open(out, "w").write("\n".join(css))
    print(theme, len(files), "icons,", os.path.getsize(out) // 1024, "KB")
