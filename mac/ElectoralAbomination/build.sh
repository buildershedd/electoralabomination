#!/bin/bash
# Builds "Electoral Abomination.app" (universal: Apple silicon and Intel, macOS 15+) into build/.
# Needs the Xcode command line tools. The engine (Resources/core.js), map data (Resources/data)
# and party symbols (Resources/logos) come from mac/prepare.sh.
set -euo pipefail
cd "$(dirname "$0")"
NAME="Electoral Abomination"
APP="build/$NAME.app"
BINS=()
for arch in arm64 x86_64; do
  args=(-c release --triple "$arch-apple-macosx15.0" --scratch-path ".build/$arch")
  swift build "${args[@]}"
  BINS+=("$(swift build "${args[@]}" --show-bin-path)/ElectoralAbomination")
done
mkdir -p build
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
lipo -create -output "$APP/Contents/MacOS/$NAME" "${BINS[@]}"
cp Info.plist "$APP/Contents/Info.plist"
cp Resources/core.js "$APP/Contents/Resources/"
cp -R Resources/data "$APP/Contents/Resources/data"
if [ -d Resources/logos ]; then cp -R Resources/logos "$APP/Contents/Resources/logos"; fi
iconutil -c icns Resources/AppIcon.iconset -o "$APP/Contents/Resources/AppIcon.icns"
# ad-hoc signature: runs on this Mac; another Mac asks to confirm the first launch (right-click → Open)
codesign --force --deep --sign - "$APP"
lipo -info "$APP/Contents/MacOS/$NAME"
echo "built $APP"
