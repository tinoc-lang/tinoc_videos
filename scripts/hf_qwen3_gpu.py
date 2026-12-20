#!/usr/bin/env python3
"""
Automated Hugging Face ZeroGPU (NVIDIA A10G) bridge for Qwen3-TTS-12Hz-1.7B-Base.

Calls the official `Qwen/Qwen3-TTS` Space (`/generate_voice_clone`) with the
full 1.7B voice-cloning model using `gradio_client` and optional `HF_TOKEN`
authentication (free HF account gets daily ZeroGPU quota — no credit card).
"""

from __future__ import annotations

import inspect
import os
import subprocess
import time
from pathlib import Path


def _trim_gentle(audio_np, sr: int):
    """Trim only dead digital silence (-55 dB) while preserving full consonant/breath decay."""
    import numpy as np

    abs_a = np.abs(audio_np)
    nz = np.where(abs_a > 0.0018)[0]
    if len(nz) > 0:
        lo = max(0, int(nz[0]) - int(sr * 0.05))
        hi = min(len(audio_np), int(nz[-1]) + int(sr * 0.28))
        return audio_np[lo:hi]
    return audio_np


def _make_gradio_client(space_id: str, hf_token: str | None):
    from gradio_client import Client

    sig = inspect.signature(Client.__init__)
    kwargs = {}
    if hf_token:
        if "token" in sig.parameters:
            kwargs["token"] = hf_token
        elif "hf_token" in sig.parameters:
            kwargs["hf_token"] = hf_token
    return Client(space_id, **kwargs)


def _extract_audio_path(result) -> Path:
    """Handle Gradio return shapes: (filepath, status), (dict, status), or filepath."""
    item = result[0] if isinstance(result, (tuple, list)) and result else result
    if isinstance(item, dict):
        p = item.get("path") or item.get("url")
        if p:
            return Path(str(p))
    if isinstance(item, (str, Path)) and str(item).strip():
        return Path(str(item))
    raise RuntimeError(f"Unexpected Gradio audio output: {result!r}")


def _load_audio_float32(src_path: Path):
    import numpy as np
    import soundfile as sf

    try:
        data, sr = sf.read(str(src_path), dtype="float32", always_2d=False)
        arr = np.asarray(data, dtype=np.float32)
        if arr.ndim > 1:
            arr = arr.mean(axis=1)
        return arr, int(sr)
    except Exception:
        # Fallback via ffmpeg if returned file is compressed (e.g. mp3/webm)
        tmp_wav = src_path.with_suffix(".decoded.wav")
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", str(src_path), "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", str(tmp_wav)],
            check=True,
        )
        data, sr = sf.read(str(tmp_wav), dtype="float32", always_2d=False)
        tmp_wav.unlink(missing_ok=True)
        arr = np.asarray(data, dtype=np.float32)
        if arr.ndim > 1:
            arr = arr.mean(axis=1)
        return arr, int(sr)


