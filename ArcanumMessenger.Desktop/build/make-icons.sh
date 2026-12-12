#!/bin/sh
# Renders the PNG sizes electron-builder puts into the Linux packages
# (hicolor theme). Needs rsvg-convert (librsvg).
#   48px and up: build/icon.svg - the mark inset with a margin and shadow,
#                as desktop icons are drawn.
#   up to 32px:  the web client's full-bleed icon.svg - at that size a
#                margin only costs pixels the mark needs.
set -eu
cd "$(dirname "$0")"
mkdir -p icons
for size in 16 24 32; do
    rsvg-convert -w "$size" -h "$size" ../../ArcanumMessenger.Client/public/icon.svg -o "icons/${size}x${size}.png"
done
for size in 48 64 128 256 512; do
    rsvg-convert -w "$size" -h "$size" icon.svg -o "icons/${size}x${size}.png"
done
echo "icons/: $(ls icons | tr '\n' ' ')"
