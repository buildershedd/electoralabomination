"""Build EA Pixel Sans: an aliased 8-point screen font for the Redmond theme.

Each glyph is DejaVu Sans Condensed rasterized at 11 px with anti-aliasing off (FreeType's own
hinting picks the pixels), then traced back into an outline of whole-pixel squares. At exactly
11 px (or 22 px) every edge lands on a pixel boundary, so browsers draw it crisp with no
smoothing on any system. Derived from DejaVu, so it carries the Bitstream Vera / DejaVu licence
under a different name, as that licence requires.

usage: python3 make-pixel-font.py <out dir>
"""
import sys
from PIL import Image, ImageDraw, ImageFont
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

PX = 100          # font units per pixel
SIZE = 11         # the size the font is drawn at
UPM = PX * SIZE
SRC = "/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed{}.ttf"
RANGES = [(0x20, 0x7E), (0xA0, 0x24F), (0x2BB, 0x2BC), (0x2C6, 0x2C7), (0x2DA, 0x2DC), (0x370, 0x3FF), (0x400, 0x4FF), (0x5B0, 0x5F4),
          (0x2010, 0x2027), (0x2030, 0x203A), (0x20AC, 0x20AC), (0x2116, 0x2116), (0x2122, 0x2122), (0x2190, 0x2195), (0x2212, 0x2212), (0x25B2, 0x25BC), (0x2713, 0x2715)]

def build(weight, out):
    font = ImageFont.truetype(SRC.format("-Bold" if weight == 700 else ""), SIZE)
    asc, desc = font.getmetrics()
    names, cmap, glyphs, metrics = [".notdef"], {}, {}, {}
    pen = TTGlyphPen(None)
    glyphs[".notdef"] = pen.glyph()
    metrics[".notdef"] = (6 * PX, 0)
    for lo, hi in RANGES:
        for cp in range(lo, hi + 1):
            ch = chr(cp)
            if font.getmask(ch).getbbox() is None and cp not in (0x20, 0xA0, 0x2002, 0x2003, 0x2009, 0x200A):
                if not font.getlength(ch):
                    continue
            adv = round(font.getlength(ch))
            if adv <= 0:
                continue
            w, h = adv + SIZE * 2, asc + desc + 4
            img = Image.new("1", (w, h), 0)
            d = ImageDraw.Draw(img)
            d.fontmode = "1"
            base = asc + 2
            d.text((SIZE, base), ch, font=font, fill=1, anchor="ls")
            pen = TTGlyphPen(None)
            px = img.load()
            for y in range(h):
                x = 0
                while x < w:
                    if px[x, y]:
                        x0 = x
                        while x < w and px[x, y]:
                            x += 1
                        # one rectangle per run of lit pixels in a row, clockwise
                        X0, X1 = (x0 - SIZE) * PX, (x - SIZE) * PX
                        Y1, Y0 = (base - y) * PX, (base - y - 1) * PX
                        pen.moveTo((X0, Y0)); pen.lineTo((X0, Y1)); pen.lineTo((X1, Y1)); pen.lineTo((X1, Y0)); pen.closePath()
                    else:
                        x += 1
            name = f"uni{cp:04X}"
            names.append(name)
            cmap[cp] = name
            glyphs[name] = pen.glyph()
            metrics[name] = (adv * PX, 0)
    fam = "EA Pixel Sans"
    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(names)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    lsb = {n: (glyphs[n].xMin if hasattr(glyphs[n], "xMin") and glyphs[n].numberOfContours else 0) for n in names}
    fb.setupHorizontalMetrics({n: (metrics[n][0], lsb[n]) for n in names})
    fb.setupHorizontalHeader(ascent=asc * PX, descent=-desc * PX)
    style = "Bold" if weight == 700 else "Regular"
    fb.setupNameTable({"familyName": fam, "styleName": style, "copyright": "Glyphs derived from DejaVu Sans Condensed. Bitstream Vera Fonts Copyright (c) 2003 Bitstream, Inc.; DejaVu changes are in the public domain.", "licenseDescription": "Bitstream Vera / DejaVu font licence: see EAPixelSans-LICENSE.txt"})
    fb.setupOS2(sTypoAscender=asc * PX, sTypoDescender=-desc * PX, sTypoLineGap=0, usWinAscent=asc * PX, usWinDescent=desc * PX, usWeightClass=weight, fsSelection=0x20 if weight == 700 else 0x40)
    fb.setupPost()
    fb.setupHead(unitsPerEm=UPM, macStyle=1 if weight == 700 else 0)
    fb.font.flavor = "woff"
    fb.save(f"{out}/EAPixelSans-{style}.woff")
    return len(names)

if __name__ == "__main__":
    out = sys.argv[1]
    print(build(400, out), build(700, out))
