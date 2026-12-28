#!/usr/bin/env python3
"""
Multi-engine YouTube voiceover + zero-drift word-level sync pipeline.

Supported engines (set "engine" in meta.json or pass --engine):
  0. "pocket" (TOP PICK — Kyutai Pocket TTS CPU voice cloning, <1% WER, zero GPU)
     - Clones your voice from voices/my_voice.(safetensors|wav|mp3|m4a|flac)
     - Auto-cleans reference audio & caches .safetensors in .cache/
     - Word-level timestamps via faster-whisper + studio -14 LUFS mastering
  1. "kokoro" (CPU-ready preset voices)
     - Kokoro-82M (Apache 2.0, CPU-ready on GitHub Actions, ~4.7 MOS)
     - Inline IPA phoneme overrides + C/C++ spoken pronunciation map
     - Word-level timestamps via faster-whisper (with proportional fallback)
  2. "audio" (Real human voice OR cloned .wav from Qwen3-TTS / F5-TTS)
     - Uses --audio <path> or auto-detects episodes/<slug>/voice.(wav|m4a|mp3)
     - Denoise + studio vocal EQ + -14 LUFS mastering + faster-whisper word alignment
  3. "edge" (Legacy fallback for existing episodes)
     - Preserves original edge-tts WordBoundary zero-drift pipeline

Studio mastering chain (applied to kokoro & audio):
  - High-pass 75 Hz, subtle 200 Hz warmth, 3.5 kHz vocal clarity, gentle compression,
    YouTube -14 LUFS loudness normalization, and optional -34 dB ambient music bed.
"""

from __future__ import annotations

import argparse
import difflib
import asyncio
import hashlib
import inspect
import os
import json
import re
import shutil
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE_FILE = ROOT / ".cache" / "tts_hashes.json"
PUBLIC_AUDIO_DIR = ROOT / "public" / "audio"
OUTPUT_DIR = ROOT / "output"
SAMPLE_RATE = 48000

# Studio vocal mastering filter (makes Kokoro & phone recordings sound like an SM7B)
STUDIO_VOCAL_AF = (
    "highpass=f=65,"
    "equalizer=f=180:t=q:w=1:g=1.5,"
    "loudnorm=I=-14:TP=-1.5:LRA=11"
)
CLONE_VOCAL_AF = (
    "highpass=f=85,"
    "agate=threshold=-40dB:ratio=6:attack=5:release=120:range=-24dB,"
    "equalizer=f=180:t=q:w=1:g=0.5,"
    "acompressor=threshold=-20dB:ratio=2.2:attack=15:release=180:makeup=1.5,"
    "loudnorm=I=-14:TP=-1.5:LRA=6"
)
HUMAN_DENOISE_PREFIX = "afftdn=nf=-25,"
# Clean un-compressed voice prep when scripts/render.mjs performs the single final 2-pass -14 LUFS master
RAW_VOICE_AF = "highpass=f=70:poles=2,alimiter=limit=0.95:attack=5:release=50"

# Word-boundary phonetic respellings so Kokoro / edge-tts pronounce C/C++ & Tinoc cleanly
# while captions and .srt subtitles restore the exact original spelling.
SPOKEN_REPLACEMENTS = [
    # C / C++ / Systems terms
    (r"\bC\+\+26\b", "C plus plus twenty-six"),
    (r"\bC\+\+23\b", "C plus plus twenty-three"),
    (r"\bC\+\+20\b", "C plus plus twenty"),
    (r"\bC\+\+'s(?=\W|$)", "C plus plus's"),
    (r"\bC\+\+(?=\W|$)", "C plus plus"),
    (r"\bstd::regex\b", "standard regex"),
    (r"\bstd::vector\b", "standard vector"),
    (r"\bstd::string_view\b", "standard string view"),
    (r"\bstd::string\b", "standard string"),
    (r"\bstd::unordered_map\b", "standard unordered map"),
    (r"\bstd::bad_alloc\b", "standard bad alloc"),
    (r"\bnullptr\b", "null pointer"),
    (r"\bchar\*", "char pointer"),
    (r"\bvoid\*", "void pointer"),
    (r"\bRAII\b", "resource acquisition is initialization"),
    (r"\bABI\b", "A B I"),
    (r"\bFFI\b", "F F I"),
    (r"\bRTTI\b", "runtime type information"),
    (r"\bSTL\b", "S T L"),
    (r"\bUB\b", "U B"),
    (r"\bLLVM\b", "L L V M"),
    (r"\bMSVC\b", "M S V C"),
    (r"\bGCC\b", "G C C"),
    (r"\b-O2\b", "dash O two"),
    (r"\b-O3\b", "dash O three"),
    (r"\b_Z3addii\b", "underscore Z three, add, eye, eye"),
    (r"\bpreprocessor\b", "pre-processor"),
    (r"\bpreprocessed\b", "pre-processed"),
    (r"\bextern \"C\"", "ex-tern C"),
    (r"\bextern C\b", "ex-tern C"),
    (r"\bZig\b", "Zigg"),
    (r"\bnon-explicit\b", "non explicit"),
    (r"\bzero-cost\b", "zero cost"),
    (r"\bbrand-new\b", "brand new"),
    (r"\btwo-thousand-page\b", "two thousand page"),
    (r"\btwelve-character\b", "twelve character"),
    (r"\boperator=\b", "operator equals"),
    (r"#include\b", "hash include"),
    (r"\bmalloc\b", "mal-lock"),
    (r"\bsizeof\b", "size of"),
    (r"\bstrlen\b", "string length"),
    (r"\balignas\b", "align as"),
    (r"\bMOV\b", "move"),
    (r"(?<!\w)\.cpp\b", "dot C P P"),
    (r"(?<!\w)\.o\b", "dot O"),
    (r"\bSQLite\b", "S Q Lite"),
    (r"\ba equals b\b", "A equals B"),
    (r"\bfrom b into a\b", "from B into A"),
    (r"\breal-time\b", "real time"),
    (r"\bcodebase\b", "code base"),
    # Math & Computer Science terms
    (r"\b0x5f3759df\b", "zero x five f three seven five nine d f"),
    (r"\bQuake III\b", "Quake Three"),
    (r"\bIEEE 754\b", "I triple E seven fifty four"),
    (r"1/√x", "one over square root of x"),
    (r"\b99\.8%", "ninety nine point eight percent"),
    (r"\b96\.6%", "ninety six point six percent"),
    (r"\b3D\b", "three D"),
    (r"\b1999\b", "nineteen ninety nine"),
    (r"\bSIMD\b", "sim-dee"),
    (r"\bAPI\b", "A P I"),
    (r"\bCPU\b", "C P U"),
    (r"\bGPU\b", "G P U"),
    (r"\bVRAM\b", "V ram"),
    (r"\bLaTeX\b", "lah-tek"),
    (r"\bO\(1\)", "big O of one"),
    (r"\bO\(n\)", "big O of n"),
    (r"\bO\(log n\)", "big O of log n"),
    (r"\bO\(n log n\)", "big O of n log n"),
    (r"\bTermux\b", "Ter-mucks"),
    (r"\bMAX PLAYERS\b", "max players"),
    (r"\bletter A\b", "letter Ay"),
]

# Scoped Tinoc-only spoken replacements (enabled only when meta.json vocab == "tinoc" or legacy ep*/long01 slug)
TINOC_SPOKEN_REPLACEMENTS = [
    (r"\bTinoc's\b", "Tinawk's"),
    (r"\btinoc's\b", "tinawk's"),
    (r"\bTinoc\b", "Tinawk"),
    (r"\btinoc\b", "tinawk"),
    (r"\bmut\b", "mute"),
    (r"\bat bit cast\b", "at-bit-cast"),
    (r"\bat size of\b", "at-size-of"),
    (r"\bat align of\b", "at-align-of"),
    (r"\bat cast\b", "at-cast"),
]

CAPTION_RESTORE = {
    "ter-mucks": "Termux",
    "mal-lock": "malloc",
    "zigg": "Zig",
    "ex-tern": "extern",
    "pre-processor": "preprocessor",
    "pre-processed": "preprocessed",
    "sim-dee": "SIMD",
    "lah-tek": "LaTeX",
    "ay": "A",
    "l-s-p": "LSP",
    "c-l-i": "CLI",
    "lib-t-c-c": "libtcc",
    "j-i-t": "JIT",
    "i-o": "IO",
    "c-c": "--cc",
}

TINOC_CAPTION_RESTORE = {
    "tinawk": "Tinoc",
    "tinawk's": "Tinoc's",
    "mute": "mut",
    "s-t-r": "str",
    "at-bit-cast": "@bit_cast",
    "at-size-of": "@size_of",
    "at-align-of": "@align_of",
    "at-cast": "@cast",
    "dot-t-n-c": ".tnc",
}

_ACTIVE_VOCAB = "core"


def set_active_vocab(vocab: str) -> None:
    global _ACTIVE_VOCAB
    _ACTIVE_VOCAB = (vocab or "core").strip().lower()


def resolve_episode_vocab(slug: str, meta: dict) -> str:
    explicit = str(meta.get("vocab", "")).strip().lower()
    if explicit:
        return explicit
    s = slug.lower()
    if s.startswith(("ep0", "ep1", "ep2", "long01")) or "tinoc" in s:
        return "tinoc"
    return "core"


def sha256_files(paths: list[Path]) -> str:
    h = hashlib.sha256()
    for p in sorted(paths):
        if p.exists() and p.is_file():
            h.update(p.name.encode("utf-8"))
            h.update(p.read_bytes())
    return h.hexdigest()


