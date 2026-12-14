# Tinoc Videos — Step-by-Step Production Checklist (`STEPS.md`)

Keep this file as your quick backup guide whenever you create a new YouTube Short or tutorial video from **Termux**.

---

## 1. One-Time Setup (Only Needed Once on a New Phone)

```sh
unzip tinoc_videos_v3.zip
cd tinoc_videos
chmod +x scripts/*.sh
./scripts/termux_setup.sh
```

Make sure GitHub CLI is logged in (`gh auth status`) so you can watch builds and download MP4s from Termux.

---

## 2. Create a New Short (2 Shorts per Book Chapter)

```sh
# Syntax: ./scripts/new_short.sh <slug> "<Short Headline>"
./scripts/new_short.sh ch01-01-hello "Hello Tinoc in 11ms"
```

This creates:
- `episodes/ch01-01-hello/meta.json` (title, voice, format `short` or `wide`, YouTube tags)
- `episodes/ch01-01-hello/script.json` (the beats: code, highlighted lines, terminal output, narration)

---

## 3. Generate & Test Voiceover on Termux

After editing `episodes/<slug>/script.json`:

```sh
python3 scripts/tts.py episodes/<slug>
```

Check the output:
- Audio file: `public/audio/<slug>.mp3`
- Captions file: `output/<slug>.srt`
- Sync data: `episodes/<slug>/generated/render_data.json`

Listen on your phone before rendering:

```sh
cp public/audio/<slug>.mp3 /sdcard/Download/
```

*(If you tweak `script.json` and want to re-run TTS, just run `python3 scripts/tts.py episodes/<slug>` again—it auto-detects changes! Pass `--force` to force regeneration.)*

---

## 4. Check What Will Render (Incremental Cache Check)

```sh
python3 scripts/detect_changed.py
```

Only **new or modified** episodes are listed. Previous unchanged episodes are skipped automatically.

---

## 5. Push to GitHub & Render 1080p60 MP4 in the Cloud

```sh
git add .
git commit -m "Add <slug>"
git push
gh run watch
```

- GitHub Actions renders **only the changed episode(s)** at `1080×1920` 60fps with `-14 LUFS` normalized audio and word-synced captions.
- You can also trigger a manual render from the GitHub app: **Actions → Render Tinoc Videos → Run workflow** (`changed`, `all`, or a single slug).

---

## 6. Download Finished MP4 & `.srt` to Your Phone

```sh
./scripts/download_latest.sh
```

This downloads the latest rendered `.mp4` and `.srt` files straight into ``output/`` ready for YouTube Studio upload.

---

## Quick Troubleshooting

- **TTS pronunciation tweak:** Edit `SPOKEN_REPLACEMENTS` in `scripts/tts.py` (for example `"Tinoc" -> "Tinawk"`), then re-run `python3 scripts/tts.py episodes/<slug> --force`.
- **Force re-render all videos** (e.g., after changing `src/shared/theme.ts`): run **Actions → Render Tinoc Videos → Run workflow** with `episode: all` and `force: true`.
- **Voice options:** Change `"voice"` in `meta.json` (great English neural voices: `"en-US-AndrewNeural"`, `"en-US-BrianNeural"`, `"en-IN-PrabhatNeural"`).
