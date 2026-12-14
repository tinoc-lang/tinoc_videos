#!/usr/bin/env sh
set -eu

DEST="${1:-/sdcard/Download/TinocVideos}"
if [ ! -d "/sdcard/Download" ]; then
  DEST="./output"
fi

mkdir -p "$DEST"
echo "==> Downloading latest rendered Tinoc videos to $DEST ..."
gh release download latest-renders --dir "$DEST" --clobber
echo "==> Done! Files saved in $DEST:"
ls -lh "$DEST"
