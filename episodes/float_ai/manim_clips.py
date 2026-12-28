"""
Manim Community Edition hybrid clips for:
  "Why float Is Lying to You (And How AI Exploited It)"

Visual Bible (minimal-dev-video):
  - Flat matte charcoal background: #16161A (zero gradients, zero glows)
  - Crisp typography: #F2F2F5 (Inter / Sans-Serif) and monospace
  - Muted accent palette:
      BG       = #16161A
      PANEL    = #2E2E30
      TEXT     = #F2F2F5
      MUTED    = #6E7075
      CORAL    = #C98468  (Sign / warnings / divergence)
      BLUE     = #639CD9  (Exponent / primary highlight)
      SAGE     = #7FAE7B  (Mantissa / exact / valid)
      DOT_BLUE = #5B8DEF  (Timeline marker)

Render all 10 clips automatically via:
  python3 scripts/render_manim_clips.py episodes/float_ai/meta.json
"""

from __future__ import annotations

from manim import (
    BLUE,
    DOWN,
    LEFT,
    ORIGIN,
    RIGHT,
    UP,
    Create,
    Cube,
    DashedLine,
    Dot,
    FadeIn,
    FadeOut,
    Indicate,
    LaggedStart,
    Line,
    NumberLine,
    Rectangle,
    RoundedRectangle,
    Scene,
    SurroundingRectangle,
    Text,
    Transform,
    VGroup,
    ValueTracker,
    Write,
    always_redraw,
    config,
    smooth,
)

# Global minimal-dev canvas defaults
config.background_color = "#16161A"
config.frame_width = 14.222
config.frame_height = 8.0

BG = "#16161A"
PANEL = "#2E2E30"
TEXT = "#F2F2F5"
MUTED = "#6E7075"
CORAL = "#C98468"
ACCENT_BLUE = "#639CD9"
SAGE = "#7FAE7B"
DOT_BLUE = "#5B8DEF"

SANS = "Sans"
MONO = "Monospace"


def label(text: str, size: int = 30, color: str = TEXT, font: str = SANS, weight: str = "NORMAL") -> Text:
    return Text(text, font=font, font_size=size, color=color, weight=weight)


def make_bit_row(
    n_bits: int,
    sign_n: int,
    exp_n: int,
    man_n: int,
    box_w: float = 0.34,
    box_h: float = 0.52,
    gap: float = 0.04,
) -> tuple[VGroup, VGroup, VGroup, VGroup]:
    """Build a flat matte row of bit squares split into sign, exponent, and mantissa."""
    sign_g, exp_g, man_g = VGroup(), VGroup(), VGroup()
    all_boxes = VGroup()
    for i in range(n_bits):
        if i < sign_n:
            c = CORAL
            target = sign_g
        elif i < sign_n + exp_n:
            c = ACCENT_BLUE
            target = exp_g
        else:
            c = SAGE
            target = man_g
        sq = RoundedRectangle(
            corner_radius=0.05,
            width=box_w,
            height=box_h,
            fill_color=c,
            fill_opacity=0.85,
            stroke_width=0,
        )
        all_boxes.add(sq)
        target.add(sq)
    all_boxes.arrange(RIGHT, buff=gap)
    return all_boxes, sign_g, exp_g, man_g


