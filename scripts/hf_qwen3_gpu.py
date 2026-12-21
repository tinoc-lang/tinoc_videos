#!/usr/bin/env python3
"""
Automated Hugging Face ZeroGPU (NVIDIA A10G) bridge for Qwen3-TTS-12Hz-1.7B-Base
with built-in per-beat Voice + Pitch + Pacing Quality Gate.

Calls the official `Qwen/Qwen3-TTS` Space (`/generate_voice_clone`) with the
full 1.7B voice-cloning model using `gradio_client` and optional `HF_TOKEN`
authentication (free HF account gets daily ZeroGPU quota — no credit card).

For every beat, automatically checks:
  1. 24-band spectral timbre similarity against the user's real voice (>= 93%)
  2. Median pitch F0 stability against the user's real voice (within +/- 14 Hz)
  3. Natural speaking pace (no sluggish/choppy drag like unseeded bad rolls)
If a beat drifts, it retries up to `qwenMaxRetries` times and keeps the best take.
"""

from __future__ import annotations

import inspect
import os
import re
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


def _voice_fingerprint(audio_np, sr: int) -> tuple:
    """Compute (24-band log-spectrum, median F0 Hz, active_speech_sec)."""
    import numpy as np

    win = max(512, int(round(sr * 0.042)))
    hop = max(128, win // 4)
    if len(audio_np) < win:
        return np.zeros(24, dtype=np.float64), 0.0, max(0.1, len(audio_np) / float(sr))

    frames = np.lib.stride_tricks.sliding_window_view(audio_np, win)[::hop]
    rms = np.sqrt(np.mean(frames**2, axis=1) + 1e-12)
    active = (20.0 * np.log10(rms)) > -35.0
    af = frames[active] if np.any(active) else frames
    active_sec = max(0.1, float(np.sum(active) * hop) / float(sr))

    spec = np.abs(np.fft.rfft(af * np.hanning(win), axis=1))
    freqs = np.fft.rfftfreq(win, 1.0 / sr)
    mean_power = np.mean(spec**2, axis=0)

    edges = np.geomspace(85, min(7500, sr * 0.45), 25)
    vec = []
    for i in range(24):
        mask = (freqs >= edges[i]) & (freqs < edges[i + 1])
        if not np.any(mask):
            idx = int(np.argmin(np.abs(freqs - 0.5 * (edges[i] + edges[i + 1]))))
            vec.append(np.log10(mean_power[idx] + 1e-12))
        else:
            vec.append(np.log10(np.mean(mean_power[mask]) + 1e-12))
    vec_arr = np.array(vec, dtype=np.float64)

    f0s = []
    lo_lag, hi_lag = int(sr / 260), int(sr / 75)
    for fr in af[::3]:
        fr0 = fr - np.mean(fr)
        ac = np.correlate(fr0, fr0, mode="full")[len(fr0) - 1 :]
        if ac[0] <= 1e-8:
            continue
        seg = ac[lo_lag:hi_lag]
        if len(seg) == 0:
            continue
        pk = int(np.argmax(seg))
        if seg[pk] / ac[0] > 0.45:
            f0s.append(sr / (lo_lag + pk))
    f0_med = float(np.median(f0s)) if f0s else 0.0
    return vec_arr, f0_med, active_sec


def _score_candidate(audio_np, sr: int, text: str, ref_vec, ref_f0: float) -> tuple[bool, float, str]:
    """Score a generated beat against user's real voice timbre, pitch F0, and natural pacing."""
    import numpy as np

    vec, f0, active_sec = _voice_fingerprint(audio_np, sr)
    v1, v2 = ref_vec - ref_vec.mean(), vec - vec.mean()
    timbre_pct = max(0.0, min(100.0, float(np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2) + 1e-12)) * 100.0))

    f0_diff = abs(f0 - ref_f0) if (ref_f0 > 0 and f0 > 0) else 0.0
    pitch_pct = max(0.0, (1.0 - f0_diff / max(ref_f0, 1.0)) * 100.0) if ref_f0 > 0 else 100.0

    n_words = max(1, len(re.findall(r"[A-Za-z0-9']+", text)))
    dur_total = max(0.2, len(audio_np) / float(sr))
    wpm_overall = n_words / dur_total * 60.0

    timbre_ok = timbre_pct >= 93.0
    pitch_ok = (ref_f0 <= 0) or (f0_diff <= 14.0)
    pace_ok = 120.0 <= wpm_overall <= 230.0
    passed = timbre_ok and pitch_ok and pace_ok

    # Penalty if pace is outside sweet spot (135-195 WPM overall)
    pace_penalty = 0.0
    if wpm_overall < 135.0:
        pace_penalty = (135.0 - wpm_overall) * 0.4
    elif wpm_overall > 195.0:
        pace_penalty = (wpm_overall - 195.0) * 0.4

    score = 0.55 * timbre_pct + 0.35 * pitch_pct - pace_penalty + (5.0 if passed else 0.0)
    summary = f"timbre={timbre_pct:.1f}% f0={f0:.1f}Hz(ref {ref_f0:.1f}Hz) pace={wpm_overall:.0f}WPM"
    return passed, score, summary


