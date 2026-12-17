#!/bin/bash
set -e

# Build a Godot wasmcart .wasc archive — GDQuest RoboBlast TPS
# Usage: bash pack.sh

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJ_DIR="${SCRIPT_DIR}/project"
# What a launcher shows before it runs the cart. CART_AUTHOR sets the author.
TITLE="RoboBlast TPS"
DESCRIPTION="A 3D third-person action game: run, jump, shoot and throw grenades at robots across a grassy island."
AUTHOR="${CART_AUTHOR:-GDQuest}"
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
MAKE_PCK="${SCRIPT_DIR}/../make_pck.mjs"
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

if ! grep -qs "^4[.]8[.]stable[.]" "${PROJ_DIR}/.godot/import-version" || [ ! -d "${PROJ_DIR}/.godot/imported" ]; then
    echo "Error: Missing Godot 4.8 import. Run prepare.sh first."
    exit 1
fi

# Step 1: Create game.pck from project directory
echo "Creating game.pck..."
node "${MAKE_PCK}" "${PROJ_DIR}" "${SCRIPT_DIR}/game.pck" --patch-renderer

# Step 2: Prepare assets directory
rm -rf "${ASSETS_DIR}"
mkdir -p "${ASSETS_DIR}"
cp "${SCRIPT_DIR}/game.pck" "${ASSETS_DIR}/"

# Step 3: Pack into .wasc, with its art when there is any
HAVE_ART=""
if [ -d "${ART_DIR}" ]; then HAVE_ART=1; fi
echo "Packing roboblast.wasc..."
# The cart's version is this repo's (the tag at a clean v<semver> tag, else
# <last tag>-dev.g<commit>; wasmcart-pack 0.40.0 or later), not the Godot
# runtime's checkout. CART_VERSION sets it by hand.
node "${WASMCART_PACK}" \
    --wasm "${GODOT_WASM}" \
    --assets "${ASSETS_DIR}" \
    --name "RoboBlast TPS" \
    --title "${TITLE}" --description "${DESCRIPTION}" \
    ${AUTHOR:+--author "${AUTHOR}"} \
    ${HAVE_ART:+--art "${ART_DIR}"} \
    --version-from "${SCRIPT_DIR}" ${CART_VERSION:+--version "${CART_VERSION}"} \
    --controls left_stick,right_stick,left_trigger,right_trigger,a,b,x,y,start \
    --width 1920 --height 1080 \
    -o "${SCRIPT_DIR}/roboblast.wasc"

# Clean up
rm -rf "${ASSETS_DIR}"
rm -f "${SCRIPT_DIR}/game.pck"

echo ""
echo "Done! Test with:"
echo "  npx wasmcart roboblast.wasc"
echo "  npx wasmcart roboblast.wasc --frames 300 --shot out.png   # headless, then look at the frame"
echo "  npx wasmcart check roboblast.wasc                         # what the cart still lacks"