# ---------------------------------------------------------------------------
# 1. BinaryFractionBar (b04 — 48s target)
# ---------------------------------------------------------------------------
class BinaryFractionBar(Scene):
    def construct(self) -> None:
        title = label("Why 0.1 Repeats Forever in Binary", size=40, weight="BOLD").to_edge(UP, buff=0.55)
        self.play(FadeIn(title, shift=DOWN * 0.15), run_time=0.8)

        # Act A: Base-10 1/3 intuition (0–10s)
        dec_eq = label("Base 10:   1 / 3  =  0.3333333333...", size=34, color=TEXT, font=MONO).move_to(UP * 0.5)
        dec_note = label("3 does not divide 10", size=24, color=MUTED).next_to(dec_eq, DOWN, buff=0.35)
        self.play(Write(dec_eq), run_time=1.8)
        self.play(FadeIn(dec_note), run_time=0.8)
        self.wait(6.5)
        self.play(FadeOut(dec_eq), FadeOut(dec_note), run_time=0.7)

        # Act B: Base-2 unit bar chasing 0.1 (10–48s)
        bar_w = 11.0
        base_bar = Rectangle(width=bar_w, height=0.65, fill_color=PANEL, fill_opacity=1.0, stroke_width=0).move_to(UP * 0.5)
        left_lbl = label("0", size=22, color=MUTED, font=MONO).next_to(base_bar, LEFT, buff=0.25)
        right_lbl = label("1", size=22, color=MUTED, font=MONO).next_to(base_bar, RIGHT, buff=0.25)
        self.play(FadeIn(base_bar), FadeIn(left_lbl), FadeIn(right_lbl), run_time=0.8)

        # Target marker at 0.1
        x_start = base_bar.get_left()[0]
        target_x = x_start + 0.1 * bar_w
        target_line = DashedLine(
            [target_x, base_bar.get_bottom()[1] - 0.55, 0],
            [target_x, base_bar.get_top()[1] + 0.55, 0],
            color=ACCENT_BLUE,
            stroke_width=3,
        )
        target_lbl = label("0.1", size=24, color=ACCENT_BLUE, font=MONO).next_to(target_line, UP, buff=0.15)
        self.play(Create(target_line), FadeIn(target_lbl), run_time=1.0)

        # Show power-of-2 dividers (1/2, 1/4, 1/8, 1/16)
        div_group = VGroup()
        for denom, lbl_txt in [(2, "1/2"), (4, "1/4"), (8, "1/8"), (16, "1/16")]:
            dx = x_start + (1.0 / denom) * bar_w
            tick = Line([dx, base_bar.get_bottom()[1], 0], [dx, base_bar.get_top()[1], 0], color=MUTED, stroke_width=2)
            t_lbl = label(lbl_txt, size=18, color=MUTED, font=MONO).next_to(tick, DOWN, buff=0.18)
            div_group.add(VGroup(tick, t_lbl))
            self.play(Create(tick), FadeIn(t_lbl), run_time=0.7)
            self.wait(0.8)

        # Zoomed-in sum buildup: 1/16 + 1/32 + 1/256 + 1/512...
        sum_tracker = ValueTracker(0.0)
        sum_readout = always_redraw(
            lambda: label(
                f"Sum = {sum_tracker.get_value():.10f}",
                size=30,
                color=SAGE,
                font=MONO,
            ).move_to(DOWN * 1.1)
        )
        bits_text = label("0.0001100110011001100110011...₂", size=32, color=TEXT, font=MONO).move_to(DOWN * 2.15)
        self.play(FadeIn(sum_readout), run_time=0.6)

        # Fill segments sequentially
        terms = [
            (1 / 16, "+ 1/16"),
            (1 / 32, "+ 1/32"),
            (1 / 256, "+ 1/256"),
            (1 / 512, "+ 1/512"),
            (1 / 4096, "+ 1/4096"),
            (1 / 8192, "+ 1/8192"),
        ]
        cur_val = 0.0
        term_lbl = label("", size=24, color=SAGE, font=MONO).move_to(DOWN * 0.35)
        self.add(term_lbl)

        for val, txt in terms:
            seg_w = max(0.04, val * bar_w)
            seg = Rectangle(width=seg_w, height=0.65, fill_color=SAGE, fill_opacity=0.85, stroke_width=0)
            seg.move_to([x_start + (cur_val + val / 2.0) * bar_w, base_bar.get_center()[1], 0])
            cur_val += val
            new_lbl = label(txt, size=24, color=SAGE, font=MONO).move_to(DOWN * 0.35)
            self.play(
                FadeIn(seg),
                Transform(term_lbl, new_lbl),
                sum_tracker.animate.set_value(cur_val),
                run_time=1.3,
                rate_func=smooth,
            )
            self.wait(1.0)

        self.play(Write(bits_text), run_time=2.5)
        self.wait(11.0)
        self.play(FadeOut(*self.mobjects), run_time=0.6)


