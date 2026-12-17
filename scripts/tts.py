#!/usr/bin/env python3
"""
Generate YouTube-ready voiceover MP3, sample-accurate word-level timings,
SRT captions, and Revideo render_data.json from script.json + meta.json.

Sync architecture (zero-drift):
  1. Synthesize each beat with edge-tts (WordBoundary enabled).
  2. Convert each beat to uncompressed 48 kHz mono PCM WAV WITHOUT trimming
     leading audio (so edge-tts WordBoundary timestamps stay 100% exact).
  3. Only trim excessive trailing silence past (last_word.end + 0.12s).
  4. Concatenate all beats + exact PCM silent gaps in WAV (zero MP3 priming
     drift between beats), then apply single-pass YouTube -14 LUFS loudnorm
     and encode final MP3.
"""

from __future__ import annotations

import asyncio
import hashlib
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


def sha256_files(paths: list[Path]) -> str:
    h = hashlib.sha256()
    for p in paths:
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
    """Return exact sample-accurate duration of a PCM WAV file in seconds."""
    with wave.open(str(wav_path), "rb") as wf:
        return wf.getnframes() / float(wf.getframerate())


def probe_duration(audio_path: Path) -> float:
    """Return exact audio duration in seconds via ffprobe."""
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        str(audio_path),
    ]
    out = subprocess.check_output(cmd, text=True).strip()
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


# Word-boundary phonetic respellings so edge-tts pronounces Tinoc & keywords cleanly
# while captions and .srt subtitles restore the exact original spelling.
SPOKEN_REPLACEMENTS = [
    (r"\bTinoc's\b", "Tinawk's"),
    (r"\btinoc's\b", "tinawk's"),
    (r"\bTinoc\b", "Tinawk"),
    (r"\btinoc\b", "tinawk"),
    # Keywords & tools (word-boundary safe: leaves mutable / immutability intact)
    (r"\bmut\b", "mute"),
    (r"\bTermux\b", "Ter-mucks"),
    (r"\bMAX PLAYERS\b", "max players"),
    # Built-in @ intrinsics
    (r"\bat bit cast\b", "at-bit-cast"),
    (r"\bat size of\b", "at-size-of"),
    (r"\bat align of\b", "at-align-of"),
    (r"\bat cast\b", "at-cast"),
    # Fixed-width & pointer-sized types
    (r"\bi(8|16|32|64)\b", r"eye-\1"),
    (r"\bu(8|16|32|64)\b", r"you-\1"),
    (r"\bf(32|64)\b", r"eff-\1"),
    (r"\bu-?size\b", "you-size"),
    (r"\bi-?size\b", "eye-size"),
    # Letter-name guard so "letter A," doesn't reduce to schwa
    (r"\bletter A\b", "letter Ay"),
]

CAPTION_RESTORE = {
    "tinawk": "Tinoc",
    "tinawk's": "Tinoc's",
    "mute": "mut",
    "ter-mucks": "Termux",
    "s-t-r": "str",
    "at-bit-cast": "@bit_cast",
    "at-size-of": "@size_of",
    "at-align-of": "@align_of",
    "at-cast": "@cast",
    "eye-8": "i8",
    "eye-16": "i16",
    "eye-32": "i32",
    "eye-64": "i64",
    "you-8": "u8",
    "you-16": "u16",
    "you-32": "u32",
    "you-64": "u64",
    "eff-32": "f32",
    "eff-64": "f64",
    "you-size": "usize",
    "eye-size": "isize",
    "ay": "A",
    "l-s-p": "LSP",
    "c-l-i": "CLI",
    "lib-t-c-c": "libtcc",
    "j-i-t": "JIT",
    "dot-t-n-c": ".tnc",
    "i-o": "IO",
    "c-c": "--cc",
}


def apply_spoken_fixes(text: str) -> str:
    for pattern, dst in SPOKEN_REPLACEMENTS:
        text = re.sub(pattern, dst, text)
    return text


def restore_caption_word(word: str) -> str:
    m = re.match(r"^([^A-Za-z0-9]*)([A-Za-z0-9'-]+)([^A-Za-z0-9]*)$", word)
    if not m:
        return CAPTION_RESTORE.get(word.lower(), word)
    lead, core, trail = m.groups()
    restored = CAPTION_RESTORE.get(core.lower())
    return f"{lead}{restored}{trail}" if restored is not None else word


async def synth_beat(
    text: str, voice: str, rate: str, pitch: str, out_mp3: Path
) -> list[dict]:
    """Synthesize a single beat with automatic retries and fallback voice."""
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


