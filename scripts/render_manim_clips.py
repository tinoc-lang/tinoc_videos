#!/usr/bin/env python3
"""
Pre-render optional 1920x1080 @ 60fps Manim hybrid clips declared in meta.json:

  "manimClips": [
    {
      "entry": "episodes/<slug>/manim/clips.py",
      "scene": "DerivationClip",
      "out": "public/clips/<slug>/derivation.mp4"
    }
  ]
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from pathlib import Path


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python3 scripts/render_manim_clips.py <episodes/slug/meta.json>")
        sys.exit(1)

    meta_path = Path(sys.argv[1])
    if not meta_path.exists():
        sys.exit(0)

    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    clips = meta.get("manimClips") or []
    if not clips:
        sys.exit(0)

    manim_bin = ".venv-manim/bin/manim"
    if not Path(manim_bin).exists():
        manim_bin = shutil.which("manim") or manim_bin

    for c in clips:
        entry = c["entry"]
        scene = c["scene"]
        out_p = Path(c["out"])
        out_p.parent.mkdir(parents=True, exist_ok=True)
        tmp_dir = Path(f"/tmp/manim_clip_{scene}")
        print(f"[hybrid] Rendering Manim clip {scene} from {entry}...")
        subprocess.run(
            [manim_bin, "-qh", "--fps", "60", "--resolution", "1920,1080", "--media_dir", str(tmp_dir), entry, scene],
            check=True,
        )
        found = next((tmp_dir / "videos").rglob(f"{scene}.mp4"), None)
        if not found:
            raise RuntimeError(f"Manim clip {scene}.mp4 not found under {tmp_dir}/videos")
        shutil.copy2(found, out_p)
        print(f"[hybrid] Ready -> {out_p}")


if __name__ == "__main__":
    main()