def load_cache() -> dict[str, str]:
    if CACHE_FILE.exists():
        try:
            return json.loads(CACHE_FILE.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def save_cache(data: dict[str, str]) -> None:
    CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)
    CACHE_FILE.write_text(json.dumps(data, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def wav_duration(wav_path: Path) -> float:
    with wave.open(str(wav_path), "rb") as wf:
        return wf.getnframes() / float(wf.getframerate())


def audio_duration(audio_path: Path) -> float:
    if audio_path.suffix.lower() == ".wav":
        return wav_duration(audio_path)
    out = subprocess.check_output(
        [
            "ffprobe", "-v", "error",
            "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1",
            str(audio_path),
        ],
        text=True,
    ).strip()
    return float(out)


def fmt_srt_time(sec: float) -> str:
    ms_total = max(0, int(round(sec * 1000)))
    hrs = ms_total // 3_600_000
    ms_total %= 3_600_000
    mins = ms_total // 60_000
    ms_total %= 60_000
    secs = ms_total // 1000
    ms = ms_total % 1000
    return f"{hrs:02d}:{mins:02d}:{secs:02d},{ms:03d}"


def apply_spoken_fixes(text: str) -> str:
    rules = SPOKEN_REPLACEMENTS + (TINOC_SPOKEN_REPLACEMENTS if _ACTIVE_VOCAB == "tinoc" else [])
    for pattern, dst in rules:
        text = re.sub(pattern, dst, text)
    return text


def restore_caption_word(word: str) -> str:
    restore_map = CAPTION_RESTORE if _ACTIVE_VOCAB != "tinoc" else {**CAPTION_RESTORE, **TINOC_CAPTION_RESTORE}
    m = re.match(r"^([^A-Za-z0-9]*)([A-Za-z0-9'-]+)([^A-Za-z0-9]*)$", word)
    if not m:
        return restore_map.get(word.lower(), word)
    lead, core, trail = m.groups()
    restored = restore_map.get(core.lower())
    return f"{lead}{restored}{trail}" if restored is not None else word


def estimate_word_timings(text: str, dur: float) -> list[dict]:
    """Proportional character-weighted fallback when faster-whisper is not installed."""
    tokens = [t for t in text.strip().split() if t]
    if not tokens or dur <= 0:
        return []
    weights = [max(2, len(re.sub(r"[^A-Za-z0-9]", "", t))) for t in tokens]
    total_w = float(sum(weights))
    cursor = 0.0
    words: list[dict] = []
    for tok, w in zip(tokens, weights):
        span = dur * (w / total_w)
        words.append(
            {
                "word": restore_caption_word(tok),
                "start": round(cursor, 4),
                "end": round(cursor + span, 4),
            }
        )
        cursor += span
    return words


_WHISPER_MODEL = None


def get_whisper_model():
    global _WHISPER_MODEL
    if _WHISPER_MODEL is None:
        from faster_whisper import WhisperModel

        _WHISPER_MODEL = WhisperModel("base.en", device="cpu", compute_type="int8")
    return _WHISPER_MODEL


def _reconcile_words_with_script(whisper_words: list[dict], script_text: str) -> list[dict]:
    """Map Whisper's exact word timestamps back onto canonical script_text tokens.

    Eliminates ASR typos ('base to' -> 'base-two', 'half,' -> 'halves',
    '99 .8 %' -> '99.8%', missing periods) while keeping exact audio timing.
    """
    script_tokens = [t for t in script_text.strip().split() if t]
    if not script_tokens or not whisper_words:
        return whisper_words

    def _norm(s: str) -> str:
        return re.sub(r"[^a-z0-9]+", "", s.lower())

    w_norms = [_norm(w["word"]) for w in whisper_words]
    s_norms = [_norm(t) for t in script_tokens]
    sm = difflib.SequenceMatcher(None, w_norms, s_norms, autojunk=False)

    out: list[dict] = []
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for wi, sj in zip(range(i1, i2), range(j1, j2)):
                out.append({
                    "word": script_tokens[sj],
                    "start": whisper_words[wi]["start"],
                    "end": whisper_words[wi]["end"],
                })
        elif tag == "replace" and (j2 > j1):
            t0 = whisper_words[i1]["start"] if i1 < len(whisper_words) else (out[-1]["end"] if out else 0.0)
            t1 = whisper_words[i2 - 1]["end"] if i2 > i1 else t0 + 0.25
            span = max(0.08, t1 - t0)
            n = j2 - j1
            for k, sj in enumerate(range(j1, j2)):
                out.append({
                    "word": script_tokens[sj],
                    "start": round(t0 + span * (k / n), 4),
                    "end": round(t0 + span * ((k + 1) / n), 4),
                })
        elif tag == "insert" and (j2 > j1):
            t0 = out[-1]["end"] if out else (whisper_words[i1]["start"] if i1 < len(whisper_words) else 0.0)
            t1 = whisper_words[i1]["start"] if i1 < len(whisper_words) else t0 + 0.25 * (j2 - j1)
            span = max(0.08 * (j2 - j1), t1 - t0)
            n = j2 - j1
            for k, sj in enumerate(range(j1, j2)):
                out.append({
                    "word": script_tokens[sj],
                    "start": round(t0 + span * (k / n), 4),
                    "end": round(t0 + span * ((k + 1) / n), 4),
                })
        # tag == "delete": drop spurious ASR tokens like split '%' or filler noise
    return out if out else whisper_words


def align_words_whisper(wav_path: Path, fallback_text: str) -> list[dict]:
    """Extract exact word-level timestamps from a WAV file using faster-whisper on CPU."""
    dur = wav_duration(wav_path)
    try:
        model = get_whisper_model()
        segments, _ = model.transcribe(
            str(wav_path),
            language="en",
            word_timestamps=True,
            vad_filter=False,
        )
        words: list[dict] = []
        for seg in segments:
            for w in getattr(seg, "words", None) or []:
                txt = (w.word or "").strip()
                if not txt:
                    continue
                words.append(
                    {
                        "word": restore_caption_word(txt),
                        "start": round(max(0.0, float(w.start)), 4),
                        "end": round(min(dur, float(w.end)), 4),
                    }
                )
        if words:
            return _reconcile_words_with_script(words, fallback_text)
    except Exception as exc:
        print(f"[tts] Whisper alignment unavailable ({exc}); using proportional word timing.")
    return estimate_word_timings(fallback_text, dur)


# =============================================================================
# Engine 0: Kyutai Pocket TTS (CPU-only voice cloning, <1% WER, zero GPU needed)
# =============================================================================
_POCKET_MODEL = None
_POCKET_VOICE_CACHE: dict[str, object] = {}


def resolve_voice_prompt(ep_dir: Path, meta: dict) -> Path | None:
    """Find user's voice clone reference (.safetensors or audio) in priority order."""
    if meta.get("voicePrompt"):
        vp = Path(meta["voicePrompt"])
        cand = vp if vp.is_absolute() else (ROOT / vp)
        if cand.exists():
            return cand
        cand_ep = ep_dir / vp
        if cand_ep.exists():
            return cand_ep
    voices_dir = ROOT / "voices"
    for name in ("my_voice.safetensors", "my_voice.wav", "my_voice.mp3", "my_voice.m4a", "my_voice.flac"):
        cand = voices_dir / name
        if cand.exists():
            return cand
    return None


def _clean_reference_wav(src_audio: Path, out_wav: Path, denoise: bool = False) -> Path:
    """Prepare a clean 24kHz mono PCM16 reference WAV without smearing vocal harmonics."""
    # Avoid afftdn on clean recordings (smears upper formants & lowers speaker similarity).
    # Only enable denoise when meta.json explicitly sets "pocketDenoise": true for noisy mics.
    filters = [
        "silenceremove=start_periods=1:start_silence=0.1:start_threshold=-45dB",
        "areverse",
        "silenceremove=start_periods=1:start_silence=0.1:start_threshold=-45dB",
        "areverse",
        "highpass=f=60",
    ]
    if denoise:
        filters.append("afftdn=nf=-25")
    filters.extend([
        "loudnorm=I=-16:TP=-1.5:LRA=11",
        "apad=pad_dur=0.25",
    ])
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-i", str(src_audio),
            "-af", ",".join(filters),
            "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le",
            str(out_wav),
        ],
        check=True,
    )
    return out_wav


def _log_mel_profile(wav_path: Path) -> tuple[object, float]:
    """Compute mean log-mel spectral profile & RMS dB for objective timbre comparison."""
    import numpy as np
    from scipy.io import wavfile
    from scipy.signal import stft

    sr, data = wavfile.read(str(wav_path))
    x = data.astype(np.float32)
    if x.ndim > 1:
        x = x.mean(axis=1)
    if np.max(np.abs(x)) > 1.0:
        x = x / 32768.0
    # Keep active speech frames above -40 dB
    frame_len = max(1, int(sr * 0.025))
    hop = max(1, int(sr * 0.010))
    _, _, Zxx = stft(x, fs=sr, nperseg=min(1024, max(256, frame_len * 2)), noverlap=min(512, frame_len))
    mag = np.abs(Zxx) ** 2
    frame_e = mag.mean(axis=0)
    thresh = np.percentile(frame_e, 35)
    active = mag[:, frame_e >= thresh]
    if active.shape[1] == 0:
        active = mag
    # 40 log-spaced frequency bands from 80 Hz to 7600 Hz
    freqs = np.linspace(0, sr / 2.0, active.shape[0])
    edges = np.geomspace(80.0, min(7600.0, sr / 2.0 - 1.0), 42)
    bands = []
    for lo, hi in zip(edges[:-1], edges[1:]):
        mask = (freqs >= lo) & (freqs < hi)
        if np.any(mask):
            bands.append(np.log1p(active[mask, :].mean()))
    vec = np.asarray(bands, dtype=np.float64)
    rms = float(np.sqrt(np.mean(x ** 2) + 1e-12))
    rms_db = 20.0 * float(np.log10(rms + 1e-12))
    return vec, rms_db


def _acoustic_voice_profile(wav_path: Path) -> tuple:
    """Extract 24-band log-spectral envelope, median F0 (Hz), spectral centroid (Hz), and active RMS (dBFS)."""
    import numpy as np
    from scipy.io import wavfile

    sr, data = wavfile.read(str(wav_path))
    x = data.astype(np.float32) / 32768.0
    if x.ndim > 1:
        x = x.mean(axis=1)
    win, hop = 1024, 256
    if len(x) < win:
        return np.zeros(24, dtype=np.float64), 0.0, 0.0, -60.0
    frames = np.lib.stride_tricks.sliding_window_view(x, win)[::hop]
    rms = np.sqrt(np.mean(frames**2, axis=1) + 1e-12)
    db = 20.0 * np.log10(rms)
    active = db > -35.0
    af = frames[active] if np.any(active) else frames
    active_db = float(np.mean(db[active])) if np.any(active) else float(np.mean(db))

    spec = np.abs(np.fft.rfft(af * np.hanning(win), axis=1))
    freqs = np.fft.rfftfreq(win, 1.0 / sr)
    mean_power = np.mean(spec**2, axis=0)

    edges = np.geomspace(85, 7500, 25)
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
        pk = int(np.argmax(seg))
        if seg[pk] / ac[0] > 0.45:
            f0s.append(sr / (lo_lag + pk))
    f0_med = float(np.median(f0s)) if f0s else 0.0
    centroid = float(np.sum(mean_power * freqs) / (np.sum(mean_power) + 1e-12))
    return vec_arr, f0_med, centroid, active_db


def run_voice_similarity_qa(ref_audio: Path, target_media: Path, slug: str, label: str = "Voiceover MP3") -> None:
    """Objective acoustic comparison between user's real reference voice and generated audio/video."""
    try:
        import numpy as np

        with tempfile.TemporaryDirectory() as tmpd:
            ref_w = Path(tmpd) / "ref.wav"
            gen_w = Path(tmpd) / "gen.wav"
            for src, dst in ((ref_audio, ref_w), (target_media, gen_w)):
                subprocess.run(
                    ["ffmpeg", "-y", "-v", "error", "-i", str(src), "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", str(dst)],
                    check=True,
                )
            vo, f0_o, c_o, db_o = _acoustic_voice_profile(ref_w)
            vg, f0_g, c_g, db_g = _acoustic_voice_profile(gen_w)

            vo_c, vg_c = vo - vo.mean(), vg - vg.mean()
            timbre_cos = float(np.dot(vo_c, vg_c) / (np.linalg.norm(vo_c) * np.linalg.norm(vg_c) + 1e-12))
            timbre_pct = max(0.0, min(100.0, timbre_cos * 100.0))
            pitch_pct = max(0.0, (1.0 - abs(f0_g - f0_o) / max(f0_o, 1.0)) * 100.0) if f0_o > 0 and f0_g > 0 else 0.0
            bright_pct = max(0.0, (1.0 - abs(c_g - c_o) / max(c_o, 1.0)) * 100.0) if c_o > 0 else 0.0
            overall_pct = 0.55 * timbre_pct + 0.30 * pitch_pct + 0.15 * bright_pct

            msg = (
                f"[tts] Voice Match QA ({slug} | {label} vs {ref_audio.name}): "
                f"Overall={overall_pct:.1f}% | Timbre={timbre_pct:.1f}% | "
                f"Pitch={pitch_pct:.1f}% ({f0_g:.1f}Hz vs {f0_o:.1f}Hz) | "
                f"Tone={bright_pct:.1f}% ({c_g:.0f}Hz vs {c_o:.0f}Hz) | "
                f"RMS={db_o:.1f} -> {db_g:.1f} dBFS"
            )
            print(msg)
            summary_file = os.environ.get("GITHUB_STEP_SUMMARY")
            if summary_file:
                with open(summary_file, "a", encoding="utf-8") as sf:
                    sf.write(f"\n### Voice Match QA — `{slug}` ({label} vs `{ref_audio.name}`)\n")
                    sf.write("| Metric | Original Voice | Rendered Output | Match |\n")
                    sf.write("| --- | --- | --- | --- |\n")
                    sf.write(f"| **Overall Voice Match** | — | — | **`{overall_pct:.1f}%`** |\n")
                    sf.write(f"| **Timbre (24-band envelope)** | Reference | Matched | `{timbre_pct:.1f}%` |\n")
                    sf.write(f"| **Median Pitch (F0)** | `{f0_o:.1f} Hz` | `{f0_g:.1f} Hz` | `{pitch_pct:.1f}%` |\n")
                    sf.write(f"| **Spectral Brightness** | `{c_o:.0f} Hz` | `{c_g:.0f} Hz` | `{bright_pct:.1f}%` |\n")
                    sf.write(f"| **Active Loudness (RMS)** | `{db_o:.1f} dBFS` | `{db_g:.1f} dBFS` | Mastered `-14 LUFS` |\n")
    except Exception as exc:
        print(f"[tts] Voice QA skipped ({exc})")