# ---------------------------------------------------------------------------
# 2. FP32BitAnatomy (b06 — 50s target)
# ---------------------------------------------------------------------------
class FP32BitAnatomy(Scene):
    def construct(self) -> None:
        title = label("IEEE 754 binary32", size=44, weight="BOLD").to_edge(UP, buff=0.55)
        self.play(FadeIn(title, shift=DOWN * 0.15), run_time=0.8)

        all_bits, sign_g, exp_g, man_g = make_bit_row(32, 1, 8, 23, box_w=0.31, box_h=0.55, gap=0.05)
        all_bits.move_to(UP * 0.9)
        self.play(LaggedStart(*[FadeIn(b, shift=UP * 0.1) for b in all_bits], lag_ratio=0.03), run_time=2.2)
        self.wait(2.0)

        # Split into 3 clean bands
        self.play(
            sign_g.animate.shift(LEFT * 0.55),
            exp_g.animate.shift(LEFT * 0.10),
            man_g.animate.shift(RIGHT * 0.45),
            run_time=1.2,
            rate_func=smooth,
        )

        s_lbl = label("1 Sign", size=24, color=CORAL).next_to(sign_g, DOWN, buff=0.35)
        e_lbl = label("8 Exponent", size=24, color=ACCENT_BLUE).next_to(exp_g, DOWN, buff=0.35)
        m_lbl = label("23 Mantissa", size=24, color=SAGE).next_to(man_g, DOWN, buff=0.35)
        self.play(FadeIn(s_lbl), run_time=0.8)
        self.wait(2.5)
        self.play(FadeIn(e_lbl), run_time=0.8)
        self.wait(3.0)

        # Bias 127 slider intuition
        bias_box = RoundedRectangle(corner_radius=0.15, width=6.2, height=1.25, fill_color=PANEL, fill_opacity=1.0, stroke_width=0).move_to(DOWN * 1.15)
        bias_txt = label("Bias 127:  stored 127 → 2^0", size=28, color=ACCENT_BLUE, font=MONO).move_to(bias_box)
        self.play(FadeIn(bias_box), Write(bias_txt), run_time=1.4)
        self.wait(3.5)

        bias_txt_2 = label("Bias 127:  stored 126 → 2^-1", size=28, color=ACCENT_BLUE, font=MONO).move_to(bias_box)
        self.play(Transform(bias_txt, bias_txt_2), run_time=1.0)
        self.wait(4.5)

        # Mantissa + implicit leading 1.
        self.play(FadeIn(m_lbl), run_time=0.8)
        ghost_one = label("1.", size=34, color=TEXT, font=MONO, weight="BOLD").next_to(man_g, LEFT, buff=0.14)
        ghost_one.set_opacity(0.65)
        self.play(FadeIn(ghost_one, shift=RIGHT * 0.15), run_time=1.0)
        self.wait(3.0)

        formula = label("(-1)^s × (1.mantissa) × 2^(exp - 127)", size=30, color=TEXT, font=MONO).move_to(DOWN * 2.55)
        self.play(Write(formula), run_time=2.0)
        self.wait(6.0)

        # Knife cut-line between Exponent and Mantissa (BF16 foreshadowing)
        cut_x = (exp_g.get_right()[0] + man_g.get_left()[0]) / 2.0 - 0.15
        cut_line = DashedLine([cut_x, 1.85, 0], [cut_x, -0.05, 0], color=CORAL, stroke_width=4)
        cut_lbl = label("AI cuts here later", size=22, color=CORAL).next_to(cut_line, UP, buff=0.15)
        self.play(Create(cut_line), FadeIn(cut_lbl), run_time=1.2)
        self.wait(11.0)
        self.play(FadeOut(*self.mobjects), run_time=0.6)


