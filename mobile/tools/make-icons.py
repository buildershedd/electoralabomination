"""Scale elab-icon.png into the Android launcher, the splash screens, the desktop window icon,
the Mac iconset and the site favicon.

usage: python3 make-icons.py <android/app/src/main/res>
"""
import os, sys
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
SRC = os.path.join(HERE, "elab-icon.png")
BG = (23, 0, 51, 255)
RES = sys.argv[1]
icon = Image.open(SRC).convert("RGBA")

def fit(size):
    return icon.resize((size, size), Image.LANCZOS)

def on_navy(size, scale=1):
    """The mark centred on the icon's own navy, scale 1 fills the tile."""
    canvas = Image.new("RGBA", (size, size), BG)
    inner = int(round(size * scale))
    im = fit(inner)
    canvas.alpha_composite(im, ((size - inner) // 2, (size - inner) // 2))
    return canvas

def circle(size):
    im = on_navy(size, 0.82)
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out

DENS = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
for dens, k in DENS.items():
    d = os.path.join(RES, f"mipmap-{dens}")
    os.makedirs(d, exist_ok=True)
    fit(int(48 * k)).save(os.path.join(d, "ic_launcher.png"))
    circle(int(48 * k)).save(os.path.join(d, "ic_launcher_round.png"))
    # adaptive foreground: the tile inside the safe zone, navy shows through the mask
    on_navy(int(108 * k), 0.72).save(os.path.join(d, "ic_launcher_foreground.png"))

for root, _, files in os.walk(RES):
    for f in files:
        if f == "splash.png":
            path = os.path.join(root, f)
            w, h = Image.open(path).size
            im = Image.new("RGB", (w, h), BG[:3])
            side = int(min(w, h) * 0.42)
            m = fit(side)
            im.paste(m, ((w - side) // 2, (h - side) // 2), m)
            im.save(path)

bg = os.path.join(RES, "values", "ic_launcher_background.xml")
os.makedirs(os.path.dirname(bg), exist_ok=True)
open(bg, "w").write(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#170033</color>\n</resources>\n'
)

desk = os.path.join(ROOT, "desktop", "build")
os.makedirs(desk, exist_ok=True)
fit(1024).save(os.path.join(desk, "icon.png"))

mac = os.path.join(ROOT, "mac", "ElectoralAbomination", "Resources", "AppIcon.iconset")
os.makedirs(mac, exist_ok=True)
for name, size in {
    "icon_16x16.png": 16, "icon_16x16@2x.png": 32, "icon_32x32.png": 32, "icon_32x32@2x.png": 64,
    "icon_128x128.png": 128, "icon_128x128@2x.png": 256, "icon_256x256.png": 256, "icon_256x256@2x.png": 512,
    "icon_512x512.png": 512, "icon_512x512@2x.png": 1024,
}.items():
    fit(size).save(os.path.join(mac, name))

pub = os.path.join(ROOT, "public")
fit(64).save(os.path.join(pub, "favicon.png"))
fit(180).save(os.path.join(pub, "apple-touch-icon.png"))
print("icons and splash screens written")
