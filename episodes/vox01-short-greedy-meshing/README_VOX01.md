# `vox01-short-greedy-meshing` (v2 — Full Sync + Real Greedy Animation)

## What Changed in v2
1. **Zero Audio Cutoff**: `data-duration` and `meta.json` now match your real **`109.2s`** Fish Audio narration (`assets/narration.mp3` bundled directly).
2. **Real SRT-Synced Beats**: Every animation beat and caption aligns with the exact timestamps from your Fish Audio render (`0–12.1s`, `12.1–33.6s`, `33.6–61.7s`, `61.7–76.75s`, `76.75–95.0s`, `95.0–109.2s`).
3. **Real Step-by-Step Greedy Meshing**: No fake cross-fade — watches cell `(0,0)` lock in, stretch wide (`1×1 → 1×8`), then sweep tall (`2×8 → 8×8`) with glowing edges and a live dimension pill (`1 × 8` → `8 × 8`).
4. **Studio 3D Craft**: Dark graphite backdrop with fading perspective grid floor, atmospheric fog, 3-point matte lighting, crisp gap-framed cubes, and generous camera framing (zero edge clipping).
5. **Side-by-Side `BAD` vs. `FIXED` AO Tiles**: Two clean elevated demo tiles with obvious high-contrast diagonal shadow streaks vs. smooth flipped interpolation + crisp `ao0–ao3` corner labels. No overlapping text or giant blocking walls.

## Re-render Command (Reuses Your Cached Voiceover — Zero Extra TTS Wait)
Unzip `episodes/vox01-short-greedy-meshing/` over your repo root, push to `main`, or trigger `workflow_dispatch` with:
- `episode`: `vox01-short-greedy-meshing`
- `render_engine`: `hyperframes`
- `skip_tts`: `true`
