#!/usr/bin/env sh
set -eu

echo "==> Setting up tinoc_videos for Android Termux..."

if command -v pkg >/dev/null 2>&1; then
  pkg update -y
  pkg install -y python python-pip ffmpeg git gh
else
  echo "Not running inside Termux (no 'pkg'). Ensure python3, pip, ffmpeg, git, and gh are installed."
fi

# Never run `pip install --upgrade pip` on Termux (pkg manages python-pip)
pip install --upgrade edge-tts

echo ""
echo "==> Verifying installed tools:"
python3 --version
ffmpeg -version | head -n 1
edge-tts --version
echo ""
echo "Done! Test Video #1 voiceover + captions right now with:"
echo "  python3 scripts/tts.py episodes/ep00-meet-tinoc"
