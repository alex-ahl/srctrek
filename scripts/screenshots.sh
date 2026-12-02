#!/bin/sh
# Takes the README's and the site's pictures of trek, in a dark and a light terminal's colours: a
# stop and the route map, from the built trek in a real terminal on the showcase repo; the landing
# page, and a build beside it, drawn from their sample data.
set -eu
cd "$(dirname "$0")/.."

assets=site/src/assets
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT

bun run build >/dev/null
repo="$(bun scripts/showcase-repo.ts | tail -1)"

# trek stepped on the showcase repo, with no settings of the user's: <name> <size> <keys>
stepped() {
  XDG_CONFIG_HOME="$out/config" bun packages/tui/test/capture-terminal.ts "$out/$1" \
    --size "$2" --cwd "$repo" --keys "$3" -- main...feature >/dev/null
  cp "$out/$1-dark.png" "$assets/$1-dark.png"
  cp "$out/$1-light.png" "$assets/$1-light.png"
}

stepped stop 130x28 "enter n"
stepped route 110x30 "enter n r"
cp "$assets/stop-dark.png" docs/assets/trek-stop.png

bun packages/tui/test/capture-screens.tsx "$out/screens" landing-split landing-split-building \
  >/dev/null
for palette in dark light; do
  cp "$out/screens/landing-split-110x30-$palette.png" "$assets/landing-$palette.png"
  cp "$out/screens/landing-split-building-110x30-$palette.png" "$assets/building-$palette.png"
done

echo "saved docs/assets/trek-stop.png and the site's pictures in $assets"
