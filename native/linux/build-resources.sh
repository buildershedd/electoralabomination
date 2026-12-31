#!/bin/sh
# The engine (core.js) and the map data the Linux app reads, into build/resources. Needs Node, and esbuild from
# mobile/ (npm install there) or the repository's root.
set -eu
cd "$(dirname "$0")/../.."
R=native/linux/build/resources
mkdir -p "$R"
node mac/core/build-core.mjs "$PWD/$R/core.js"
rm -rf "$R/data" && mkdir -p "$R/data"
for f in geo.json reference.json p h pre mb g w logos cand; do ln -s "$PWD/public/$f" "$R/data/$f"; done
mkdir -p "$R/intro"
for f in "$PWD/public/intro/trailer.webm" "$PWD/native/common/Oswald-Bold.ttf" "$PWD/public/fonts/Oswald-LICENSE.txt"; do ln -sf "$f" "$R/intro/${f##*/}"; done
rm -f "$R/intro/rename.webm"
