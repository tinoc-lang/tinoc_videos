# `tinoc_videos` — Programmatic YouTube Video & TTS Engine

Automated **Script -> Studio Voice -> 1080p60 MP4** pipeline built with **Revideo**, **Kokoro-82M** (free near-human CPU TTS), optional **Custom `.wav` Voice Mode** (your own voice or cloned `.wav` aligned automatically with `faster-whisper`), **FFmpeg** studio vocal EQ + `-14 LUFS` YouTube loudness normalization, and **per-episode incremental GitHub Actions** so only new or modified episodes render.

## What's Inside

- **Multi-Engine Voice Pipeline (`scripts/tts.py`)**:
  - `engine: "kokoro"` *(default for new episodes)*: **Kokoro-82M** (`am_michael`, `am_fenrir`, `bm_george`, etc., `speed: 1.06`) + `faster-whisper` word-level timestamps.
  - `engine: "audio"`: Drop your own recorded or cloned `voice.wav` (or `.mp3`/`.m4a`) into `episodes/<slug>/voice.wav` and set `"audioFile": "voice.wav"` in `meta.json` — `tts.py` automatically runs studio EQ, `-14 LUFS` loudness normalization, and `faster-whisper` word alignment.
  - `engine: "edge"`: Legacy `edge-tts` support for older episodes.
- **Studio Audio Mastering**: High-pass filter (75 Hz), warm vocal EQ (+2 dB @ 200 Hz, +1.5 dB @ 3.5 kHz), gentle compression, `-14 LUFS` EBU R128 normalization, and optional `-34 dB` ambient background music (`"bgMusic": "assets/ambient.mp3"`).
- **True Per-Episode CI Caching (`scripts/detect_changed.py` + `.github/workflows/render.yml`)**:
  - Dedicated scene modules live under `src/scenes/episodes/` (`cpp01WhyCppFailed.tsx`, `long01.tsx`, `genericWide.tsx`).
  - Editing or adding one episode (or its dedicated scene file) **never** re-renders untouched episodes.
  - If a commit touches zero episodes (e.g., `README.md`), GitHub Actions exits early in seconds without installing Chromium or Python TTS packages.
- **Ready-to-Render Video #1**: `episodes/cpp01-why-cpp-failed-better-c/` (*"Why C++ Failed to Become a 'Better C'"*) with C/C++/ASM syntax highlighting, 6 kinetic beats, and YouTube end-screen safe zones.

## Quick Start (Android Termux + GitHub Actions)

```sh
# 1. Inspect what changed locally
python3 scripts/detect_changed.py

# 2. Push to GitHub -> Actions renders ONLY the new/modified episode
git status
git add .
git commit -m "Upgrade engine to Kokoro-82M + add cpp01 episode"
git push

# 3. Download the finished 1080p60 MP4 + SRT directly to Termux
./scripts/download_latest.sh
```

You can also trigger any single episode manually in the GitHub app:
**Actions -> Render Tinoc Videos -> Run workflow -> `episodes`: `cpp01-why-cpp-failed-better-c`** (or `changed` / `all`).

## Adding a New Episode

1. Create `episodes/<slug>/meta.json` and `episodes/<slug>/script.json`.
2. *(Optional)* Add a dedicated scene module under `src/scenes/episodes/<name>.tsx` and register it in:
   - `src/scenes/longRunner.tsx`
   - `scripts/detect_changed.py` (`SCENE_MODULE_TO_SLUG`)
   - `scripts/render.mjs` (`SCENE_MODULE_BY_SLUG`)
3. Commit and push — only `<slug>` will render on CI.

## Using Your Own Voice (`.wav` Mode)

1. Save your voiceover as `episodes/<slug>/voice.wav` (or `.m4a` / `.mp3`).
2. In `episodes/<slug>/meta.json`, set:
   ```json
   "engine": "audio",
   "audioFile": "voice.wav"
   ```
3. Push to GitHub — `tts.py` masters the audio to `-14 LUFS`, extracts exact word timestamps with `faster-whisper`, and syncs every animation cue automatically.
