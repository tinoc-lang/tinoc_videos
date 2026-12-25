# math04 — Proof that 0 = 1 (Auto-CI Voiceless Pack)

Drop-in episode pack for **`tinoc_videos`**. Everything is ready to push and render automatically.

## What's included

- **Music already bundled**: `Gymnopedie No. 1` (Kevin MacLeod, CC BY 4.0), trimmed to 30.0s with a smooth fade-in/out and mastered to `-14.0 LUFS` (`48 kHz`, stereo, `192 kbps`). Saved at both:
  - `episodes/math04-short-proof-zero-equals-one/hyperframes/assets/bgm.mp3`
  - `public/audio/math04-short-proof-zero-equals-one.mp3`
- **Auto-CI workflow**: `.github/workflows/render.yml` now detects `"voiceless": true` or `"engine": "none"` in `meta.json`. When you push to `main`, CI automatically skips `scripts/tts.py`, links `bgm.mp3` if needed, and renders with HyperFrames.
- **Episode files**: `meta.json`, `script.json`, `hyperframes/index.html`, and `YOUTUBE_UPLOAD.md`.

## How to run

Unzip this pack into your `tinoc_videos` root folder and push to `main`. No manual `workflow_dispatch` or `skip_tts` toggle is needed.
