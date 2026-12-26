"""
StaticCast — Proof that 2 > 3 (Logarithm Inequality Trap)
Canvas: 1080x1920 (9:16), 60 fps, #000000 background, EXACT 24.00s.

Design principles for 65–75%+ Stayed to Watch + Zero Shorts UI Clipping:
1. Instant middle-school hook on Frame 0 (0.25 > 0.125) — zero intimidating symbols
2. 9-10% reduced max width (<= 7.10) + safe-zone y_pos=0.25 so right-side YouTube Shorts
   buttons never cover any symbol on mobile screens
3. transform_mismatches=False with explicit token boundaries (zero crumpled blobs)
4. Clean key_map so exponents 2 and 3 glide straight down in front of ln(1/2)
5. Extra hold right on the sneaky division by ln(1/2) < 0 to trigger replays & comments
6. Exact 24.00s runtime + clockwise white QED box + subtle breathe hold
"""

from manim import *

config.pixel_width = 1080
config.pixel_height = 1920
config.frame_width = 9.0
config.frame_height = 16.0
config.frame_rate = 60
config.background_color = "#000000"


def fit_eq(mob, max_w=7.10, max_h=4.40, y_pos=0.25):
    """Scale equation inside the YouTube Shorts safe zone (no right-side UI overlap)."""
    scale_w = max_w / mob.width if mob.width > 0 else 1.0
    scale_h = max_h / mob.height if mob.height > 0 else 1.0
    mob.scale(min(scale_w, scale_h))
    mob.move_to([0, y_pos, 0])
    return mob


class MainScene(Scene):
    def construct(self):
        # Pinned bold white sans-serif title (0.00s -> 24.00s, -9.7% width for safe margins)
        title = Text("Proof that 2 > 3", font="Sans", weight=BOLD, color=WHITE)
        title.scale_to_fit_width(6.55)
        title.move_to([0, 5.65, 0])
        self.add(title)

        # Step 0: Obvious decimal fact — instant hook on Frame 0
        s00 = fit_eq(MathTex("0.25", ">", "0.125"), max_w=6.45, max_h=2.20)

        # Step 1: Convert decimals to clean fractions
        s01 = fit_eq(MathTex(r"\frac{1}{4}", ">", r"\frac{1}{8}"), max_w=5.20, max_h=3.30)

        # Step 2: Rewrite 4 and 8 as powers of 2
        s02 = fit_eq(MathTex(r"\frac{1}{2^2}", ">", r"\frac{1}{2^3}"), max_w=5.55, max_h=3.45)

        # Step 3: Pull exponents outside the fractions
        s03 = fit_eq(
            MathTex(
                r"\left(\frac{1}{2}\right)", "^2",
                ">",
                r"\left(\frac{1}{2}\right)", "^3",
            ),
            max_w=6.55, max_h=3.55,
        )

        # Step 4: Take natural log of both sides (valid because ln is strictly increasing)
        s04 = fit_eq(
            MathTex(
                r"\ln", r"\left(\frac{1}{2}\right)", "^2",
                ">",
                r"\ln", r"\left(\frac{1}{2}\right)", "^3",
            ),
            max_w=6.95, max_h=3.55,
        )

        # Step 5: Log power rule — exponents 2 and 3 drop cleanly to the front
        s05 = fit_eq(
            MathTex(
                "2", r"\ln", r"\left(\frac{1}{2}\right)",
                ">",
                "3", r"\ln", r"\left(\frac{1}{2}\right)",
            ),
            max_w=6.95, max_h=3.55,
        )

        # Step 6: THE SNEAKY TRAP — divide both sides by ln(1/2) without flipping '>'
        # (ln(1/2) ≈ -0.693 < 0, so the inequality sign MUST flip here!)
        s06 = fit_eq(
            MathTex(
                r"\frac{2\ln\left(\frac{1}{2}\right)}{\ln\left(\frac{1}{2}\right)}",
                ">",
                r"\frac{3\ln\left(\frac{1}{2}\right)}{\ln\left(\frac{1}{2}\right)}",
            ),
            max_w=7.10, max_h=4.60,
        )

        # Step 7: Cancel ln(1/2) / ln(1/2) = 1
        s07 = fit_eq(
            MathTex("2", r"\cdot", "1", ">", "3", r"\cdot", "1"),
            max_w=6.10, max_h=2.20,
        )

        # Step 8: Hero punchline (-9.8% vs v1 for crisp Shorts safe-zone balance)
        s08 = MathTex("2", ">", "3").scale(2.75).move_to([0, 0.25, 0])

        # === EXACT 24.00s TIMELINE ===
        # Initial hold: 1.00s
        self.add(s00)
        self.wait(1.00)

        steps = [
            (s00, s01, 0.75, 1.25, None),                    # 2.00s (total 3.00s)
            (s01, s02, 0.75, 1.35, None),                    # 2.10s (total 5.10s)
            (s02, s03, 0.80, 1.40, None),                    # 2.20s (total 7.30s)
            (s03, s04, 0.85, 1.65, None),                    # 2.50s (total 9.80s)
            (s04, s05, 0.90, 1.70, {"^2": "2", "^3": "3"}),  # 2.60s (total 12.40s)
            (s05, s06, 0.95, 2.45, None),                    # 3.40s (total 15.80s) <- Trap hold!
            (s06, s07, 0.85, 1.45, None),                    # 2.30s (total 18.10s)
            (s07, s08, 0.80, 1.30, None),                    # 2.10s (total 20.20s)
        ]

        for src, dst, rt, wt, kmap in steps:
            kwargs = {"path_arc": 0, "transform_mismatches": False}
            if kmap:
                kwargs["key_map"] = kmap
            self.play(
                TransformMatchingTex(src, dst, **kwargs),
                run_time=rt,
                rate_func=smooth,
            )
            self.wait(wt)

        # Signature clockwise white QED box + subtle breathe hold -> EXACT 24.00s
        box = SurroundingRectangle(s08, color=WHITE, buff=0.48, stroke_width=5.2)
        final_grp = VGroup(s08, box)
        self.play(Create(box), run_time=1.40, rate_func=smooth)                              # 21.60s
        self.play(final_grp.animate.scale(1.04), run_time=1.60, rate_func=there_and_back)   # 23.20s
        self.wait(0.80)                                                                      # 24.00s
