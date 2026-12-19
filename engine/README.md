# staticframe

Zero-Chromium Rust native programmatic video engine (`tiny-skia` + `cosmic-text` + FFmpeg raw RGBA pipe), built inside `tinoc_videos/engine/` and designed to extract cleanly via:

```bash
git subtree split --prefix=tinoc_videos/engine -b staticframe-public
```

## Phase 1 Crates

- **`staticframe-core`** — `Canvas` trait, `TinySkiaBackend` (with reusable scratch `Pixmap` opacity layers), bundled fonts via `cosmic-text 0.19` (zero OS font scan), exact premultiplied RGBA `SourceOver` glyph blitting, O(1) analytical spring & easing curves, `FrameClock`, and `RenderData` serde schema matching `src/shared/types.ts`.
- **`staticframe-ffmpeg`** — Deadlock-free `stdin` `BufWriter` + background `stderr` drain thread, verified `draft` / `youtube_1080` / `master_10bit` BT.709 + `-sws_dither ed` + `aq-mode=3` profiles, and automated `ffprobe` + `#16161A` `signalstats` QA verifier.
- **`staticframe-cli`** — `staticframe render | frame | qa | info`.

## Quick Start

```bash
# Run unit tests
cargo test

# Build release binary (optional on x86-64 CI: RUSTFLAGS="-Ctarget-cpu=haswell")
cargo build --release

# Instant single-frame PNG preview (bypasses FFmpeg)
./target/release/staticframe frame --at 4.5 --out /tmp/preview.png

# Render 10s 1920x1080@60fps minimal dark-canvas demo with automated QA gate
./target/release/staticframe render --out /tmp/demo.mp4 --profile youtube --duration 10 --qa

# Verify an existing MP4's color tags & #16161A uniformity
./target/release/staticframe qa --input /tmp/demo.mp4 --profile youtube
```

## Roadmap

- **Phase 1 (Done):** Deterministic frame core, bundled fonts, scratch-`Pixmap` opacity, deadlock-free FFmpeg pipe, BT.709/AQ-3 profiles, automated QA gate.
- **Phase 2:** `taffy` Flexbox layout, `SafeArea` (`16:9` & `9:16`), `--contact-sheet`, `render_data.json` word-synced scenes.
- **Phase 3:** `syntect` (`default-fancy`) + `similar` Patience diff 2D sliding token code morphing.
- **Phase 4:** Bounded `rayon` worker pool + GitHub Actions CI + 30s vertical `cpp01` Promo Short.
