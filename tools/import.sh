#!/usr/bin/env bash
# Import the vendored project. Never replace it with upstream HEAD.
set -euo pipefail
editor=${GODOT_EDITOR:-godot}
version=$("$editor" --version)
[[ "$version" == 4.8.stable.* ]] || { echo "Set GODOT_EDITOR to Godot 4.8 stable (found $version)" >&2; exit 1; }
[[ -f "$1/project.godot" ]]
log=$(mktemp)
trap 'rm -f "$log"' EXIT
rm -rf "$1/.godot"
"$editor" --headless --path "$1" --import 2>&1 | tee "$log"
if grep -Eq '(^| )ERROR:|SCRIPT ERROR:' "$log" || [[ ! -d "$1/.godot/imported" ]]; then
    echo "Asset import failed for $1" >&2
    exit 1
fi
echo "$version" > "$1/.godot/import-version"
