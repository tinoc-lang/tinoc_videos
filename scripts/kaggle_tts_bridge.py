#!/usr/bin/env python3
"""
Automated Kaggle Free T4x2 GPU bridge for Qwen3-TTS-12Hz-1.7B-Base.

Pushes a self-contained private Kaggle script kernel (`enable_gpu: true`,
`machine_shape: "NvidiaTeslaT4"`), polls until completion, and downloads
the synthesized beat WAV files back into the local pipeline.

Auth supported automatically:
  - KAGGLE_API_TOKEN (KGAT_...) + KAGGLE_USERNAME
  - KAGGLE_KEY (auto-promoted to KAGGLE_API_TOKEN if it starts with "KGAT_") + KAGGLE_USERNAME
  - Legacy KAGGLE_USERNAME + KAGGLE_KEY (hex)
"""

from __future__ import annotations

import base64
import json
import os
import re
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

print("[kaggle-gpu] Starting Qwen3-TTS 1.7B worker...")
subprocess.run(
    [sys.executable, "-m", "pip", "install", "-q", "qwen-tts", "soundfile", "scipy"],
    check=True,
)

import numpy as np
import scipy.io.wavfile as wavfile
import torch
from qwen_tts import Qwen3TTSModel

CONFIG = json.loads(r"""__CONFIG_JSON__""")
WORK = Path("/kaggle/working")
WORK.mkdir(parents=True, exist_ok=True)

# 1. Obtain reference voice audio (GitHub Raw first, embedded base64 fallback)
ref_wav = Path("/tmp/ref_voice.wav")
ref_url = CONFIG.get("ref_url") or ""
loaded_ref = False
if ref_url:
    try:
        print(f"[kaggle-gpu] Downloading reference voice from {ref_url}...")
        req = urllib.request.Request(ref_url, headers={"User-Agent": "tinoc-kaggle-tts/1.0"})
        with urllib.request.urlopen(req, timeout=30) as resp:
            ref_wav.write_bytes(resp.read())
        loaded_ref = ref_wav.exists() and ref_wav.stat().st_size > 10000
    except Exception as exc:
        print(f"[kaggle-gpu] URL download failed ({exc}); using embedded audio.")

if not loaded_ref:
    b64 = CONFIG.get("ref_mp3_b64") or ""
    if not b64:
        raise RuntimeError("No reference voice audio available in Kaggle worker.")
    tmp_mp3 = Path("/tmp/ref_voice.mp3")
    tmp_mp3.write_bytes(base64.b64decode(b64))
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(tmp_mp3), "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", str(ref_wav)],
        check=True,
    )

# 2. Load Qwen3-TTS-12Hz-1.7B-Base on NVIDIA T4 (float16 is native & fast on Turing T4)
model_id = CONFIG.get("model_id", "Qwen/Qwen3-TTS-12Hz-1.7B-Base")
device = "cuda:0" if torch.cuda.is_available() else "cpu"
if device.startswith("cuda"):
    cap = torch.cuda.get_device_capability(0)
    dtype = torch.bfloat16 if cap[0] >= 8 else torch.float16
    print(f"[kaggle-gpu] GPU: {torch.cuda.get_device_name(0)} (SM {cap[0]}.{cap[1]}) -> dtype={dtype}")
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
print(f"[kaggle-gpu] Creating voice clone prompt (ICL={not use_xvec}, ref_text={len(ref_text)} chars)...")
voice_prompt = model.create_voice_clone_prompt(
    ref_audio=str(ref_wav),
    ref_text=ref_text if not use_xvec else None,
    x_vector_only_mode=use_xvec,
)

def trim_gentle(audio_np, sr: int):
    abs_a = np.abs(audio_np)
    nz = np.where(abs_a > 0.0018)[0]
    if len(nz) > 0:
        lo = max(0, int(nz[0]) - int(sr * 0.05))
        hi = min(len(audio_np), int(nz[-1]) + int(sr * 0.28))
        return audio_np[lo:hi]
    return audio_np

