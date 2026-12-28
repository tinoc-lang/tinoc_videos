#!/usr/bin/env python3
"""
Pre-render optional 1920x1080 @ 60fps Manim hybrid clips declared in meta.json:

  "manimClips": [
    {
      "entry": "episodes/<slug>/manim_clips.py",
      "scene": "BinaryFractionBar",
      "out": "public/clips/float_ai/bin_fraction_bar.mp4"
    }
  ]

Optimizations:
  - Skips any clip whose output MP4 already exists and is non-empty (cache hit),
    unless `--force` is passed.
  - Renders uncached clips in parallel across CPU cores (up to 4 workers).
"""

from __future__ import annotations

import concurrent.futures
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path


def _render_one(manim_bin: str, clip: dict, force: bool) -> str:
    entry = clip["entry"]
    scene = clip["scene"]
    out_p = Path(clip["out"])
    out_p.parent.mkdir(parents=True, exist_ok=True)

    if not force and out_p.exists() and out_p.stat().st_size > 10_000:
        return f"[hybrid] Cache hit -> {out_p} ({out_p.stat().st_size:,} bytes)"

    tmp_dir = Path(f"/tmp/manim_clip_{scene}")
    if tmp_dir.exists():
        shutil.rmtree(tmp_dir, ignore_errors=True)

    print(f"[hybrid] Rendering Manim clip {scene} from {entry}...", flush=True)
    subprocess.run(
        [
            manim_bin,
            "-qh",
            "--fps",
            "60",
            "--resolution",
            "1920,1080",
            "--media_dir",
            str(tmp_dir),
            entry,
            scene,
        ],
        check=True,
    )
    found = next((tmp_dir / "videos").rglob(f"{scene}.mp4"), None)
    if not found:
        raise RuntimeError(f"Manim clip {scene}.mp4 not found under {tmp_dir}/videos")
    shutil.copy2(found, out_p)
    return f"[hybrid] Ready -> {out_p} ({out_p.stat().st_size:,} bytes)"


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith("-")]
    force = "--force" in sys.argv[1:]
    if not args:
        print("Usage: python3 scripts/render_manim_clips.py <episodes/slug/meta.json> [--force]")
        sys.exit(1)

    meta_path = Path(args[0])
    if not meta_path.exists():
        sys.exit(0)

    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    clips = meta.get("manimClips") or []
    if not clips:
        sys.exit(0)

    manim_bin = ".venv-manim/bin/manim"
    if not Path(manim_bin).exists():
        manim_bin = shutil.which("manim") or manim_bin

    workers = max(1, min(4, os.cpu_count() or 2, len(clips)))
    print(f"[hybrid] Processing {len(clips)} Manim clip(s) with {workers} worker(s) (force={force})", flush=True)

    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        futs = [pool.submit(_render_one, manim_bin, c, force) for c in clips]
        for fut in concurrent.futures.as_completed(futs):
            print(fut.result(), flush=True)


if __name__ == "__main__":
    main()
