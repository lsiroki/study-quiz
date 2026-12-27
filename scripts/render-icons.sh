#!/usr/bin/env bash
# Renders the PNG app icons in public/icons/ from public/icons/icon.svg and
# assets/icon-maskable.svg with headless Chrome. Run it after changing either SVG.
set -euo pipefail
cd "$(dirname "$0")/.."
chrome=${CHROME:-google-chrome}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

render() { # <svg> <size> <png>
  printf '<html><body style="margin:0"><img src="file://%s" style="width:%spx;height:%spx;display:block"></body></html>' \
    "$PWD/$1" "$2" "$2" > "$tmp/page.html"
  "$chrome" --headless=new --disable-gpu --hide-scrollbars --default-background-color=00000000 \
    --allow-file-access-from-files --window-size="$2,$2" --screenshot="$tmp/out.png" \
    "file://$tmp/page.html" >/dev/null 2>&1
  cp "$tmp/out.png" "$3"
}

render public/icons/icon.svg 192 public/icons/icon-192.png
render public/icons/icon.svg 512 public/icons/icon-512.png
render assets/icon-maskable.svg 512 public/icons/icon-maskable-512.png
render assets/icon-maskable.svg 180 public/icons/apple-touch-icon.png
echo "Icons written to public/icons/"
