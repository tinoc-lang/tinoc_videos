#!/usr/bin/env python3
"""
Verify every .tnc code snippet in an episode's script.json against the real
`tinoc` compiler and display its actual stdout / compiler diagnostics.

Usage:
  TINOC_BIN=/path/to/tinoc TINOC_STD=/path/to/std python3 scripts/verify_tinoc.py episodes/ep00-meet-tinoc
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


def resolve_tinoc() -> str:
    env_bin = os.environ.get("TINOC_BIN")
    if env_bin and Path(env_bin).exists():
        return env_bin
    found = shutil.which("tinoc")
    if found:
        return found
    raise FileNotFoundError(
        "tinoc binary not found. Put `tinoc` in PATH or set TINOC_BIN=/path/to/tinoc."
    )


def wrap_if_snippet(code: str) -> str:
    """Wrap standalone snippet statements in a minimal proc main() so tinoc can typecheck them."""
    if "proc main(" in code:
        return code
    if "proc " in code:
        return code + "\n\nproc main(): i32 { return 0; }\n"
    indented = "\n".join("    " + line if line.strip() else "" for line in code.splitlines())
    return f"proc main(): i32 {{\n{indented}\n    return 0;\n}}\n"


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python3 scripts/verify_tinoc.py episodes/<slug>")
        sys.exit(1)

    ep_dir = Path(sys.argv[1])
    script_path = ep_dir / "script.json"
    if not script_path.exists():
        raise FileNotFoundError(f"Missing {script_path}")

    tinoc = resolve_tinoc()
    cc = os.environ.get("CC") or ("clang" if shutil.which("clang") else "gcc")
    data = json.loads(script_path.read_text(encoding="utf-8"))

    ver = subprocess.check_output([tinoc, "--version"], text=True).strip()
    print(f"[verify_tinoc] Compiler: {ver} (cc={cc})")

    failed = 0
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        for beat in data.get("beats", []):
            fname = beat.get("filename", "")
            if not fname.endswith(".tnc"):
                continue
            code = wrap_if_snippet(beat["code"])
            src = tmp / fname
            src.write_text(code, encoding="utf-8")

            res = subprocess.run(
                [tinoc, "run", "--cc", cc, str(src)],
                capture_output=True,
                text=True,
                cwd=str(tmp),
            )
            expect_err = beat.get("terminalTone") == "error"
            ok = (res.returncode != 0) if expect_err else (res.returncode == 0)
            status = "PASS" if ok else "FAIL"
            if not ok:
                failed += 1
            print(f"\n[{status}] {beat['id']} ({fname}) exit={res.returncode} expect_err={expect_err}")
            if res.stdout.strip():
                print("  stdout:", res.stdout.strip().replace("\n", "\n          "))
            if res.stderr.strip():
                first_lines = "\n".join(res.stderr.strip().splitlines()[:6])
                print("  stderr:", first_lines.replace("\n", "\n          "))

    if failed:
        print(f"\n[verify_tinoc] {failed} beat(s) failed verification.")
        sys.exit(1)
    print("\n[verify_tinoc] All Tinoc beats verified cleanly!")


if __name__ == "__main__":
    main()