def run_hf_qwen3_batch(
    beats_spec: list[dict],
    ref_wav: Path,
    ref_text: str,
    meta: dict,
    out_dir: Path,
) -> list[Path]:
    """Synthesize all beats on Hugging Face ZeroGPU (A10G) using Qwen3-TTS 1.7B with voice/prosody QA."""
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
    max_qa_attempts = max(1, min(3, int(meta.get("qwenMaxRetries", 1)) + 1))

    # Extract user's real voice fingerprint once for automatic per-beat tone/pacing gate
    ref_np, ref_sr = _load_audio_float32(ref_wav)
    ref_vec, ref_f0, _ = _voice_fingerprint(ref_np, ref_sr)
    print(
        f"[hf-gpu] Connecting to HF ZeroGPU Space '{space_id}' "
        f"(model={model_size}, lang={language}, ICL={not use_xvec}, ref_f0={ref_f0:.1f}Hz, auth={'HF_TOKEN' if hf_token else 'anon'})..."
    )
    client = _make_gradio_client(space_id, hf_token)
    out_dir.mkdir(parents=True, exist_ok=True)

    wav_paths: list[Path] = []
    for idx, beat in enumerate(beats_spec):
        sents = beat["sentences"]
        combined_text = " ".join(item["text"].strip() for item in sents if item["text"].strip()).strip()
        if len(combined_text.split()) <= 45:
            chunks = [{"text": combined_text, "pause": 0.0}]
        else:
            chunks = sents

        pcm_parts: list[np.ndarray] = []
        sr_out = 24000
        for c_idx, chunk in enumerate(chunks):
            txt = chunk["text"]
            pause_sec = float(chunk.get("pause", 0.0))

            best_audio = None
            best_score = -1e9
            best_sr = 24000

            for qa_try in range(max_qa_attempts):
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
                        if any(k in msg for k in ("quota", "exceeded", "zero gpu", "zerogpu", "unauthorized", "401")):
                            # If we already have a usable earlier attempt, keep it instead of failing the whole run
                            if best_audio is not None:
                                print(f"[hf-gpu] Quota hit during retry on beat {idx:02d}; keeping best earlier take.")
                                res = None
                                break
                            raise RuntimeError(f"HF ZeroGPU unavailable: {exc}") from exc
                        if attempt == 0:
                            print(f"[hf-gpu] Transient error on beat {idx:02d} chunk {c_idx}: {exc}; retrying in 4s...")
                            time.sleep(4)
                if res is None:
                    if best_audio is not None:
                        break
                    raise RuntimeError(f"HF ZeroGPU failed on beat {idx:02d}: {last_exc}")

                audio_path = _extract_audio_path(res)
                if not audio_path.exists() or audio_path.stat().st_size < 1000:
                    status_msg = res[1] if isinstance(res, (tuple, list)) and len(res) > 1 else ""
                    raise RuntimeError(f"HF ZeroGPU returned empty audio for beat {idx:02d} (status={status_msg!r})")

                a_np, sr_cur = _load_audio_float32(audio_path)
                a_np = _trim_gentle(a_np, sr_cur)

                passed, score, qa_str = _score_candidate(a_np, sr_cur, txt, ref_vec, ref_f0)
                print(
                    f"[hf-gpu] Beat {idx:02d} ({beat['id']}) try {qa_try + 1}/{max_qa_attempts}: "
                    f"{qa_str} -> {'PASS' if passed else 'RETRY'}"
                )
                if score > best_score:
                    best_score = score
                    best_audio = a_np
                    best_sr = sr_cur
                if passed:
                    break

            sr_out = best_sr
            pcm_parts.append(best_audio)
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


