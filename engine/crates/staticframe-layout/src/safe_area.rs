//! Safe-area margins for `16:9` widescreen and `9:16` YouTube Shorts,
//! plus a preview-only translucent safe-zone overlay drawer.

use staticframe_core::{draw_fill_rect, draw_stroke_rounded_rect, Rgba};
use tiny_skia::Pixmap;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SafeArea {
    pub canvas_w: f32,
    pub canvas_h: f32,
    pub top: f32,
    pub right: f32,
    pub bottom: f32,
    pub left: f32,
}

impl SafeArea {
    /// Clean widescreen `1920x1080` safe zone (80px horizontal, 64px vertical margins).
    pub fn wide_16x9(width: u32, height: u32) -> Self {
        let sx = width as f32 / 1920.0;
        let sy = height as f32 / 1080.0;
        Self {
            canvas_w: width as f32,
            canvas_h: height as f32,
            top: 64.0 * sy,
            right: 80.0 * sx,
            bottom: 84.0 * sy,
            left: 80.0 * sx,
        }
    }

    /// Strict YouTube Shorts `1080x1920` safe zone:
    /// - Top `288px` (strict Google vertical safe margin; notch/search safe)
    /// - Bottom `672px` (`y >= 1248` reserved for handle, title, Related Video pill)
    /// - Left `48px`, Right `192px` (`x >= 888` reserved for Like/Comment/Share rail)
    /// → Usable content box: `840 × 960 px`
    pub fn shorts_9x16(width: u32, height: u32) -> Self {
        let sx = width as f32 / 1080.0;
        let sy = height as f32 / 1920.0;
        Self {
            canvas_w: width as f32,
            canvas_h: height as f32,
            top: 288.0 * sy,
            right: 192.0 * sx,
            bottom: 672.0 * sy,
            left: 48.0 * sx,
        }
    }

    /// Automatically select `wide_16x9` or `shorts_9x16` from canvas aspect ratio.
    pub fn for_dimensions(width: u32, height: u32) -> Self {
        if width >= height {
            Self::wide_16x9(width, height)
        } else {
            Self::shorts_9x16(width, height)
        }
    }

    #[inline]
    pub fn x(&self) -> f32 {
        self.left
    }

    #[inline]
    pub fn y(&self) -> f32 {
        self.top
    }

    #[inline]
    pub fn width(&self) -> f32 {
        (self.canvas_w - self.left - self.right).max(0.0)
    }

    #[inline]
    pub fn height(&self) -> f32 {
        (self.canvas_h - self.top - self.bottom).max(0.0)
    }

    #[inline]
    pub fn center_x(&self) -> f32 {
        self.x() + self.width() * 0.5
    }

    #[inline]
    pub fn center_y(&self) -> f32 {
        self.y() + self.height() * 0.5
    }

    #[inline]
    pub fn is_wide(&self) -> bool {
        self.canvas_w >= self.canvas_h
    }

    /// Draw a translucent preview-only overlay highlighting masked UI areas.
    /// Never called in `youtube` or `master` final encodes.
    pub fn draw_overlay(&self, pm: &mut Pixmap) {
        let mask = Rgba::new(244, 63, 94, 42);
        let border = Rgba::new(244, 63, 94, 180);

        // Top / bottom masked bands
        draw_fill_rect(pm, 0.0, 0.0, self.canvas_w, self.top, mask);
        draw_fill_rect(
            pm,
            0.0,
            self.canvas_h - self.bottom,
            self.canvas_w,
            self.bottom,
            mask,
        );
        // Left / right masked bands inside middle strip
        draw_fill_rect(pm, 0.0, self.top, self.left, self.height(), mask);
        draw_fill_rect(
            pm,
            self.canvas_w - self.right,
            self.top,
            self.right,
            self.height(),
            mask,
        );
        draw_stroke_rounded_rect(pm, self.x(), self.y(), self.width(), self.height(), 0.0, 2.0, border);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shorts_safe_box_is_840x960() {
        let sa = SafeArea::shorts_9x16(1080, 1920);
        assert_eq!(sa.width(), 840.0);
        assert_eq!(sa.height(), 960.0);
        assert_eq!(sa.x(), 48.0);
        assert_eq!(sa.y(), 288.0);
    }
}
