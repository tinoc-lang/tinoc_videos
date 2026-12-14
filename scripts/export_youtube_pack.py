#!/usr/bin/env python3
"""
Generate a ready-to-paste `youtube_upload.md` file inside any episode folder
from its `meta.json` and `script.json`.

Usage:
  python3 scripts/export_youtube_pack.py episodes/ep00-meet-tinoc
"""

from __future__ import annotations

import json
import sys
from pathlib import Path


def build_upload_md(ep_dir: Path) -> str:
    slug = ep_dir.name
    meta = json.loads((ep_dir / "meta.json").read_text(encoding="utf-8"))
    title = meta.get("youtubeTitle", meta.get("title", slug))
    desc = meta.get("youtubeDescription", "").strip()
    tags = ", ".join(meta.get("tags", ["tinoc", "programming", "shorts"]))
    fmt = meta.get("format", "short")
    aspect = "1080x1920 (9:16 Vertical Short)" if fmt == "short" else "1920x1080 (16:9 Widescreen)"

    return f"""# YouTube Upload Sheet — `{slug}`

## 1. Files
- **Video:** `output/{slug}.mp4` ({aspect})
- **Captions (optional, video already has burned-in captions):** `output/{slug}.srt`

## 2. Title
```text
{title}
```

## 3. Description
```text
{desc}
```

## 4. Tags
```text
{tags}
```

## 5. YouTube Studio Settings
- **Audience:** `No, it's not made for kids`
- **Category:** `Science & Technology` (`28`)
- **Language:** `English`
- **Playlist:** `The Tinoc Programming Book (70 Shorts)`
- **Shorts Remixing:** `Allow video and audio remixing`
"""


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python3 scripts/export_youtube_pack.py episodes/<slug>")
        sys.exit(1)
    for arg in sys.argv[1:]:
        ep_dir = Path(arg)
        out = ep_dir / "youtube_upload.md"
        out.write_text(build_upload_md(ep_dir), encoding="utf-8")
        print(f"[youtube] Wrote {out}")


if __name__ == "__main__":
    main()
