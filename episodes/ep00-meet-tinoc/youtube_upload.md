# YouTube Upload Sheet — `ep00-meet-tinoc`

> **Note:** Standard YouTube Studio does **not** import a JSON/Markdown file to auto-fill fields (bulk metadata files are restricted to Enterprise Content Manager partners). Copy-paste each block below into YouTube Studio, or set your recurring links/category once under **YouTube Studio → Settings → Upload defaults**.

---

## 1. Video File & Cover Frame
- **Video file:** `output/ep00-meet-tinoc.mp4` (`1080×1920`, 9:16 vertical, 60fps, ~49s — automatically detected as a **YouTube Short**)
- **Subtitles / Captions (.srt):** *Skip uploading `.srt` to YouTube Studio* if you want clean visuals (your video already has word-synced burned-in captions), **or** upload `output/ep00-meet-tinoc.srt` as **English (United States)** if you want searchable/accessibility closed captions.
- **Cover / Thumbnail Frame (Mobile YouTube App):** Scrub to **`0:18`** (the red `COMPILER ERROR` diagnostic frame) or **`0:02`** (`Compiles to C11. Zero Hidden Allocations.`) — both have high contrast and clear text.

---

## 2. Title (≤ 100 chars; mobile-safe ~60 chars front-loaded)
```text
This C11 Language Runs in 11ms (Zero Hidden Allocations) #tinoc #shorts
```
*(Alternative A/B test title if you want pure curiosity:)*
```text
Why I Built a C11 Language With Zero Hidden Allocations #tinoc #shorts
```

---

## 3. Description (Copy-Paste Verbatim)
```text
Meet Tinoc (beta-v1.0-p1): a procedural systems language that compiles to clean C11/C23, ships with a builtin libtcc JIT, catches null references at compile time, and gives you explicit allocators with defer.

Important Links:
- Official Tinoc Compiler & Docs: https://github.com/tinoc-lang/tinoc
- The Tinoc Programming Book (70 Shorts Series): https://github.com/tinoc-lang/tinoc

All code & diagnostics verified against the real tinoc beta-v1.0-p1 compiler.
Follow for EP 01 tomorrow: Chapter 1 — Your First Tinoc Program!

#tinoc #programming #coding #systemsprogramming #clang #rustlang #zig #compilers #shorts
```

---

## 4. Tags (Copy-Paste Into YouTube Studio "Tags" Box)
```text
tinoc, tinoc language, programming, systems programming, c programming, c11, rust, zig, compiler, low level programming, coding shorts, learn programming, memory management, libtcc
```

---

## 5. Exact YouTube Studio Settings
- **Audience:** `No, it's not made for kids`
- **Altered / Synthetic Content:** `No` (screen-recorded/rendered code tutorial with voiceover narration does **not** require the realistic altered-media disclosure)
- **Category:** `Science & Technology` (API `categoryId`: `28`)
- **Video Language:** `English (United States)` (or `English`)
- **Caption Certification:** `This content has never aired on television in the U.S.`
- **Allow Embedding:** `Checked`
- **Publish to Subscriptions Feed & Notify Subscribers:** `Checked`
- **Shorts Remixing:** `Allow video and audio remixing` (recommended for Shorts discovery)
- **Comments:** `On` (Hold potentially inappropriate comments for review)
- **Playlist:** Add to **`The Tinoc Programming Book (70 Shorts)`** (create this playlist on your first upload!)
- **Related Video (Shorts Feed Funnel):** Once **EP 01** or a long-form Tinoc video is live, link it here to drive viewers to the next episode.

---

## 6. Pinned First Comment (Post Right After Publishing)
```text
Full source code, compiler binaries, and all 35 chapters of The Tinoc Programming Book are free on GitHub:
https://github.com/tinoc-lang/tinoc

Drop a comment if you want EP 01 (Chapter 1: Hello World & Setup) tomorrow!
```

---

## 7. Best Upload Timing & First-Hour Checklist
- **Best Posting Window (IST, global dev audience):** **6:30 PM – 9:30 PM IST** (hits India evening + Europe afternoon + US East morning).
- **Upload as `Unlisted` first** if you want to double-check audio/captions on your phone, then switch to **`Public`** once YouTube finishes HD processing (~2 minutes).
