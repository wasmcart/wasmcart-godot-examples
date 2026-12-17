#!/usr/bin/env bash
# Run with the matching stock editor's dummy rendering and audio drivers.
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
editor=${GODOT_EDITOR:-godot}
for game in hello_godot shiny_orbits warring_lords kenney_platformer roboblast; do
  if [[ -f "$game/make_pck.mjs" ]]; then
    node "$game/make_pck.mjs" "$work/game.pck"
  else
    node make_pck.mjs "$game/project" "$work/game.pck" --patch-renderer
  fi
  "$editor" --headless --main-pack "$work/game.pck" --script "$PWD/tools/test-scene.gd" --quit-after 600 >"$work/log" 2>&1 || { cat "$work/log"; exit 1; }
  if grep -E 'SCRIPT ERROR:|^ERROR:|Parse Error:' "$work/log"; then
    echo "Failed $game" >&2
    exit 1
  fi
  grep -q "Scene completed" "$work/log"
  echo "Passed $game"
done
