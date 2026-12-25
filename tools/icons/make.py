"""Writes the app icons of Android, Windows and Linux from the drawings in art.py.

  python3 tools/icons/make.py        (needs Pillow, shapely and rsvg-convert)

Android  mobile/android/app/src/main/res: an adaptive icon of vector layers (background, mark, and the one-colour
         layer Android 13 tints to the wallpaper), the ready-cut pictures for Android 7, and the splash screens
Windows  desktop/build/icon.ico: Fluent's style; under 40 pixels its card carries the first letter alone
Linux    desktop/build/linux/: `breeze` for KDE and other Qt desktops, `adwaita` for GNOME and the rest, each as an
         .svg and as pictures (under 32 pixels the arch alone), and the one-colour `symbolic`
         desktop/main.cjs picks one by the desktop it runs on; the AppImage's own icon is Adwaita's

The Mac's icons are tools/mac-icon's; the website's favicon is mobile/tools/make-icons.py's.
"""
import io, os, struct, subprocess, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import art
from PIL import Image

ROOT = art.ROOT
RES = os.path.join(ROOT, "mobile", "android", "app", "src", "main", "res")
DESK = os.path.join(ROOT, "desktop", "build")

def draw(svg, px, py=None):
    r = subprocess.run(["rsvg-convert", "-w", str(px), "-h", str(py or px)], input=svg.encode(), capture_output=True, check=True)
    return Image.open(io.BytesIO(r.stdout)).convert("RGBA")

def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "w").write(text)

# ── Android ──
NS = 'xmlns:android="http://schemas.android.com/apk/res/android" xmlns:aapt="http://schemas.android.com/aapt"'
def vector(body):
    return (f'<?xml version="1.0" encoding="utf-8"?>\n<!-- made by tools/icons/make.py -->\n<vector {NS}\n'
            f'    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">\n{body}</vector>\n')
def gradient(x0, y0, x1, y1, stops):
    items = "".join(f'                <item android:offset="{o}" android:color="{c}" />\n' for o, c in stops)
    return (f'        <aapt:attr name="android:fillColor">\n            <gradient android:type="linear" android:startX="{x0}" android:startY="{y0}" '
            f'android:endX="{x1}" android:endY="{y1}">\n{items}            </gradient>\n        </aapt:attr>\n')
arch, word = art.android_paths()
A = art.ANDROID
ring = lambda r: f'    <path android:pathData="M{A["cx"] - r},{A["base"]}a{r},{r} 0 1,0 {2 * r},0a{r},{r} 0 1,0 {-2 * r},0" android:strokeWidth="6.5" android:strokeColor="#12FFFFFF" />\n'
write(os.path.join(RES, "drawable", "ic_launcher_background.xml"), vector(
    f'    <path android:pathData="M0,0h108v108h-108z">\n{gradient(0, 0, 0, 108, [(0, art.A_BG[0]), (1, art.A_BG[1])])}    </path>\n' + "".join(ring(r) for r in art.A_RINGS)))
write(os.path.join(RES, "drawable", "ic_launcher_foreground.xml"), vector(
    f'    <path android:pathData="{arch}">\n{gradient(A["cx"] - A["R"], 0, A["cx"] + A["R"], 0, art.A_ARCH)}    </path>\n'
    f'    <path android:fillColor="#FFFFFF" android:fillType="evenOdd" android:pathData="{word}" />\n'))
write(os.path.join(RES, "drawable", "ic_launcher_monochrome.xml"), vector(
    f'    <path android:fillColor="#FFFFFF" android:pathData="{arch}" />\n    <path android:fillColor="#FFFFFF" android:fillType="evenOdd" android:pathData="{word}" />\n'))
adaptive = ('<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
            '    <background android:drawable="@drawable/ic_launcher_background" />\n    <foreground android:drawable="@drawable/ic_launcher_foreground" />\n'
            '    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />\n</adaptive-icon>\n')
for n in ("ic_launcher", "ic_launcher_round"):
    write(os.path.join(RES, "mipmap-anydpi-v26", n + ".xml"), adaptive)
for dens, k in {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}.items():
    d = os.path.join(RES, f"mipmap-{dens}")
    draw(art.android("square"), int(48 * k)).save(os.path.join(d, "ic_launcher.png"))
    draw(art.android("circle"), int(48 * k)).save(os.path.join(d, "ic_launcher_round.png"))
    old = os.path.join(d, "ic_launcher_foreground.png")
    if os.path.exists(old):
        os.remove(old)
# the splash screens: the mark alone in the middle, over the icon's own dark
for root, _, files in os.walk(RES):
    if "splash.png" in files:
        path = os.path.join(root, "splash.png")
        w, h = Image.open(path).size
        im = Image.new("RGB", (w, h), art.SPLASH)
        side = round(min(w, h) * 0.86)
        m = draw(art.android("mark"), side)
        im.paste(m, ((w - side) // 2, (h - side) // 2), m)
        im.save(path, optimize=True)

# ── Windows: an .ico whose small sizes are plain bitmaps (some of Windows still wants them) and 256 a PNG ──
def ico(path, images):
    parts, entries, at = [], [], 6 + 16 * len(images)
    for im in images:
        n = im.width
        if n >= 256:
            b = io.BytesIO(); im.save(b, "PNG", optimize=True); data = b.getvalue()
        else:
            px = im.transpose(Image.FLIP_TOP_BOTTOM)
            row = (n + 31) // 32 * 4
            alpha = px.getchannel("A")
            mask = b"".join(int("".join("1" if alpha.getpixel((x, y)) == 0 else "0" for x in range(n)).ljust(row * 8, "0"), 2).to_bytes(row, "big") for y in range(n))
            data = struct.pack("<IiiHHIIiiII", 40, n, n * 2, 1, 32, 0, n * n * 4 + len(mask), 0, 0, 0, 0) + px.tobytes("raw", "BGRA") + mask
        entries.append(struct.pack("<BBBBHHII", n % 256, n % 256, 0, 0, 1, 32, len(data), at)); parts.append(data); at += len(data)
    open(path, "wb").write(struct.pack("<HHH", 0, 1, len(images)) + b"".join(entries) + b"".join(parts))
ico(os.path.join(DESK, "icon.ico"), [draw(art.windows(n), n) for n in (16, 20, 24, 32, 40, 48, 64, 96, 128, 256)])

# ── Linux ──
for name, f in (("breeze", art.breeze), ("adwaita", art.adwaita)):
    write(os.path.join(DESK, "linux", f"{name}.svg"), f())
    for n in (16, 22, 24, 32, 48, 64, 96, 128, 256, 512):
        os.makedirs(os.path.join(DESK, "linux", name), exist_ok=True)
        draw(f(n), n).save(os.path.join(DESK, "linux", name, f"{n}x{n}.png"), optimize=True)
write(os.path.join(DESK, "linux", "symbolic.svg"), art.symbolic())
print("Android, Windows and Linux icons written")
