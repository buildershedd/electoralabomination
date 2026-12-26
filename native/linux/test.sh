#!/bin/sh
# The seats of each real election must come out as they did (the figures test-ea/realism holds the web app to).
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
[ $fails = 0 ] && echo "native/linux: ok"
exit $fails
