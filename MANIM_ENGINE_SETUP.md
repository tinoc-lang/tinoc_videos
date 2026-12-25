# Manim Engine Upgrade (`tinoc_videos` Tri-Engine CI)

Adds **Manim Community (`TransformMatchingTex`)** as a 3rd automatic render engine alongside **Revideo** and **HyperFrames**.

## Why Manim
- Exact **token-by-token SVG gliding** (`TransformMatchingTex`) — matching LaTeX symbols stay solid white and glide smoothly to their new spot while only changed tokens morph.
- Native **Computer Modern LaTeX** + `SurroundingRectangle` clockwise QED box.
- Pure `#000000` black, `1080×1920`, `60 fps`, auto-muxed with `-14 LUFS` background music.

## How to use for `math04` and all future Shorts
1. Unzip this pack into your `tinoc_videos` root folder and push to `main`.
2. CI sees `"renderEngine": "manim"` in `meta.json`, skips TTS automatically, renders with Manim at `60 fps`, muxes `bgm.mp3`, runs QA, and publishes to `latest-renders`.
3. For future episodes (`math05`, `math06`, ...), copy `episodes/math04-short-proof-zero-equals-one/manim/scene.py`, edit the LaTeX steps, and set `"renderEngine": "manim"` in `meta.json`.