def get_pocket_model_and_state(ep_dir: Path, meta: dict):
    global _POCKET_MODEL
    from pocket_tts import TTSModel, export_model_state

    temp = float(meta.get("pocketTemp", 0.50))
    decode_steps = int(meta.get("pocketDecodeSteps", 5))
    eos_threshold = float(meta.get("pocketEosThreshold", -5.5))
    noise_clamp = meta.get("pocketNoiseClamp", 2.0)
    denoise_ref = bool(meta.get("pocketDenoise", False))

    if _POCKET_MODEL is None:
        try:
            sig = inspect.signature(TTSModel.load_model)
            kwargs = {}
            lang = meta.get("pocketLanguage")
            if lang and "language" in sig.parameters:
                kwargs["language"] = lang
            if "temp" in sig.parameters:
                kwargs["temp"] = temp
            if "lsd_decode_steps" in sig.parameters:
                kwargs["lsd_decode_steps"] = decode_steps
            if "eos_threshold" in sig.parameters:
                kwargs["eos_threshold"] = eos_threshold
            if noise_clamp is not None and "noise_clamp" in sig.parameters:
                kwargs["noise_clamp"] = float(noise_clamp)
            print(f"[tts] Loading Pocket TTS (studio tuned: {kwargs})...")
            _POCKET_MODEL = TTSModel.load_model(**kwargs)
        except Exception as exc:
            msg = str(exc)
            if any(k in msg.lower() for k in ("401", "403", "gated", "token", "unauthorized", "access")):
                raise RuntimeError(
                    "Pocket TTS download blocked by Hugging Face auth. "
                    "1) Accept terms at https://huggingface.co/kyutai/pocket-tts  "
                    "2) Add your classic Read token as GitHub repo secret HF_TOKEN."
                ) from exc
            raise

    prompt_path = resolve_voice_prompt(ep_dir, meta)
    fallback_preset = meta.get("pocketVoice") or meta.get("voice") or "marius"
    if fallback_preset.startswith("en-") or fallback_preset.startswith(("am_", "af_", "bm_", "bf_")):
        fallback_preset = "marius"

    cache_key = str(prompt_path.resolve()) if prompt_path else f"preset:{fallback_preset}"
    if cache_key in _POCKET_VOICE_CACHE:
        return _POCKET_MODEL, _POCKET_VOICE_CACHE[cache_key], cache_key

    if prompt_path is not None:
        if prompt_path.suffix.lower() == ".safetensors":
            print(f"[tts] Pocket TTS loading pre-exported voice state: {prompt_path.relative_to(ROOT)}")
            state = _POCKET_MODEL.get_state_for_audio_prompt(str(prompt_path))
        else:
            prep_tag = "denoise" if denoise_ref else "clean"
            voice_hash = sha256_files([prompt_path])[:12]
            cached_st = ROOT / ".cache" / f"{prompt_path.stem}_{prep_tag}_{voice_hash}.safetensors"
            if cached_st.exists():
                print(f"[tts] Pocket TTS loading cached voice clone: {cached_st.relative_to(ROOT)}")
                state = _POCKET_MODEL.get_state_for_audio_prompt(str(cached_st))
            else:
                print(f"[tts] Pocket TTS cloning voice from {prompt_path.relative_to(ROOT)} ({prep_tag})...")
                with tempfile.TemporaryDirectory() as tmpd:
                    clean_wav = _clean_reference_wav(
                        prompt_path, Path(tmpd) / "clean_ref.wav", denoise=denoise_ref
                    )
                    state = _POCKET_MODEL.get_state_for_audio_prompt(str(clean_wav))
                cached_st.parent.mkdir(parents=True, exist_ok=True)
                try:
                    export_model_state(state, str(cached_st))
                    print(f"[tts] Saved reusable voice clone state -> {cached_st.relative_to(ROOT)}")
                except Exception as exc:
                    print(f"[tts] Note: could not cache safetensors ({exc}); continuing in-memory.")
    else:
        print(f"[tts] No voices/my_voice.* found; using Pocket TTS preset voice '{fallback_preset}'.")
        state = _POCKET_MODEL.get_state_for_audio_prompt(fallback_preset)

    _POCKET_VOICE_CACHE[cache_key] = state
    return _POCKET_MODEL, state, cache_key


def _split_pocket_sentences(text: str) -> list[tuple[str, float]]:
    """Split a long beat into crisp sentence chunks with natural inter-sentence pauses.
    Prevents 100M-parameter autoregressive drift, clause skipping, and fast-speech slurring.
    """
    # Normalize em-dashes into clean clause pauses
    clean = re.sub(r"\s*[—–]\s*", " — ", text.strip())
    raw_sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", clean) if s.strip()]
    chunks: list[tuple[str, float]] = []
    for sent in raw_sents:
        # Further split very long sentences (>26 words) at em-dash if present
        if " — " in sent and len(sent.split()) > 22:
            parts = [p.strip() for p in sent.split(" — ") if p.strip()]
            for pi, part in enumerate(parts):
                pause = 0.24 if pi < len(parts) - 1 else 0.38
                chunks.append((part, pause))
        else:
            chunks.append((sent, 0.38))
    if chunks:
        # No extra trailing pause after the final sentence (beat pause_after handles it)
        chunks[-1] = (chunks[-1][0], 0.0)
    return chunks


_ASR_EQUIV = {
    "get": "git",
    "c++": "c plus plus",
    "cpp": "c p p",
    "sqlite": "s q lite",
    "abi": "a b i",
}


def _verify_sentence_coverage(
    expected_spoken: str, wav_path: Path
) -> tuple[float, list[str], float] | None:
    """Verify Pocket TTS sentence audio with faster-whisper to catch word skips or slurs.
    Returns (coverage_0_to_1, missing_keywords, clip_dur_sec), or None if Whisper is unavailable.
    """
    dur = wav_duration(wav_path)
    try:
        model = get_whisper_model()
        segments, _ = model.transcribe(
            str(wav_path),
            language="en",
            word_timestamps=False,
            vad_filter=False,
        )
        hyp_raw = " ".join((s.text or "").strip() for s in segments)
    except Exception:
        return None

    def norm_words(s: str) -> list[str]:
        toks = re.findall(r"[a-z0-9']+", s.lower())
        out: list[str] = []
        for t in toks:
            out.extend(_ASR_EQUIV.get(t, t).split())
        return out

    exp_w = norm_words(expected_spoken)
    hyp_w = norm_words(hyp_raw)
    if not exp_w:
        return 1.0, [], dur

    sm = difflib.SequenceMatcher(None, exp_w, hyp_w, autojunk=False)
    matched = sum(blk.size for blk in sm.get_matching_blocks())
    cov = matched / float(len(exp_w))

    hyp_set = set(hyp_w)
    key_terms = [
        w for w in exp_w if len(w) >= 4 or w in {"c", "b", "a", "git", "abi", "cpp"}
    ]
    missing = [w for w in key_terms if w not in hyp_set]
    return cov, missing, dur


def synth_beat_pocket(
    text: str, ep_dir: Path, meta: dict, out_wav: Path
) -> list[dict]:
    import numpy as np
    import scipy.io.wavfile as wavfile
    import torch

    model, voice_state, _ = get_pocket_model_and_state(ep_dir, meta)
    sr = int(model.sample_rate)
    spoken = apply_spoken_fixes(text)
    sent_chunks = _split_pocket_sentences(spoken)

    orig_temp = getattr(model, "temp", None)
    orig_eos = getattr(model, "eos_threshold", None)
    max_attempts = max(1, int(meta.get("pocketMaxRetries", 3)) + 1)

    pcm_parts: list[np.ndarray] = []
    with tempfile.TemporaryDirectory() as qa_tmp:
        qa_dir = Path(qa_tmp)
        for sent_idx, (sent, pause_sec) in enumerate(sent_chunks):
            # Ensure clean sentence-ending punctuation so EOS triggers cleanly
            s_in = sent if sent[-1] in ".!?" else f"{sent}."
            n_words = max(1, len(re.findall(r"[A-Za-z0-9']+", s_in)))

            best_score: tuple | None = None
            best_audio: np.ndarray | None = None

            try:
                for attempt in range(max_attempts):
                    seed = 100 + sent_idx * 17 + attempt * 31
                    torch.manual_seed(seed)

                    if isinstance(orig_temp, (int, float)):
                        try:
                            model.temp = max(0.30, float(orig_temp) - 0.05 * attempt)
                        except Exception:
                            pass
                    if isinstance(orig_eos, (int, float)):
                        try:
                            model.eos_threshold = float(orig_eos) - 0.5 * attempt
                        except Exception:
                            pass

                    audio_tensor = model.generate_audio(voice_state, s_in, copy_state=True)
                    audio_np = audio_tensor.detach().cpu().numpy().astype(np.float32)
                    if audio_np.ndim > 1:
                        audio_np = audio_np.squeeze()

                    # Trim dead silence at start/end while preserving natural breath margin
                    abs_a = np.abs(audio_np)
                    nz = np.where(abs_a > 0.004)[0]
                    if len(nz) > 0:
                        lo = max(0, int(nz[0]) - int(sr * 0.06))
                        hi = min(len(audio_np), int(nz[-1]) + int(sr * 0.14))
                        audio_np = audio_np[lo:hi]

                    cand_wav = qa_dir / f"s{sent_idx:02d}_a{attempt}.wav"
                    cand_i16 = np.clip(audio_np * 32767.0, -32768, 32767).astype(np.int16)
                    wavfile.write(str(cand_wav), sr, cand_i16)

                    qa = _verify_sentence_coverage(s_in, cand_wav)
                    if qa is None:
                        best_audio = audio_np
                        break

                    cov, missing, dur = qa
                    dur_ok = (0.16 * n_words) <= dur <= (1.25 * n_words)
                    passed = dur_ok and cov >= 0.92 and not missing
                    score = (int(dur_ok), int(passed), round(cov, 4), -len(missing))
                    print(
                        f"[tts] pocket QA sent {sent_idx + 1}/{len(sent_chunks)} "
                        f"attempt {attempt + 1}/{max_attempts}: cov={cov * 100:.0f}% "
                        f"missing={missing} dur={dur:.2f}s"
                    )
                    if best_score is None or score > best_score:
                        best_score = score
                        best_audio = audio_np
                    if passed:
                        break
            finally:
                if isinstance(orig_temp, (int, float)):
                    try:
                        model.temp = orig_temp
                    except Exception:
                        pass
                if isinstance(orig_eos, (int, float)):
                    try:
                        model.eos_threshold = orig_eos
                    except Exception:
                        pass

            if best_audio is not None:
                pcm_parts.append(best_audio)
            if pause_sec > 0.0:
                pcm_parts.append(np.zeros(int(round(pause_sec * sr)), dtype=np.float32))

    full_audio = np.concatenate(pcm_parts) if pcm_parts else np.zeros(int(sr * 0.2), dtype=np.float32)
    audio_int16 = np.clip(full_audio * 32767.0, -32768, 32767).astype(np.int16)

    raw_24k = out_wav.with_suffix(".24k.wav")
    wavfile.write(str(raw_24k), sr, audio_int16)

    pocket_speed = max(0.75, min(1.25, float(meta.get("pocketSpeed", 0.90))))
    ff_cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(raw_24k)]
    if abs(pocket_speed - 1.0) > 0.005:
        ff_cmd += ["-af", f"atempo={pocket_speed:.3f}"]
    ff_cmd += ["-ar", str(SAMPLE_RATE), "-ac", "1", "-c:a", "pcm_s16le", str(out_wav)]
    subprocess.run(ff_cmd, check=True)
    raw_24k.unlink(missing_ok=True)
    return align_words_whisper(out_wav, text)


