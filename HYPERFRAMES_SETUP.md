# Dual-Engine Setup: Revideo + HyperFrames

Your repo now supports **both** animation engines side by side:
- **Revideo** stays the default (`"renderEngine": "revideo"` in `meta.json`). Nothing breaks for existing episodes.
- **HyperFrames** lives in its own isolated `hyperframes/` folder so its browser dependencies never clash with Revideo.
- Both engines share the **exact same cached Fish Audio MP3**, `.srt` captions, 2-pass FFmpeg loudness mastering (`-14.0 LUFS / -1.0 dBTP`), SFX mixer, BT.709 color tagging, and `scripts/qa.mjs` check.

## 1. Re-render `math02` with HyperFrames ($0 TTS — uses cached v4 audio)

### On GitHub Actions (Recommended)
1. Unzip this package into your `tinoc_videos` root folder and push to `main`.
2. Open **Actions -> Render Videos -> Run workflow** with:
   - `episode`: `math02-short-coin-paradox`
   - `render_engine`: `hyperframes`
   - `skip_tts`: **`true`**
   - `force`: **`true`**
3. Download `math02-short-coin-paradox.mp4` and `math02-short-coin-paradox.qa.json` from the `latest-renders` release.

### Locally (Node 22.19+ and FFmpeg 5.0+ required)
```bash
npm --prefix hyperframes install
node scripts/render.mjs --only math02-short-coin-paradox --engine hyperframes --skip-tts --force --workers 2
node scripts/qa.mjs output/math02-short-coin-paradox.mp4 --json output/math02-short-coin-paradox.qa.json
```

## 2. Live Browser Preview & Contract Checks
```bash
npx --prefix hyperframes hyperframes lint episodes/math02-short-coin-paradox/hyperframes
npx --prefix hyperframes hyperframes check episodes/math02-short-coin-paradox/hyperframes --safe-zone shorts
npx --prefix hyperframes hyperframes preview episodes/math02-short-coin-paradox/hyperframes
```

## 3. Switch Any Future Episode to HyperFrames
Add these two fields to `episodes/<slug>/meta.json`:
```json
"renderEngine": "hyperframes",
"hyperframesEntry": "episodes/<slug>/hyperframes"
```
Leave them out (or set `"revideo"`) to keep using Revideo.

## What's Inside `math02-short-coin-paradox/hyperframes/`
- `index.html` — Deterministic `hf-seek` port of `math02` v4 (`1080×1920`, `60 fps`, `36.833333s`).
  - Zero external CDN dependencies (works 100% offline).
  - Pure inline vector SVG math (`N_out = R/r + 1` and `N_in = R/r - 1`) — zero MathJax runtime race.
  - Pure absolute positioning for all 5 choices + green `[4?]` badge (zero overlap).
  - Live `0 → 4` spin counter + seeded `mulberry32` spark burst + `80,072 → 300,000` counter.
  - Pixel-clean reset back to Frame 0 during the final 1.2s.
- `assets/narration.mp3` — Your exact cached v4 Fish Audio voice track (`36.888s`).
- `assets/narration.srt` & `assets/transcript.json` — All 34 v4 caption cues.
- `assets/fonts/STIXTwoText-*.ttf` — Local bundled fonts (no system fallback drift).
