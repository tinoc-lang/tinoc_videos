#!/usr/bin/env python3
"""Export ready-to-paste YouTube upload sheet with exact real timestamps from render_data.json."""
from __future__ import annotations
import json, re, sys
from pathlib import Path


def fmt_ts(sec: float) -> str:
    s = max(0, int(round(sec)))
    return f"{s // 60}:{s % 60:02d}"


def build_real_chapters(meta: dict, render_data: dict) -> tuple[str, str]:
    beats = render_data.get("beats", [])
    total_dur = float(render_data.get("totalDuration", 0.0))
    custom_titles = meta.get("chapterTitles", [])
    lines = []
    for i, b in enumerate(beats):
        ts = fmt_ts(float(b.get("start", 0.0)))
        title = custom_titles[i] if i < len(custom_titles) else str(b.get("headline", b.get("id", f"Part {i+1}"))).replace("\n", " ")
        lines.append(f"{ts} {title}")
    return "\n".join(lines), fmt_ts(total_dur)


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python3 scripts/export_youtube_pack.py episodes/<slug>")
        sys.exit(1)
    ep_dir = Path(sys.argv[1])
    meta = json.loads((ep_dir / "meta.json").read_text(encoding="utf-8"))
    slug = meta.get("slug", ep_dir.name)
    fmt = meta.get("format", "short")
    fps = int(meta.get("fps", 60))
    is_wide = fmt == "wide"

    title = meta.get("youtubeTitle") or meta.get("title") or slug
    desc = meta.get("youtubeDescription") or meta.get("description") or ""
    tags = ", ".join(meta.get("tags", []))

    runtime_note = ""
    rd_path = ep_dir / "generated" / "render_data.json"
    if rd_path.exists():
        rd = json.loads(rd_path.read_text(encoding="utf-8"))
        real_chapters, exact_len = build_real_chapters(meta, rd)
        runtime_note = f" · Exact verified runtime: **{exact_len}**"
        if is_wide and real_chapters and "Chapters:" in desc:
            desc = re.sub(
                r"Chapters:\n(?:\d+:\d{2} [^\n]+\n?)+",
                f"Chapters:\n{real_chapters}\n",
                desc,
                count=1,
            )

    if is_wide:
        video_line = f"- **Video file:** `output/{slug}.mp4` (1920x1080 · {fps} fps · 16:9 Widescreen{runtime_note})"
        cc_line = f"- **Subtitles (CC):** Upload `output/{slug}.srt` in YouTube Studio (Subtitles -> English)"
        playlist_line = "- **Playlist:** The Tinoc Programming Book (Deep Dives)"
        extra_line = "- **Chapters:** Exact real timestamps auto-synced from `generated/render_data.json`"
    else:
        video_line = f"- **Video file:** `output/{slug}.mp4` (1080x1920 · {fps} fps · Shorts{runtime_note})"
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
    print(f"[youtube] Wrote {out}" + (f" (exact runtime {exact_len})" if runtime_note else ""))


if __name__ == "__main__":
    main()
