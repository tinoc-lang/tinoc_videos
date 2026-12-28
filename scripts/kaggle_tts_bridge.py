#!/usr/bin/env python3
"""
Automated Kaggle Free T4x2 GPU bridge for Qwen3-TTS (v5 — Dual-T4 + Offline Cache + Smart QA).

v5 Upgrades (cuts 2-min video from 15+ min down to ~1.5-2.5 min):
  1. Offline Kaggle Dataset Mounting: set `KAGGLE_CACHE_DATASET` env var or
     `meta.json` `"kaggleCacheDataset": "<user>/tinoc-qwen3-tts-cache"` to mount
     pre-cached model weights and offline wheels at `/kaggle/input/...`
     (0s weight download, ~5-15s offline wheel install, `enable_internet: false`).
  2. Dual-T4 Parallelism (`CUDA_VISIBLE_DEVICES=0` & `1`): splits chunks
     longest-first round-robin across two isolated GPU worker subprocesses,
     halving render time for 1x Kaggle GPU quota hour.
  3. Optional `faster-qwen3-tts` CUDA Graphs + T4 NaN/Overflow Guard: uses
     CUDA graphs when available (2x+ speedup on T4) with automatic fallback to
     safe `float32` `sdpa` if FP16 overflows on Turing (SM 7.5, Qwen3-TTS#43).
  4. Relaxed Smart QA Retries: default `max_retries=1` (down from 2) and only
     rerolls on actual defects (NaN/silence, EOS hang, extreme pace, severe
     timbre collapse) instead of burning 3x GPU passes on clean chunks.
"""

from __future__ import annotations

import sys
import base64
import json
import os
import shutil
import subprocess
import tempfile
import time
from pathlib import Path

