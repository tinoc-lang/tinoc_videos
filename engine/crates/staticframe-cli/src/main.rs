mod demo;

use anyhow::{anyhow, Result};
use clap::{Parser, Subcommand};
use demo::DemoScene;
use staticframe_core::{Canvas, FrameClock, RenderData, TextEngine, TinySkiaBackend};
use staticframe_ffmpeg::{verify_video, EncodeProfile, FfmpegPipe};
use std::io::ErrorKind;
use std::path::PathBuf;
use std::time::Instant;

#[derive(Parser)]
#[command(
    name = "staticframe",
    version,
    about = "Zero-Chromium Rust native programmatic video engine"
)]
struct Cli {
    #[command(subcommand)]
    cmd: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Render the Phase 1 minimal demo video straight through FFmpeg raw RGBA pipe
    Render {
        #[arg(long, default_value = "demo.mp4")]
        out: PathBuf,
        #[arg(long, default_value = "youtube")]
        profile: String,
        #[arg(long, default_value_t = 1920)]
        width: u32,
        #[arg(long, default_value_t = 1080)]
        height: u32,
        #[arg(long, default_value_t = 60)]
        fps: u32,
        #[arg(long, default_value_t = 10.0)]
        duration: f64,
        #[arg(long)]
        audio: Option<PathBuf>,
        #[arg(long)]
        qa: bool,
    },
    /// Render a single frame directly to PNG (bypasses FFmpeg for instant checks)
    Frame {
        #[arg(long, default_value_t = 4.0)]
        at: f32,
        #[arg(long, default_value = "frame.png")]
        out: PathBuf,
        #[arg(long, default_value_t = 1920)]
        width: u32,
        #[arg(long, default_value_t = 1080)]
        height: u32,
        #[arg(long, default_value_t = 10.0)]
        duration: f32,
    },
    /// Run automated ffprobe BT.709 tag check + #16161A signalstats uniformity check
    Qa {
        #[arg(long)]
        input: PathBuf,
        #[arg(long, default_value = "youtube")]
        profile: String,
    },
    /// Parse and inspect an existing tinoc_videos `render_data.json` file
    Info {
        #[arg(long)]
        data: PathBuf,
    },
}

fn main() -> Result<()> {
    let cli = Cli::parse();
    match cli.cmd {
        Commands::Render {
            out,
            profile,
            width,
            height,
            fps,
            duration,
            audio,
            qa,
        } => {
            let profile = EncodeProfile::parse(&profile)?;
            let clock = FrameClock::new(width, height, fps, duration);
            let mut backend = TinySkiaBackend::new(width, height)?;
            let mut text = TextEngine::new();

            if let Some(parent) = out.parent() {
                if !parent.as_os_str().is_empty() {
                    std::fs::create_dir_all(parent)?;
                }
            }

            let args = profile.build_ffmpeg_args(
                width,
                height,
                fps,
                audio.as_deref(),
                &out,
            );
            let mut pipe = FfmpegPipe::spawn(&args, clock.frame_bytes())?;

            let start = Instant::now();
            let mut rendered = 0u64;
            let mut reused = 0u64;
            let mut prev_t: Option<f32> = None;
            let dur_f32 = clock.duration_sec() as f32;

            for i in 0..clock.total_frames {
                let t = clock.time_at(i) as f32;
                if DemoScene::is_dirty(t, prev_t) {
                    DemoScene::render(&mut backend, &mut text, t, dur_f32);
                    rendered += 1;
                } else {
                    reused += 1;
                }
                prev_t = Some(t);

                if let Err(e) = pipe.write_frame(backend.rgba_bytes()) {
                    if e.kind() == ErrorKind::BrokenPipe {
                        break;
                    }
                    return Err(e.into());
                }
            }

            pipe.finish()?;
            let elapsed = start.elapsed().as_secs_f64();
            let eff_fps = clock.total_frames as f64 / elapsed.max(1e-6);

            println!(
                "[staticframe] DONE {} ({}x{}@{}fps, {:.2}s, profile={})",
                out.display(),
                width,
                height,
                fps,
                clock.duration_sec(),
                profile.name()
            );
            println!(
                "[staticframe] frames={} (rasterized={}, reused={}) elapsed={:.2}s ({:.1} fps) missing_glyphs={}",
                clock.total_frames, rendered, reused, elapsed, eff_fps, text.missing_glyphs
            );

            if text.missing_glyphs > 0 {
                return Err(anyhow!(
                    "detected {} missing (.notdef) glyphs in rendered scene",
                    text.missing_glyphs
                ));
            }

            if qa {
                run_qa_report(&out, profile)?;
            }
        }
        Commands::Frame {
            at,
            out,
            width,
            height,
            duration,
        } => {
            let start = Instant::now();
            let mut backend = TinySkiaBackend::new(width, height)?;
            let mut text = TextEngine::new();
            DemoScene::render(&mut backend, &mut text, at, duration);
            backend.save_png(&out)?;
            println!(
                "[staticframe] frame @ {:.3}s -> {} ({:.1} ms, missing_glyphs={})",
                at,
                out.display(),
                start.elapsed().as_secs_f64() * 1000.0,
                text.missing_glyphs
            );
        }
        Commands::Qa { input, profile } => {
            let profile = EncodeProfile::parse(&profile)?;
            run_qa_report(&input, profile)?;
        }
        Commands::Info { data } => {
            let rd = RenderData::load(&data)?;
            let (w, h) = rd.dimensions();
            println!(
                "slug={} format={} ({}x{}@{}fps) duration={:.2}s beats={} captions={}",
                rd.slug,
                rd.meta.format,
                w,
                h,
                rd.fps(),
                rd.total_duration,
                rd.beats.len(),
                rd.captions.len()
            );
        }
    }
    Ok(())
}

fn run_qa_report(path: &std::path::Path, profile: EncodeProfile) -> Result<()> {
    let report = verify_video(path, profile)?;
    println!(
        "[qa] codec={:?} profile={:?} pix_fmt={:?} range={:?} matrix={:?} transfer={:?} primaries={:?} chroma={:?} fps={:?}",
        report.stream.codec_name,
        report.stream.profile,
        report.stream.pix_fmt,
        report.stream.color_range,
        report.stream.color_space,
        report.stream.color_transfer,
        report.stream.color_primaries,
        report.stream.chroma_location,
        report.stream.r_frame_rate
    );
    println!(
        "[qa] #16161A corner patch: YMIN={:.1} YMAX={:.1} YAVG={:.2} UAVG={:.2} VAVG={:.2}",
        report.y_min, report.y_max, report.y_avg, report.u_avg, report.v_avg
    );
    if report.passed {
        println!("[qa] PASS");
        Ok(())
    } else {
        for issue in &report.issues {
            eprintln!("[qa] FAIL: {issue}");
        }
        Err(anyhow!("QA verification failed ({} issue(s))", report.issues.len()))
    }
}
