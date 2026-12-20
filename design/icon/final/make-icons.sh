#!/usr/bin/env bash
# Regenerate the Mycroft icon PNGs from mycroft-icon.svg in this directory.
#
#   Renders the SVG with rsvg-convert (librsvg: `brew install librsvg`) at
#   every size in $sizes into png/mycroft-icon-<size>.png, transparent outside
#   the rounded tile. librsvg draws the drop shadows and the hat's glow the
#   same way Chrome does, so no headless browser is needed.
#
# The web console icons come from make-web-icons.sh; for desktop packaging
# feed png/mycroft-icon-1024.png to `tauri icon` or an .icns builder.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
svg="$here/mycroft-icon.svg"
out="$here/png"
sizes="1024 512 256 128 64 32 16"

command -v rsvg-convert >/dev/null || { echo "rsvg-convert not found (brew install librsvg)" >&2; exit 1; }
mkdir -p "$out"

for size in $sizes; do
  rsvg-convert --width="$size" --height="$size" --keep-aspect-ratio \
    --format=png --output="$out/mycroft-icon-$size.png" "$svg"
  echo "  ${size}x${size}  png/mycroft-icon-$size.png"
done