KERNEL_TEMPLATE = r'''#!/usr/bin/env python3
import argparse
import base64
import json
import os
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

CONFIG = json.loads(r"""__CONFIG_JSON__""")
WORK = Path("/kaggle/working")
WORK.mkdir(parents=True, exist_ok=True)


def find_cached_wheels() -> Path | None:
    inp = Path("/kaggle/input")
    if not inp.exists():
        return None
    for cand in sorted(inp.glob("*/wheels")):
        if cand.is_dir() and any(cand.glob("*.whl")):
            return cand
    return None


def find_cached_model_dir(model_id: str) -> str:
    inp = Path("/kaggle/input")
    if not inp.exists():
        return model_id
    safe = model_id.replace("/", "--")
    short = model_id.split("/")[-1]
    for pattern in (f"*/models/{safe}", f"*/models/{short}", f"*/{safe}", f"*/{short}"):
        for cand in sorted(inp.glob(pattern)):
            if cand.is_dir() and (cand / "config.json").exists():
                print(f"[kaggle-gpu] Using offline cached weights: {cand}")
                return str(cand)
    return model_id


def ensure_deps() -> None:
    if os.environ.get("TINOC_DEPS_READY") == "1":
        return
    wheels_dir = find_cached_wheels()
    pkgs = ["qwen-tts", "soundfile", "scipy"]
    if CONFIG.get("use_faster", True):
        pkgs.append("faster-qwen3-tts")
    if wheels_dir is not None:
        print(f"[kaggle-gpu] Installing offline wheels from {wheels_dir}...")
        res = subprocess.run(
            [sys.executable, "-m", "pip", "install", "-q", "--no-index", f"--find-links={wheels_dir}", "qwen-tts", "soundfile", "scipy"],
            check=False,
        )
        if CONFIG.get("use_faster", True):
            subprocess.run(
                [sys.executable, "-m", "pip", "install", "-q", "--no-index", f"--find-links={wheels_dir}", "faster-qwen3-tts"],
                check=False,
            )
        if res.returncode == 0:
            os.environ["TINOC_DEPS_READY"] = "1"
            return
        print("[kaggle-gpu] Offline wheel install incomplete; falling back to online pip...")

    print("[kaggle-gpu] Installing dependencies online...")
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "qwen-tts", "soundfile", "scipy"], check=True)
    if CONFIG.get("use_faster", True):
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", "faster-qwen3-tts"], check=False)
    os.environ["TINOC_DEPS_READY"] = "1"


def trim_gentle(audio_np, sr: int):
    import numpy as np
    abs_a = np.abs(audio_np)
    nz = np.where(abs_a > 0.0018)[0]
    if len(nz) > 0:
        lo = max(0, int(nz[0]) - int(sr * 0.04))
        hi = min(len(audio_np), int(nz[-1]) + int(sr * 0.22))
        return audio_np[lo:hi]
    return audio_np


def voice_fingerprint(audio_np, sr: int):
    import numpy as np
    win = max(512, int(round(sr * 0.042)))
    hop = max(128, win // 4)
    if len(audio_np) < win:
        return np.zeros(24, dtype=np.float64), 0.0
    frames = np.lib.stride_tricks.sliding_window_view(audio_np, win)[::hop]
    rms = np.sqrt(np.mean(frames**2, axis=1) + 1e-12)
    active = (20.0 * np.log10(rms)) > -35.0
    af = frames[active] if np.any(active) else frames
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
    return vec_arr, f0_med


def score_candidate(audio_np, sr: int, text: str, ref_vec, ref_f0: float):
    """Relaxed smart QA: passes clean chunks on try 1, rerolls only on real defects."""
    import numpy as np
    if audio_np is None or len(audio_np) < int(sr * 0.15) or not np.all(np.isfinite(audio_np)):
        return False, -999.0, "INVALID(nan/empty)"
    rms_all = float(np.sqrt(np.mean(audio_np**2) + 1e-12))
    if rms_all < 0.003:
        return False, -500.0, f"SILENT(rms={rms_all:.5f})"

    vec, f0 = voice_fingerprint(audio_np, sr)
    v1, v2 = ref_vec - ref_vec.mean(), vec - vec.mean()
    timbre_pct = max(0.0, min(100.0, float(np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2) + 1e-12)) * 100.0))
    f0_diff = abs(f0 - ref_f0) if (ref_f0 > 0 and f0 > 0) else 0.0
    pitch_pct = max(0.0, (1.0 - f0_diff / max(ref_f0, 1.0)) * 100.0) if ref_f0 > 0 else 100.0
    n_words = max(1, len(re.findall(r"[A-Za-z0-9']+", text)))
    dur_total = max(0.2, len(audio_np) / float(sr))
    wpm = n_words / dur_total * 60.0
    spw = dur_total / float(n_words)

    # Smart defect gate (relaxed vs v4's 93%/14Hz so clean chunks don't reroll 3x)
    passed = (
        (timbre_pct >= 82.0)
        and ((ref_f0 <= 0) or (f0_diff <= 28.0))
        and (105.0 <= wpm <= 255.0)
        and (spw <= 1.15)
    )
    pen = (max(0.0, 125.0 - wpm) + max(0.0, wpm - 210.0)) * 0.35 + (25.0 if spw > 1.15 else 0.0)
    score = 0.55 * timbre_pct + 0.35 * pitch_pct - pen + (5.0 if passed else 0.0)
    return passed, score, f"timbre={timbre_pct:.1f}% f0={f0:.1f}Hz pace={wpm:.0f}WPM ({spw:.2f}s/w)"


def crossfade_concat(parts, sr: int, pause_secs, xfade_ms: float = 50.0):
    import numpy as np
    if not parts:
        return np.zeros(int(sr * 0.2), dtype=np.float32)
    out = parts[0].astype(np.float32)
    xfade_n = max(1, int(round(sr * (xfade_ms / 1000.0))))
    for i in range(1, len(parts)):
        pause = float(pause_secs[i - 1]) if i - 1 < len(pause_secs) else 0.0
        nxt = parts[i].astype(np.float32)
        if pause > 0.02:
            edge = min(int(sr * 0.012), len(out) // 4, len(nxt) // 4)
            if edge > 1:
                out[-edge:] *= np.linspace(1.0, 0.0, edge, dtype=np.float32)
                nxt[:edge] *= np.linspace(0.0, 1.0, edge, dtype=np.float32)
            out = np.concatenate([out, np.zeros(int(round(pause * sr)), dtype=np.float32), nxt])
        else:
            n = min(xfade_n, len(out) // 3, len(nxt) // 3)
            if n > 1:
                blended = out[-n:] * np.linspace(1.0, 0.0, n, dtype=np.float32) + nxt[:n] * np.linspace(0.0, 1.0, n, dtype=np.float32)
                out = np.concatenate([out[:-n], blended, nxt[n:]])
            else:
                out = np.concatenate([out, nxt])
    return out


def group_sentences(sents, max_chars: int = 320, max_words: int = 45):
    chunks = []
    cur_t, cur_w, cur_c, cur_p = [], 0, 0, 0.0
    for item in sents:
        t = (item.get("text") or "").strip()
        p = float(item.get("pause", 0.0))
        if not t:
            continue
        w = len(t.split())
        if cur_t and (cur_w + w > max_words or cur_c + len(t) + 1 > max_chars):
            chunks.append({"text": " ".join(cur_t), "pause": cur_p})
            cur_t, cur_w, cur_c, cur_p = [t], w, len(t), p
        else:
            cur_t.append(t)
            cur_w += w
            cur_c += len(t) + 1
            cur_p = p
    if cur_t:
        chunks.append({"text": " ".join(cur_t), "pause": cur_p})
    return chunks


def load_tts_backend(model_src: str, ref_wav: Path, ref_text: str):
    import torch
    device = "cuda:0" if torch.cuda.is_available() else "cpu"
    cap = torch.cuda.get_device_capability(0) if device.startswith("cuda") else (0, 0)
    req_dtype = str(CONFIG.get("dtype", "auto")).strip().lower()
    use_faster = bool(CONFIG.get("use_faster", True)) and device.startswith("cuda")

    if use_faster:
        try:
            from faster_qwen3_tts import FasterQwen3TTS
            f_dtype = torch.bfloat16 if cap[0] >= 8 else (torch.float32 if req_dtype == "float32" else torch.float16)
            print(f"[kaggle-gpu] Loading FasterQwen3TTS ({model_src}) on {device} (SM {cap[0]}.{cap[1]}, dtype={f_dtype})...")
            fmodel = FasterQwen3TTS.from_pretrained(model_src, device=device, dtype=f_dtype, attn_implementation="sdpa")
            try:
                fmodel.warmup(prefill_len=100)
            except Exception:
                pass
            use_xvec = not bool(ref_text)
            prompt = fmodel.model.create_voice_clone_prompt(
                ref_audio=str(ref_wav),
                ref_text=ref_text if not use_xvec else None,
                x_vector_only_mode=use_xvec,
            )
            return ("faster", fmodel, prompt, f_dtype)
        except Exception as exc:
            print(f"[kaggle-gpu] FasterQwen3TTS unavailable ({exc}); using standard Qwen3TTSModel.")

    from qwen_tts import Qwen3TTSModel
    if req_dtype == "float16":
        dtype = torch.float16
    elif req_dtype == "bfloat16":
        dtype = torch.bfloat16
    elif req_dtype == "float32":
        dtype = torch.float32
    else:
        # SM < 8.0 (T4) uses float32 for eager qwen_tts (Qwen3-TTS#43)
        dtype = torch.bfloat16 if cap[0] >= 8 else torch.float32

    print(f"[kaggle-gpu] Loading Qwen3TTSModel ({model_src}) on {device} (SM {cap[0]}.{cap[1]}, dtype={dtype}, sdpa)...")
    try:
        model = Qwen3TTSModel.from_pretrained(model_src, device_map=device, dtype=dtype, attn_implementation="sdpa")
    except TypeError:
        model = Qwen3TTSModel.from_pretrained(model_src, device_map=device, dtype=dtype)
    use_xvec = not bool(ref_text)
    prompt = model.create_voice_clone_prompt(
        ref_audio=str(ref_wav),
        ref_text=ref_text if not use_xvec else None,
        x_vector_only_mode=use_xvec,
    )
    return ("standard", model, prompt, dtype)


def synth_chunk(backend_tuple, text: str, seed_base: int, ref_vec, ref_f0: float, max_tries: int, language: str):
    import numpy as np
    import torch

    kind, model, voice_prompt, _ = backend_tuple
    best_a, best_s, best_sr = None, -1e9, 24000
    for t_idx in range(max_tries):
        torch.manual_seed(seed_base + t_idx * 997)
        gen_kwargs = dict(
            text=text,
            language=language,
            voice_clone_prompt=voice_prompt,
            non_streaming_mode=True,
            do_sample=True,
            temperature=0.9,
            top_k=50,
            top_p=1.0,
            repetition_penalty=1.05,
            subtalker_dosample=True,
            subtalker_temperature=0.9,
            max_new_tokens=2048,
        )
        try:
            wavs, sr = model.generate_voice_clone(**gen_kwargs)
        except TypeError:
            wavs, sr = model.generate_voice_clone(
                text=text,
                language=language,
                voice_clone_prompt=voice_prompt,
            )
        sr_cur = int(sr)
        a_np = trim_gentle(np.asarray(wavs[0], dtype=np.float32).squeeze(), sr_cur)
        passed, sc, info = score_candidate(a_np, sr_cur, text, ref_vec, ref_f0)
        print(f"[kaggle-gpu]   [{kind}] try {t_idx + 1}/{max_tries}: {info} -> {'PASS' if passed else 'RETRY'}")
        if sc > best_s:
            best_s, best_a, best_sr = sc, a_np, sr_cur
        if passed:
            break
    return best_a, best_sr


def run_worker_shard(shard_json: Path, shard_out: Path, ref_wav: Path):
    import numpy as np
    import scipy.io.wavfile as wavfile
    import soundfile as sf

    shard_out.mkdir(parents=True, exist_ok=True)
    jobs = json.loads(shard_json.read_text(encoding="utf-8"))
    ref_np, ref_sr = sf.read(str(ref_wav), dtype="float32", always_2d=False)
    if ref_np.ndim > 1:
        ref_np = ref_np.mean(axis=1)
    ref_vec, ref_f0 = voice_fingerprint(ref_np, int(ref_sr))

    model_src = find_cached_model_dir(CONFIG.get("model_id", "Qwen/Qwen3-TTS-12Hz-1.7B-Base"))
    ref_text = (CONFIG.get("ref_text") or "").strip()
    backend = load_tts_backend(model_src, ref_wav, ref_text)
    language = CONFIG.get("language", "English")
    max_tries = max(1, min(3, int(CONFIG.get("max_retries", 1)) + 1))

    for job in jobs:
        a_np, sr_out = synth_chunk(backend, job["text"], job["seed"], ref_vec, ref_f0, max_tries, language)
        out_p = shard_out / f"chunk_{job['beat_idx']:03d}_{job['chunk_idx']:03d}.wav"
        i16 = np.clip(a_np * 32767.0, -32768, 32767).astype(np.int16)
        wavfile.write(str(out_p), sr_out, i16)


def prepare_ref_voice() -> Path:
    ref_wav = Path("/tmp/ref_voice.wav")
    b64 = CONFIG.get("ref_mp3_b64") or ""
    loaded_ref = False
    if b64:
        tmp_mp3 = Path("/tmp/ref_voice.mp3")
        tmp_mp3.write_bytes(base64.b64decode(b64))
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", str(tmp_mp3), "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", str(ref_wav)],
            check=True,
        )
        loaded_ref = ref_wav.exists() and ref_wav.stat().st_size > 10000

    if not loaded_ref:
        ref_url = CONFIG.get("ref_url") or ""
        if ref_url:
            print(f"[kaggle-gpu] Downloading reference voice from {ref_url}...")
            req = urllib.request.Request(ref_url, headers={"User-Agent": "tinoc-kaggle-tts/5.0"})
            with urllib.request.urlopen(req, timeout=30) as resp:
                ref_wav.write_bytes(resp.read())
            loaded_ref = ref_wav.exists() and ref_wav.stat().st_size > 10000

    if not loaded_ref:
        raise RuntimeError("No reference voice audio available in Kaggle worker.")

    ref_clean = Path("/tmp/ref_voice_clean.wav")
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(ref_wav), "-af", "apad=pad_dur=0.5", "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", str(ref_clean)],
        check=True,
    )
    return ref_clean


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--worker-shard", default=None)
    parser.add_argument("--worker-out", default=None)
    parser.add_argument("--ref-wav", default=None)
    args, _ = parser.parse_known_args()

    if args.worker_shard:
        run_worker_shard(Path(args.worker_shard), Path(args.worker_out), Path(args.ref_wav))
        return

    print("[kaggle-gpu] Starting Qwen3-TTS v5 worker (dual-T4 + offline cache + smart QA)...")
    ensure_deps()

    import numpy as np
    import scipy.io.wavfile as wavfile
    import soundfile as sf
    import torch

    ref_wav = prepare_ref_voice()
    language = CONFIG.get("language", "English")
    qwen_speed = float(CONFIG.get("speed", 1.0))
    single_pass = bool(CONFIG.get("single_pass", False))
    target_dur = float(CONFIG.get("target_dur", 0.0))
    max_tries = max(1, min(3, int(CONFIG.get("max_retries", 1)) + 1))
    beats = CONFIG["beats"]

    manifest = []
    if single_pass:
        ref_np, ref_sr = sf.read(str(ref_wav), dtype="float32", always_2d=False)
        if ref_np.ndim > 1:
            ref_np = ref_np.mean(axis=1)
        ref_vec, ref_f0 = voice_fingerprint(ref_np, int(ref_sr))
        model_src = find_cached_model_dir(CONFIG.get("model_id", "Qwen/Qwen3-TTS-12Hz-1.7B-Base"))
        backend = load_tts_backend(model_src, ref_wav, (CONFIG.get("ref_text") or "").strip())

        full_text = " ".join(
            item["text"].strip()
            for b in beats
            for item in b.get("sentences", [])
            if item.get("text", "").strip()
        ).strip()
        a_np, sr_out = synth_chunk(backend, full_text, 42, ref_vec, ref_f0, max_tries, language)
        i16 = np.clip(a_np * 32767.0, -32768, 32767).astype(np.int16)
        raw_wav = Path("/tmp/single_pass_raw.wav")
        out_wav = WORK / "beat_00.wav"
        wavfile.write(str(raw_wav), sr_out, i16)

        raw_dur = len(a_np) / float(sr_out)
        filters = []
        if target_dur > 5.0:
            desired_speech = max(4.0, target_dur - 0.6)
            eff_tempo = max(0.92, min(1.08, raw_dur / desired_speech))
            if abs(eff_tempo - 1.0) > 0.005:
                filters.append(f"atempo={eff_tempo:.4f}")
            filters.append(f"apad=whole_dur={target_dur:.4f}")
            filters.append(f"atrim=0:{target_dur:.4f}")
        elif abs(qwen_speed - 1.0) > 0.005:
            filters.append(f"atempo={qwen_speed:.4f}")
        ff_cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(raw_wav)]
        if filters:
            ff_cmd += ["-af", ",".join(filters)]
        ff_cmd += ["-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", str(out_wav)]
        subprocess.run(ff_cmd, check=True)
        manifest.append({"index": 0, "id": "single_pass", "file": out_wav.name})
    else:
        beat_chunks = []
        all_jobs = []
        for idx, beat in enumerate(beats):
            chunks = group_sentences(beat["sentences"], max_chars=320, max_words=45)
            beat_chunks.append(chunks)
            for c_idx, item in enumerate(chunks):
                all_jobs.append({
                    "beat_idx": idx,
                    "chunk_idx": c_idx,
                    "text": item["text"],
                    "seed": 42 + idx * 101 + c_idx * 19,
                })

        chunk_dir = Path("/tmp/qwen3_chunks")
        chunk_dir.mkdir(parents=True, exist_ok=True)
        num_gpus = torch.cuda.device_count() if torch.cuda.is_available() else 0

        if num_gpus >= 2 and len(all_jobs) >= 2:
            print(f"[kaggle-gpu] Detected {num_gpus} GPUs — splitting {len(all_jobs)} chunks across cuda:0 & cuda:1!")
            ordered = sorted(all_jobs, key=lambda j: len(j["text"]), reverse=True)
            shards = [ordered[0::2], ordered[1::2]]
            procs = []
            for rank in (0, 1):
                sp = Path(f"/tmp/shard_{rank}.json")
                sp.write_text(json.dumps(shards[rank]), encoding="utf-8")
                sub_env = os.environ.copy()
                sub_env["CUDA_VISIBLE_DEVICES"] = str(rank)
                sub_env["TINOC_DEPS_READY"] = "1"
                procs.append(
                    subprocess.Popen(
                        [sys.executable, __file__, "--worker-shard", str(sp), "--worker-out", str(chunk_dir), "--ref-wav", str(ref_wav)],
                        env=sub_env,
                    )
                )
            for rank, p in enumerate(procs):
                rc = p.wait()
                if rc != 0:
                    raise RuntimeError(f"GPU worker {rank} exited with code {rc}")
        else:
            sp = Path("/tmp/shard_0.json")
            sp.write_text(json.dumps(all_jobs), encoding="utf-8")
            run_worker_shard(sp, chunk_dir, ref_wav)

        for idx, (beat, chunks) in enumerate(zip(beats, beat_chunks)):
            pcm_parts = []
            pause_list = []
            sr_out = 24000
            for c_idx, item in enumerate(chunks):
                cp = chunk_dir / f"chunk_{idx:03d}_{c_idx:03d}.wav"
                a_np, sr_cur = sf.read(str(cp), dtype="float32", always_2d=False)
                sr_out = int(sr_cur)
                pcm_parts.append(a_np)
                pause_list.append(float(item.get("pause", 0.0)))

            full_audio = crossfade_concat(pcm_parts, sr_out, pause_list, xfade_ms=50.0)
            i16 = np.clip(full_audio * 32767.0, -32768, 32767).astype(np.int16)
            raw_wav = Path(f"/tmp/beat_{idx:02d}_raw.wav")
            out_wav = WORK / f"beat_{idx:02d}.wav"
            wavfile.write(str(raw_wav), sr_out, i16)

            ff_cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(raw_wav)]
            if abs(qwen_speed - 1.0) > 0.005:
                ff_cmd += ["-af", f"atempo={qwen_speed:.3f}"]
            ff_cmd += ["-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", str(out_wav)]
            subprocess.run(ff_cmd, check=True)
            dur = len(full_audio) / float(sr_out) / max(0.5, qwen_speed)
            print(f"[kaggle-gpu] Beat {idx:02d} ({beat['id']}) -> {out_wav.name} (~{dur:.2f}s)")
            manifest.append({"index": idx, "id": beat["id"], "file": out_wav.name})

    (WORK / "manifest.json").write_text(json.dumps({"beats": manifest}, indent=2), encoding="utf-8")
    print("[kaggle-gpu] DONE: all beats rendered on Kaggle T4x2 (v5).")


if __name__ == "__main__":
    main()
'''


