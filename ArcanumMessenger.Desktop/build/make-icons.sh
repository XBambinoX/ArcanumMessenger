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

# Tray icons (64px): the full-bleed mark, and the same with an unread
# badge - 1 to 9, then "9+". Drawn here because the main process can't put
# text on an image at runtime.
mkdir -p tray
rsvg-convert -w 64 -h 64 ../../ArcanumMessenger.Client/public/icon.svg -o tray/tray.png
base=$(base64 -w0 tray/tray.png)
badge() { # $1 = text, $2 = output file
    if [ "${#1}" -gt 1 ]; then
        shape='<rect x="20" y="0" width="44" height="36" rx="18"/>'; cx=42; size=21
    else
        shape='<circle cx="46" cy="18" r="18"/>'; cx=46; size=25
    fi
    cat > tray/badge.svg <<SVG
<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
<image href="data:image/png;base64,$base" width="64" height="64"/>
<g fill="#EF4444">$shape</g>
<text x="$cx" y="18" dy="0.36em" text-anchor="middle" fill="#fff"
      font-family="Noto Sans, DejaVu Sans, Liberation Sans, sans-serif"
      font-weight="700" font-size="$size">$1</text>
</svg>
SVG
    rsvg-convert -w 64 -h 64 tray/badge.svg -o "$2"
}
for n in 1 2 3 4 5 6 7 8 9; do badge "$n" "tray/tray-$n.png"; done
badge "9+" tray/tray-9plus.png
rm tray/badge.svg
echo "tray/: $(ls tray | tr '\n' ' ')"