# ---------------------------------------------------------------------------
# 3. ULPNumberLine (b07 — 48s target)
# ---------------------------------------------------------------------------
class ULPNumberLine(Scene):
    def construct(self) -> None:
        title = label("Floats Are Not Evenly Spaced", size=42, weight="BOLD").to_edge(UP, buff=0.55)
        self.play(FadeIn(title, shift=DOWN * 0.15), run_time=0.8)

        line = Line(LEFT * 5.8, RIGHT * 5.8, color=TEXT, stroke_width=3).move_to(UP * 0.2)
        self.play(Create(line), run_time=0.8)

        stages = [
            ("[ 1 ,  2 ]", "8,388,608 floats", "ULP gap = 0.00000012", 48, SAGE, 7.5),
            ("[ 2 ,  4 ]", "Still 8,388,608 floats", "ULP gap = 0.00000024  (2× wider)", 24, ACCENT_BLUE, 7.5),
            ("[ 16,384 ,  32,768 ]", "Still 8,388,608 floats", "ULP gap = 1.95 mm", 12, ACCENT_BLUE, 6.5),
            ("[ 8,388,608 ,  16,777,216 ]", "Still 8,388,608 floats", "ULP gap = 1.0", 6, CORAL, 6.5),
        ]

        ticks_group = VGroup()
        range_lbl = label("", size=36, color=TEXT, font=MONO, weight="BOLD").move_to(UP * 1.4)
        count_lbl = label("", size=26, color=MUTED).move_to(DOWN * 0.9)
        gap_lbl = label("", size=30, color=SAGE, font=MONO).move_to(DOWN * 1.75)
        self.add(range_lbl, count_lbl, gap_lbl)

        for r_txt, c_txt, g_txt, n_ticks, col, hold_s in stages:
            new_ticks = VGroup()
            for i in range(n_ticks + 1):
                x = -5.5 + (11.0 * i / n_ticks)
                h = 0.42 if i in (0, n_ticks) else 0.24
                new_ticks.add(Line([x, 0.2 - h, 0], [x, 0.2 + h, 0], color=col, stroke_width=2.5))
            new_r = label(r_txt, size=36, color=TEXT, font=MONO, weight="BOLD").move_to(UP * 1.4)
            new_c = label(c_txt, size=26, color=MUTED).move_to(DOWN * 0.9)
            new_g = label(g_txt, size=30, color=col, font=MONO).move_to(DOWN * 1.75)
            self.play(
                FadeOut(ticks_group),
                FadeIn(new_ticks),
                Transform(range_lbl, new_r),
                Transform(count_lbl, new_c),
                Transform(gap_lbl, new_g),
                run_time=1.0,
            )
            ticks_group = new_ticks
            self.wait(hold_s)

        # Climax: 16,777,216 -> 16,777,218 with ghost 16,777,217 snapping left
        self.play(FadeOut(ticks_group), run_time=0.5)
        dot_a = Dot(LEFT * 3.2 + UP * 0.2, radius=0.14, color=TEXT)
        dot_b = Dot(RIGHT * 3.2 + UP * 0.2, radius=0.14, color=TEXT)
        lbl_a = label("16,777,216", size=28, color=TEXT, font=MONO).next_to(dot_a, DOWN, buff=0.35)
        lbl_b = label("16,777,218", size=28, color=TEXT, font=MONO).next_to(dot_b, DOWN, buff=0.35)
        new_r = label("2^24  —  ULP Jumps to 2.0", size=36, color=CORAL, font=MONO, weight="BOLD").move_to(UP * 1.4)
        new_g = label("16,777,216.0f + 1.0f == 16,777,216.0f", size=28, color=CORAL, font=MONO).move_to(DOWN * 1.95)
        self.play(
            FadeIn(dot_a), FadeIn(dot_b), FadeIn(lbl_a), FadeIn(lbl_b),
            Transform(range_lbl, new_r),
            FadeOut(count_lbl),
            Transform(gap_lbl, new_g),
            run_time=1.0,
        )

        ghost = Dot(UP * 0.2, radius=0.12, color=CORAL).set_opacity(0.6)
        ghost_lbl = label("16,777,217", size=24, color=CORAL, font=MONO).next_to(ghost, UP, buff=0.25)
        self.play(FadeIn(ghost), FadeIn(ghost_lbl), run_time=0.8)
        self.wait(1.5)
        self.play(
            ghost.animate.move_to(dot_a.get_center()),
            FadeOut(ghost_lbl),
            run_time=1.1,
            rate_func=smooth,
        )
        self.wait(6.5)
        self.play(FadeOut(*self.mobjects), run_time=0.6)


