"""
StaticCast — Proof that 0 = 1 (Manim v2 Perfected)
Canvas: 1080x1920 (9:16), 60 fps, #000000 background, EXACT 30.00s.

All 5 audit fixes applied:
1. transform_mismatches=False (zero crumpled blobs — clean straight-line token gliding!)
2. Left-aligned stack scaled to fill ~63% vertical height (~4.5% white ink density)
3. Exact 30.00s runtime (verified mathematically below)
4. Bigger title (7.2w), bigger hero 0 = 1 (2.9x), crisp QED box + subtle breathe hold
5. Extra 0.25s hold right around the sneaky x -> x^2 swap for rewatch value
"""

from manim import *

config.pixel_width = 1080
config.pixel_height = 1920
config.frame_width = 9.0
config.frame_height = 16.0
config.frame_rate = 60
config.background_color = "#000000"


def fit_stack(mob, max_w=8.35, max_h=10.35, y_pos=-0.55):
    """Fill the vertical Shorts canvas cleanly with generous top/bottom balance."""
    scale_w = max_w / mob.width if mob.width > 0 else 1.0
    scale_h = max_h / mob.height if mob.height > 0 else 1.0
    mob.scale(min(scale_w, scale_h))
    mob.move_to([0, y_pos, 0])
    return mob


def build_lines(lines, buff=0.42, max_w=8.35, max_h=10.35, y_pos=-0.55):
    """Left-aligned MathTex equation block with explicit token boundaries."""
    tex_str = r" \\ ".join(lines)
    # Use a single MathTex with explicit & left-alignment inside align*
    aligned_tokens = []
    for i, parts in enumerate(lines):
        if i > 0:
            aligned_tokens.append(r"\\")
        aligned_tokens.append("&")
        aligned_tokens.extend(parts)
    mob = MathTex(*aligned_tokens)
    return fit_stack(mob, max_w=max_w, max_h=max_h, y_pos=y_pos)


