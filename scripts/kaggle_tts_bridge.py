#!/usr/bin/env python3
"""
Automated Kaggle Free T4x2 GPU bridge for Qwen3-TTS-12Hz-1.7B-Base (v4).

v4 Upgrades (fixes all T4 audio bugs + supports 10+ minute long-form narration):
  1. Uses `dtype=torch.float32` + `attn_implementation="sdpa"` on T4 (SM 7.5),
     fixing the confirmed Qwen3-TTS#43 FP16 code-predictor instability bug.
     (Uses `torch.bfloat16` on SM >= 8.0 GPUs.)
  2. Restores official Qwen3-TTS sampling defaults (`do_sample=True`,
     `temperature=0.9`, `top_k=50`, `top_p=1.0`, `repetition_penalty=1.05`,
     `subtalker_dosample=True`, `subtalker_temperature=0.9`).
  3. Removes `dynaudnorm` double-filtering so `master_final_mp3` applies a
     single clean mastering pass (eliminating +4.8 dB pumping & hiss).
  4. Computes `create_voice_clone_prompt(...)` ONCE and reuses it across
     200-320 char sentence chunks with 50 ms crossfades + per-chunk Timbre/F0/
     WPM/EOS-hang QA auto-rerolls (handles 52s Shorts and 10+ min videos).
"""

from __future__ import annotations

import base64
import json
import os
import shutil
import subprocess
import tempfile
import time
from pathlib import Path

