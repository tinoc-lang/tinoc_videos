//! Minimal color types and the canonical StaticCast (`rats159`-style) palette.

/// Straight (non-premultiplied) 8-bit RGBA color.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Rgba {
    pub r: u8,
    pub g: u8,
    pub b: u8,
    pub a: u8,
}

impl Rgba {
    pub const TRANSPARENT: Self = Self { r: 0, g: 0, b: 0, a: 0 };

    pub const fn new(r: u8, g: u8, b: u8, a: u8) -> Self {
        Self { r, g, b, a }
    }

    pub const fn rgb(r: u8, g: u8, b: u8) -> Self {
        Self { r, g, b, a: 255 }
    }

    /// Construct from a 24-bit `0xRRGGBB` literal with full opacity.
    pub const fn from_hex(hex: u32) -> Self {
        Self {
            r: ((hex >> 16) & 0xFF) as u8,
            g: ((hex >> 8) & 0xFF) as u8,
            b: (hex & 0xFF) as u8,
            a: 255,
        }
    }

    /// Return a copy with scaled opacity (`opacity` clamped to `0.0..=1.0`).
    #[inline]
    pub fn with_opacity(self, opacity: f32) -> Self {
        let o = opacity.clamp(0.0, 1.0);
        Self {
            a: (self.a as f32 * o).round().clamp(0.0, 255.0) as u8,
            ..self
        }
    }

    /// Linearly interpolate two colors in sRGB space.
    #[inline]
    pub fn lerp(self, other: Self, t: f32) -> Self {
        let k = t.clamp(0.0, 1.0);
        let mix = |a: u8, b: u8| -> u8 {
            (a as f32 + (b as f32 - a as f32) * k).round().clamp(0.0, 255.0) as u8
        };
        Self {
            r: mix(self.r, other.r),
            g: mix(self.g, other.g),
            b: mix(self.b, other.b),
            a: mix(self.a, other.a),
        }
    }

    #[inline]
    pub fn to_tiny_skia(self) -> tiny_skia::Color {
        tiny_skia::Color::from_rgba8(self.r, self.g, self.b, self.a)
    }

    #[inline]
    pub fn to_cosmic(self) -> cosmic_text::Color {
        cosmic_text::Color::rgba(self.r, self.g, self.b, self.a)
    }
}

/// Canonical minimal developer-video palette (flat charcoal, matte cards, zero neon).
pub mod palette {
    use super::Rgba;

    pub const BG: Rgba = Rgba::from_hex(0x16161A);
    pub const CODE_BG: Rgba = Rgba::from_hex(0x2E2E30);
    pub const CODE_STROKE: Rgba = Rgba::from_hex(0x3A3A3E);
    pub const TEXT: Rgba = Rgba::from_hex(0xF2F2F5);
    pub const SUBTEXT: Rgba = Rgba::from_hex(0xD6D6DC);
    pub const MUTED: Rgba = Rgba::from_hex(0x9699A2);
    pub const BLUE: Rgba = Rgba::from_hex(0x5B8DEF);
    pub const AMBER: Rgba = Rgba::from_hex(0xF59E0B);
    pub const ROSE: Rgba = Rgba::from_hex(0xF43F5E);
    pub const EMERALD: Rgba = Rgba::from_hex(0x10B981);

    // Subtle matte C/C++ syntax accents tuned for `#2E2E30` readability.
    pub const SYN_KEYWORD: Rgba = Rgba::from_hex(0xE07A7A);
    pub const SYN_TYPE: Rgba = Rgba::from_hex(0x82B4E8);
    pub const SYN_STRING: Rgba = Rgba::from_hex(0x98C379);
    pub const SYN_COMMENT: Rgba = Rgba::from_hex(0x7F8490);
    pub const SYN_IDENT: Rgba = Rgba::from_hex(0xEAEAEF);
    pub const SYN_NUMBER: Rgba = Rgba::from_hex(0xD19A66);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hex_bg_matches_target_rgb() {
        assert_eq!(palette::BG, Rgba::rgb(22, 22, 26));
    }

    #[test]
    fn opacity_clamps_safely() {
        assert_eq!(palette::TEXT.with_opacity(0.0).a, 0);
        assert_eq!(palette::TEXT.with_opacity(2.0).a, 255);
    }
}
