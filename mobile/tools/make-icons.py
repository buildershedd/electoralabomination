"""Scale elab-icon.png into the site's favicon and its Apple touch icon.

usage: python3 make-icons.py
The apps' icons are drawn elsewhere: Android, Windows and Linux in tools/icons, the Mac in tools/mac-icon.
"""
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.abspath(os.path.join(HERE, "..", "..", "public"))
icon = Image.open(os.path.join(HERE, "elab-icon.png")).convert("RGBA")
for name, size in (("favicon.png", 64), ("apple-touch-icon.png", 180)):
    icon.resize((size, size), Image.LANCZOS).save(os.path.join(PUB, name))
print("favicon written")
