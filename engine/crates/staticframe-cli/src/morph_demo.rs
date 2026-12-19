//! Phase 3 showcase: 3-state C++ code morph powered by `syntect` (`default-fancy`)
//! + `similar` **Patience diff** with true 2D `(x, y)` sliding tokens.

use staticframe_code::{CodeMorph, CodeSnapshot, SyntaxHighlighter};
use staticframe_core::{
    draw_circle, draw_rounded_rect, draw_stroke_rounded_rect, ease_out_cubic, interpolate, palette,
    Canvas, TextAlign, TextEngine, TextStyle, TinySkiaBackend,
};

const STATE_1: &str = "struct Buffer {\n  int* data;\n  int size;\n};\n";
const STATE_2: &str = "class Buffer {\n  int* data;\n  int size;\npublic:\n  ~Buffer() { delete[] data; }\n};\n";
const STATE_3: &str = "struct Buffer {\n  std::unique_ptr<int[]> data;\n  int size;\n};\n";

pub struct MorphDemo {
    s1: CodeSnapshot,
    s2: CodeSnapshot,
    s3: CodeSnapshot,
    m12: CodeMorph,
    m23: CodeMorph,
    font_size: f32,
}

impl MorphDemo {
    pub fn new(text: &mut TextEngine, width: u32, height: u32) -> Self {
        let is_wide = width >= height;
        let font_size = if is_wide { 34.0 } else { 26.0 };
        let hl = SyntaxHighlighter::new();
        let s1 = CodeSnapshot::build(&hl, text, STATE_1, "cpp", font_size, 1.52);
        let s2 = CodeSnapshot::build(&hl, text, STATE_2, "cpp", font_size, 1.52);
        let s3 = CodeSnapshot::build(&hl, text, STATE_3, "cpp", font_size, 1.52);
        let m12 = CodeMorph::between(&s1, &s2, font_size);
        let m23 = CodeMorph::between(&s2, &s3, font_size);
        Self {
            s1,
            s2,
            s3,
            m12,
            m23,
            font_size,
        }
    }

    pub fn render(&self, backend: &mut TinySkiaBackend, text: &mut TextEngine, t: f32) {
        let w = backend.width() as f32;
        let h = backend.height() as f32;
        let cx = w * 0.5;
        let cy = h * 0.5;
        let is_wide = w >= h;

        backend.clear(palette::BG);

        let title = if t < 2.1 {
            "1. Plain C-Style Struct"
        } else if t < 4.3 {
            "2. RAII Adds Hidden Destructor"
        } else {
            "3. Zero-Leak Ownership"
        };
        let label_alpha = interpolate(t, 0.0, 0.3, 0.0, 1.0, ease_out_cubic);
        backend.with_opacity_layer(label_alpha, |pm| {
            text.draw_text(
                pm,
                title,
                cx,
                if is_wide { 155.0 } else { 430.0 },
                TextStyle::sans(if is_wide { 54.0 } else { 44.0 }, true, palette::TEXT)
                    .with_align(TextAlign::Center),
                Some(w * 0.86),
            );
        });

        let card_w = if is_wide { 1080.0 } else { 800.0 };
        let card_h = if is_wide { 400.0 } else { 360.0 };
        let card_x = cx - card_w * 0.5;
        let card_y = cy - card_h * 0.5 + if is_wide { 10.0 } else { 30.0 };
        let pad_x = if is_wide { 56.0 } else { 36.0 };
        let pad_y = if is_wide { 52.0 } else { 44.0 };

        draw_rounded_rect(
            &mut backend.main,
            card_x,
            card_y,
            card_w,
            card_h,
            22.0,
            palette::CODE_BG,
        );
        draw_stroke_rounded_rect(
            &mut backend.main,
            card_x,
            card_y,
            card_w,
            card_h,
            22.0,
            1.0,
            palette::CODE_STROKE,
        );

        let ox = card_x + pad_x;
        let oy = card_y + pad_y;

        if t < 1.5 {
            self.s1
                .draw(&mut backend.main, text, ox, oy, self.font_size, None, card_w);
        } else if t < 2.7 {
            let p = ((t - 1.5) / 1.2).clamp(0.0, 1.0);
            self.m12.draw(&mut backend.main, text, ox, oy, p);
        } else if t < 3.8 {
            self.s2.draw(
                &mut backend.main,
                text,
                ox,
                oy,
                self.font_size,
                Some(&[5]),
                card_w - 40.0,
            );
        } else if t < 5.0 {
            let p = ((t - 3.8) / 1.2).clamp(0.0, 1.0);
            self.m23.draw(&mut backend.main, text, ox, oy, p);
        } else {
            self.s3.draw(
                &mut backend.main,
                text,
                ox,
                oy,
                self.font_size,
                Some(&[2]),
                card_w - 40.0,
            );
        }

        // Caption + timeline dots
        text.draw_text(
            &mut backend.main,
            "Patience diff  •  2D sliding tokens  •  syntect (pure Rust)",
            cx,
            if is_wide { card_y + card_h + 52.0 } else { card_y + card_h + 62.0 },
            TextStyle::sans(if is_wide { 26.0 } else { 22.0 }, false, palette::MUTED)
                .with_align(TextAlign::Center),
            Some(w * 0.86),
        );

        let track_y = if is_wide { h - 92.0 } else { 1185.0 };
        let track_w = if is_wide { 260.0 } else { 200.0 };
        let active_idx = if t < 2.1 { 0 } else if t < 4.3 { 1 } else { 2 };
        for i in 0..3 {
            let px = cx - track_w * 0.5 + track_w * (i as f32 / 2.0);
            draw_circle(
                &mut backend.main,
                px,
                track_y,
                if i == active_idx { 8.0 } else { 5.5 },
                if i == active_idx {
                    palette::BLUE
                } else {
                    palette::CODE_STROKE
                },
            );
        }
    }
}