# =============================================================================
# Engine 0B: Alibaba Qwen3-TTS-12Hz-0.6B-Base (Apache 2.0, ungated, 600M voice clone)
# =============================================================================
_QWEN3_MODEL = None
_QWEN3_MODEL_ID = None
_QWEN3_PROMPT_CACHE: dict[str, object] = {}


def _transcribe_ref_audio(clean_wav: Path, cache_txt: Path) -> str:
    """Auto-transcribe reference voice WAV once via faster-whisper for Qwen3 ICL mode."""
    if cache_txt.exists():
        txt = cache_txt.read_text(encoding="utf-8").strip()
        if txt:
            return txt
    model = get_whisper_model()
    segments, _ = model.transcribe(str(clean_wav), language="en", word_timestamps=False, vad_filter=False)
    txt = " ".join((s.text or "").strip() for s in segments).strip()
    if txt:
        cache_txt.parent.mkdir(parents=True, exist_ok=True)
        cache_txt.write_text(txt + "\n", encoding="utf-8")
    return txt


def get_qwen3_model_and_prompt(ep_dir: Path, meta: dict):
    global _QWEN3_MODEL, _QWEN3_MODEL_ID
    import torch
    from qwen_tts import Qwen3TTSModel

    model_id = meta.get("qwenModel") or "Qwen/Qwen3-TTS-12Hz-0.6B-Base"
    if _QWEN3_MODEL is None or _QWEN3_MODEL_ID != model_id:
        device = "cuda:0" if torch.cuda.is_available() else "cpu"
        dtype = torch.bfloat16 if device.startswith("cuda") else torch.float32
        print(f"[tts] Loading Qwen3-TTS ({model_id} on {device}, {dtype})...")
        try:
            _QWEN3_MODEL = Qwen3TTSModel.from_pretrained(
                model_id,
                device_map=device,
                dtype=dtype,
                attn_implementation="sdpa",
            )
        except TypeError:
            _QWEN3_MODEL = Qwen3TTSModel.from_pretrained(
                model_id,
                device_map=device,
                dtype=dtype,
            )
        _QWEN3_MODEL_ID = model_id

    prompt_path = resolve_voice_prompt(ep_dir, meta)
    if prompt_path is None or prompt_path.suffix.lower() == ".safetensors":
        # Look for raw audio file in voices/ (Qwen3-TTS needs audio, not Pocket .safetensors)
        voices_dir = ROOT / "voices"
        prompt_path = None
        for name in ("my_voice.wav", "my_voice.mp3", "my_voice.m4a", "my_voice.flac"):
            cand = voices_dir / name
            if cand.exists():
                prompt_path = cand
                break
    if prompt_path is None:
        raise FileNotFoundError(
            "Qwen3-TTS requires a reference voice file at voices/my_voice.wav (or .mp3/.m4a)."
        )

    cache_key = f"{model_id}:{prompt_path.resolve()}"
    if cache_key in _QWEN3_PROMPT_CACHE:
        return _QWEN3_MODEL, _QWEN3_PROMPT_CACHE[cache_key]

    voice_hash = sha256_files([prompt_path])[:12]
    denoise_ref = bool(meta.get("qwenDenoise", False))
    prep_tag = "denoise" if denoise_ref else "clean"
    clean_wav = ROOT / ".cache" / f"qwen3_{prompt_path.stem}_{prep_tag}_{voice_hash}.wav"
    if not clean_wav.exists():
        clean_wav.parent.mkdir(parents=True, exist_ok=True)
        _clean_reference_wav(prompt_path, clean_wav, denoise=denoise_ref)

    # Resolve reference transcript (explicit file/meta -> cached Whisper transcription)
    ref_text = (meta.get("voicePromptText") or "").strip()
    if not ref_text:
        sidecar = prompt_path.with_suffix(".txt")
        if sidecar.exists():
            ref_text = sidecar.read_text(encoding="utf-8").strip()
    if not ref_text:
        cache_txt = ROOT / ".cache" / f"qwen3_{prompt_path.stem}_{voice_hash}.ref_text.txt"
        ref_text = _transcribe_ref_audio(clean_wav, cache_txt)
        print(f"[tts] Qwen3-TTS auto-transcribed ref_text: {ref_text[:90]!r}...")

    use_xvec_only = not bool(ref_text)
    print(f"[tts] Qwen3-TTS building reusable voice prompt (ICL={not use_xvec_only}) from {prompt_path.name}...")
    prompt_items = _QWEN3_MODEL.create_voice_clone_prompt(
        ref_audio=str(clean_wav),
        ref_text=ref_text if not use_xvec_only else None,
        x_vector_only_mode=use_xvec_only,
    )
    _QWEN3_PROMPT_CACHE[cache_key] = prompt_items
    return _QWEN3_MODEL, prompt_items


def _trim_gentle(audio_np, sr: int):
    """Trim only dead digital silence (-55 dB) while preserving full natural consonant/breath decay."""
    import numpy as np

    abs_a = np.abs(audio_np)
    nz = np.where(abs_a > 0.0018)[0]
    if len(nz) > 0:
        lo = max(0, int(nz[0]) - int(sr * 0.05))
        hi = min(len(audio_np), int(nz[-1]) + int(sr * 0.28))
        return audio_np[lo:hi]
    return audio_np


def synth_beat_qwen3(
    text: str, ep_dir: Path, meta: dict, out_wav: Path
) -> list[dict]:
    import numpy as np
    import scipy.io.wavfile as wavfile
    import torch

    model, voice_prompt = get_qwen3_model_and_prompt(ep_dir, meta)
    language = meta.get("qwenLanguage", "English")
    spoken = apply_spoken_fixes(text)
    sent_chunks = _split_pocket_sentences(spoken)
    max_attempts = max(1, int(meta.get("qwenMaxRetries", 2)) + 1)

    pcm_parts: list[np.ndarray] = []
    sr_out = 24000

    with tempfile.TemporaryDirectory() as qa_tmp:
        qa_dir = Path(qa_tmp)
        for sent_idx, (sent, pause_sec) in enumerate(sent_chunks):
            s_in = sent if sent[-1] in ".!?" else f"{sent}."
            n_words = max(1, len(re.findall(r"[A-Za-z0-9']+", s_in)))

            best_score: tuple | None = None
            best_audio: np.ndarray | None = None

            for attempt in range(max_attempts):
                seed = 42 + sent_idx * 19 + attempt * 37
                torch.manual_seed(seed)

                wavs, sr = model.generate_voice_clone(
                    text=s_in,
                    language=language,
                    voice_clone_prompt=voice_prompt,
                    non_streaming_mode=True,
                )
                sr_out = int(sr)
                audio_np = np.asarray(wavs[0], dtype=np.float32)
                if audio_np.ndim > 1:
                    audio_np = audio_np.squeeze()
                audio_np = _trim_gentle(audio_np, sr_out)

                cand_wav = qa_dir / f"q{sent_idx:02d}_a{attempt}.wav"
                cand_i16 = np.clip(audio_np * 32767.0, -32768, 32767).astype(np.int16)
                wavfile.write(str(cand_wav), sr_out, cand_i16)

                qa = _verify_sentence_coverage(s_in, cand_wav)
                if qa is None:
                    best_audio = audio_np
                    break

                cov, missing, dur = qa
                dur_ok = (0.18 * n_words) <= dur <= (1.35 * n_words)
                passed = dur_ok and cov >= 0.90 and not missing
                score = (int(dur_ok), int(passed), round(cov, 4), -len(missing))
                print(
                    f"[tts] qwen3 QA sent {sent_idx + 1}/{len(sent_chunks)} "
                    f"attempt {attempt + 1}/{max_attempts}: cov={cov * 100:.0f}% "
                    f"missing={missing} dur={dur:.2f}s"
                )
                if best_score is None or score > best_score:
                    best_score = score
                    best_audio = audio_np
                if passed:
                    break

            if best_audio is not None:
                pcm_parts.append(best_audio)
            if pause_sec > 0.0:
                pcm_parts.append(np.zeros(int(round(pause_sec * sr_out)), dtype=np.float32))

    full_audio = np.concatenate(pcm_parts) if pcm_parts else np.zeros(int(sr_out * 0.2), dtype=np.float32)
    audio_int16 = np.clip(full_audio * 32767.0, -32768, 32767).astype(np.int16)

    raw_wav = out_wav.with_suffix(".qwen.wav")
    wavfile.write(str(raw_wav), sr_out, audio_int16)

    qwen_speed = max(0.75, min(1.25, float(meta.get("qwenSpeed", 1.0))))
    ff_cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(raw_wav)]
    if abs(qwen_speed - 1.0) > 0.005:
        ff_cmd += ["-af", f"atempo={qwen_speed:.3f}"]
    ff_cmd += ["-ar", str(SAMPLE_RATE), "-ac", "1", "-c:a", "pcm_s16le", str(out_wav)]
    subprocess.run(ff_cmd, check=True)
    raw_wav.unlink(missing_ok=True)
    return align_words_whisper(out_wav, text)


# =============================================================================
# Engine 1: Kokoro-82M (Apache 2.0, CPU-ready, human-grade narration)
# =============================================================================
_KOKORO_PIPELINES: dict[str, object] = {}


