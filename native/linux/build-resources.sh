#!/bin/sh
# The engine (core.js) and the map data the Linux app reads, into build/resources. Needs Node, and esbuild from
# mobile/ (npm install there) or the repository's root.
set -eu
cd "$(dirname "$0")/../.."
R=native/linux/build/resources
mkdir -p "$R"
node mac/core/build-core.mjs "$PWD/$R/core.js"
rm -rf "$R/data" && mkdir -p "$R/data"
for f in geo.json reference.json p h mb g w logos; do ln -s "$PWD/public/$f" "$R/data/$f"; done
