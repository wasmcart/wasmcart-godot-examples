#!/bin/bash
set -e

# Build a Godot wasmcart .wasc archive — Shiny Orbits 3D demo
# Usage: bash pack.sh

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
# What a launcher shows before it runs the cart. CART_AUTHOR sets the author.
TITLE="Shiny Orbits"
DESCRIPTION="A 3D scene: lit bodies orbiting over a reflective floor."
AUTHOR="${CART_AUTHOR:-Luis Montes}"
# The cart's pictures: art/ beside this script (icon.png, cover.png,
# screenshot-1.png ..., or an art.json naming them; see ../AGENTS.md).
ART_DIR="${SCRIPT_DIR}/art"
# Set GODOT_WASM to use the prebuilt release asset.
GODOT_WASMCART="${GODOT_WASMCART:-${SCRIPT_DIR}/../../wasmcart-godot}"
GODOT_WASM="${GODOT_WASM:-${GODOT_WASMCART}/godot/bin/godot.wasmcart.template_release.wasm32.nothreads.wasm}"
# The packer. WASMCART_REPO points at a wasmcart checkout; without one the
# published CLI works just as well (npx wasmcart pack ...).
WASMCART_REPO="${WASMCART_REPO:-${SCRIPT_DIR}/../../wasmcart}"
WASMCART_PACK="${WASMCART_REPO}/bin/wasmcart-pack.js"
ASSETS_DIR="${SCRIPT_DIR}/wasc_assets"

# Check prerequisites
if [ ! -f "${GODOT_WASM}" ]; then
    echo "Error: Godot .wasm not found at ${GODOT_WASM}"
    echo "Build it first: cd ${GODOT_WASMCART} && bash build.sh"
    exit 1
fi

if [ ! -f "${WASMCART_PACK}" ]; then
    echo "Error: wasmcart-pack not found at ${WASMCART_PACK}"
    exit 1
fi

# Step 1: Create game.pck
echo "Creating game.pck..."
node "${SCRIPT_DIR}/make_pck.mjs" "${SCRIPT_DIR}/game.pck"

# Step 2: Prepare assets directory
rm -rf "${ASSETS_DIR}"
mkdir -p "${ASSETS_DIR}"
cp "${SCRIPT_DIR}/game.pck" "${ASSETS_DIR}/"

# Step 3: Pack into .wasc, with its art when there is any
HAVE_ART=""
if [ -d "${ART_DIR}" ]; then HAVE_ART=1; fi
echo "Packing shiny_orbits.wasc..."
# The cart's version is this repo's (the tag at a clean v<semver> tag, else
# <last tag>-dev.g<commit>; wasmcart-pack 0.40.0 or later), not the Godot
# runtime's checkout. CART_VERSION sets it by hand.
node "${WASMCART_PACK}" \
    --wasm "${GODOT_WASM}" \
    --assets "${ASSETS_DIR}" \
    --name "Shiny Orbits" \
    --title "${TITLE}" --description "${DESCRIPTION}" \
    ${AUTHOR:+--author "${AUTHOR}"} \
    ${HAVE_ART:+--art "${ART_DIR}"} \
    --version-from "${SCRIPT_DIR}" ${CART_VERSION:+--version "${CART_VERSION}"} \
    --controls left_stick,right_stick,dpad,a,b,x,y,l,r \
    --width 640 --height 480 \
    -o "${SCRIPT_DIR}/shiny_orbits.wasc"

# Clean up
rm -rf "${ASSETS_DIR}"
rm -f "${SCRIPT_DIR}/game.pck"

echo ""
echo "Done! Test with:"
echo "  npx wasmcart shiny_orbits.wasc"
echo "  npx wasmcart shiny_orbits.wasc --frames 300 --shot out.png   # headless, then look at the frame"
echo "  npx wasmcart check shiny_orbits.wasc                         # what the cart still lacks"