def synth_beat_kokoro(
    text: str, voice: str, lang_code: str, speed: float, out_wav: Path
) -> list[dict]:
    import numpy as np
    import soundfile as sf
    import torch

    # Compatibility shim: newer PyTorch removes torch.jit.script, which legacy
    # spaCy entry points (curated_transformers) still decorate at import time.
    if hasattr(torch, "jit") and not hasattr(torch.jit, "script"):
        def _noop_script(fn=None, *args, **kwargs):
            return fn if fn is not None else (lambda f: f)
        torch.jit.script = _noop_script

    from kokoro import KPipeline

    if lang_code not in _KOKORO_PIPELINES:
        _KOKORO_PIPELINES[lang_code] = KPipeline(
            lang_code=lang_code,
            repo_id="hexgrad/Kokoro-82M",
        )
    pipeline = _KOKORO_PIPELINES[lang_code]

    spoken = apply_spoken_fixes(text)
    chunks = []
    for _, _, audio in pipeline(spoken, voice=voice, speed=speed, split_pattern=r"(?<=[.!?])\s+"):
        if audio is not None and len(audio) > 0:
            chunks.append(np.asarray(audio, dtype=np.float32))
    if not chunks:
        raise RuntimeError(f"Kokoro returned empty audio for text: {text[:60]!r}")

    full_audio = np.concatenate(chunks)
    raw_24k = out_wav.with_suffix(".24k.wav")
    sf.write(str(raw_24k), full_audio, 24000, subtype="PCM_16")

    # Resample to 48kHz mono PCM for sample-accurate concatenation
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-i", str(raw_24k),
            "-ar", str(SAMPLE_RATE), "-ac", "1", "-c:a", "pcm_s16le",
            str(out_wav),
        ],
        check=True,
    )
    raw_24k.unlink(missing_ok=True)
    return align_words_whisper(out_wav, text)


# =============================================================================
# Engine 2: Legacy edge-tts (preserved for existing episodes)
# =============================================================================
async def synth_beat_edge(
    text: str, voice: str, rate: str, pitch: str, out_mp3: Path
) -> list[dict]:
    import edge_tts

    spoken_text = apply_spoken_fixes(text)
    voices_to_try = [voice]
    for fb in ("en-US-AndrewNeural", "en-US-BrianNeural", "en-US-GuyNeural"):
        if fb not in voices_to_try:
            voices_to_try.append(fb)

    last_err: Exception | None = None
    for v in voices_to_try:
        for attempt in range(3):
            try:
                comm = edge_tts.Communicate(
                    text=spoken_text,
                    voice=v,
                    rate=rate,
                    pitch=pitch,
                    boundary="WordBoundary",
                )
                words: list[dict] = []
                with out_mp3.open("wb") as f:
                    async for chunk in comm.stream():
                        ctype = chunk.get("type")
                        if ctype == "audio":
                            f.write(chunk["data"])
                        elif ctype == "WordBoundary":
                            start = chunk["offset"] / 10_000_000.0
                            dur = chunk["duration"] / 10_000_000.0
                            words.append(
                                {
                                    "word": restore_caption_word(chunk["text"]),
                                    "start": round(start, 4),
                                    "end": round(start + dur, 4),
                                }
                            )
                if out_mp3.stat().st_size > 0:
                    return words
            except Exception as exc:
                last_err = exc
                await asyncio.sleep(0.8 * (attempt + 1))
    raise RuntimeError(f"edge-tts failed after retries: {last_err}")


CAPTION_PHRASES: list[tuple[tuple[str, ...], str]] = [
    (("underscore", "z", "three", "add", "i", "i"), "_Z3addii"),
    (("underscore", "z", "3", "add", "eye", "eye"), "_Z3addii"),
    (("c", "plus", "plus", "twenty", "six"), "C++26"),
    (("c", "plus", "plus", "twenty-six"), "C++26"),
    (("c", "plus", "plus", "twenty", "three"), "C++23"),
    (("c", "plus", "plus", "twenty-three"), "C++23"),
    (("c", "plus", "plus", "twenty"), "C++20"),
    (("c++", "26"), "C++26"),
    (("c++", "23"), "C++23"),
    (("c++", "20"), "C++20"),
    (("c++", "plus"), "C++"),
    (("c", "plus", "plus", "s"), "C++'s"),
    (("c", "plus", "plus's"), "C++'s"),
    (("c", "plus", "plus"), "C++"),
    (("r", "a", "i", "i"), "RAII"),
    (("r-a-i-i",), "RAII"),
    (("are", "ay", "eye", "eye"), "RAII"),
    (("are", "a", "eye", "eye"), "RAII"),
    (("resource", "acquisition", "is", "initialization"), "RAII"),
    (("r", "t", "t", "i"), "RTTI"),
    (("r-t-t-i",), "RTTI"),
    (("are", "tee", "tee", "eye"), "RTTI"),
    (("runtime", "type", "information"), "RTTI"),
    (("real", "time"), "real-time"),
    (("code", "base"), "codebase"),
    (("l", "l", "v", "m"), "LLVM"),
    (("m", "s", "v", "c"), "MSVC"),
    (("from", "b", "into", "ay"), "from b into a"),
    (("from", "b", "into", "a"), "from b into a"),
    (("ay", "equals", "b"), "a = b"),
    (("a", "equals", "b"), "a = b"),
    (("a", "b", "i"), "ABI"),
    (("f", "f", "i"), "FFI"),
    (("s", "t", "l"), "STL"),
    (("g", "c", "c"), "GCC"),
    (("dot", "c", "p", "p"), ".cpp"),
    (("linux", "get", "sqlite"), "Linux, Git, SQLite"),
    (("linux", "get"), "Linux, Git"),
    (("s", "q", "lite"), "SQLite"),
    (("dash", "o", "two"), "-O2"),
    (("dash", "o", "three"), "-O3"),
    (("dot", "o"), ".o"),
    (("c", "eleven"), "C11"),
    (("dash", "q"), "-q"),
]


def _clean_tok(tok: str) -> tuple[str, str, str]:
    m = re.match(r"^([^A-Za-z0-9]*)([A-Za-z0-9'-]+)([^A-Za-z0-9]*)$", tok)
    if not m:
        return "", tok.lower(), ""
    lead, core, trail = m.groups()
    return lead, core.lower(), trail


def normalize_caption_words(words: list[dict]) -> list[dict]:
    out: list[dict] = []
    i = 0
    n = len(words)
    while i < n:
        matched = False
        for seq, replacement in CAPTION_PHRASES:
            k = len(seq)
            if i + k > n:
                continue
            ok = True
            lead0 = ""
            trail_last = ""
            for j, expected in enumerate(seq):
                lead, core, trail = _clean_tok(words[i + j]["word"])
                if j == 0:
                    lead0 = lead
                if j == k - 1:
                    trail_last = trail
                elif trail:
                    # Punctuation in the middle of a phrase breaks the match
                    ok = False
                    break
                if core != expected:
                    ok = False
                    break
            if ok:
                out.append(
                    {
                        "word": f"{lead0}{replacement}{trail_last}",
                        "start": words[i]["start"],
                        "end": words[i + k - 1]["end"],
                    }
                )
                i += k
                matched = True
                break
        if not matched:
            out.append(words[i])
            i += 1
    return out


def _should_keep_together(prev_word: str, next_word: str) -> bool:
    """Prevent awkward splits inside compound numbers/units (e.g. 'ninety-nine point eight percent')."""
    p = prev_word.lower().strip(".,!?;:")
    n = next_word.lower().strip(".,!?;:")
    if p == "point" or n == "point":
        return True
    if n in ("percent", "cycles", "million", "times", "half", "bits", "bit"):
        return True
    return False


def group_captions(words: list[dict], max_words: int = 4, max_chars: int = 32) -> list[dict]:
    words = normalize_caption_words(words)
    chunks: list[dict] = []
    buf: list[dict] = []
    for w in words:
        cand_len = len(" ".join(x["word"] for x in buf + [w]))
        gap_break = bool(buf and (w["start"] - buf[-1]["end"]) > 0.35)
        keep_pair = bool(buf and _should_keep_together(buf[-1]["word"], w["word"]) and cand_len <= max_chars + 10)
        if buf and not keep_pair and (gap_break or len(buf) >= max_words or cand_len > max_chars):
            chunks.append(
                {"text": " ".join(x["word"] for x in buf), "start": buf[0]["start"], "end": buf[-1]["end"], "words": buf}
            )
            buf = []
        buf.append(w)
        if w["word"].endswith((".", "!", "?", ":", ";")):
            chunks.append(
                {"text": " ".join(x["word"] for x in buf), "start": buf[0]["start"], "end": buf[-1]["end"], "words": buf}
            )
            buf = []
    if buf:
        chunks.append(
            {"text": " ".join(x["word"] for x in buf), "start": buf[0]["start"], "end": buf[-1]["end"], "words": buf}
        )

    # Merge orphan 1-word flash cues (<0.50s, e.g. "percent.") into previous cue cleanly
    merged: list[dict] = []
    for c in chunks:
        dur = c["end"] - c["start"]
        if (
            merged
            and len(c["words"]) == 1
            and dur < 0.50
            and (c["start"] - merged[-1]["end"]) <= 0.25
            and len(merged[-1]["text"]) + 1 + len(c["text"]) <= max_chars + 12
        ):
            merged[-1]["words"] = merged[-1]["words"] + c["words"]
            merged[-1]["text"] = " ".join(x["word"] for x in merged[-1]["words"])
            merged[-1]["end"] = c["end"]
        else:
            merged.append(c)
    chunks = merged

    # Smooth ultra-short flash cues (<0.55s) and Whisper's clipped sentence-final tails
    for i, c in enumerate(chunks):
        next_start = chunks[i + 1]["start"] if i + 1 < len(chunks) else c["end"] + 0.60
        max_end = max(c["end"], next_start - 0.04)
        dur = c["end"] - c["start"]
        if dur < 0.55:
            c["end"] = round(min(max_end, c["start"] + 0.58), 4)
        elif c["text"].endswith((".", "!", "?")) and (next_start - c["end"]) > 0.45:
            c["end"] = round(min(next_start - 0.15, c["end"] + 0.28), 4)
    return chunks


def build_srt(chunks: list[dict], max_dur: float | None = None) -> str:
    lines: list[str] = []
    for i, c in enumerate(chunks, 1):
        start = float(c["start"])
        end = float(c["end"])
        if max_dur is not None and end > max_dur:
            end = max(start + 0.05, max_dur)
        lines.append(str(i))
        lines.append(f"{fmt_srt_time(start)} --> {fmt_srt_time(end)}")
        lines.append(c["text"])
        lines.append("")
    return "\n".join(lines)


