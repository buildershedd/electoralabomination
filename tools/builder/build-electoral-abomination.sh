#!/bin/bash
# Linux: run (or double-click and choose Run) to open the Electoral Abomination Builder in your browser.
cd "$(dirname "$0")/../.."
if ! command -v node >/dev/null 2>&1; then
  msg="Node.js is needed. Install Node.js 22 or newer from https://nodejs.org/ and run this again."
  command -v zenity >/dev/null && zenity --error --text="$msg" || echo "$msg"
  exit 1
fi
exec node tools/builder/server.mjs