def run_hf_qwen3_single_pass(
    full_text: str,
    ref_wav: Path,
    ref_text: str,
    meta: dict,
    out_wav: Path,
) -> Path:
    """Synthesize an entire Short narration in ONE single HF ZeroGPU Qwen3-TTS 1.7B pass.

    Eliminates inter-sentence room/reverb/pitch shifts completely (matching cpp01-short
    studio consistency) and optionally calibrates exact duration to `targetDurationSec`.
    """
    import numpy as np
    import scipy.io.wavfile as wavfile
    from gradio_client import handle_file

    space_id = (meta.get("qwenHfSpace") or "Qwen/Qwen3-TTS").strip()
    hf_token = (os.environ.get("HF_TOKEN") or "").strip() or None
    model_id = str(meta.get("qwenModel") or "Qwen/Qwen3-TTS-12Hz-1.7B-Base")
    model_size = "1.7B" if "1.7b" in model_id.lower() else "0.6B"
    language = (meta.get("qwenLanguage") or "English").strip()
    qwen_speed = max(0.75, min(1.25, float(meta.get("qwenSpeed", 1.0))))
    target_dur = float(meta.get("targetDurationSec") or 0.0)
    use_xvec = not bool(ref_text.strip())
    max_qa_attempts = max(1, min(3, int(meta.get("qwenMaxRetries", 2)) + 1))

    ref_np, ref_sr = _load_audio_float32(ref_wav)
    ref_vec, ref_f0, _ = _voice_fingerprint(ref_np, ref_sr)
    print(
        f"[hf-gpu] Single-pass synthesis on '{space_id}' "
        f"(model={model_size}, words={len(full_text.split())}, target={target_dur:.1f}s, "
        f"ref_f0={ref_f0:.1f}Hz, auth={'HF_TOKEN' if hf_token else 'anon'})..."
    )
    client = _make_gradio_client(space_id, hf_token)
    out_wav.parent.mkdir(parents=True, exist_ok=True)

    best_audio = None
    best_score = -1e9
    best_sr = 24000

    for qa_try in range(max_qa_attempts):
        last_exc: Exception | None = None
        res = None
        for attempt in range(2):
            try:
                res = client.predict(
                    ref_audio=handle_file(str(ref_wav)),
                    ref_text=ref_text,
                    target_text=full_text,
                    language=language,
                    use_xvector_only=use_xvec,
                    model_size=model_size,
                    api_name="/generate_voice_clone",
                )
                break
            except Exception as exc:
                last_exc = exc
                msg = str(exc).lower()
                if any(k in msg for k in ("quota", "exceeded", "zero gpu", "zerogpu", "unauthorized", "401")):
                    if best_audio is not None:
                        print("[hf-gpu] Quota hit during retry; keeping best earlier single-pass take.")
                        res = None
                        break
                    raise RuntimeError(f"HF ZeroGPU unavailable: {exc}") from exc
                if attempt == 0:
                    print(f"[hf-gpu] Transient error in single-pass: {exc}; retrying in 4s...")
                    time.sleep(4)
        if res is None:
            if best_audio is not None:
                break
            raise RuntimeError(f"HF ZeroGPU single-pass failed: {last_exc}")

        audio_path = _extract_audio_path(res)
        if not audio_path.exists() or audio_path.stat().st_size < 1000:
            raise RuntimeError("HF ZeroGPU returned empty single-pass audio")

        a_np, sr_cur = _load_audio_float32(audio_path)
        a_np = _trim_gentle(a_np, sr_cur)
        passed, score, qa_str = _score_candidate(a_np, sr_cur, full_text, ref_vec, ref_f0)
        print(f"[hf-gpu] Single-pass try {qa_try + 1}/{max_qa_attempts}: {qa_str} -> {'PASS' if passed else 'RETRY'}")
        if score > best_score:
            best_score = score
            best_audio = a_np
            best_sr = sr_cur
        if passed:
            break

    raw_wav = out_wav.with_suffix(".raw.wav")
    i16 = np.clip(best_audio * 32767.0, -32768, 32767).astype(np.int16)
    wavfile.write(str(raw_wav), best_sr, i16)

    raw_dur = len(best_audio) / float(best_sr)
    eff_tempo = qwen_speed
    filters = []

    if target_dur > 5.0:
        # Leave 0.6s clean breathing room at the end of the Short
        desired_speech = max(4.0, target_dur - 0.6)
        ideal_tempo = raw_dur / desired_speech
        # Clamp tempo strictly to [0.90, 1.12] so vocal pitch & timbre stay 100% natural
        eff_tempo = max(0.90, min(1.12, ideal_tempo))
        if abs(eff_tempo - 1.0) > 0.005:
            filters.append(f"atempo={eff_tempo:.4f}")
        # Pad or trim cleanly to hit exact target_dur
        filters.append(f"apad=whole_dur={target_dur:.4f}")
        filters.append(f"atrim=0:{target_dur:.4f}")
        filters.append("dynaudnorm=f=150:g=11:p=0.9:m=6")
    elif abs(eff_tempo - 1.0) > 0.005:
        filters.append(f"atempo={eff_tempo:.4f}")

    ff_cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(raw_wav)]
    if filters:
        ff_cmd += ["-af", ",".join(filters)]
    ff_cmd += ["-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", str(out_wav)]
    subprocess.run(ff_cmd, check=True)
    raw_wav.unlink(missing_ok=True)
    print(
        f"[hf-gpu] Single-pass DONE -> {out_wav.name} "
        f"(raw={raw_dur:.2f}s, tempo={eff_tempo:.3f}x, target={target_dur:.2f}s)"
    )
    return out_wav
