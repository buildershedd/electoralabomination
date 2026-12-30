#!/bin/sh
# The seats of each real election must come out as they did (the figures test-ea/realism holds the web app to),
# and every screen must open.
set -eu
cd "$(dirname "$0")"
XDG_CONFIG_HOME=$(mktemp -d)
export XDG_CONFIG_HOME EA_DATA="$PWD/build/resources" LANGUAGE=en
trap 'rm -rf "$XDG_CONFIG_HOME"' EXIT
fails=0
# election, total seats, then "party name=seats" …
check() {
  id=$1 total=$2
  shift 2
  rm -rf "$XDG_CONFIG_HOME"/*
  out=$(build/electoral-abomination-tty --print --set "election=tpl:$id")
  for want in "total=$total" "$@"; do
    got=$(printf '%s\n' "$out" | awk -F'\t' -v n="${want%=*}" '$1 == n { print $2 }')
    [ "$got" = "${want#*=}" ] || { echo "$id: ${want%=*} is ${got:-missing}, not ${want#*=}"; fails=1; }
  done
}
check uk 650 "Labour=412" "Conservative=121"
check ca 343 "Liberal Party=169" "Conservative Party=144"
check fr 558 "New Popular Front=176" "Ensemble=146" "National Rally=142"
check au 150 "Labor=94" "Liberal–National Coalition=43"
# the other screens, printed: the election, the screen, what it has to say
screen() {
  rm -rf "$XDG_CONFIG_HOME"/*
  out=$(build/electoral-abomination-tty --set "$1" --page "$2")
  printf '%s\n' "$out" | grep -qF -- "$3" || { echo "$1 $2: no \"$3\""; printf '%s\n' "$out" | head -20; fails=1; }
}
screen election=tpl:uk parties "Conservative"
screen election=tpl:uk issues "Simple: three axes"
screen election=tpl:uk coalition "Labour have a majority alone"
screen election=tpl:de coalition "Coalition:"
screen election=tpl:de talks "Make the offer (5 left)"
screen election=tpl:uk simulate "average of 1,000 runs"
screen election=tpl:uk infobox "326 seats needed for a majority"
screen chamber=president tickets "Democratic"
screen chamber=president ticket:D "Running mate"
screen chamber=president night "[ Play ]"
screen chamber=president borders "New state"
screen chamber=president command "Type help"
screen chamber=house settings:plain "English"
# a real .elabs file (compressed, as the web app writes it) opens; a damaged one is refused
rm -rf "$XDG_CONFIG_HOME"/*
file="$XDG_CONFIG_HOME/a scenario.elabs"
node --experimental-strip-types --no-warnings -e '
  const fs = require("node:fs");
  import(process.argv[1]).then(async (m) => fs.writeFileSync(process.argv[2], await m.encodeElabs({ settings: { chamber: "s" }, pictures: {} })));
' "$PWD/../../src/state/elabs.ts" "$file"
build/electoral-abomination-tty "$file" --print | grep -q "Senate" || { echo "a .elabs file didn't open"; fails=1; }
# and what the app saves, the web app reads
rm -rf "$XDG_CONFIG_HOME"/*
build/electoral-abomination-tty --set chamber=senate --save "$file"
node --experimental-strip-types --no-warnings -e '
  import(process.argv[1]).then(async (m) => { const s = await m.decodeElabs(require("node:fs").readFileSync(process.argv[2])); if (s.settings.c !== "s") process.exit(1); });
' "$PWD/../../src/state/elabs.ts" "$file" || { echo "a saved .elabs file didn't read back"; fails=1; }
printf 'ELABS\001\001junk' >"$file"
if build/electoral-abomination-tty "$file" --print >/dev/null 2>&1; then echo "a damaged .elabs file was accepted"; fails=1; fi
[ $fails = 0 ] && echo "native/linux: ok"
exit $fails