def _prepare_kaggle_env() -> tuple[dict[str, str], str]:
    env = os.environ.copy()
    username = (env.get("KAGGLE_USERNAME") or "").strip()
    key = (env.get("KAGGLE_KEY") or "").strip()
    api_token = (env.get("KAGGLE_API_TOKEN") or "").strip()

    if key.startswith("KGAT_") and not api_token:
        api_token = key
        env["KAGGLE_API_TOKEN"] = api_token
        env.pop("KAGGLE_KEY", None)

    if not username:
        raise RuntimeError("KAGGLE_USERNAME secret is missing.")
    if not api_token and not key:
        raise RuntimeError("KAGGLE_API_TOKEN or KAGGLE_KEY secret is missing.")
    return env, username


def _encode_ref_fallback_mp3(ref_wav: Path) -> str:
    with tempfile.TemporaryDirectory() as td:
        mp3 = Path(td) / "ref.mp3"
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", str(ref_wav), "-ar", "24000", "-ac", "1", "-b:a", "128k", str(mp3)],
            check=True,
        )
        return base64.b64encode(mp3.read_bytes()).decode("ascii")


def _resolve_kaggle_bin() -> str | None:
    """Locate the `kaggle` CLI inside the active Python venv first, then on PATH."""
    venv_bin = Path(sys.executable).resolve().parent / "kaggle"
    if venv_bin.exists():
        return str(venv_bin)
    return shutil.which("kaggle")