def _compress_long_pauses(wav_path: Path, max_pause: float = 0.34, keep_pause: float = 0.24, thresh_db: float = -42.0) -> Path:
    """Gently shorten awkward internal dead silences (>0.34s) to ~0.24s before Whisper alignment."""
    try:
        import numpy as np
        from scipy.io import wavfile

        sr, data = wavfile.read(str(wav_path))
        x = data.astype(np.float32) / 32768.0
        if x.ndim > 1:
            x = x.mean(axis=1)
        win = max(128, int(round(sr * 0.02)))
        hop = win // 2
        if len(x) < win * 4:
            return wav_path
        thresh = 10.0 ** (thresh_db / 20.0)
        n_frames = (len(x) - win) // hop + 1
        silent = np.zeros(n_frames, dtype=bool)
        for i in range(n_frames):
            seg = x[i * hop : i * hop + win]
            if float(np.sqrt(np.mean(seg * seg) + 1e-12)) < thresh:
                silent[i] = True

        # Find contiguous silent runs in samples
        min_run = int(round(max_pause * sr / hop))
        keep_samps = int(round(keep_pause * sr))
        xfade = min(int(round(0.015 * sr)), keep_samps // 4)
        parts: list[np.ndarray] = []
        cursor = 0
        changed = False
        i = 0
        while i < n_frames:
            if not silent[i]:
                i += 1
                continue
            j = i
            while j < n_frames and silent[j]:
                j += 1
            # Only compress internal pauses (skip leading/trailing)
            if i > 0 and j < n_frames and (j - i) > min_run:
                s_start = i * hop + win // 2
                s_end = j * hop + win // 2
                if s_end - s_start > keep_samps + 2 * xfade:
                    left_end = s_start + keep_samps // 2
                    right_start = s_end - keep_samps // 2
                    parts.append(x[cursor:left_end])
                    if xfade > 1 and len(parts[-1]) >= xfade and len(x) - right_start >= xfade:
                        w_out = np.linspace(1.0, 0.0, xfade, dtype=np.float32)
                        w_in = np.linspace(0.0, 1.0, xfade, dtype=np.float32)
                        parts[-1] = parts[-1].copy()
                        parts[-1][-xfade:] *= w_out
                        nxt_head = x[right_start : right_start + xfade].copy() * w_in
                        parts[-1][-xfade:] += nxt_head
                        cursor = right_start + xfade
                    else:
                        cursor = right_start
                    changed = True
            i = j

        if not changed:
            return wav_path
        parts.append(x[cursor:])
        out = np.concatenate(parts)
        out_path = wav_path.with_name(f"{wav_path.stem}_tight.wav")
        i16 = np.clip(out * 32767.0, -32768, 32767).astype(np.int16)
        wavfile.write(str(out_path), sr, i16)
        return out_path
    except Exception:
        return wav_path


def master_final_mp3(
    merged_wav: Path,
    final_mp3: Path,
    apply_studio_eq: bool,
    denoise: bool = False,
    bg_music: Path | None = None,
    bg_db: float = -34.0,
    voice_clone: bool = False,
    pre_master: bool = False,
) -> None:
    final_mp3.parent.mkdir(parents=True, exist_ok=True)
    if pre_master:
        base_af = CLONE_VOCAL_AF if voice_clone else (
            STUDIO_VOCAL_AF if apply_studio_eq else "loudnorm=I=-14:TP=-1.5:LRA=11"
        )
    else:
        # Leave heavy EQ, compression, and 2-pass -14 LUFS mastering to scripts/render.mjs
        # so audio is never double-mastered.
        base_af = RAW_VOICE_AF
    af = (HUMAN_DENOISE_PREFIX if denoise else "") + base_af
    if bg_music and bg_music.exists():
        # Mix subtle ambient track looped underneath the mastered vocal track
        dur = wav_duration(merged_wav)
        filter_complex = (
            f"[0:a]{af}[v];"
            f"[1:a]aloop=loop=-1:size=2e+09,atrim=0:{dur:.4f},volume={bg_db}dB[bg];"
            f"[v][bg]amix=inputs=2:duration=first:dropout_transition=2[out]"
        )
        subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error",
                "-i", str(merged_wav),
                "-i", str(bg_music),
                "-filter_complex", filter_complex,
                "-map", "[out]",
                "-ar", str(SAMPLE_RATE), "-ac", "1", "-b:a", "192k",
                str(final_mp3),
            ],
            check=True,
        )
    else:
        subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error",
                "-i", str(merged_wav),
                "-af", af,
                "-ar", str(SAMPLE_RATE), "-ac", "1", "-b:a", "192k",
                str(final_mp3),
            ],
            check=True,
        )


def concat_audio_sample_accurate(
    beat_items: list[tuple[Path, float, float]],
    final_mp3: Path,
    apply_studio_eq: bool = True,
    bg_music: Path | None = None,
    bg_db: float = -34.0,
    voice_clone: bool = False,
    pre_master: bool = False,
) -> tuple[list[tuple[float, float]], float]:
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        raise RuntimeError("ffmpeg and ffprobe are required.")

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        concat_list = tmp / "list.txt"
        entries: list[str] = []
        offsets: list[tuple[float, float]] = []
        cursor = 0.0

        for idx, (src_audio, last_word_end, gap) in enumerate(beat_items):
            wav_path = tmp / f"beat_{idx:02d}.wav"
            # Per-beat gentle RMS leveling (clamped +/-4.5 dB) prevents Beat 5 level droop
            gain_db = 0.0
            try:
                _, _, _, active_db = _acoustic_voice_profile(src_audio)
                if -35.0 < active_db < -5.0:
                    gain_db = max(-6.0, min(6.0, -16.0 - active_db))
            except Exception:
                gain_db = 0.0

            cmd = [
                "ffmpeg", "-y", "-v", "error",
                "-i", str(src_audio),
            ]
            if abs(gain_db) >= 0.3:
                cmd += ["-af", f"volume={gain_db:+.2f}dB"]
            cmd += ["-ar", str(SAMPLE_RATE), "-ac", "1", "-c:a", "pcm_s16le"]
            src_dur = audio_duration(src_audio)
            if last_word_end > 0.0 and src_dur > (last_word_end + 0.32):
                cmd += ["-t", f"{last_word_end + 0.25:.4f}"]
            cmd.append(str(wav_path))
            subprocess.run(cmd, check=True)

            dur = wav_duration(wav_path)
            offsets.append((cursor, dur))
            entries.append(f"file '{wav_path.as_posix()}'")
            cursor += dur

            if gap > 0.005:
                sil_wav = tmp / f"gap_{idx:02d}.wav"
                num_samples = int(round(gap * SAMPLE_RATE))
                with wave.open(str(sil_wav), "wb") as wf:
                    wf.setnchannels(1)
                    wf.setsampwidth(2)
                    wf.setframerate(SAMPLE_RATE)
                    wf.writeframes(b"\x00\x00" * num_samples)
                entries.append(f"file '{sil_wav.as_posix()}'")
                cursor += num_samples / float(SAMPLE_RATE)

        concat_list.write_text("\n".join(entries) + "\n", encoding="utf-8")
        merged_wav = tmp / "merged.wav"
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(concat_list), "-c", "copy", str(merged_wav)],
            check=True,
        )
        master_final_mp3(merged_wav, final_mp3, apply_studio_eq=apply_studio_eq, bg_music=bg_music, bg_db=bg_db, voice_clone=voice_clone, pre_master=pre_master)
        return offsets, cursor


def detect_custom_audio(ep_dir: Path, meta: dict, cli_audio: str | None) -> Path | None:
    if cli_audio:
        p = Path(cli_audio)
        return p if p.is_absolute() else (ROOT / p)
    if meta.get("audioFile"):
        p = Path(meta["audioFile"])
        return p if p.is_absolute() else (ep_dir / p)
    for ext in ("wav", "m4a", "mp3", "flac"):
        cand = ep_dir / f"voice.{ext}"
        if cand.exists():
            return cand
    return None


def resolve_bg_music(meta: dict) -> tuple[Path | None, float]:
    bg_db = float(meta.get("bgMusicDb", -34.0))
    if meta.get("bgMusic"):
        p = Path(meta["bgMusic"])
        cand = p if p.is_absolute() else (ROOT / p)
        return (cand if cand.exists() else None), bg_db
    default_bg = PUBLIC_AUDIO_DIR / "bg_ambient.mp3"
    return (default_bg if default_bg.exists() else None), bg_db


