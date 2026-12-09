#!/bin/bash
# macOS: double-click to open the Electoral Abomination Builder in your browser.
cd "$(dirname "$0")/../.."
if ! command -v node >/dev/null 2>&1; then
  osascript -e 'display alert "Node.js is needed" message "Install Node.js 22 or newer from nodejs.org, then open this again."'
  open "https://nodejs.org/"
  exit 1
fi
exec node tools/builder/server.mjs
