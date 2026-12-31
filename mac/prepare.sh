#!/bin/bash
# Gets the Mac app ready to build: bundles the engine (core.js) and copies the map data and
# party symbols from public/. Then mac/ElectoralAbomination/build.sh on a Mac.
set -euo pipefail
cd "$(dirname "$0")/.."
node mac/core/build-core.mjs
R=mac/ElectoralAbomination/Resources/data
rm -rf "$R" && mkdir -p "$R"
# public/ is what the site ships; the web build copies these through unchanged
cp -R public/geo.json public/reference.json public/p public/h public/pre public/mb public/g "$R/"
# the world's land for the flat and globe maps (WorldMap.swift)
mkdir -p "$R/w" && cp public/w/geo.json "$R/w/"
# the real constituencies of Britain, Germany, Japan, South Korea, Canada, France and Australia: which precinct is in which, and
# their outlines (Germany's, France's, Australia's and Canada's precincts come in world bundles; the others' are in p/)
cp public/w/{ukwk,dewk,jpwk,krwk,cawk,frwk,auwk,deu,fra,aus,na,seats-uk,seats-de,seats-jp,seats-kr,seats-ca,seats-fr,seats-au}.json "$R/w/"
rm -rf mac/ElectoralAbomination/Resources/logos
cp -R public/logos mac/ElectoralAbomination/Resources/logos
rm -rf mac/ElectoralAbomination/Resources/cand
cp -R public/cand mac/ElectoralAbomination/Resources/cand
# the intro film and the font its words are set in (IntroView.swift)
I=mac/ElectoralAbomination/Resources/intro
rm -rf "$I" && mkdir -p "$I"
cp public/intro/trailer.mp4 native/common/Oswald-Bold.ttf public/fonts/Oswald-LICENSE.txt "$I/"
echo "mac/ElectoralAbomination/Resources is ready"