def normalize_caption_words(words: list[dict]) -> list[dict]:
    """Merge spoken workarounds like 'C' + 'eleven' back into 'C11' for clean captions."""
    out: list[dict] = []
    i = 0
    while i < len(words):
        if (
            i + 1 < len(words)
            and words[i]["word"] == "C"
            and words[i + 1]["word"].lower().rstrip(".,!?") == "eleven"
        ):
            punct = words[i + 1]["word"][len("eleven"):]
            out.append({
                "word": "C11" + punct,
                "start": words[i]["start"],
                "end": words[i + 1]["end"],
            })
            i += 2
            continue
        if (
            i + 1 < len(words)
            and words[i]["word"].lower() == "dash"
            and words[i + 1]["word"].lower().rstrip(".,!?") == "q"
        ):
            punct = words[i + 1]["word"][1:]
            out.append({
                "word": "-q" + punct,
                "start": words[i]["start"],
                "end": words[i + 1]["end"],
            })
            i += 2
            continue
        out.append(words[i])
        i += 1
    return out


def group_captions(words: list[dict], max_words: int = 3, max_chars: int = 24) -> list[dict]:
    """Group words into crisp 2-3 word Shorts caption phrases with zero overlap."""
    words = normalize_caption_words(words)
    chunks: list[dict] = []
    buf: list[dict] = []
    for w in words:
        cand_len = len(" ".join(x["word"] for x in buf + [w]))
        if buf and (len(buf) >= max_words or cand_len > max_chars):
            chunks.append(
                {
                    "text": " ".join(x["word"] for x in buf),
                    "start": buf[0]["start"],
                    "end": buf[-1]["end"],
                    "words": buf,
                }
            )
            buf = []
        buf.append(w)
        if w["word"].endswith((".", "!", "?", ":", ";")):
            chunks.append(
                {
                    "text": " ".join(x["word"] for x in buf),
                    "start": buf[0]["start"],
                    "end": buf[-1]["end"],
                    "words": buf,
                }
            )
            buf = []
    if buf:
        chunks.append(
            {
                "text": " ".join(x["word"] for x in buf),
                "start": buf[0]["start"],
                "end": buf[-1]["end"],
                "words": buf,
            }
        )
    return chunks


def build_srt(chunks: list[dict]) -> str:
    lines: list[str] = []
    for i, c in enumerate(chunks, 1):
        lines.append(str(i))
        lines.append(f"{fmt_srt_time(c['start'])} --> {fmt_srt_time(c['end'])}")
        lines.append(c["text"])
        lines.append("")
    return "\n".join(lines)


def concat_audio_sample_accurate(
    beat_items: list[tuple[Path, float, float]], final_mp3: Path
) -> tuple[list[tuple[float, float]], float]:
    """
    Concatenate beats in uncompressed 48 kHz mono PCM WAV so timestamps are
    100% sample-accurate (no leading silence removal, no MP3 frame drift).

    beat_items: list of (raw_mp3_path, last_word_end_sec, pause_after_sec)
    Returns: ([(beat_start_sec, beat_speech_dur_sec), ...], total_pcm_duration)
    """
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        raise RuntimeError("ffmpeg and ffprobe are required. Run ./scripts/termux_setup.sh")

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        concat_list = tmp / "list.txt"
        entries: list[str] = []
        offsets: list[tuple[float, float]] = []
        cursor = 0.0

        for idx, (mp3, last_word_end, gap) in enumerate(beat_items):
            wav_path = tmp / f"beat_{idx:02d}.wav"
            # Decode raw edge-tts MP3 to 48kHz mono PCM WITHOUT cutting the start.
            # Only trim trailing silence beyond last_word_end + 0.14s.
            cmd = [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-i",
                str(mp3),
                "-ar",
                str(SAMPLE_RATE),
                "-ac",
                "1",
                "-c:a",
                "pcm_s16le",
            ]
            if last_word_end > 0.0:
                cmd += ["-t", f"{last_word_end + 0.14:.4f}"]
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
                actual_gap = num_samples / float(SAMPLE_RATE)
                entries.append(f"file '{sil_wav.as_posix()}'")
                cursor += actual_gap

        concat_list.write_text("\n".join(entries) + "\n", encoding="utf-8")
        merged_wav = tmp / "merged.wav"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-f",
                "concat",
                "-safe",
                "0",
                "-i",
                str(concat_list),
                "-c",
                "copy",
                str(merged_wav),
            ],
            check=True,
        )

        final_mp3.parent.mkdir(parents=True, exist_ok=True)
        # Single-pass YouTube -14 LUFS loudness normalization & final encode
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-i",
                str(merged_wav),
                "-af",
                "loudnorm=I=-14:TP=-1.5:LRA=11",
                "-ar",
                str(SAMPLE_RATE),
                "-ac",
                "1",
                "-b:a",
                "192k",
                str(final_mp3),
            ],
            check=True,
        )
        return offsets, cursor