def run_hf_qwen3_batch(
    beats_spec: list[dict],
    ref_wav: Path,
    ref_text: str,
    meta: dict,
    out_dir: Path,
) -> list[Path]:
    """Synthesize all beats on Hugging Face ZeroGPU (A10G) using Qwen3-TTS 1.7B."""
    import numpy as np
    import scipy.io.wavfile as wavfile
    from gradio_client import handle_file

    space_id = (meta.get("qwenHfSpace") or "Qwen/Qwen3-TTS").strip()
    hf_token = (os.environ.get("HF_TOKEN") or "").strip() or None
    model_id = str(meta.get("qwenModel") or "Qwen/Qwen3-TTS-12Hz-1.7B-Base")
    model_size = "1.7B" if "1.7b" in model_id.lower() else "0.6B"
    language = (meta.get("qwenLanguage") or "English").strip()
    qwen_speed = max(0.75, min(1.25, float(meta.get("qwenSpeed", 1.0))))
    use_xvec = not bool(ref_text.strip())

    print(
        f"[hf-gpu] Connecting to HF ZeroGPU Space '{space_id}' "
        f"(model={model_size}, lang={language}, ICL={not use_xvec}, auth={'HF_TOKEN' if hf_token else 'anon'})..."
    )
    client = _make_gradio_client(space_id, hf_token)
    out_dir.mkdir(parents=True, exist_ok=True)

    wav_paths: list[Path] = []
    for idx, beat in enumerate(beats_spec):
        sents = beat["sentences"]
        combined_text = " ".join(item["text"].strip() for item in sents if item["text"].strip()).strip()
        # Keep short/medium beats as 1 continuous GPU call for natural prosody & minimal ZeroGPU quota;
        # split only very long wide-video beats (>45 words) into sentence chunks.
        if len(combined_text.split()) <= 45:
            chunks = [{"text": combined_text, "pause": 0.0}]
        else:
            chunks = sents

        pcm_parts: list[np.ndarray] = []
        sr_out = 24000
        for c_idx, chunk in enumerate(chunks):
            txt = chunk["text"]
            pause_sec = float(chunk.get("pause", 0.0))
            last_exc: Exception | None = None
            res = None
            for attempt in range(2):
                try:
                    res = client.predict(
                        ref_audio=handle_file(str(ref_wav)),
                        ref_text=ref_text,
                        target_text=txt,
                        language=language,
                        use_xvector_only=use_xvec,
                        model_size=model_size,
                        api_name="/generate_voice_clone",
                    )
                    break
                except Exception as exc:
                    last_exc = exc
                    msg = str(exc).lower()
                    # Fail fast on quota exhaustion so pipeline cascades immediately
                    if any(k in msg for k in ("quota", "exceeded", "zero gpu", "zerogpu", "unauthorized", "401")):
                        raise RuntimeError(f"HF ZeroGPU unavailable: {exc}") from exc
                    if attempt == 0:
                        print(f"[hf-gpu] Transient error on beat {idx:02d} chunk {c_idx}: {exc}; retrying in 4s...")
                        time.sleep(4)
            if res is None:
                raise RuntimeError(f"HF ZeroGPU failed on beat {idx:02d}: {last_exc}")

            audio_path = _extract_audio_path(res)
            if not audio_path.exists() or audio_path.stat().st_size < 1000:
                status_msg = res[1] if isinstance(res, (tuple, list)) and len(res) > 1 else ""
                raise RuntimeError(f"HF ZeroGPU returned empty audio for beat {idx:02d} (status={status_msg!r})")

            a_np, sr_cur = _load_audio_float32(audio_path)
            sr_out = sr_cur
            a_np = _trim_gentle(a_np, sr_out)
            pcm_parts.append(a_np)
            if pause_sec > 0.0:
                pcm_parts.append(np.zeros(int(round(pause_sec * sr_out)), dtype=np.float32))

        full_audio = np.concatenate(pcm_parts) if pcm_parts else np.zeros(int(sr_out * 0.2), dtype=np.float32)
        i16 = np.clip(full_audio * 32767.0, -32768, 32767).astype(np.int16)
        raw_wav = out_dir / f"beat_{idx:02d}_raw.wav"
        out_wav = out_dir / f"beat_{idx:02d}.wav"
        wavfile.write(str(raw_wav), sr_out, i16)

        ff_cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(raw_wav)]
        if abs(qwen_speed - 1.0) > 0.005:
            ff_cmd += ["-af", f"atempo={qwen_speed:.3f}"]
        ff_cmd += ["-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", str(out_wav)]
        subprocess.run(ff_cmd, check=True)
        raw_wav.unlink(missing_ok=True)

        dur = len(full_audio) / float(sr_out) / max(0.5, qwen_speed)
        print(f"[hf-gpu] Beat {idx:02d} ({beat['id']}) -> {out_wav.name} (~{dur:.2f}s, {model_size} GPU)")
        wav_paths.append(out_wav)

    return wav_paths