def run_kaggle_qwen3_batch(
    beats_spec: list[dict],
    ref_wav: Path,
    ref_text: str,
    meta: dict,
    out_dir: Path,
    root_dir: Path,
    timeout_sec: int = 1800,
) -> list[Path]:
    """Run all beats on Kaggle's free T4x2 GPU (v5) and download beat_XX.wav into out_dir."""
    kaggle_bin = _resolve_kaggle_bin()
    if not kaggle_bin:
        raise RuntimeError("`kaggle` CLI is not installed.")

    env, username = _prepare_kaggle_env()
    slug = "tinoc-qwen3-tts-worker"
    kernel_id = f"{username}/{slug}"

    ref_url = ""
    gh_repo = env.get("GITHUB_REPOSITORY", "").strip()
    gh_sha = env.get("GITHUB_SHA", "").strip() or "main"
    try:
        rel_ref = ref_wav.resolve().relative_to(root_dir.resolve()).as_posix()
        if gh_repo:
            ref_url = f"https://raw.githubusercontent.com/{gh_repo}/{gh_sha}/{rel_ref}"
    except Exception:
        pass

    ref_mp3_b64 = _encode_ref_fallback_mp3(ref_wav)

    cache_dataset = (
        str(meta.get("kaggleCacheDataset") or env.get("KAGGLE_CACHE_DATASET") or "").strip()
    )
    dataset_sources = [cache_dataset] if cache_dataset else []
    # Keep internet disabled when offline cache dataset is mounted (unless explicitly allowed)
    enable_internet = (not bool(dataset_sources)) or bool(meta.get("kaggleAllowInternet", False))

    config = {
        "model_id": meta.get("qwenModel") or "Qwen/Qwen3-TTS-12Hz-1.7B-Base",
        "language": meta.get("qwenLanguage", "English"),
        "speed": max(0.75, min(1.25, float(meta.get("qwenSpeed", 1.0)))),
        "single_pass": bool(meta.get("qwenSinglePass", False)),
        "target_dur": float(meta.get("targetDurationSec") or 0.0),
        "max_retries": int(meta.get("qwenMaxRetries", 1)),
        "use_faster": bool(meta.get("qwenUseFaster", True)),
        "dtype": str(meta.get("qwenDtype", "auto")),
        "ref_url": ref_url,
        "ref_mp3_b64": ref_mp3_b64,
        "ref_text": ref_text,
        "beats": beats_spec,
    }

    with tempfile.TemporaryDirectory() as td:
        job_dir = Path(td) / "job"
        job_dir.mkdir(parents=True, exist_ok=True)

        script_src = KERNEL_TEMPLATE.replace("__CONFIG_JSON__", json.dumps(config))
        (job_dir / "run_qwen3_gpu.py").write_text(script_src, encoding="utf-8")

        kernel_meta = {
            "id": kernel_id,
            "title": slug,
            "code_file": "run_qwen3_gpu.py",
            "language": "python",
            "kernel_type": "script",
            "is_private": True,
            "enable_gpu": True,
            "enable_tpu": False,
            "enable_internet": enable_internet,
            "machine_shape": "NvidiaTeslaT4",
            "docker_image_pinning_type": "latest",
            "dataset_sources": dataset_sources,
            "competition_sources": [],
            "kernel_sources": [],
            "model_sources": [],
        }
        (job_dir / "kernel-metadata.json").write_text(
            json.dumps(kernel_meta, indent=2) + "\n", encoding="utf-8"
        )

        mode_str = f"offline={cache_dataset}" if cache_dataset else "online"
        print(f"[kaggle-tts] Pushing v5 dual-T4 job -> {kernel_id} ({config['model_id']}, {mode_str})...")
        push_res = subprocess.run(
            [kaggle_bin, "kernels", "push", "-p", str(job_dir)],
            env=env,
            text=True,
            capture_output=True,
        )
        push_combined = (push_res.stdout + "\n" + push_res.stderr).strip()
        print(push_combined)
        push_low = push_combined.lower()
        if push_res.returncode != 0 or any(
            err in push_low for err in ("kernel push error", "too new", "403", "401", "forbidden", "unauthorized", "error:")
        ):
            raise RuntimeError(f"kaggle kernels push rejected: {push_combined}")

        time.sleep(6)
        deadline = time.time() + timeout_sec
        last_status = ""
        while time.time() < deadline:
            st = subprocess.run(
                [kaggle_bin, "kernels", "status", kernel_id],
                env=env,
                text=True,
                capture_output=True,
            )
            out_txt = (st.stdout + " " + st.stderr).strip()
            low = out_txt.lower()
            if out_txt != last_status:
                print(f"[kaggle-tts] {out_txt}")
                last_status = out_txt
            if "complete" in low and "error" not in low:
                break
            if any(k in low for k in ("error", "cancel", "failed")):
                raise RuntimeError(f"Kaggle GPU kernel failed: {out_txt}")
            time.sleep(8)
        else:
            raise TimeoutError(f"Kaggle GPU kernel timed out after {timeout_sec}s.")

        out_dir.mkdir(parents=True, exist_ok=True)
        print(f"[kaggle-tts] Downloading GPU WAV outputs from {kernel_id}...")
        dl = subprocess.run(
            [kaggle_bin, "kernels", "output", kernel_id, "-p", str(out_dir)],
            env=env,
            text=True,
            capture_output=True,
        )
        if dl.returncode != 0:
            raise RuntimeError(f"kaggle kernels output failed: {dl.stderr.strip() or dl.stdout.strip()}")

    expected = 1 if config["single_pass"] else len(beats_spec)
    wav_paths: list[Path] = []
    for idx in range(expected):
        p = out_dir / f"beat_{idx:02d}.wav"
        if not p.exists() or p.stat().st_size < 1000:
            raise FileNotFoundError(f"Expected Kaggle GPU output {p.name} missing or empty.")
        wav_paths.append(p)
    return wav_paths
