//! Deterministic pure-Rust text shaping & glyph blitting powered by `cosmic-text 0.19`.
//! Loads ONLY bundled font bytes (no system font scanning) so Android Termux and
//! Ubuntu GitHub Actions produce identical line breaks and glyph metrics.

use crate::color::Rgba;
use cosmic_text::{
    fontdb, Attrs, Buffer, Family, FontSystem, Metrics, Shaping, SwashCache, SwashContent, Weight,
};
use tiny_skia::Pixmap;

const FONT_INTER_REGULAR: &[u8] = include_bytes!("../../../assets/fonts/Inter-Regular.otf");
const FONT_INTER_BOLD: &[u8] = include_bytes!("../../../assets/fonts/Inter-Bold.otf");
const FONT_ROBOTO_MONO_REGULAR: &[u8] =
    include_bytes!("../../../assets/fonts/RobotoMono-Regular.ttf");
const FONT_ROBOTO_MONO_BOLD: &[u8] = include_bytes!("../../../assets/fonts/RobotoMono-Bold.ttf");

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TextAlign {
    Left,
    Center,
}

#[derive(Debug, Clone, Copy)]
pub struct TextStyle {
    pub font_family: &'static str,
    pub size: f32,
    pub line_height: f32,
    pub bold: bool,
    pub color: Rgba,
    pub align: TextAlign,
}

impl TextStyle {
    pub fn sans(size: f32, bold: bool, color: Rgba) -> Self {
        Self {
            font_family: "Inter",
            size,
            line_height: size * 1.25,
            bold,
            color,
            align: TextAlign::Center,
        }
    }

    pub fn mono(size: f32, bold: bool, color: Rgba) -> Self {
        Self {
            font_family: "Roboto Mono",
            size,
            line_height: size * 1.48,
            bold,
            color,
            align: TextAlign::Left,
        }
    }

    pub fn with_align(mut self, align: TextAlign) -> Self {
        self.align = align;
        self
    }

    pub fn with_line_height(mut self, line_height: f32) -> Self {
        self.line_height = line_height;
        self
    }
}

pub struct TextEngine {
    pub font_system: FontSystem,
    pub swash_cache: SwashCache,
    pub missing_glyphs: usize,
}

impl Default for TextEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl TextEngine {
    /// Construct a deterministic `FontSystem` with zero OS font scanning.
    pub fn new() -> Self {
        let mut db = fontdb::Database::new();
        db.load_font_data(FONT_INTER_REGULAR.to_vec());
        db.load_font_data(FONT_INTER_BOLD.to_vec());
        db.load_font_data(FONT_ROBOTO_MONO_REGULAR.to_vec());
        db.load_font_data(FONT_ROBOTO_MONO_BOLD.to_vec());

        let font_system = FontSystem::new_with_locale_and_db("en-US".to_string(), db);
        Self {
            font_system,
            swash_cache: SwashCache::new(),
            missing_glyphs: 0,
        }
    }

    /// Shape and measure `(max_width, total_height)` for a text block without drawing.
    pub fn measure(&mut self, text: &str, style: TextStyle, max_width: Option<f32>) -> (f32, f32) {
        let metrics = Metrics::new(style.size, style.line_height);
        let mut buffer = Buffer::new(&mut self.font_system, metrics);
        buffer.set_size(max_width, None);
        let attrs = Attrs::new()
            .family(Family::Name(style.font_family))
            .weight(if style.bold {
                Weight::BOLD
            } else {
                Weight::NORMAL
            });
        buffer.set_text(text, &attrs, Shaping::Advanced, None);
        buffer.shape_until_scroll(&mut self.font_system, false);

        let mut w = 0.0_f32;
        let mut h = 0.0_f32;
        for run in buffer.layout_runs() {
            w = w.max(run.line_w);
            h = h.max(run.line_top + run.line_height);
        }
        (w, h)
    }

    /// Draw single-color text at `(x, y)` onto any `tiny_skia::Pixmap`.
    /// When `style.align == TextAlign::Center`, `x` is the horizontal center.
    pub fn draw_text(
        &mut self,
        pixmap: &mut Pixmap,
        text: &str,
        x: f32,
        y: f32,
        style: TextStyle,
        max_width: Option<f32>,
    ) -> (f32, f32) {
        let metrics = Metrics::new(style.size, style.line_height);
        let mut buffer = Buffer::new(&mut self.font_system, metrics);
        buffer.set_size(max_width, None);
        let attrs = Attrs::new()
            .family(Family::Name(style.font_family))
            .weight(if style.bold {
                Weight::BOLD
            } else {
                Weight::NORMAL
            })
            .color(style.color.to_cosmic());
        buffer.set_text(text, &attrs, Shaping::Advanced, None);
        buffer.shape_until_scroll(&mut self.font_system, false);

        self.blit_buffer(pixmap, &buffer, x, y, style.color, style.align)
    }