language = CONFIG.get("language", "English")
qwen_speed = float(CONFIG.get("speed", 1.0))
single_pass = bool(CONFIG.get("single_pass", False))
target_dur = float(CONFIG.get("target_dur", 0.0))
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
    torch.manual_seed(42)
    gen_kwargs = dict(
        text=full_text,
        language=language,
        voice_clone_prompt=voice_prompt,
        non_streaming_mode=True,
        max_new_tokens=2048,
        temperature=0.72,
        top_p=0.90,
        repetition_penalty=1.08,
    )
    try:
        wavs, sr = model.generate_voice_clone(**gen_kwargs)
    except TypeError:
        wavs, sr = model.generate_voice_clone(
            text=full_text,
            language=language,
            voice_clone_prompt=voice_prompt,
            non_streaming_mode=True,
        )
    sr_out = int(sr)
    a_np = np.asarray(wavs[0], dtype=np.float32).squeeze()
    a_np = trim_gentle(a_np, sr_out)
    i16 = np.clip(a_np * 32767.0, -32768, 32767).astype(np.int16)
    raw_wav = Path("/tmp/single_pass_raw.wav")
    out_wav = WORK / "beat_00.wav"
    wavfile.write(str(raw_wav), sr_out, i16)

    raw_dur = len(a_np) / float(sr_out)
    filters = []
    if target_dur > 5.0:
        desired_speech = max(4.0, target_dur - 0.6)
        eff_tempo = max(0.88, min(1.18, raw_dur / desired_speech))
        if abs(eff_tempo - 1.0) > 0.005:
            filters.append(f"atempo={eff_tempo:.4f}")
        filters.append(f"apad=whole_dur={target_dur:.4f}")
        filters.append(f"atrim=0:{target_dur:.4f}")
    elif abs(qwen_speed - 1.0) > 0.005:
        filters.append(f"atempo={qwen_speed:.4f}")
    # Gentle dynamics leveling so loudness stays steady like reference voice
    filters.append("dynaudnorm=f=150:g=11:p=0.9:m=6")
    ff_cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(raw_wav), "-af", ",".join(filters), "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", str(out_wav)]
    subprocess.run(ff_cmd, check=True)
    print(f"[kaggle-gpu] Single-pass DONE -> {out_wav.name} (raw={raw_dur:.2f}s, target={target_dur:.2f}s)")
    manifest.append({"index": 0, "id": "single_pass", "file": out_wav.name})
else:
  for idx, beat in enumerate(beats):
      sent_chunks = beat["sentences"]
      pcm_parts = []
      sr_out = 24000
      for s_idx, item in enumerate(sent_chunks):
          s_in = item["text"]
          pause_sec = float(item["pause"])
          torch.manual_seed(42 + idx * 101 + s_idx * 19)
          wavs, sr = model.generate_voice_clone(
              text=s_in,
              language=language,
              voice_clone_prompt=voice_prompt,
              non_streaming_mode=True,
          )
          sr_out = int(sr)
          a_np = np.asarray(wavs[0], dtype=np.float32).squeeze()
          a_np = trim_gentle(a_np, sr_out)
          pcm_parts.append(a_np)
          if pause_sec > 0.0:
              pcm_parts.append(np.zeros(int(round(pause_sec * sr_out)), dtype=np.float32))

      full_audio = np.concatenate(pcm_parts) if pcm_parts else np.zeros(int(sr_out * 0.2), dtype=np.float32)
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
print("[kaggle-gpu] DONE: all beats rendered on GPU.")
'''


def _prepare_kaggle_env() -> tuple[dict[str, str], str]:
    env = os.environ.copy()
    username = (env.get("KAGGLE_USERNAME") or "").strip()
    key = (env.get("KAGGLE_KEY") or "").strip()
    api_token = (env.get("KAGGLE_API_TOKEN") or "").strip()

    # Auto-promote KGAT_... tokens placed in KAGGLE_KEY into KAGGLE_API_TOKEN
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
    timeout_sec: int = 900,
) -> list[Path]:
    """Run all beats on Kaggle's free T4x2 GPU and download beat_XX.wav into out_dir."""
    if not shutil.which("kaggle"):
        raise RuntimeError("`kaggle` CLI is not installed.")

    env, username = _prepare_kaggle_env()
    slug = "tinoc-qwen3-tts-worker"
    kernel_id = f"{username}/{slug}"

    # Build GitHub Raw URL if running inside GitHub Actions (keeps script ~6 KB)
    ref_url = ""
    gh_repo = env.get("GITHUB_REPOSITORY", "").strip()
    gh_sha = env.get("GITHUB_SHA", "").strip() or "main"
    try:
        rel_ref = ref_wav.resolve().relative_to(root_dir.resolve()).as_posix()
        if gh_repo:
            ref_url = f"https://raw.githubusercontent.com/{gh_repo}/{gh_sha}/{rel_ref}"
    except Exception:
        pass

    # Only embed fallback MP3 if no GitHub URL is available
    ref_mp3_b64 = "" if ref_url else _encode_ref_fallback_mp3(ref_wav)

    config = {
        "model_id": meta.get("qwenModel") or "Qwen/Qwen3-TTS-12Hz-1.7B-Base",
        "language": meta.get("qwenLanguage", "English"),
        "speed": max(0.75, min(1.25, float(meta.get("qwenSpeed", 1.0)))),
        "single_pass": bool(meta.get("qwenSinglePass", False)),
        "target_dur": float(meta.get("targetDurationSec") or 0.0),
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

        print(f"[kaggle-tts] Pushing GPU job -> {kernel_id} ({config['model_id']})...")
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

        # Wait briefly so status reflects the newly pushed version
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

    wav_paths: list[Path] = []
    for idx in range(len(beats_spec)):
        p = out_dir / f"beat_{idx:02d}.wav"
        if not p.exists() or p.stat().st_size < 1000:
            raise FileNotFoundError(f"Expected Kaggle GPU output {p.name} missing or empty.")
        wav_paths.append(p)
    return wav_paths
