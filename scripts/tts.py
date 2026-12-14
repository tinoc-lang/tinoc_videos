#!/usr/bin/env python3
"""
Generate YouTube-ready voiceover MP3, word-level timings, SRT captions,
and Revideo render_data.json from an episode's script.json + meta.json.

Works natively in Android Termux, Linux, macOS, Windows, and GitHub Actions.
Uses SHA-256 caching so unchanged episodes skip in milliseconds.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE_FILE = ROOT / ".cache" / "tts_hashes.json"
PUBLIC_AUDIO_DIR = ROOT / "public" / "audio"
OUTPUT_DIR = ROOT / "output"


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


def probe_duration(mp3_path: Path) -> float:
    """Return exact audio duration in seconds via ffprobe."""
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        str(mp3_path),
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



# 1-to-1 phonetic respellings so edge-tts pronounces Tinoc & tech terms cleanly
# while captions and .srt subtitles keep the exact original spelling.
SPOKEN_REPLACEMENTS = [
    ("Tinoc's", "Tinawk's"),
    ("tinoc's", "tinawk's"),
    ("Tinoc", "Tinawk"),
    ("tinoc", "tinawk"),
]

CAPTION_RESTORE = {
    "tinawk": "Tinoc",
    "tinawk's": "Tinoc's",
    "tinawk.": "Tinoc.",
    "tinawk,": "Tinoc,",
    "tinawk!": "Tinoc!",
    "tinawk?": "Tinoc?",
}


def apply_spoken_fixes(text: str) -> str:
    for src, dst in SPOKEN_REPLACEMENTS:
        text = text.replace(src, dst)
    return text


def restore_caption_word(word: str) -> str:
    return CAPTION_RESTORE.get(word.lower(), word)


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


def group_captions(words: list[dict], max_words: int = 3) -> list[dict]:
    """Group words into punchy 2-3 word Shorts caption chunks for high readability."""
    chunks: list[dict] = []
    buf: list[dict] = []
    for w in words:
        buf.append(w)
        ends_sentence = w["word"].endswith((".", "!", "?", ":", ";"))
        if len(buf) >= max_words or ends_sentence:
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


def concat_audio_with_gaps(
    beat_files: list[tuple[Path, float]], final_mp3: Path
) -> list[tuple[float, float]]:
    """Concatenate beat MP3s with crisp short pauses and normalize loudness for YouTube."""
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        raise RuntimeError("ffmpeg and ffprobe are required. Run ./scripts/termux_setup.sh")

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        concat_list = tmp / "list.txt"
        entries: list[str] = []
        offsets: list[tuple[float, float]] = []
        cursor = 0.0

        for idx, (mp3, gap) in enumerate(beat_files):
            # Trim leading/trailing silence slightly for crisp high-retention pacing
            trimmed = tmp / f"beat_{idx:02d}.mp3"
            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-v",
                    "error",
                    "-i",
                    str(mp3),
                    "-af",
                    "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.04,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse",
                    "-ar",
                    "44100",
                    "-ac",
                    "1",
                    "-b:a",
                    "128k",
                    str(trimmed),
                ],
                check=True,
            )
            dur = probe_duration(trimmed)
            offsets.append((cursor, dur))
            entries.append(f"file '{trimmed.as_posix()}'")
            cursor += dur

            if gap > 0.01:
                sil = tmp / f"gap_{idx:02d}.mp3"
                subprocess.run(
                    [
                        "ffmpeg",
                        "-y",
                        "-v",
                        "error",
                        "-f",
                        "lavfi",
                        "-i",
                        "anullsrc=r=44100:cl=mono",
                        "-t",
                        f"{gap:.3f}",
                        "-b:a",
                        "128k",
                        str(sil),
                    ],
                    check=True,
                )
                entries.append(f"file '{sil.as_posix()}'")
                cursor += gap

        concat_list.write_text("\n".join(entries) + "\n", encoding="utf-8")
        final_mp3.parent.mkdir(parents=True, exist_ok=True)
        # Concatenate and normalize to YouTube -14 LUFS loudness standard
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
                "-af",
                "loudnorm=I=-14:TP=-1.5:LRA=11",
                "-ar",
                "44100",
                "-ac",
                "1",
                "-b:a",
                "160k",
                str(final_mp3),
            ],
            check=True,
        )
        return offsets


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

    cur_hash = sha256_files([meta_path, script_path])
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
    rate = meta.get("rate", "+8%")
    pitch = meta.get("pitch", "+0Hz")
    beats = script.get("beats", [])
    if not beats:
        raise ValueError(f"No beats found in {script_path}")

    print(f"[tts] Synthesizing {len(beats)} beats for {slug} ({voice}, rate={rate})...")
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        beat_files: list[tuple[Path, float]] = []
        raw_words_per_beat: list[list[dict]] = []

        for idx, beat in enumerate(beats):
            out_mp3 = tmp / f"raw_{idx:02d}.mp3"
            words = await synth_beat(beat["narration"], voice, rate, pitch, out_mp3)
            gap = float(beat.get("pause_after", 0.14 if idx < len(beats) - 1 else 0.35))
            beat_files.append((out_mp3, gap))
            raw_words_per_beat.append(words)

        offsets = concat_audio_with_gaps(beat_files, public_mp3)

    total_duration = probe_duration(public_mp3)
    all_words: list[dict] = []
    timed_beats: list[dict] = []

    for idx, beat in enumerate(beats):
        start_sec, dur_sec = offsets[idx]
        gap = float(beat.get("pause_after", 0.14 if idx < len(beats) - 1 else 0.35))
        beat_words = []
        for w in raw_words_per_beat[idx]:
            ws = round(start_sec + min(w["start"], dur_sec), 4)
            we = round(start_sec + min(w["end"], dur_sec), 4)
            if we <= ws:
                we = round(ws + 0.08, 4)
            entry = {"word": w["word"], "start": ws, "end": we}
            beat_words.append(entry)
            all_words.append(entry)

        timed_beats.append(
            {
                **beat,
                "start": round(start_sec, 4),
                "duration": round(dur_sec + gap, 4),
                "speech_duration": round(dur_sec, 4),
                "words": beat_words,
            }
        )

    caption_chunks = group_captions(all_words, max_words=3)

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
        f"[tts] OK: {slug} -> {total_duration:.2f}s | {len(caption_chunks)} captions | "
        f"{public_mp3.relative_to(ROOT)} & {srt_path.relative_to(ROOT)}"
    )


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
