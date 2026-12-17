#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for game in kenney_platformer roboblast; do
  bash "$game/prepare.sh"
done
bash tools/test-packs.sh
carts=()
for game in hello_godot shiny_orbits warring_lords kenney_platformer roboblast; do
  bash "$game/pack.sh"
  carts+=("$game/$game.wasc")
done
node "${WASMCART_REPO:-../wasmcart}/bin/wasmcart-check.js" --strict "${carts[@]}"
