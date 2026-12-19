//! True 2D sliding token code morphing powered by `similar`'s **Patience diff**.
//!
//! Surpasses Motion Canvas's `CodeCursor.ts`: instead of fading changed text out/in
//! with a blank gap at `progress = 0.5`, unchanged tokens smoothly **slide `(x, y)`**
//! directly across lines and columns while lerping syntax colors!

use crate::highlight::{CodeToken, SyntaxHighlighter};
use similar::{capture_diff_slices, Algorithm, DiffOp};
use staticframe_core::{
    draw_fill_rect, ease_in_out_cubic, ease_out_cubic, interpolate, lerp, palette, Rgba,
    TextAlign, TextEngine, TextStyle,
};
use tiny_skia::Pixmap;

#[derive(Debug, Clone)]
pub struct PositionedToken {
    pub text: String,
    pub color: Rgba,
    pub line: usize,
    pub x: f32,
    pub y: f32,
}

#[derive(Debug, Clone)]
pub struct CodeSnapshot {
    pub tokens: Vec<PositionedToken>,
    pub line_count: usize,
    pub char_w: f32,
    pub line_h: f32,
}

impl CodeSnapshot {
    /// Highlight and pre-position every token once (at scene build time, never per frame).
    pub fn build(
        highlighter: &SyntaxHighlighter,
        text_engine: &mut TextEngine,
        code: &str,
        lang: &str,
        font_size: f32,
        line_height_mult: f32,
    ) -> Self {
        let style = TextStyle::mono(font_size, false, palette::SYN_IDENT);
        let (cell_w, _) = text_engine.measure("M", style, None);
        let char_w = cell_w.max(font_size * 0.58);
        let line_h = font_size * line_height_mult;

        let raw: Vec<CodeToken> = highlighter.tokenize(code, lang);
        let line_count = code.lines().count().max(1);
        let tokens = raw
            .into_iter()
            .map(|t| PositionedToken {
                x: t.col as f32 * char_w,
                y: t.line as f32 * line_h,
                line: t.line,
                text: t.text,
                color: t.color,
            })
            .collect();

        Self {
            tokens,
            line_count,
            char_w,
            line_h,
        }
    }

    /// Render a static highlighted code snapshot with optional Code Hike-style line focus/dimming.
    pub fn draw(
        &self,
        pm: &mut Pixmap,
        text_engine: &mut TextEngine,
        origin_x: f32,
        origin_y: f32,
        font_size: f32,
        focus_lines: Option<&[u32]>,
        highlight_band_width: f32,
    ) {
        if let Some(focused) = focus_lines {
            for &ln in focused {
                let fy = origin_y + (ln.saturating_sub(1) as f32) * self.line_h - 4.0;
                draw_fill_rect(
                    pm,
                    origin_x - 16.0,
                    fy,
                    highlight_band_width,
                    self.line_h,
                    Rgba::new(91, 141, 239, 28),
                );
            }
        }

        let base_style = TextStyle::mono(font_size, false, palette::SYN_IDENT)
            .with_align(TextAlign::Left);
        for tok in &self.tokens {
            let line_1 = tok.line as u32 + 1;
            let dim = match focus_lines {
                Some(list) if !list.is_empty() && !list.contains(&line_1) => 0.28,
                _ => 1.0,
            };
            let style = TextStyle {
                color: tok.color.with_opacity(dim),
                ..base_style
            };
            text_engine.draw_text(
                pm,
                &tok.text,
                origin_x + tok.x,
                origin_y + tok.y,
                style,
                None,
            );
        }
    }
}

#[derive(Debug, Clone)]
enum MorphTrack {
    Slide {
        text: String,
        from_x: f32,
        from_y: f32,
        to_x: f32,
        to_y: f32,
        from_color: Rgba,
        to_color: Rgba,
    },
    FadeOut {
        text: String,
        x: f32,
        y: f32,
        color: Rgba,
    },
    FadeIn {
        text: String,
        x: f32,
        y: f32,
        color: Rgba,
    },
}

/// Pre-computed Patience-diff transition between two `CodeSnapshot`s.
pub struct CodeMorph {
    tracks: Vec<MorphTrack>,
    pub font_size: f32,
}

