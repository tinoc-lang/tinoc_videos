# YouTube Upload Kit — StaticCast | Video #1

* **Channel:** `StaticCast` (`@staticcast` / `@staticcastdev`)

* **Branding Assets:** `staticcast_logo_800x800.png` (Profile) + `staticcast_banner_2560x1440.png` (Banner)

* **Video File:** `cpp01-why-cpp-failed-better-c.mp4` (1920×1080 @ 60fps, `3:50`)

* **Subtitles File:** `cpp01-why-cpp-failed-better-c.srt` *(114 cues, 0 leaks, <= 42 chars/line)*

## Title Options (A/B & Swap Plan)

* **Primary Title (Launch):** `Why C++ Failed to Become a 'Better C'`

* **Swap Title #1 (if CTR < 4.5% after 1,000 impressions):** `Why Linux Still Refuses C++ (In 3 Minutes)`

* **Swap Title #2 (evergreen search/curiosity):** `Why a = b; Isn't Simple in C++`

## Thumbnails (`cpp01_thumbnails_pack.zip` — 1280×720, Minimal `rats159` Style, Zero Watermark)

Upload all 3 via **YouTube Studio → Details → Thumbnail → Test & Compare**:

1. **Slot #1 (Primary):** `thumb_1_cpp_not_better_c.png` — `C++ is not` / `a "better C"` (`not` in `#E06C65` coral red)

2. **Slot #2 (Rivalry):** `thumb_2_c_vs_cpp.png` — `C vs C++` (`#4DA6FF` sky blue & `#E5B567` warm amber)

3. **Slot #3 (Code Hook):** `thumb_3_a_equals_b_lies.png` — `a = b;` / `is a lie` (`#4DA6FF` blue & `#E06C65` coral red)

## Description (Copy-Paste — SEO First 2 Lines + Exact Chapters)

```
Why did C++ fail to replace C as a "better C"? Start with one line of code: `a = b;`.
In C, it copies a few bytes. In C++, it can allocate heap memory, lock a mutex, run hidden logic, and throw an exception.

In under 4 minutes, we break down the three architectural decisions in C++ compilers, headers, and ABI design that explain why Linux, Git, SQLite, and Python still choose plain C:

00:00 The 1-Line Illusion (`a = b;`)
00:42 1. Hidden Control Flow
01:30 2. The Header Copy-Paste Tax
02:14 3. No Stable ABI
02:58 A Language of Subsets (C++26)
03:31 Why C++ Still Wins

If you write C, C++, Rust, or Zig, which C++ feature does your team ban first? Drop it below.

#cplusplus #cprogramming #systemsprogramming

```

## Pinned Comment (Post Immediately After Publishing)

> Be honest: if you work on a C++ codebase, which features are banned in your style guide (`-fno-exceptions`, `-fno-rtti`, no STL, no `iostream`)?

## Tags (Copy-Paste)

```
c++, c programming, c vs c++, why c++ failed, systems programming, compilers, c++ abi, cpp26, hidden control flow, header files, name mangling, low level programming, software engineering

```

## Playlist Setup (For Evergreen Session Time)

* **Playlist Name:** `Systems Programming Explained`

* **Playlist Description:** `Short, minimal breakdowns of how C, C++, Rust, Python, compilers, and low-level systems actually work under the hood—no fluff, just real code.`

## YouTube Studio Desktop Site — Complete Upload Checklist

1. **Upload:** Open `studio.youtube.com` (desktop view) → **Create → Upload videos** → select `cpp01-why-cpp-failed-better-c.mp4`.

2. **Details Tab:**

   * Paste **Primary Title** (`Why C++ Failed to Become a 'Better C'`).

   * Paste the exact **Description** above (starts with `00:00` so YouTube activates chapters; limit to the 3 hashtags included).

   * **Thumbnail → Test & Compare:** Upload all 3 PNGs from `cpp01_thumbnails_pack.zip` (`thumb_1_cpp_not_better_c.png` in Slot #1).

   * **Playlist:** Add to `Systems Programming Explained`.

   * **Audience:** Select **No, it's not made for kids**.

   * **Show More:**

     * **Altered Content:** **No** (minimal code/typography explainer, no synthetic humans/events).

     * **Tags:** Paste the tag list above.

     * **Video Language:** **English (United States)**.

     * **Caption Certification:** Leave as `None`.

     * **Category:** **Science & Technology**.

     * **Comments:** Allow all comments, sorted by **Top**.

3. **Video Elements Tab:**

   * **Subtitles:** Click **Add → Upload file → With timing** → upload `cpp01-why-cpp-failed-better-c.srt`.

   * **End Screen:** Start at **`03:43`** (never earlier, so it clears the closing sentence at `03:41`). Place **1 Video Element** on the **LEFT** directly above `← Watch next` so the right-side Python teaser stays uncovered.

   * **Info Card (Optional):** Add 1 card at **`02:58`** linking to the `Systems Programming Explained` playlist (or Video #2 once live).

4. **Checks Tab:** Wait for copyright and ad-suitability checks to turn green.

5. **Visibility Tab:**

   * Publish as **Unlisted** first for 5 minutes: confirm 1080p60 playback, chapters on the scrub bar, `.srt` captions, and left-side end-screen placement.

   * Switch to **Public** (or **Schedule** for `9:00–11:00 AM EST` / `7:30–9:30 PM IST` Tue–Thu).

6. **First 6 Hours After Publish:**

   * Post & **Pin** the Pinned Comment above.

   * Reply thoughtfully to the first 10–15 technical comments (especially polite C++ defenders—nuanced debate drives Suggested reach).

   * If you share externally (e.g., X/Twitter, dev Discord, Mastodon, Hacker News "Show HN" style), post the technical thesis + 1 screenshot/clip—never bare spam links.

7. **After Uploading Video #2 (Python ReDoS):**

   * Immediately update Video #1's left-side **End Screen** to point directly to Video #2 (closing the loop promised in the teaser!).

## Edge-Case & Performance Playbook (First 30 Days)

* **< 500 impressions after 72 hours (cold channel stall):** Totally normal on a channel's first upload. Do **not** delete and re-upload. Publish Video #2 (Python ReDoS) and Video #3 to give YouTube's topic cluster more viewer-history data.

* **CTR < 4.5% after 1,000+ impressions:** Keep Test & Compare running and swap title to `Why Linux Still Refuses C++ (In 3 Minutes)`.

* **Retention drops sharply in `0:00–0:30`:** Note it for Video #2—open even faster with the consequence/bug in the first 3 seconds.

* **"Actually, C++20 Modules / ABI / RAII..." angry comments:** Gold for engagement. Reply briefly, acknowledge valid nuance ("fair point—in app code RAII is great, the trade-off is kernel/ABI boundaries"), and keep the tone calm and respectful.

* **No `Test & Compare` winner after 14 days:** Expected on low impressions—YouTube automatically falls back to Slot #1 (`thumb_1_cpp_not_better_c.png`).