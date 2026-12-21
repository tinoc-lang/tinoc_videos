#!/usr/bin/env python3
"""
Detect which episodes under episodes/ are new or modified with TRUE per-episode isolation.

Modes:
  default     : Compare per-episode SHA-256 hash against .cache/render_hashes.json
  --git-diff  : Inspect `git diff --name-only HEAD~1 HEAD` (per-episode + format-aware CI mode)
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

# Map dedicated per-episode scene modules so editing one episode NEVER triggers others
SCENE_MODULE_TO_SLUG = {
    "src/scenes/episodes/long01.tsx": "long01-ch02-bytes-memory-types",
    "src/scenes/episodes/cpp01WhyCppFailed.tsx": "cpp01-why-cpp-failed-better-c",
    "src/scenes/episodes/cpp01ShortBetterC.tsx": "cpp01-short-better-c",
    "src/scenes/episodes/math01FastInvSqrt.tsx": "math01-short-fast-inv-sqrt",
}


def all_episodes() -> list[str]:
    if not EPISODES_DIR.exists():
        return []
    return sorted(
        p.name
        for p in EPISODES_DIR.iterdir()
        if p.is_dir() and (p / "meta.json").exists() and (p / "script.json").exists()
    )


def episode_engine(slug: str) -> str:
    meta_path = EPISODES_DIR / slug / "meta.json"
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        return str(meta.get("engine", "edge"))
    except Exception:
        return "edge"


def episode_format(slug: str) -> str:
    meta_path = EPISODES_DIR / slug / "meta.json"
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        return str(meta.get("format", "short"))
    except Exception:
        return "short"


def hash_tree(paths: list[Path]) -> str:
    h = hashlib.sha256()
    for p in sorted(set(paths)):
        if p.is_file():
            rel = p.relative_to(ROOT).as_posix()
            h.update(rel.encode("utf-8"))
            h.update(p.read_bytes())
    return h.hexdigest()


def episode_src_files(slug: str) -> list[Path]:
    """Return ONLY the src/ files that actually affect `slug` (per-episode isolation)."""
    fmt = episode_format(slug)
    files: list[Path] = []
    shared_dir = SRC_DIR / "shared"
    if shared_dir.exists():
        files.extend(p for p in shared_dir.rglob("*") if p.is_file())

    if fmt == "wide":
        for rel in ("src/projectWide.ts", "src/scenes/longRunner.tsx", "src/scenes/episodes/genericWide.tsx"):
            p = ROOT / rel
            if p.exists():
                files.append(p)
        for mod_rel, mapped_slug in SCENE_MODULE_TO_SLUG.items():
            if mapped_slug == slug and (ROOT / mod_rel).exists():
                files.append(ROOT / mod_rel)
        # Also auto-match src/scenes/episodes/<slug>.tsx if created
        direct = SRC_DIR / "scenes" / "episodes" / f"{slug}.tsx"
        if direct.exists():
            files.append(direct)
    else:
        for rel in ("src/project.ts", "src/scenes/shortRunner.tsx"):
            p = ROOT / rel
            if p.exists():
                files.append(p)
        for mod_rel, mapped_slug in SCENE_MODULE_TO_SLUG.items():
            if mapped_slug == slug and (ROOT / mod_rel).exists():
                files.append(ROOT / mod_rel)
    return files


def episode_hash(slug: str) -> str:
    ep_dir = EPISODES_DIR / slug
    ep_files = [
        p
        for p in ep_dir.rglob("*")
        if p.is_file() and "generated" not in p.parts and p.suffix.lower() not in (".md", ".txt")
    ]
    voice_files: list[Path] = []
    if episode_engine(slug) in ("pocket", "qwen3"):
        voices_dir = ROOT / "voices"
        if voices_dir.exists():
            voice_files = [
                p for p in voices_dir.rglob("*")
                if p.is_file() and p.suffix.lower() not in (".md", ".txt")
            ]
    return hash_tree(ep_files + episode_src_files(slug) + voice_files)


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
        return detect_via_hashes()

    changed_files = [line.strip() for line in out.splitlines() if line.strip()]
    if not changed_files:
        return []

    touched: set[str] = set()
    rebuild_short = False
    rebuild_wide = False
    rebuild_all = False

    rebuild_pocket = False
    for f in changed_files:
        parts = Path(f).parts
        # 0. Changes inside voices/ (excluding docs) trigger ONLY episodes using engine="pocket"
        if len(parts) >= 2 and parts[0] == "voices":
            if Path(f).suffix.lower() not in (".md", ".txt"):
                rebuild_pocket = True
            continue
        # 1. Changes inside episodes/<slug>/ ONLY trigger <slug> (ignore docs like youtube_upload.md)
        if len(parts) >= 2 and parts[0] == "episodes" and parts[1] in eps:
            if Path(f).suffix.lower() in (".md", ".txt"):
                continue
            touched.add(parts[1])
            continue

        # 2. Changes to a dedicated episode scene module ONLY trigger that episode
        if f in SCENE_MODULE_TO_SLUG and SCENE_MODULE_TO_SLUG[f] in eps:
            touched.add(SCENE_MODULE_TO_SLUG[f])
            continue
        if f.startswith("src/scenes/episodes/") and f.endswith(".tsx"):
            stem = Path(f).stem
            if stem in eps:
                touched.add(stem)
                continue

        # 3. Format-specific runners
        if f in ("src/projectWide.ts", "src/scenes/longRunner.tsx"):
            rebuild_wide = True
        elif f in ("src/project.ts", "src/scenes/shortRunner.tsx"):
            rebuild_short = True
        # 4. Non-rendering plumbing / docs do NOT force rebuilding untouched episodes
        elif f in (
            "src/shared/types.ts",
            "src/shared/cppHighlighter.ts",
            "scripts/render.mjs",
            "scripts/detect_changed.py",
            "scripts/tts.py",
            "README.md",
            "STEPS.md",
        ) or f.startswith(".github/"):
            continue
        elif f.startswith("src/shared/"):
            rebuild_all = True

    if rebuild_all:
        return eps

    for slug in eps:
        fmt = episode_format(slug)
        if fmt == "wide" and rebuild_wide:
            touched.add(slug)
        elif fmt != "wide" and rebuild_short:
            touched.add(slug)
        if rebuild_pocket and episode_engine(slug) in ("pocket", "qwen3"):
            touched.add(slug)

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