async def process_episode(
    ep_dir: Path,
    force: bool = False,
    cli_engine: str | None = None,
    cli_audio: str | None = None,
    commercial_safe: bool = False,
    pre_master: bool = False,
) -> None:
    slug = ep_dir.name
    meta_path = ep_dir / "meta.json"
    script_path = ep_dir / "script.json"
    if not meta_path.exists() or not script_path.exists():
        raise FileNotFoundError(f"Missing meta.json or script.json in {ep_dir}")

    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    script = json.loads(script_path.read_text(encoding="utf-8"))
    beats_in = script["beats"] if isinstance(script, dict) else script

    set_active_vocab(resolve_episode_vocab(slug, meta))

    custom_audio = detect_custom_audio(ep_dir, meta, cli_audio)
    engine = cli_engine or meta.get("engine") or ("audio" if custom_audio else "qwen3")

    enforce_commercial = commercial_safe or os.environ.get("COMMERCIAL_SAFE", "").strip().lower() in ("1", "true", "yes")
    if enforce_commercial:
        if engine == "edge":
            raise RuntimeError(
                "[tts] --commercial-safe blocked engine='edge' (unofficial Microsoft Edge TTS has no commercial YouTube license). "
                "Use engine='qwen3' (Apache 2.0), 'pocket', 'kokoro', 'audio', or a paid Fish Audio plan."
            )
        if engine == "fish":
            fish_model = str(meta.get("fishModel") or os.environ.get("FISH_MODEL") or "s3-pro-free").strip().lower()
            if fish_model.endswith("-free"):
                raise RuntimeError(
                    f"[tts] --commercial-safe blocked Fish Audio free model '{fish_model}' (personal use only per Fish Audio terms). "
                    "Upgrade to Fish Audio Plus (non-free model) or switch to 'qwen3' (Apache 2.0) / 'pocket' / 'audio'."
                )

    use_pre_master = bool(pre_master or meta.get("preMasterTts", False))
    bg_music, bg_db = resolve_bg_music(meta)

    gen_dir = ep_dir / "generated"
    render_data_path = gen_dir / "render_data.json"
    public_mp3 = PUBLIC_AUDIO_DIR / f"{slug}.mp3"
    srt_path = OUTPUT_DIR / f"{slug}.srt"

    hash_inputs = [meta_path, script_path]
    if custom_audio and custom_audio.exists():
        hash_inputs.append(custom_audio)
    if engine in ("pocket", "qwen3", "fish"):
        voice_prompt = resolve_voice_prompt(ep_dir, meta)
        if voice_prompt and voice_prompt.exists():
            hash_inputs.append(voice_prompt)
    if bg_music and bg_music.exists():
        hash_inputs.append(bg_music)

    cur_hash = hashlib.sha256(
        f"sync-v22:{engine}:".encode("utf-8") + sha256_files(hash_inputs).encode("utf-8")
    ).hexdigest()

    cache = load_cache()

    # Reuse committed/pre-generated audio + word timings (e.g. generated on Termux)
    # whenever BOTH files exist, script/meta hash matches, and MP3 duration is in exact sync!
    if not force and render_data_path.exists() and public_mp3.exists() and public_mp3.stat().st_size > 1024:
        try:
            existing_rd = json.loads(render_data_path.read_text(encoding="utf-8"))
            rd_hash = existing_rd.get("ttsHash")
            rd_dur = float(existing_rd.get("totalDuration", 0.0))
            actual_dur = audio_duration(public_mp3)
            in_sync = rd_dur > 0.1 and abs(actual_dur - rd_dur) <= 0.18
            hash_matches = (rd_hash == cur_hash) or (cache.get(slug) == cur_hash)
            if hash_matches and in_sync:
                # Ensure output/<slug>.srt is always present for CI upload
                if not srt_path.exists() and existing_rd.get("captions"):
                    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
                    srt_path.write_text(build_srt(existing_rd["captions"]), encoding="utf-8")
                cache[slug] = cur_hash
                save_cache(cache)
                print(
                    f"[tts] REUSE synced audio + word timings for {slug} "
                    f"({actual_dur:.2f}s, 0 network calls)"
                )
                return
            elif not hash_matches:
                print(f"[tts] Script/meta changed for {slug}; regenerating synced voiceover...")
            elif not in_sync:
                print(
                    f"[tts] Audio/timing drift detected for {slug} "
                    f"(mp3={actual_dur:.2f}s vs data={rd_dur:.2f}s); regenerating..."
                )
        except Exception as exc:
            print(f"[tts] Could not reuse existing render_data ({exc}); regenerating...")

    print(f"[tts] Generating audio ({engine}) for {slug}...")
    all_words: list[dict] = []
    beats_out: list[dict] = []

    if engine == "audio":
        if not custom_audio or not custom_audio.exists():
            raise FileNotFoundError(
                f"Engine 'audio' selected for {slug}, but no voice.wav/m4a/mp3 found. "
                f"Drop your .wav at {ep_dir / 'voice.wav'} or pass --audio <path>."
            )
        pre_mastered = bool(meta.get("audioPreMastered", False))
        beat_starts = meta.get("audioBeatStarts")
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_p = Path(tmpdir)
            pcm_wav = tmp_p / "voice_48k.wav"
            subprocess.run(
                ["ffmpeg", "-y", "-v", "error", "-i", str(custom_audio), "-ar", str(SAMPLE_RATE), "-ac", "1", "-c:a", "pcm_s16le", str(pcm_wav)],
                check=True,
            )
            total_dur = wav_duration(pcm_wav)
            if pre_mastered and custom_audio.suffix.lower() == ".mp3" and not (bg_music and bg_music.exists()):
                public_mp3.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(custom_audio, public_mp3)
                print(f"[tts] Using pre-mastered locked voiceover {custom_audio.name} ({total_dur:.2f}s, untouched)")
            else:
                master_final_mp3(
                    pcm_wav,
                    public_mp3,
                    apply_studio_eq=(not pre_mastered),
                    denoise=(not pre_mastered),
                    bg_music=bg_music,
                    bg_db=bg_db,
                    voice_clone=pre_mastered,
                )

            if isinstance(beat_starts, list) and len(beat_starts) == len(beats_in):
                # Exact per-beat alignment at known beat boundaries
                for idx, b in enumerate(beats_in):
                    b_start = float(beat_starts[idx])
                    b_end = float(beat_starts[idx + 1]) if idx + 1 < len(beats_in) else total_dur
                    seg_wav = tmp_p / f"seg_{idx:02d}.wav"
                    subprocess.run(
                        [
                            "ffmpeg", "-y", "-v", "error",
                            "-ss", f"{b_start:.4f}", "-to", f"{b_end:.4f}",
                            "-i", str(pcm_wav),
                            "-ar", str(SAMPLE_RATE), "-ac", "1", "-c:a", "pcm_s16le",
                            str(seg_wav),
                        ],
                        check=True,
                    )
                    seg_words = align_words_whisper(seg_wav, b.get("narration", ""))
                    shifted = normalize_caption_words([
                        {
                            "word": w["word"],
                            "start": round(w["start"] + b_start, 4),
                            "end": round(min(b_end, w["end"] + b_start), 4),
                        }
                        for w in seg_words
                    ])
                    all_words.extend(shifted)
                    gap = float(b.get("pause_after", 0.25))
                    dur_seg = max(0.1, b_end - b_start)
                    speech_dur = max(0.1, dur_seg - gap) if idx + 1 < len(beats_in) else dur_seg
                    beats_out.append(
                        {
                            **b,
                            "start": round(b_start, 4),
                            "speech_duration": round(speech_dur, 4),
                            "duration": round(dur_seg, 4),
                            "words": shifted,
                        }
                    )
            else:
                full_text = " ".join(b.get("narration", "") for b in beats_in)
                all_words = align_words_whisper(pcm_wav, full_text)
                counts = [max(1, len(b.get("narration", "").split())) for b in beats_in]
                total_counts = sum(counts)
                w_cursor = 0
                t_cursor = 0.0
                for idx, (b, cnt) in enumerate(zip(beats_in, counts)):
                    if idx == len(beats_in) - 1:
                        b_words = all_words[w_cursor:]
                    else:
                        take = max(1, int(round(len(all_words) * (cnt / total_counts))))
                        b_words = all_words[w_cursor : w_cursor + take]
                        w_cursor += take
                    b_start = b_words[0]["start"] if b_words else t_cursor
                    b_end = (
                        total_dur
                        if idx == len(beats_in) - 1
                        else (b_words[-1]["end"] if b_words else b_start + total_dur * (cnt / total_counts))
                    )
                    t_cursor = b_end
                    beats_out.append(
                        {
                            **b,
                            "start": round(b_start, 4),
                            "speech_duration": round(max(0.1, b_end - b_start), 4),
                            "duration": round(max(0.1, b_end - b_start), 4),
                            "words": b_words,
                        }
                    )
    else:
        voice = meta.get("voice") or ("am_michael" if engine == "kokoro" else "en-US-AndrewNeural")
        lang_code = meta.get("langCode", "a")
        speed = float(meta.get("speed", 1.06))
        rate = meta.get("rate", "+0%")
        pitch = meta.get("pitch", "+0Hz")

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            raw_beat_words: list[list[dict]] = []
            beat_items: list[tuple[Path, float, float]] = []

            fallback_voice = meta.get("fallbackVoice", "am_fenrir")
            active_engine = "qwen3" if engine == "auto" else engine

            single_pass_wav: Path | None = None
            remote_gpu_wavs: list[Path] | None = None
            qwen_backend = (meta.get("qwenBackend") or "auto").strip().lower()
            has_kaggle_creds = bool(
                os.environ.get("KAGGLE_USERNAME")
                and (os.environ.get("KAGGLE_API_TOKEN") or os.environ.get("KAGGLE_KEY"))
            )
            if active_engine == "fish":
                sys.path.insert(0, str(ROOT / "scripts"))
                fish_key = (os.environ.get("FISH_API_KEY") or "").strip()
                if fish_key:
                    vp = resolve_voice_prompt(ep_dir, meta)
                    if vp is None or vp.suffix.lower() == ".safetensors":
                        for vn in ("my_voice.wav", "my_voice.mp3", "my_voice.m4a", "my_voice.flac"):
                            cand = ROOT / "voices" / vn
                            if cand.exists():
                                vp = cand
                                break
                    ref_text = (meta.get("voicePromptText") or "").strip()
                    if not ref_text and vp is not None and vp.with_suffix(".txt").exists():
                        ref_text = vp.with_suffix(".txt").read_text(encoding="utf-8").strip()
                    if not ref_text and vp is not None and not (meta.get("fishVoiceId") or os.environ.get("FISH_VOICE_ID")):
                        ref_15 = tmp / "fish_ref_15s.wav"
                        subprocess.run(
                            ["ffmpeg", "-y", "-v", "error", "-i", str(vp), "-t", "15.0", "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", str(ref_15)],
                            check=True,
                        )
                        cache_txt = ROOT / ".cache" / f"fish_{vp.stem}_{sha256_files([vp])[:12]}_15s.ref_text.txt"
                        ref_text = _transcribe_ref_audio(ref_15, cache_txt)

                    beats_spec = []
                    for idx, b in enumerate(beats_in):
                        spoken = apply_spoken_fixes(b["narration"])
                        sents = _split_pocket_sentences(spoken)
                        beats_spec.append({
                            "id": b.get("id", f"beat_{idx:02d}"),
                            "fish_narration": b.get("fish_narration", ""),
                            "sentences": [
                                {"text": (s if s[-1] in ".!?" else f"{s}."), "pause": float(p)}
                                for s, p in sents
                            ],
                        })
                    try:
                        from fish_audio_tts import run_fish_audio_batch
                        remote_gpu_wavs = run_fish_audio_batch(
                            beats_spec=beats_spec,
                            ref_wav=vp,
                            ref_text=ref_text,
                            meta=meta,
                            out_dir=tmp / "fish_out",
                        )
                    except Exception as exc:
                        print(f"[tts] Fish Audio unavailable ({exc}); falling back cleanly to qwen3...")
                        remote_gpu_wavs = None
                        active_engine = "qwen3"
                else:
                    print("[tts] FISH_API_KEY not set; falling back cleanly to qwen3...")
                    active_engine = "qwen3"

            if active_engine == "qwen3" and qwen_backend != "cpu":
                sys.path.insert(0, str(ROOT / "scripts"))
                vp = resolve_voice_prompt(ep_dir, meta)
                if vp is None or vp.suffix.lower() == ".safetensors":
                    for vn in ("my_voice.wav", "my_voice.mp3", "my_voice.m4a", "my_voice.flac"):
                        cand = ROOT / "voices" / vn
                        if cand.exists():
                            vp = cand
                            break
                if vp is not None:
                    ref_text = (meta.get("voicePromptText") or "").strip()
                    if not ref_text and vp.with_suffix(".txt").exists():
                        ref_text = vp.with_suffix(".txt").read_text(encoding="utf-8").strip()
                    if not ref_text:
                        cache_txt = ROOT / ".cache" / f"qwen3_{vp.stem}_{sha256_files([vp])[:12]}.ref_text.txt"
                        ref_text = _transcribe_ref_audio(vp, cache_txt)

                    beats_spec = []
                    for idx, b in enumerate(beats_in):
                        spoken = apply_spoken_fixes(b["narration"])
                        sents = _split_pocket_sentences(spoken)
                        beats_spec.append({
                            "id": b.get("id", f"beat_{idx:02d}"),
                            "sentences": [
                                {"text": (s if s[-1] in ".!?" else f"{s}."), "pause": float(p)}
                                for s, p in sents
                            ],
                        })

                    # Trim overly long reference clip (>18s) into Qwen3-TTS's 10-15s sweet spot + 0.5s silence tail
                    # (prevents ICL frame-0 phoneme bleed and long-ref prosody drift)
                    ref_for_qwen = vp
                    ref_text_for_qwen = ref_text
                    try:
                        ref_dur_s = audio_duration(vp)
                        trimmed_ref = tmp / "qwen3_ref_clean.wav"
                        if vp.name == "my_voice.wav" and ref_dur_s > 18.0:
                            subprocess.run(
                                [
                                    "ffmpeg", "-y", "-v", "error", "-i", str(vp),
                                    "-t", "11.55",
                                    "-af", "apad=pad_dur=0.5",
                                    "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le",
                                    str(trimmed_ref),
                                ],
                                check=True,
                            )
                            ref_for_qwen = trimmed_ref
                            ref_text_for_qwen = (
                                "Hey, have you ever wondered why one simple line of code can behave so differently? "
                                "On the surface, everything looks clean, fast, and easy to trust."
                            )
                            print(f"[tts] Prepared optimal 12.05s Qwen3-TTS reference clip (from {ref_dur_s:.1f}s {vp.name})")
                        else:
                            subprocess.run(
                                [
                                    "ffmpeg", "-y", "-v", "error", "-i", str(vp),
                                    "-af", "apad=pad_dur=0.5",
                                    "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le",
                                    str(trimmed_ref),
                                ],
                                check=True,
                            )
                            ref_for_qwen = trimmed_ref
                    except Exception as exc:
                        print(f"[tts] Ref pre-trim skipped ({exc}); using original {vp.name}")

                    total_spoken_words = sum(
                        len(item["text"].split())
                        for b in beats_spec
                        for item in b.get("sentences", [])
                    )
                    is_long_form = (meta.get("format") == "long") or (total_spoken_words > 220)

                    # Ordered GPU backend cascade: HF ZeroGPU (Blackwell BF16) first for Shorts,
                    # Kaggle T4x2 (float32, 30h/wk) second — and auto-first for 10+ min long-form
                    if qwen_backend == "kaggle":
                        backends = ["kaggle", "hf"]
                    elif qwen_backend == "hf":
                        backends = ["hf", "kaggle"]
                    elif is_long_form:
                        print(f"[tts] Long-form script ({total_spoken_words} words) -> routing Kaggle T4x2 first to preserve HF ZeroGPU daily quota.")
                        backends = ["kaggle", "hf"]
                    else:
                        backends = ["hf", "kaggle"]

                    for bk in backends:
                        if remote_gpu_wavs is not None:
                            break
                        if bk == "hf":
                            try:
                                if meta.get("qwenSinglePass"):
                                    from hf_qwen3_gpu import run_hf_qwen3_single_pass
                                    full_spoken = " ".join(
                                        apply_spoken_fixes(b["narration"]).strip()
                                        for b in beats_in
                                        if b.get("narration", "").strip()
                                    )
                                    single_pass_wav = run_hf_qwen3_single_pass(
                                        full_text=full_spoken,
                                        ref_wav=ref_for_qwen,
                                        ref_text=ref_text_for_qwen,
                                        meta=meta,
                                        out_wav=tmp / "hf_single_pass.wav",
                                    )
                                    remote_gpu_wavs = [single_pass_wav]
                                    print("[tts] HF ZeroGPU (Blackwell BF16) rendered single-pass Short audio!")
                                else:
                                    from hf_qwen3_gpu import run_hf_qwen3_batch
                                    remote_gpu_wavs = run_hf_qwen3_batch(
                                        beats_spec=beats_spec,
                                        ref_wav=ref_for_qwen,
                                        ref_text=ref_text_for_qwen,
                                        meta=meta,
                                        out_dir=tmp / "hf_gpu_out",
                                    )
                                    print(f"[tts] HF ZeroGPU (Blackwell BF16) rendered {len(remote_gpu_wavs)} beats with {meta.get('qwenModel', 'Qwen3-TTS-1.7B')}!")
                            except Exception as exc:
                                print(f"[tts] HF ZeroGPU unavailable ({exc}); trying next GPU backend...")
                                single_pass_wav = None
                                remote_gpu_wavs = None
                        elif bk == "kaggle" and has_kaggle_creds:
                            try:
                                from kaggle_tts_bridge import run_kaggle_qwen3_batch
                                remote_gpu_wavs = run_kaggle_qwen3_batch(
                                    beats_spec=beats_spec,
                                    ref_wav=ref_for_qwen,
                                    ref_text=ref_text_for_qwen,
                                    meta=meta,
                                    out_dir=tmp / "kaggle_out",
                                    root_dir=ROOT,
                                )
                                if meta.get("qwenSinglePass") and remote_gpu_wavs and len(remote_gpu_wavs) == 1:
                                    single_pass_wav = remote_gpu_wavs[0]
                                    print("[tts] Kaggle T4 GPU rendered single-pass Short audio!")
                                else:
                                    print(f"[tts] Kaggle T4 GPU rendered {len(remote_gpu_wavs)} beats with {meta.get('qwenModel', 'Qwen3-TTS-1.7B')}!")
                            except Exception as exc:
                                print(f"[tts] Kaggle GPU unavailable ({exc}); trying next backend...")
                                remote_gpu_wavs = None

                if remote_gpu_wavs is None:
                    print("[tts] Remote GPU backends unavailable; falling back cleanly to local CPU Qwen3-TTS 0.6B...")
                    if meta.get("qwenModel", "").endswith("1.7B-Base"):
                        meta = {**meta, "qwenModel": "Qwen/Qwen3-TTS-12Hz-0.6B-Base"}

            if single_pass_wav is not None and single_pass_wav.exists():
                master_final_mp3(
                    single_pass_wav,
                    public_mp3,
                    apply_studio_eq=False,
                    denoise=False,
                    bg_music=bg_music,
                    bg_db=bg_db,
                    voice_clone=True,
                )
                total_dur = audio_duration(public_mp3)
                vp_qa = resolve_voice_prompt(ep_dir, meta)
                if vp_qa and vp_qa.exists() and vp_qa.suffix.lower() != ".safetensors":
                    run_voice_similarity_qa(vp_qa, public_mp3, slug)
                full_text = " ".join(b.get("narration", "") for b in beats_in)
                all_words = normalize_caption_words(align_words_whisper(single_pass_wav, full_text))
                counts = [max(1, len(b.get("narration", "").split())) for b in beats_in]
                total_counts = sum(counts)
                w_cursor = 0
                t_cursor = 0.0
                for idx, (b, cnt) in enumerate(zip(beats_in, counts)):
                    if idx == len(beats_in) - 1:
                        b_words = all_words[w_cursor:]
                    else:
                        take = max(1, int(round(len(all_words) * (cnt / total_counts))))
                        b_words = all_words[w_cursor : w_cursor + take]
                        w_cursor += take
                    b_start = 0.0 if idx == 0 else (b_words[0]["start"] if b_words else t_cursor)
                    b_end = (
                        total_dur
                        if idx == len(beats_in) - 1
                        else (b_words[-1]["end"] if b_words else b_start + total_dur * (cnt / total_counts))
                    )
                    t_cursor = b_end
                    beats_out.append(
                        {
                            **b,
                            "start": round(b_start, 4),
                            "speech_duration": round(max(0.1, b_end - b_start), 4),
                            "duration": round(max(0.1, b_end - b_start), 4),
                            "words": b_words,
                        }
                    )
            else:
                for idx, b in enumerate(beats_in):
                    narration = b["narration"]
                    gap = float(b.get("pause_after", 0.25))
                    if active_engine in ("qwen3", "fish") and remote_gpu_wavs is not None:
                        out_file = _compress_long_pauses(remote_gpu_wavs[idx])
                        words = align_words_whisper(out_file, narration)
                        last_end = words[-1]["end"] if words else 0.0
                    elif active_engine == "qwen3":
                        out_file = tmp / f"raw_{idx:02d}.wav"
                        words = synth_beat_qwen3(narration, ep_dir, meta, out_file)
                        last_end = words[-1]["end"] if words else 0.0
                    elif active_engine == "pocket":
                        out_file = tmp / f"raw_{idx:02d}.wav"
                        words = synth_beat_pocket(narration, ep_dir, meta, out_file)
                        last_end = words[-1]["end"] if words else 0.0
                    elif active_engine == "kokoro":
                        out_file = tmp / f"raw_{idx:02d}.wav"
                        k_voice = fallback_voice if engine == "auto" else voice
                        words = synth_beat_kokoro(narration, k_voice, lang_code, speed, out_file)
                        last_end = words[-1]["end"] if words else 0.0
                    else:
                        out_file = tmp / f"raw_{idx:02d}.mp3"
                        try:
                            words = await synth_beat_edge(narration, voice, rate, pitch, out_file)
                            last_end = words[-1]["end"] if words else 0.0
                        except Exception as exc:
                            if engine != "auto":
                                raise
                            print(f"[tts] edge-tts unavailable ({exc}); switching smoothly to Kokoro-82M ({fallback_voice})...")
                            active_engine = "kokoro"
                            out_file = tmp / f"raw_{idx:02d}.wav"
                            words = synth_beat_kokoro(narration, fallback_voice, lang_code, speed, out_file)
                            last_end = words[-1]["end"] if words else 0.0

                    raw_beat_words.append(words)
                    beat_items.append((out_file, last_end, gap))

                offsets, total_dur = concat_audio_sample_accurate(
                    beat_items,
                    public_mp3,
                    apply_studio_eq=(engine == "kokoro"),
                    bg_music=bg_music,
                    bg_db=bg_db,
                    voice_clone=(engine in ("pocket", "qwen3", "fish")),
                    pre_master=use_pre_master,
                )
                if engine in ("pocket", "qwen3", "fish"):
                    vp = resolve_voice_prompt(ep_dir, meta)
                    if vp and vp.exists() and vp.suffix.lower() != ".safetensors":
                        run_voice_similarity_qa(vp, public_mp3, slug)

                for idx, (b, words, (start_sec, speech_dur)) in enumerate(zip(beats_in, raw_beat_words, offsets)):
                    gap = float(b.get("pause_after", 0.25))
                    shifted = normalize_caption_words([
                        {"word": w["word"], "start": round(w["start"] + start_sec, 4), "end": round(w["end"] + start_sec, 4)}
                        for w in words
                    ])
                    all_words.extend(shifted)
                    beats_out.append(
                        {
                            **b,
                            "start": round(start_sec, 4),
                            "speech_duration": round(speech_dur, 4),
                            "duration": round(speech_dur + gap, 4),
                            "words": shifted,
                        }
                    )
    is_wide = meta.get("format", "short") == "wide"
    captions = group_captions(all_words, max_words=6 if is_wide else 3, max_chars=40 if is_wide else 24)

    render_data = {
        "slug": slug,
        "ttsHash": cur_hash,
        "ttsPreMastered": use_pre_master,
        "meta": meta,
        "audioSrc": f"/audio/{slug}.mp3",
        "totalDuration": round(total_dur, 4),
        "beats": beats_out,
        "captions": captions,
    }

    gen_dir.mkdir(parents=True, exist_ok=True)
    render_data_path.write_text(json.dumps(render_data, indent=2) + "\n", encoding="utf-8")

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    srt_path.write_text(build_srt(captions), encoding="utf-8")

    cache[slug] = cur_hash
    save_cache(cache)
    print(f"[tts] DONE: {slug} ({engine}) -> {total_dur:.2f}s | {public_mp3.relative_to(ROOT)}")


