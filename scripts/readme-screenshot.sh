#!/bin/sh
# Takes the README's picture of a trek: the showcase trek's second stop, stepped in the built trek
# in a real terminal, with no settings of the user's. Saved as docs/assets/trek-stop.png.
set -eu
cd "$(dirname "$0")/.."

bun run build >/dev/null
repo="$(bun scripts/showcase-repo.ts | tail -1)"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT

XDG_CONFIG_HOME="$out/config" bun packages/tui/test/capture-terminal.ts "$out/stop" \
  --size 130x28 --cwd "$repo" --keys "enter n" -- main...feature
cp "$out/stop-dark.png" docs/assets/trek-stop.png
echo "saved docs/assets/trek-stop.png"
