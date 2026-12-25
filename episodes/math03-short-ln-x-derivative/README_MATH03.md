# math03 — Why d/dx(ln x) = 1/x (HyperFrames Pack)

Drop-in episode pack for **`tinoc_videos`** built on **HyperFrames** + **MathJax v4 (`mathjax-newcm` SVG)** + **Instrument Serif**, using **Fish Audio `s3-pro-free`**.

## What is inside

* `meta.json` — episode config (`fps: 60`, `1080×1920`, `fishModel: "s3-pro-free"`, `fishSpeed: 1.02`, title, description, tags)
* `script.json` — 7 beats, **106 spoken words** (~44–46s with pauses), exact `[curious]`, `[calm]`, `[satisfied]`, `[break]`, `<slow><emphasis>` tags
* `hyperframes/index.html` — full 46-second near-black (`#09090B`) split-pane animation inside YouTube's strict safe zone (`x: 48–888`, optical center `x = 468`, `y: 288–1248`)
* `hyperframes/assets/sfx_manifest.json` — exact timestamps, dB levels, and the 3 free CC BY 4.0 background track credits
* `YOUTUBE_UPLOAD.md` — ready-to-copy upload sheet (title, description, tags, Studio settings, IST upload time, pinned comment, 48h triage)

## Quick setup in `tinoc_videos`

1. Unzip into your repo root so it creates `episodes/math03-short-ln-x-derivative/`.
2. Make sure `scripts/fish_audio_tts.py` sends HTTP header `model: s3-pro-free` (never misspell it — Fish Audio silently falls back to paid `s3-pro` if the header is wrong or missing!).
3. Generate narration (using `FISH_API_KEY` and `FISH_VOICE_ID` secrets in GitHub Actions) into `hyperframes/assets/narration.mp3`.
4. **Optional background music:** download **Signal to Noise (No Piano Melody)** from Scott Buckley (`https://www.scottbuckley.com.au/library/signal-to-noise/`) or **Dreams Become Real** from Kevin MacLeod (`https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1500027&Search=Search`), mix it at **`-25 dB` under voiceover**, and normalize the final master to **`-14.0 LUFS` / `<= -1.0 dBTP` / `48 kHz`**.
5. Before rendering, run `ffprobe` on `narration.mp3`. If the real audio duration is slightly longer than `46.0s`, raise `fishSpeed` slightly (e.g. `1.05–1.08`) or update `data-duration` in `hyperframes/index.html` so the last word never gets cut off.
6. Render in CI:
   ```bash
   npx hyperframes lint
   npx hyperframes check
   npx hyperframes render --chroma-subsampling 444 --output final.mp4
   ```

## Visual preview

You can open `hyperframes/index.html` in Chrome directly (with internet for MathJax v4 and Instrument Serif) to preview the full 46-second split-pane proof animation before running CI.