    /// Draw rich multi-colored spans (e.g., syntax-highlighted code lines) using `cosmic-text`.
    pub fn draw_rich_text(
        &mut self,
        pixmap: &mut Pixmap,
        spans: &[(&str, Rgba)],
        x: f32,
        y: f32,
        style: TextStyle,
        max_width: Option<f32>,
    ) -> (f32, f32) {
        let metrics = Metrics::new(style.size, style.line_height);
        let mut buffer = Buffer::new(&mut self.font_system, metrics);
        buffer.set_size(max_width, None);
        let base_attrs = Attrs::new()
            .family(Family::Name(style.font_family))
            .weight(if style.bold {
                Weight::BOLD
            } else {
                Weight::NORMAL
            });
        let rich = spans
            .iter()
            .map(|(txt, col)| (*txt, base_attrs.clone().color(col.to_cosmic())));
        buffer.set_rich_text(rich, &base_attrs, Shaping::Advanced, None);
        buffer.shape_until_scroll(&mut self.font_system, false);

        self.blit_buffer(pixmap, &buffer, x, y, style.color, style.align)
    }

    fn blit_buffer(
        &mut self,
        pixmap: &mut Pixmap,
        buffer: &Buffer,
        x: f32,
        y: f32,
        default_color: Rgba,
        align: TextAlign,
    ) -> (f32, f32) {
        let pm_w = pixmap.width() as i32;
        let pm_h = pixmap.height() as i32;
        let data = pixmap.data_mut();

        let mut max_w = 0.0_f32;
        let mut max_h = 0.0_f32;

        for run in buffer.layout_runs() {
            max_w = max_w.max(run.line_w);
            max_h = max_h.max(run.line_top + run.line_height);

            let line_x_offset = match align {
                TextAlign::Left => x,
                TextAlign::Center => x - run.line_w * 0.5,
            };

            for glyph in run.glyphs.iter() {
                if glyph.glyph_id == 0 {
                    self.missing_glyphs += 1;
                }
                let physical = glyph.physical((line_x_offset, y + run.line_y), 1.0);
                let col = match glyph.color_opt {
                    Some(c) => Rgba::new(c.r(), c.g(), c.b(), c.a()),
                    None => default_color,
                };

                let Some(image) = self
                    .swash_cache
                    .get_image(&mut self.font_system, physical.cache_key)
                else {
                    continue;
                };

                let gw = image.placement.width as i32;
                let gh = image.placement.height as i32;
                let base_x = physical.x + image.placement.left;
                let base_y = physical.y - image.placement.top;

                match image.content {
                    SwashContent::Mask => {
                        for row in 0..gh {
                            let py = base_y + row;
                            if py < 0 || py >= pm_h {
                                continue;
                            }
                            for col_idx in 0..gw {
                                let px = base_x + col_idx;
                                if px < 0 || px >= pm_w {
                                    continue;
                                }
                                let cov = image.data[(row * gw + col_idx) as usize];
                                if cov == 0 {
                                    continue;
                                }
                                let idx = ((py * pm_w + px) * 4) as usize;
                                blend_premul_mask(&mut data[idx..idx + 4], col, cov);
                            }
                        }
                    }
                    SwashContent::Color => {
                        for row in 0..gh {
                            let py = base_y + row;
                            if py < 0 || py >= pm_h {
                                continue;
                            }
                            for col_idx in 0..gw {
                                let px = base_x + col_idx;
                                if px < 0 || px >= pm_w {
                                    continue;
                                }
                                let s = ((row * gw + col_idx) * 4) as usize;
                                let src = Rgba::new(
                                    image.data[s],
                                    image.data[s + 1],
                                    image.data[s + 2],
                                    image.data[s + 3],
                                );
                                if src.a == 0 {
                                    continue;
                                }
                                let idx = ((py * pm_w + px) * 4) as usize;
                                blend_premul_mask(&mut data[idx..idx + 4], src, 255);
                            }
                        }
                    }
                    SwashContent::SubpixelMask => {}
                }
            }
        }

        (max_w, max_h)
    }
}

/// Exact integer premultiplied RGBA SourceOver composite (zero dark halos on `#16161A`).
#[inline]
fn blend_premul_mask(dst: &mut [u8], src: Rgba, coverage: u8) {
    let a_src = ((src.a as u32 * coverage as u32) + 127) / 255;
    if a_src == 0 {
        return;
    }
    let inv = 255 - a_src;
    dst[0] = ((src.r as u32 * a_src + dst[0] as u32 * inv + 127) / 255) as u8;
    dst[1] = ((src.g as u32 * a_src + dst[1] as u32 * inv + 127) / 255) as u8;
    dst[2] = ((src.b as u32 * a_src + dst[2] as u32 * inv + 127) / 255) as u8;
    dst[3] = (a_src + (dst[3] as u32 * inv + 127) / 255) as u8;
}
