# `tinoc_videos` — Programmatic YouTube Shorts & Tutorial Engine

Automated **Code -> Voice -> 1080p60 MP4** pipeline for **The Tinoc Programming Book** (70 Shorts across 35 Chapters + long-form tutorials).

Built with **Revideo** (Motion Canvas's headless-rendering fork), **`edge-tts`** (free neural voiceovers + exact word-level timestamps), **FFmpeg** (`-14 LUFS` YouTube loudness normalization), and **incremental GitHub Actions** that only render **new or updated** episodes.

## Quick Start on Android Termux

```sh
# 1. One-time setup (installs python, ffmpeg, git, gh, edge-tts)
chmod +x scripts/*.sh
./scripts/termux_setup.sh

# 2. Test Video #1 voiceover + word timings + SRT captions right on your phone!
python3 scripts/tts.py episodes/ep00-meet-tinoc

# 3. Check what changed (SHA-256 incremental cache)
python3 scripts/detect_changed.py
```

Running `scripts/tts.py` generates:
- `public/audio/ep00-meet-tinoc.mp3` (play it on Termux with `termux-media-player play public/audio/ep00-meet-tinoc.mp3` or copy to `/sdcard/Download/`)
- `episodes/ep00-meet-tinoc/generated/render_data.json` (exact beat durations + word-level karaoke timings)
- `output/ep00-meet-tinoc.srt` (ready-to-upload YouTube captions)

## Auto-Render 1080p60 MP4 on GitHub Actions (Zero PC Needed)

1. Push this repo to GitHub (`main` branch).
2. The workflow `.github/workflows/render.yml` triggers automatically on push and renders **only episodes modified in that commit** (using `git diff` + cached `node_modules` & Chromium).
3. Download your finished MP4 straight to your Android Downloads folder from Termux:

```sh
./scripts/download_latest.sh
```

You can also trigger a render manually from the GitHub app (**Actions -> Render Tinoc Videos -> Run workflow**) and pass a single slug (e.g. `ep00-meet-tinoc`), `changed`, or `all`.

## Creating the Next Short (2 Shorts per Chapter)

```sh
./scripts/new_short.sh ch01-01-hello "Hello Tinoc in 11ms"
# Edit episodes/ch01-01-hello/script.json
python3 scripts/tts.py episodes/ch01-01-hello
git add episodes/ch01-01-hello && git commit -m "Add ch01-01-hello" && git push
```

## Rendering Locally on Linux / macOS / Windows PC

```sh
npm install
python3 scripts/tts.py episodes/ep00-meet-tinoc
npm run render                  # incremental (skips unchanged episodes)
npm run editor                  # optional live browser preview at http://localhost:9000
```