async def main() -> None:
    parser = argparse.ArgumentParser(description="Multi-engine TTS & audio sync for tinoc_videos")
    parser.add_argument("episode", help="Path to episode directory (e.g. episodes/cpp01-why-cpp-failed-better-c)")
    parser.add_argument("--force", action="store_true", help="Force regeneration even if cached")
    parser.add_argument("--engine", choices=["fish", "qwen3", "pocket", "kokoro", "audio", "edge"], default=None, help="Override meta.json engine")
    parser.add_argument("--audio", default=None, help="Path to custom .wav/.m4a/.mp3 voiceover (implies --engine audio)")
    parser.add_argument("--commercial-safe", action="store_true", help="Block non-commercial engines (edge, fish *-free models)")
    parser.add_argument("--pre-master", action="store_true", help="Apply full EQ/loudnorm inside tts.py (useful for voice_only standalone exports)")
    parser.add_argument("--compare-video", default=None, help="Compare a rendered MP4 audio track against reference voice and exit")
    args = parser.parse_args()

    ep_dir = Path(args.episode)
    if not ep_dir.is_absolute():
        ep_dir = ROOT / ep_dir
    if args.compare_video:
        meta = json.loads((ep_dir / "meta.json").read_text(encoding="utf-8"))
        vp = resolve_voice_prompt(ep_dir, meta)
        if vp is None or vp.suffix.lower() == ".safetensors":
            for vn in ("my_voice.wav", "my_voice.mp3", "my_voice.m4a", "my_voice.flac"):
                cand = ROOT / "voices" / vn
                if cand.exists():
                    vp = cand
                    break
        vid = Path(args.compare_video)
        if vp and vp.exists() and vid.exists():
            run_voice_similarity_qa(vp, vid, ep_dir.name, label="Final Rendered MP4")
        else:
            print(f"[tts] --compare-video skipped (ref={vp}, video={vid})")
        return
    engine = "audio" if args.audio and not args.engine else args.engine
    await process_episode(ep_dir, force=args.force, cli_engine=engine, cli_audio=args.audio, commercial_safe=args.commercial_safe, pre_master=args.pre_master)


if __name__ == "__main__":
    asyncio.run(main())
