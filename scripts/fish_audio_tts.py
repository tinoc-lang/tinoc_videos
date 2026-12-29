#!/usr/bin/env python3
"""
Fast, zero-CC Fish Audio S3 Pro (`s3-pro-free`) voice-cloning engine for tinoc_videos.

Fix (Dec 2026):
  - `s3-pro-free` rejects `prosody.speed` and `prosody.volume` with HTTP 400.
  - This script automatically omits `speed` / `prosody` for any `*-free` model.
  - If `fishSpeed` is != 1.0 on a free model, pitch-preserving FFmpeg `atempo`
    is applied locally AFTER synthesis instead of sending it to the API.
  - Non-retryable HTTP 400 client errors now fail immediately instead of looping.
"""

from __future__ import annotations

import json
import os
import subprocess
import re
import time
import urllib.error
import urllib.request
from pathlib import Path


def _sanitize_for_fish(text: str) -> str:
    """Prevent Fish Audio from reading model-ID hyphens aloud as 'dash'."""
    text = text.replace("Qwen3-235B", "Qwen 3 235B")
    text = text.replace("DeepSeek-V3", "DeepSeek V3")
    # General rule: Qwen3-72B, Llama3-8B, etc. -> space instead of hyphen
    text = re.sub(r"\b([A-Z][A-Za-z]+\d+)-(\d+[A-Za-z]*)\b", r"\1 \2", text)
    return text


def _is_free_model(model: str) -> bool:
    return model.strip().lower().endswith("-free")


def _prepare_ref_clip(ref_wav: Path, out_wav: Path, max_sec: float = 15.0) -> Path:
    """Create a clean mono 24kHz reference clip (<= max_sec) for fast, high-similarity cloning."""
    out_wav.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-i", str(ref_wav),
            "-t", f"{max_sec:.2f}",
            "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le",
            str(out_wav),
        ],
        check=True,
    )
    return out_wav


def _call_fish_sdk(
    api_key: str,
    text: str,
    model: str,
    ref_bytes: bytes | None,
    ref_text: str,
    voice_id: str | None,
    speed: float,
) -> bytes:
    """Synthesize via official `fish-audio-sdk` (fishaudio >= 1.6)."""
    from fishaudio import FishAudio  # type: ignore
    from fishaudio.types import ReferenceAudio  # type: ignore

    client = FishAudio(api_key=api_key)
    kwargs: dict = {
        "text": text,
        "model": model,
        "format": "wav",
    }
    # Free tier models (e.g. s3-pro-free) reject prosody.speed / prosody.volume with HTTP 400.
    if not _is_free_model(model) and abs(speed - 1.0) > 0.01:
        kwargs["speed"] = max(0.5, min(2.0, float(speed)))
    if voice_id:
        kwargs["reference_id"] = voice_id
    elif ref_bytes:
        kwargs["references"] = [ReferenceAudio(audio=ref_bytes, text=ref_text or "")]

    result = client.tts.convert(**kwargs)
    if isinstance(result, (bytes, bytearray)):
        return bytes(result)
    return b"".join(chunk for chunk in result)


def _call_fish_http(
    api_key: str,
    text: str,
    model: str,
    ref_bytes: bytes | None,
    ref_text: str,
    voice_id: str | None,
    speed: float,
) -> bytes:
    """Direct REST fallback (`POST https://api.fish.audio/v1/tts`) with zero SDK dependencies."""
    payload: dict = {
        "text": text,
        "format": "wav",
        "normalize": True,
        "language": "en",
        "latency": "normal",
    }
    if not _is_free_model(model) and abs(speed - 1.0) > 0.01:
        payload["prosody"] = {"speed": max(0.5, min(2.0, float(speed))), "volume": 0}
    if voice_id:
        payload["reference_id"] = voice_id
    elif ref_bytes:
        raise RuntimeError(
            "Inline voice cloning over JSON HTTP is unsupported by Fish Audio API (requires messagepack). "
            "Set FISH_VOICE_ID or use the official fish-audio-sdk."
        )

    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        "https://api.fish.audio/v1/tts",
        data=body,
        method="POST",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "model": model,
            "User-Agent": "tinoc-videos-ci/1.0",
        },
    )
    with urllib.request.urlopen(req, timeout=90) as resp:
        return resp.read()


