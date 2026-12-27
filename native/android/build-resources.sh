#!/bin/sh
# What the Android app carries: the engine (core.js), the themes and the map data, into build/assets.
# Needs Node, and esbuild from mobile/ (npm install there) or the repository's root.
set -eu
cd "$(dirname "$0")/../.."
A=native/android/build/assets
rm -rf "$A" && mkdir -p "$A/data"
node mac/core/build-core.mjs "$PWD/$A/core.js" chrome100
node --experimental-strip-types native/android/themes.mjs "$A/themes.json"
for f in geo.json reference.json p h mb g w logos; do cp -r "public/$f" "$A/data/$f"; done
mkdir -p "$A/intro"
cp public/intro/trailer.mp4 public/intro/rename.mp4 native/common/Oswald-Bold.ttf public/fonts/Oswald-LICENSE.txt "$A/intro/"
