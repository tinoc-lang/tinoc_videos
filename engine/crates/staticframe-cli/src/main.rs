mod demo;
mod episode_scene;
mod morph_demo;
mod sheet;

use anyhow::{anyhow, Result};
use clap::{Parser, Subcommand};
use demo::DemoScene;
use episode_scene::EpisodeScene;
use morph_demo::MorphDemo;
use sheet::{parse_grid, render_contact_sheet};
use staticframe_core::{Canvas, FrameClock, RenderData, TextEngine, TinySkiaBackend};
use staticframe_ffmpeg::{verify_video, EncodeProfile, FfmpegPipe};
use staticframe_layout::SafeArea;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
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
    /// Render demo or `render_data.json` episode straight through FFmpeg raw RGBA pipe
    Render {
        #[arg(long)]
        data: Option<PathBuf>,
        #[arg(long, default_value = "out.mp4")]
        out: PathBuf,
        #[arg(long, default_value = "youtube")]
        profile: String,
        #[arg(long)]
        width: Option<u32>,
        #[arg(long)]
        height: Option<u32>,
        #[arg(long)]
        fps: Option<u32>,
        #[arg(long)]
        duration: Option<f64>,
        /// Optional time slice, e.g. `2.0..5.0` (seconds)
        #[arg(long)]
        range: Option<String>,
        #[arg(long)]
        audio: Option<PathBuf>,
        #[arg(long)]
        dump_timings: bool,
        #[arg(long)]
        qa: bool,
    },
    /// Render a single frame directly to PNG (bypasses FFmpeg for instant checks)
    Frame {
        #[arg(long)]
        data: Option<PathBuf>,
        #[arg(long, default_value_t = 4.0)]
        at: f64,
        #[arg(long, default_value = "frame.png")]
        out: PathBuf,
        #[arg(long)]
        width: Option<u32>,
        #[arg(long)]
        height: Option<u32>,
        #[arg(long, default_value_t = 10.0)]
        duration: f32,
        #[arg(long)]
        safe_zones: bool,
    },
    /// Render a labeled contact-sheet PNG grid (e.g. --grid 4x3) for rapid QA
    Sheet {
        #[arg(long)]
        data: Option<PathBuf>,
        #[arg(long, default_value = "3x3")]
        grid: String,
        #[arg(long, default_value = "sheet.png")]
        out: PathBuf,
        #[arg(long)]
        width: Option<u32>,
        #[arg(long)]
        height: Option<u32>,
        #[arg(long, default_value_t = 10.0)]
        duration: f64,
        #[arg(long)]
        safe_zones: bool,
    },
    /// Validate SafeArea layout overflow, overlap, and missing (.notdef) glyphs
    Check {
        #[arg(long)]
        data: PathBuf,
        #[arg(long)]
        width: Option<u32>,
        #[arg(long)]
        height: Option<u32>,
    },
    /// Render Phase 3 Patience-diff 2D sliding C++ code morph showcase (MP4 or contact sheet)
    Morph {
        #[arg(long, default_value = "morph.mp4")]
        out: PathBuf,
        #[arg(long, default_value = "youtube")]
        profile: String,
        #[arg(long, default_value_t = 1920)]
        width: u32,
        #[arg(long, default_value_t = 1080)]
        height: u32,
        #[arg(long, default_value_t = 60)]
        fps: u32,
        #[arg(long, default_value_t = 6.0)]
        duration: f64,
        /// Optional PNG contact sheet path instead of MP4 (e.g. morph_sheet.png)
        #[arg(long)]
        sheet: Option<PathBuf>,
        #[arg(long, default_value = "3x2")]
        grid: String,
        #[arg(long)]
        qa: bool,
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

fn parse_range(spec: &str, max_dur: f64) -> Result<(f64, f64)> {
    let mut parts = spec.split("..");
    let a: f64 = parts
        .next()
        .ok_or_else(|| anyhow!("invalid --range '{spec}' (expected start..end)"))?
        .trim_end_matches('s')
        .parse()?;
    let b: f64 = parts
        .next()
        .ok_or_else(|| anyhow!("invalid --range '{spec}' (expected start..end)"))?
        .trim_end_matches('s')
        .parse()?;
    if a < 0.0 || b <= a {
        return Err(anyhow!("invalid --range '{spec}': start must be >= 0 and < end"));
    }
    Ok((a.min(max_dur), b.min(max_dur)))
}

fn main() -> Result<()> {
    let cli = Cli::parse();
    match cli.cmd {
        Commands::Render {
            data,
            out,
            profile,
            width,
            height,
            fps,
            duration,
            range,
            audio,
            dump_timings,
            qa,
        } => {
            let profile = EncodeProfile::parse(&profile)?;
            let rd = match data {
                Some(ref p) => Some(RenderData::load(p)?),
                None => None,
            };

            let (def_w, def_h, def_fps, def_dur) = match &rd {
                Some(d) => {
                    let (rw, rh) = d.dimensions();
                    (rw, rh, d.fps(), d.total_duration)
                }
                None => (1920, 1080, 60, 10.0),
            };
            let w = width.unwrap_or(def_w);
            let h = height.unwrap_or(def_h);
            let fps = fps.unwrap_or(def_fps);
            let full_dur = duration.unwrap_or(def_dur);
            let (t_start, t_end) = match range {
                Some(ref spec) => parse_range(spec, full_dur)?,
                None => (0.0, full_dur),
            };
            let clip_dur = (t_end - t_start).max(1.0 / fps as f64);

            let clock = FrameClock::new(w, h, fps, clip_dur);
            let mut backend = TinySkiaBackend::new(w, h)?;
            let mut text = TextEngine::new();

            if let Some(parent) = out.parent() {
                if !parent.as_os_str().is_empty() {
                    std::fs::create_dir_all(parent)?;
                }
            }

            let args = profile.build_ffmpeg_args(w, h, fps, audio.as_deref(), &out);
            let mut pipe = FfmpegPipe::spawn(&args, clock.frame_bytes())?;

            let start = Instant::now();
            let mut rendered = 0u64;
            let mut reused = 0u64;
            let mut raster_ms_total = 0.0_f64;
            let mut pipe_ms_total = 0.0_f64;
            let mut prev_t: Option<f32> = None;

            let scene = rd.as_ref().map(EpisodeScene::new);

            for i in 0..clock.total_frames {
                let t = t_start + clock.time_at(i);
                let rt0 = Instant::now();
                if let Some(ref ep) = scene {
                    ep.render(&mut backend, &mut text, t, false)?;
                    rendered += 1;
                } else {
                    let tf = t as f32;
                    if DemoScene::is_dirty(tf, prev_t) {
                        DemoScene::render(&mut backend, &mut text, tf, full_dur as f32);
                        rendered += 1;
                    } else {
                        reused += 1;
                    }
                    prev_t = Some(tf);
                }
                raster_ms_total += rt0.elapsed().as_secs_f64() * 1000.0;

                let pt0 = Instant::now();
                if let Err(e) = pipe.write_frame(backend.rgba_bytes()) {
                    if e.kind() == ErrorKind::BrokenPipe {
                        break;
                    }
                    return Err(e.into());
                }
                pipe_ms_total += pt0.elapsed().as_secs_f64() * 1000.0;
            }

            pipe.finish()?;
            let elapsed = start.elapsed().as_secs_f64();
            let eff_fps = clock.total_frames as f64 / elapsed.max(1e-6);

            println!(
                "[staticframe] DONE {} ({}x{}@{}fps, {:.2}s..{:.2}s, profile={})",
                out.display(),
                w,
                h,
                fps,
                t_start,
                t_end,
                profile.name()
            );
            println!(
                "[staticframe] frames={} (rasterized={}, reused={}) elapsed={:.2}s ({:.1} fps) missing_glyphs={}",
                clock.total_frames, rendered, reused, elapsed, eff_fps, text.missing_glyphs
            );
            if dump_timings {
                println!(
                    "[timings] raster_total={:.1}ms avg_raster={:.2}ms/frame pipe_total={:.1}ms avg_pipe={:.2}ms/frame",
                    raster_ms_total,
                    raster_ms_total / rendered.max(1) as f64,
                    pipe_ms_total,
                    pipe_ms_total / clock.total_frames.max(1) as f64
                );
            }

            if text.missing_glyphs > 0 {
                return Err(anyhow!(
                    "detected {} missing (.notdef) glyphs",
                    text.missing_glyphs
                ));
            }
            if qa {
                run_qa_report(&out, profile)?;
            }
        }
        Commands::Frame {
            data,
            at,
            out,
            width,
            height,
            duration,
            safe_zones,
        } => {
            let start = Instant::now();
            let rd = match data {
                Some(ref p) => Some(RenderData::load(p)?),
                None => None,
            };
            let (def_w, def_h) = match &rd {
                Some(d) => d.dimensions(),
                None => (1920, 1080),
            };
            let w = width.unwrap_or(def_w);
            let h = height.unwrap_or(def_h);
            let mut backend = TinySkiaBackend::new(w, h)?;
            let mut text = TextEngine::new();
            if let Some(ref d) = rd {
                EpisodeScene::new(d).render(&mut backend, &mut text, at, safe_zones)?;
            } else {
                DemoScene::render(&mut backend, &mut text, at as f32, duration);
                if safe_zones {
                    SafeArea::for_dimensions(w, h).draw_overlay(&mut backend.main);
                }
            }
            backend.save_png(&out)?;
            println!(
                "[staticframe] frame @ {:.3}s ({}x{}) -> {} ({:.1} ms, missing_glyphs={})",
                at,
                w,
                h,
                out.display(),
                start.elapsed().as_secs_f64() * 1000.0,
                text.missing_glyphs
            );
        }
        Commands::Sheet {
            data,
            grid,
            out,
            width,
            height,
            duration,
            safe_zones,
        } => {
            let start = Instant::now();
            let (cols, rows) = parse_grid(&grid)?;
            let rd = match data {
                Some(ref p) => Some(RenderData::load(p)?),
                None => None,
            };
            let (def_w, def_h, def_dur) = match &rd {
                Some(d) => {
                    let (rw, rh) = d.dimensions();
                    (rw, rh, d.total_duration)
                }
                None => (1920, 1080, duration),
            };
            let w = width.unwrap_or(def_w);
            let h = height.unwrap_or(def_h);
            let mut text = TextEngine::new();

            render_contact_sheet(&out, w, h, def_dur, cols, rows, &mut text, |fb, te, t| {
                if let Some(ref d) = rd {
                    EpisodeScene::new(d).render(fb, te, t, safe_zones)
                } else {
                    DemoScene::render(fb, te, t as f32, def_dur as f32);
                    if safe_zones {
                        SafeArea::for_dimensions(w, h).draw_overlay(&mut fb.main);
                    }
                    Ok(())
                }
            })?;
            println!(
                "[staticframe] sheet {} ({}x{}, {} tiles of {}x{}) ({:.1} ms, missing_glyphs={})",
                out.display(),
                cols,
                rows,
                cols * rows,
                w,
                h,
                start.elapsed().as_secs_f64() * 1000.0,
                text.missing_glyphs
            );
        }
        Commands::Check {
            data,
            width,
            height,
        } => {
            let rd = RenderData::load(&data)?;
            let (def_w, def_h) = rd.dimensions();
            let w = width.unwrap_or(def_w);
            let h = height.unwrap_or(def_h);
            let mut text = TextEngine::new();
            let scene = EpisodeScene::new(&rd);
            let issues = scene.check_all(w, h, &mut text)?;

            // Also render one mid-beat frame per beat to audit missing glyphs
            let mut fb = TinySkiaBackend::new(w, h)?;
            for b in &rd.beats {
                scene.render(&mut fb, &mut text, b.start + b.duration * 0.5, false)?;
            }

            if issues.is_empty() && text.missing_glyphs == 0 {
                println!(
                    "[check] PASS {} ({}x{}, {} beats, 0 layout issues, 0 missing glyphs)",
                    data.display(),
                    w,
                    h,
                    rd.beats.len()
                );
            } else {
                for (beat_id, issue) in &issues {
                    eprintln!("[check] FAIL [beat={beat_id}] {}: {}", issue.kind, issue.message);
                }
                if text.missing_glyphs > 0 {
                    eprintln!("[check] FAIL missing (.notdef) glyphs: {}", text.missing_glyphs);
                }
                return Err(anyhow!(
                    "layout/glyph check failed ({} layout issues, {} missing glyphs)",
                    issues.len(),
                    text.missing_glyphs
                ));
            }
        }
        Commands::Morph {
            out,
            profile,
            width,
            height,
            fps,
            duration,
            sheet,
            grid,
            qa,
        } => {
            let mut text = TextEngine::new();
            let demo = MorphDemo::new(&mut text, width, height);
            if let Some(sheet_path) = sheet {
                let start = Instant::now();
                let (cols, rows) = parse_grid(&grid)?;
                render_contact_sheet(&sheet_path, width, height, duration, cols, rows, &mut text, |fb, te, t| {
                    demo.render(fb, te, t as f32);
                    Ok(())
                })?;
                println!(
                    "[staticframe] morph sheet {} ({}x{}, {:.1} ms, missing_glyphs={})",
                    sheet_path.display(),
                    cols,
                    rows,
                    start.elapsed().as_secs_f64() * 1000.0,
                    text.missing_glyphs
                );
                return Ok(());
            }

            let profile = EncodeProfile::parse(&profile)?;
            let clock = FrameClock::new(width, height, fps, duration);
            let mut backend = TinySkiaBackend::new(width, height)?;
            let args = profile.build_ffmpeg_args(width, height, fps, None, &out);
            let mut pipe = FfmpegPipe::spawn(&args, clock.frame_bytes())?;
            let start = Instant::now();
            for i in 0..clock.total_frames {
                let t = clock.time_at(i) as f32;
                demo.render(&mut backend, &mut text, t);
                if let Err(e) = pipe.write_frame(backend.rgba_bytes()) {
                    if e.kind() == ErrorKind::BrokenPipe {
                        break;
                    }
                    return Err(e.into());
                }
            }
            pipe.finish()?;
            let elapsed = start.elapsed().as_secs_f64();
            println!(
                "[staticframe] morph DONE {} ({}x{}@{}fps, {:.2}s, {:.1} fps, missing_glyphs={})",
                out.display(),
                width,
                height,
                fps,
                duration,
                clock.total_frames as f64 / elapsed.max(1e-6),
                text.missing_glyphs
            );
            if qa {
                run_qa_report(&out, profile)?;
            }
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

fn run_qa_report(path: &Path, profile: EncodeProfile) -> Result<()> {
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
