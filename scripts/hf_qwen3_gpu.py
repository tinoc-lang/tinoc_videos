#!/usr/bin/env python3
"""
Automated Hugging Face ZeroGPU (RTX Pro 6000 Blackwell, native bfloat16) bridge
for Qwen3-TTS-12Hz-1.7B-Base with per-chunk Voice + Pitch + Pacing + EOS-Hang QA.

Calls the official `Qwen/Qwen3-TTS` Space (`/generate_voice_clone`) with the
full 1.7B voice-cloning model using `gradio_client` and optional `HF_TOKEN`
authentication (5 min/day free signed-in quota — no credit card).

v4 Upgrades:
  - Removed `dynaudnorm` double-filtering (prevents +4.8 dB loudness pumping &
    metallic artifacts when followed by `master_final_mp3`'s CLONE_VOCAL_AF)
  - 50 ms smooth linear crossfade between multi-sentence chunks within a beat
  - Added EOS-hang duration-ratio guard (`dur / words <= 0.95s`) to auto-reroll
    glitched takes alongside 24-band timbre (>= 93%) and pitch F0 (+/- 14 Hz)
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
        lo = max(0, int(nz[0]) - int(sr * 0.04))
        hi = min(len(audio_np), int(nz[-1]) + int(sr * 0.22))
        return audio_np[lo:hi]
    return audio_np


def _crossfade_concat(parts: list, sr: int, pause_secs: list[float], xfade_ms: float = 50.0):
    """Concatenate audio chunks with explicit pauses or 50 ms linear crossfades."""
    import numpy as np

    if not parts:
        return np.zeros(int(sr * 0.2), dtype=np.float32)

    out = parts[0].astype(np.float32)
    xfade_n = max(1, int(round(sr * (xfade_ms / 1000.0))))

    for i in range(1, len(parts)):
        pause = float(pause_secs[i - 1]) if i - 1 < len(pause_secs) else 0.0
        nxt = parts[i].astype(np.float32)
        if pause > 0.02:
            # Tiny 12 ms edge fade-out/in around silence gap to prevent clicks
            edge = min(int(sr * 0.012), len(out) // 4, len(nxt) // 4)
            if edge > 1:
                out[-edge:] *= np.linspace(1.0, 0.0, edge, dtype=np.float32)
                nxt[:edge] *= np.linspace(0.0, 1.0, edge, dtype=np.float32)
            gap = np.zeros(int(round(pause * sr)), dtype=np.float32)
            out = np.concatenate([out, gap, nxt])
        else:
            n = min(xfade_n, len(out) // 3, len(nxt) // 3)
            if n > 1:
                w_out = np.linspace(1.0, 0.0, n, dtype=np.float32)
                w_in = np.linspace(0.0, 1.0, n, dtype=np.float32)
                blended = out[-n:] * w_out + nxt[:n] * w_in
                out = np.concatenate([out[:-n], blended, nxt[n:]])
            else:
                out = np.concatenate([out, nxt])
    return out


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
    """Score a generated chunk against timbre, pitch F0, natural WPM, and EOS-hang duration ratio."""
    import numpy as np

    vec, f0, _ = _voice_fingerprint(audio_np, sr)
    v1, v2 = ref_vec - ref_vec.mean(), vec - vec.mean()
    timbre_pct = max(0.0, min(100.0, float(np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2) + 1e-12)) * 100.0))

    f0_diff = abs(f0 - ref_f0) if (ref_f0 > 0 and f0 > 0) else 0.0
    pitch_pct = max(0.0, (1.0 - f0_diff / max(ref_f0, 1.0)) * 100.0) if ref_f0 > 0 else 100.0

    n_words = max(1, len(re.findall(r"[A-Za-z0-9']+", text)))
    dur_total = max(0.2, len(audio_np) / float(sr))
    wpm_overall = n_words / dur_total * 60.0
    sec_per_word = dur_total / float(n_words)

    timbre_ok = timbre_pct >= 93.0
    pitch_ok = (ref_f0 <= 0) or (f0_diff <= 14.0)
    pace_ok = 120.0 <= wpm_overall <= 235.0
    eos_ok = sec_per_word <= 0.95  # Catches Qwen3-TTS EOS hangs/loops (>0.95s/word)
    passed = timbre_ok and pitch_ok and pace_ok and eos_ok

    pace_penalty = 0.0
    if wpm_overall < 135.0:
        pace_penalty = (135.0 - wpm_overall) * 0.4
    elif wpm_overall > 195.0:
        pace_penalty = (wpm_overall - 195.0) * 0.4
    if not eos_ok:
        pace_penalty += 25.0

    score = 0.55 * timbre_pct + 0.35 * pitch_pct - pace_penalty + (5.0 if passed else 0.0)
    summary = f"timbre={timbre_pct:.1f}% f0={f0:.1f}Hz(ref {ref_f0:.1f}Hz) pace={wpm_overall:.0f}WPM ({sec_per_word:.2f}s/w)"
    return passed, score, summary


def _group_sentences_to_chunks(sents: list[dict], max_chars: int = 320, max_words: int = 45) -> list[dict]:
    """Group short sentences cleanly into 200-320 char chunks for optimal Qwen3-TTS stability."""
    chunks: list[dict] = []
    cur_texts: list[str] = []
    cur_pause = 0.0
    cur_words = 0
    cur_chars = 0

    for item in sents:
        t = (item.get("text") or "").strip()
        p = float(item.get("pause", 0.0))
        if not t:
            continue
        w = len(t.split())
        if cur_texts and (cur_words + w > max_words or cur_chars + len(t) + 1 > max_chars):
            chunks.append({"text": " ".join(cur_texts), "pause": cur_pause})
            cur_texts = [t]
            cur_words = w
            cur_chars = len(t)
            cur_pause = p
        else:
            cur_texts.append(t)
            cur_words += w
            cur_chars += len(t) + 1
            cur_pause = p

    if cur_texts:
        chunks.append({"text": " ".join(cur_texts), "pause": cur_pause})
    return chunks


def run_hf_qwen3_batch(
    beats_spec: list[dict],
    ref_wav: Path,
    ref_text: str,
    meta: dict,
    out_dir: Path,
) -> list[Path]:
    """Synthesize all beats on Hugging Face ZeroGPU (Blackwell native BF16) with per-chunk QA."""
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
    max_qa_attempts = max(1, min(3, int(meta.get("qwenMaxRetries", 2)) + 1))

    ref_np, ref_sr = _load_audio_float32(ref_wav)
    ref_vec, ref_f0, _ = _voice_fingerprint(ref_np, ref_sr)
    ref_dur = len(ref_np) / float(ref_sr)
    print(
        f"[hf-gpu] Connecting to HF ZeroGPU Space '{space_id}' "
        f"(model={model_size}, lang={language}, ICL={not use_xvec}, ref={ref_dur:.1f}s, "
        f"ref_f0={ref_f0:.1f}Hz, auth={'HF_TOKEN' if hf_token else 'anon'})..."
    )
    client = _make_gradio_client(space_id, hf_token)
    out_dir.mkdir(parents=True, exist_ok=True)

    wav_paths: list[Path] = []
    for idx, beat in enumerate(beats_spec):
        chunks = _group_sentences_to_chunks(beat["sentences"], max_chars=320, max_words=45)
        pcm_parts: list[np.ndarray] = []
        pause_list: list[float] = []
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
                    f"[hf-gpu] Beat {idx:02d} ({beat['id']}) chunk {c_idx} try {qa_try + 1}/{max_qa_attempts}: "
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
            pause_list.append(pause_sec)

        full_audio = _crossfade_concat(pcm_parts, sr_out, pause_list, xfade_ms=50.0)
        i16 = np.clip(full_audio * 32767.0, -32768, 32767).astype(np.int16)
        raw_wav = out_dir / f"beat_{idx:02d}_raw.wav"
        out_wav = out_dir / f"beat_{idx:02d}.wav"
        wavfile.write(str(raw_wav), sr_out, i16)

        # Clean conversion only — NO dynaudnorm here (master_final_mp3 handles mastering once)
        ff_cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(raw_wav)]
        if abs(qwen_speed - 1.0) > 0.005:
            ff_cmd += ["-af", f"atempo={qwen_speed:.3f}"]
        ff_cmd += ["-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", str(out_wav)]
        subprocess.run(ff_cmd, check=True)
        raw_wav.unlink(missing_ok=True)

        dur = len(full_audio) / float(sr_out) / max(0.5, qwen_speed)
        print(f"[hf-gpu] Beat {idx:02d} ({beat['id']}) -> {out_wav.name} (~{dur:.2f}s, {model_size} ZeroGPU)")
        wav_paths.append(out_wav)

    return wav_paths


def run_hf_qwen3_single_pass(
    full_text: str,
    ref_wav: Path,
    ref_text: str,
    meta: dict,
    out_wav: Path,
) -> Path:
    """Synthesize a Short narration in one HF ZeroGPU pass (without dynaudnorm double-filtering)."""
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
        desired_speech = max(4.0, target_dur - 0.6)
        ideal_tempo = raw_dur / desired_speech
        eff_tempo = max(0.92, min(1.08, ideal_tempo))
        if abs(eff_tempo - 1.0) > 0.005:
            filters.append(f"atempo={eff_tempo:.4f}")
        filters.append(f"apad=whole_dur={target_dur:.4f}")
        filters.append(f"atrim=0:{target_dur:.4f}")
    elif abs(eff_tempo - 1.0) > 0.005:
        filters.append(f"atempo={eff_tempo:.4f}")

    # NO dynaudnorm here — master_final_mp3 applies CLONE_VOCAL_AF cleanly once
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