# ---------------------------------------------------------------------------
# 4. GameOriginJitter (b08 — 44s target, used in split left viewport)
# ---------------------------------------------------------------------------
class GameOriginJitter(Scene):
    def construct(self) -> None:
        header = label("3D World Vertex Precision (FP32)", size=34, weight="BOLD").to_edge(UP, buff=0.6)
        self.play(FadeIn(header), run_time=0.7)

        grid_line = Line(LEFT * 5.2, RIGHT * 5.2, color=MUTED, stroke_width=2).move_to(DOWN * 1.2)
        self.play(Create(grid_line), run_time=0.6)

        cube = SquareWire = RoundedRectangle(
            corner_radius=0.06, width=2.2, height=2.2, stroke_color=TEXT, stroke_width=4, fill_opacity=0.0
        ).move_to(UP * 0.35)
        inner = RoundedRectangle(
            corner_radius=0.06, width=1.6, height=1.6, stroke_color=ACCENT_BLUE, stroke_width=2.5, fill_opacity=0.0
        ).move_to(UP * 0.65 + RIGHT * 0.35)
        wire = VGroup(cube, inner)

        dist_lbl = label("x = 0 m  (smooth)", size=30, color=SAGE, font=MONO).move_to(DOWN * 2.15)
        ulp_lbl = label("ULP < 0.0001 mm", size=24, color=MUTED, font=MONO).move_to(DOWN * 2.85)
        self.play(FadeIn(wire), FadeIn(dist_lbl), FadeIn(ulp_lbl), run_time=0.8)

        # Stage 1: Smooth motion near origin (0–10s)
        self.play(wire.animate.shift(RIGHT * 1.4), run_time=3.5, rate_func=smooth)
        self.play(wire.animate.shift(LEFT * 1.4), run_time=3.5, rate_func=smooth)

        # Stage 2: 16,384 m -> 1.95 mm subtle jitter (10–20s)
        self.play(
            Transform(dist_lbl, label("x = 16,384 m", size=30, color=ACCENT_BLUE, font=MONO).move_to(DOWN * 2.15)),
            Transform(ulp_lbl, label("ULP = 1.95 mm (sub-mm lost)", size=24, color=ACCENT_BLUE, font=MONO).move_to(DOWN * 2.85)),
            run_time=0.8,
        )
        for dx in [0.08, -0.08, 0.08, -0.08, 0.08, -0.08]:
            self.play(wire.animate.shift(RIGHT * dx), run_time=0.35)
            self.wait(0.8)

        # Stage 3: 131,072 m -> 1.56 cm visible jerk (20–30s)
        self.play(
            Transform(dist_lbl, label("x = 131,072 m", size=30, color=CORAL, font=MONO).move_to(DOWN * 2.15)),
            Transform(ulp_lbl, label("ULP = 1.56 cm (visible jitter)", size=24, color=CORAL, font=MONO).move_to(DOWN * 2.85)),
            run_time=0.8,
        )
        for dx in [0.22, -0.22, 0.22, -0.22, 0.22, -0.22]:
            self.play(wire.animate.shift(RIGHT * dx), run_time=0.25)
            self.wait(0.85)

        # Stage 4: 8,388,608 m -> 1.00 m hard grid snap (30–44s)
        self.play(
            Transform(dist_lbl, label("x = 8,388,608 m", size=30, color=CORAL, font=MONO, weight="BOLD").move_to(DOWN * 2.15)),
            Transform(ulp_lbl, label("ULP = 1.00 m (hard grid snap)", size=24, color=CORAL, font=MONO).move_to(DOWN * 2.85)),
            run_time=0.8,
        )
        for dx in [0.65, -0.65, 0.65, -0.65]:
            self.play(wire.animate.shift(RIGHT * dx), run_time=0.12)
            self.wait(1.6)

        self.wait(4.0)
        self.play(FadeOut(*self.mobjects), run_time=0.6)


# ---------------------------------------------------------------------------
# 5. BatchDivergence (b13 — 54s target)
# ---------------------------------------------------------------------------
class BatchDivergence(Scene):
    def construct(self) -> None:
        title = label("September 2025 · Thinking Machines Lab", size=38, weight="BOLD").to_edge(UP, buff=0.55)
        self.play(FadeIn(title, shift=DOWN * 0.15), run_time=0.8)

        # Left vs Right reduction grouping
        left_box = RoundedRectangle(corner_radius=0.18, width=5.6, height=2.1, fill_color=PANEL, fill_opacity=1.0, stroke_width=0).move_to(LEFT * 3.3 + UP * 1.1)
        right_box = RoundedRectangle(corner_radius=0.18, width=5.6, height=2.1, fill_color=PANEL, fill_opacity=1.0, stroke_width=0).move_to(RIGHT * 3.3 + UP * 1.1)

        l_hdr = label("batch = 1", size=24, color=SAGE, font=MONO).next_to(left_box.get_top(), DOWN, buff=0.25)
        l_eq = label("(a + b) + (c + d)", size=28, color=TEXT, font=MONO).move_to(left_box.get_center() + DOWN * 0.15)
        r_hdr = label("batch = 64  (Split-K grouping)", size=22, color=CORAL, font=MONO).next_to(right_box.get_top(), DOWN, buff=0.25)
        r_eq = label("a + (b + c) + d", size=28, color=TEXT, font=MONO).move_to(right_box.get_center() + DOWN * 0.15)

        self.play(FadeIn(left_box), FadeIn(l_hdr), Write(l_eq), run_time=1.8)
        self.wait(4.0)
        self.play(FadeIn(right_box), FadeIn(r_hdr), Write(r_eq), run_time=1.8)
        self.wait(6.0)

        # Token 1 -> 102 identical stream
        tok_tracker = ValueTracker(1)
        tok_lbl = always_redraw(
            lambda: label(
                f"Tokens 1 → {int(tok_tracker.get_value())} :   100% identical across 1,000 runs",
                size=28,
                color=ACCENT_BLUE,
                font=MONO,
            ).move_to(DOWN * 0.7)
        )
        self.play(FadeIn(tok_lbl), run_time=0.7)
        self.play(tok_tracker.animate.set_value(102), run_time=8.0, rate_func=smooth)
        self.wait(4.0)

        # Fork at Token 103
        fork_hdr = label("Token 103 — 1 ULP Rounding Flip", size=30, color=TEXT, weight="BOLD").move_to(DOWN * 1.55)
        b_top = label('992 runs  →  "Queens, New York"', size=28, color=SAGE, font=MONO).move_to(DOWN * 2.35)
        b_bot = label('  8 runs  →  "New York City"', size=28, color=CORAL, font=MONO).move_to(DOWN * 3.05)

        self.play(FadeIn(fork_hdr), run_time=0.8)
        self.wait(3.0)
        self.play(FadeIn(b_top, shift=RIGHT * 0.2), run_time=1.0)
        self.wait(2.5)
        self.play(FadeIn(b_bot, shift=RIGHT * 0.2), run_time=1.0)
        self.wait(17.5)
        self.play(FadeOut(*self.mobjects), run_time=0.6)


