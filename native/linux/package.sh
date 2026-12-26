#!/bin/sh
# Builds everything and packs it as a .deb in build/: the three fronts, the engine and its data.
set -eu
cd "$(dirname "$0")"
./build-resources.sh
make
version=$(node -p "require('../../package.json').version")
arch=$(dpkg --print-architecture)
root=$PWD/build/deb
rm -rf "$root"
make install DESTDIR="$root" PREFIX=/usr
mkdir -p "$root/DEBIAN"
# the libraries the programs link to, as Debian names their packages
work=$(mktemp -d)
mkdir "$work/debian"
printf 'Source: electoral-abomination\n' > "$work/debian/control"
depends=$(cd "$work" && dpkg-shlibdeps -O "$root"/usr/bin/* | sed -n 's/^shlibs:Depends=//p')
rm -rf "$work"
cat > "$root/DEBIAN/control" <<EOF
Package: electoral-abomination
Version: $version
Architecture: $arch
Maintainer: buildershedd <noreply@users.noreply.github.com>
Section: education
Priority: optional
Installed-Size: $(du -sk "$root/usr" | cut -f1)
Depends: $depends
Homepage: https://github.com/buildershedd/electoralabomination
Description: elections under different rules
 Rebuild the United States or another country under different electoral rules
 and see who would win. GTK 4, Qt 6 and terminal programs, one engine.
EOF
dpkg-deb --root-owner-group --build "$root" "build/electoral-abomination_${version}_$arch.deb"
