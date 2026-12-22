#!/usr/bin/env python3
"""
Generate subtle, cinema-grade minimalist SFX WAV files (48 kHz mono 16-bit PCM)
under public/sfx/ with zero external dependencies, peak-normalized to -3.0 dBFS:
  - sub_hit.wav : deep soft sub-bass impact for Frame-0 hook / big reveals
  - click.wav   : crisp mechanical key/bit tick
  - snap.wav    : tight tactile switch/lock-in pulse
  - whoosh.wav  : silky pink-noise bandpass glide for scene transitions
  - chime.wav   : warm harmonic D5-A5-D6 reveal chime
  - riser.wav   : subtle 0.6s rising sweep into climax snap
Plus legacy aliases (tick.wav, pop.wav) so older scenes remain safe.
"""

from __future__ import annotations

import math
import random
import struct
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SFX_DIR = ROOT / "public" / "sfx"
SR = 48000
TARGET_PEAK_DBFS = -3.0


def normalize_peak(samples: list[float], target_dbfs: float = TARGET_PEAK_DBFS) -> list[float]:
    peak = max((abs(s) for s in samples), default=0.0)
    if peak < 1e-9:
        return samples
    target = 10.0 ** (target_dbfs / 20.0)
    gain = target / peak
    return [max(-1.0, min(1.0, s * gain)) for s in samples]


def write_wav(path: Path, samples: list[float], normalize: bool = True) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    data = normalize_peak(samples) if normalize else samples
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        pcm = (max(-32767, min(32767, int(round(s * 32767.0)))) for s in data)
        wf.writeframes(struct.pack("<" + "h" * len(data), *pcm))


def _pink_noise(n: int, seed: int = 1337) -> list[float]:
    """Paul Kellet pink noise generator (deterministic)."""
    rng = random.Random(seed)
    b0 = b1 = b2 = b3 = b4 = b5 = b6 = 0.0
    out: list[float] = []
    for _ in range(n):
        white = rng.uniform(-1.0, 1.0)
        b0 = 0.99886 * b0 + white * 0.0555179
        b1 = 0.99332 * b1 + white * 0.0750759
        b2 = 0.96900 * b2 + white * 0.1538520
        b3 = 0.86650 * b3 + white * 0.3104856
        b4 = 0.55000 * b4 + white * 0.5329522
        b5 = -0.7616 * b5 - white * 0.0168980
        pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11
        b6 = white * 0.115926
        out.append(pink)
    return out


def gen_sub_hit() -> list[float]:
    dur = 0.55
    n = int(SR * dur)
    fade_n = int(SR * 0.04)
    phase = 0.0
    out: list[float] = []
    for i in range(n):
        t = i / SR
        freq = 36.0 + (115.0 - 36.0) * math.exp(-t / 0.055)
        phase += 2.0 * math.pi * freq / SR
        env = (1.0 - math.exp(-t / 0.004)) * math.exp(-t / 0.22)
        raw = math.sin(phase) + 0.18 * math.sin(2.0 * phase)
        tail = 1.0 if i < n - fade_n else 0.5 * (1.0 + math.cos(math.pi * (i - (n - fade_n)) / fade_n))
        out.append(0.75 * env * tail * math.tanh(1.35 * raw))
    return out


def gen_click() -> list[float]:
    dur = 0.028
    n = int(SR * dur)
    rng = random.Random(42)
    hp_prev_x = hp_prev_y = 0.0
    lp = 0.0
    alpha_hp = math.exp(-2.0 * math.pi * 1800.0 / SR)
    alpha_lp = min(0.95, (2.0 * math.pi * 5200.0) / (SR + 2.0 * math.pi * 5200.0))
    fade_n = int(SR * 0.004)
    out: list[float] = []
    for i in range(n):
        t = i / SR
        white = rng.uniform(-1.0, 1.0)
        hp = alpha_hp * (hp_prev_y + white - hp_prev_x)
        hp_prev_x, hp_prev_y = white, hp
        lp += alpha_lp * (hp - lp)
        body = math.sin(2.0 * math.pi * 2400.0 * t) * math.exp(-t / 0.0035)
        env = (1.0 - math.exp(-t / 0.0004)) * math.exp(-t / 0.0045)
        tail = 1.0 if i < n - fade_n else max(0.0, (n - i) / fade_n)
        out.append(0.85 * env * tail * (0.65 * lp + 0.45 * body))
    return out


