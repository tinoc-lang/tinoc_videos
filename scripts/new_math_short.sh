#!/usr/bin/env sh
set -eu

if [ "$#" -lt 2 ]; then
  echo "Usage: ./scripts/new_math_short.sh <slug> \"<Title>\""
  echo "Example: ./scripts/new_math_short.sh math02-short-fourier \"One Line of Math Draws Anything\""
  exit 1
fi

SLUG="$1"
TITLE="$2"
DIR="episodes/$SLUG"

if [ -d "$DIR" ]; then
  echo "Error: $DIR already exists."
  exit 1
fi

mkdir -p "$DIR"

cat > "$DIR/meta.json" << EOF
{
  "slug": "$SLUG",
  "episodeBadge": "SHORT · MATH + CODE",
  "format": "short",
  "scene": "$SLUG",
  "fps": 60,
  "engine": "qwen3",
  "voice": "my_voice",
  "qwenModel": "Qwen/Qwen3-TTS-12Hz-1.7B-Base",
  "qwenLanguage": "English",
  "qwenSpeed": 1.04,
  "qwenMaxRetries": 2,
  "qwenBackend": "auto",
  "title": "$TITLE",
  "youtubeTitle": "$TITLE #math #coding #shorts",
  "youtubeDescription": "$TITLE\n\n#math #coding #programming #computerscience #shorts",
  "tags": ["math", "programming", "coding", "math animation", "shorts"]
}
EOF

cat > "$DIR/script.json" << EOF
{
  "beats": [
    {
      "id": "01_hook",
      "badge": "01 · HOOK",
      "headline": "$TITLE",
      "filename": "main.c",
      "code": "// Frame 0 visual hook",
      "narration": "Replace with a punchy zero-boring 1-sentence hook.",
      "pause_after": 0.22
    },
    {
      "id": "02_payoff",
      "badge": "02 · PAYOFF",
      "headline": "Subscribe",
      "filename": "main.c",
      "code": "// Subscribe for more Math + Code",
      "narration": "Subscribe for more math and code.",
      "pause_after": 0.35
    }
  ]
}
EOF

echo "Scaffolded Math + Code Short at $DIR!"
echo "Next:"
echo "  1. Create src/scenes/episodes/$SLUG.tsx and register it in src/scenes/shortRunner.tsx, scripts/render.mjs, and scripts/detect_changed.py"
echo "  2. Edit $DIR/script.json"
echo "  3. Push to GitHub to synthesize with Qwen3-TTS (GPU) and render 1080p60 MP4!"