# ---------------------------------------------------------------------------
# 6. FormatFP16BF16 (b15 — 54s target, split left viewport)
# ---------------------------------------------------------------------------
class FormatFP16BF16(Scene):
    def construct(self) -> None:
        hdr = label("FP32  →  FP16  →  BF16", size=36, weight="BOLD").to_edge(UP, buff=0.6)
        self.play(FadeIn(hdr), run_time=0.8)

        # FP32 bar
        fp32_all, _, _, _ = make_bit_row(32, 1, 8, 23, box_w=0.28, box_h=0.50, gap=0.04)
        fp32_all.move_to(UP * 1.45)
        fp32_lbl = label("FP32  (1 · 8 · 23)", size=24, color=MUTED, font=MONO).next_to(fp32_all, UP, buff=0.22)
        self.play(FadeIn(fp32_all), FadeIn(fp32_lbl), run_time=1.2)
        self.wait(3.0)

        # FP16 bar + smooth matte coral overflow at 65,504
        fp16_all, _, _, _ = make_bit_row(16, 1, 5, 10, box_w=0.38, box_h=0.50, gap=0.05)
        fp16_all.move_to(UP * 0.05)
        fp16_lbl = label("FP16  (1 · 5 · 10)  max = 65,504", size=24, color=CORAL, font=MONO).next_to(fp16_all, UP, buff=0.22)
        self.play(FadeIn(fp16_all), FadeIn(fp16_lbl), run_time=1.2)
        self.wait(5.0)

        ov_txt = label("70,000  →  +inf", size=30, color=CORAL, font=MONO).move_to(DOWN * 1.0)
        self.play(Write(ov_txt), run_time=1.2)
        self.wait(8.0)

        # BF16 bar (slicing FP32's bottom 16 bits cleanly)
        bf16_all, _, _, _ = make_bit_row(16, 1, 8, 7, box_w=0.38, box_h=0.50, gap=0.05)
        bf16_all.move_to(DOWN * 2.15)
        bf16_lbl = label("BF16  (1 · 8 · 7)  same 3.39e38 range", size=24, color=ACCENT_BLUE, font=MONO).next_to(bf16_all, UP, buff=0.22)
        self.play(FadeOut(ov_txt), FadeIn(bf16_all), FadeIn(bf16_lbl), run_time=1.4)
        self.wait(10.0)

        freeze_lbl = label("BF16:  256 + 1 == 256", size=30, color=SAGE, font=MONO, weight="BOLD").move_to(DOWN * 3.15)
        self.play(Write(freeze_lbl), run_time=1.4)
        self.wait(20.0)
        self.play(FadeOut(*self.mobjects), run_time=0.6)


