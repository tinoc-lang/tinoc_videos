# `vox01-short-greedy-meshing` — HyperFrames + Three.js Drop-in

This episode runs on your **HyperFrames** engine (`renderEngine: "hyperframes"`) at **`1080×1920`, `30 fps`** (`2,550` frames for `85s`) so it renders fast on GitHub Actions `ubuntu-latest` CPU (SwiftShader).

## Drop-In Steps (3 Commands)
1. Unzip `episodes/vox01-short-greedy-meshing/` into your `tinoc_videos` repo root.
2. *(Optional for 100% offline CI determinism)* Download `three.module.js` (`0.170.0`) into `episodes/vox01-short-greedy-meshing/hyperframes/vendor/three.module.js` and swap the import line in `index.html`. By default it loads `https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js`.
3. Push to GitHub — your existing `render.yml` workflow detects `vox01-short-greedy-meshing` via `scripts/detect_changed.py`, generates Fish Audio TTS from `script.json`, runs HyperFrames + SwiftShader, and outputs the final MP4.

## SwiftShader Smoke Test (Recommended First Run)
Before rendering all `2,550` frames, verify determinism and frame time on a 3-frame snapshot:
```bash
cd episodes/vox01-short-greedy-meshing/hyperframes
npx hyperframes snapshot --at 4,0,4 --no-end
```
Both `4s` captures should be byte-identical.

## Design Rules Already Built In
- Pure `hf-seek` listener reading `e.detail.time` (zero `requestAnimationFrame`, zero `Date.now()`).
- `window.__hf.buildReady['three-scene']` warm-up with `compileAsync` + 1 throwaway render + 1-pixel `gl.readPixels` so SwiftShader never stalls on frame 0.
- Zero `EffectComposer`, zero `UnrealBloomPass`, zero real-time shadow maps (uses static contact shadow plane + matte key/rim lighting).
- All text, counters, and captions rendered in crisp native HTML/CSS (never dynamic `CanvasTexture`).
- **30 fps** default (`fps: 30` in `meta.json`) cuts CI render time in half compared to 60 fps.
