//! Pluggable `Canvas` trait and pure-Rust `TinySkiaBackend` with a reusable
//! scratch `Pixmap` for zero-alloc group/card opacity compositing.

use crate::color::Rgba;
use anyhow::Result;
use std::fs::File;
use std::io::BufWriter;
use std::path::Path;
use tiny_skia::{
    BlendMode, Color, FillRule, FilterQuality, Paint, Path as SkiaPath, PathBuilder, Pixmap,
    PixmapPaint, Rect, Stroke, Transform,
};

/// Minimal backend-agnostic drawing surface.
/// Future `skia-safe` or `wgpu` backends implement this trait without touching scenes.
pub trait Canvas {
    fn width(&self) -> u32;
    fn height(&self) -> u32;
    fn clear(&mut self, color: Rgba);
    fn fill_rect(&mut self, x: f32, y: f32, w: f32, h: f32, color: Rgba);
    fn fill_rounded_rect(&mut self, x: f32, y: f32, w: f32, h: f32, radius: f32, color: Rgba);
    fn stroke_rounded_rect(
        &mut self,
        x: f32,
        y: f32,
        w: f32,
        h: f32,
        radius: f32,
        stroke_width: f32,
        color: Rgba,
    );
    fn fill_circle(&mut self, cx: f32, cy: f32, radius: f32, color: Rgba);
    fn stroke_line(&mut self, x0: f32, y0: f32, x1: f32, y1: f32, width: f32, color: Rgba);
    fn rgba_bytes(&self) -> &[u8];
}

/// CPU 2D backend powered by `tiny-skia 0.12` (premultiplied RGBA8888).
pub struct TinySkiaBackend {
    pub main: Pixmap,
    pub scratch: Pixmap,
}

impl TinySkiaBackend {
    pub fn new(width: u32, height: u32) -> Result<Self> {
        let main = Pixmap::new(width, height)
            .ok_or_else(|| anyhow::anyhow!("failed to allocate main pixmap {width}x{height}"))?;
        let scratch = Pixmap::new(width, height)
            .ok_or_else(|| anyhow::anyhow!("failed to allocate scratch pixmap {width}x{height}"))?;
        Ok(Self { main, scratch })
    }

    /// Render a group of primitives (shapes + text) into the reusable scratch buffer
    /// at full opacity, then composite onto `main` once at `opacity` (prevents seams).
    pub fn with_opacity_layer<F>(&mut self, opacity: f32, draw: F)
    where
        F: FnOnce(&mut Pixmap),
    {
        let o = opacity.clamp(0.0, 1.0);
        if o <= 0.001 {
            return;
        }
        if o >= 0.999 {
            draw(&mut self.main);
            return;
        }
        self.scratch.fill(Color::TRANSPARENT);
        draw(&mut self.scratch);

        let paint = PixmapPaint {
            opacity: o,
            blend_mode: BlendMode::SourceOver,
            quality: FilterQuality::Nearest,
        };
        self.main.draw_pixmap(
            0,
            0,
            self.scratch.as_ref(),
            &paint,
            Transform::identity(),
            None,
        );
    }

    /// Write the current RGBA framebuffer straight to a fast PNG (bypasses FFmpeg).
    pub fn save_png(&self, path: impl AsRef<Path>) -> Result<()> {
        let file = File::create(path.as_ref())?;
        let writer = BufWriter::new(file);
        let mut encoder = png::Encoder::new(writer, self.main.width(), self.main.height());
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        encoder.set_compression(png::Compression::Fast);
        let mut png_writer = encoder.write_header()?;
        png_writer.write_image_data(self.main.data())?;
        Ok(())
    }
}

/// Build a closed rounded-rectangle path using the 4-cubic-arc kappa approximation.
pub fn rounded_rect_path(x: f32, y: f32, w: f32, h: f32, radius: f32) -> Option<SkiaPath> {
    if w <= 0.0 || h <= 0.0 {
        return None;
    }
    let r = radius.clamp(0.0, (w * 0.5).min(h * 0.5));
    if r <= 0.01 {
        let rect = Rect::from_xywh(x, y, w, h)?;
        return Some(PathBuilder::from_rect(rect));
    }
    let k = 0.552_284_8 * r;
    let x1 = x + w;
    let y1 = y + h;

    let mut pb = PathBuilder::new();
    pb.move_to(x + r, y);
    pb.line_to(x1 - r, y);
    pb.cubic_to(x1 - r + k, y, x1, y + r - k, x1, y + r);
    pb.line_to(x1, y1 - r);
    pb.cubic_to(x1, y1 - r + k, x1 - r + k, y1, x1 - r, y1);
    pb.line_to(x + r, y1);
    pb.cubic_to(x + r - k, y1, x, y1 - r + k, x, y1 - r);
    pb.line_to(x, y + r);
    pb.cubic_to(x, y + r - k, x + r - k, y, x + r, y);
    pb.close();
    pb.finish()
}

