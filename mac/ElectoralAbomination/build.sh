#!/bin/bash
# Builds "elabs native.app" (not elabs.app: that is the Electron app's name) (universal: Apple silicon and Intel, macOS 15+) into build/.
# Needs the Xcode command line tools. The engine (Resources/core.js), map data (Resources/data)
# and party symbols (Resources/logos) come from mac/prepare.sh.
set -euo pipefail
cd "$(dirname "$0")"
NAME="elabs"
APP="build/$NAME native.app"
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
cp -R Resources/cand "$APP/Contents/Resources/cand"
cp -R Resources/intro "$APP/Contents/Resources/intro"
# the icon: Liquid Glass (Resources/AppIcon.icon, an Icon Composer file), which Xcode 26 or later compiles into
# Assets.car, with an .icns for macOS 15; an older Xcode gets the .icns alone, from the drawn pictures
xcrun actool Resources/AppIcon.icon --compile "$APP/Contents/Resources" --app-icon AppIcon --platform macosx \
  --minimum-deployment-target 15.0 --output-partial-info-plist build/icon.plist --output-format human-readable-text --warnings --errors || true
if [ -f "$APP/Contents/Resources/Assets.car" ]; then
  plutil -replace CFBundleIconName -string AppIcon "$APP/Contents/Info.plist"
else
  echo "note: the drawn icon, not the live Liquid Glass one (needs Xcode 26 or later, opened once so it's set up)"
fi
if [ ! -f "$APP/Contents/Resources/AppIcon.icns" ]; then
  iconutil -c icns Resources/AppIcon.iconset -o "$APP/Contents/Resources/AppIcon.icns"
fi
# ad-hoc signature: runs on this Mac; another Mac asks to confirm the first launch (right-click → Open)
codesign --force --deep --sign - "$APP"
lipo -info "$APP/Contents/MacOS/$NAME"
echo "built $APP"
