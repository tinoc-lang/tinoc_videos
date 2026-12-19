//! Deterministic frame clock and `RenderData` JSON schema matching
//! `tinoc_videos/src/shared/types.ts` (zero changes required to `scripts/tts.py`).

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

/// Exact frame-indexed clock (`t = index / fps`). Never uses wall-clock time.
#[derive(Debug, Clone, Copy)]
pub struct FrameClock {
    pub width: u32,
    pub height: u32,
    pub fps: u32,
    pub total_frames: u64,
}

impl FrameClock {
    pub fn new(width: u32, height: u32, fps: u32, duration_sec: f64) -> Self {
        let total_frames = (duration_sec.max(0.0) * fps as f64).round().max(1.0) as u64;
        Self {
            width,
            height,
            fps,
            total_frames,
        }
    }

    #[inline]
    pub fn time_at(&self, frame_idx: u64) -> f64 {
        frame_idx as f64 / self.fps as f64
    }

    #[inline]
    pub fn frame_bytes(&self) -> usize {
        (self.width as usize) * (self.height as usize) * 4
    }

    #[inline]
    pub fn duration_sec(&self) -> f64 {
        self.total_frames as f64 / self.fps as f64
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TimedWord {
    pub word: String,
    pub start: f64,
    pub end: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CaptionChunk {
    pub text: String,
    pub start: f64,
    pub end: f64,
    #[serde(default)]
    pub words: Vec<TimedWord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpisodeBeat {
    pub id: String,
    #[serde(default)]
    pub badge: String,
    #[serde(default)]
    pub headline: String,
    #[serde(default)]
    pub filename: String,
    #[serde(default)]
    pub code: String,
    #[serde(default)]
    pub highlight_lines: Option<Vec<u32>>,
    #[serde(default)]
    pub terminal: Option<String>,
    #[serde(default)]
    pub terminal_tone: Option<String>,
    #[serde(default)]
    pub diagram: Option<String>,
    #[serde(default)]
    pub narration: String,
    #[serde(default, alias = "pause_after")]
    pub pause_after: Option<f64>,
    pub start: f64,
    pub duration: f64,
    #[serde(default, alias = "speech_duration")]
    pub speech_duration: f64,
    #[serde(default)]
    pub words: Vec<TimedWord>,
}

impl EpisodeBeat {
    /// Locate the timestamp (in seconds) when a word matching `needle` (case-insensitive
    /// substring) is spoken in this beat, falling back cleanly to `start + duration * frac`.
    pub fn word_time(&self, needle: &str, fallback_frac: f64, after_sec: f64) -> f64 {
        let low = needle.to_ascii_lowercase();
        for w in &self.words {
            if w.start >= after_sec && w.word.to_ascii_lowercase().contains(&low) {
                return w.start;
            }
        }
        self.start + self.duration * fallback_frac.clamp(0.0, 1.0)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpisodeMeta {
    pub slug: String,
    #[serde(default)]
    pub episode_badge: String,
    #[serde(default)]
    pub title: String,
    #[serde(default = "default_format")]
    pub format: String,
    #[serde(default)]
    pub engine: Option<String>,
    #[serde(default)]
    pub scene: Option<String>,
    #[serde(default)]
    pub voice: String,
    #[serde(default)]
    pub fps: Option<u32>,
    #[serde(default)]
    pub youtube_title: String,
    #[serde(default)]
    pub youtube_description: String,
    #[serde(default)]
    pub tags: Vec<String>,
}

fn default_format() -> String {
    "short".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenderData {
    pub slug: String,
    pub meta: EpisodeMeta,
    #[serde(default)]
    pub audio_src: String,
    pub total_duration: f64,
    #[serde(default)]
    pub beats: Vec<EpisodeBeat>,
    #[serde(default)]
    pub captions: Vec<CaptionChunk>,
}

impl RenderData {
    pub fn load(path: impl AsRef<Path>) -> anyhow::Result<Self> {
        let raw = fs::read_to_string(path.as_ref())?;
        let data: Self = serde_json::from_str(&raw)?;
        Ok(data)
    }

    pub fn dimensions(&self) -> (u32, u32) {
        if self.meta.format == "wide" {
            (1920, 1080)
        } else {
            (1080, 1920)
        }
    }

    pub fn fps(&self) -> u32 {
        self.meta.fps.unwrap_or(60)
    }
}
