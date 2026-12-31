#!/bin/sh
# Cross-compiles the Windows app (mingw-w64) and packs it as a zip in build/: the window, Node 13.14 (the last to
# run on Windows 7 that this needs), the engine and its data. Node is downloaded into build/tools the first time.
# Needs: x86_64-w64-mingw32-g++, nlohmann-json3-dev, Node, zip, and ImageMagick for the icon.
set -eu
cd "$(dirname "$0")"
repo=$(cd ../.. && pwd)
B=$PWD/build
app="$B/elabs"
NODE=13.14.0
NODE_SHA=8468f81ef779568e6c9f03f582ac90ce4d68364f8a01839457c0b05b8cdf1bef

mkdir -p "$B/tools" "$B/obj"
if ! echo "$NODE_SHA  $B/tools/node.exe" | sha256sum -c --quiet 2>/dev/null; then
  curl -fsSL -o "$B/tools/node.exe" "https://nodejs.org/dist/v$NODE/win-x64/node.exe"
  echo "$NODE_SHA  $B/tools/node.exe" | sha256sum -c --quiet
fi
rm -rf "$B/obj/nlohmann" && cp -R /usr/include/nlohmann "$B/obj/"
rm -rf "$app" && mkdir -p "$app/data"
convert "$repo/public/apple-touch-icon.png" -define icon:auto-resize=256,64,48,32,16 "$B/obj/app.ico"
cp src/app.manifest src/app.rc "$B/obj/"
(cd "$B/obj" && x86_64-w64-mingw32-windres app.rc app.o)
x86_64-w64-mingw32-g++ -O2 -std=c++17 -Wall -Wno-unknown-pragmas -I"$B/obj" -municode -mwindows -static \
  -D_WIN32_WINNT=0x0601 -DWINVER=0x0601 -DUNICODE -D_UNICODE \
  src/main.cpp src/ribbon.cpp src/icons.cpp src/map.cpp src/panel.cpp src/engine.cpp src/intro.cpp src/picture.cpp src/update.cpp "$B/obj/app.o" -o "$app/elabs.exe" \
  -ld2d1 -ldwrite -lcomctl32 -luxtheme -lgdi32 -lole32 -luuid -lshell32 -ldwmapi -lgdiplus -lmfuuid -lwinmm -lcomdlg32
x86_64-w64-mingw32-strip "$app/elabs.exe"
node "$repo/mac/core/build-core.mjs" "$app/core.js" node13
cp host.js update.js fetch.js "$B/tools/node.exe" "$app/"
for f in geo.json reference.json p h pre mb g w logos cand; do cp -R "$repo/public/$f" "$app/data/$f"; done
mkdir -p "$app/intro"
cp "$repo/public/intro/trailer.mp4" "$repo/native/common/Oswald-Bold.ttf" "$repo/public/fonts/Oswald-LICENSE.txt" "$app/intro/"
rm -f "$app/intro/rename.mp4"
version=$(node -p "require('$repo/package.json').version")
rm -f "$B"/*.zip
(cd "$B" && zip -qr9 "elabs-$version-windows-x64-native.zip" "elabs")
ls -la "$B"/*.zip
