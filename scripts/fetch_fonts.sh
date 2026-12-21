#!/usr/bin/env sh
set -eu

mkdir -p public/fonts

UA="Mozilla/5.0 (compatible; tinoc-videos-font-fetcher/1.0)"
BASE="https://raw.githubusercontent.com/google/fonts/main/ofl/stixtwotext"

echo "[fonts] Downloading STIX Two Text variable fonts (SIL OFL 1.1)..."
curl -fsSL -A "$UA" "$BASE/STIXTwoText%5Bwght%5D.ttf" -o public/fonts/STIXTwoText-Variable.ttf
curl -fsSL -A "$UA" "$BASE/STIXTwoText-Italic%5Bwght%5D.ttf" -o public/fonts/STIXTwoText-Italic-Variable.ttf
curl -fsSL -A "$UA" "$BASE/OFL.txt" -o public/fonts/OFL-STIXTwoText.txt

echo "[fonts] Done:"
ls -lh public/fonts/
