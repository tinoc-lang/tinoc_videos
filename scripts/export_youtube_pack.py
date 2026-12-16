#!/usr/bin/env python3
"""Export ready-to-paste YouTube upload sheet (title, description, tags, settings)."""
from __future__ import annotations
import json, sys
from pathlib import Path

def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python3 scripts/export_youtube_pack.py episodes/<slug>")
        sys.exit(1)
    ep_dir = Path(sys.argv[1])
    meta = json.loads((ep_dir / "meta.json").read_text(encoding="utf-8"))
    slug = meta.get("slug", ep_dir.name)
    fmt = meta.get("format", "short")
    is_wide = fmt == "wide"

    title = meta.get("youtubeTitle") or meta.get("title") or slug
    desc = meta.get("youtubeDescription") or meta.get("description") or ""
    tags = ", ".join(meta.get("tags", []))

    if is_wide:
        video_line = f"- **Video file:** `output/{slug}.mp4` (1920x1080 · 60 fps · 16:9 Widescreen)"
        cc_line = f"- **Subtitles (CC):** Upload `output/{slug}.srt` in YouTube Studio (Subtitles -> English)"
        playlist_line = "- **Playlist:** The Tinoc Programming Book (Deep Dives)"
        extra_line = "- **Chapters:** Included in Description above (starts at 0:00)"
    else:
        video_line = f"- **Video file:** `output/{slug}.mp4` (1080x1920 · 60 fps · Shorts)"
        cc_line = f"- **Subtitles (optional):** `output/{slug}.srt` (video already has burned-in captions)"
        playlist_line = "- **Playlist:** The Tinoc Programming Book (70 Shorts)"
        extra_line = "- **Shorts Remixing:** Allow video and audio remixing"

    md = f"""# YouTube Upload Pack — `{slug}`

## 1. Files to Upload
{video_line}
{cc_line}

## 2. Title
```text
{title}
```

## 3. Description
```text
{desc}
```

## 4. Tags (copy-paste into YouTube Studio)
```text
{tags}
```

## 5. Studio Settings
- **Category:** Education (or Science & Technology)
- **Language:** English
- **Audience:** Not made for kids
{playlist_line}
{extra_line}
"""
    out = ep_dir / "youtube_upload.md"
    out.write_text(md, encoding="utf-8")
    print(f"[youtube] Wrote {out}")

if __name__ == "__main__":
    main()