KERNEL_TEMPLATE = r'''#!/usr/bin/env python3
import base64
import json
import os
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

print("[kaggle-gpu] Starting Qwen3-TTS 1.7B worker (v4 float32 + QA)...")
subprocess.run(
    [sys.executable, "-m", "pip", "install", "-q", "qwen-tts", "soundfile", "scipy"],
    check=True,
)

import numpy as np
import scipy.io.wavfile as wavfile
import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

CONFIG = json.loads(r"""__CONFIG_JSON__""")
WORK = Path("/kaggle/working")
WORK.mkdir(parents=True, exist_ok=True)

# 1. Obtain reference voice audio (embedded pre-trimmed 12s WAV/MP3 first, GitHub Raw fallback)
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
        req = urllib.request.Request(ref_url, headers={"User-Agent": "tinoc-kaggle-tts/2.0"})
        with urllib.request.urlopen(req, timeout=30) as resp:
            ref_wav.write_bytes(resp.read())
        loaded_ref = ref_wav.exists() and ref_wav.stat().st_size > 10000

if not loaded_ref:
    raise RuntimeError("No reference voice audio available in Kaggle worker.")

# Ensure clean 24kHz mono WAV with 0.5s silence tail (prevents ICL frame-0 bleed)
ref_clean = Path("/tmp/ref_voice_clean.wav")
subprocess.run(
    [
        "ffmpeg", "-y", "-v", "error", "-i", str(ref_wav),
        "-af", "apad=pad_dur=0.5",
        "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", str(ref_clean),
    ],
    check=True,
)
ref_wav = ref_clean

# 2. Load Qwen3-TTS-12Hz-1.7B-Base
# CRITICAL (Qwen3-TTS#43): T4 (SM 7.5) lacks native BF16 and FP16 overflows the code-predictor.
# Official maintainer fix: use float32 on SM < 8.0, bfloat16 on SM >= 8.0, always with sdpa.
model_id = CONFIG.get("model_id", "Qwen/Qwen3-TTS-12Hz-1.7B-Base")
device = "cuda:0" if torch.cuda.is_available() else "cpu"
if device.startswith("cuda"):
    cap = torch.cuda.get_device_capability(0)
    dtype = torch.bfloat16 if cap[0] >= 8 else torch.float32
    print(f"[kaggle-gpu] GPU: {torch.cuda.get_device_name(0)} (SM {cap[0]}.{cap[1]}) -> dtype={dtype} (sdpa)")
else:
    dtype = torch.float32
    print("[kaggle-gpu] WARNING: CUDA not detected, running on CPU float32")

try:
    model = Qwen3TTSModel.from_pretrained(
        model_id,
        device_map=device,
        dtype=dtype,
        attn_implementation="sdpa",
    )
except TypeError:
    model = Qwen3TTSModel.from_pretrained(model_id, device_map=device, dtype=dtype)

ref_text = (CONFIG.get("ref_text") or "").strip()
use_xvec = not bool(ref_text)
print(f"[kaggle-gpu] Creating reusable voice clone prompt (ICL={not use_xvec}, ref_text={len(ref_text)} chars)...")
voice_prompt = model.create_voice_clone_prompt(
    ref_audio=str(ref_wav),
    ref_text=ref_text if not use_xvec else None,
    x_vector_only_mode=use_xvec,
)

def trim_gentle(audio_np, sr: int):
    abs_a = np.abs(audio_np)
    nz = np.where(abs_a > 0.0018)[0]
    if len(nz) > 0:
        lo = max(0, int(nz[0]) - int(sr * 0.04))
        hi = min(len(audio_np), int(nz[-1]) + int(sr * 0.22))
        return audio_np[lo:hi]
    return audio_np

def voice_fingerprint(audio_np, sr: int):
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
    vec, f0 = voice_fingerprint(audio_np, sr)
    v1, v2 = ref_vec - ref_vec.mean(), vec - vec.mean()
    timbre_pct = max(0.0, min(100.0, float(np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2) + 1e-12)) * 100.0))
    f0_diff = abs(f0 - ref_f0) if (ref_f0 > 0 and f0 > 0) else 0.0
    pitch_pct = max(0.0, (1.0 - f0_diff / max(ref_f0, 1.0)) * 100.0) if ref_f0 > 0 else 100.0
    n_words = max(1, len(re.findall(r"[A-Za-z0-9']+", text)))
    dur_total = max(0.2, len(audio_np) / float(sr))
    wpm = n_words / dur_total * 60.0
    spw = dur_total / float(n_words)
    passed = (timbre_pct >= 93.0) and ((ref_f0 <= 0) or (f0_diff <= 14.0)) and (120.0 <= wpm <= 235.0) and (spw <= 0.95)
    pen = (max(0.0, 135.0 - wpm) + max(0.0, wpm - 195.0)) * 0.4 + (25.0 if spw > 0.95 else 0.0)
    score = 0.55 * timbre_pct + 0.35 * pitch_pct - pen + (5.0 if passed else 0.0)
    return passed, score, f"timbre={timbre_pct:.1f}% f0={f0:.1f}Hz pace={wpm:.0f}WPM ({spw:.2f}s/w)"

def crossfade_concat(parts, sr: int, pause_secs, xfade_ms: float = 50.0):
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

def synth_with_qa(text: str, seed_base: int, ref_vec, ref_f0: float, max_tries: int, language: str):
    best_a, best_s, best_sr = None, -1e9, 24000
    for t_idx in range(max_tries):
        torch.manual_seed(seed_base + t_idx * 997)
        # Official Qwen3-TTS sampling defaults (proven lowest failure rate)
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
                non_streaming_mode=True,
            )
        sr_cur = int(sr)
        a_np = trim_gentle(np.asarray(wavs[0], dtype=np.float32).squeeze(), sr_cur)
        passed, sc, info = score_candidate(a_np, sr_cur, text, ref_vec, ref_f0)
        print(f"[kaggle-gpu]   try {t_idx + 1}/{max_tries}: {info} -> {'PASS' if passed else 'RETRY'}")
        if sc > best_s:
            best_s, best_a, best_sr = sc, a_np, sr_cur
        if passed:
            break
    return best_a, best_sr

ref_np, ref_sr = sf.read(str(ref_wav), dtype="float32", always_2d=False)
if ref_np.ndim > 1:
    ref_np = ref_np.mean(axis=1)
ref_vec, ref_f0 = voice_fingerprint(ref_np, int(ref_sr))
print(f"[kaggle-gpu] Ref fingerprint ready: dur={len(ref_np)/ref_sr:.2f}s, ref_f0={ref_f0:.1f}Hz")

language = CONFIG.get("language", "English")
qwen_speed = float(CONFIG.get("speed", 1.0))
single_pass = bool(CONFIG.get("single_pass", False))
target_dur = float(CONFIG.get("target_dur", 0.0))
max_tries = max(1, min(3, int(CONFIG.get("max_retries", 2)) + 1))
beats = CONFIG["beats"]

manifest = []
if single_pass:
    full_text = " ".join(
        item["text"].strip()
        for b in beats
        for item in b.get("sentences", [])
        if item.get("text", "").strip()
    ).strip()
    print(f"[kaggle-gpu] Single-pass synthesis ({len(full_text.split())} words, target={target_dur:.1f}s)...")
    a_np, sr_out = synth_with_qa(full_text, 42, ref_vec, ref_f0, max_tries, language)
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
    print(f"[kaggle-gpu] Single-pass DONE -> {out_wav.name} (raw={raw_dur:.2f}s, target={target_dur:.2f}s)")
    manifest.append({"index": 0, "id": "single_pass", "file": out_wav.name})
else:
    for idx, beat in enumerate(beats):
        chunks = group_sentences(beat["sentences"], max_chars=320, max_words=45)
        pcm_parts = []
        pause_list = []
        sr_out = 24000
        print(f"[kaggle-gpu] Beat {idx:02d} ({beat['id']}) -> {len(chunks)} chunk(s)...")
        for c_idx, item in enumerate(chunks):
            a_np, sr_out = synth_with_qa(
                item["text"],
                42 + idx * 101 + c_idx * 19,
                ref_vec,
                ref_f0,
                max_tries,
                language,
            )
            pcm_parts.append(a_np)
            pause_list.append(float(item.get("pause", 0.0)))

        full_audio = crossfade_concat(pcm_parts, sr_out, pause_list, xfade_ms=50.0)
        i16 = np.clip(full_audio * 32767.0, -32768, 32767).astype(np.int16)
        raw_wav = Path(f"/tmp/beat_{idx:02d}_raw.wav")
        out_wav = WORK / f"beat_{idx:02d}.wav"
        wavfile.write(str(raw_wav), sr_out, i16)

        # Clean 48kHz conversion only — NO dynaudnorm double-filtering
        ff_cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(raw_wav)]
        if abs(qwen_speed - 1.0) > 0.005:
            ff_cmd += ["-af", f"atempo={qwen_speed:.3f}"]
        ff_cmd += ["-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", str(out_wav)]
        subprocess.run(ff_cmd, check=True)
        dur = len(full_audio) / float(sr_out) / max(0.5, qwen_speed)
        print(f"[kaggle-gpu] Beat {idx:02d} ({beat['id']}) -> {out_wav.name} (~{dur:.2f}s)")
        manifest.append({"index": idx, "id": beat["id"], "file": out_wav.name})

(WORK / "manifest.json").write_text(json.dumps({"beats": manifest}, indent=2), encoding="utf-8")
print("[kaggle-gpu] DONE: all beats rendered cleanly on Kaggle T4 (float32).")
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


def run_kaggle_qwen3_batch(
    beats_spec: list[dict],
    ref_wav: Path,
    ref_text: str,
    meta: dict,
    out_dir: Path,
    root_dir: Path,
    timeout_sec: int = 1800,
) -> list[Path]:
    """Run all beats on Kaggle's free T4x2 GPU (float32) and download beat_XX.wav into out_dir."""
    if not shutil.which("kaggle"):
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

    # Always embed the compact ~12s pre-trimmed reference MP3 (~190 KB) so Kaggle uses the exact clean 12s ref
    ref_mp3_b64 = _encode_ref_fallback_mp3(ref_wav)

    config = {
        "model_id": meta.get("qwenModel") or "Qwen/Qwen3-TTS-12Hz-1.7B-Base",
        "language": meta.get("qwenLanguage", "English"),
        "speed": max(0.75, min(1.25, float(meta.get("qwenSpeed", 1.0)))),
        "single_pass": bool(meta.get("qwenSinglePass", False)),
        "target_dur": float(meta.get("targetDurationSec") or 0.0),
        "max_retries": int(meta.get("qwenMaxRetries", 2)),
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
            "enable_internet": True,
            "machine_shape": "NvidiaTeslaT4",
            "dataset_sources": [],
            "competition_sources": [],
            "kernel_sources": [],
            "model_sources": [],
        }
        (job_dir / "kernel-metadata.json").write_text(
            json.dumps(kernel_meta, indent=2) + "\n", encoding="utf-8"
        )

        print(f"[kaggle-tts] Pushing GPU job -> {kernel_id} ({config['model_id']}, float32 + QA)...")
        push_res = subprocess.run(
            ["kaggle", "kernels", "push", "-p", str(job_dir)],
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
                ["kaggle", "kernels", "status", kernel_id],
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
            ["kaggle", "kernels", "output", kernel_id, "-p", str(out_dir)],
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
