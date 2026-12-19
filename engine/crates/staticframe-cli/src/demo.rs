//! Phase 1 minimal `rats159`-style demo scene (zero neon, zero shadowBlur):
//! - `#16161A` flat charcoal background
//! - Gliding white section title using analytical closed-form `spring_progress`
//! - Matte `#2E2E30` code card with `1px` `#3A3A3E` stroke fading via scratch `Pixmap`
//! - `#5B8DEF` blue dot timeline
//! - Intentional static hold window (`5.5s..8.5s`) demonstrating dirty-frame reuse

use staticframe_core::{
    draw_circle, draw_rounded_rect, draw_stroke_rounded_rect, ease_in_out_cubic, ease_out_cubic,
    interpolate, palette, spring_progress, Canvas, SpringConfig, TextAlign, TextEngine, TextStyle,
    TinySkiaBackend,
};

pub struct DemoScene;

impl DemoScene {
    /// Returns `true` if frame `t` changed visually relative to `prev_t` (dirty tracking).
    /// Frames inside the static hold window (`5.5s..8.5s`) skip rasterization completely.
    pub fn is_dirty(t: f32, prev_t: Option<f32>) -> bool {
        let Some(pt) = prev_t else {
            return true;
        };
        // Hold window where nothing moves on screen -> 100% static cached frame reuse!
        if (5.5..=8.5).contains(&t) && (5.5..=8.5).contains(&pt) {
            return false;
        }
        true
    }

