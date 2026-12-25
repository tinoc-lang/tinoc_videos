# math04 — Proof that 0 = 1 (Voiceless HyperFrames Pack)

Drop-in episode pack for **`tinoc_videos`** built with **HyperFrames + MathJax v4 (`mathjax-newcm` SVG) + Instrument Serif**, **zero TTS**, and **`Gymnopedie No. 1` (Kevin MacLeod, CC BY 4.0)**.

## Setup (3 quick steps)

1. Download **`Gymnopedie No. 1`** from Kevin MacLeod's official Incompetech page:
   `https://incompetech.com/music/royalty-free/index.html?Search=Search&isrc=USUAN1100787`
2. Trim to **30.0s** and normalize to **`-14.0 LUFS` / `<= -1.0 dBTP` / `48 kHz`**, then save it as:
   `episodes/math04-short-proof-zero-equals-one/hyperframes/assets/bgm.mp3`
   *(Optional one-liner with FFmpeg:)*
   ```bash
   ffmpeg -y -i "Gymnopedie No. 1.mp3" -t 30.0 -af "afade=t=out:st=28.8:d=1.2,loudnorm=I=-14.0:TP=-1.0:LRA=7" -ar 48000 -ac 2 -b:a 192k episodes/math04-short-proof-zero-equals-one/hyperframes/assets/bgm.mp3
   ```
3. Unzip this pack into your `tinoc_videos` root, push to `main`, and run **`Actions → Render Videos`** with:
   * `episode`: `math04-short-proof-zero-equals-one`
   * `render_engine`: `hyperframes`
   * `skip_tts`: **`true`** *(important — zero TTS needed!)*

Note: `render.mjs` checks for `public/audio/math04-short-proof-zero-equals-one.mp3`; if you want the music mixed automatically by `render.mjs` too, also copy `bgm.mp3` to `public/audio/math04-short-proof-zero-equals-one.mp3` — or keep `<audio id="bgm" src="assets/bgm.mp3">` directly inside `hyperframes/index.html`.
