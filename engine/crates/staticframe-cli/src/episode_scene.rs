//! Unified `taffy`-laid-out episode scene driven by `RenderData` (`render_data.json`).
//! The exact same scene definition adapts automatically to BOTH `1920x1080` (16:9)
//! and `1080x1920` (9:16 YouTube Shorts) inside their respective `SafeArea` boxes.

use staticframe_code::{CodeSnapshot, SyntaxHighlighter};
use staticframe_core::{
    draw_circle, draw_rounded_rect, draw_stroke_rounded_rect, ease_in_out_cubic, ease_out_cubic,
    interpolate, palette, Canvas, EpisodeBeat, RenderData, TextAlign, TextEngine, TextStyle,
    TinySkiaBackend,
};
use staticframe_layout::{
    find_rect, length, validate_rects, AlignItems, FlexLayout, JustifyContent, LayoutIssue,
    SafeArea, Size, Style, TaffyAuto,
};

pub struct EpisodeScene<'a> {
    pub data: &'a RenderData,
}

impl<'a> EpisodeScene<'a> {
    pub fn new(data: &'a RenderData) -> Self {
        Self { data }
    }

    pub fn active_beat_index(&self, t: f64) -> usize {
        if self.data.beats.is_empty() {
            return 0;
        }
        for (i, b) in self.data.beats.iter().enumerate() {
            if t < b.start + b.duration {
                return i;
            }
        }
        self.data.beats.len() - 1
    }

    /// Build the responsive Flexbox layout for `beat` inside `safe_area`.
    fn build_layout(
        &self,
        beat: &EpisodeBeat,
        safe_area: &SafeArea,
        text: &mut TextEngine,
    ) -> anyhow::Result<Vec<staticframe_layout::ComputedRect>> {
        let is_wide = safe_area.is_wide();
        let pad_x = if is_wide { 44.0 } else { 32.0 };
        let pad_y = if is_wide { 36.0 } else { 30.0 };

        let badge_sz = if is_wide { 22.0 } else { 22.0 };
        let head_sz = if is_wide { 56.0 } else { 46.0 };
        let code_sz = if is_wide { 32.0 } else { 26.0 };
        let cap_sz = if is_wide { 28.0 } else { 28.0 };

        let code_style = TextStyle::mono(code_sz, false, palette::SYN_IDENT)
            .with_align(TextAlign::Left);
        let (_, code_text_h) = text.measure(
            &beat.code,
            code_style,
            Some((safe_area.width() - pad_x * 2.0 - 16.0).max(200.0)),
        );
        let card_w = if is_wide {
            safe_area.width().min(1060.0)
        } else {
            safe_area.width() - 24.0
        };
        let card_h = (code_text_h + pad_y * 2.0).max(if is_wide { 210.0 } else { 190.0 });

        let mut fl = FlexLayout::new();
        let badge_node = fl.new_text(
            "badge",
            &beat.badge,
            TextStyle::mono(badge_sz, true, palette::BLUE).with_align(TextAlign::Center),
            Style::default(),
        )?;
        let headline_node = fl.new_text(
            "headline",
            &beat.headline,
            TextStyle::sans(head_sz, true, palette::TEXT).with_align(TextAlign::Center),
            Style {
                max_size: Size {
                    width: length(safe_area.width() - 16.0),
                    height: staticframe_layout::LengthPercentageAuto::AUTO,
                },
                ..Style::default()
            },
        )?;
        let code_card_node = fl.new_fixed("code_card", card_w, card_h, Style::default())?;
        let caption_text = if beat.narration.is_empty() {
            " ".to_string()
        } else {
            beat.narration.clone()
        };
        let caption_node = fl.new_text(
            "caption",
            caption_text,
            TextStyle::sans(cap_sz, false, palette::SUBTEXT).with_align(TextAlign::Center),
            Style {
                max_size: Size {
                    width: length(safe_area.width() - 32.0),
                    height: staticframe_layout::LengthPercentageAuto::AUTO,
                },
                ..Style::default()
            },
        )?;
        let dots_node = fl.new_fixed(
            "dots",
            (self.data.beats.len().max(1) as f32 * 44.0).min(safe_area.width()),
            24.0,
            Style::default(),
        )?;

        let gap_y = if is_wide { 36.0 } else { 32.0 };
        let root = fl.new_column(
            "root",
            Style {
                size: Size {
                    width: length(safe_area.width()),
                    height: length(safe_area.height()),
                },
                align_items: AlignItems::CENTER,
                justify_content: JustifyContent::CENTER,
                gap: Size {
                    width: length(0.0),
                    height: length(gap_y),
                },
                ..Style::default()
            },
            &[badge_node, headline_node, code_card_node, caption_node, dots_node],
        )?;

        let rects = fl.compute_in_safe_area(root, safe_area, text)?;
        Ok(rects)
    }

    /// Validate all beats against `SafeArea` overflow, overlap, and missing glyphs.
    pub fn check_all(
        &self,
        width: u32,
        height: u32,
        text: &mut TextEngine,
    ) -> anyhow::Result<Vec<(String, LayoutIssue)>> {
        let sa = SafeArea::for_dimensions(width, height);
        let mut all_issues = Vec::new();
        for beat in &self.data.beats {
            let rects = self.build_layout(beat, &sa, text)?;
            for issue in validate_rects(&rects, &sa, "root") {
                all_issues.push((beat.id.clone(), issue));
            }
        }
        Ok(all_issues)
    }

