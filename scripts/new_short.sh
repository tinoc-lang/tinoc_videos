#!/usr/bin/env sh
set -eu

if [ "$#" -lt 2 ]; then
  echo "Usage: ./scripts/new_short.sh <slug> \"<Title>\""
  echo "Example: ./scripts/new_short.sh ch01-01-hello \"Hello Tinoc in 11ms\""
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
  "episodeBadge": "$(printf '%s' "$SLUG" | tr '[:lower:]' '[:upper:]')",
  "title": "$TITLE",
  "format": "short",
  "voice": "en-US-AndrewNeural",
  "rate": "+0%",
  "pitch": "+0Hz",
  "youtubeTitle": "$TITLE #tinoc #programming #shorts",
  "youtubeDescription": "Learn Tinoc in 70 sixty-second Shorts! Official repo: https://github.com/tinoc-lang/tinoc.git",
  "tags": ["tinoc", "systems programming", "c", "coding", "shorts"]
}
EOF

cat > "$DIR/script.json" << EOF
{
  "beats": [
    {
      "id": "hook",
      "badge": "TINOC · BETA-V1.0-P1",
      "headline": "$TITLE",
      "filename": "main.tnc",
      "code": "import std.io;\n\nproc main(): i32 {\n    io.printlnf(\"Hello, {}!\", \"Prathmesh\");\n    return 0;\n}",
      "highlightLines": [3],
      "terminal": "",
      "terminalTone": "ok",
      "narration": "Here is how Tinoc runs your first program in eleven milliseconds with zero setup.",
      "pause_after": 0.14
    },
    {
      "id": "cta",
      "badge": "FOLLOW FOR NEXT SHORT",
      "headline": "70 Shorts · Full Tinoc Book",
      "filename": "main.tnc",
      "code": "import std.io;\n\nproc main(): i32 {\n    io.printlnf(\"Hello, {}!\", \"Prathmesh\");\n    return 0;\n}",
      "highlightLines": [],
      "terminal": "$ tinoc run main.tnc\n  ╭─[ debug · builtin ]\n  ╰─ ok  11.30 ms\nHello, Prathmesh!",
      "terminalTone": "ok",
      "narration": "Follow along as we cover all thirty-five chapters of Tinoc in seventy Shorts.",
      "pause_after": 0.35
    }
  ]
}
EOF

echo "Scaffolded $DIR!"
echo "Next:"
echo "  1. Edit $DIR/script.json"
echo "  2. Test voiceover on Termux: python3 scripts/tts.py $DIR"
echo "  3. Push to GitHub to auto-render 1080p60 MP4!"
