#!/bin/bash
# Gets the Mac app ready to build: bundles the engine (core.js) and copies the map data from the
# web build. Run from the repository after `npm run build` (dist/ must exist), then mac/ElectoralAbomination/build.sh on a Mac.
set -euo pipefail
cd "$(dirname "$0")/.."
node mac/core/build-core.mjs
R=mac/ElectoralAbomination/Resources/data
rm -rf "$R" && mkdir -p "$R"
cp -R dist/geo.json dist/p dist/h dist/mb "$R/"
echo "mac/ElectoralAbomination/Resources is ready"
