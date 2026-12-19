//! Pure, O(1)-seekable easing curves, interpolation, `lagged()` combinator,
//! and an analytical closed-form damped harmonic spring solver.

use std::f32::consts::PI;

#[inline]
pub fn clamp01(t: f32) -> f32 {
    t.clamp(0.0, 1.0)
}

#[inline]
pub fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

#[inline]
pub fn linear(t: f32) -> f32 {
    clamp01(t)
}

#[inline]
pub fn ease_in_cubic(t: f32) -> f32 {
    let x = clamp01(t);
    x * x * x
}

#[inline]
pub fn ease_out_cubic(t: f32) -> f32 {
    let x = 1.0 - clamp01(t);
    1.0 - x * x * x
}

#[inline]
pub fn ease_in_out_cubic(t: f32) -> f32 {
    let x = clamp01(t);
    if x < 0.5 {
        4.0 * x * x * x
    } else {
        1.0 - (-2.0 * x + 2.0).powi(3) / 2.0
    }
}

#[inline]
pub fn ease_in_out_sine(t: f32) -> f32 {
    let x = clamp01(t);
    -(f32::cos(PI * x) - 1.0) / 2.0
}

#[inline]
pub fn ease_out_expo(t: f32) -> f32 {
    let x = clamp01(t);
    if x >= 1.0 {
        1.0
    } else {
        1.0 - 2.0_f32.powf(-10.0 * x)
    }
}

#[inline]
pub fn ease_out_back(t: f32) -> f32 {
    const C1: f32 = 1.70158;
    const C3: f32 = C1 + 1.0;
    let x = clamp01(t) - 1.0;
    1.0 + C3 * x.powi(3) + C1 * x.powi(2)
}

/// Map `t` from `[in_start, in_end]` onto `[out_start, out_end]` with clamping and easing.
#[inline]
pub fn interpolate(
    t: f32,
    in_start: f32,
    in_end: f32,
    out_start: f32,
    out_end: f32,
    easing: fn(f32) -> f32,
) -> f32 {
    let span = in_end - in_start;
    if span.abs() <= f32::EPSILON {
        return if t >= in_end { out_end } else { out_start };
    }
    let u = clamp01((t - in_start) / span);
    lerp(out_start, out_end, easing(u))
}

/// Manim-style `LaggedStart` timing combinator: staggers `count` items across normalized
/// progress `t` in `0..=1`, rescaling each item's duration so all finish at `t = 1.0`.
#[inline]
pub fn lagged(t: f32, index: usize, count: usize, lag_ratio: f32) -> f32 {
    if count <= 1 {
        return clamp01(t);
    }
    let r = lag_ratio.clamp(0.0, 1.0);
    let total_units = 1.0 + r * (count - 1) as f32;
    let item_start = (r * index as f32) / total_units;
    let item_dur = 1.0 / total_units;
    clamp01((t - item_start) / item_dur)
}

/// Parameters for an analytical closed-form damped harmonic spring.
#[derive(Debug, Clone, Copy)]
pub struct SpringConfig {
    pub stiffness: f32,
    pub damping: f32,
    pub mass: f32,
}

impl SpringConfig {
    pub const SMOOTH: Self = Self {
        stiffness: 180.0,
        damping: 26.0,
        mass: 1.0,
    };

    pub const SNAPPY: Self = Self {
        stiffness: 320.0,
        damping: 28.0,
        mass: 1.0,
    };

    pub const GENTLE: Self = Self {
        stiffness: 120.0,
        damping: 22.0,
        mass: 1.0,
    };
}

/// Analytical closed-form spring progress from `0.0` → `1.0` at elapsed time `t_sec`.
/// Unlike generator-based springs (Motion Canvas), this is **O(1) seekable** at any frame.
pub fn spring_progress(t_sec: f32, cfg: SpringConfig) -> f32 {
    if t_sec <= 0.0 {
        return 0.0;
    }
    let m = cfg.mass.max(1e-4);
    let k = cfg.stiffness.max(1e-4);
    let c = cfg.damping.max(0.0);

    let omega0 = (k / m).sqrt();
    let zeta = c / (2.0 * (k * m).sqrt());

    let x0 = -1.0_f32; // start displacement relative to target 0 -> shift by +1
    let disp = if zeta < 1.0 - 1e-4 {
        // Underdamped
        let omega_d = omega0 * (1.0 - zeta * zeta).sqrt();
        let envelope = (-zeta * omega0 * t_sec).exp();
        let a = x0;
        let b = (zeta * omega0 * x0) / omega_d;
        envelope * (a * (omega_d * t_sec).cos() + b * (omega_d * t_sec).sin())
    } else if zeta <= 1.0 + 1e-4 {
        // Critically damped
        let envelope = (-omega0 * t_sec).exp();
        envelope * (x0 + omega0 * x0 * t_sec)
    } else {
        // Overdamped
        let s = (zeta * zeta - 1.0).sqrt();
        let r1 = -omega0 * (zeta - s);
        let r2 = -omega0 * (zeta + s);
        let c2 = (r1 * x0) / (r1 - r2);
        let c1 = x0 - c2;
        c1 * (r1 * t_sec).exp() + c2 * (r2 * t_sec).exp()
    };

    1.0 + disp
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn spring_converges_cleanly() {
        assert!((spring_progress(0.0, SpringConfig::SMOOTH) - 0.0).abs() < 1e-5);
        assert!((spring_progress(2.0, SpringConfig::SMOOTH) - 1.0).abs() < 1e-3);
        assert!((spring_progress(2.0, SpringConfig::SNAPPY) - 1.0).abs() < 1e-3);
    }

    #[test]
    fn lagged_finishes_together() {
        assert_eq!(lagged(0.0, 0, 3, 0.25), 0.0);
        assert!((lagged(1.0, 0, 3, 0.25) - 1.0).abs() < 1e-5);
        assert!((lagged(1.0, 2, 3, 0.25) - 1.0).abs() < 1e-5);
        assert!(lagged(0.3, 2, 3, 0.25) < lagged(0.3, 0, 3, 0.25));
    }
}
