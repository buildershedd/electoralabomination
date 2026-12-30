#!/bin/sh
# Builds everything and packs it as one AppImage in build/: the three fronts, their libraries, the engine and its data.
# The packing tools are downloaded into build/tools the first time.
set -eu
cd "$(dirname "$0")"
./build-resources.sh
make
version=$(node -p "require('../../package.json').version")
arch=$(uname -m)
tools=$PWD/build/tools
app=$PWD/build/AppDir

mkdir -p "$tools"
fetch() { [ -x "$tools/${1##*/}" ] || { curl -fsSL -o "$tools/${1##*/}" "$1" && chmod +x "$tools/${1##*/}"; }; }
gh=https://github.com
fetch $gh/linuxdeploy/linuxdeploy/releases/download/continuous/linuxdeploy-$arch.AppImage
fetch $gh/linuxdeploy/linuxdeploy-plugin-qt/releases/download/continuous/linuxdeploy-plugin-qt-$arch.AppImage
fetch https://raw.githubusercontent.com/linuxdeploy/linuxdeploy-plugin-gtk/master/linuxdeploy-plugin-gtk.sh

rm -rf "$app"
make install DESTDIR="$app" PREFIX=/usr
# one entry in the menu, for the one file
rm "$app"/usr/share/applications/*.desktop

export APPIMAGE_EXTRACT_AND_RUN=1 # the tools are AppImages too, and need no FUSE this way
export NO_STRIP=1                 # their bundled strip can't read newer libraries
export QMAKE="${QMAKE:-qmake6}" DEPLOY_GTK_VERSION=4
# Wayland platform plugins are optional; linuxdeploy aborts if one named here is missing
plugins=""
for p in libqwayland-generic.so libqwayland-egl.so; do
  if find /usr -name "$p" -print -quit 2>/dev/null | grep -q .; then plugins="${plugins:+$plugins;}$p"; fi
done
export EXTRA_PLATFORM_PLUGINS="$plugins"
export EXTRA_QT_PLUGINS="wayland-shell-integration;wayland-decoration-client;wayland-graphics-integration-client"
export LINUXDEPLOY="$tools/linuxdeploy-$arch.AppImage"
"$LINUXDEPLOY" --appdir "$app" --plugin gtk --plugin qt \
  --executable "$app/usr/bin/electoral-abomination-gtk" \
  --executable "$app/usr/bin/electoral-abomination-qt" \
  --executable "$app/usr/bin/electoral-abomination-tty" \
  --desktop-file electoral-abomination.desktop \
  --icon-file "$app/usr/share/icons/hicolor/scalable/apps/electoral-abomination.svg" \
  --custom-apprun AppRun
# the GTK plugin forces X11 and Adwaita on; GTK picks both well enough itself
sed -i '/^export GDK_BACKEND=/d; /^export GTK_THEME=/d' "$app/apprun-hooks/linuxdeploy-plugin-gtk.sh"
# GTK's own video module isn't used
rm -rf "$app"/usr/lib/gtk-4.0/4.0.0/media
# the intro film: just the GStreamer parts that play a WebM, and what they need (AppRun points GStreamer at them)
gst=$(pkg-config --variable=pluginsdir gstreamer-1.0)
mkdir -p "$app/usr/lib/gstreamer-1.0"
for p in coreelements typefindfunctions playback app matroska vpx opus audioconvert audioresample videoconvertscale volume autodetect pulseaudio alsa; do
  if [ -f "$gst/libgst$p.so" ]; then cp "$gst/libgst$p.so" "$app/usr/lib/gstreamer-1.0/"; else echo "note: no GStreamer plugin \"$p\" here"; fi
done
"$LINUXDEPLOY" --appdir "$app" --deploy-deps-only "$app/usr/lib/gstreamer-1.0"
# Qt wants it, the usual list leaves it to the system, and not every desktop has it
cp -L "$(ldconfig -p | awk '/libOpenGL.so.0 / { print $NF; exit }')" "$app/usr/lib/"
# the Qt window once more, as built: AppRun runs this one on the system's Qt, where there is one, for its themes
mkdir -p "$app/usr/libexec"
cp build/electoral-abomination-qt "$app/usr/libexec/"
LDAI_OUTPUT="$PWD/build/elabs-$version-$arch-native.AppImage" "$LINUXDEPLOY" --appdir "$app" --output appimage
