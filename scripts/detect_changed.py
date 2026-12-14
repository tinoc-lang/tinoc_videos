#!/usr/bin/env python3
"""
Detect which episodes under episodes/ are new or modified.

Modes:
  default     : Compare SHA-256 hash of each episode (+ shared src/) against .cache/render_hashes.json
  --git-diff  : Inspect `git diff --name-only HEAD~1 HEAD` (fast CI mode; renders all if src/ changed)
  --all       : Return every episode slug
"""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EPISODES_DIR = ROOT / "episodes"
SRC_DIR = ROOT / "src"
CACHE_FILE = ROOT / ".cache" / "render_hashes.json"


def all_episodes() -> list[str]:
    if not EPISODES_DIR.exists():
        return []
    return sorted(
        p.name
        for p in EPISODES_DIR.iterdir()
        if p.is_dir() and (p / "meta.json").exists() and (p / "script.json").exists()
    )


def hash_tree(paths: list[Path]) -> str:
    h = hashlib.sha256()
    for p in sorted(paths):
        if p.is_file():
            rel = p.relative_to(ROOT).as_posix()
            h.update(rel.encode("utf-8"))
            h.update(p.read_bytes())
    return h.hexdigest()


def episode_hash(slug: str) -> str:
    ep_dir = EPISODES_DIR / slug
    ep_files = [
        p
        for p in ep_dir.rglob("*")
        if p.is_file() and "generated" not in p.parts
    ]
    src_files = [p for p in SRC_DIR.rglob("*") if p.is_file()] if SRC_DIR.exists() else []
    return hash_tree(ep_files + src_files)


def load_cache() -> dict[str, str]:
    if CACHE_FILE.exists():
        try:
            return json.loads(CACHE_FILE.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def detect_via_git_diff() -> list[str]:
    eps = all_episodes()
    try:
        out = subprocess.check_output(
            ["git", "diff", "--name-only", "HEAD~1", "HEAD"],
            cwd=ROOT,
            text=True,
            stderr=subprocess.DEVNULL,
        )
    except Exception:
        # First commit or shallow clone without HEAD~1 -> fall back to hash check
        return detect_via_hashes()

    changed_files = [line.strip() for line in out.splitlines() if line.strip()]
    if not changed_files:
        return []

    # If shared engine/theme/scripts changed, rebuild all episodes
    for f in changed_files:
        if f.startswith("src/") or f in ("scripts/tts.py", "scripts/render.mjs", "package.json"):
            return eps

    touched: set[str] = set()
    for f in changed_files:
        parts = Path(f).parts
        if len(parts) >= 2 and parts[0] == "episodes" and parts[1] in eps:
            touched.add(parts[1])
    return sorted(touched)


def detect_via_hashes() -> list[str]:
    cache = load_cache()
    dirty: list[str] = []
    for slug in all_episodes():
        out_mp4 = ROOT / "output" / f"{slug}.mp4"
        if cache.get(slug) != episode_hash(slug) or not out_mp4.exists():
            dirty.append(slug)
    return dirty


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--all", action="store_true", help="List all episodes")
    parser.add_argument("--git-diff", action="store_true", help="Use git diff HEAD~1..HEAD")
    parser.add_argument("--format", choices=["lines", "space", "json"], default="lines")
    args = parser.parse_args()

    if args.all:
        result = all_episodes()
    elif args.git_diff:
        result = detect_via_git_diff()
    else:
        result = detect_via_hashes()

    if args.format == "space":
        print(" ".join(result))
    elif args.format == "json":
        print(json.dumps(result))
    else:
        for slug in result:
            print(slug)


if __name__ == "__main__":
    main()
