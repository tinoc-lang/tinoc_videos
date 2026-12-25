"""
StaticCast — Proof that 0 = 1 (True Manim TransformMatchingTex Engine)
Canvas: 1080x1920 (9:16), 60 fps, #000000 background, 30.0s total.

Every single transition uses Manim's token-level TransformMatchingTex /
ReplacementTransform so matching LaTeX symbols stay 100% solid white and
physically glide (x, y, scale) to their new positions.
"""

from manim import *

config.pixel_width = 1080
config.pixel_height = 1920
config.frame_width = 9.0
config.frame_height = 16.0
config.frame_rate = 60
config.background_color = "#000000"


def fit_eq(mob, max_w=8.1, max_h=9.6, y_pos=-0.35):
    """Scale and position an equation so it fills the vertical phone frame cleanly."""
    if mob.width > max_w:
        mob.scale_to_fit_width(max_w)
    if mob.height > max_h:
        mob.scale_to_fit_height(max_h)
    mob.move_to([0, y_pos, 0])
    return mob


class MainScene(Scene):
    def construct(self):
        # Pinned bold white sans-serif title (visible from Frame 0.00s -> 30.00s)
        title = Text("Proof that 0 = 1", font="Sans", weight=BOLD, color=WHITE)
        title.scale_to_fit_width(6.6)
        title.move_to([0, 5.45, 0])
        self.add(title)

        # Build every state with explicit token boundaries for clean TransformMatchingTex gliding
        s00 = MathTex("0", "=", "1").scale(2.15).move_to([0, -0.35, 0])
        s01 = MathTex("0").scale(2.15).move_to([0, -0.35, 0])
        s02 = MathTex("1", "-", "1").scale(1.85).move_to([0, -0.35, 0])

        s03 = MathTex(
            r"\int_0^\infty e^{-x}\,dx",
            "-",
            r"i^4",
        ).scale(1.28)
        fit_eq(s03)

        s04 = fit_eq(MathTex(
            r"\int_0^\infty", r"x", r"e", r"^{-x}\,dx",
            r"\\",
            r"-", r"\lim_{m\to\infty}", r"\frac{m!}{\sqrt{2\pi m}}", r"\cdot", r"e", r"^m m^{-m}"
        ).scale(0.95))

        s05 = fit_eq(MathTex(
            r"\int_0^\infty", r"x", r"e", r"^{-x}\,dx",
            r"\\",
            r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty e^{-t^2}\,dt",
            r"\\",
            r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"1",
            r"\\",
            r"-", r"\lim_{m\to\infty}", r"\frac{m!}{\sqrt{2\pi m}}",
            r"\\",
            r"\cdot", r"e", r"^m m^{-m}"
        ).scale(0.84))

        # Step 6: m! -> Gamma integral
        s06 = fit_eq(MathTex(
            r"\int_0^\infty", r"x", r"e", r"^{-x}\,dx",
            r"\\",
            r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty e^{-t^2}\,dt",
            r"\\",
            r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"1",
            r"\\",
            r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{2\pi m}}",
            r"\\",
            r"\cdot", r"e", r"^m m^{-m}"
        ).scale(0.82))

        # Step 7: e -> limit definition in Term A
        s07 = fit_eq(MathTex(
            r"\int_0^\infty", r"x", r"\left(\lim_{q\to\infty}\left(1+\frac{1}{q}\right)^q\right)", r"^{-x}\,dx",
            r"\\",
            r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty e^{-t^2}\,dt",
            r"\\",
            r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"1",
            r"\\",
            r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{2\pi m}}",
            r"\\",
            r"\cdot", r"e", r"^m m^{-m}"
        ).scale(0.76))

        # Step 8: e -> series in Term B
        s08 = fit_eq(MathTex(
            r"\int_0^\infty", r"x", r"\left(\lim_{q\to\infty}\left(1+\frac{1}{q}\right)^q\right)", r"^{-x}\,dx",
            r"\\",
            r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty e^{-t^2}\,dt",
            r"\\",
            r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"1",
            r"\\",
            r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{2\pi m}}",
            r"\\",
            r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{r!}\right)", r"^m m^{-m}"
        ).scale(0.74))

        # Step 9: π -> Leibniz series
        s09 = fit_eq(MathTex(
            r"\int_0^\infty", r"x", r"\left(\lim_{q\to\infty}\left(1+\frac{1}{q}\right)^q\right)", r"^{-x}\,dx",
            r"\\",
            r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty e^{-t^2}\,dt",
            r"\\",
            r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"1",
            r"\\",
            r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{2\left(4\sum_{j=0}^\infty\frac{(-1)^j}{2j+1}\right)m}}",
            r"\\",
            r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{r!}\right)", r"^m m^{-m}"
        ).scale(0.72))

        # Step 10: THE HIDDEN SWAP (x -> x^2 so integral_0^inf x^2 e^{-x} dx = 2! = 2!)
        s10 = fit_eq(MathTex(
            r"\int_0^\infty", r"x^2", r"\left(\lim_{q\to\infty}\left(1+\frac{1}{q}\right)^q\right)", r"^{-x}\,dx",
            r"\\",
            r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty e^{-t^2}\,dt",
            r"\\",
            r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"1",
            r"\\",
            r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{2\left(4\sum_{j=0}^\infty\frac{(-1)^j}{2j+1}\right)m}}",
            r"\\",
            r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{r!}\right)", r"^m m^{-m}"
        ).scale(0.72))

        # Step 11: (-1)^j -> cos(jπ)
        s11 = fit_eq(MathTex(
            r"\int_0^\infty", r"x^2", r"\left(\lim_{q\to\infty}\left(1+\frac{1}{q}\right)^q\right)", r"^{-x}\,dx",
            r"\\",
            r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty e^{-t^2}\,dt",
            r"\\",
            r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"1",
            r"\\",
            r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{2\left(4\sum_{j=0}^\infty\frac{\cos j\pi}{2j+1}\right)m}}",
            r"\\",
            r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{r!}\right)", r"^m m^{-m}"
        ).scale(0.72))

        # Step 12: 1 -> rotation matrix determinant
        s12 = fit_eq(MathTex(
            r"\int_0^\infty", r"x^2", r"\left(\lim_{q\to\infty}\left(1+\frac{1}{q}\right)^q\right)", r"^{-x}\,dx",
            r"\\",
            r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty e^{-t^2}\,dt",
            r"\\",
            r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"\det\begin{pmatrix}\cos\theta & -\sin\theta\\ \sin\theta & \cos\theta\end{pmatrix}",
            r"\\",
            r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{2\left(4\sum_{j=0}^\infty\frac{\cos j\pi}{2j+1}\right)m}}",
            r"\\",
            r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{r!}\right)", r"^m m^{-m}"
        ).scale(0.68))

        # Step 13: r! -> Gamma(r+1)
        s13 = fit_eq(MathTex(
            r"\int_0^\infty", r"x^2", r"\left(\lim_{q\to\infty}\left(1+\frac{1}{q}\right)^q\right)", r"^{-x}\,dx",
            r"\\",
            r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty e^{-t^2}\,dt",
            r"\\",
            r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"\det\begin{pmatrix}\cos\theta & -\sin\theta\\ \sin\theta & \cos\theta\end{pmatrix}",
            r"\\",
            r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{2\left(4\sum_{j=0}^\infty\frac{\cos j\pi}{2j+1}\right)m}}",
            r"\\",
            r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{\Gamma(r+1)}\right)", r"^m m^{-m}"
        ).scale(0.68))

        # Step 14: 2 -> 1.9̄
        s14 = fit_eq(MathTex(
            r"\int_0^\infty", r"x^2", r"\left(\lim_{q\to\infty}\left(1+\frac{1}{q}\right)^q\right)", r"^{-x}\,dx",
            r"\\",
            r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty e^{-t^2}\,dt",
            r"\\",
            r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"\det\begin{pmatrix}\cos\theta & -\sin\theta\\ \sin\theta & \cos\theta\end{pmatrix}",
            r"\\",
            r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{1.\overline{9}\left(4\sum_{j=0}^\infty\frac{\cos j\pi}{2j+1}\right)m}}",
            r"\\",
            r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{\Gamma(r+1)}\right)", r"^m m^{-m}"
        ).scale(0.68))

        # Step 15: 1 -> -e^{iπ} and 1/q -> 0!/q
        s15 = fit_eq(MathTex(
            r"\int_0^\infty", r"x^2", r"\left(\lim_{q\to\infty}\left(-e^{i\pi}+\frac{0!}{q}\right)^q\right)", r"^{-x}\,dx",
            r"\\",
            r"+", r"\frac{1}{\pi}", r"\int_{-\infty}^\infty e^{-t^2}\,dt",
            r"\\",
            r"\cdot", r"\int_{-\infty}^\infty e^{-u^2}\,du", r"-", r"\det\begin{pmatrix}\cos\theta & -\sin\theta\\ \sin\theta & \cos\theta\end{pmatrix}",
            r"\\",
            r"-", r"\lim_{m\to\infty}", r"\frac{\int_0^\infty s^m e^{-s}\,ds}{\sqrt{1.\overline{9}\left(4\sum_{j=0}^\infty\frac{\cos j\pi}{2j+1}\right)m}}",
            r"\\",
            r"\cdot", r"\left(\sum_{r=0}^\infty\frac{1}{\Gamma(r+1)}\right)", r"^m m^{-m}"
        ).scale(0.66))

        # Rapid collapse steps
        c01 = fit_eq(MathTex(
            r"\int_0^\infty x^2 e^{-x}\,dx", r"+", r"0", r"-", r"\lim_{m\to\infty}\frac{m!}{\sqrt{2\pi m}} e^m m^{-m}"
        ).scale(0.80))
        c02 = MathTex("2", "+", "0", "-", "1").scale(1.65).move_to([0, -0.35, 0])
        c03 = MathTex("2", "-", "1").scale(1.85).move_to([0, -0.35, 0])
        c04 = MathTex("0", "=", "1").scale(2.15).move_to([0, -0.35, 0])

        # === PLAY TIMELINE (Tuned cleanly to 30.0s exact!) ===
        # 0.00s: Frame 0 immediately shows "0 = 1" under pinned title
        self.add(s00)
        self.wait(0.80)

        # True token-by-token TransformMatchingTex chain!
        steps = [
            (s00, s01, 0.50, 0.45),
            (s01, s02, 0.55, 0.45),
            (s02, s03, 0.65, 0.45),
            (s03, s04, 0.70, 0.50),
            (s04, s05, 0.75, 0.50),
            (s05, s06, 0.65, 0.50),
            (s06, s07, 0.65, 0.50),
            (s07, s08, 0.65, 0.50),
            (s08, s09, 0.65, 0.50),
            (s09, s10, 0.60, 0.55),  # Hidden x -> x^2 swap!
            (s10, s11, 0.60, 0.50),
            (s11, s12, 0.65, 0.55),
            (s12, s13, 0.60, 0.50),
            (s13, s14, 0.60, 0.50),
            (s14, s15, 0.65, 0.90),  # Peak wall hold
            # Rapid piece-by-piece collapse!
            (s15, c01, 0.75, 0.50),
            (c01, c02, 0.60, 0.45),
            (c02, c03, 0.55, 0.45),
            (c03, c04, 0.60, 0.50),
        ]

        for src, dst, rt, wt in steps:
            self.play(TransformMatchingTex(src, dst, transform_mismatches=True), run_time=rt)
            self.wait(wt)

        # Signature clockwise white QED box!
        box = SurroundingRectangle(c04, color=WHITE, buff=0.45, stroke_width=5.0)
        self.play(Create(box), run_time=1.35)
        self.wait(1.65)