def gen_snap() -> list[float]:
    dur = 0.065
    n = int(SR * dur)
    rng = random.Random(99)
    lp = 0.0
    alpha_lp = min(0.95, (2.0 * math.pi * 3600.0) / (SR + 2.0 * math.pi * 3600.0))
    phase = 0.0
    fade_n = int(SR * 0.006)
    out: list[float] = []
    for i in range(n):
        t = i / SR
        freq = 180.0 + (620.0 - 180.0) * math.exp(-t / 0.008)
        phase += 2.0 * math.pi * freq / SR
        tone = math.sin(phase) * math.exp(-t / 0.016)
        white = rng.uniform(-1.0, 1.0)
        lp += alpha_lp * (white - lp)
        trans = lp * math.exp(-t / 0.003)
        tail = 1.0 if i < n - fade_n else max(0.0, (n - i) / fade_n)
        out.append(0.70 * tail * math.tanh(1.4 * (0.75 * tone + 0.55 * trans)))
    return out


def gen_whoosh() -> list[float]:
    dur = 0.38
    n = int(SR * dur)
    pink = _pink_noise(n, seed=2026)
    low = band = 0.0
    q = 0.55
    out: list[float] = []
    for i in range(n):
        u = i / max(1, n - 1)
        center = 220.0 + (1400.0 - 220.0) * math.sin(math.pi * (u ** 0.75))
        f = min(0.9, 2.0 * math.sin(math.pi * center / SR))
        low += f * band
        high = pink[i] - low - q * band
        band += f * high
        env = math.sin(math.pi * u) ** 1.6
        out.append(0.65 * env * math.tanh(band * 2.2))
    return out


def gen_chime() -> list[float]:
    dur = 1.40
    n = int(SR * dur)
    fade_n = int(SR * 0.10)
    notes = [
        (587.33, 0.000, 0.55, 0.58),   # D5
        (880.00, 0.055, 0.45, 0.30),   # A5
        (1174.66, 0.110, 0.38, 0.18),  # D6
    ]
    out: list[float] = []
    for i in range(n):
        t = i / SR
        sig = 0.0
        for freq, delay, decay, amp in notes:
            dt = t - delay
            if dt <= 0.0:
                continue
            atk = min(1.0, dt / 0.008)
            env = atk * math.exp(-dt / decay)
            tone = (
                math.sin(2.0 * math.pi * freq * dt)
                + 0.12 * math.sin(2.0 * math.pi * 2.0 * freq * dt)
                + 0.08 * math.sin(2.0 * math.pi * (freq * 1.0025) * dt)
            )
            sig += amp * env * tone
        tail = 1.0 if i < n - fade_n else 0.5 * (1.0 + math.cos(math.pi * (i - (n - fade_n)) / fade_n))
        out.append(0.72 * tail * sig)
    return out


def gen_riser() -> list[float]:
    dur = 0.60
    n = int(SR * dur)
    pink = _pink_noise(n, seed=777)
    low = band = 0.0
    q = 0.45
    phase = 0.0
    fade_n = int(SR * 0.006)
    out: list[float] = []
    for i in range(n):
        u = i / max(1, n - 1)
        center = 260.0 * ((2600.0 / 260.0) ** u)
        f = min(0.9, 2.0 * math.sin(math.pi * center / SR))
        low += f * band
        high = pink[i] - low - q * band
        band += f * high
        f_tone = 146.83 * ((293.66 / 146.83) ** u)  # D3 -> D4
        phase += 2.0 * math.pi * f_tone / SR
        tone = 0.18 * math.sin(phase)
        env = u ** 2.2
        tail = 1.0 if i < n - fade_n else max(0.0, (n - i) / fade_n)
        out.append(0.68 * env * tail * math.tanh((band * 1.8 + tone) * 1.2))
    return out


def main() -> None:
    assets = {
        "sub_hit.wav": gen_sub_hit(),
        "click.wav": gen_click(),
        "snap.wav": gen_snap(),
        "whoosh.wav": gen_whoosh(),
        "chime.wav": gen_chime(),
        "riser.wav": gen_riser(),
        # Legacy aliases kept for backwards compatibility
        "tick.wav": gen_click(),
        "pop.wav": gen_snap(),
    }
    for name, samples in assets.items():
        write_wav(SFX_DIR / name, samples, normalize=True)
    print("[sfx] Generated normalized (-3.0 dBFS peak) studio SFX in public/sfx/:")
    for p in sorted(SFX_DIR.glob("*.wav")):
        print(f"  - {p.name} ({p.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