    pub fn render(backend: &mut TinySkiaBackend, text: &mut TextEngine, t: f32, duration: f32) {
        let w = backend.width() as f32;
        let h = backend.height() as f32;
        let cx = w * 0.5;
        let cy = h * 0.5;
        let is_wide = w >= h;

        // 1. Flat `#16161A` background (exact RGB 22,22,26 — zero gradients, zero tiles).
        backend.clear(palette::BG);

        // 2. Title enters centered -> glides smoothly to top using analytical O(1) spring.
        let title_alpha = interpolate(t, 0.0, 0.35, 0.0, 1.0, ease_out_cubic)
            * interpolate(t, duration - 0.6, duration, 1.0, 0.0, ease_in_out_cubic);
        let glide = spring_progress(t - 0.9, SpringConfig::SMOOTH).clamp(0.0, 1.05);
        let title_y_top = if is_wide { 120.0 } else { 420.0 };
        let title_y = cy + (title_y_top - cy) * glide;
        let title_size = if is_wide {
            66.0 + (48.0 - 66.0) * glide.clamp(0.0, 1.0)
        } else {
            58.0 + (44.0 - 58.0) * glide.clamp(0.0, 1.0)
        };

        if title_alpha > 0.005 {
            backend.with_opacity_layer(title_alpha, |pm| {
                text.draw_text(
                    pm,
                    "1. C++ Is Not a \"Better C\"",
                    cx,
                    title_y,
                    TextStyle::sans(title_size, true, palette::TEXT),
                    Some(w * 0.86),
                );
            });
        }

        // 3. Matte `#2E2E30` code card fading cleanly via reusable scratch Pixmap.
        let card_alpha = interpolate(t, 1.5, 2.0, 0.0, 1.0, ease_out_cubic)
            * interpolate(t, duration - 0.6, duration, 1.0, 0.0, ease_in_out_cubic);
        let card_slide = interpolate(t, 1.5, 2.2, 32.0, 0.0, ease_out_cubic);

        if card_alpha > 0.005 {
            let card_w = if is_wide { 980.0 } else { 780.0 };
            let card_h = if is_wide { 310.0 } else { 320.0 };
            let card_x = cx - card_w * 0.5;
            let card_y = cy - card_h * 0.5 + card_slide + if is_wide { -20.0 } else { 20.0 };
            let font_sz = if is_wide { 34.0 } else { 30.0 };

            backend.with_opacity_layer(card_alpha, |pm| {
                draw_rounded_rect(pm, card_x, card_y, card_w, card_h, 22.0, palette::CODE_BG);
                draw_stroke_rounded_rect(
                    pm,
                    card_x,
                    card_y,
                    card_w,
                    card_h,
                    22.0,
                    1.0,
                    palette::CODE_STROKE,
                );

                let pad_x = card_x + 48.0;
                let mut ly = card_y + 48.0;
                let line_step = font_sz * 1.55;

                let style = TextStyle::mono(font_sz, false, palette::SYN_IDENT)
                    .with_align(TextAlign::Left);

                text.draw_rich_text(
                    pm,
                    &[("// C symbol vs C++ Itanium ABI mangling", palette::SYN_COMMENT)],
                    pad_x,
                    ly,
                    style,
                    Some(card_w - 80.0),
                );
                ly += line_step;

                text.draw_rich_text(
                    pm,
                    &[
                        ("int ", palette::SYN_TYPE),
                        ("add(", palette::SYN_IDENT),
                        ("int ", palette::SYN_TYPE),
                        ("a, ", palette::SYN_IDENT),
                        ("int ", palette::SYN_TYPE),
                        ("b);", palette::SYN_IDENT),
                    ],
                    pad_x,
                    ly,
                    style,
                    Some(card_w - 80.0),
                );
                ly += line_step * 1.25;

                text.draw_rich_text(
                    pm,
                    &[
                        ("C   ->  ", palette::MUTED),
                        ("add", palette::EMERALD),
                    ],
                    pad_x,
                    ly,
                    style,
                    Some(card_w - 80.0),
                );
                ly += line_step;

                text.draw_rich_text(
                    pm,
                    &[
                        ("C++ ->  ", palette::MUTED),
                        ("_Z3addii", palette::BLUE),
                    ],
                    pad_x,
                    ly,
                    style,
                    Some(card_w - 80.0),
                );
            });
        }

        // 4. Minimal subtitle / engine caption below the code card.
        let sub_alpha = interpolate(t, 2.2, 2.7, 0.0, 1.0, ease_out_cubic)
            * interpolate(t, duration - 0.6, duration, 1.0, 0.0, ease_in_out_cubic);
        if sub_alpha > 0.005 {
            let sub_y = if is_wide { cy + 215.0 } else { cy + 265.0 };
            backend.with_opacity_layer(sub_alpha, |pm| {
                text.draw_text(
                    pm,
                    "Rendered natively in Rust  •  staticframe Phase 1  •  Zero Chromium",
                    cx,
                    sub_y,
                    TextStyle::sans(if is_wide { 28.0 } else { 24.0 }, false, palette::SUBTEXT),
                    Some(w * 0.86),
                );
            });
        }

        // 5. Minimal `#5B8DEF` blue dot timeline (stays static during 5.5s..8.5s hold test).
        let dot_alpha = interpolate(t, 0.4, 0.8, 0.0, 1.0, ease_out_cubic)
            * interpolate(t, duration - 0.5, duration, 1.0, 0.0, ease_in_out_cubic);
        if dot_alpha > 0.005 {
            let track_y = if is_wide { h - 96.0 } else { 1190.0 };
            let track_w = if is_wide { 520.0 } else { 360.0 };
            let x0 = cx - track_w * 0.5;
            let active_idx = if t < 2.2 {
                0
            } else if t < 5.5 {
                1
            } else {
                2
            };

            backend.with_opacity_layer(dot_alpha, |pm| {
                for i in 0..3 {
                    let px = x0 + track_w * (i as f32 / 2.0);
                    let r = if i == active_idx { 8.0 } else { 5.5 };
                    let col = if i == active_idx {
                        palette::BLUE
                    } else {
                        palette::CODE_STROKE
                    };
                    draw_circle(pm, px, track_y, r, col);
                }
            });
        }
    }
}
