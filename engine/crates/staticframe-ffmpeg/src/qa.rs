//! Automated `ffprobe` color-tag validation and `signalstats` dark-canvas (`#16161A`)
//! macroblock-lifting check.

use crate::profile::EncodeProfile;
use anyhow::{anyhow, Result};
use serde::Deserialize;
use std::path::Path;
use std::process::Command;

#[derive(Debug, Deserialize)]
struct FfprobeOut {
    streams: Vec<FfprobeStream>,
}

#[derive(Debug, Deserialize)]
pub struct FfprobeStream {
    pub codec_name: Option<String>,
    pub profile: Option<String>,
    pub pix_fmt: Option<String>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub r_frame_rate: Option<String>,
    pub color_range: Option<String>,
    pub color_space: Option<String>,
    pub color_transfer: Option<String>,
    pub color_primaries: Option<String>,
    pub chroma_location: Option<String>,
}

#[derive(Debug)]
pub struct QaReport {
    pub stream: FfprobeStream,
    pub y_min: f64,
    pub y_max: f64,
    pub y_avg: f64,
    pub u_avg: f64,
    pub v_avg: f64,
    pub passed: bool,
    pub issues: Vec<String>,
}

pub fn verify_video(path: &Path, profile: EncodeProfile) -> Result<QaReport> {
    let probe_out = Command::new("ffprobe")
        .args([
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=codec_name,profile,pix_fmt,width,height,r_frame_rate,color_range,color_space,color_transfer,color_primaries,chroma_location",
            "-of",
            "json",
        ])
        .arg(path)
        .output()
        .map_err(|e| anyhow!("failed to run ffprobe: {e}"))?;

    if !probe_out.status.success() {
        return Err(anyhow!(
            "ffprobe failed: {}",
            String::from_utf8_lossy(&probe_out.stderr)
        ));
    }

    let parsed: FfprobeOut = serde_json::from_slice(&probe_out.stdout)?;
    let stream = parsed
        .streams
        .into_iter()
        .next()
        .ok_or_else(|| anyhow!("no video stream found in {}", path.display()))?;

    let mut issues = Vec::new();
    let expected_pix = if profile.is_10bit() {
        "yuv420p10le"
    } else {
        "yuv420p"
    };
    if stream.pix_fmt.as_deref() != Some(expected_pix) {
        issues.push(format!(
            "pix_fmt mismatch: got {:?}, expected {expected_pix}",
            stream.pix_fmt
        ));
    }
    for (label, got) in [
        ("color_range", stream.color_range.as_deref()),
        ("color_space", stream.color_space.as_deref()),
        ("color_transfer", stream.color_transfer.as_deref()),
        ("color_primaries", stream.color_primaries.as_deref()),
    ] {
        let expected = if label == "color_range" { "tv" } else { "bt709" };
        if got != Some(expected) {
            issues.push(format!("{label} mismatch: got {got:?}, expected {expected}"));
        }
    }

    // Check dark-canvas uniformity in a clean 120x120 corner patch at (8, 8).
    let sig_out = Command::new("ffmpeg")
        .args(["-v", "error", "-i"])
        .arg(path)
        .args([
            "-vf",
            "crop=120:120:8:8,signalstats,metadata=print:file=-",
            "-f",
            "null",
            "-",
        ])
        .output()
        .map_err(|e| anyhow!("failed to run ffmpeg signalstats: {e}"))?;

    let sig_text = String::from_utf8_lossy(&sig_out.stdout);
    let mut y_min = f64::MAX;
    let mut y_max = f64::MIN;
    let mut y_sum = 0.0;
    let mut u_sum = 0.0;
    let mut v_sum = 0.0;
    let mut n_y = 0usize;
    let mut n_u = 0usize;
    let mut n_v = 0usize;

    for line in sig_text.lines() {
        if let Some(val) = line.split("lavfi.signalstats.YMIN=").nth(1) {
            if let Ok(v) = val.trim().parse::<f64>() {
                y_min = y_min.min(v);
            }
        } else if let Some(val) = line.split("lavfi.signalstats.YMAX=").nth(1) {
            if let Ok(v) = val.trim().parse::<f64>() {
                y_max = y_max.max(v);
            }
        } else if let Some(val) = line.split("lavfi.signalstats.YAVG=").nth(1) {
            if let Ok(v) = val.trim().parse::<f64>() {
                y_sum += v;
                n_y += 1;
            }
        } else if let Some(val) = line.split("lavfi.signalstats.UAVG=").nth(1) {
            if let Ok(v) = val.trim().parse::<f64>() {
                u_sum += v;
                n_u += 1;
            }
        } else if let Some(val) = line.split("lavfi.signalstats.VAVG=").nth(1) {
            if let Ok(v) = val.trim().parse::<f64>() {
                v_sum += v;
                n_v += 1;
            }
        }
    }

    let y_avg = if n_y > 0 { y_sum / n_y as f64 } else { 0.0 };
    let u_avg = if n_u > 0 { u_sum / n_u as f64 } else { 0.0 };
    let v_avg = if n_v > 0 { v_sum / n_v as f64 } else { 0.0 };

    if n_y == 0 {
        issues.push("signalstats returned no YAVG samples".into());
    } else if profile.is_10bit() {
        if !(139.0..=143.0).contains(&y_avg) {
            issues.push(format!("10-bit #16161A YAVG out of range: {y_avg:.2} (expected ~141)"));
        }
        if (y_max - y_min) > 4.0 {
            issues.push(format!("10-bit #16161A luma spread too wide: {:.1}", y_max - y_min));
        }
    } else {
        if !(34.0..=36.0).contains(&y_avg) {
            issues.push(format!("8-bit #16161A YAVG out of range: {y_avg:.2} (expected ~35)"));
        }
        if (y_max - y_min) > 1.5 {
            issues.push(format!(
                "8-bit #16161A macroblock lifting detected: YMIN={y_min:.1}, YMAX={y_max:.1}"
            ));
        }
    }

    let passed = issues.is_empty();
    Ok(QaReport {
        stream,
        y_min: if y_min == f64::MAX { 0.0 } else { y_min },
        y_max: if y_max == f64::MIN { 0.0 } else { y_max },
        y_avg,
        u_avg,
        v_avg,
        passed,
        issues,
    })
}