impl CodeMorph {
    pub fn between(from: &CodeSnapshot, to: &CodeSnapshot, font_size: f32) -> Self {
        let a_keys: Vec<&str> = from.tokens.iter().map(|t| t.text.as_str()).collect();
        let b_keys: Vec<&str> = to.tokens.iter().map(|t| t.text.as_str()).collect();
        let ops = capture_diff_slices(Algorithm::Patience, &a_keys, &b_keys);

        let mut tracks = Vec::with_capacity(from.tokens.len() + to.tokens.len());
        for op in ops {
            match op {
                DiffOp::Equal {
                    old_index,
                    new_index,
                    len,
                } => {
                    for k in 0..len {
                        let a = &from.tokens[old_index + k];
                        let b = &to.tokens[new_index + k];
                        tracks.push(MorphTrack::Slide {
                            text: a.text.clone(),
                            from_x: a.x,
                            from_y: a.y,
                            to_x: b.x,
                            to_y: b.y,
                            from_color: a.color,
                            to_color: b.color,
                        });
                    }
                }
                DiffOp::Delete {
                    old_index,
                    old_len,
                    ..
                } => {
                    for k in 0..old_len {
                        let a = &from.tokens[old_index + k];
                        tracks.push(MorphTrack::FadeOut {
                            text: a.text.clone(),
                            x: a.x,
                            y: a.y,
                            color: a.color,
                        });
                    }
                }
                DiffOp::Insert {
                    new_index,
                    new_len,
                    ..
                } => {
                    for k in 0..new_len {
                        let b = &to.tokens[new_index + k];
                        tracks.push(MorphTrack::FadeIn {
                            text: b.text.clone(),
                            x: b.x,
                            y: b.y,
                            color: b.color,
                        });
                    }
                }
                DiffOp::Replace {
                    old_index,
                    old_len,
                    new_index,
                    new_len,
                } => {
                    for k in 0..old_len {
                        let a = &from.tokens[old_index + k];
                        tracks.push(MorphTrack::FadeOut {
                            text: a.text.clone(),
                            x: a.x,
                            y: a.y,
                            color: a.color,
                        });
                    }
                    for k in 0..new_len {
                        let b = &to.tokens[new_index + k];
                        tracks.push(MorphTrack::FadeIn {
                            text: b.text.clone(),
                            x: b.x,
                            y: b.y,
                            color: b.color,
                        });
                    }
                }
            }
        }

        Self { tracks, font_size }
    }

    pub fn track_counts(&self) -> (usize, usize, usize) {
        let (mut slides, mut outs, mut ins) = (0, 0, 0);
        for tr in &self.tracks {
            match tr {
                MorphTrack::Slide { .. } => slides += 1,
                MorphTrack::FadeOut { .. } => outs += 1,
                MorphTrack::FadeIn { .. } => ins += 1,
            }
        }
        (slides, outs, ins)
    }

    /// Draw the interpolated code state at normalized `progress` in `0.0..=1.0`.
    pub fn draw(
        &self,
        pm: &mut Pixmap,
        text_engine: &mut TextEngine,
        origin_x: f32,
        origin_y: f32,
        progress: f32,
    ) {
        let p = progress.clamp(0.0, 1.0);
        let move_t = ease_in_out_cubic(p);
        let base_style = TextStyle::mono(self.font_size, false, palette::SYN_IDENT)
            .with_align(TextAlign::Left);

        for tr in &self.tracks {
            match tr {
                MorphTrack::Slide {
                    text,
                    from_x,
                    from_y,
                    to_x,
                    to_y,
                    from_color,
                    to_color,
                } => {
                    let x = lerp(*from_x, *to_x, move_t);
                    let y = lerp(*from_y, *to_y, move_t);
                    let col = from_color.lerp(*to_color, move_t);
                    let style = TextStyle {
                        color: col,
                        ..base_style
                    };
                    text_engine.draw_text(pm, text, origin_x + x, origin_y + y, style, None);
                }
                MorphTrack::FadeOut { text, x, y, color } => {
                    let alpha = interpolate(p, 0.0, 0.45, 1.0, 0.0, ease_out_cubic);
                    if alpha <= 0.01 {
                        continue;
                    }
                    let dy = interpolate(p, 0.0, 0.45, 0.0, -6.0, ease_out_cubic);
                    let style = TextStyle {
                        color: color.with_opacity(alpha),
                        ..base_style
                    };
                    text_engine.draw_text(pm, text, origin_x + *x, origin_y + *y + dy, style, None);
                }
                MorphTrack::FadeIn { text, x, y, color } => {
                    let alpha = interpolate(p, 0.35, 1.0, 0.0, 1.0, ease_out_cubic);
                    if alpha <= 0.01 {
                        continue;
                    }
                    let dy = interpolate(p, 0.35, 1.0, 6.0, 0.0, ease_out_cubic);
                    let style = TextStyle {
                        color: color.with_opacity(alpha),
                        ..base_style
                    };
                    text_engine.draw_text(pm, text, origin_x + *x, origin_y + *y + dy, style, None);
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn patience_diff_slides_unchanged_tokens() {
        let hl = SyntaxHighlighter::new();
        let mut te = TextEngine::new();
        let a = CodeSnapshot::build(&hl, &mut te, "int x = 1;\nreturn x;\n", "cpp", 28.0, 1.5);
        let b = CodeSnapshot::build(
            &hl,
            &mut te,
            "const int x = 42;\nreturn x;\n",
            "cpp",
            28.0,
            1.5,
        );
        let morph = CodeMorph::between(&a, &b, 28.0);
        let (slides, outs, ins) = morph.track_counts();
        assert!(slides >= 6, "expected unchanged tokens to slide, got {slides}");
        assert!(outs >= 1, "expected '1' to fade out, got {outs}");
        assert!(ins >= 2, "expected 'const' & '42' to fade in, got {ins}");
    }
}