async def process_episode(ep_dir: Path, force: bool = False) -> None:
    slug = ep_dir.name
    meta_path = ep_dir / "meta.json"
    script_path = ep_dir / "script.json"
    if not meta_path.exists() or not script_path.exists():
        raise FileNotFoundError(f"Missing meta.json or script.json in {ep_dir}")

    gen_dir = ep_dir / "generated"
    render_data_path = gen_dir / "render_data.json"
    public_mp3 = PUBLIC_AUDIO_DIR / f"{slug}.mp3"
    srt_path = OUTPUT_DIR / f"{slug}.srt"

    # Bump version salt when sync algorithm changes so stale caches refresh
    cur_hash = hashlib.sha256(
        b"sync-v2:" + sha256_files([meta_path, script_path]).encode("utf-8")
    ).hexdigest()
    cache = load_cache()
    embedded_hash = None
    if render_data_path.exists():
        try:
            embedded_hash = json.loads(render_data_path.read_text(encoding="utf-8")).get("sourceHash")
        except Exception:
            embedded_hash = None

    if (
        not force
        and (embedded_hash == cur_hash or cache.get(slug) == cur_hash)
        and render_data_path.exists()
        and public_mp3.exists()
    ):
        if not srt_path.exists():
            rd = json.loads(render_data_path.read_text(encoding="utf-8"))
            srt_path.parent.mkdir(parents=True, exist_ok=True)
            srt_path.write_text(build_srt(rd.get("captions", [])), encoding="utf-8")
        print(f"[tts] SKIP (cached): {slug}")
        return

    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    script = json.loads(script_path.read_text(encoding="utf-8"))
    voice = meta.get("voice", "en-US-AndrewNeural")
    rate = meta.get("rate", "+10%")
    pitch = meta.get("pitch", "+0Hz")
    beats = script.get("beats", [])
    if not beats:
        raise ValueError(f"No beats found in {script_path}")

    print(f"[tts] Synthesizing {len(beats)} beats for {slug} ({voice}, rate={rate})...")
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        beat_items: list[tuple[Path, float, float]] = []
        raw_words_per_beat: list[list[dict]] = []

        for idx, beat in enumerate(beats):
            out_mp3 = tmp / f"raw_{idx:02d}.mp3"
            words = await synth_beat((beat.get("narration") or beat.get("voiceover", "")), voice, rate, pitch, out_mp3)
            last_end = words[-1]["end"] if words else 0.0
            gap = float(beat.get("pause_after", 0.16 if idx < len(beats) - 1 else 0.40))
            beat_items.append((out_mp3, last_end, gap))
            raw_words_per_beat.append(words)

        offsets, total_pcm_dur = concat_audio_sample_accurate(beat_items, public_mp3)

    total_duration = max(total_pcm_dur, probe_duration(public_mp3))
    all_words: list[dict] = []
    timed_beats: list[dict] = []

    for idx, beat in enumerate(beats):
        start_sec, dur_sec = offsets[idx]
        gap = float(beat.get("pause_after", 0.16 if idx < len(beats) - 1 else 0.40))
        beat_words = []
        for w in raw_words_per_beat[idx]:
            ws = round(start_sec + min(w["start"], dur_sec), 4)
            we = round(start_sec + min(w["end"], dur_sec), 4)
            if we <= ws:
                we = round(ws + 0.08, 4)
            entry = {"word": w["word"], "start": ws, "end": we}
            beat_words.append(entry)
            all_words.append(entry)

        next_start = offsets[idx + 1][0] if idx + 1 < len(offsets) else total_duration
        timed_beats.append(
            {
                **beat,
                "start": round(start_sec, 4),
                "duration": round(next_start - start_sec, 4),
                "speech_duration": round(dur_sec, 4),
                "words": beat_words,
            }
        )

    caption_chunks = group_captions(all_words, max_words=3, max_chars=24)

    gen_dir.mkdir(parents=True, exist_ok=True)
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    render_data = {
        "slug": slug,
        "sourceHash": cur_hash,
        "meta": meta,
        "audioSrc": f"/audio/{slug}.mp3",
        "totalDuration": round(total_duration, 4),
        "beats": timed_beats,
        "captions": caption_chunks,
    }
    render_data_path.write_text(json.dumps(render_data, indent=2) + "\n", encoding="utf-8")
    srt_path.write_text(build_srt(caption_chunks), encoding="utf-8")

    cache[slug] = cur_hash
    save_cache(cache)
    print(
        f"[tts] OK: {slug} -> {total_duration:.2f}s | {len(all_words)} words | "
        f"{len(caption_chunks)} captions | {public_mp3.relative_to(ROOT)}"
    )
    export_script = ROOT / "scripts" / "export_youtube_pack.py"
    if export_script.exists():
        subprocess.run([sys.executable, str(export_script), str(ep_dir)], check=False)


def main() -> None:
    args = sys.argv[1:]
    force = "--force" in args
    targets = [a for a in args if not a.startswith("--")]
    if not targets:
        print("Usage: python3 scripts/tts.py episodes/<slug> [--force]")
        sys.exit(1)

    for t in targets:
        ep_dir = Path(t)
        if not ep_dir.is_absolute():
            ep_dir = ROOT / ep_dir
        asyncio.run(process_episode(ep_dir, force=force))


if __name__ == "__main__":
    main()