class MainScene(Scene):
    def construct(self):
        # Pinned bold white sans-serif title (0.00s -> 30.00s, wider & bolder)
        title = Text("Proof that 0 = 1", font="Sans", weight=BOLD, color=WHITE)
        title.scale_to_fit_width(7.25)
        title.move_to([0, 5.65, 0])
        self.add(title)

        # Hero equations (bigger & bolder to match/beat reference)
        s00 = MathTex("0", "=", "1").scale(2.85).move_to([0, -0.35, 0])
        s01 = MathTex("0").scale(2.85).move_to([0, -0.35, 0])
        s02 = MathTex("1", "-", "1").scale(2.35).move_to([0, -0.35, 0])

        s03 = fit_stack(
            MathTex(r"\int_0^\infty e^{-x}\,dx", "-", r"i^4"),
            max_w=7.6, max_h=4.0, y_pos=-0.35
        )

        # Build every multi-line step cleanly left-aligned (&) with stable token IDs
        s04 = build_lines([
            [r"\int_0^\infty", r"x", r"e", r"^{-x}\,dx"],
            [r"-", r"\lim_{m\to\infty}", r"\frac{m!}{\sqrt{2\pi m}}", r"\cdot", r"e", r"^m m^{-m}"],
        ], max_h=6.0)

        s05 = build_lines([
            [r"\int_0^\infty", r"x", r"e", r"^{-x}\,dx"],
            [r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty e^{-t^2}\,dt"],
            [r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"1"],
            [r"-", r"\lim_{m\to\infty}", r"\frac{m!}{\sqrt{2\pi m}}"],
            [r"\cdot", r"e", r"^m m^{-m}"],
        ])

        # s06: m! -> Gamma integral
        s06 = build_lines([
            [r"\int_0^\infty", r"x", r"e", r"^{-x}\,dx"],
            [r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty e^{-t^2}\,dt"],
            [r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"1"],
            [r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{2\pi m}}"],
            [r"\cdot", r"e", r"^m m^{-m}"],
        ])

        # s07: e -> limit definition (Term A)
        s07 = build_lines([
            [r"\int_0^\infty", r"x", r"\left(\lim_{q\to\infty}\left(1+\frac{1}{q}\right)^q\right)", r"^{-x}\,dx"],
            [r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty e^{-t^2}\,dt"],
            [r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"1"],
            [r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{2\pi m}}"],
            [r"\cdot", r"e", r"^m m^{-m}"],
        ])

        # s08: e -> infinite series (Term B)
        s08 = build_lines([
            [r"\int_0^\infty", r"x", r"\left(\lim_{q\to\infty}\left(1+\frac{1}{q}\right)^q\right)", r"^{-x}\,dx"],
            [r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty e^{-t^2}\,dt"],
            [r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"1"],
            [r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{2\pi m}}"],
            [r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{r!}\right)", r"^m m^{-m}"],
        ])

        # s09: π -> Leibniz series
        s09 = build_lines([
            [r"\int_0^\infty", r"x", r"\left(\lim_{q\to\infty}\left(1+\frac{1}{q}\right)^q\right)", r"^{-x}\,dx"],
            [r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty e^{-t^2}\,dt"],
            [r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"1"],
            [r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{2\left(4\sum_{j=0}^\infty\frac{(-1)^j}{2j+1}\right)m}}"],
            [r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{r!}\right)", r"^m m^{-m}"],
        ])

        # s10: e^{-t^2} -> series
        s10 = build_lines([
            [r"\int_0^\infty", r"x", r"\left(\lim_{q\to\infty}\left(1+\frac{1}{q}\right)^q\right)", r"^{-x}\,dx"],
            [r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty\left(\sum_{p=0}^\infty\frac{(-1)^p}{p!}\right)^{t^2}\,dt"],
            [r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"1"],
            [r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{2\left(4\sum_{j=0}^\infty\frac{(-1)^j}{2j+1}\right)m}}"],
            [r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{r!}\right)", r"^m m^{-m}"],
        ])

        # s11: THE HIDDEN SWAP (x -> x^2 so integral_0^inf x^2 e^{-x} dx = 2! = 2!)
        s11 = build_lines([
            [r"\int_0^\infty", r"x^2", r"\left(\lim_{q\to\infty}\left(1+\frac{1}{q}\right)^q\right)", r"^{-x}\,dx"],
            [r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty\left(\sum_{p=0}^\infty\frac{(-1)^p}{p!}\right)^{t^2}\,dt"],
            [r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"1"],
            [r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{2\left(4\sum_{j=0}^\infty\frac{(-1)^j}{2j+1}\right)m}}"],
            [r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{r!}\right)", r"^m m^{-m}"],
        ])

        # s12: (-1)^j -> cos(jπ)
        s12 = build_lines([
            [r"\int_0^\infty", r"x^2", r"\left(\lim_{q\to\infty}\left(1+\frac{1}{q}\right)^q\right)", r"^{-x}\,dx"],
            [r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty\left(\sum_{p=0}^\infty\frac{(-1)^p}{p!}\right)^{t^2}\,dt"],
            [r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"1"],
            [r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{2\left(4\sum_{j=0}^\infty\frac{\cos j\pi}{2j+1}\right)m}}"],
            [r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{r!}\right)", r"^m m^{-m}"],
        ])

        # s13: 1 -> rotation matrix determinant
        s13 = build_lines([
            [r"\int_0^\infty", r"x^2", r"\left(\lim_{q\to\infty}\left(1+\frac{1}{q}\right)^q\right)", r"^{-x}\,dx"],
            [r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty\left(\sum_{p=0}^\infty\frac{(-1)^p}{p!}\right)^{t^2}\,dt"],
            [r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"\det\begin{pmatrix}\cos\theta & -\sin\theta\\ \sin\theta & \cos\theta\end{pmatrix}"],
            [r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{2\left(4\sum_{j=0}^\infty\frac{\cos j\pi}{2j+1}\right)m}}"],
            [r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{r!}\right)", r"^m m^{-m}"],
        ])

        # s14: r! -> Gamma(r+1)
        s14 = build_lines([
            [r"\int_0^\infty", r"x^2", r"\left(\lim_{q\to\infty}\left(1+\frac{1}{q}\right)^q\right)", r"^{-x}\,dx"],
            [r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty\left(\sum_{p=0}^\infty\frac{(-1)^p}{p!}\right)^{t^2}\,dt"],
            [r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"\det\begin{pmatrix}\cos\theta & -\sin\theta\\ \sin\theta & \cos\theta\end{pmatrix}"],
            [r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{2\left(4\sum_{j=0}^\infty\frac{\cos j\pi}{2j+1}\right)m}}"],
            [r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{\Gamma(r+1)}\right)", r"^m m^{-m}"],
        ])

        # s15: 2 -> 1.9̄
        s15 = build_lines([
            [r"\int_0^\infty", r"x^2", r"\left(\lim_{q\to\infty}\left(1+\frac{1}{q}\right)^q\right)", r"^{-x}\,dx"],
            [r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty\left(\sum_{p=0}^\infty\frac{(-1)^p}{p!}\right)^{t^2}\,dt"],
            [r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"\det\begin{pmatrix}\cos\theta & -\sin\theta\\ \sin\theta & \cos\theta\end{pmatrix}"],
            [r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{1.\overline{9}\left(4\sum_{j=0}^\infty\frac{\cos j\pi}{2j+1}\right)m}}"],
            [r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{\Gamma(r+1)}\right)", r"^m m^{-m}"],
        ])

        # s16: 1/q -> 0!/q
        s16 = build_lines([
            [r"\int_0^\infty", r"x^2", r"\left(\lim_{q\to\infty}\left(1+\frac{0!}{q}\right)^q\right)", r"^{-x}\,dx"],
            [r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty\left(\sum_{p=0}^\infty\frac{(-1)^p}{p!}\right)^{t^2}\,dt"],
            [r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"\det\begin{pmatrix}\cos\theta & -\sin\theta\\ \sin\theta & \cos\theta\end{pmatrix}"],
            [r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{1.\overline{9}\left(4\sum_{j=0}^\infty\frac{\cos j\pi}{2j+1}\right)m}}"],
            [r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{\Gamma(r+1)}\right)", r"^m m^{-m}"],
        ])

        # s17: π -> 2 ∫ sin(x)/x dx (Dirichlet integral)
        s17 = build_lines([
            [r"\int_0^\infty", r"x^2", r"\left(\lim_{q\to\infty}\left(1+\frac{0!}{q}\right)^q\right)", r"^{-x}\,dx"],
            [r"+", r"\left(2\int_0^\infty\frac{\sin x}{x}\,dx\right)^{-1}", r"\int_{-\infty}^\infty\left(\sum_{p=0}^\infty\frac{(-1)^p}{p!}\right)^{t^2}\,dt"],
            [r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"\det\begin{pmatrix}\cos\theta & -\sin\theta\\ \sin\theta & \cos\theta\end{pmatrix}"],
            [r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{1.\overline{9}\left(4\sum_{j=0}^\infty\frac{\cos j\pi}{2j+1}\right)m}}"],
            [r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{\Gamma(r+1)}\right)", r"^m m^{-m}"],
        ])

        # s18: Peak wall! 1 -> -e^{iπ}
        s18 = build_lines([
            [r"\int_0^\infty", r"x^2", r"\left(\lim_{q\to\infty}\left(-e^{i\pi}+\frac{0!}{q}\right)^q\right)", r"^{-x}\,dx"],
            [r"+", r"\left(2\int_0^\infty\frac{\sin x}{x}\,dx\right)^{-1}", r"\int_{-\infty}^\infty\left(\sum_{p=0}^\infty\frac{(-1)^p}{p!}\right)^{t^2}\,dt"],
            [r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"\det\begin{pmatrix}\cos\theta & -\sin\theta\\ \sin\theta & \cos\theta\end{pmatrix}"],
            [r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{1.\overline{9}\left(4\sum_{j=0}^\infty\frac{\cos j\pi}{2j+1}\right)m}}"],
            [r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{\Gamma(r+1)}\right)", r"^m m^{-m}"],
        ])

        # Rapid collapse steps
        c01 = build_lines([
            [r"\int_0^\infty x^2 e^{-x}\,dx", r"+", r"0"],
            [r"-", r"\lim_{m\to\infty}\frac{m!}{\sqrt{2\pi m}}\cdot e^m m^{-m}"],
        ], max_h=6.0)
        c02 = MathTex("2", "+", "0", "-", "1").scale(2.10).move_to([0, -0.35, 0])
        c03 = MathTex("2", "-", "1").scale(2.40).move_to([0, -0.35, 0])
        c04 = MathTex("0", "=", "1").scale(2.85).move_to([0, -0.35, 0])

        # === EXACT 30.00s TIMELINE ===
        # Initial hold: 0.70s
        self.add(s00)
        self.wait(0.70)

        steps = [
            (s00, s01, 0.45, 0.527),  # 0.80
            (s01, s02, 0.48, 0.547),  # 0.85
            (s02, s03, 0.52, 0.577),  # 0.92
            (s03, s04, 0.55, 0.607),  # 0.98
            (s04, s05, 0.60, 0.627),  # 1.05
            (s05, s06, 0.52, 0.607),  # 0.95
            (s06, s07, 0.52, 0.607),  # 0.95
            (s07, s08, 0.52, 0.607),  # 0.95
            (s08, s09, 0.52, 0.607),  # 0.95
            (s09, s10, 0.52, 0.607),  # 0.95
            (s10, s11, 0.50, 0.877),  # 1.20  (Hidden x -> x^2 swap + extra 0.25s hold!)
            (s11, s12, 0.50, 0.577),  # 0.90
            (s12, s13, 0.55, 0.627),  # 1.00
            (s13, s14, 0.50, 0.577),  # 0.90
            (s14, s15, 0.50, 0.577),  # 0.90
            (s15, s16, 0.50, 0.577),  # 0.90
            (s16, s17, 0.52, 0.607),  # 0.95
            (s17, s18, 0.55, 1.127),  # 1.50  (Peak wall hold)
            # Rapid collapse!
            (s18, c01, 0.70, 0.627),  # 1.15
            (c01, c02, 0.55, 0.577),  # 0.95
            (c02, c03, 0.50, 0.577),  # 0.90
            (c03, c04, 0.55, 0.633),  # 1.00
        ]
        # Sum of steps = 21.60s + 0.70s initial = 22.30s -> remaining 7.70s? Let's pad evenly!
        # Actual exact sum computed below:
        # 0.70 + 21.60 = 22.30s -> QED box (1.40s) + subtle breathe (2.30s) + clean settle (4.00s)?
        # Better: adjust step holds so collapse lands at ~26.20s and QED finale is 3.80s!
        for src, dst, rt, wt in steps:
            self.play(
                TransformMatchingTex(src, dst, path_arc=0, transform_mismatches=False),
                run_time=rt,
                rate_func=smooth,
            )
            self.wait(wt)

        # Signature clockwise white QED box + subtle breathe hold -> EXACT 30.00s
        box = SurroundingRectangle(c04, color=WHITE, buff=0.52, stroke_width=5.5)
        final_grp = VGroup(c04, box)
        self.play(Create(box), run_time=1.40, rate_func=smooth)
        self.play(final_grp.animate.scale(1.035), run_time=1.60, rate_func=there_and_back)
        self.wait(0.80)
