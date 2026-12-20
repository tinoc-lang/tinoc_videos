# Your Cloned Voice Reference

Drop your clean 10–25 second voice sample in this folder as one of:
- `voices/my_voice.mp3` (recommended — works with your MiniMax 15.6s clip)
- `voices/my_voice.wav` (uncompressed PCM WAV)
- `voices/my_voice.m4a` or `voices/my_voice.flac`
- `voices/my_voice.safetensors` (pre-exported Pocket TTS voice state)

## How it works on GitHub Actions CI
1. On the first run, `scripts/tts.py` automatically cleans your reference clip (70 Hz highpass, mild denoise, -16 LUFS, 24 kHz mono), clones your voice with Kyutai Pocket TTS on CPU, and caches the `.safetensors` voice state in `.cache/`.
2. Every future episode with `"engine": "pocket"` in `meta.json` automatically uses your voice.
3. Updating `voices/my_voice.*` and pushing to `main` automatically re-queues only episodes using `"engine": "pocket"`.
