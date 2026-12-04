"""Draw the app's launcher icons and splash screens (an original design): a ballot oval, half blue and
half red, filled in on a dark navy tile, with a short white mark beside it like a ballot line.

usage: python3 make-icons.py <android/app/src/main/res>
"""
import sys, os
from PIL import Image, ImageDraw

RES = sys.argv[1]
NAVY = (16, 28, 54)
BLUE = (27, 95, 180)
RED = (212, 42, 42)
WHITE = (255, 255, 255)

def mark(size, pad):
    """the emblem on a transparent square"""
    s = size * 4
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    p = int(s * pad)
    w = s - 2 * p
    # the oval, filled half blue (left) and half red (right)
    ox0, oy0, ox1, oy1 = p, p + int(w * 0.24), p + int(w * 0.62), p + int(w * 0.76)
    mask = Image.new("L", (s, s), 0)
    ImageDraw.Draw(mask).ellipse((ox0, oy0, ox1, oy1), fill=255)
    halves = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    hd = ImageDraw.Draw(halves)
    mid = (ox0 + ox1) // 2
    hd.rectangle((ox0, oy0, mid, oy1), fill=BLUE + (255,))
    hd.rectangle((mid, oy0, ox1, oy1), fill=RED + (255,))
    im.paste(halves, (0, 0), mask)
    d.ellipse((ox0, oy0, ox1, oy1), outline=WHITE + (255,), width=max(2, s // 48))
    # the candidate's line beside it
    lx0 = ox1 + int(w * 0.08)
    for k, frac in enumerate((0.38, 0.5, 0.62)):
        y = p + int(w * frac)
        d.rounded_rectangle((lx0, y - s // 60, p + w, y + s // 60), radius=s // 60, fill=WHITE + (255 if k == 1 else 140,))
    return im.resize((size, size), Image.LANCZOS)

def tile(size, round_=False):
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if round_:
        d.ellipse((0, 0, size - 1, size - 1), fill=NAVY + (255,))
    else:
        d.rounded_rectangle((0, 0, size - 1, size - 1), radius=size // 6, fill=NAVY + (255,))
    em = mark(size, 0.18)
    im.alpha_composite(em)
    return im

DENS = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
for dens, k in DENS.items():
    d = os.path.join(RES, f"mipmap-{dens}")
    tile(int(48 * k)).save(os.path.join(d, "ic_launcher.png"))
    tile(int(48 * k), True).save(os.path.join(d, "ic_launcher_round.png"))
    # adaptive foreground: 108dp with the art inside the 66dp safe zone
    mark(int(108 * k), 0.28).save(os.path.join(d, "ic_launcher_foreground.png"))
# splash screens: the mark centred on navy
for root, _, files in os.walk(RES):
    for f in files:
        if f == "splash.png":
            path = os.path.join(root, f)
            w, h = Image.open(path).size
            im = Image.new("RGBA", (w, h), NAVY + (255,))
            m = mark(int(min(w, h) * 0.36), 0.05)
            im.alpha_composite(m, ((w - m.width) // 2, (h - m.height) // 2))
            im.convert("RGB").save(path)
bg = os.path.join(RES, "values", "ic_launcher_background.xml")
open(bg, "w").write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#101C36</color>\n</resources>\n')
print("icons and splash screens written")
