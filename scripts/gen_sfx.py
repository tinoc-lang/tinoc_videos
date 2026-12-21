#!/usr/bin/env python3
"""
Generate subtle, royalty-free minimalist SFX WAV files (48 kHz mono 16-bit PCM)
under public/sfx/ for Programming + Maths Shorts:
  - tick.wav   : crisp soft mechanical click (bit shifts, counter steps)
  - pop.wav    : gentle muted low thump (code/formula reveals)
  - whoosh.wav : soft low-pass air glide (scene/layout transitions)
  - chime.wav  : warm soft harmonic ping (climax curve snap / reveal)
"""

from __future__ import annotations

import math
import struct
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SFX_DIR = ROOT / "public" / "sfx"
SR = 48000


def write_wav(path: Path, samples: list[float]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        frames = bytearray()
        for s in samples:
            val = max(-1.0, min(1.0, s))
            frames.extend(struct.pack("<h", int(round(val * 32767.0))))
        wf.writeframes(bytes(frames))


def gen_tick() -> list[float]:
    dur = 0.055
    n = int(SR * dur)
    out = []
    for i in range(n):
        t = i / SR
        env = math.exp(-t * 115.0) * min(1.0, t / 0.0015)
        sig = (
            0.65 * math.sin(2.0 * math.pi * 1650.0 * t)
            + 0.35 * math.sin(2.0 * math.pi * 3100.0 * t)
        )
        out.append(0.32 * env * sig)
    return out


def gen_pop() -> list[float]:
    dur = 0.09
    n = int(SR * dur)
    out = []
    phase = 0.0
    for i in range(n):
        t = i / SR
        freq = 240.0 * math.exp(-t * 28.0) + 75.0
        phase += 2.0 * math.pi * freq / SR
        env = math.exp(-t * 48.0) * min(1.0, t / 0.003)
        out.append(0.34 * env * math.sin(phase))
    return out


def gen_whoosh() -> list[float]:
    dur = 0.28
    n = int(SR * dur)
    # Deterministic LCG pseudo-noise + 1-pole low-pass sweep for silky air glide
    state = 123456789
    lp = 0.0
    out = []
    for i in range(n):
        t = i / SR
        u = t / dur
        state = (1103515245 * state + 12345) & 0x7FFFFFFF
        white = (state / 0x3FFFFFFF) - 1.0
        cutoff = 260.0 + 1100.0 * math.sin(math.pi * u)
        alpha = min(0.95, (2.0 * math.pi * cutoff) / (SR + 2.0 * math.pi * cutoff))
        lp += alpha * (white - lp)
        env = math.sin(math.pi * u) ** 1.6
        out.append(0.22 * env * lp)
    return out


def gen_chime() -> list[float]:
    dur = 0.65
    n = int(SR * dur)
    out = []
    for i in range(n):
        t = i / SR
        atk = min(1.0, t / 0.008)
        env1 = math.exp(-t * 5.2) * atk
        env2 = math.exp(-t * 9.0) * atk
        sig = (
            0.62 * env1 * math.sin(2.0 * math.pi * 587.33 * t)   # D5
            + 0.28 * env2 * math.sin(2.0 * math.pi * 880.00 * t) # A5
            + 0.14 * env2 * math.sin(2.0 * math.pi * 1174.66 * t) # D6
        )
        out.append(0.30 * sig)
    return out


def main() -> None:
    write_wav(SFX_DIR / "tick.wav", gen_tick())
    write_wav(SFX_DIR / "pop.wav", gen_pop())
    write_wav(SFX_DIR / "whoosh.wav", gen_whoosh())
    write_wav(SFX_DIR / "chime.wav", gen_chime())
    print("[sfx] Generated subtle studio SFX in public/sfx/:")
    for p in sorted(SFX_DIR.glob("*.wav")):
        print(f"  - {p.name} ({p.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
