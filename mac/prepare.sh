#!/bin/bash
# Gets the Mac app ready to build: bundles the engine (core.js) and copies the map data and
# party symbols from public/. Then mac/ElectoralAbomination/build.sh on a Mac.
set -euo pipefail
cd "$(dirname "$0")/.."
node mac/core/build-core.mjs
R=mac/ElectoralAbomination/Resources/data
rm -rf "$R" && mkdir -p "$R"
# public/ is what the site ships; the web build copies these through unchanged
cp -R public/geo.json public/reference.json public/p public/h public/mb public/g "$R/"
# the world's land for the flat and globe maps (WorldMap.swift)
mkdir -p "$R/w" && cp public/w/geo.json "$R/w/"
# the real constituencies of Britain, Germany, Japan and South Korea: which precinct is in which, and
# their outlines (Germany's precincts come in its world bundle; the others' are in p/)
cp public/w/{ukwk,dewk,jpwk,krwk,deu,seats-uk,seats-de,seats-jp,seats-kr}.json "$R/w/"
rm -rf mac/ElectoralAbomination/Resources/logos
cp -R public/logos mac/ElectoralAbomination/Resources/logos
echo "mac/ElectoralAbomination/Resources is ready"