    pub fn render(
        &self,
        backend: &mut TinySkiaBackend,
        text: &mut TextEngine,
        t: f64,
        show_safe_zones: bool,
    ) -> anyhow::Result<()> {
        let w = backend.width();
        let h = backend.height();
        let sa = SafeArea::for_dimensions(w, h);
        backend.clear(palette::BG);

        if self.data.beats.is_empty() {
            if show_safe_zones {
                sa.draw_overlay(&mut backend.main);
            }
            return Ok(());
        }

        let idx = self.active_beat_index(t);
        let beat = &self.data.beats[idx];
        let local_t = (t - beat.start).max(0.0) as f32;
        let beat_dur = beat.duration.max(0.1) as f32;

        // Smooth beat-in / beat-out fade
        let beat_alpha = interpolate(local_t, 0.0, 0.25, 0.0, 1.0, ease_out_cubic)
            * interpolate(local_t, beat_dur - 0.22, beat_dur, 1.0, 0.0, ease_in_out_cubic);
        let card_slide = interpolate(local_t, 0.0, 0.35, 22.0, 0.0, ease_out_cubic);

        let rects = self.build_layout(beat, &sa, text)?;
        let is_wide = sa.is_wide();
        let pad_x = if is_wide { 44.0 } else { 32.0 };
        let pad_y = if is_wide { 36.0 } else { 30.0 };

        let badge_style =
            TextStyle::mono(22.0, true, palette::BLUE).with_align(TextAlign::Center);
        let head_style = TextStyle::sans(if is_wide { 56.0 } else { 46.0 }, true, palette::TEXT)
            .with_align(TextAlign::Center);
        let code_style = TextStyle::mono(if is_wide { 32.0 } else { 26.0 }, false, palette::SYN_IDENT)
            .with_align(TextAlign::Left);
        let cap_style = TextStyle::sans(28.0, false, palette::SUBTEXT).with_align(TextAlign::Center);

        backend.with_opacity_layer(beat_alpha, |pm| {
            if let Some(r) = find_rect(&rects, "badge") {
                if !beat.badge.is_empty() {
                    text.draw_text(pm, &beat.badge, r.center_x(), r.y, badge_style, Some(sa.width()));
                }
            }
            if let Some(r) = find_rect(&rects, "headline") {
                text.draw_text(
                    pm,
                    &beat.headline,
                    r.center_x(),
                    r.y,
                    head_style,
                    Some(sa.width() - 16.0),
                );
            }
            if let Some(r) = find_rect(&rects, "code_card") {
                let cy = r.y + card_slide;
                draw_rounded_rect(pm, r.x, cy, r.w, r.h, 20.0, palette::CODE_BG);
                draw_stroke_rounded_rect(pm, r.x, cy, r.w, r.h, 20.0, 1.0, palette::CODE_STROKE);
                let hl = SyntaxHighlighter::new();
                let snap = CodeSnapshot::build(&hl, text, &beat.code, "cpp", code_style.size, 1.48);
                snap.draw(
                    pm,
                    text,
                    r.x + pad_x,
                    cy + pad_y,
                    code_style.size,
                    beat.highlight_lines.as_deref(),
                    (r.w - pad_x * 1.2).max(160.0),
                );
            }
            if let Some(r) = find_rect(&rects, "caption") {
                // Word-synced karaoke highlight: highlight the active spoken word in `#5B8DEF`.
                let active_word_idx = beat.words.iter().position(|w| t >= w.start && t <= w.end);
                if let Some(aw_idx) = active_word_idx {
                    let active_word = beat.words[aw_idx].word.to_ascii_lowercase();
                    let tokens: Vec<String> = beat
                        .narration
                        .split_inclusive(' ')
                        .map(|s| s.to_string())
                        .collect();
                    let spans: Vec<(&str, staticframe_core::Rgba)> = tokens
                        .iter()
                        .map(|tok| {
                            let clean = tok
                                .trim()
                                .trim_matches(|c: char| !c.is_alphanumeric())
                                .to_ascii_lowercase();
                            let col = if clean == active_word && !active_word.is_empty() {
                                palette::BLUE
                            } else {
                                palette::SUBTEXT
                            };
                            (tok.as_str(), col)
                        })
                        .collect();
                    text.draw_rich_text(
                        pm,
                        &spans,
                        r.center_x(),
                        r.y,
                        cap_style,
                        Some(sa.width() - 32.0),
                    );
                } else {
                    text.draw_text(
                        pm,
                        &beat.narration,
                        r.center_x(),
                        r.y,
                        cap_style,
                        Some(sa.width() - 32.0),
                    );
                }
            }
        });

        // Persistent `#5B8DEF` timeline dot strip
        if let Some(r) = find_rect(&rects, "dots") {
            let count = self.data.beats.len().max(1);
            let step = if count > 1 {
                r.w / (count - 1) as f32
            } else {
                0.0
            };
            let start_x = if count > 1 { r.x } else { r.center_x() };
            let cy = r.center_y();
            for i in 0..count {
                let px = start_x + step * i as f32;
                let active = i == idx;
                draw_circle(
                    &mut backend.main,
                    px,
                    cy,
                    if active { 8.0 } else { 5.5 },
                    if active {
                        palette::BLUE
                    } else {
                        palette::CODE_STROKE
                    },
                );
            }
        }

        if show_safe_zones {
            sa.draw_overlay(&mut backend.main);
        }
        Ok(())
    }
}

