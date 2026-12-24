"""The macOS icon: from the Liquid Glass icon file to the pictures other builds use.

mac/ElectoralAbomination/Resources/AppIcon.icon is the icon itself (an Icon Composer file: the arch, the word and
the background, each its own layer; macOS 26 and later draw the glass). Everywhere the .icon can't be used, the icon
is a picture of it as Apple's own tool draws it. After changing the .icon, on a Mac with Xcode 26 or later:

  ICT="$(xcode-select -p)/../Applications/Icon Composer.app/Contents/Executables/ictool"
  "$ICT" AppIcon.icon --export-image --output-file icon.png --platform macOS --rendition Default --width 1024 --height 1024 --scale 1

then: python3 tools/mac-icon/make.py icon.png
It writes the native app's AppIcon.iconset and the Electron Mac app's desktop/build/icon.icns: the tile at 824 of
1024 with its shadow, as macOS icons sit.
"""
import os, sys
from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
big = Image.open(sys.argv[1]).convert("RGBA")

def tile(size):
    body = round(size * 824 / 1024)
    im = big.resize((body, body), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    o = (size - body) // 2
    if size >= 64:
        a = Image.new("L", (size, size), 0)
        a.paste(im.getchannel("A"), (o, o + round(size * 0.01)))
        a = a.filter(ImageFilter.GaussianBlur(size * 0.012)).point(lambda v: int(v * 0.3))
        shadow = Image.new("RGBA", (size, size), (0, 0, 0, 255))
        shadow.putalpha(a)
        out.alpha_composite(shadow)
    out.alpha_composite(im, (o, o))
    return out

iconset = os.path.join(ROOT, "mac", "ElectoralAbomination", "Resources", "AppIcon.iconset")
for n in (16, 32, 128, 256, 512):
    tile(n).save(os.path.join(iconset, f"icon_{n}x{n}.png"))
    tile(2 * n).save(os.path.join(iconset, f"icon_{n}x{n}@2x.png"))
tile(1024).save(os.path.join(ROOT, "desktop", "build", "icon.icns"), sizes=[(s, s) for s in (16, 32, 64, 128, 256, 512, 1024)])
print("Mac icons written")
