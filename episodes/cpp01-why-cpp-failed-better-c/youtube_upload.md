# YouTube Upload Kit — Video #1

## Title Options
- **Primary Title:** `Why C++ Failed to Become a 'Better C'`
- **A/B Test Title:** `Why Linux Still Refuses C++ (In 3 Minutes)`
- **Backup Curiosity Title:** `Why a = b; Isn't Simple in C++`

## Thumbnail Spec (Minimal `rats159` Style, 1280×720, Zero Watermark)
- **Primary (`cpp01_thumbnail_minimal.png`):**
  - Background: Flat matte charcoal `#16161A` (matches video canvas exactly)
  - Font: `Roboto Mono Bold` (centered, 128pt)
  - Text: `C++ is not` / `a "better C"` (`not` in coral red `#E06C65`, rest `#F0F0F2`)
- **A/B Test Variant (`cpp01_thumbnail_ab_variant.png`):**
  - Same `#16161A` flat charcoal + `Roboto Mono Bold`
  - Text: `a = b;` / `can crash` (`a = b;` in `#5B8DEF` blue, `crash` in `#E06C65` coral red)
- **Rule:** Maximum 2 short lines, zero borders/badges/watermarks, instant legibility on mobile feeds.

## Description (Exact SRT-Synced Chapters)
```text
One line of code: `a = b;`.
In C, it copies a few bytes.
In C++, it can allocate heap memory, lock a mutex, run hidden logic, and throw an exception.

In under 4 minutes, we break down the three architectural decisions that kept C++ from ever replacing C as a simple systems language:

00:00 The 1-Line Illusion (`a = b;`)
00:40 1. Hidden Control Flow
01:29 2. The Header Copy-Paste Tax
02:12 3. No Stable ABI
02:57 A Language of Subsets (C++26)
03:31 Up Next

If you write C, C++, Rust, or Zig, which C++ feature does your team ban first? Drop it below.
```

## Pinned Comment
> Be honest: if you work on a C++ codebase, which features are banned in your style guide (`-fno-exceptions`, `-fno-rtti`, no STL, no `iostream`)?

## Tags
```text
c++, c programming, why c++ failed, systems programming, compilers, c++ abi, cpp26, hidden control flow, low level programming, software engineering
```

## YouTube Studio Desktop Site — Step-by-Step Optimization Checklist
1. **Upload Video:** Open `studio.youtube.com` (desktop view) → **Create → Upload videos** → select `cpp01-why-cpp-failed-better-c.mp4` (1080p 60fps).
2. **Details Tab:**
   - Paste **Primary Title** (`Why C++ Failed to Become a 'Better C'`).
   - Paste the exact **Description** above (verify `00:00` starts the chapter list so YouTube enables automatic video chapters).
   - **Thumbnails → Test & Compare:** Upload both `cpp01_thumbnail_minimal.png` and `cpp01_thumbnail_ab_variant.png` so YouTube measures watch-time share and picks the winner automatically.
   - **Playlist:** Add to a dedicated series playlist (e.g., `Systems Programming Explained`).
   - **Audience:** Select **No, it's not made for kids**.
   - **Show More:**
     - **Altered Content:** Select **No** (animated code/typography explainer, no realistic synthetic humans/events).
     - **Tags:** Paste the tag list above.
     - **Language & Caption Certification:** Video language = **English (United States)**.
     - **Category:** **Science & Technology**.
     - **Comments:** Allow all comments (or Hold potentially inappropriate for review), sorted by **Top**.
3. **Video Elements Tab:**
   - **Add Subtitles:** Click **Add → Upload file → With timing** → upload `cpp01-why-cpp-failed-better-c.srt` (exact synced tokens: `C++`, `ABI`, `RAII`, `_Z3addii`, `.cpp`, `SQLite`).
   - **Add End Screen (CRITICAL — match video layout):**
     - Start end screen at **`03:39`** (last ~10 seconds).
     - Place **1 Video Element (Best for viewer / Next video)** on the **LEFT** side (right above `← Watch next` so it never covers the Python teaser box on the right!).
     - Optional: place **Subscribe circle** in the bottom-left corner next to `← Watch next`.
   - **Add Cards (Optional):** Add 1 info card at **`02:57`** pointing to your playlist or channel video.
4. **Checks Tab:** Wait for copyright and ad-suitability checks to turn green.
5. **Visibility Tab:**
   - Set **Unlisted** first for 5 minutes to confirm 1080p60 finished processing, chapters show on the scrub bar, subtitles load cleanly, and the left end-screen card does not overlap the Python teaser box.
   - Switch to **Public** (or **Schedule** for peak dev browsing: `9:00–11:00 AM EST` / `6:30–8:30 PM IST` Tue–Thu).
6. **Immediately After Publishing:**
   - Post the **Pinned Comment** from above and **Pin** it + **Heart** your first 5–10 real replies to boost early discussion.
7. **First 24–48 Hours Review (Analytics):**
   - If **CTR < 4.5%** after 1,000 impressions, swap to the **A/B Test Title** (`Why Linux Still Refuses C++ (In 3 Minutes)`).
   - Check the **Audience Retention** dip graph at `0:00–0:30` and `0:40` to fine-tune the pacing of Video #2.
