"""
StaticCast — Proof that 2 > 3 (Logarithm Inequality Trap — v2 Perfected)
Canvas: 1080x1920 (9:16), 60 fps, #000000 background, EXACT 24.00s.

All 240-frame audit finishing touches applied:
1. 100% STRICT YouTube Shorts safe zone (x in [48, 888] px, y in [288, 1248] px):
   - Title lowered to y=5.05 (below 288px top bar) and width=5.80 (<= 888px right)
   - Equations nudged slightly left (x=-0.35) & capped at max_w=6.20 so ZERO pixels
     ever touch the 192px right-side Like/Comment/Share column on any phone!
2. Crisp tight exponent kerning (\!^2, \!^3) — eliminates the gap after closing ')'
3. Graceful upward arc (path_arc=PI/2) on the log power rule step so 2 and 3 leap
   cleanly OVER ln(1/2) instead of crashing through 'ln'
4. Exact 24.00s timeline + clockwise QED box + subtle breathe hold
"""

from manim import *

config.pixel_width = 1080
config.pixel_height = 1920
config.frame_width = 9.0
config.frame_height = 16.0
config.frame_rate = 60
config.background_color = "#000000"

SAFE_X = -0.35  # Centers cleanly in the unobstructed Shorts safe area (48..888 px)
SAFE_Y = 0.55   # Sits comfortably above the right-side button cluster & bottom bar


def fit_eq(mob, max_w=6.20, max_h=4.10, x_pos=SAFE_X, y_pos=SAFE_Y):
    """Scale equation strictly inside the 2026 YouTube Shorts safe zone."""
    scale_w = max_w / mob.width if mob.width > 0 else 1.0
    scale_h = max_h / mob.height if mob.height > 0 else 1.0
    mob.scale(min(scale_w, scale_h))
    mob.move_to([x_pos, y_pos, 0])
    return mob


class MainScene(Scene):
    def construct(self):
        # Pinned bold white sans-serif title (0.00s -> 24.00s, strictly inside safe zone)
        title = Text("Proof that 2 > 3", font="Sans", weight=BOLD, color=WHITE)
        title.scale_to_fit_width(5.80)
        title.move_to([SAFE_X, 5.05, 0])
        self.add(title)

        # Step 0: Obvious decimal fact — instant hook on Frame 0
        s00 = fit_eq(MathTex("0.25", ">", "0.125"), max_w=5.80, max_h=2.05)

        # Step 1: Convert decimals to clean fractions
        s01 = fit_eq(MathTex(r"\frac{1}{4}", ">", r"\frac{1}{8}"), max_w=4.80, max_h=3.10)

        # Step 2: Rewrite 4 and 8 as powers of 2
        s02 = fit_eq(MathTex(r"\frac{1}{2^2}", ">", r"\frac{1}{2^3}"), max_w=5.15, max_h=3.25)

        # Step 3: Pull exponents outside the fractions (tight \!^ kerning)
        s03 = fit_eq(
            MathTex(
                r"\left(\frac{1}{2}\right)", r"\!^2",
                ">",
                r"\left(\frac{1}{2}\right)", r"\!^3",
            ),
            max_w=5.85, max_h=3.35,
        )

        # Step 4: Take natural log of both sides (valid because ln is strictly increasing)
        s04 = fit_eq(
            MathTex(
                r"\ln", r"\left(\frac{1}{2}\right)", r"\!^2",
                ">",
                r"\ln", r"\left(\frac{1}{2}\right)", r"\!^3",
            ),
            max_w=6.15, max_h=3.35,
        )

        # Step 5: Log power rule — exponents 2 and 3 arc cleanly OVER ln(1/2) to the front!
        s05 = fit_eq(
            MathTex(
                "2", r"\ln", r"\left(\frac{1}{2}\right)",
                ">",
                "3", r"\ln", r"\left(\frac{1}{2}\right)",
            ),
            max_w=6.15, max_h=3.35,
        )

        # Step 6: THE SNEAKY TRAP — divide both sides by ln(1/2) without flipping '>'
        # (ln(1/2) ≈ -0.693 < 0, so the inequality sign MUST flip here!)
        s06 = fit_eq(
            MathTex(
                r"\frac{2\ln\left(\frac{1}{2}\right)}{\ln\left(\frac{1}{2}\right)}",
                ">",
                r"\frac{3\ln\left(\frac{1}{2}\right)}{\ln\left(\frac{1}{2}\right)}",
            ),
            max_w=6.20, max_h=4.20,
        )

        # Step 7: Cancel ln(1/2) / ln(1/2) = 1
        s07 = fit_eq(
            MathTex("2", r"\cdot", "1", ">", "3", r"\cdot", "1"),
            max_w=5.55, max_h=2.05,
        )

        # Step 8: Hero punchline!
        s08 = MathTex("2", ">", "3").scale(2.60).move_to([SAFE_X, SAFE_Y, 0])

        # === EXACT 24.00s TIMELINE ===
        # Initial hold: 1.00s
        self.add(s00)
        self.wait(1.00)

        # Tuple format: (src, dst, run_time, wait_time, key_map, path_arc)
        steps = [
            (s00, s01, 0.75, 1.25, None, 0),                              # 2.00s (total 3.00s)
            (s01, s02, 0.75, 1.35, None, 0),                              # 2.10s (total 5.10s)
            (s02, s03, 0.80, 1.40, None, 0),                              # 2.20s (total 7.30s)
            (s03, s04, 0.85, 1.65, None, 0),                              # 2.50s (total 9.80s)
            (s04, s05, 0.95, 1.65, {r"\!^2": "2", r"\!^3": "3"}, PI / 2), # 2.60s (total 12.40s) <- Graceful arc!
            (s05, s06, 1.05, 2.35, None, 0),                              # 3.40s (total 15.80s) <- Trap hold!
            (s06, s07, 0.85, 1.45, None, 0),                              # 2.30s (total 18.10s)
            (s07, s08, 0.80, 1.30, None, 0),                              # 2.10s (total 20.20s)
        ]

        for src, dst, rt, wt, kmap, arc in steps:
            kwargs = {"path_arc": arc, "transform_mismatches": False}
            if kmap:
                kwargs["key_map"] = kmap
            self.play(
                TransformMatchingTex(src, dst, **kwargs),
                run_time=rt,
                rate_func=smooth,
            )
            self.wait(wt)

        # Signature clockwise white QED box + subtle breathe hold -> EXACT 24.00s
        box = SurroundingRectangle(s08, color=WHITE, buff=0.45, stroke_width=5.0)
        final_grp = VGroup(s08, box)
        self.play(Create(box), run_time=1.40, rate_func=smooth)                              # 21.60s
        self.play(final_grp.animate.scale(1.04), run_time=1.60, rate_func=there_and_back)   # 23.20s
        self.wait(0.80)                                                                      # 24.00s
