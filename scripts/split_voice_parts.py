#!/usr/bin/env python3
"""Split a generated episode voiceover MP3 + render_data.json into beat-aligned parts.

Splits strictly on beat boundaries (never mid-word or mid-sentence) so each part
can be downloaded and animated independently with staticcast-style, then stitched back.
"""

from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path


def _group_beats(beats: list[dict], target_parts: int) -> list[list[dict]]:
    if not beats:
        return []
    n_parts = max(1, min(target_parts, len(beats)))
    total_dur = float(beats[-1].get("end", 0.0)) or sum(float(b.get("duration", 0.0)) for b in beats)
    target_dur = total_dur / n_parts

    groups: list[list[dict]] = []
    cur: list[dict] = []
    cur_start = 0.0

    for i, beat in enumerate(beats):
        remaining_beats = len(beats) - i
        remaining_parts = n_parts - len(groups)
        cur.append(beat)
        cur_end = float(beat.get("end", cur_start + float(beat.get("duration", 0.0))))
        if remaining_parts > 1 and (cur_end - cur_start >= target_dur or remaining_beats == remaining_parts):
            groups.append(cur)
            cur = []
            cur_start = cur_end

    if cur:
        groups.append(cur)
    return groups


def main() -> None:
    ap = argparse.ArgumentParser(description="Split episode voiceover into beat-aligned parts")
    ap.add_argument("slug", help="Episode slug under episodes/")
    ap.add_argument("--parts", type=int, default=10, help="Target number of parts (default: 10)")
    ap.add_argument("--root", default=".", help="Repo root (default: .)")
    ap.add_argument("--out-dir", default="output", help="Output directory (default: output)")
    args = ap.parse_args()

    root = Path(args.root).resolve()
    ep_dir = root / "episodes" / args.slug
    mp3_path = root / "public" / "audio" / f"{args.slug}.mp3"
    rd_path = ep_dir / "generated" / "render_data.json"
    out_dir = root / args.out_dir
    out_dir.mkdir(parents=True, exist_ok=True)

    if not mp3_path.exists():
        raise FileNotFoundError(f"Voiceover MP3 not found: {mp3_path}")
    if not rd_path.exists():
        raise FileNotFoundError(f"Timing JSON not found: {rd_path}")

    rd = json.loads(rd_path.read_text(encoding="utf-8"))
    beats = rd.get("beats") or []
    if not beats:
        raise ValueError(f"No beats found in {rd_path}")

    groups = _group_beats(beats, args.parts)
    manifest_parts = []

    for idx, grp in enumerate(groups, 1):
        start_s = 0.0 if idx == 1 else float(grp[0].get("start", 0.0))
        end_s = float(rd.get("totalDuration", grp[-1].get("end", 0.0))) if idx == len(groups) else float(groups[idx][0].get("start", grp[-1].get("end", 0.0)))
        dur_s = max(0.1, end_s - start_s)

        part_name = f"{args.slug}_part{idx:02d}"
        out_mp3 = out_dir / f"{part_name}.mp3"
        out_json = out_dir / f"{part_name}.json"

        subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error",
                "-ss", f"{start_s:.4f}",
                "-t", f"{dur_s:.4f}",
                "-i", str(mp3_path),
                "-c:a", "libmp3lame", "-b:a", "192k", "-ar", "48000", "-ac", "1",
                str(out_mp3),
            ],
            check=True,
        )

        shifted_beats = []
        for b in grp:
            b_copy = dict(b)
            b_copy["start"] = round(max(0.0, float(b.get("start", 0.0)) - start_s), 4)
            b_copy["end"] = round(max(0.0, float(b.get("end", 0.0)) - start_s), 4)
            if isinstance(b.get("words"), list):
                b_copy["words"] = [
                    {
                        **w,
                        "start": round(max(0.0, float(w.get("start", 0.0)) - start_s), 4),
                        "end": round(max(0.0, float(w.get("end", 0.0)) - start_s), 4),
                    }
                    for w in b["words"]
                ]
            shifted_beats.append(b_copy)

        part_data = {
            "slug": args.slug,
            "part": idx,
            "totalParts": len(groups),
            "globalStart": round(start_s, 4),
            "globalEnd": round(end_s, 4),
            "duration": round(dur_s, 4),
            "beats": shifted_beats,
        }
        out_json.write_text(json.dumps(part_data, indent=2), encoding="utf-8")

        manifest_parts.append({
            "part": idx,
            "mp3": out_mp3.name,
            "timings": out_json.name,
            "globalStart": round(start_s, 4),
            "globalEnd": round(end_s, 4),
            "duration": round(dur_s, 4),
            "beatIds": [b.get("id", "") for b in grp],
        })
        print(f"[split] {part_name}: {start_s:.2f}s -> {end_s:.2f}s ({dur_s:.2f}s, {len(grp)} beats)")

    manifest = {
        "slug": args.slug,
        "totalParts": len(groups),
        "totalDuration": round(float(rd.get("totalDuration", beats[-1].get("end", 0.0))), 4),
        "parts": manifest_parts,
    }
    manifest_path = out_dir / f"{args.slug}.parts.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"[split] Wrote {len(groups)} parts + {manifest_path.name}")


if __name__ == "__main__":
    main()