# ---------------------------------------------------------------------------
# 7. FormatFP8Tiles (b16 — 56s target, split left viewport)
# ---------------------------------------------------------------------------
class FormatFP8Tiles(Scene):
    def construct(self) -> None:
        hdr = label("FP8 E4M3  (4 exp · 3 mantissa)", size=34, weight="BOLD").to_edge(UP, buff=0.6)
        self.play(FadeIn(hdr), run_time=0.8)

        fp8_all, _, _, _ = make_bit_row(8, 1, 4, 3, box_w=0.62, box_h=0.62, gap=0.08)
        fp8_all.move_to(UP * 1.65)
        max_lbl = label("max = 448", size=24, color=MUTED, font=MONO).next_to(fp8_all, RIGHT, buff=0.35)
        self.play(FadeIn(fp8_all), FadeIn(max_lbl), run_time=1.2)
        self.wait(5.0)

        # 4x4 tile grid representing 128x128 blocks + "group zoom knob"
        grid = VGroup()
        for r in range(4):
            for c in range(4):
                col = CORAL if (r == 1 and c == 2) else PANEL
                cell = RoundedRectangle(corner_radius=0.06, width=0.85, height=0.65, fill_color=col, fill_opacity=0.95, stroke_color=MUTED, stroke_width=1.5)
                grid.add(cell)
        grid.arrange_in_grid(rows=4, cols=4, buff=0.12).move_to(DOWN * 0.65 + LEFT * 1.4)
        outlier_lbl = label("128×128 block\n1 shared scale", size=24, color=ACCENT_BLUE, font=MONO).next_to(grid, RIGHT, buff=0.55)
        self.play(FadeIn(grid), FadeIn(outlier_lbl), run_time=1.5)
        self.wait(12.0)

        # Zoom knob normalizing the outlier tile
        knob_lbl = label("Group zoom knob:\n÷ block_max  →  fits in 448", size=24, color=SAGE, font=MONO).next_to(grid, RIGHT, buff=0.55)
        self.play(Transform(outlier_lbl, knob_lbl), grid[6].animate.set_fill(SAGE, opacity=0.85), run_time=1.5)
        self.wait(14.0)

        # Promote to FP32 every 128 elements
        promo = label("Every 128 steps → promote to FP32", size=26, color=TEXT, font=MONO).move_to(DOWN * 3.0)
        self.play(Write(promo), run_time=1.5)
        self.wait(17.5)
        self.play(FadeOut(*self.mobjects), run_time=0.6)


# ---------------------------------------------------------------------------
# 8. FormatFP4Dots (b17 — 48s target, split left viewport)
# ---------------------------------------------------------------------------
class FormatFP4Dots(Scene):
    def construct(self) -> None:
        hdr = label("FP4 E2M1 — Only 8 Positive Values", size=34, weight="BOLD").to_edge(UP, buff=0.6)
        self.play(FadeIn(hdr), run_time=0.8)

        nl = NumberLine(x_range=[0, 6.5, 1], length=9.6, color=MUTED, include_numbers=False).move_to(UP * 0.65)
        self.play(Create(nl), run_time=1.0)

        vals = [0, 0.5, 1, 1.5, 2, 3, 4, 6]
        dots = VGroup()
        lbls = VGroup()
        for v in vals:
            p = nl.n2p(v)
            d = Dot(p, radius=0.11, color=SAGE)
            t = label(str(v), size=20, color=TEXT, font=MONO).next_to(d, DOWN, buff=0.25)
            dots.add(d)
            lbls.add(t)

        self.play(LaggedStart(*[FadeIn(d) for d in dots], lag_ratio=0.18), LaggedStart(*[FadeIn(t) for t in lbls], lag_ratio=0.18), run_time=3.5)
        self.wait(8.0)

        # Microscaling group bar
        mx_box = RoundedRectangle(corner_radius=0.14, width=9.4, height=1.1, fill_color=PANEL, fill_opacity=1.0, stroke_width=0).move_to(DOWN * 1.15)
        mx_lbl = label("MXFP4:  32 weights share 1 pow2 scale  (4.25 bpp)", size=22, color=ACCENT_BLUE, font=MONO).move_to(mx_box)
        nv_box = RoundedRectangle(corner_radius=0.14, width=9.4, height=1.1, fill_color=PANEL, fill_opacity=1.0, stroke_width=0).move_to(DOWN * 2.55)
        nv_lbl = label("NVFP4:  16 weights share 1 UE4M3 scale  (4.50 bpp)", size=22, color=SAGE, font=MONO).move_to(nv_box)

        self.play(FadeIn(mx_box), Write(mx_lbl), run_time=1.5)
        self.wait(10.0)
        self.play(FadeIn(nv_box), Write(nv_lbl), run_time=1.5)
        self.wait(21.0)
        self.play(FadeOut(*self.mobjects), run_time=0.6)