/// Helper functions operating on any `&mut Pixmap` (usable inside `with_opacity_layer`).
pub fn draw_fill_rect(pm: &mut Pixmap, x: f32, y: f32, w: f32, h: f32, color: Rgba) {
    if let Some(rect) = Rect::from_xywh(x, y, w, h) {
        let mut paint = Paint::default();
        paint.set_color(color.to_tiny_skia());
        paint.anti_alias = true;
        pm.fill_rect(rect, &paint, Transform::identity(), None);
    }
}

pub fn draw_rounded_rect(
    pm: &mut Pixmap,
    x: f32,
    y: f32,
    w: f32,
    h: f32,
    radius: f32,
    color: Rgba,
) {
    if let Some(path) = rounded_rect_path(x, y, w, h, radius) {
        let mut paint = Paint::default();
        paint.set_color(color.to_tiny_skia());
        paint.anti_alias = true;
        pm.fill_path(&path, &paint, FillRule::Winding, Transform::identity(), None);
    }
}

pub fn draw_stroke_rounded_rect(
    pm: &mut Pixmap,
    x: f32,
    y: f32,
    w: f32,
    h: f32,
    radius: f32,
    stroke_width: f32,
    color: Rgba,
) {
    if let Some(path) = rounded_rect_path(x, y, w, h, radius) {
        let mut paint = Paint::default();
        paint.set_color(color.to_tiny_skia());
        paint.anti_alias = true;
        let stroke = Stroke {
            width: stroke_width,
            ..Stroke::default()
        };
        pm.stroke_path(&path, &paint, &stroke, Transform::identity(), None);
    }
}

pub fn draw_circle(pm: &mut Pixmap, cx: f32, cy: f32, radius: f32, color: Rgba) {
    if radius <= 0.0 {
        return;
    }
    if let Some(path) = PathBuilder::from_circle(cx, cy, radius) {
        let mut paint = Paint::default();
        paint.set_color(color.to_tiny_skia());
        paint.anti_alias = true;
        pm.fill_path(&path, &paint, FillRule::Winding, Transform::identity(), None);
    }
}

pub fn draw_line(pm: &mut Pixmap, x0: f32, y0: f32, x1: f32, y1: f32, width: f32, color: Rgba) {
    let mut pb = PathBuilder::new();
    pb.move_to(x0, y0);
    pb.line_to(x1, y1);
    if let Some(path) = pb.finish() {
        let mut paint = Paint::default();
        paint.set_color(color.to_tiny_skia());
        paint.anti_alias = true;
        let stroke = Stroke {
            width,
            ..Stroke::default()
        };
        pm.stroke_path(&path, &paint, &stroke, Transform::identity(), None);
    }
}

impl Canvas for TinySkiaBackend {
    fn width(&self) -> u32 {
        self.main.width()
    }

    fn height(&self) -> u32 {
        self.main.height()
    }

    fn clear(&mut self, color: Rgba) {
        self.main.fill(color.to_tiny_skia());
    }

    fn fill_rect(&mut self, x: f32, y: f32, w: f32, h: f32, color: Rgba) {
        draw_fill_rect(&mut self.main, x, y, w, h, color);
    }

    fn fill_rounded_rect(&mut self, x: f32, y: f32, w: f32, h: f32, radius: f32, color: Rgba) {
        draw_rounded_rect(&mut self.main, x, y, w, h, radius, color);
    }

    fn stroke_rounded_rect(
        &mut self,
        x: f32,
        y: f32,
        w: f32,
        h: f32,
        radius: f32,
        stroke_width: f32,
        color: Rgba,
    ) {
        draw_stroke_rounded_rect(&mut self.main, x, y, w, h, radius, stroke_width, color);
    }

    fn fill_circle(&mut self, cx: f32, cy: f32, radius: f32, color: Rgba) {
        draw_circle(&mut self.main, cx, cy, radius, color);
    }

    fn stroke_line(&mut self, x0: f32, y0: f32, x1: f32, y1: f32, width: f32, color: Rgba) {
        draw_line(&mut self.main, x0, y0, x1, y1, width, color);
    }

    fn rgba_bytes(&self) -> &[u8] {
        self.main.data()
    }
}
