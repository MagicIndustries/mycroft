#!/usr/bin/env bash
# Regenerate the web console's icon set in packages/client/public from
# mycroft-icon.svg in this directory.
#
#   favicon.svg            the SVG itself
#   favicon.ico            16, 32, 48 (ImageMagick)
#   apple-touch-icon.png   180, flattened onto the tile colour (iOS paints
#                          transparent corners black)
#   icon-192.png, icon-512.png   web manifest icons
#   icon-maskable-512.png  the icon at 80% on a full-bleed tile, so a
#                          launcher's mask never crops the hat
#
# Usage: make-web-icons.sh [source.svg [output-dir]] to build a variant's set
# elsewhere; with no arguments it rebuilds the console's own.
#
# Needs rsvg-convert and ImageMagick: brew install librsvg imagemagick
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
svg="${1:-$here/mycroft-icon.svg}"
out="${2:-$here/../../../packages/client/public}"
tile="#1b1926"
command -v rsvg-convert >/dev/null || { echo "rsvg-convert not found (brew install librsvg)" >&2; exit 1; }
command -v magick >/dev/null || { echo "magick not found (brew install imagemagick)" >&2; exit 1; }
mkdir -p "$out"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT

png() { rsvg-convert --width="$1" --height="$1" --keep-aspect-ratio --format=png --output="$2" "$svg"; }

cp "$svg" "$out/favicon.svg"
for s in 16 32 48; do png "$s" "$tmp/$s.png"; done
magick "$tmp/16.png" "$tmp/32.png" "$tmp/48.png" "$out/favicon.ico"
png 180 "$tmp/180.png"
magick "$tmp/180.png" -background "$tile" -alpha remove -alpha off "$out/apple-touch-icon.png"
png 192 "$out/icon-192.png"
png 512 "$out/icon-512.png"
png 410 "$tmp/410.png"
magick -size 512x512 "xc:$tile" "$tmp/410.png" -gravity center -composite "$out/icon-maskable-512.png"
ls -l "$out"