def _synth_one_beat(
    api_key: str,
    text: str,
    model: str,
    ref_bytes: bytes | None,
    ref_text: str,
    voice_id: str | None,
    speed: float,
) -> bytes:
    """Synthesize a single beat with SDK-first + HTTP fallback and retry on transient errors."""
    last_exc: Exception | None = None
    for attempt in range(3):
        try:
            try:
                audio = _call_fish_sdk(api_key, text, model, ref_bytes, ref_text, voice_id, speed)
            except ImportError:
                audio = _call_fish_http(api_key, text, model, ref_bytes, ref_text, voice_id, speed)
            except Exception as sdk_exc:
                if any(k in str(sdk_exc).lower() for k in ("unexpected keyword", "attribute", "typeerror")):
                    audio = _call_fish_http(api_key, text, model, ref_bytes, ref_text, voice_id, speed)
                else:
                    raise
            if len(audio) < 1000:
                raise RuntimeError(f"Fish Audio returned empty audio ({len(audio)} bytes)")
            return audio
        except urllib.error.HTTPError as exc:
            err_body = ""
            try:
                err_body = exc.read().decode("utf-8", errors="ignore")[:240]
            except Exception:
                pass
            last_exc = RuntimeError(f"HTTP {exc.code}: {err_body or exc.reason}")
            if exc.code in (400, 401, 402, 403):
                raise last_exc from exc
        except Exception as exc:
            last_exc = exc
            msg = str(exc).lower()
            if any(k in msg for k in ("http 400", "401", "402", "403", "unauthorized", "invalid api key", "insufficient", "does not support custom prosody")):
                raise

        if attempt < 2:
            wait_s = 2.0 * (attempt + 1)
            print(f"[fish-tts] Transient error ({last_exc}); retrying in {wait_s:.0f}s...")
            time.sleep(wait_s)

    raise RuntimeError(f"Fish Audio synthesis failed after retries: {last_exc}")


def run_fish_audio_batch(
    beats_spec: list[dict],
    ref_wav: Path | None,
    ref_text: str,
    meta: dict,
    out_dir: Path,
) -> list[Path]:
    """Synthesize all episode beats via Fish Audio (`s3-pro-free`) into 48kHz mono WAVs."""
    api_key = (os.environ.get("FISH_API_KEY") or "").strip()
    if not api_key:
        raise RuntimeError("FISH_API_KEY environment variable is not set.")

    model = (meta.get("fishModel") or os.environ.get("FISH_MODEL") or "s3-pro-free").strip()
    voice_id = (meta.get("fishVoiceId") or os.environ.get("FISH_VOICE_ID") or "").strip() or None
    speed = float(meta.get("fishSpeed", meta.get("qwenSpeed", 1.0)))

    local_atempo: float | None = None
    if _is_free_model(model) and abs(speed - 1.0) > 0.01:
        local_atempo = max(0.5, min(2.0, speed))
        print(f"[fish-tts] Note: '{model}' does not support API prosody.speed; omitting from request and applying local atempo={local_atempo:.2f} via FFmpeg.")

    out_dir.mkdir(parents=True, exist_ok=True)

    ref_bytes: bytes | None = None
    if not voice_id and ref_wav and ref_wav.exists():
        clean_ref = _prepare_ref_clip(ref_wav, out_dir / "_fish_ref_15s.wav", max_sec=15.0)
        ref_bytes = clean_ref.read_bytes()

    mode_desc = f"voice_id={voice_id[:8]}..." if voice_id else (f"inline_clone={ref_wav.name}" if ref_wav else "default")
    api_speed_note = "default (API omitted)" if _is_free_model(model) else f"{speed:.2f}"
    print(f"[fish-tts] Synthesizing {len(beats_spec)} beats with model='{model}' ({mode_desc}, api_speed={api_speed_note})...")

    wav_paths: list[Path] = []
    t0 = time.time()
    for idx, beat in enumerate(beats_spec):
        beat_text = (beat.get("fish_narration") or "").strip()
        if not beat_text:
            sents = beat.get("sentences") or []
            beat_text = " ".join((item.get("text") or "").strip() for item in sents if (item.get("text") or "").strip())
        if not beat_text:
            beat_text = (beat.get("text") or "").strip()

        tts_text = _sanitize_for_fish(beat_text)
        raw_bytes = _synth_one_beat(
            api_key=api_key,
            text=tts_text,
            model=model,
            ref_bytes=ref_bytes,
            ref_text=ref_text,
            voice_id=voice_id,
            speed=speed,
        )
        raw_wav = out_dir / f"fish_beat_{idx:02d}_raw.wav"
        out_wav = out_dir / f"beat_{idx:02d}.wav"
        raw_wav.write_bytes(raw_bytes)

        filters = [
            "silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.05",
            "areverse",
            "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.10",
            "areverse",
            "apad=pad_dur=0.12",
        ]
        if local_atempo is not None:
            filters.append(f"atempo={local_atempo:.4f}")
        trim_af = ",".join(filters)

        subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error",
                "-i", str(raw_wav),
                "-af", trim_af,
                "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le",
                str(out_wav),
            ],
            check=True,
        )
        raw_wav.unlink(missing_ok=True)
        wav_paths.append(out_wav)
        print(f"[fish-tts] Beat {idx:02d} ({beat.get('id', idx)}) ready -> {out_wav.name}")

    elapsed = time.time() - t0
    print(f"[fish-tts] All {len(wav_paths)} beats generated in {elapsed:.1f}s!")
    return wav_paths