# ---------------------------------------------------------------------------
# 9. BitNetTernary (b18 — 46s target)
# ---------------------------------------------------------------------------
class BitNetTernary(Scene):
    def construct(self) -> None:
        title = label("1.58 Bits · BitNet Ternary Weights", size=40, weight="BOLD").to_edge(UP, buff=0.55)
        self.play(FadeIn(title, shift=DOWN * 0.15), run_time=0.8)

        eq1 = label("(0.412 × x₁)  +  (0.003 × x₂)  +  (-0.887 × x₃)", size=34, color=TEXT, font=MONO).move_to(UP * 0.75)
        sub1 = label("Standard floating-point matrix multiply", size=24, color=MUTED).next_to(eq1, DOWN, buff=0.35)
        self.play(Write(eq1), FadeIn(sub1), run_time=2.0)
        self.wait(7.0)

        eq2 = label("(+1 × x₁)  +  (0 × x₂)  +  (-1 × x₃)", size=36, color=ACCENT_BLUE, font=MONO).move_to(UP * 0.75)
        sub2 = label("Weights ∈ {-1, 0, +1}  ·  INT8 activations", size=24, color=ACCENT_BLUE, font=MONO).next_to(eq2, DOWN, buff=0.35)
        self.play(Transform(eq1, eq2), Transform(sub1, sub2), run_time=1.6)
        self.wait(7.0)

        eq3 = label("+x₁   -   x₃", size=54, color=SAGE, font=MONO, weight="BOLD").move_to(UP * 0.75)
        sub3 = label("Multiplication disappears → pure integer add / sub", size=26, color=SAGE).next_to(eq3, DOWN, buff=0.45)
        self.play(Transform(eq1, eq3), Transform(sub1, sub3), run_time=1.6)
        self.wait(8.0)

        metrics = VGroup(
            label("BitNet b1.58 2B4T  (Microsoft, Apr 2025)", size=26, color=TEXT),
            label("0.4 GB non-emb (~1.2 GB peak RAM)  ·  29 ms/token on laptop CPU", size=24, color=MUTED, font=MONO),
        ).arrange(DOWN, buff=0.28).move_to(DOWN * 2.15)
        self.play(FadeIn(metrics, shift=UP * 0.15), run_time=1.2)
        self.wait(16.0)
        self.play(FadeOut(*self.mobjects), run_time=0.6)


# ---------------------------------------------------------------------------
# 10. VramTimeline (b19 — 34s target)
# ---------------------------------------------------------------------------
class VramTimeline(Scene):
    def construct(self) -> None:
        title = label("70B Model Weight Memory", size=42, weight="BOLD").to_edge(UP, buff=0.55)
        self.play(FadeIn(title, shift=DOWN * 0.15), run_time=0.8)

        # Clean minimal white horizontal timeline + gliding flat blue dot
        t_line = Line(LEFT * 5.2, RIGHT * 5.2, color=TEXT, stroke_width=3).move_to(DOWN * 1.9)
        stops = [
            ("FP32", 280.0, "280 GB", -5.2),
            ("BF16", 140.0, "140 GB", -2.6),
            ("FP8", 70.0, "70 GB", 0.0),
            ("MXFP4", 37.2, "37.2 GB", 2.6),
            ("BitNet 1.58", 14.0, "14 GB", 5.2),
        ]
        ticks = VGroup()
        for name, _, _, x in stops:
            tk = Line([x, -2.05, 0], [x, -1.75, 0], color=TEXT, stroke_width=2.5)
            lb = label(name, size=22, color=MUTED, font=MONO).next_to(tk, DOWN, buff=0.25)
            ticks.add(VGroup(tk, lb))

        dot = Dot([stops[0][3], -1.9, 0], radius=0.14, color=DOT_BLUE)
        bar_w_max = 10.4
        bar = Rectangle(width=bar_w_max, height=1.15, fill_color=ACCENT_BLUE, fill_opacity=0.88, stroke_width=0)
        bar.align_to(LEFT * 5.2, LEFT).move_to([bar.get_center()[0], 0.35, 0])
        val_lbl = label("280 GB", size=44, color=TEXT, font=MONO, weight="BOLD").move_to(UP * 1.65)

        self.play(Create(t_line), FadeIn(ticks), FadeIn(dot), FadeIn(bar), FadeIn(val_lbl), run_time=1.2)
        self.wait(4.5)

        for name, gb, txt, x in stops[1:]:
            new_w = max(0.55, bar_w_max * (gb / 280.0))
            col = SAGE if gb <= 40.0 else ACCENT_BLUE
            new_bar = Rectangle(width=new_w, height=1.15, fill_color=col, fill_opacity=0.88, stroke_width=0)
            new_bar.align_to(LEFT * 5.2, LEFT).set_y(0.35)
            new_lbl = label(txt, size=44, color=col if gb <= 40.0 else TEXT, font=MONO, weight="BOLD").move_to(UP * 1.65)
            self.play(
                dot.animate.move_to([x, -1.9, 0]),
                Transform(bar, new_bar),
                Transform(val_lbl, new_lbl),
                run_time=1.2,
                rate_func=smooth,
            )
            self.wait(4.8)

        ratio = label("20× smaller — same 70B scale", size=28, color=SAGE).move_to(DOWN * 0.75)
        self.play(FadeIn(ratio), run_time=0.8)
        self.wait(3.0)
        self.play(FadeOut(*self.mobjects), run_time=0.6)
